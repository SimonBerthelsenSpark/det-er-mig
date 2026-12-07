/**
 * ⚠️  MOCK-BACKEND – KUN TIL DEVELOPMENT OG DEMO  ⚠️
 *
 * Simulerer backend, SMS-provider og MitID-broker i browseren (localStorage),
 * så hele brugerrejsen kan klikkes igennem uden aftaler eller credentials.
 *
 * Ingen data her er beskyttet: alt ligger i browseren. Den rigtige
 * sikkerhed håndhæves i /functions (server-side). Denne fil må aldrig
 * bruges i production – se assertMockAllowed() og backend-guarden.
 */
import {
  MAX_RESENDS,
  REQUEST_TTL_HOURS,
  isOpen,
  maskPhone,
  normalizeDanishPhone,
  transition,
  type RequestEvent,
  type RequestMode,
  type RequestStatus,
  type ShareChoice,
} from '@shared/domain';
import {
  canonicalJson,
  generateSigningKey,
  randomDigits,
  randomToken,
  sha256Hex,
  shortRequestId,
  signText,
  verifyText,
} from '../lib/crypto';
import {
  ApiError,
  type AdminStats,
  type Api,
  type CreateRequestInput,
  type IdentityRequestView,
  type MitIDPurpose,
  type Receipt,
  type RecipientView,
  type Session,
  type SmsLogEntry,
  type VerifiedParty,
} from './types';

// ---------- Testidentiteter (svarer til brokerens testbrugere) ----------
export interface TestIdentity {
  sub: string;
  name: string;
  firstName: string;
  description: string;
}
export const TEST_IDENTITIES: TestIdentity[] = [
  { sub: 'test-sub-inge', name: 'Inge Marie Hansen', firstName: 'Inge', description: 'Afsender i eksemplet (sofaen)' },
  { sub: 'test-sub-peter', name: 'Peter Holm Jensen', firstName: 'Peter', description: 'Sælger af sofaen' },
  { sub: 'test-sub-aisha', name: 'Aisha Nour Larsen', firstName: 'Aisha', description: 'Ekstra testperson' },
];

// ---------- Lagring ----------
interface StoredUser {
  id: string;
  identityRefHash: string; // hash af brokerens subject – aldrig CPR
  displayName: string | null;
  phone: string | null;
  createdAt: string;
  consents: { terms: string | null; privacy: string | null };
}
interface StoredParty extends VerifiedParty {
  identityRefHash: string;
  verificationEventId: string;
}
interface StoredRequest {
  id: string;
  shortId: string;
  senderId: string;
  recipientPhone: string;
  recipientLabel: string | null;
  message: string;
  messageSha256: string;
  sharedReference: string | null;
  mode: RequestMode;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
  resendCount: number;
  lastSentAt: string | null;
  smsStatus: IdentityRequestView['smsStatus'];
  codeHash: string | null;
  codeExpiresAt: string | null;
  sender: StoredParty | null;
  recipient: StoredParty | null;
  pendingReply: { reply: string; share: ShareChoice } | null;
  senderShare: ShareChoice;
  reply: string | null;
  receipt: Receipt | null;
  unread: boolean;
  openedAt: string | null;
  reports: number;
  deletedBySender: boolean;
}
interface MitIDTx {
  tx: string;
  state: string;
  nonce: string;
  purpose: MitIDPurpose;
  returnTo: string;
  requestId?: string;
  recipientToken?: string;
  createdAt: string;
  completedIdentity: TestIdentity | null;
  used: boolean;
}
interface DB {
  v: 1;
  users: Record<string, StoredUser>;
  session: { userId: string; authenticatedAt: string; expiresAt: string } | null;
  requests: Record<string, StoredRequest>;
  lookups: Record<string, { requestId: string; expiresAt: string; attempts: number }>;
  recipientTokens: Record<string, { requestId: string; expiresAt: string }>;
  mitid: Record<string, MitIDTx>;
  sms: SmsLogEntry[];
  pendingPhone: { phone: string; codeHash: string; expiresAt: string; attempts: number } | null;
  codeFailures: { count: number; lockedUntil: string | null };
  blocks: { senderId: string; phone: string }[];
  counters: { mitidAuths: number; technicalErrors: number; securityEvents: number; verifyDurationsSec: number[] };
  audit: { at: string; type: string; ref?: string }[];
  signing: { kid: string; privateJwk: JsonWebKey; publicJwk: JsonWebKey } | null;
}

