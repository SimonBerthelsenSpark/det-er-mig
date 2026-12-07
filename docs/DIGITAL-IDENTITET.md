# Fremtidssikring: digital identitet, EUDI Wallet og blockchain

Første version bruger MitID via broker. Arkitekturen er forberedt på mere, uden at første version bliver mere kompleks.

## Hvordan arkitekturen er forberedt
- **`IdentityProvider`-interfacet** er protokol-neutralt. En ny udbyder (fx en EUDI Wallet-verifier via OpenID4VP) implementerer `begin()` og `complete()` og returnerer en `VerifiedIdentity`.
- **`share`-valget** (kun bekræftelse / fornavn / fuldt navn) er allerede *selective disclosure* i praksis. Med Verifiable Credentials (SD-JWT VC) kan det udvides til fx "er over 18" uden navn.
- **Signerede kvitteringer** har versionsfelt (`v`) og nøgle-ID (`kid`). Det gør det muligt senere at udstede kvitteringen som en W3C Verifiable Credential, som brugeren kan gemme i sin egen wallet.

## Spor at undersøge
| Teknologi | Relevans | Hvornår |
|---|---|---|
| EU Digital Identity Wallet / eIDAS 2.0 | Grænseoverskridende verificering; selective disclosure som standard | Når den danske wallet og relying party-registrering er tilgængelig |
| W3C Verifiable Credentials (SD-JWT VC) | Kvitteringer, som brugeren ejer og kan vise igen | Efter MVP |
| OpenID4VP | Standardprotokol til at modtage credentials fra wallets | Sammen med EUDI |
| Zero-Knowledge Proofs | "Samme person som sidst" uden at afsløre identitet | Forskning |
| Decentraliserede identifikatorer (DID) | Udsteder-identitet for Det Er Mig som credential-udsteder | Kun hvis VC-sporet vælges |

## Blockchain
Ikke en del af første version. Hvis den bruges senere, er det **kun** til ikke-personhenførbare data: Det Er Mig's offentlige signeringsnøgler, tillidsregistre og tilbagekaldelseslister (fx som statusliste-hashes).

**Gemmes aldrig på en offentlig blockchain:** CPR-numre, telefonnumre, navne, ansigtsbilleder, private beskeder, hashes af disse (de kan gættes) eller identificerbare brugerhistorikker.
