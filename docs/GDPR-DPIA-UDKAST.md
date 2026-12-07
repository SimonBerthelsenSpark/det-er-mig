# GDPR – DPIA-udkast og fortegnelse over behandlingsaktiviteter

*Udkast til juridisk gennemgang. Ikke juridisk rådgivning.*

## 1. Hvorfor en DPIA?
Behandlingen omfatter identitetsverificering med national eID, systematisk behandling af telefonnumre og kommunikation mellem private samt potentielt sårbare brugere (ældre). Det taler for at gennemføre en konsekvensanalyse (art. 35).

## 2. Beskrivelse
**Formål:** At lade en person bede en anden person om at bekræfte sin identitet med MitID og give begge parter en kvittering.
**Kategorier af registrerede:** Afsendere (brugere med konto) og modtagere (ingen konto).
**Kategorier af oplysninger:**

| Data | Afsender | Modtager | Kilde |
|---|---|---|---|
| Pseudonym broker-reference (`sub`, kun HMAC-hash) | ✓ | ✓ (i verificeringshændelse) | Broker |
| Navn fra MitID | Kun hvis valgt pr. anmodning | Kun hvis valgt pr. anmodning | Broker |
| Visningsnavn | ✓ | – | Bruger |
| Telefonnummer | Valgfrit | ✓ (indtastet af afsender) | Bruger |
| Personlig besked / kvittering | ✓ | ✓ | Bruger |
| Tidsstempler, status, tekniske logs, IP (kun HMAC til rate limiting) | ✓ | ✓ | System |
| **CPR-nummer** | **Behandles ikke** | **Behandles ikke** | – |

## 3. Behandlingsgrundlag (skal valideres juridisk)
- Levering af tjenesten til afsenderen: art. 6(1)(b) (kontrakt).
- Modtagerens oplysninger: art. 6(1)(f) (legitim interesse i at kunne modtage og besvare en anmodning) frem til modtagerens aktive valg. Selve verificeringen og navnedelingen sker på modtagerens eget, informerede valg.
- Sikkerhed, misbrugsforebyggelse og audit: art. 6(1)(f).
- Bogføring ved betaling: art. 6(1)(c).
- Samtykke bruges **ikke** som hovedgrundlag. Vilkår og privatlivspolitik registreres som accept (ConsentRecords).

## 4. Nødvendighed og proportionalitet
- Dataminimering: Kun `openid`-scope anmodes. Navn deles kun pr. anmodning og efter aktivt valg. Ingen CPR.
- Personlig besked vises ikke i SMS.
- Opbevaring: beskeder og verificeringsdetaljer 90 dage (TTL), åbne anmodninger 48 t, sessioner 12 t, rate-limit-tællere minutter–døgn, audit/sikkerhedslogs 12 mdr. uden indhold.
- Rettigheder: indsigt/dataportabilitet (JSON-eksport), sletning (konto og enkeltanmodninger), berigtigelse (visningsnavn).

## 5. Risici for de registrerede og tiltag
| Risiko | Sandsynlighed / alvor | Tiltag |
|---|---|---|
| Uønsket kontakt/chikane via anmodninger | Middel / middel | Grænser, blokering, anmeldelse, ingen fri tekst i SMS |
| Fejlagtig tryghed ("verificeret = ærlig") | Høj / høj | Tydelig forklaring på hver kvittering og i FAQ |
| Læk af telefonnumre/beskeder | Lav / høj | Ingen klientadgang til DB, kryptering, HMAC, TTL, adgangskontrol |
| Profilering af hvem der tjekker hvem | Lav / middel | Ingen opslag på tværs, admin kun aggregater |
| Overførsel til tredjelande (SMS-udbyder) | Middel / middel | EU-udbyder foretrækkes, ellers SCC + TIA |

## 6. Fortegnelse over behandlingsaktiviteter (art. 30)
| Aktivitet | Formål | Kategorier | Modtagere/databehandlere | Slettefrist |
|---|---|---|---|---|
| Brugerkonto | Login og profil | Broker-ref (hash), visningsnavn, tlf. | Google Cloud (EU), broker | Til konto slettes |
| Identitetsanmodning | Kernetjeneste | Tlf., besked, status | Google Cloud, SMS-udbyder | 90 dage |
| Verificering | Kernetjeneste | Broker-ref (hash), evt. navn, tidspunkter | Broker, Google Cloud | 90 dage |
| Kvitteringer | Bevis/integritet | Hashes, evt. navn | Google Cloud KMS | 90 dage, tilbagekaldelig |
| SMS-levering | Levering/omkostning | Tlf., leveringsstatus | SMS-udbyder | 90 dage |
| Sikkerhed og audit | Misbrug/hændelser | Pseudonyme hændelser | Google Cloud | 12 mdr. |
| Betaling (fase 6) | Opkrævning | Betalingsreference | Betalingsudbyder | 5 år (bogføringsloven) |

## 7. Håndtering af sikkerhedsbrud
Alarmer i Cloud Monitoring → vagt → vurdering inden for 24 t → anmeldelse til Datatilsynet inden for 72 t, hvis der er risiko → underretning af berørte ved høj risiko. Procedure og kontaktliste skal udarbejdes.
