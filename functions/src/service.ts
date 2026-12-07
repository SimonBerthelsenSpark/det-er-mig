/**
 * Forretningslogik for Det Er Mig. Uafhængig af HTTP-lag, database og leverandører.
 * Alle afgørelser om identitet træffes her – server-side – og aldrig ud fra klient-state.
 */
import {
  MAX_MESSAGE_LENGTH,
  MAX_RESENDS,
  isOpen,
  maskPhone,
  normalizeDanishPhone,
  transition,
  type RequestEvent,
  type RequestMode,
  type RequestStatus,
  type ShareChoice,
} from '../../shared/domain.js';
import type { Config } from './config.js';
import { AppError, badRequest, conflict, forbidden, notFound, tooMany, unauthenticated } from './errors.js';
import type { IdentityProvider, VerifiedIdentity } from './identity/index.js';
import { checkReceipt, sha256, signReceipt, type PartyClaim, type SignedReceipt } from './receipts/receipts.js';
import type { Signer } from './receipts/Signer.js';
import { keyedHash, randomCode, randomToken, shortId } from './security/crypto.js';
import { requestSmsBody, type SmsProvider, type SmsStatusUpdate } from './sms/index.js';
import { C, type Store } from './store/Store.js';

export type MitIDPurpose = 'login' | 'sender_verify' | 'recipient_verify';

interface User {
  [k: string]: unknown;
  id: string;
  identityRefHash: string;
  displayName: string | null;
  phone: string | null;
  createdAt: string;
  consents: { terms: string | null; privacy: string | null };
  role: 'user' | 'admin';
}
interface Session {
  [k: string]: unknown;
  id: string;
  userId: string;
  authenticatedAt: string;
  expiresAt: string;
  absoluteExpiresAt: string;
  csrf: string;
}
interface Party extends PartyClaim {
  identityRefHash: string;
}
interface Req {
  [k: string]: unknown;
  id: string;
  shortId: string;
  senderId: string;
  recipientPhone: string;
  recipientPhoneHash: string;
  recipientLabel: string | null;
  message: string;
  messageSha256: string;
  sharedReference: string | null;
  mode: RequestMode;
  senderShare: ShareChoice;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
  deleteAt: string; // TTL for personlige beskeder
  resendCount: number;
  lastSentAt: string | null;
  smsStatus: 'queued' | 'sent' | 'delivered' | 'failed' | null;
  smsMessageId: string | null;
  codeHash: string | null;
  sender: Party | null;
  recipient: Party | null;
  pendingReply: { reply: string; share: ShareChoice } | null;
  reply: string | null;
  receipt: SignedReceipt | null;
  unread: boolean;
  openedAt: string | null;
  deletedBySender: boolean;
}
interface MitIDTx {
  [k: string]: unknown;
  stateHash: string;
  state: string;
  nonce: string;
  codeVerifier: string;
  purpose: MitIDPurpose;
  returnTo: string;
  sessionId: string | null;
  requestId: string | null;
  recipientTokenHash: string | null;
  createdAt: string;
  used: boolean;
}
interface RToken {
  [k: string]: unknown;
  kind: 'lookup' | 'recipient';
  requestId: string;
  expiresAt: string;
  attempts: number;
}

const iso = (d = new Date()) => d.toISOString();
const inMin = (m: number) => iso(new Date(Date.now() + m * 60_000));
const FRESH_AUTH_SECONDS = 180;
const LOGIN_MAX_AGE_SECONDS = 600;

export class Service {
  constructor(
    private c: Config,
    private store: Store,
    private idp: IdentityProvider,
    private sms: SmsProvider,
    private signer: Signer,
  ) {}

  private h = (purpose: string, v: string) => keyedHash(this.c.CODE_PEPPER, purpose, v);
  private redirectUri = () => `${this.c.PUBLIC_APP_URL}/mitid/retur`;

  private async audit(type: string, ref?: string, actor?: string) {
    // Ingen personoplysninger eller beskedindhold i audit-loggen.
    await this.store.add(C.audit, { at: iso(), type, ref: ref ?? null, actor: actor ?? null });
  }
  private async security(type: string, ref?: string) {
    await this.store.add(C.security, { at: iso(), type, ref: ref ?? null });
  }
  private async limit(key: string, max: number, windowSec: number, msg: string) {
    if ((await this.store.incr(key, windowSec)) > max) {
      await this.security(`rate_limit:${key.split(':')[0]}`);
      throw tooMany(msg);
    }
  }

