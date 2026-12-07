# Trusselsmodel (udkast)

Metode: STRIDE pr. aktiv og flow. Skal opdateres løbende og gennemgås før penetrationstest.

**Aktiver:** verificeringsresultater, kvitteringer, personlige beskeder, telefonnumre, sessionscookies, signeringsnøgle, broker-credentials, CODE_PEPPER, administrative funktioner.

| # | Trussel | Scenarie | Modforanstaltning (implementeret ✅ / planlagt 🟡) |
|---|---|---|---|
| 1 | **Kompromitteret telefonnummer** | Angriber har modtagerens SMS'er | Telefonnummer er aldrig et identitetsbevis ✅. Verificering kræver MitID ✅. Kvitteringen siger udtrykkeligt, at nummerejerskab ikke er bevist ✅ |
| 2 | **SIM-swapping** | Angriber overtager offerets nummer og svarer selv | Angriberen må bekræfte med sit **eget** MitID, og navnedeling viser det rigtige navn ✅. Afsenderen ser kun den person, der faktisk bekræftede sig ✅ |
| 3 | **Phishing** | Falske "Det Er Mig"-SMS'er med link | Rigtige SMS'er indeholder aldrig links eller fri tekst ✅. Teksten lærer brugeren at åbne tjenesten selv ✅. Afsendernavn er ikke bevis ✅. Domæne-overvågning 🟡 |
| 4 | **Misbrug som spam-/phishing-kanal** | Angriber sender anmodninger for at nå mange numre | Personlig besked kun inde i appen ✅. Kræver MitID-login ✅. Grænser pr. bruger/dag og pr. modtagernummer ✅. Blokering og anmeldelse ✅. Udgiftsloft hos SMS-udbyder 🟡 |
| 5 | **Stjålne sessions** | XSS eller stjålen cookie | HttpOnly/Secure/SameSite=Strict ✅. CSP uden inline scripts ✅. 30 min inaktivitet / 12 t absolut ✅. Session-id roteres ved login ✅. Følsomme handlinger kræver frisk MitID ✅ |
| 6 | **Falske verificeringsresultater** | Klient påstår "verificeret" | Status sættes kun server-side efter tokenvalidering ✅. State machine afviser ugyldige overgange ✅. Test: `verificering kræver at modtageren har forberedt` ✅ |
| 7 | **Replay af MitID-svar** | Genbrug af `code/state` | Transaktion forbruges atomisk ✅, nonce/PKCE/max_age ✅. Test findes ✅ |
| 8 | **Manipulerede beskeder** | Ændring af besked/svar efter verificering | SHA-256 af besked og svar i signeret kvittering ✅. Test af manipulation ✅ |
| 9 | **Kompromitteret database** | Dump af Firestore | Koder, tokens, session-id'er og broker-subjects lagres som HMAC med pepper i Secret Manager ✅. Ingen CPR ✅. Signeringsnøgle ikke i DB ✅. Feltkryptering af telefonnumre med KMS 🟡 |
| 10 | **Kompromitteret signeringsnøgle** | Forfalskede kvitteringer | Nøgle i KMS/HSM, kun sign-rettighed til service-konto ✅ (konfiguration). Nøgle-ID i hver kvittering, rotation og tilbagekaldelse ✅/🟡 |
| 11 | **Misbrug af ægte MitID** | Svindler bekræfter sig korrekt med eget MitID | Kan ikke forhindres teknisk. Tydelig formidling: "ikke en garanti mod svindel" ✅. Valgfri navnedeling fra MitID ✅. Fælles reference fra samtalen ✅ |
| 12 | **Social engineering** | "Læs koden op for mig" | SMS og UI siger tydeligt, at vi aldrig beder om koder ✅. Koden er værdiløs uden telefonnummeret + modtagerens eget MitID ✅ |
| 13 | **Videresendelse af anmodningskoder** | Modtager videresender kode til tredjepart | Tredjeparten skal kende nummeret og bekræfte med **sit eget** MitID. Afsenderen ser hvem, hvis navn deles ✅ |
| 14 | **Brute force af koder** | Gætte 6 cifre | 10 forsøg/15 min pr. IP ✅, generiske fejl ✅, 48 t levetid ✅, telefonnummer som andet trin ✅. Cloud Armor 🟡 |
| 15 | **Telefonnummer-enumeration** | Finde ud af om et nummer bruger tjenesten | Ingen opslag på numre ✅. Samme svar for ukendte/udløbne koder ✅. Blokering afsløres ikke for afsender ✅ |
| 16 | **Manipulation af administrative funktioner** | Admin markerer nogen som verificeret | Funktionen findes ikke ✅. Admin ser kun aggregater ✅. Kræver MitID-login inden for 15 min ✅ og allow-list ✅. Audit-log ✅. Separat admin-app med IAP 🟡 |
| 17 | **CSRF** | Fremmed side udfører handlinger | Origin-tjek + double-submit token ✅. SameSite=Strict ✅. Test ✅ |
| 18 | **Åben redirect** | `returnTo` til fremmed domæne | Kun relative stier accepteres (front og back) ✅ |
| 19 | **Selv-verificering** | Afsender bekræfter sin egen anmodning | Identitetsreferencer sammenlignes ✅. Test ✅ |
| 20 | **Supply chain** | Ondsindet afhængighed | Dependabot, `npm audit`, CodeQL i CI ✅. Låste versioner via lockfiles ✅ |

## Resterende risici, der skal håndteres før lancering
- Rate limiting pr. IP er svag mod botnet. Supplér med Cloud Armor og evt. proof-of-work/captcha ved mistanke.
- Ældre brugere kan stadig blive lokket til at bekræfte sig over for en svindler ("bare bekræft dig, så sender jeg pengene"). Formuleringer og brugertest skal adressere dette direkte.
- `recipientToken` ligger i `sessionStorage`. Det kan flyttes til en HttpOnly-cookie for at reducere XSS-eksponering.
