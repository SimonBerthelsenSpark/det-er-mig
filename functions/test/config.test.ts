import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config.js';
import { MockIdentityProvider } from '../src/identity/MockIdentityProvider.js';
import { ConsoleSmsProvider } from '../src/sms/ConsoleSmsProvider.js';
import { LocalDevSigner } from '../src/receipts/Signer.js';
import { DEV_ENV } from './helpers.js';

const PROD = {
  ...DEV_ENV,
  APP_ENV: 'production',
  PUBLIC_APP_URL: 'https://determig.dk',
  API_PUBLIC_URL: 'https://determig.dk/api',
  IDENTITY_PROVIDER: 'oidc-broker',
  OIDC_ISSUER: 'https://broker.example',
  OIDC_CLIENT_ID: 'id',
  OIDC_CLIENT_SECRET: 'secret',
  SMS_PROVIDER: 'twilio',
  TWILIO_ACCOUNT_SID: 'AC',
  TWILIO_AUTH_TOKEN: 't',
  TWILIO_MESSAGING_SERVICE_SID: 'MG',
  RECEIPT_SIGNER: 'kms',
  KMS_KEY_VERSION_NAME: 'projects/p/locations/europe-west1/keyRings/r/cryptoKeys/k/cryptoKeyVersions/1',
};
const load = (e: object) => loadConfig(e as unknown as NodeJS.ProcessEnv);

describe('miljø-guards', () => {
  it('accepterer en korrekt production-konfiguration', () => {
    expect(load(PROD).APP_ENV).toBe('production');
  });
  it('nægter simuleret MitID i production', () => {
    expect(() => load({ ...PROD, IDENTITY_PROVIDER: 'mock' })).toThrow(ConfigError);
  });
  it('nægter console-SMS og lokal signering i production', () => {
    expect(() => load({ ...PROD, SMS_PROVIDER: 'console' })).toThrow(ConfigError);
    expect(() => load({ ...PROD, RECEIPT_SIGNER: 'local-dev' })).toThrow(ConfigError);
  });
  it('kræver brokerens testmiljø i test', () => {
    expect(() => load({ ...DEV_ENV, APP_ENV: 'test' })).toThrow(/brokerens testmiljø/);
  });
  it('markerer manglende broker-credentials som afventende opsætning', () => {
    expect(() => load({ ...PROD, OIDC_CLIENT_SECRET: undefined })).toThrow(/afventer opsætning/);
  });
  it('mock-klasser nægter at blive oprettet uden for development', () => {
    expect(() => new MockIdentityProvider('production', 'x')).toThrow();
    expect(() => new MockIdentityProvider('test', 'x')).toThrow();
    expect(() => new ConsoleSmsProvider('production')).toThrow();
    expect(() => new LocalDevSigner('production')).toThrow();
  });
});
