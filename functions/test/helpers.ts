import { loadConfig } from '../src/config.js';
import { MockIdentityProvider } from '../src/identity/MockIdentityProvider.js';
import { LocalDevSigner } from '../src/receipts/Signer.js';
import { Service } from '../src/service.js';
import { ConsoleSmsProvider } from '../src/sms/ConsoleSmsProvider.js';
import { MemoryStore } from '../src/store/MemoryStore.js';

export const DEV_ENV = {
  APP_ENV: 'development',
  PUBLIC_APP_URL: 'http://localhost:5173',
  API_PUBLIC_URL: 'http://localhost:8080/api',
  IDENTITY_PROVIDER: 'mock',
  SMS_PROVIDER: 'console',
  RECEIPT_SIGNER: 'local-dev',
  CODE_PEPPER: 'x'.repeat(40),
  ADMIN_USER_IDS: '',
} as const;

export function setup(extra: Record<string, string> = {}) {
  const c = loadConfig({ ...DEV_ENV, ...extra } as unknown as NodeJS.ProcessEnv);
  const store = new MemoryStore();
  const sms = new ConsoleSmsProvider('development');
  const idp = new MockIdentityProvider('development', 'http://localhost:5173/test-mitid-dev');
  const svc = new Service(c, store, idp, sms, new LocalDevSigner('development'));

  /** Gennemfører et (simuleret) MitID-flow som en bestemt testperson. */
  async function mitid(
    purpose: 'login' | 'sender_verify' | 'recipient_verify',
    who: string,
    opts: { sid?: string; requestId?: string; recipientToken?: string } = {},
  ) {
    const url = new URL(await svc.beginMitID(purpose, { returnTo: '/app', ...opts }, opts.sid, 'ip1'));
    const state = url.searchParams.get('state')!;
    return svc.finishMitID(`code=${who}&state=${state}`, opts.sid);
  }

  async function login(who: string, name: string) {
    const out = await mitid('login', who);
    const sid = (out as { newSessionId: string }).newSessionId;
    await svc.completeOnboarding(sid, { displayName: name, acceptedTerms: true, acceptedPrivacy: true });
    return sid;
  }

  const lastCode = () => /anmodningskode (\d{6})/.exec(sms.outbox.at(-1)!.body)![1];
  return { c, svc, store, sms, mitid, login, lastCode };
}
