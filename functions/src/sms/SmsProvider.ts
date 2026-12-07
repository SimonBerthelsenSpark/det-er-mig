/** Udskifteligt SMS-provider-interface. */
export interface SmsSendResult {
  providerMessageId: string;
  status: 'queued' | 'sent' | 'failed';
  /** Antal SMS-segmenter, hvis provideren oplyser det (til omkostningsregistrering). */
  segments: number | null;
  costDkk: number | null;
}

export interface SmsStatusUpdate {
  providerMessageId: string;
  status: 'sent' | 'delivered' | 'failed';
  errorCode: string | null;
}

export interface SmsProvider {
  readonly name: string;
  readonly simulated: boolean;
  send(to: string, body: string, opts: { statusCallbackUrl: string }): Promise<SmsSendResult>;
  /** Validerer og fortolker en leveringsrapport (webhook). Returnerer null hvis ugyldig. */
  parseStatusWebhook(req: { url: string; headers: Record<string, string | string[] | undefined>; body: Record<string, string> }): SmsStatusUpdate | null;
}

/** SMS-tekst. Indeholder ALDRIG link eller afsenderens personlige besked (anti-phishing). */
export function requestSmsBody(code: string): string {
  return (
    'Du har modtaget en identitetsanmodning via Det Er Mig.\n\n' +
    `Åbn selv Det Er Mig via den officielle hjemmeside eller app, og indtast anmodningskode ${code}.\n\n` +
    'Vi beder aldrig om dine MitID-koder via SMS.'
  );
}
