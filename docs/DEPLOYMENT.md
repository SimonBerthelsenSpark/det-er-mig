# Deployment-guide

> Forudsætning: Punkterne i [EKSTERNE-AFTALER.md](EKSTERNE-AFTALER.md) for det pågældende miljø er på plads.

## 1. Google Cloud (pr. miljø: dev, test, prod)

```bash
PROJECT=determig-prod; REGION=europe-west1
gcloud config set project $PROJECT
gcloud services enable run.googleapis.com firestore.googleapis.com cloudkms.googleapis.com secretmanager.googleapis.com artifactregistry.googleapis.com

# Firestore (EU) + regler + TTL
gcloud firestore databases create --location=$REGION
firebase deploy --only firestore:rules,firestore:indexes --project $PROJECT

# KMS-signeringsnøgle (HSM)
gcloud kms keyrings create receipts --location=$REGION
gcloud kms keys create receipt-signing --keyring=receipts --location=$REGION \
  --purpose=asymmetric-signing --default-algorithm=ec-sign-p256-sha256 --protection-level=hsm

# Service-konto med mindst mulige rettigheder
gcloud iam service-accounts create determig-api
SA=determig-api@$PROJECT.iam.gserviceaccount.com
gcloud projects add-iam-policy-binding $PROJECT --member=serviceAccount:$SA --role=roles/datastore.user
gcloud kms keys add-iam-policy-binding receipt-signing --keyring=receipts --location=$REGION \
  --member=serviceAccount:$SA --role=roles/cloudkms.signerVerifier

# Hemmeligheder
printf '%s' "$(openssl rand -base64 48)" | gcloud secrets create CODE_PEPPER --data-file=-
printf '%s' "<fra broker>" | gcloud secrets create OIDC_CLIENT_SECRET --data-file=-
printf '%s' "<fra Twilio>" | gcloud secrets create TWILIO_AUTH_TOKEN --data-file=-
for s in CODE_PEPPER OIDC_CLIENT_SECRET TWILIO_AUTH_TOKEN; do
  gcloud secrets add-iam-policy-binding $s --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor; done
```

## 2. Byg og deploy API (Cloud Run)

```bash
# fra repo-roden (Dockerfile skal kunne se både shared/ og functions/)
IMAGE=$REGION-docker.pkg.dev/$PROJECT/api/determig-api:$(git rev-parse --short HEAD)
docker build -f functions/Dockerfile -t $IMAGE . && docker push $IMAGE
# API'et er offentligt tilgængeligt (adgangskontrol sker i applikationen); begræns ingress til load balancer/Netlify efter behov
gcloud run deploy determig-api --image=$IMAGE --region=$REGION --service-account=$SA \
  --allow-unauthenticated --min-instances=0 --max-instances=10 --concurrency=40 \
  --set-env-vars=APP_ENV=production,PUBLIC_APP_URL=https://determig.dk,API_PUBLIC_URL=https://determig.dk/api,IDENTITY_PROVIDER=oidc-broker,OIDC_ISSUER=…,OIDC_CLIENT_ID=…,OIDC_ACR_VALUES=…,SMS_PROVIDER=twilio,TWILIO_ACCOUNT_SID=…,TWILIO_MESSAGING_SERVICE_SID=…,RECEIPT_SIGNER=kms,KMS_KEY_VERSION_NAME=projects/$PROJECT/locations/$REGION/keyRings/receipts/cryptoKeys/receipt-signing/cryptoKeyVersions/1,ADMIN_USER_IDS=… \
  --set-secrets=CODE_PEPPER=CODE_PEPPER:latest,OIDC_CLIENT_SECRET=OIDC_CLIENT_SECRET:latest,TWILIO_AUTH_TOKEN=TWILIO_AUTH_TOKEN:latest
```

Servicen nægter at starte ved usikker konfiguration (fx mock-MitID i production). Tjek loggen ved første deploy.

## 3. Frontend (Netlify)
1. Opret site fra GitHub-repoet. `netlify.toml` styrer build (`web/`).
2. Indsæt Cloud Run-URL'en i `/api/*`-redirecten i `netlify.toml`.
3. Production-konteksten bygger med `VITE_API_MODE=http`, deploy previews med `mock`.
4. Tilføj eget domæne. HSTS og CSP sættes i `web/public/_headers`. Tilføj brokerens domæne til `form-action`/`connect-src`, hvis brokeren kræver det.

## 4. Efter deploy (kontrolliste)
- [ ] `GET /api/health` svarer med `env: production`
- [ ] Login med rigtig MitID i **test**-miljøet først (brokerens testbrugere)
- [ ] SMS modtaget på testtelefon; leveringsstatus opdateres via webhook
- [ ] Kvittering verificeres; manipuleret kvittering afvises
- [ ] Alarmer: 5xx-rate, `securityEvents`-rate, SMS-forbrug pr. time, KMS-fejl
- [ ] Backup: planlagt Firestore-eksport til bucket i EU med begrænset adgang; gendannelse afprøvet

## 5. Lokal udvikling
Se README. `USE_MEMORY_STORE=1` kører uden Firestore. Alternativt Firestore-emulatoren (`FIRESTORE_EMULATOR_HOST`).