  // ------------------------------------------------------------------ Sessions
  async getSession(sid: string | undefined): Promise<{ session: Session; user: User } | null> {
    if (!sid) return null;
    const s = await this.store.get<Session>(C.sessions, this.h('sid', sid));
    if (!s) return null;
    const now = Date.now();
    if (new Date(s.expiresAt).getTime() < now || new Date(s.absoluteExpiresAt).getTime() < now) {
      await this.store.del(C.sessions, this.h('sid', sid));
      return null;
    }
    const user = await this.store.get<User>(C.users, s.userId);
    if (!user) return null;
    // Glidende udløb (inaktivitet), begrænset af absolut udløb.
    s.expiresAt = inMin(this.c.SESSION_TTL_MINUTES);
    await this.store.put(C.sessions, this.h('sid', sid), s);
    return { session: s, user };
  }

  async requireSession(sid: string | undefined) {
    const r = await this.getSession(sid);
    if (!r) throw unauthenticated();
    return r;
  }

  sessionView(user: User, s: Session) {
    return {
      userId: user.id,
      displayName: user.displayName,
      phone: user.phone,
      authenticatedAt: s.authenticatedAt,
      onboarded: !!user.displayName && !!user.consents.terms,
    };
  }

  async logout(sid: string | undefined) {
    if (sid) await this.store.del(C.sessions, this.h('sid', sid));
  }

  // ------------------------------------------------------------------ MitID
  async beginMitID(
    purpose: MitIDPurpose,
    opts: { returnTo: string; requestId?: string; recipientToken?: string },
    sid: string | undefined,
    clientKey: string,
  ): Promise<string> {
    await this.limit(`mitid_begin:${clientKey}`, 20, 600, 'For mange forsøg. Vent lidt, og prøv igen.');
    const returnTo = opts.returnTo.startsWith('/') && !opts.returnTo.startsWith('//') ? opts.returnTo : '/app';
    let sessionId: string | null = null;
    let requestId: string | null = null;
    let recipientTokenHash: string | null = null;

    if (purpose === 'sender_verify') {
      const { user } = await this.requireSession(sid);
      sessionId = this.h('sid', sid!);
      const r = await this.ownRequest(user, opts.requestId ?? '');
      if (r.status !== 'draft') throw conflict('Anmodningen er allerede sendt.');
      requestId = r.id;
    }
    if (purpose === 'recipient_verify') {
      const t = await this.token(opts.recipientToken, 'recipient');
      recipientTokenHash = this.h('rtok', opts.recipientToken!);
      requestId = t.requestId;
    }

    const start = await this.idp.begin({ redirectUri: this.redirectUri(), forceFresh: purpose !== 'login' });
    const tx: MitIDTx = {
      stateHash: this.h('state', start.state),
      state: start.state,
      nonce: start.nonce,
      codeVerifier: start.codeVerifier,
      purpose,
      returnTo,
      sessionId,
      requestId,
      recipientTokenHash,
      createdAt: iso(),
      expiresAt: inMin(10),
      used: false,
    };
    await this.store.put(C.mitidTx, tx.stateHash, tx);
    return start.url;
  }

