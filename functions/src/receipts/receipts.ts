import { createHash } from 'node:crypto';
import type { RequestMode, RequestStatus, ShareChoice } from '../../../shared/domain.js';
import { type Signer, verifySignature } from './Signer.js';

export interface PartyClaim {
  verifiedAt: string;
  verificationEventId: string;
  share: ShareChoice;
  verifiedName: string | null;
}

export interface ReceiptPayload {
  v: 1;
  iss: string;
  kid: string;
  receiptId: string;
  requestId: string;
  shortId: string;
  mode: RequestMode;
  status: RequestStatus;
  issuedAt: string;
  expiresAt: string;
  messageSha256: string;
  replySha256: string | null;
  recipient: PartyClaim | null;
  sender: PartyClaim | null;
}

export interface SignedReceipt {
  receiptId: string;
  requestId: string;
  issuedAt: string;
  expiresAt: string;
  revoked: boolean;
  payload: string;
  signature: string; // base64url DER
  keyId: string;
}

export const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const o = value as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
    .join(',')}}`;
}

export async function signReceipt(signer: Signer, payload: Omit<ReceiptPayload, 'kid' | 'iss' | 'v'>): Promise<SignedReceipt> {
  const full: ReceiptPayload = { v: 1, iss: 'det-er-mig', kid: signer.keyId, ...payload };
  const text = canonicalJson(full);
  const sig = await signer.sign(Buffer.from(text, 'utf8'));
  return {
    receiptId: full.receiptId,
    requestId: full.requestId,
    issuedAt: full.issuedAt,
    expiresAt: full.expiresAt,
    revoked: false,
    payload: text,
    signature: sig.toString('base64url'),
    keyId: signer.keyId,
  };
}

/**
 * Verificerer en kvittering: signatur mod den offentlige nøgle, at payload matcher de
 * angivne felter, udløb og tilbagekaldelse (stored = den autoritative kopi i databasen).
 */
export function checkReceipt(r: SignedReceipt, publicKeyPem: string, stored: SignedReceipt | null, now = new Date()): boolean {
  if (!verifySignature(publicKeyPem, Buffer.from(r.payload, 'utf8'), Buffer.from(r.signature, 'base64url'))) return false;
  let p: ReceiptPayload;
  try {
    p = JSON.parse(r.payload);
  } catch {
    return false;
  }
  if (p.receiptId !== r.receiptId || p.requestId !== r.requestId || p.kid !== r.keyId) return false;
  if (new Date(p.expiresAt) <= now) return false;
  if (!stored || stored.revoked || stored.receiptId !== r.receiptId || stored.signature !== r.signature) return false;
  return true;
}
