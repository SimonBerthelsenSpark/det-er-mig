/**
 * Twilio Programmable Messaging via REST.
 * Dokumentation: https://www.twilio.com/docs/messaging/api/message-resource
 * Webhook-signatur: https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SmsProvider, SmsSendResult, SmsStatusUpdate } from './SmsProvider.js';

export class TwilioSmsProvider implements SmsProvider {
  readonly name = 'twilio';
  readonly simulated = false;
  constructor(private o: { accountSid: string; authToken: string; messagingServiceSid: string }) {}

  async send(to: string, body: string, { statusCallbackUrl }: { statusCallbackUrl: string }): Promise<SmsSendResult> {
    const form = new URLSearchParams({ To: to, MessagingServiceSid: this.o.messagingServiceSid, Body: body, StatusCallback: statusCallbackUrl });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.o.accountSid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.o.accountSid}:${this.o.authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
    });
    const data = (await res.json().catch(() => ({}))) as { sid?: string; status?: string; num_segments?: string; price?: string | null };
    if (!res.ok || !data.sid) {
      return { providerMessageId: data.sid ?? '', status: 'failed', segments: null, costDkk: null };
    }
    return {
      providerMessageId: data.sid,
      status: data.status === 'failed' ? 'failed' : 'queued',
      segments: data.num_segments ? Number(data.num_segments) : null,
      costDkk: null, // Twilio prissætter typisk i USD og efterfølgende – afstemmes via usage-API/faktura.
    };
  }

  parseStatusWebhook({ url, headers, body }: { url: string; headers: Record<string, string | string[] | undefined>; body: Record<string, string> }): SmsStatusUpdate | null {
    const sig = String(headers['x-twilio-signature'] ?? '');
    const data = url + Object.keys(body).sort().map((k) => k + body[k]).join('');
    const expected = createHmac('sha1', this.o.authToken).update(data).digest('base64');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const s = body.MessageStatus;
    const status = s === 'delivered' ? 'delivered' : s === 'failed' || s === 'undelivered' ? 'failed' : s === 'sent' ? 'sent' : null;
    if (!status || !body.MessageSid) return null;
    return { providerMessageId: body.MessageSid, status, errorCode: body.ErrorCode ?? null };
  }
}