const KEY = 'dem-mock-db-v1';

/**
 * DEMO-LEMPELSE (kun mock-tilstand i browseren):
 * Alle 6-cifrede koder accepteres, og telefonnummer-tjekket springes over, så demoen kan
 * afprøves uden adgang til SMS'erne. Den rigtige backend håndhæver altid koder og numre.
 */
export const DEMO_ANY_CODE = true;
const now = () => new Date();
const iso = (d: Date) => d.toISOString();
const addMin = (m: number) => iso(new Date(Date.now() + m * 60_000));
const SESSION_MINUTES = 30;
const CODE_TTL_MIN = REQUEST_TTL_HOURS * 60;
const DAILY_REQUEST_LIMIT = 10;
const RESEND_COOLDOWN_SEC = 60;

function empty(): DB {
  return {
    v: 1,
    users: {},
    session: null,
    requests: {},
    lookups: {},
    recipientTokens: {},
    mitid: {},
    sms: [],
    pendingPhone: null,
    codeFailures: { count: 0, lockedUntil: null },
    blocks: [],
    counters: { mitidAuths: 0, technicalErrors: 0, securityEvents: 0, verifyDurationsSec: [] },
    audit: [],
    signing: null,
  };
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DB) : empty();
  } catch {
    return empty();
  }
}
function save(db: DB, notify = true) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage kan være utilgængelig – demoen kører så kun i hukommelsen */
  }
  if (notify) window.dispatchEvent(new Event('dem-db-change'));
}
function audit(db: DB, type: string, ref?: string) {
  db.audit.push({ at: iso(now()), type, ref });
  if (db.audit.length > 500) db.audit.splice(0, db.audit.length - 500);
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

function step(r: StoredRequest, ev: RequestEvent) {
  r.status = transition(r.status, ev, { mode: r.mode, senderVerified: !!r.sender });
}

function expireIfNeeded(r: StoredRequest): boolean {
  if (isOpen(r.status) && r.status !== 'draft' && new Date(r.expiresAt) < now()) {
    step(r, 'expire');
    return true;
  }
  return false;
}

function requireSession(db: DB): StoredUser {
  const s = db.session;
  if (!s || new Date(s.expiresAt) < now()) {
    db.session = null;
    throw new ApiError('unauthenticated', 'Du er blevet logget ud. Log ind igen med MitID.');
  }
  // Glidende sessionsudløb
  s.expiresAt = addMin(SESSION_MINUTES);
  const u = db.users[s.userId];
  if (!u) throw new ApiError('unauthenticated', 'Ukendt bruger.');
  return u;
}

function ownRequest(db: DB, user: StoredUser, id: string): StoredRequest {
  const r = db.requests[id];
  // Samme fejl uanset om anmodningen ikke findes eller tilhører en anden (ingen oplysningslæk).
  if (!r || r.senderId !== user.id || r.deletedBySender) throw new ApiError('not_found', 'Anmodningen findes ikke.');
  expireIfNeeded(r);
  return r;
}

function publicParty(p: StoredParty | null): VerifiedParty | null {
  return p ? { verifiedAt: p.verifiedAt, share: p.share, verifiedName: p.verifiedName } : null;
}

function view(r: StoredRequest): IdentityRequestView {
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
    sender: publicParty(r.sender),
    recipient: publicParty(r.recipient),
    reply: r.reply,
    receipt: r.receipt,
    unread: r.unread,
  };
}

function nameFor(identity: TestIdentity, share: ShareChoice): string | null {
  if (share === 'verified_first_name') return identity.firstName;
  if (share === 'verified_full_name') return identity.name;
  return null;
}

// ---------- SMS-provider (simuleret) ----------
function smsBody(code: string) {
  return (
    'Du har modtaget en identitetsanmodning via Det Er Mig.\n\n' +
    `Åbn selv Det Er Mig via den officielle hjemmeside eller app, og indtast anmodningskode ${code}.\n\n` +
    'Vi beder aldrig om dine MitID-koder via SMS.'
  );
}

