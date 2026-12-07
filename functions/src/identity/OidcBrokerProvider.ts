/**
 * Generisk OpenID Connect-implementering til en godkendt MitID-broker
 * (fx Criipto Verify eller Signicat). Bruger den certificerede `openid-client`.
 *
 * Endpoints hentes via OIDC discovery fra OIDC_ISSUER – der er ingen hårdkodede URL’er.
 * Præcise værdier for acr_values, scopes og claims SKAL bekræftes i brokerens dokumentation
 * og aftale, før integrationen tages i brug (se docs/EKSTERNE-AFTALER.md).
 */
import * as oidc from 'openid-client';
import type { AuthStart, IdentityProvider, VerifiedIdentity } from './IdentityProvider.js';

export class OidcBrokerProvider implements IdentityProvider {
  readonly simulated = false;
  private configPromise: Promise<oidc.Configuration> | null = null;

  constructor(
    readonly name: string,
    private opts: { issuer: string; clientId: string; clientSecret: string; scopes: string; acrValues?: string },
  ) {}

  private config() {
    this.configPromise ??= oidc.discovery(
      new URL(this.opts.issuer),
      this.opts.clientId,
      undefined,
      oidc.ClientSecretPost(this.opts.clientSecret),
    );
    return this.configPromise;
  }

  async begin({ redirectUri, forceFresh }: { redirectUri: string; forceFresh: boolean }): Promise<AuthStart> {
    const config = await this.config();
    const codeVerifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const params: Record<string, string> = {
      redirect_uri: redirectUri,
      scope: this.opts.scopes,
      response_type: 'code',
      code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: 'S256',
      state,
      nonce,
    };
    if (this.opts.acrValues) params.acr_values = this.opts.acrValues;
    if (forceFresh) {
      // Kræv ny MitID-autentifikation – genbrug af en eksisterende broker-session accepteres ikke.
      params.prompt = 'login';
      params.max_age = '0';
    }
    const url = oidc.buildAuthorizationUrl(config, params);
    return { url: url.href, codeVerifier, state, nonce };
  }

  async complete({
    callbackUrl,
    expected,
  }: {
    callbackUrl: URL;
    redirectUri: string;
    expected: { state: string; nonce: string; codeVerifier: string; maxAgeSeconds: number };
  }): Promise<VerifiedIdentity> {
    const config = await this.config();
    // openid-client validerer signatur, iss, aud, exp, iat, nonce, state og PKCE.
    const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: expected.codeVerifier,
      expectedState: expected.state,
      expectedNonce: expected.nonce,
      idTokenExpected: true,
      maxAge: expected.maxAgeSeconds,
    });
    const claims = tokens.claims();
    if (!claims?.sub) throw new Error('id_token mangler sub');
    const authTime = typeof claims.auth_time === 'number' ? new Date(claims.auth_time * 1000) : new Date(claims.iat * 1000);
    if (this.opts.acrValues && claims.acr && !this.opts.acrValues.split(' ').includes(String(claims.acr))) {
      throw new Error('Uventet sikringsniveau (acr)');
    }
    return {
      subject: claims.sub,
      givenName: typeof claims.given_name === 'string' ? claims.given_name : null,
      fullName: typeof claims.name === 'string' ? claims.name : null,
      authTime,
      acr: claims.acr ? String(claims.acr) : null,
    };
    // Bemærk: CPR-claims (hvis brokeren kan levere dem) anmodes IKKE om og læses aldrig.
  }
}
