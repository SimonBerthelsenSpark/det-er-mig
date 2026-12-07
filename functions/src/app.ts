/** HTTP-lag (Express). Tynd oversættelse mellem HTTP og Service. */
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import type { Config } from './config.js';
import { AppError } from './errors.js';
import { keyedHash, safeEqual } from './security/crypto.js';
import type { Service } from './service.js';
import type { SmsProvider } from './sms/index.js';

const SID = 'dem_sid';
const CSRF = 'dem_csrf';

function cookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const share = z.enum(['confirmation_only', 'verified_first_name', 'verified_full_name']);
const schemas = {
  begin: z.object({
    purpose: z.enum(['login', 'sender_verify', 'recipient_verify']),
    returnTo: z.string().max(200),
    requestId: z.string().max(80).optional(),
    recipientToken: z.string().max(100).optional(),
  }),
  finish: z.object({ query: z.string().max(4000) }),
  onboarding: z.object({ displayName: z.string().max(60), acceptedTerms: z.boolean(), acceptedPrivacy: z.boolean() }),
  create: z.object({
    phone: z.string().max(20),
    recipientLabel: z.string().max(40).optional(),
    message: z.string().max(250),
    mode: z.enum(['recipient_only', 'mutual']),
    sharedReference: z.string().max(40).optional(),
    senderShare: share.optional(),
  }),
  prepare: z.object({ token: z.string().max(100), reply: z.string().max(250), share }),
};

