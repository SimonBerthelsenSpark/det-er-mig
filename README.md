# Det Er Mig

**Når du vil vide, hvem du taler med.**
*En lille bekræftelse. En større tryghed.*

Det Er Mig er en dansk tjeneste, hvor man kan bede en anden person om at bekræfte sin identitet med MitID. Den er tænkt til handler på DBA og Marketplace, dating, mistænkelige beskeder og "Hej mor, jeg har fået nyt nummer"-situationer. Den skal være så enkel, at en farmor på 70 kan bruge den uden hjælp.

---

## Status: hvad virker, og hvad mangler

| Område | Status | Bemærkning |
|---|---|---|
| Offentlig forside | ✅ Færdig | Hero, sådan virker det, brugsscenarier, sikkerhed, FAQ |
| Klikbar brugerrejse (PWA) | ✅ Færdig | Fungerer fuldt i demo-tilstand med simuleret MitID og SMS |
| Backend (Cloud Run, Node/TS) | ✅ Kode + 30 automatiserede tests | Kørt mod in-memory-database. **Ikke deployet** og ikke kørt mod rigtig Firestore |
| State machine for anmodninger | ✅ Delt mellem frontend og backend | `shared/domain.ts` |
| MitID-integration (OIDC via broker) | 🟡 Kode klar, **afventer aftale og credentials** | Generisk OIDC (`openid-client`). **Ikke testet mod en rigtig broker** |
| SMS (Twilio) | 🟡 Kode klar, **afventer konto** | Ikke testet mod Twilio. Dansk udbyder: interface klar, implementering mangler |
| Signerede kvitteringer | ✅ Lokalt, 🟡 KMS | ECDSA P-256. Testet med lokal nøgle; KMS-signeren er ikke testet mod Google Cloud KMS |
| Administration | 🟡 Kun aggregerede tal | Prisstyring fra admin er ikke bygget |
| Betaling (Stripe) | ⛔ Ikke bygget | Fase 6 |
| Push-notifikationer | ⛔ Ikke bygget | Notifikationer gemmes i `notifications`, men leveres ikke endnu |
| Tovejs-SMS ("TJEK 12345678") | ⛔ Ikke bygget | Fase efter sikkerhedstest (masterprompt §14) |
| Native apps | ⛔ Ikke bygget | PWA kan installeres; arkitekturen er klar til en native klient |

> **Vigtigt:** Ingen af de eksterne integrationer (MitID-broker, Twilio, Google Cloud KMS, Firestore) er testet mod de rigtige tjenester endnu. Det kræver aftaler og credentials. Se [docs/EKSTERNE-AFTALER.md](docs/EKSTERNE-AFTALER.md).

---

## Kom i gang

### Klikbar demo (ingen backend)

```bash
cd web
npm install
npm run dev            # http://localhost:5173 (VITE_API_MODE=mock er standard)
```

Demoen kører en simuleret backend i browseren. **Alle 6-cifrede koder og alle mobilnumre virker i demoen**, så den kan afprøves uden SMS. Den rigtige backend håndhæver altid koder og numre. **"Demo-SMS"** i den mørke bjælke øverst viser de SMS'er, der ville være sendt, så du kan spille både afsender og modtager. Den simulerede MitID-side er tydeligt markeret og findes ikke i `http`-tilstand.

Til en Netlify-demo med drag-and-drop: `npm run build` og træk mappen `web/dist` ind på Netlify (`_redirects` og `_headers` følger med).

Til statisk hosting uden server-side routing: `VITE_ROUTER=hash npm run build`. Så bruges hash-routing og relative stier.

### Frontend mod lokal backend

```bash
cd functions && npm run dev                      # port 8080, mock-MitID, console-SMS
cd web && VITE_API_MODE=http npm run dev         # Vite proxier /api → 8080
```

I denne kombination sender backendens mock-broker til `/test-mitid-dev`. SMS-koder står i backend-loggen. `e2e/http-flow.py` kører hele rejsen igennem front og back med to separate browsere (afsender og modtager).