function sendSms(db: DB, r: StoredRequest, code: string) {
  const id = randomToken(8);
  // Testkonvention: numre der ender på 0000 fejler, så fejlflowet kan afprøves.
  const fails = r.recipientPhone.endsWith('0000');
  db.sms.unshift({ id, to: r.recipientPhone, body: smsBody(code), at: iso(now()), status: fails ? 'failed' : 'delivered' });
  r.smsStatus = 'sent';
  // Simulér leveringsrapport (webhook) fra provideren.
  setTimeout(() => {
    const d = load();
    const req = d.requests[r.id];
    if (!req) return;
    try {
      if (fails) {
        req.smsStatus = 'failed';
        step(req, 'sms_failed');
        d.counters.technicalErrors++;
      } else {
        req.smsStatus = 'delivered';
        step(req, 'sms_delivered');
      }
    } catch {
      /* sene leveringsrapporter ignoreres */
    }
    save(d);
  }, 1500);
}

async function issueCode(r: StoredRequest) {
  const code = randomDigits(6);
  r.codeHash = await sha256Hex(`code:${code}`);
  r.codeExpiresAt = r.expiresAt;
  return code;
}

// ---------- Signerede kvitteringer ----------
async function signingKey(db: DB) {
  if (!db.signing) {
    const k = await generateSigningKey();
    db.signing = { kid: `mock-${randomToken(4)}`, ...k };
  }
  return db.signing;
}

async function issueReceipt(db: DB, r: StoredRequest): Promise<Receipt> {
  const key = await signingKey(db);
  const issuedAt = iso(now());
  const expiresAt = iso(new Date(Date.now() + 90 * 24 * 3600_000));
  const receiptId = `rcpt_${randomToken(9)}`;
  const payload = canonicalJson({
    v: 1,
    iss: 'det-er-mig (MOCK)',
    kid: key.kid,
    receiptId,
    requestId: r.id,
    shortId: r.shortId,
    mode: r.mode,
    status: r.status,
    issuedAt,
    expiresAt,
    messageSha256: r.messageSha256,
    replySha256: r.reply ? await sha256Hex(r.reply) : null,
    recipient: r.recipient && {
      verifiedAt: r.recipient.verifiedAt,
      verificationEventId: r.recipient.verificationEventId,
      share: r.recipient.share,
      verifiedName: r.recipient.verifiedName,
    },
    sender: r.sender && {
      verifiedAt: r.sender.verifiedAt,
      verificationEventId: r.sender.verificationEventId,
      share: r.sender.share,
      verifiedName: r.sender.verifiedName,
    },
  });
  const signature = await signText(key.privateJwk, payload);
  return { receiptId, requestId: r.id, issuedAt, expiresAt, revoked: false, payload, signature, keyId: key.kid };
}

// ---------- Broker-simulator (bruges af /test-mitid siden) ----------
export const mockBroker = {
  getTx(tx: string) {
    const t = load().mitid[tx];
    return t ? { purpose: t.purpose, createdAt: t.createdAt } : null;
  },
  /** Svarer til at brugeren gennemfører MitID hos brokeren og sendes retur. */
  complete(tx: string, identity: TestIdentity): string {
    const db = load();
    const t = db.mitid[tx];
    if (!t || t.used) throw new ApiError('invalid_tx', 'Ukendt eller brugt login-forsøg.');
    t.completedIdentity = identity;
    save(db);
    // Brokeren sender retur med code + state; vi bruger tx som "code" i mocken.
    return `/mitid/retur?tx=${encodeURIComponent(tx)}&state=${encodeURIComponent(t.state)}`;
  },
  cancel(tx: string): string {
    const db = load();
    const t = db.mitid[tx];
    if (t) {
      t.used = true;
      save(db);
    }
    return `/mitid/retur?error=access_denied&tx=${encodeURIComponent(tx)}`;
  },
};

