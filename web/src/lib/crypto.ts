// Små kryptografiske hjælpere baseret på Web Crypto (findes både i browser og Node 20+).

const enc = new TextEncoder();

export function randomDigits(n: number): string {
  // Rejection sampling for at undgå modulo-bias.
  const out: number[] = [];
  const buf = new Uint8Array(1);
  while (out.length < n) {
    crypto.getRandomValues(buf);
    if (buf[0] < 250) out.push(buf[0] % 10);
  }
  return out.join('');
}

export function randomToken(bytes = 32): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return b64url(b);
}

const SHORT_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // uden 0/O/1/I/L
export function shortRequestId(): string {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  const c = Array.from(b, (x) => SHORT_ALPHABET[x % SHORT_ALPHABET.length]).join('');
  return `DEM-${c.slice(0, 4)}-${c.slice(4, 6)}`;
}

export function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  arr.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256Hex(text: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return Array.from(new Uint8Array(h), (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Deterministisk JSON (sorterede nøgler) så signaturer kan genberegnes. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(',')}}`;
}

const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;

export async function generateSigningKey(): Promise<{ privateJwk: JsonWebKey; publicJwk: JsonWebKey }> {
  const kp = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
  return {
    privateJwk: await crypto.subtle.exportKey('jwk', kp.privateKey),
    publicJwk: await crypto.subtle.exportKey('jwk', kp.publicKey),
  };
}

export async function signText(privateJwk: JsonWebKey, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', privateJwk, ECDSA, false, ['sign']);
  return b64url(await crypto.subtle.sign(SIGN, key, enc.encode(text)));
}

export async function verifyText(publicJwk: JsonWebKey, text: string, sig: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey('jwk', publicJwk, ECDSA, false, ['verify']);
    return await crypto.subtle.verify(SIGN, key, fromB64url(sig), enc.encode(text));
  } catch {
    return false;
  }
}
