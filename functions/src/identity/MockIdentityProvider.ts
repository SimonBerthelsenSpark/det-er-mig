/**
 * ⚠️ SIMULERET MITID – KUN DEVELOPMENT ⚠️
 * Konstruktøren nægter at køre uden for APP_ENV=development, uanset konfiguration.
 */
import { randomBytes } from 'node:crypto';
import type { AuthStart, IdentityProvider, VerifiedIdentity } from './IdentityProvider.js';
import type { AppEnv } from '../config.js';

export const MOCK_IDENTITIES: Record<string, { givenName: string; fullName: string }> = {
  'test-sub-inge': { givenName: 'Inge', fullName: 'Inge Marie Hansen' },
  'test-sub-peter': { givenName: 'Peter', fullName: 'Peter Holm Jensen' },
  'test-sub-aisha': { givenName: 'Aisha', fullName: 'Aisha Nour Larsen' },
};

export class MockIdentityProvider implements IdentityProvider {
  readonly name = 'mock';
  readonly simulated = true;
  constructor(env: AppEnv, private mockPageUrl: string) {
    if (env !== 'development') throw new Error('MockIdentityProvider må kun bruges i development.');
  }
  async begin({ redirectUri }: { redirectUri: string; forceFresh: boolean }): Promise<AuthStart> {
    const state = randomBytes(16).toString('base64url');
    const nonce = randomBytes(16).toString('base64url');
    const url = new URL(this.mockPageUrl);
    url.searchParams.set('state', state);
    url.searchParams.set('redirect_uri', redirectUri);
    return { url: url.href, state, nonce, codeVerifier: randomBytes(32).toString('base64url') };
  }
  async complete({ callbackUrl, expected }: { callbackUrl: URL; expected: { state: string } }): Promise<VerifiedIdentity> {
    if (callbackUrl.searchParams.get('state') !== expected.state) throw new Error('state mismatch');
    const sub = callbackUrl.searchParams.get('code') ?? '';
    const id = MOCK_IDENTITIES[sub];
    if (!id) throw new Error('ukendt testidentitet');
    return { subject: sub, givenName: id.givenName, fullName: id.fullName, authTime: new Date(), acr: 'mock' };
  }
}
