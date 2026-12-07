# Eksterne aftaler, credentials og godkendelser

Denne liste skal være opfyldt, før Det Er Mig kan gå i produktion. Ingen af punkterne er etableret endnu.

## 1. MitID-broker — **kritisk sti**

### Afklar først: må MitID bruges til dette formål?
Det Er Mig bruger MitID til at bekræfte en person over for **en anden privatperson** på dennes opfordring. Det er ikke et klassisk login til egen konto. Før der bruges penge på integration:

- [ ] Få skriftligt bekræftet hos brokeren (og evt. Digitaliseringsstyrelsen), at use casen er tilladt under MitID-reglerne og brokerens vilkår.
- [ ] Afklar krav til brugergrænsefladen: MitID-knap, tekster og om flowet må startes fra en side, brugeren selv har åbnet ud fra en SMS-kode.
- [ ] Afklar om brokerens "subject" (`sub`) er stabilt pr. person og pr. tjeneste. Platformen bygger på det.

### Valg af broker

| | Criipto Verify | Signicat |
|---|---|---|
| Protokol | OpenID Connect | OpenID Connect (og SAML) |
| Offentlig pris | Ja: MitID-oprettelse 1.200 kr., MitID-gebyr 0,28 kr. pr. login oven i et platformsabonnement (fx €215/md. for 5.000 logins, €390/md. for 10.000) | Ikke fundet offentligt – kræver tilbud |
| Sikringsniveau | `acr_values=urn:grn:authn:dk:mitid:substantial` dokumenteret | Low/Substantial/High understøttes |
| Krav til tjenesteudbyder | Onboarding via konto | Viderefører MitID's sikkerheds- og UX-krav til kunden |
| Øvrige eID'er | Nordiske eID'er m.fl. | 35+ europæiske eID'er |

**Anbefaling:** Start med **Criipto**. Priserne er offentlige, OIDC-integrationen er standard, og der er en gratis testkonto, så hele kæden kan testes, før der skrives kontrakt. Vurdér **Signicat**, hvis europæisk udvidelse (EUDI/andre eID'er) bliver aktuel. Integrationen er generisk OIDC, så skiftet er en konfigurationsændring (`OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_ACR_VALUES`).

> Priserne ovenfor er fra brokerens hjemmeside i december 2026 og skal bekræftes ved tilbud.

**Enhedsøkonomi (skal genberegnes):** En gensidig verificering bruger typisk 2 MitID-transaktioner (afsender + modtager) plus afsenderens login og 1 SMS. Med 0,28 kr. pr. MitID-transaktion er MitID-gebyret alene ca. 0,56–0,84 kr. pr. gensidig verificering. Dertil kommer platformsabonnement og SMS.

### Det skal leveres fra brokeren
- [ ] Testkonto/tenant og MitID-testbrugere (test-miljø)
- [ ] Production-tenant efter godkendelse
- [ ] `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (secret → Secret Manager)
- [ ] Registrerede redirect-URI'er: `https://<domæne>/mitid/retur` (og test-domænet)
- [ ] Bekræftelse af claims: `sub`, `given_name`, `name`, `auth_time`, `acr`. **Der anmodes ikke om CPR.**
- [ ] Bekræftelse af at `prompt=login` + `max_age=0` giver ny autentifikation (bruges ved identitetsbekræftelse)
- [ ] Databehandleraftale (DPA)

## 2. SMS-udbyder
- [ ] Vælg udbyder: Twilio (implementeret) eller en dansk udbyder (interface klar, implementering mangler)
- [ ] Konto, Messaging Service og alfanumerisk afsendernavn "DetErMig" (registrering af sender-ID i DK)
- [ ] Credentials → Secret Manager
- [ ] Status-webhook: `https://<domæne>/api/webhooks/sms-status` (signaturen valideres)
- [ ] Udgiftsloft og alarmer hos udbyderen (beskyttelse mod SMS-pumping)
- [ ] Databehandleraftale; afklar dataoverførsel uden for EU (Twilio er en amerikansk virksomhed)

## 3. Google Cloud
- [ ] Tre projekter: `determig-dev`, `determig-test`, `determig-prod` (region `europe-west1` eller `europe-north1`)
- [ ] Firestore i Native mode i EU-region, TTL-politikker fra `firestore.indexes.json`
- [ ] Cloud KMS: nøglering + asymmetrisk signeringsnøgle `EC_SIGN_P256_SHA256`, beskyttelsesniveau **HSM**. Service-kontoen får kun `cloudkms.signerVerifier` på netop den nøgle.
- [ ] Secret Manager: `CODE_PEPPER`, `OIDC_CLIENT_SECRET`, `TWILIO_AUTH_TOKEN`
- [ ] Cloud Run-service med dedikeret service-konto (mindst mulige rettigheder)
- [ ] Cloud Armor/rate limiting foran API'et, Cloud Logging og alarmer
- [ ] Workload Identity Federation til GitHub Actions (ingen JSON-nøgler)
- [ ] Databehandleraftale (Google Cloud DPA)

## 4. Netlify
- [ ] Site med eget domæne og HTTPS; proxy af `/api/*` til Cloud Run (`netlify.toml`)
- [ ] Separate sites/kontekster for test og production
- [ ] Databehandleraftale

## 5. Betaling (fase 6)
- [ ] Stripe-konto (eller dansk alternativ, fx med MobilePay-understøttelse)
- [ ] Prisstruktur: priserne i masterprompten er hypoteser og skal genberegnes ud fra de faktiske omkostninger ovenfor

## 6. Jura og compliance
- [ ] Virksomhed/CVR som dataansvarlig
- [ ] Juridisk gennemgang af vilkår og privatlivspolitik (udkast ligger i appen)
- [ ] DPIA færdiggjort og godkendt ([udkast](GDPR-DPIA-UDKAST.md))
- [ ] Varemærkesøgning på "Det Er Mig"
- [ ] Penetrationstest af uafhængig part
- [ ] Brugertest med personer over 70 år
