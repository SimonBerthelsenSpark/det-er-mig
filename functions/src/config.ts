/**
 * Konfiguration og miljø-guards.
 *
 * Kritisk regel: simuleret MitID og simuleret SMS kan ALDRIG aktiveres i production.
 * loadConfig() kaster ved opstart, hvis det forsøges – så servicen slet ikke starter.
 */
import { z } from 'zod';

export type AppEnv = 'development' | 'test' | 'production';

const schema = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']),
  PUBLIC_APP_URL: z.string().url(),
  API_PUBLIC_URL: z.string().url(),

  IDENTITY_PROVIDER: z.enum(['oidc-broker', 'mock']),
  OIDC_ISSUER: z.string().url().optional(),
  OIDC_CLIENT_ID: z.string().optional(),
  OIDC_CLIENT_SECRET: z.string().optional(),
  OIDC_ACR_VALUES: z.string().optional(), // fx MitID-sikringsniveau – afklares med brokeren
  OIDC_SCOPES: z.string().default('openid'),

  SMS_PROVIDER: z.enum(['twilio', 'gatewayapi', 'console']), // gatewayapi: struktur klar, afventer aftale
  SMS_SENDER_NAME: z.string().max(11).default('DetErMig'),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().optional(),
  GATEWAYAPI_TOKEN: z.string().optional(),
  SMS_WEBHOOK_SECRET: z.string().optional(),

  RECEIPT_SIGNER: z.enum(['kms', 'local-dev']),
  KMS_KEY_VERSION_NAME: z.string().optional(), // projects/…/cryptoKeyVersions/1

  CODE_PEPPER: z.string().min(32), // HMAC-nøgle til hashing af anmodningskoder og telefonnumre
  SESSION_TTL_MINUTES: z.coerce.number().default(30),
  REQUEST_TTL_HOURS: z.coerce.number().default(48),
  MESSAGE_RETENTION_DAYS: z.coerce.number().default(90),
  DAILY_REQUEST_LIMIT: z.coerce.number().default(10),
  FIRESTORE_DATABASE_ID: z.string().default('(default)'),
  ADMIN_USER_IDS: z.string().default(''),
});

export type Config = z.infer<typeof schema> & { adminUserIds: Set<string> };

export class ConfigError extends Error {}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(`Ugyldig konfiguration: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`);
  }
  const c = parsed.data;

  if (c.APP_ENV === 'production') {
    if (c.IDENTITY_PROVIDER !== 'oidc-broker') throw new ConfigError('Simuleret MitID er forbudt i production.');
    if (c.SMS_PROVIDER === 'console') throw new ConfigError('Console-SMS er forbudt i production.');
    if (c.RECEIPT_SIGNER !== 'kms') throw new ConfigError('Kvitteringer skal signeres med KMS i production.');
    if (!c.PUBLIC_APP_URL.startsWith('https://') || !c.API_PUBLIC_URL.startsWith('https://')) {
      throw new ConfigError('Production kræver HTTPS-URL’er.');
    }
  }
  if (c.APP_ENV === 'test' && c.IDENTITY_PROVIDER === 'mock') {
    // Test/sandbox skal bruge brokerens officielle testmiljø (ikke vores mock).
    throw new ConfigError('Test-miljøet skal bruge brokerens testmiljø (IDENTITY_PROVIDER=oidc-broker).');
  }
  if (c.IDENTITY_PROVIDER === 'oidc-broker') {
    for (const k of ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET'] as const) {
      if (!c[k]) throw new ConfigError(`${k} mangler – MitID-integrationen afventer opsætning hos brokeren.`);
    }
  }
  if (c.SMS_PROVIDER === 'twilio' && (!c.TWILIO_ACCOUNT_SID || !c.TWILIO_AUTH_TOKEN || !c.TWILIO_MESSAGING_SERVICE_SID)) {
    throw new ConfigError('Twilio-credentials mangler – SMS afventer opsætning.');
  }
  if (c.SMS_PROVIDER === 'gatewayapi' && !c.GATEWAYAPI_TOKEN) {
    throw new ConfigError('GATEWAYAPI_TOKEN mangler – SMS afventer opsætning.');
  }
  if (c.RECEIPT_SIGNER === 'kms' && !c.KMS_KEY_VERSION_NAME) {
    throw new ConfigError('KMS_KEY_VERSION_NAME mangler.');
  }
  return { ...c, adminUserIds: new Set(c.ADMIN_USER_IDS.split(',').map((s) => s.trim()).filter(Boolean)) };
}