export function createMockApi(): Api {
  return {
    mode: 'mock',

    async getSession(): Promise<Session | null> {
      const db = load();
      const s = db.session;
      if (!s || new Date(s.expiresAt) < now()) return null;
      const u = db.users[s.userId];
      if (!u) return null;
      return {
        userId: u.id,
        displayName: u.displayName,
        phone: u.phone,
        authenticatedAt: s.authenticatedAt,
        onboarded: !!u.displayName && !!u.consents.terms,
      };
    },

    async logout() {
      const db = load();
      db.session = null;
      save(db);
    },

    async beginMitID(purpose, opts) {
      await wait(150);
      const db = load();
      if (purpose !== 'login' && purpose !== 'recipient_verify') requireSession(db);
      if (purpose === 'recipient_verify') {
        const rt = opts.recipientToken && db.recipientTokens[opts.recipientToken];
        if (!rt) throw new ApiError('invalid_token', 'Din session er udløbet. Indtast koden igen.');
      }
      const tx = randomToken(16);
      db.mitid[tx] = {
        tx,
        state: randomToken(16),
        nonce: randomToken(16),
        purpose,
        returnTo: opts.returnTo,
        requestId: opts.requestId,
        recipientToken: opts.recipientToken,
        createdAt: iso(now()),
        completedIdentity: null,
        used: false,
      };
      save(db);
      return `/test-mitid?tx=${encodeURIComponent(tx)}`;
    },

    async finishMitID(query) {
      await wait(400);
      const txId = new URLSearchParams(query).get('tx') ?? '';
      const db = load();
      const t = db.mitid[txId];
      // Svarer til server-side validering af state, nonce, signatur, iss, aud, exp.
      if (!t || t.used || !t.completedIdentity) {
        db.counters.securityEvents++;
        audit(db, 'mitid_invalid_tx');
        save(db);
        throw new ApiError('invalid_tx', 'MitID-bekræftelsen kunne ikke godkendes. Prøv igen.');
      }
      if (Date.now() - new Date(t.createdAt).getTime() > 10 * 60_000) {
        t.used = true;
        save(db);
        throw new ApiError('expired_tx', 'Det tog for lang tid. Start forfra.');
      }
      t.used = true; // engangsbrug – beskytter mod replay
      db.counters.mitidAuths++;
      const identity = t.completedIdentity;
      const refHash = await sha256Hex(`idref:${identity.sub}`);
      const nowIso = iso(now());

      if (t.purpose === 'login') {
        let user = Object.values(db.users).find((u) => u.identityRefHash === refHash);
        if (!user) {
          user = {
            id: `usr_${randomToken(9)}`,
            identityRefHash: refHash,
            displayName: null,
            phone: null,
            createdAt: nowIso,
            consents: { terms: null, privacy: null },
          };
          db.users[user.id] = user;
          audit(db, 'user_created', user.id);
        }
        db.session = { userId: user.id, authenticatedAt: nowIso, expiresAt: addMin(SESSION_MINUTES) };
        audit(db, 'login', user.id);
      }

      if (t.purpose === 'sender_verify') {
        const user = requireSession(db);
        if (user.identityRefHash !== refHash) {
          db.counters.securityEvents++;
          audit(db, 'sender_identity_mismatch', user.id);
          save(db);
          throw new ApiError('identity_mismatch', 'Du skal bekræfte dig med det samme MitID, som du er logget ind med.');
        }
        const r = ownRequest(db, user, t.requestId ?? '');
        if (r.status !== 'draft') throw new ApiError('invalid_state', 'Anmodningen er allerede sendt.');
        r.sender = {
          verifiedAt: nowIso,
          share: r.senderShare,
          verifiedName: nameFor(identity, r.senderShare),
          identityRefHash: refHash,
          verificationEventId: `ve_${randomToken(9)}`,
        };
        db.session!.authenticatedAt = nowIso;
        await doSend(db, r);
      }

      if (t.purpose === 'recipient_verify') {
        const rt = t.recipientToken && db.recipientTokens[t.recipientToken];
        if (!rt || new Date(rt.expiresAt) < now()) throw new ApiError('invalid_token', 'Din session er udløbet.');
        const r = db.requests[rt.requestId];
        expireIfNeeded(r);
        if (r.status !== 'awaiting_mitid' || !r.pendingReply) {
          throw new ApiError('invalid_state', 'Anmodningen kan ikke længere bekræftes.');
        }
        if (r.sender?.identityRefHash === refHash || db.users[r.senderId]?.identityRefHash === refHash) {
          db.counters.securityEvents++;
          audit(db, 'self_verification_blocked', r.id);
          save(db);
          throw new ApiError('self_verify', 'Du kan ikke bekræfte en anmodning, du selv har sendt.');
        }
        r.recipient = {
          verifiedAt: nowIso,
          share: r.pendingReply.share,
          verifiedName: nameFor(identity, r.pendingReply.share),
          identityRefHash: refHash,
          verificationEventId: `ve_${randomToken(9)}`,
        };
        r.reply = r.pendingReply.reply;
        r.pendingReply = null;
        step(r, 'recipient_verified');
        r.receipt = await issueReceipt(db, r);
        r.unread = true;
        if (r.openedAt) {
          db.counters.verifyDurationsSec.push(Math.round((Date.now() - new Date(r.openedAt).getTime()) / 1000));
        }
        audit(db, 'recipient_verified', r.id);
      }

      save(db);
      return { purpose: t.purpose, returnTo: t.returnTo };
    },

    async completeOnboarding({ displayName, acceptedTerms, acceptedPrivacy }) {
      await wait();
      const db = load();
      const u = requireSession(db);
      const name = displayName.trim();
      if (name.length < 2 || name.length > 30) throw new ApiError('invalid', 'Skriv et navn på 2-30 tegn.');
      if (!acceptedTerms || !acceptedPrivacy) throw new ApiError('consent', 'Du skal acceptere vilkår og privatlivspolitik.');
      u.displayName = name;
      u.consents = { terms: iso(now()), privacy: iso(now()) };
      audit(db, 'consent_recorded', u.id);
      save(db);
      return (await this.getSession())!;
    },

    async startPhoneVerification(phone) {
      await wait();
      const db = load();
      requireSession(db);
      const p = normalizeDanishPhone(phone);
      if (!p) throw new ApiError('invalid_phone', 'Skriv et dansk mobilnummer med 8 cifre.');
      const code = randomDigits(6);
      db.pendingPhone = { phone: p, codeHash: await sha256Hex(`phone:${code}`), expiresAt: addMin(10), attempts: 0 };
      db.sms.unshift({
        id: randomToken(8),
        to: p,
        body: `Din kode til Det Er Mig er ${code}. Den udløber om 10 minutter. Del den aldrig med andre.`,
        at: iso(now()),
        status: 'delivered',
      });
      save(db);
    },

    async confirmPhoneVerification(code) {
      await wait();
      const db = load();
      const u = requireSession(db);
      const p = db.pendingPhone;
      if (!p || new Date(p.expiresAt) < now()) throw new ApiError('expired', 'Koden er udløbet. Send en ny.');
      if (++p.attempts > 5) {
        db.pendingPhone = null;
        save(db);
        throw new ApiError('locked', 'For mange forsøg. Send en ny kode.');
      }
      const demoOk = DEMO_ANY_CODE && /^\d{6}$/.test(code.trim());
      if (!demoOk && (await sha256Hex(`phone:${code.trim()}`)) !== p.codeHash) {
        save(db);
        throw new ApiError('wrong_code', 'Koden passer ikke. Prøv igen.');
      }
      u.phone = p.phone;
      db.pendingPhone = null;
      save(db);
      return (await this.getSession())!;
    },

    async updateDisplayName(name) {
      const db = load();
      const u = requireSession(db);
      const n = name.trim();
      if (n.length < 2 || n.length > 30) throw new ApiError('invalid', 'Skriv et navn på 2-30 tegn.');
      u.displayName = n;
      save(db);
      return (await this.getSession())!;
    },

    async createDraft(input: CreateRequestInput) {
      await wait();
      const db = load();
      const u = requireSession(db);
      const phone = normalizeDanishPhone(input.phone);
      if (!phone) throw new ApiError('invalid_phone', 'Skriv et dansk mobilnummer med 8 cifre.');
      if (u.phone && u.phone === phone) throw new ApiError('own_phone', 'Du kan ikke sende en anmodning til dit eget nummer.');
      const message = input.message.trim();
      if (!message) throw new ApiError('invalid', 'Skriv en kort besked.');
      if (message.length > 250) throw new ApiError('invalid', 'Beskeden må højst være 250 tegn.');
      const since = Date.now() - 24 * 3600_000;
      const recent = Object.values(db.requests).filter(
        (r) => r.senderId === u.id && new Date(r.createdAt).getTime() > since,
      ).length;
      if (recent >= DAILY_REQUEST_LIMIT) {
        db.counters.securityEvents++;
        save(db);
        throw new ApiError('rate_limited', `Du kan højst sende ${DAILY_REQUEST_LIMIT} anmodninger i døgnet.`);
      }
      const id = `req_${randomToken(12)}`;
      const r: StoredRequest = {
        id,
        shortId: shortRequestId(),
        senderId: u.id,
        recipientPhone: phone,
        recipientLabel: input.recipientLabel?.trim().slice(0, 40) || null,
        message,
        messageSha256: await sha256Hex(message),
        sharedReference: input.sharedReference?.trim().slice(0, 40) || null,
        mode: input.mode,
        status: 'draft',
        createdAt: iso(now()),
        expiresAt: addMin(CODE_TTL_MIN),
        resendCount: 0,
        lastSentAt: null,
        smsStatus: null,
        codeHash: null,
        codeExpiresAt: null,
        sender: null,
        recipient: null,
        pendingReply: null,
        senderShare: input.senderShare ?? 'confirmation_only',
        reply: null,
        receipt: null,
        unread: false,
        openedAt: null,
        reports: 0,
        deletedBySender: false,
      };
      db.requests[id] = r;
      audit(db, 'request_draft', id);
      save(db);
      return view(r);
    },

    async sendRequest(id) {
      await wait();
      const db = load();
      const u = requireSession(db);
      const r = ownRequest(db, u, id);
      if (r.mode === 'mutual' && !r.sender) {
        throw new ApiError('needs_mitid', 'Bekræft dig selv med MitID for at sende en gensidig anmodning.');
      }
      await doSend(db, r);
      save(db);
      return view(r);
    },

    async listRequests() {
      await wait(120);
      const db = load();
      const u = requireSession(db);
      const list = Object.values(db.requests).filter((r) => r.senderId === u.id && !r.deletedBySender);
      const changed = list.map(expireIfNeeded).some(Boolean);
      save(db, changed);
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(view);
    },

    async getRequest(id) {
      const db = load();
      const u = requireSession(db);
      const r = ownRequest(db, u, id);
      save(db, false);
      return view(r);
    },

    async markRead(id) {
      const db = load();
      const u = requireSession(db);
      const r = ownRequest(db, u, id);
      if (r.unread) {
        r.unread = false;
        save(db);
      }
    },

    async cancelRequest(id) {
      await wait();
      const db = load();
      const u = requireSession(db);
      const r = ownRequest(db, u, id);
      step(r, 'sender_cancelled');
      r.codeHash = null;
      audit(db, 'request_cancelled', id);
      save(db);
      return view(r);
    },

    async resendRequest(id) {
      await wait();
      const db = load();
      const u = requireSession(db);
      const r = ownRequest(db, u, id);
      if (!['sent', 'delivered', 'failed'].includes(r.status)) {
        throw new ApiError('invalid_state', 'Anmodningen kan ikke sendes igen nu.');
      }
      if (r.resendCount >= MAX_RESENDS) throw new ApiError('limit', `Du kan højst gensende ${MAX_RESENDS} gange.`);
      if (r.lastSentAt && Date.now() - new Date(r.lastSentAt).getTime() < RESEND_COOLDOWN_SEC * 1000) {
        throw new ApiError('cooldown', 'Vent et minut, før du sender igen.');
      }
      if (r.status === 'failed') r.status = 'sent'; // ny forsendelse
      r.resendCount++;
      r.lastSentAt = iso(now());
      const code = await issueCode(r);
      sendSms(db, r, code);
      audit(db, 'request_resent', id);
      save(db);
      return view(r);
    },

    async reportRequest(id, reason) {
      const db = load();
      const u = requireSession(db);
      const r = ownRequest(db, u, id);
      r.reports++;
      audit(db, `abuse_report_by_sender:${reason.slice(0, 40)}`, id);
      save(db);
    },

    async deleteRequest(id) {
      const db = load();
      const u = requireSession(db);
      const r = ownRequest(db, u, id);
      if (isOpen(r.status) && r.status !== 'draft') {
        throw new ApiError('invalid_state', 'Annullér anmodningen, før du sletter den.');
      }
      // Personlige beskeder slettes; et minimalt revisionsspor bevares.
      r.deletedBySender = true;
      r.message = '';
      r.reply = null;
      r.sharedReference = null;
      audit(db, 'request_deleted', id);
      save(db);
    },

    async verifyReceipt(receipt) {
      const db = load();
      if (!db.signing || receipt.keyId !== db.signing.kid) return false;
      const ok = await verifyText(db.signing.publicJwk, receipt.payload, receipt.signature);
      const stored = db.requests[receipt.requestId]?.receipt;
      const revoked = !stored || stored.revoked || stored.receiptId !== receipt.receiptId;
      return ok && !revoked && new Date(receipt.expiresAt) > now();
    },

    // ----- Modtager -----
    async lookupCode(code) {
      await wait(300);
      const db = load();
      const cf = db.codeFailures;
      if (cf.lockedUntil && new Date(cf.lockedUntil) > now()) {
        throw new ApiError('locked', 'For mange forkerte forsøg. Vent 15 minutter, og prøv igen.');
      }
      const clean = code.replace(/\s/g, '');
      const hash = await sha256Hex(`code:${clean}`);
      let r = Object.values(db.requests).find((x) => x.codeHash === hash);
      if (!r && DEMO_ANY_CODE && /^\d{6}$/.test(clean)) {
        // Demo: enhver kode åbner den nyeste åbne anmodning.
        Object.values(db.requests).forEach(expireIfNeeded);
        r = Object.values(db.requests)
          .filter((x) => isOpen(x.status) && x.status !== 'draft')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        if (!r) {
          save(db);
          throw new ApiError('invalid_code', 'Der er ingen åbne anmodninger i demoen. Send en anmodning først.');
        }
      }
      if (r) expireIfNeeded(r);
      if (!r || !isOpen(r.status) || r.status === 'draft' || (r.codeExpiresAt && new Date(r.codeExpiresAt) < now())) {
        cf.count++;
        if (cf.count >= 5) {
          cf.lockedUntil = addMin(15);
          cf.count = 0;
          db.counters.securityEvents++;
          audit(db, 'code_bruteforce_lock');
        }
        save(db);
        // Generisk svar – afslører ikke om koden har eksisteret.
        throw new ApiError('invalid_code', 'Koden passer ikke, eller anmodningen er udløbet.');
      }
      cf.count = 0;
      const lookupToken = randomToken(16);
      db.lookups[lookupToken] = { requestId: r.id, expiresAt: addMin(10), attempts: 0 };
      save(db);
      return { lookupToken };
    },

    async openRequest(lookupToken, phone) {
      await wait(300);
      const db = load();
      const l = db.lookups[lookupToken];
      if (!l || new Date(l.expiresAt) < now()) throw new ApiError('expired', 'Start forfra og indtast koden igen.');
      const r = db.requests[l.requestId];
      const p = normalizeDanishPhone(phone);
      if (!p || (p !== r.recipientPhone && !DEMO_ANY_CODE)) {
        l.attempts++;
        if (l.attempts >= 3) {
          delete db.lookups[lookupToken];
          db.counters.securityEvents++;
          audit(db, 'recipient_phone_mismatch_lock', r.id);
        }
        save(db);
        throw new ApiError('phone_mismatch', 'Nummeret passer ikke med anmodningen. Skriv det nummer, SMS’en kom til.');
      }
      if (db.blocks.some((b) => b.senderId === r.senderId && b.phone === r.recipientPhone)) {
        throw new ApiError('blocked', 'Du har blokeret anmodninger fra denne afsender.');
      }
      delete db.lookups[lookupToken];
      const token = randomToken(24);
      db.recipientTokens[token] = { requestId: r.id, expiresAt: addMin(30) };
      if (!r.openedAt) r.openedAt = iso(now());
      step(r, 'recipient_opened');
      audit(db, 'recipient_opened', r.id);
      save(db);
      return recipientView(db, token);
    },

    async getRecipientView(token) {
      const db = load();
      return recipientView(db, token);
    },

    async prepareRecipientVerification(token, { reply, share }) {
      await wait();
      const db = load();
      const r = recipientRequest(db, token);
      const text = reply.trim();
      if (!text) throw new ApiError('invalid', 'Skriv en kort kvittering.');
      if (text.length > 250) throw new ApiError('invalid', 'Kvitteringen må højst være 250 tegn.');
      if (r.status === 'awaiting_mitid') step(r, 'recipient_mitid_aborted');
      r.pendingReply = { reply: text, share };
      step(r, 'recipient_started_mitid');
      save(db);
    },

    async recipientDecline(token) {
      await wait();
      const db = load();
      const r = recipientRequest(db, token);
      step(r, 'recipient_declined');
      r.codeHash = null;
      r.unread = true;
      audit(db, 'recipient_declined', r.id);
      save(db);
    },

    async recipientReport(token, reason, block) {
      await wait();
      const db = load();
      const r = recipientRequest(db, token);
      r.reports++;
      if (isOpen(r.status)) step(r, 'recipient_declined');
      r.codeHash = null;
      r.unread = true;
      if (block) db.blocks.push({ senderId: r.senderId, phone: r.recipientPhone });
      audit(db, `abuse_report:${reason.slice(0, 40)}`, r.id);
      save(db);
    },

    async exportMyData() {
      const db = load();
      const u = requireSession(db);
      const reqs = Object.values(db.requests).filter((r) => r.senderId === u.id && !r.deletedBySender);
      return JSON.stringify(
        {
          exportedAt: iso(now()),
          note: 'Dataudtræk fra Det Er Mig (demo). CPR-nummer og MitID-oplysninger opbevares ikke.',
          user: { id: u.id, displayName: u.displayName, phone: u.phone, createdAt: u.createdAt, consents: u.consents },
          requests: reqs.map(view),
        },
        null,
        2,
      );
    },

    async deleteAccount() {
      const db = load();
      const u = requireSession(db);
      Object.values(db.requests)
        .filter((r) => r.senderId === u.id)
        .forEach((r) => delete db.requests[r.id]);
      delete db.users[u.id];
      db.session = null;
      audit(db, 'account_deleted');
      save(db);
    },

    async adminStats(): Promise<AdminStats> {
      const db = load();
      const reqs = Object.values(db.requests);
      if (reqs.map(expireIfNeeded).some(Boolean)) save(db);
      const sent = reqs.filter((r) => r.status !== 'draft');
      const verified = reqs.filter((r) => r.status === 'verified' || r.status === 'mutually_verified');
      const d = db.counters.verifyDurationsSec;
      const smsSent = db.sms.length;
      // Hypotetiske enhedspriser – skal erstattes af faktiske priser fra aftalerne.
      const SMS_DKK = 0.35;
      const MITID_DKK = 2.0;
      const cost = smsSent * SMS_DKK + db.counters.mitidAuths * MITID_DKK;
      return {
        users: Object.keys(db.users).length,
        requests: sent.length,
        verified: verified.length,
        declined: reqs.filter((r) => r.status === 'declined').length,
        completionRate: sent.length ? verified.length / sent.length : 0,
        avgVerifySeconds: d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : null,
        smsSent,
        mitidAuths: db.counters.mitidAuths,
        costPerVerificationDkk: verified.length ? cost / verified.length : null,
        revenueDkk: 0,
        abuseReports: reqs.reduce((a, r) => a + r.reports, 0),
        technicalErrors: db.counters.technicalErrors,
        securityEvents: db.counters.securityEvents,
      };
    },

    async demoSmsLog() {
      return load().sms;
    },

    async demoReset() {
      localStorage.removeItem(KEY);
      window.dispatchEvent(new Event('dem-db-change'));
    },
  };
}

