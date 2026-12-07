/**
 * Signering af kvitteringer. Private nøgler ligger i Google Cloud KMS (HSM-beskyttelsesniveau anbefales)
 * og forlader aldrig KMS. Databasen indeholder kun signaturer og nøgle-ID’er.
 */
import { createHash, createPublicKey, generateKeyPairSync, sign as nodeSign, verify as nodeVerify, type KeyObject } from 'node:crypto';
import { KeyManagementServiceClient } from '@google-cloud/kms';
import type { AppEnv } from '../config.js';

export interface Signer {
  readonly keyId: string;
  sign(data: Buffer): Promise<Buffer>; // DER-kodet ECDSA P-256/SHA-256
  publicKeyPem(): Promise<string>;
}

export class KmsSigner implements Signer {
  private client = new KeyManagementServiceClient();
  private pem: string | null = null;
  constructor(readonly keyId: string) {}
  async sign(data: Buffer): Promise<Buffer> {
    const digest = createHash('sha256').update(data).digest();
    const [res] = await this.client.asymmetricSign({ name: this.keyId, digest: { sha256: digest } });
    if (!res.signature) throw new Error('KMS returnerede ingen signatur');
    return Buffer.from(res.signature as Uint8Array);
  }
  async publicKeyPem(): Promise<string> {
    if (!this.pem) {
      const [pk] = await this.client.getPublicKey({ name: this.keyId });
      this.pem = pk.pem ?? null;
      if (!this.pem) throw new Error('Ingen offentlig nøgle fra KMS');
    }
    return this.pem;
  }
}

/** ⚠️ Kun development/tests: nøglen lever kun i hukommelsen. */
export class LocalDevSigner implements Signer {
  readonly keyId = 'local-dev-key';
  private priv: KeyObject;
  private pub: KeyObject;
  constructor(env: AppEnv) {
    if (env === 'production') throw new Error('LocalDevSigner er forbudt i production.');
    const kp = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    this.priv = kp.privateKey;
    this.pub = kp.publicKey;
  }
  async sign(data: Buffer) {
    return nodeSign('sha256', data, this.priv);
  }
  async publicKeyPem() {
    return this.pub.export({ type: 'spki', format: 'pem' }).toString();
  }
}

export function verifySignature(pem: string, data: Buffer, sigDer: Buffer): boolean {
  try {
    return nodeVerify('sha256', data, createPublicKey(pem), sigDer);
  } catch {
    return false;
  }
}
