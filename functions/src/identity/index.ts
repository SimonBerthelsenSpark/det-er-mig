import type { Config } from '../config.js';
import type { IdentityProvider } from './IdentityProvider.js';
import { MockIdentityProvider } from './MockIdentityProvider.js';
import { OidcBrokerProvider } from './OidcBrokerProvider.js';

export function createIdentityProvider(c: Config): IdentityProvider {
  if (c.IDENTITY_PROVIDER === 'mock') {
    return new MockIdentityProvider(c.APP_ENV, `${c.PUBLIC_APP_URL}/test-mitid-dev`);
  }
  return new OidcBrokerProvider('oidc-broker', {
    issuer: c.OIDC_ISSUER!,
    clientId: c.OIDC_CLIENT_ID!,
    clientSecret: c.OIDC_CLIENT_SECRET!,
    scopes: c.OIDC_SCOPES,
    acrValues: c.OIDC_ACR_VALUES,
  });
}
export type { IdentityProvider, VerifiedIdentity } from './IdentityProvider.js';