export function createApp(c: Config, svc: Service, sms: SmsProvider) {
  const app = express();
  const secure = c.APP_ENV !== 'development';
  const appOrigin = new URL(c.PUBLIC_APP_URL).origin;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
  app.use(express.json({ limit: '16kb' }));
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const clientKey = (req: Request) => keyedHash(c.CODE_PEPPER, 'ip', req.ip ?? 'unknown');
  const sid = (req: Request) => cookies(req)[SID];

  const setSessionCookies = (res: Response, id: string, csrf: string) => {
    const base = `Path=/; SameSite=Strict; Max-Age=${12 * 3600}${secure ? '; Secure' : ''}`;
    res.append('Set-Cookie', `${SID}=${id}; HttpOnly; ${base}`);
    res.append('Set-Cookie', `${CSRF}=${csrf}; ${base}`);
  };
  const clearCookies = (res: Response) => {
    res.append('Set-Cookie', `${SID}=; Path=/; Max-Age=0`);
    res.append('Set-Cookie', `${CSRF}=; Path=/; Max-Age=0`);
  };

  /** CSRF: Origin-tjek på alle muterende kald + double-submit token på sessionsbaserede kald. */
  const csrf = async (req: Request, _res: Response, next: NextFunction) => {
    if (req.method === 'GET' || req.path.startsWith('/webhooks/')) return next();
    const origin = req.headers.origin;
    if (origin && origin !== appOrigin) return next(new AppError(403, 'bad_origin', 'Ugyldig oprindelse.'));
    const s = await svc.getSession(sid(req)).catch(() => null);
    if (s) {
      const header = String(req.headers['x-csrf-token'] ?? '');
      if (!header || !safeEqual(header, s.session.csrf)) return next(new AppError(403, 'csrf', 'Siden er udløbet. Genindlæs og prøv igen.'));
    }
    next();
  };
  app.use(csrf);

  const h =
    (fn: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(req, res)
        .then((out) => (out === undefined ? res.status(204).end() : res.json(out)))
        .catch(next);

  const r = express.Router();
  r.get('/health', h(async () => ({ ok: true, env: c.APP_ENV })));

  r.get('/session', h(async (req) => {
    const s = await svc.requireSession(sid(req));
    return svc.sessionView(s.user, s.session);
  }));
  r.post('/session/logout', h(async (req, res) => {
    await svc.logout(sid(req));
    clearCookies(res);
  }));

  r.post('/mitid/begin', h(async (req) => {
    const b = schemas.begin.parse(req.body);
    return { url: await svc.beginMitID(b.purpose, b, sid(req), clientKey(req)) };
  }));
  r.post('/mitid/finish', h(async (req, res) => {
    const { query } = schemas.finish.parse(req.body);
    const out = await svc.finishMitID(query.replace(/^\?/, ''), sid(req));
    if ('newSessionId' in out && out.newSessionId) setSessionCookies(res, out.newSessionId, out.csrf!);
    return { purpose: out.purpose, returnTo: out.returnTo };
  }));

  r.post('/me/onboarding', h(async (req) => svc.completeOnboarding(sid(req), schemas.onboarding.parse(req.body))));
  r.patch('/me', h(async (req) => svc.updateDisplayName(sid(req), z.object({ displayName: z.string().max(60) }).parse(req.body).displayName)));
  r.post('/me/phone/start', h(async (req) => svc.startPhoneVerification(sid(req), z.object({ phone: z.string().max(20) }).parse(req.body).phone)));
  r.post('/me/phone/confirm', h(async (req) => svc.confirmPhoneVerification(sid(req), z.object({ code: z.string().max(10) }).parse(req.body).code)));
  r.get('/me/export', h(async (req) => svc.exportMyData(sid(req))));
  r.delete('/me', h(async (req, res) => {
    await svc.deleteAccount(sid(req));
    clearCookies(res);
  }));

  r.post('/requests', h(async (req) => svc.createDraft(sid(req), schemas.create.parse(req.body))));
  r.get('/requests', h(async (req) => svc.listRequests(sid(req))));
  r.get('/requests/:id', h(async (req) => svc.getRequest(sid(req), String(req.params.id))));
  r.post('/requests/:id/send', h(async (req) => svc.sendRequest(sid(req), String(req.params.id))));
  r.post('/requests/:id/read', h(async (req) => svc.markRead(sid(req), String(req.params.id))));
  r.post('/requests/:id/cancel', h(async (req) => svc.cancelRequest(sid(req), String(req.params.id))));
  r.post('/requests/:id/resend', h(async (req) => svc.resendRequest(sid(req), String(req.params.id))));
  r.post('/requests/:id/report', h(async (req) => svc.reportRequest(sid(req), String(req.params.id), String(req.body?.reason ?? ''))));
  r.delete('/requests/:id', h(async (req) => svc.deleteRequest(sid(req), String(req.params.id))));
  r.post('/receipts/verify', h(async (req) => ({ valid: await svc.verifyReceipt(req.body) })));

  r.post('/respond/lookup', h(async (req) => svc.lookupCode(String(req.body?.code ?? ''), clientKey(req))));
  r.post('/respond/open', h(async (req) => svc.openRequest(String(req.body?.lookupToken ?? ''), String(req.body?.phone ?? ''))));
  r.post('/respond/view', h(async (req) => svc.recipientView(String(req.body?.token ?? ''))));
  r.post('/respond/prepare', h(async (req) => {
    const b = schemas.prepare.parse(req.body);
    return svc.prepareRecipientVerification(b.token, b);
  }));
  r.post('/respond/decline', h(async (req) => svc.recipientDecline(String(req.body?.token ?? ''))));
  r.post('/respond/report', h(async (req) => svc.recipientReport(String(req.body?.token ?? ''), String(req.body?.reason ?? ''), !!req.body?.block)));

  r.get('/admin/stats', h(async (req) => svc.adminStats(sid(req))));

  r.post('/webhooks/sms-status', h(async (req) => {
    const update = sms.parseStatusWebhook({ url: `${c.API_PUBLIC_URL}/webhooks/sms-status`, headers: req.headers, body: req.body });
    if (!update) throw new AppError(403, 'bad_signature', 'Ugyldig signatur.');
    await svc.handleSmsStatus(update);
  }));

  app.use('/api', r);

  // Fejlhåndtering – ingen stack traces eller interne detaljer til klienten.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) return res.status(err.status).json({ code: err.code, message: err.message });
    if (err instanceof z.ZodError) return res.status(400).json({ code: 'invalid', message: 'Ugyldige oplysninger.' });
    console.error('[unhandled]', err instanceof Error ? err.message : err);
    res.status(500).json({ code: 'server_error', message: 'Noget gik galt. Prøv igen om lidt.' });
  });
  return app;
}