### Backend lokalt

```bash
cd functions
npm install
cp .env.example .env    # development-værdier: mock-MitID, console-SMS, in-memory-database
npm test                # 30 tests: flow, sikkerhed, miljø-guards, HTTP-lag
npm run dev
```

### Klik-test (end-to-end)

```bash
cd web && npm run build && npx vite preview --port 4173 &
python3 e2e/klikflow.py ./e2e-skaermbilleder     # kræver playwright til Python
```

Testen gennemfører hele rejsen: login, oprettelse, gensidig anmodning, forkert kode, forkert telefonnummer, forsøg på selv-verificering (afvises), modtagerens bekræftelse, kvittering, signaturkontrol og forsøg på at manipulere kvitteringen (opdages).

---

## Struktur

```
det-er-mig/
├── shared/domain.ts          State machine, statusser, tekster og grænser – én sandhed for front og back
├── web/                      React + TypeScript + Tailwind PWA
│   ├── src/api/              Api-interface · mock.ts (demo) · http.ts (rigtig backend)
│   ├── src/pages/            Forside, login, oprettelse, afsender, modtager, profil, admin, jura
│   └── public/               Manifest, service worker, ikoner, Netlify-headers (CSP m.m.)
├── functions/                API til Cloud Run (Express + TypeScript)
│   ├── src/identity/         IdentityProvider · OidcBrokerProvider · MockIdentityProvider (kun dev)
│   ├── src/sms/              SmsProvider · Twilio · Console (kun dev)
│   ├── src/receipts/         Signer (KMS / lokal dev) og signerede kvitteringer
│   ├── src/store/            Store-interface · Firestore · Memory
│   ├── src/service.ts        Al forretningslogik og sikkerhedsafgørelser
│   ├── src/app.ts            HTTP-lag: cookies, CSRF, validering, fejlhåndtering
│   └── test/                 Vitest
├── firestore.rules           Nægter AL klientadgang
├── netlify.toml              Build + proxy af /api til Cloud Run
├── .github/                  CI (build, test, audit, CodeQL) og Dependabot
└── docs/                     Arkitektur, eksterne aftaler, trusselsmodel, DPIA, datamodel, deployment, test
```

## Dokumentation

- [Arkitektur](docs/ARKITEKTUR.md)
- [Eksterne aftaler og hvad der mangler før produktion](docs/EKSTERNE-AFTALER.md) ← **start her**
- [Trusselsmodel](docs/TRUSSELSMODEL.md)
- [GDPR: DPIA-udkast og fortegnelse](docs/GDPR-DPIA-UDKAST.md)
- [Datamodel](docs/DATAMODEL.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Testplan og acceptkriterier](docs/TESTPLAN.md)
- [Fremtidig digital identitet (EUDI Wallet, VC, blockchain)](docs/DIGITAL-IDENTITET.md)

## Principper, der er håndhævet i koden

- Simuleret MitID, console-SMS og lokal signering **kan ikke starte** i production. `loadConfig()` kaster ved opstart, og klasserne nægter selv at blive oprettet.
- Test-miljøet skal bruge brokerens officielle testmiljø. Vores mock er kun tilladt i development.
- En verificering kræver en server-valideret OIDC-transaktion (state, nonce, PKCE, signatur, iss, aud, exp og `max_age`). Den skal være bundet til den konkrete anmodning. Hver transaktion kan kun bruges én gang.
- SMS'er indeholder aldrig links og aldrig afsenderens personlige besked.
- Koden alene giver ikke adgang. Modtageren skal også angive det telefonnummer, SMS'en blev sendt til. Begge trin er begrænset i antal forsøg.
- Broker-subjects, koder, tokens og session-id'er gemmes kun som HMAC-hash. CPR anmodes ikke om og gemmes aldrig.
- Administratorer kan ikke markere nogen som verificeret og kan ikke læse beskeder.
