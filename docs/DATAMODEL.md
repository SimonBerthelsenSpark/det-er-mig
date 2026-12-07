# Datamodel (Firestore)

Alle collections tilgås **kun** af backend via Admin SDK. `firestore.rules` nægter al klientadgang.
Felter med `*Hash` er HMAC-SHA256 med `CODE_PEPPER` (Secret Manager). Datoer er ISO-strenge, spejlet til `*Ts`-Timestamps til TTL.

| Collection | Dokument-id | Nøglefelter | Adgang | Sletning |
|---|---|---|---|---|
| `users` | `usr_…` | identityRefHash, displayName, phone, consents, role | Ejer via API | Ved kontosletning |
| `identityReferences` | identityRefHash | userId, provider | Kun backend | Ved kontosletning |
| `sessions` | HMAC(sid) | userId, authenticatedAt, expiresAt, absoluteExpiresAt, csrf | Kun backend | TTL 12 t |
| `identityRequests` | `req_…` | senderId, recipientPhone(+Hash), message(+Sha256), mode, status, codeHash, sender, recipient, reply, receipt, deleteAt | Afsender (egne), modtager via token | TTL 90 dage (`deleteAtTs`) |
| `verificationEvents` | auto | requestId, role, identityRefHash, provider, simulated, acr, authTime, durationSec | Kun backend | 90 dage |
| `signedReceipts` | `rcpt_…` | payload, signature, keyId, revoked | Verifikation via API | 90 dage |
| `smsDeliveries` | auto | requestId, provider, providerMessageId, status, segments, costDkk | Kun backend/admin-aggregat | 90 dage |
| `consentRecords` | auto | userId, terms, privacy, at | Kun backend | Konto + forældelsesfrist |
| `auditEvents` | auto | type, ref, actor (ingen indhold) | Kun backend | 12 mdr. |
| `abuseReports` | auto | requestId, by, reason | Kun backend (moderation) | 12 mdr. |
| `blockedContacts` | auto | key = HMAC(senderId\|phone) | Kun backend | Til ophævelse |
| `securityEvents` | auto | type, ref | Kun backend | 12 mdr. |
| `mitidTransactions` | HMAC(state) | nonce, codeVerifier, purpose, binding, used | Kun backend | TTL 10 min |
| `recipientTokens` | HMAC(token) | kind, requestId, attempts | Kun backend | TTL 10–30 min |
| `phoneVerifications` | userId | phone, codeHash, attempts | Kun backend | Ved brug/10 min |
| `notifications` | auto | userId, requestId, type, read | Ejer via API | 90 dage |
| `providerCosts` | auto | provider, kind, segments, costDkk | Admin-aggregat | 5 år |
| `rateLimits` | key:bucket | n | Kun backend | TTL |
| `subscriptions`, `payments` | – | *Fase 6* | – | Bogføringsloven |

**Identitetsdata er adskilt fra profiler:** `users` indeholder ingen MitID-data. Koblingen ligger i `identityReferences` (hash), og verificeringer ligger i `verificationEvents`.
**Hver anmodning** har et internt id (`req_…`), et menneskeligt id (`DEM-XXXX-XX`) og en eksplicit state machine (`shared/domain.ts`).