  /**
   * Kaldes med den fulde query-streng fra brokerens redirect.
   * Returnerer evt. et nyt session-id (ved login), som HTTP-laget sætter som cookie.
   */
  async finishMitID(query: string, sid: string | undefined) {
    const params = new URLSearchParams(query);
    const state = params.get('state') ?? '';
    if (params.get('error')) throw badRequest('MitID blev afbrudt. Du kan prøve igen.', 'mitid_cancelled');

    // Atomisk "consume" – samme state kan aldrig bruges to gange (replay-beskyttelse).
    let tx: MitIDTx | null = null;
    await this.store.update<MitIDTx>(C.mitidTx, this.h('state', state), (cur) => {
      if (!cur || cur.used) return cur;
      tx = { ...cur };
      return { ...cur, used: true };
    });
    const t = tx as MitIDTx | null;
    if (!t) {
      await this.security('mitid_invalid_or_replayed_state');
      throw badRequest('MitID-bekræftelsen kunne ikke godkendes. Prøv igen.', 'invalid_tx');
    }
    if (Date.now() - new Date(t.createdAt).getTime() > 10 * 60_000) throw badRequest('Det tog for lang tid. Start forfra.', 'expired_tx');

    let identity: VerifiedIdentity;
    try {
      const callbackUrl = new URL(`${this.redirectUri()}?${params.toString()}`);
      identity = await this.idp.complete({
        callbackUrl,
        redirectUri: this.redirectUri(),
        expected: {
          state: t.state,
          nonce: t.nonce,
          codeVerifier: t.codeVerifier,
          maxAgeSeconds: t.purpose === 'login' ? LOGIN_MAX_AGE_SECONDS : FRESH_AUTH_SECONDS,
        },
      });
    } catch {
      await this.security('mitid_token_validation_failed');
      throw badRequest('MitID-bekræftelsen kunne ikke godkendes. Prøv igen.', 'invalid_token');
    }
    if (t.purpose !== 'login' && Date.now() - identity.authTime.getTime() > FRESH_AUTH_SECONDS * 1000) {
      throw badRequest('Bekræftelsen skal være helt ny. Prøv igen.', 'stale_auth');
    }
    await this.store.add(C.providerCosts, { at: iso(), provider: this.idp.name, kind: 'mitid_auth', purpose: t.purpose });
    const refHash = this.h('idref', identity.subject);

    if (t.purpose === 'login') {
      const existing = await this.store.get<{ userId: string }>(C.identityRefs, refHash);
      let user = existing ? await this.store.get<User>(C.users, existing.userId) : null;
      if (!user) {
        user = {
          id: `usr_${randomToken(12)}`,
          identityRefHash: refHash,
          displayName: null,
          phone: null,
          createdAt: iso(),
          consents: { terms: null, privacy: null },
          role: 'user',
        };
        await this.store.put(C.users, user.id, user);
        await this.store.put(C.identityRefs, refHash, { userId: user.id, provider: this.idp.name, createdAt: iso() });
        await this.audit('user_created', user.id);
      }
      // Ny session (session fixation-beskyttelse: altid nyt id).
      if (sid) await this.store.del(C.sessions, this.h('sid', sid));
      const newSid = randomToken(32);
      const s: Session = {
        id: this.h('sid', newSid),
        userId: user.id,
        authenticatedAt: iso(identity.authTime),
        expiresAt: inMin(this.c.SESSION_TTL_MINUTES),
        absoluteExpiresAt: inMin(12 * 60),
        csrf: randomToken(24),
      };
      await this.store.put(C.sessions, s.id, s);
      await this.audit('login', user.id);
      return { purpose: t.purpose, returnTo: t.returnTo, newSessionId: newSid, csrf: s.csrf };
    }

    if (t.purpose === 'sender_verify') {
      const { user, session } = await this.requireSession(sid);
      if (this.h('sid', sid!) !== t.sessionId) throw forbidden('Sessionen matcher ikke.');
      if (user.identityRefHash !== refHash) {
        await this.security('sender_identity_mismatch', user.id);
        throw new AppError(403, 'identity_mismatch', 'Du skal bekræfte dig med det samme MitID, som du er logget ind med.');
      }
      session.authenticatedAt = iso(identity.authTime);
      await this.store.put(C.sessions, session.id, session);
      const party = await this.verificationEvent(t.requestId!, 'sender', refHash, identity, null);
      const r = await this.mutate(t.requestId!, (r) => {
        if (r.senderId !== user.id || r.status !== 'draft') throw conflict('Anmodningen kan ikke sendes.');
        r.sender = { ...party, share: r.senderShare, verifiedName: nameFor(identity, r.senderShare) };
      });
      await this.dispatch(r);
      return { purpose: t.purpose, returnTo: t.returnTo };
    }

    // recipient_verify
    const rt = await this.store.get<RToken>(C.recipientTokens, t.recipientTokenHash!);
    if (!rt || rt.requestId !== t.requestId) throw badRequest('Din session er udløbet.', 'invalid_token');
    const before = await this.store.get<Req>(C.requests, t.requestId!);
    if (!before) throw notFound();
    const senderUser = await this.store.get<User>(C.users, before.senderId);
    if (senderUser?.identityRefHash === refHash || before.sender?.identityRefHash === refHash) {
      await this.security('self_verification_blocked', before.id);
      throw new AppError(403, 'self_verify', 'Du kan ikke bekræfte en anmodning, du selv har sendt.');
    }
    const party = await this.verificationEvent(before.id, 'recipient', refHash, identity, before.openedAt);
    const r = await this.mutate(before.id, (r) => {
      this.expireIfNeeded(r);
      if (r.status !== 'awaiting_mitid' || !r.pendingReply) throw conflict('Anmodningen kan ikke længere bekræftes.');
      r.recipient = { ...party, share: r.pendingReply.share, verifiedName: nameFor(identity, r.pendingReply.share) };
      r.reply = r.pendingReply.reply;
      r.pendingReply = null;
      r.codeHash = null; // koden kan ikke bruges igen
      this.step(r, 'recipient_verified');
      r.unread = true;
    });
    const receipt = await signReceipt(this.signer, {
      receiptId: `rcpt_${randomToken(12)}`,
      requestId: r.id,
      shortId: r.shortId,
      mode: r.mode,
      status: r.status,
      issuedAt: iso(),
      expiresAt: inMin(this.c.MESSAGE_RETENTION_DAYS * 24 * 60),
      messageSha256: r.messageSha256,
      replySha256: r.reply ? sha256(r.reply) : null,
      recipient: r.recipient && strip(r.recipient),
      sender: r.sender && strip(r.sender),
    });
    await this.store.put(C.receipts, receipt.receiptId, { ...receipt });
    await this.mutate(r.id, (x) => {
      x.receipt = receipt;
    });
    await this.store.add('notifications', { userId: r.senderId, requestId: r.id, type: 'verified', at: iso(), read: false });
    await this.audit('recipient_verified', r.id);
    return { purpose: t.purpose, returnTo: t.returnTo };
  }

