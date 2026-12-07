/**
 * Det Er Mig – fælles domænemodel.
 *
 * Bruges af både frontend (visning) og backend (håndhævelse).
 * Backend er ALTID den autoritative kilde: frontend må kun bruge
 * state machinen til at vise knapper, aldrig til at afgøre en verificering.
 */

export type RequestStatus =
  | 'draft' // Kladde
  | 'sent' // Sendt (SMS overgivet til provider)
  | 'delivered' // Leveret (leveringsrapport modtaget)
  | 'awaiting_response' // Afventer svar (modtager har åbnet anmodningen)
  | 'awaiting_mitid' // Afventer MitID (modtager er sendt til brokeren)
  | 'verified' // Identitet bekræftet
  | 'mutually_verified' // Gensidigt bekræftet
  | 'declined' // Afvist
  | 'expired' // Udløbet
  | 'cancelled' // Annulleret
  | 'failed'; // Fejlet

export type RequestMode = 'recipient_only' | 'mutual';

export type RequestEvent =
  | 'send'
  | 'sms_delivered'
  | 'sms_failed'
  | 'recipient_opened'
  | 'recipient_started_mitid'
  | 'recipient_mitid_aborted'
  | 'recipient_verified'
  | 'recipient_declined'
  | 'sender_cancelled'
  | 'expire';

export const STATUS_LABEL: Record<RequestStatus, string> = {
  draft: 'Kladde',
  sent: 'Sendt',
  delivered: 'Leveret',
  awaiting_response: 'Afventer svar',
  awaiting_mitid: 'Afventer MitID',
  verified: 'Identitet bekræftet',
  mutually_verified: 'Gensidigt bekræftet',
  declined: 'Afvist',
  expired: 'Udløbet',
  cancelled: 'Annulleret',
  failed: 'Fejlet',
};

export const OPEN_STATUSES: readonly RequestStatus[] = [
  'draft',
  'sent',
  'delivered',
  'awaiting_response',
  'awaiting_mitid',
];

export const FINAL_STATUSES: readonly RequestStatus[] = [
  'verified',
  'mutually_verified',
  'declined',
  'expired',
  'cancelled',
  'failed',
];

export function isOpen(s: RequestStatus): boolean {
  return OPEN_STATUSES.includes(s);
}

export class InvalidTransitionError extends Error {
  constructor(from: RequestStatus, event: RequestEvent) {
    super(`Ugyldig overgang: ${event} fra ${from}`);
    this.name = 'InvalidTransitionError';
  }
}

/**
 * Eksplicit state machine for en identitetsanmodning.
 * Kaster InvalidTransitionError ved enhver overgang, der ikke er tilladt.
 */
export function transition(
  from: RequestStatus,
  event: RequestEvent,
  ctx: { mode: RequestMode; senderVerified: boolean },
): RequestStatus {
  const reachable = ['sent', 'delivered', 'awaiting_response', 'awaiting_mitid'];
  switch (event) {
    case 'send':
      if (from === 'draft') return 'sent';
      break;
    case 'sms_delivered':
      if (from === 'sent') return 'delivered';
      // Leveringsrapporter kan komme sent – ignorér dem stille i senere tilstande.
      if (from !== 'draft' && from !== 'failed') return from;
      break;
    case 'sms_failed':
      if (from === 'sent' || from === 'delivered') return 'failed';
      break;
    case 'recipient_opened':
      if (from === 'sent' || from === 'delivered') return 'awaiting_response';
      if (from === 'awaiting_response' || from === 'awaiting_mitid') return from;
      break;
    case 'recipient_started_mitid':
      if (from === 'awaiting_response') return 'awaiting_mitid';
      break;
    case 'recipient_mitid_aborted':
      if (from === 'awaiting_mitid') return 'awaiting_response';
      break;
    case 'recipient_verified':
      if (from === 'awaiting_mitid') {
        return ctx.mode === 'mutual' && ctx.senderVerified ? 'mutually_verified' : 'verified';
      }
      break;
    case 'recipient_declined':
      if (from === 'awaiting_response' || from === 'awaiting_mitid') return 'declined';
      break;
    case 'sender_cancelled':
      if (from === 'draft' || reachable.includes(from)) return 'cancelled';
      break;
    case 'expire':
      if (reachable.includes(from)) return 'expired';
      break;
  }
  throw new InvalidTransitionError(from, event);
}

/** Hvilke oplysninger en part kan vælge at dele ved bekræftelse. */
export type ShareChoice = 'confirmation_only' | 'verified_first_name' | 'verified_full_name';

export const SHARE_LABEL: Record<ShareChoice, string> = {
  confirmation_only: 'Kun at jeg har bekræftet mig med MitID',
  verified_first_name: 'Mit fornavn fra MitID',
  verified_full_name: 'Mit fulde navn fra MitID',
};

export const MAX_MESSAGE_LENGTH = 250;
export const REQUEST_TTL_HOURS = 48;
export const MAX_RESENDS = 2;

export const MESSAGE_SUGGESTIONS = [
  'Jeg vil gerne bekræfte, hvem jeg taler med.',
  'Inden vi handler, vil jeg gerne have bekræftet din identitet.',
  'Jeg vil gerne være sikker på, at det virkelig er dig.',
];

export const REPLY_SUGGESTIONS = [
  'Ja, det er mig.',
  'Selvfølgelig vil jeg gerne bekræfte mig.',
  'Tak for din besked.',
];

export const VERIFICATION_DISCLAIMER =
  'En person har bekræftet sin identitet med MitID i forbindelse med denne anmodning. ' +
  'Det betyder ikke nødvendigvis, at personen ejer det pågældende telefonnummer eller den profil, ' +
  'du kommunikerer med. Verificeringen er ikke en garanti mod svindel.';

/** Danske mobilnumre: 8 cifre, evt. med +45. Returnerer E.164 eller null. */
export function normalizeDanishPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, '');
  const m = /^(?:\+45|0045)?(\d{8})$/.exec(digits);
  return m ? `+45${m[1]}` : null;
}

export function maskPhone(e164: string): string {
  const d = e164.replace('+45', '');
  return `${d.slice(0, 2)} ${'••'} ${'••'} ${d.slice(6)}`;
}