async function doSend(db: DB, r: StoredRequest) {
  if (r.status !== 'draft') throw new ApiError('invalid_state', 'Anmodningen er allerede sendt.');
  if (db.blocks.some((b) => b.senderId === r.senderId && b.phone === r.recipientPhone)) {
    // Afsløres ikke for afsenderen; anmodningen "fejler" blot.
    step(r, 'send');
    step(r, 'sms_failed');
    r.smsStatus = 'failed';
    return;
  }
  step(r, 'send');
  r.expiresAt = addMin(CODE_TTL_MIN);
  r.lastSentAt = iso(now());
  const code = await issueCode(r);
  sendSms(db, r, code);
  audit(db, 'request_sent', r.id);
}

function recipientRequest(db: DB, token: string): StoredRequest {
  const t = db.recipientTokens[token];
  if (!t || new Date(t.expiresAt) < now()) throw new ApiError('expired', 'Din session er udløbet. Indtast koden igen.');
  const r = db.requests[t.requestId];
  if (!r) throw new ApiError('expired', 'Anmodningen findes ikke længere.');
  expireIfNeeded(r);
  return r;
}

function recipientView(db: DB, token: string): RecipientView {
  const r = recipientRequest(db, token);
  const sender = db.users[r.senderId];
  return {
    token,
    senderDisplayName: sender?.displayName ?? 'Ukendt',
    senderAuthenticated: true, // afsendere kan kun oprette anmodninger efter MitID-login
    senderVerifiedName: r.sender?.verifiedName ?? null,
    message: r.message,
    sharedReference: r.sharedReference,
    createdAt: r.createdAt,
    mode: r.mode,
    status: r.status,
    reply: r.reply,
  };
}