  private async verificationEvent(requestId: string, role: 'sender' | 'recipient', refHash: string, id: VerifiedIdentity, openedAt: string | null) {
    const verifiedAt = iso();
    const eventId = await this.store.add(C.verificationEvents, {
      requestId,
      role,
      identityRefHash: refHash,
      provider: this.idp.name,
      simulated: this.idp.simulated,
      acr: id.acr,
      authTime: iso(id.authTime),
      verifiedAt,
      durationSec: openedAt ? Math.round((Date.now() - new Date(openedAt).getTime()) / 1000) : null,
    });
    return { verifiedAt, verificationEventId: eventId, identityRefHash: refHash };
  }

  // ------------------------------------------------------------------ Profil
  async completeOnboarding(sid: string | undefined, input: { displayName: string; acceptedTerms: boolean; acceptedPrivacy: boolean }) {
    const { user, session } = await this.requireSession(sid);
    const name = cleanName(input.displayName);
    if (!input.acceptedTerms || !input.acceptedPrivacy) throw badRequest('Du skal acceptere vilkår og privatlivspolitik.', 'consent');
    user.displayName = name;
    user.consents = { terms: iso(), privacy: iso() };
    await this.store.put(C.users, user.id, user);
    await this.store.add(C.consents, { userId: user.id, at: iso(), terms: 'v1', privacy: 'v1' });
    return this.sessionView(user, session);
  }

  async updateDisplayName(sid: string | undefined, displayName: string) {
    const { user, session } = await this.requireSession(sid);
    user.displayName = cleanName(displayName);
    await this.store.put(C.users, user.id, user);
    return this.sessionView(user, session);
  }

  async startPhoneVerification(sid: string | undefined, phoneRaw: string) {
    const { user } = await this.requireSession(sid);
    const phone = normalizeDanishPhone(phoneRaw);
    if (!phone) throw badRequest('Skriv et dansk mobilnummer med 8 cifre.', 'invalid_phone');
    await this.limit(`phone_verify:${user.id}`, 5, 3600, 'For mange koder. Prøv igen om en time.');
    const code = randomCode();
    await this.store.put(C.phoneChecks, user.id, { phone, codeHash: this.h('pcode', code), expiresAt: inMin(10), attempts: 0 });
    const res = await this.sms.send(phone, `Din kode til Det Er Mig er ${code}. Den udløber om 10 minutter. Del den aldrig med andre.`, {
      statusCallbackUrl: `${this.c.API_PUBLIC_URL}/webhooks/sms-status`,
    });
    await this.store.add(C.smsDeliveries, { kind: 'phone_verify', userId: user.id, providerMessageId: res.providerMessageId, status: res.status, at: iso(), segments: res.segments, costDkk: res.costDkk });
  }

  async confirmPhoneVerification(sid: string | undefined, code: string) {
    const { user, session } = await this.requireSession(sid);
    let ok = false;
    let phone = '';
    await this.store.update<Doc & { phone: string; codeHash: string; expiresAt: string; attempts: number }>(C.phoneChecks, user.id, (p) => {
      if (!p || new Date(p.expiresAt) < new Date() || p.attempts >= 5) return null;
      ok = p.codeHash === this.h('pcode', code.trim());
      phone = p.phone;
      return ok ? null : { ...p, attempts: p.attempts + 1 };
    });
    if (!ok) throw badRequest('Koden passer ikke eller er udløbet.', 'wrong_code');
    user.phone = phone;
    await this.store.put(C.users, user.id, user);
    return this.sessionView(user, session);
  }

