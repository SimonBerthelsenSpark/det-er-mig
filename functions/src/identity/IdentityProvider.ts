/**
 * Udskifteligt identitetsmodul. Én implementering pr. MitID-broker.
 * Resten af systemet kender kun dette interface.
 */
export interface AuthStart {
  /** URL browseren sendes til (brokerens hostede MitID-flow). */
  url: string;
  /** Hemmeligheder, der gemmes server-side på login-transaktionen. Aldrig sendt til klienten. */
  codeVerifier: string;
  state: string;
  nonce: string;
}

export interface VerifiedIdentity {
  /**
   * Brokerens stabile, pseudonyme subject for personen (fx Criipto `sub` / Signicat `sub`).
   * Gemmes kun som HMAC-hash. Aldrig CPR.
   */
  subject: string;
  givenName: string | null;
  fullName: string | null;
  /** Tidspunkt for selve MitID-autentifikationen (auth_time). */
  authTime: Date;
  /** Sikringsniveau, hvis brokeren oplyser det. */
  acr: string | null;
}

export interface IdentityProvider {
  readonly name: string;
  readonly simulated: boolean;
  begin(opts: { redirectUri: string; forceFresh: boolean }): Promise<AuthStart>;
  /**
   * Indløser authorization code server-side og validerer id_token:
   * signatur (JWKS), iss, aud, exp/iat, nonce, state og PKCE.
   */
  complete(opts: {
    callbackUrl: URL;
    redirectUri: string;
    expected: { state: string; nonce: string; codeVerifier: string; maxAgeSeconds: number };
  }): Promise<VerifiedIdentity>;
}
