import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createIdentityProvider } from './identity/index.js';
import { KmsSigner, LocalDevSigner } from './receipts/Signer.js';
import { Service } from './service.js';
import { createSmsProvider } from './sms/index.js';
import { FirestoreStore } from './store/FirestoreStore.js';
import { MemoryStore } from './store/MemoryStore.js';

const config = loadConfig(); // kaster – og servicen starter ikke – ved ugyldig/usikker konfiguration
const store = config.APP_ENV === 'development' && process.env.USE_MEMORY_STORE === '1' ? new MemoryStore() : new FirestoreStore(config.FIRESTORE_DATABASE_ID);
const idp = createIdentityProvider(config);
const sms = createSmsProvider(config);
const signer = config.RECEIPT_SIGNER === 'kms' ? new KmsSigner(config.KMS_KEY_VERSION_NAME!) : new LocalDevSigner(config.APP_ENV);
const svc = new Service(config, store, idp, sms, signer);

const port = Number(process.env.PORT ?? 8080);
createApp(config, svc, sms).listen(port, () => {
  console.info(`Det Er Mig API · ${config.APP_ENV} · identity=${idp.name}${idp.simulated ? ' (SIMULERET)' : ''} · sms=${sms.name} · port ${port}`);
});