  // ------------------------------------------------------------------ Anmodninger (afsender)
  async createDraft(
    sid: string | undefined,
    input: { phone: string; recipientLabel?: string; message: string; mode: RequestMode; sharedReference?: string; senderShare?: ShareChoice },
  ) {
    const { user } = await this.requireSession(sid);
    if (!user.displayName) throw forbidden('Gennemfør oprettelsen først.');
    const phone = normalizeDanishPhone(input.phone);
    if (!phone) throw badRequest('Skriv et dansk mobilnummer med 8 cifre.', 'invalid_phone');
    if (user.phone === phone) throw badRequest('Du kan ikke sende en anmodning til dit eget nummer.', 'own_phone');
    const message = input.message.trim();
    if (!message || message.length > MAX_MESSAGE_LENGTH) throw badRequest('Beskeden skal være 1-250 tegn.');
    await this.limit(`req_day:${user.id}`, this.c.DAILY_REQUEST_LIMIT, 86400, `Du kan højst sende ${this.c.DAILY_REQUEST_LIMIT} anmodninger i døgnet.`);
    await this.limit(`req_phone:${this.h('phone', phone)}`, 5, 86400, 'Der er sendt for mange anmodninger til dette nummer i dag.');
    const r: Req = {
      id: `req_${randomToken(16)}`,
      shortId: shortId(),
      senderId: user.id,
      recipientPhone: phone,
      recipientPhoneHash: this.h('phone', phone),
      recipientLabel: input.recipientLabel?.trim().slice(0, 40) || null,
      message,
      messageSha256: sha256(message),
      sharedReference: input.sharedReference?.trim().slice(0, 40) || null,
      mode: input.mode,
      senderShare: input.senderShare ?? 'confirmation_only',
      status: 'draft',
      createdAt: iso(),
      expiresAt: inMin(this.c.REQUEST_TTL_HOURS * 60),
      deleteAt: inMin(this.c.MESSAGE_RETENTION_DAYS * 24 * 60),
      resendCount: 0,
      lastSentAt: null,
      smsStatus: null,
      smsMessageId: null,
      codeHash: null,
      sender: null,
      recipient: null,
      pendingReply: null,
      reply: null,
      receipt: null,
      unread: false,
      openedAt: null,
      deletedBySender: false,
    };
    await this.store.put(C.requests, r.id, r);
    await this.audit('request_draft', r.id, user.id);
    return view(r);
  }

  async sendRequest(sid: string | undefined, id: string) {
    const { user } = await this.requireSession(sid);
    const r = await this.ownRequest(user, id);
    if (r.mode === 'mutual' && !r.sender) throw new AppError(409, 'needs_mitid', 'Bekræft dig selv med MitID for at sende en gensidig anmodning.');
    return view(await this.dispatch(r));
  }

  /** Udsteder kode og sender SMS. */
  private async dispatch(r0: Req): Promise<Req> {
    const blocked = (await this.store.where(C.blocks, 'key', this.h('block', `${r0.senderId}|${r0.recipientPhone}`), 1)).length > 0;
    const code = randomCode();
    let r = await this.mutate(r0.id, (r) => {
      if (r.status !== 'draft') throw conflict('Anmodningen er allerede sendt.');
      this.step(r, 'send');
      r.codeHash = blocked ? null : this.h('code', code);
      r.expiresAt = inMin(this.c.REQUEST_TTL_HOURS * 60);
      r.lastSentAt = iso();
      r.smsStatus = 'queued';
    });
    if (blocked) {
      // Afsløres ikke over for afsender.
      return this.mutate(r.id, (x) => {
        this.step(x, 'sms_failed');
        x.smsStatus = 'failed';
      });
    }
    r = await this.sendSms(r, code);
    await this.audit('request_sent', r.id, r.senderId);
    return r;
  }

  private async sendSms(r: Req, code: string) {
    let res;
    try {
      res = await this.sms.send(r.recipientPhone, requestSmsBody(code), { statusCallbackUrl: `${this.c.API_PUBLIC_URL}/webhooks/sms-status` });
    } catch {
      res = { providerMessageId: '', status: 'failed' as const, segments: null, costDkk: null };
    }
    await this.store.add(C.smsDeliveries, {
      kind: 'request',
      requestId: r.id,
      providerMessageId: res.providerMessageId,
      provider: this.sms.name,
      status: res.status,
      segments: res.segments,
      costDkk: res.costDkk,
      at: iso(),
    });
    await this.store.add(C.providerCosts, { at: iso(), provider: this.sms.name, kind: 'sms', segments: res.segments, costDkk: res.costDkk });
    return this.mutate(r.id, (x) => {
      x.smsMessageId = res.providerMessageId || null;
      x.smsStatus = res.status === 'failed' ? 'failed' : 'sent';
      if (res.status === 'failed') this.step(x, 'sms_failed');
    });
  }

  async handleSmsStatus(u: SmsStatusUpdate) {
    const [r] = await this.store.where<Req>(C.requests, 'smsMessageId', u.providerMessageId, 1);
    if (!r) return;
    await this.mutate(r.id, (x) => {
      x.smsStatus = u.status === 'sent' ? x.smsStatus : u.status;
      try {
        if (u.status === 'delivered') this.step(x, 'sms_delivered');
        if (u.status === 'failed') this.step(x, 'sms_failed');
      } catch {
        /* sen eller dobbelt rapport */
      }
    });
  }

