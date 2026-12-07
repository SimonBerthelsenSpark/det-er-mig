# Arkitektur

## Overblik

```
 Browser (PWA, React)                Netlify                      Google Cloud (EU)
 ┌─────────────────────┐   HTTPS   ┌──────────┐  /api/* proxy  ┌───────────────────────────┐
 │ web/ (statisk)      │ ────────▶ │ CDN      │ ─────────────▶ │ Cloud Run: functions/     │
 │ ingen hemmeligheder │           │ CSP m.m. │                │  ├─ Service (forretning)  │
 └─────────┬───────────┘           └──────────┘                │  ├─ IdentityProvider ─────┼──▶ MitID-broker (OIDC)
           │ redirect                                          │  ├─ SmsProvider ──────────┼──▶ SMS-udbyder
           ▼                                                   │  ├─ Signer ───────────────┼──▶ Cloud KMS (HSM)
   Brokerens MitID-side  ── redirect /mitid/retur ──▶ app ──▶  │  └─ Store ────────────────┼──▶ Firestore (ingen klientadgang)
                                                               └───────────────────────────┘
```

- **Samme oprindelse:** Netlify proxier `/api/*` til Cloud Run. Derfor kan sessionen ligge i en `HttpOnly; Secure; SameSite=Strict`-cookie, og der er ingen tokens i JavaScript.
- **Udskiftelige leverandører:** `IdentityProvider`, `SmsProvider`, `Signer` og `Store` er interfaces. At skifte broker, SMS-udbyder eller database kræver én ny klasse og ingen ændringer i forretningslogikken.
- **Én state machine:** `shared/domain.ts` bruges af både frontend (til visning) og backend (til håndhævelse).

## MitID-flow (server-valideret)

1. Klienten kalder `POST /api/mitid/begin` med formål (`login` | `sender_verify` | `recipient_verify`) og binding (anmodning eller modtager-token).
2. Backend genererer `state`, `nonce` og PKCE-`code_verifier`. Det gemmes server-side på en login-transaktion, nøglet med HMAC(state). Ved identitetsbekræftelse sendes `prompt=login` og `max_age=0`.
3. Browseren sendes til brokerens officielle MitID-flow. Vi har ingen egen loginformular.
4. Brokeren redirecter til `/mitid/retur?code&state`. Siden sender hele query-strengen til `POST /api/mitid/finish`.
5. Backend "forbruger" transaktionen atomisk (replay-beskyttelse) og indløser koden server-side. `openid-client` validerer signatur (JWKS), `iss`, `aud`, `exp`, `nonce`, `state`, PKCE og `max_age`. Backend tjekker derefter friskhed (`auth_time` ≤ 3 min).
6. Resultatet bindes til den konkrete bruger/anmodning, beskeden (SHA-256 i kvitteringen) og tidspunktet. Afsender kan ikke bekræfte sin egen anmodning, fordi identitetsreferencen sammenlignes.

## Anmodningens livscyklus

`draft → sent → delivered → awaiting_response → awaiting_mitid → verified | mutually_verified`
Sidespor: `declined`, `expired`, `cancelled`, `failed`. Alle andre overgange afvises.

**Gensidig** (anbefalet): Afsenderen gennemfører frisk MitID, før anmodningen sendes. Bekræftelsen bindes til anmodningen. Når modtageren bekræfter, bliver status `mutually_verified`.

## Modtagerens adgang i to trin

1. 6-cifret kode fra SMS → kortlivet `lookupToken` (10 min). Forsøg er begrænset pr. IP, og svaret er det samme uanset hvorfor koden afvises.
2. Telefonnummeret, SMS'en blev sendt til → `recipientToken` (30 min). Højst 3 forsøg, derefter ugyldig.

Først derefter vises den personlige besked. Koden ugyldiggøres ved bekræftelse, afvisning, annullering, udløb og gensendelse.

## Kvitteringer

Kanonisk JSON (sorterede nøgler) med anmodnings-ID, status, tidspunkter, verificeringshændelses-ID'er, delte navne og SHA-256 af besked og svar. Den signeres med ECDSA P-256 i Cloud KMS. Kvitteringen udløber (90 dage) og kan tilbagekaldes. Verifikation kræver både gyldig signatur og at kvitteringen matcher den lagrede, ikke-tilbagekaldte kopi.

## Miljøer

| | development | test/sandbox | production |
|---|---|---|---|
| MitID | Mock (simuleret) | Brokerens testmiljø (påkrævet) | Brokerens production (påkrævet) |
| SMS | Console | Twilio (test-credentials) | Twilio/dansk udbyder |
| Signering | Lokal nøgle | KMS | KMS (HSM) |
| Database | Memory/Firestore-emulator | Firestore (eget projekt) | Firestore (eget projekt) |

Guards ligger i `functions/src/config.ts` og i konstruktørerne på mock-klasserne.
