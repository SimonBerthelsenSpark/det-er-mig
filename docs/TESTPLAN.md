# Testplan og acceptkriterier

## Automatiserede tests (i dag)
`cd functions && npm test`: 30 tests, alle grønne.

| Område fra masterprompten | Test | Status |
|---|---|---|
| Oprettelse af bruger | `fuldt flow › gensidig verificering`, HTTP-onboarding | ✅ |
| Personlig besked / kvittering | `gensidig verificering med kvittering` | ✅ |
| Gensidig verificering | samme + `kan ikke sendes uden frisk MitID` | ✅ |
| Udløbne anmodninger | `udløbne anmodninger` | ✅ |
| Genbrugte koder / replay | `MitID-transaktioner kan ikke genbruges`, `koden dør` | ✅ |
| Ugyldige tokens | forfalsket state, telefon-mismatch | ✅ |
| Afviste anmodninger | blokering/anmeldelse | ✅ |
| Manglende SMS-levering | Console-provider: numre på `…0000` fejler (manuelt) | 🟡 automatiseres |
| Manipulerede verificeringsresultater | manipuleret kvittering, tilbagekaldt kvittering, ingen klient-genvej | ✅ |
| Uautoriseret adgang | `andre brugere kan ikke se mine anmodninger`, 401 uden login | ✅ |
| CSRF / Origin | HTTP-tests | ✅ |
| Sletning af brugerdata | `sletning af konto` | ✅ |
| Miljø-guards | mock/console/local-dev nægtes i production; test kræver broker | ✅ |
| Kompromitterede sessions | Session-rotation og udløb er implementeret | 🟡 mangler dedikeret test |
| Rigtig MitID i brokerens testmiljø | – | ⛔ afventer broker-adgang |
| Afsendelse/modtagelse af rigtig SMS | – | ⛔ afventer SMS-konto |
| Betaling | – | ⛔ fase 6 |

Klikflowet i browseren: `e2e/klikflow.py` (Playwright).

## Manuelle testscenarier (brokerens testmiljø)
1. Ny bruger logger ind med MitID-testbruger → oprettelse → sender gensidig anmodning på under 30 sek.
2. Modtager på anden telefon: indtaster kode fra SMS → nummer → bekræfter med MitID-testbruger på under 60 sek. uden app.
3. Afbryd MitID midt i flowet → appen forklarer roligt, og anmodningen kan stadig besvares.
4. Modtager forsøger med afsenderens MitID → afvises.
5. Tryk "tilbage" i browseren efter verificering → ingen dobbelt verificering.
6. Vent til udløb → kode afvises, status "Udløbet".
7. Gensend to gange → tredje forsøg afvises; gammel kode virker ikke.

## Brugertest med personer over 70 år
- 6–8 deltagere, egne telefoner, ingen hjælp.
- Opgaver: (a) "Tjek om sælgeren af sofaen er den, han siger", (b) "Du har fået denne SMS – hvad gør du?", (c) "Hvad betyder det grønne skjold?"
- Succes: (a) og (b) løses uden hjælp, og mindst 80 % kan med egne ord forklare, at bekræftelsen **ikke** garanterer mod svindel.
- Mål tid, fejlklik, tøven og citater. Justér tekster før lancering.

## Acceptkriterier (fra masterprompten)
- [ ] Afsender: anmodning sendt < 30 sek. efter login
- [ ] Modtager: bekræftelse < 60 sek. og ingen app
- [ ] Brugerne forstår, hvad verificeringen beviser og ikke beviser
- [x] Ingen verificering uden server-valideret autentifikation i production (håndhævet i kode og test; endelig verifikation ved pentest)
- [ ] WCAG 2.2 AA: automatisk scanning (axe) + manuel test med skærmlæser (VoiceOver/TalkBack) og 200 % zoom