  async listRequests(sid: string | undefined) {
    const { user } = await this.requireSession(sid);
    const list = await this.store.where<Req>(C.requests, 'senderId', user.id);
    const out = [];
    for (const r of list.filter((x) => !x.deletedBySender)) {
      if (this.expireIfNeeded(r)) await this.store.put(C.requests, r.id, r);
      out.push(view(r));
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getRequest(sid: string | undefined, id: string) {
    const { user } = await this.requireSession(sid);
    return view(await this.ownRequest(user, id));
  }

  async markRead(sid: string | undefined, id: string) {
    const { user } = await this.requireSession(sid);
    await this.ownRequest(user, id);
    await this.mutate(id, (r) => {
      r.unread = false;
    });
  }

  async cancelRequest(sid: string | undefined, id: string) {
    const { user } = await this.requireSession(sid);
    await this.ownRequest(user, id);
    const r = await this.mutate(id, (r) => {
      this.step(r, 'sender_cancelled');
      r.codeHash = null;
    });
    await this.audit('request_cancelled', id, user.id);
    return view(r);
  }

  async resendRequest(sid: string | undefined, id: string) {
    const { user } = await this.requireSession(sid);
    await this.ownRequest(user, id);
    const code = randomCode();
    const r = await this.mutate(id, (r) => {
      if (!['sent', 'delivered', 'failed'].includes(r.status)) throw conflict('Anmodningen kan ikke sendes igen nu.');
      if (r.resendCount >= MAX_RESENDS) throw tooMany(`Du kan højst gensende ${MAX_RESENDS} gange.`, 'limit');
      if (r.lastSentAt && Date.now() - new Date(r.lastSentAt).getTime() < 60_000) throw tooMany('Vent et minut, før du sender igen.', 'cooldown');
      if (r.status === 'failed') r.status = 'sent';
      r.resendCount++;
      r.lastSentAt = iso();
      r.codeHash = this.h('code', code); // gammel kode ugyldiggøres
    });
    await this.audit('request_resent', id, user.id);
    return view(await this.sendSms(r, code));
  }

  async reportRequest(sid: string | undefined, id: string, reason: string) {
    const { user } = await this.requireSession(sid);
    await this.ownRequest(user, id);
    await this.store.add(C.abuse, { requestId: id, by: 'sender', reason: reason.slice(0, 200), at: iso() });
  }

  async deleteRequest(sid: string | undefined, id: string) {
    const { user } = await this.requireSession(sid);
    const r = await this.ownRequest(user, id);
    if (isOpen(r.status) && r.status !== 'draft') throw conflict('Annullér anmodningen, før du sletter den.');
    await this.mutate(id, (x) => {
      x.deletedBySender = true;
      x.message = '';
      x.reply = null;
      x.sharedReference = null;
      x.recipientLabel = null;
    });
    await this.audit('request_deleted', id, user.id);
  }

  async verifyReceipt(receipt: SignedReceipt) {
    const stored = await this.store.get<SignedReceipt & Doc>(C.receipts, receipt.receiptId);
    return checkReceipt(receipt, await this.signer.publicKeyPem(), stored);
  }

  async revokeReceipt(receiptId: string, reason: string) {
    await this.store.update<SignedReceipt & Doc>(C.receipts, receiptId, (r) => (r ? { ...r, revoked: true, revokedReason: reason } : null));
    await this.audit('receipt_revoked', receiptId);
  }

  // ------------------------------------------------------------------ Modtager
  async lookupCode(code: string, clientKey: string) {
    await this.limit(`code_lookup:${clientKey}`, 10, 900, 'For mange forsøg. Vent 15 minutter, og prøv igen.');
    const clean = code.replace(/\s/g, '');
    const generic = () => badRequest('Koden passer ikke, eller anmodningen er udløbet.', 'invalid_code');
    if (!/^\d{6}$/.test(clean)) throw generic();
    const [r] = await this.store.where<Req>(C.requests, 'codeHash', this.h('code', clean), 1);
    if (!r) throw generic();
    if (this.expireIfNeeded(r)) await this.store.put(C.requests, r.id, r);
    if (!isOpen(r.status) || r.status === 'draft') throw generic();
    const token = randomToken(24);
    await this.store.put<RToken>(C.recipientTokens, this.h('rtok', token), { kind: 'lookup', requestId: r.id, expiresAt: inMin(10), attempts: 0 });
    return { lookupToken: token };
  }

  async openRequest(lookupToken: string, phoneRaw: string) {
    const key = this.h('rtok', lookupToken);
    const phone = normalizeDanishPhone(phoneRaw);
    let requestId: string | null = null;
    let mismatch = false;
    await this.store.update<RToken>(C.recipientTokens, key, (t) => {
      if (!t || t.kind !== 'lookup' || new Date(t.expiresAt) < new Date()) return null;
      requestId = t.requestId;
      return t;
    });
    if (!requestId) throw badRequest('Start forfra og indtast koden igen.', 'expired');
    const r = (await this.store.get<Req>(C.requests, requestId))!;
    if (!phone || phone !== r.recipientPhone) {
      await this.store.update<RToken>(C.recipientTokens, key, (t) => (t && t.attempts + 1 < 3 ? { ...t, attempts: t.attempts + 1 } : null));
      mismatch = true;
    }
    if (mismatch) {
      await this.security('recipient_phone_mismatch', r.id);
      throw badRequest('Nummeret passer ikke med anmodningen. Skriv det nummer, SMS’en kom til.', 'phone_mismatch');
    }
    await this.store.del(C.recipientTokens, key);
    const token = randomToken(32);
    await this.store.put<RToken>(C.recipientTokens, this.h('rtok', token), { kind: 'recipient', requestId: r.id, expiresAt: inMin(30), attempts: 0 });
    await this.mutate(r.id, (x) => {
      x.openedAt ??= iso();
      this.step(x, 'recipient_opened');
    });
    await this.audit('recipient_opened', r.id);
    return this.recipientView(token);
  }

  async recipientView(token: string) {
    const t = await this.token(token, 'recipient');
    const r = (await this.store.get<Req>(C.requests, t.requestId))!;
    const sender = await this.store.get<User>(C.users, r.senderId);
    return {
      token,
      senderDisplayName: sender?.displayName ?? 'Ukendt',
      senderAuthenticated: true,
      senderVerifiedName: r.sender?.verifiedName ?? null,
      message: r.message,
      sharedReference: r.sharedReference,
      createdAt: r.createdAt,
      mode: r.mode,
      status: r.status,
      reply: r.reply,
    };
  }

  async prepareRecipientVerification(token: string, input: { reply: string; share: ShareChoice }) {
    const t = await this.token(token, 'recipient');
    const reply = input.reply.trim();
    if (!reply || reply.length > MAX_MESSAGE_LENGTH) throw badRequest('Kvitteringen skal være 1-250 tegn.');
    await this.mutate(t.requestId, (r) => {
      this.expireIfNeeded(r);
      if (r.status === 'awaiting_mitid') this.step(r, 'recipient_mitid_aborted');
      r.pendingReply = { reply, share: input.share };
      this.step(r, 'recipient_started_mitid');
    });
  }

  async recipientDecline(token: string) {
    const t = await this.token(token, 'recipient');
    await this.mutate(t.requestId, (r) => {
      this.step(r, 'recipient_declined');
      r.codeHash = null;
      r.unread = true;
    });
    await this.store.del(C.recipientTokens, this.h('rtok', token));
    await this.audit('recipient_declined', t.requestId);
  }

  async recipientReport(token: string, reason: string, block: boolean) {
    const t = await this.token(token, 'recipient');
    const r = await this.mutate(t.requestId, (r) => {
      if (isOpen(r.status)) this.step(r, 'recipient_declined');
      r.codeHash = null;
      r.unread = true;
    });
    await this.store.add(C.abuse, { requestId: r.id, by: 'recipient', reason: reason.slice(0, 200), at: iso() });
    if (block) await this.store.add(C.blocks, { key: this.h('block', `${r.senderId}|${r.recipientPhone}`), at: iso() });
    await this.store.del(C.recipientTokens, this.h('rtok', token));
  }

  // ------------------------------------------------------------------ GDPR
  async exportMyData(sid: string | undefined) {
    const { user } = await this.requireSession(sid);
    const reqs = (await this.store.where<Req>(C.requests, 'senderId', user.id)).filter((r) => !r.deletedBySender);
    return {
      exportedAt: iso(),
      note: 'CPR-nummer og MitID-oplysninger opbevares ikke af Det Er Mig.',
      user: { id: user.id, displayName: user.displayName, phone: user.phone, createdAt: user.createdAt, consents: user.consents },
      requests: reqs.map(view),
    };
  }

  async deleteAccount(sid: string | undefined) {
    const { user } = await this.requireSession(sid);
    for (const r of await this.store.where<Req>(C.requests, 'senderId', user.id)) await this.store.del(C.requests, r.id);
    await this.store.del(C.identityRefs, user.identityRefHash);
    await this.store.del(C.users, user.id);
    await this.logout(sid);
    await this.audit('account_deleted');
  }

  // ------------------------------------------------------------------ Admin (kun aggregater)
  async adminStats(sid: string | undefined) {
    const { user, session } = await this.requireSession(sid);
    if (!this.c.adminUserIds.has(user.id)) throw forbidden();
    // Administrative funktioner kræver nylig MitID-autentifikation.
    if (Date.now() - new Date(session.authenticatedAt).getTime() > 15 * 60_000) {
      throw new AppError(401, 'reauth_required', 'Log ind med MitID igen for at åbne administrationen.');
    }
    await this.audit('admin_stats_viewed', undefined, user.id);
    const [users, requests, verified, mutual, declined, sms, mitid, abuse, security] = await Promise.all([
      this.store.count(C.users),
      this.store.count(C.requests),
      this.store.count(C.requests, 'status', 'verified'),
      this.store.count(C.requests, 'status', 'mutually_verified'),
      this.store.count(C.requests, 'status', 'declined'),
      this.store.count(C.smsDeliveries),
      this.store.count(C.providerCosts, 'kind', 'mitid_auth'),
      this.store.count(C.abuse),
      this.store.count(C.security),
    ]);
    const v = verified + mutual;
    return {
      users,
      requests,
      verified: v,
      declined,
      completionRate: requests ? v / requests : 0,
      avgVerifySeconds: null, // beregnes af BigQuery-eksport af verificationEvents.durationSec
      smsSent: sms,
      mitidAuths: mitid,
      costPerVerificationDkk: null, // kræver faktiske enhedspriser fra aftalerne
      revenueDkk: 0,
      abuseReports: abuse,
      technicalErrors: await this.store.count(C.smsDeliveries, 'status', 'failed'),
      securityEvents: security,
    };
  }

  // ------------------------------------------------------------------ Hjælpere
  private step(r: Req, ev: RequestEvent) {
    try {
      r.status = transition(r.status, ev, { mode: r.mode, senderVerified: !!r.sender });
    } catch {
      throw conflict('Handlingen er ikke mulig i anmodningens nuværende tilstand.');
    }
  }
  private expireIfNeeded(r: Req) {
    if (isOpen(r.status) && r.status !== 'draft' && new Date(r.expiresAt) < new Date()) {
      r.status = 'expired';
      r.codeHash = null;
      return true;
    }
    return false;
  }
  private async ownRequest(user: User, id: string) {
    const r = await this.store.get<Req>(C.requests, id);
    // Samme svar uanset om den ikke findes eller tilhører en anden (ingen enumeration).
    if (!r || r.senderId !== user.id || r.deletedBySender) throw notFound();
    if (this.expireIfNeeded(r)) await this.store.put(C.requests, r.id, r);
    return r;
  }
  private async mutate(id: string, fn: (r: Req) => void): Promise<Req> {
    let err: unknown = null;
    const out = await this.store.update<Req>(C.requests, id, (cur) => {
      if (!cur) {
        err = notFound();
        return cur;
      }
      try {
        fn(cur);
      } catch (e) {
        err = e;
      }
      return cur;
    });
    if (err) throw err;
    return out!;
  }
  private async token(token: string | undefined, kind: RToken['kind']) {
    if (!token) throw badRequest('Din session er udløbet. Indtast koden igen.', 'expired');
    const t = await this.store.get<RToken>(C.recipientTokens, this.h('rtok', token));
    if (!t || t.kind !== kind || new Date(t.expiresAt) < new Date()) throw badRequest('Din session er udløbet. Indtast koden igen.', 'expired');
    return t;
  }
}

type Doc = Record<string, unknown>;

function strip(p: Party): PartyClaim {
  return { verifiedAt: p.verifiedAt, verificationEventId: p.verificationEventId, share: p.share, verifiedName: p.verifiedName };
}
function nameFor(id: VerifiedIdentity, share: ShareChoice) {
  if (share === 'verified_first_name') return id.givenName;
  if (share === 'verified_full_name') return id.fullName;
  return null;
}
function cleanName(n: string) {
  const name = n.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 30) throw badRequest('Skriv et navn på 2-30 tegn.');
  return name;
}
function view(r: Req) {
  return {
    id: r.id,
    shortId: r.shortId,
    status: r.status,
    mode: r.mode,
    recipientPhoneMasked: maskPhone(r.recipientPhone),
    recipientLabel: r.recipientLabel,
    message: r.message,
    sharedReference: r.sharedReference,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
    resendCount: r.resendCount,
    smsStatus: r.smsStatus,
    sender: r.sender && { verifiedAt: r.sender.verifiedAt, share: r.sender.share, verifiedName: r.sender.verifiedName },
    recipient: r.recipient && { verifiedAt: r.recipient.verifiedAt, share: r.recipient.share, verifiedName: r.recipient.verifiedName },
    reply: r.reply,
    receipt: r.receipt,
    unread: r.unread,
  };
}
