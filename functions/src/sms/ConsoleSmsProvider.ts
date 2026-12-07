/** ⚠️ Kun development: skriver SMS’er til loggen i stedet for at sende dem. */
import { randomUUID } from 'node:crypto';
import type { SmsProvider, SmsSendResult } from './SmsProvider.js';
import type { AppEnv } from '../config.js';

export class ConsoleSmsProvider implements SmsProvider {
  readonly name = 'console';
  readonly simulated = true;
  readonly outbox: { to: string; body: string }[] = [];
  constructor(env: AppEnv) {
    if (env === 'production') throw new Error('ConsoleSmsProvider er forbudt i production.');
  }
  async send(to: string, body: string): Promise<SmsSendResult> {
    this.outbox.push({ to, body });
    if (process.env.APP_ENV === 'development') console.info(`[SMS → ${to}]\n${body}`);
    return { providerMessageId: `console-${randomUUID()}`, status: to.endsWith('0000') ? 'failed' : 'sent', segments: 1, costDkk: 0 };
  }
  parseStatusWebhook() {
    return null;
  }
}
