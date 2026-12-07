import { describe, expect, it } from 'vitest';
import { InvalidTransitionError, normalizeDanishPhone, transition } from '../../shared/domain.js';

const ctx = { mode: 'recipient_only' as const, senderVerified: false };

describe('state machine', () => {
  it('gennemløber den glade vej', () => {
    let s = transition('draft', 'send', ctx);
    s = transition(s, 'sms_delivered', ctx);
    s = transition(s, 'recipient_opened', ctx);
    s = transition(s, 'recipient_started_mitid', ctx);
    expect(transition(s, 'recipient_verified', ctx)).toBe('verified');
  });
  it('giver gensidigt bekræftet når afsender er verificeret', () => {
    expect(transition('awaiting_mitid', 'recipient_verified', { mode: 'mutual', senderVerified: true })).toBe('mutually_verified');
    expect(transition('awaiting_mitid', 'recipient_verified', { mode: 'mutual', senderVerified: false })).toBe('verified');
  });
  it('kan ikke verificere uden at være sendt til MitID', () => {
    for (const s of ['draft', 'sent', 'delivered', 'awaiting_response', 'declined', 'expired', 'cancelled', 'verified'] as const) {
      expect(() => transition(s, 'recipient_verified', ctx)).toThrow(InvalidTransitionError);
    }
  });
  it('afsluttede anmodninger kan ikke genåbnes', () => {
    for (const s of ['verified', 'mutually_verified', 'declined', 'expired', 'cancelled'] as const) {
      expect(() => transition(s, 'recipient_opened', ctx)).toThrow();
      expect(() => transition(s, 'sender_cancelled', ctx)).toThrow();
    }
  });
  it('normaliserer danske numre', () => {
    expect(normalizeDanishPhone('22 33 44 55')).toBe('+4522334455');
    expect(normalizeDanishPhone('+45 22334455')).toBe('+4522334455');
    expect(normalizeDanishPhone('1234')).toBeNull();
  });
});
