import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** 6-cifret anmodningskode (kryptografisk tilfældig, uden modulo-bias). */
export const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

const ALPH = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function shortId() {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPH[randomInt(0, ALPH.length)];
  return `DEM-${s.slice(0, 4)}-${s.slice(4)}`;
}

/**
 * Keyed hash (HMAC-SHA256 med pepper fra Secret Manager).
 * Bruges til anmodningskoder, tokens, telefonnumre i opslag og broker-subjects,
 * så en læk af databasen ikke afslører dem, og koder ikke kan brute-forces offline.
 */
export function keyedHash(pepper: string, purpose: string, value: string) {
  return createHmac('sha256', pepper).update(`${purpose}\u0000${value}`).digest('base64url');
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
