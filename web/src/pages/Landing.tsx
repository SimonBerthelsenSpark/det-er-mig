import { Link } from 'react-router-dom';
import { ButtonLink, Logo } from '../components/ui';
import { TwoPeopleIllustration } from '../components/Illustration';
import {
  IconEye,
  IconFamily,
  IconHand,
  IconHeartChat,
  IconLock,
  IconMessage,
  IconPlus,
  IconSend,
  IconShield,
  IconSofa,
} from '../components/icons';
import { useSession } from '../session';

const STEPS = [
  { n: 1, title: 'Send en personlig anmodning', text: 'Skriv telefonnummeret og en kort hilsen. Det tager under et halvt minut.', icon: IconSend },
  { n: 2, title: 'Modtageren bekræfter sig med MitID', text: 'Personen får en SMS med en kode og bekræfter sig selv – uden at installere noget.', icon: IconShield },
  { n: 3, title: 'Du modtager en personlig kvittering', text: 'Du ser tydeligt, at identiteten er bekræftet, og hvornår – sammen med en hilsen.', icon: IconHeartChat },
];

const USES = [
  { text: 'Når du handler med en fremmed.', sub: 'Fx på DBA eller Facebook Marketplace.', icon: IconSofa },
  { text: 'Når du møder en person på en datingside.', sub: 'Inden I mødes første gang.', icon: IconHeartChat },
  { text: 'Når du modtager en mistænkelig besked.', sub: 'På SMS, mail eller sociale medier.', icon: IconMessage },
  { text: 'Når nogen udgiver sig for at være et familiemedlem.', sub: '“Hej mor, jeg har fået nyt nummer …”', icon: IconFamily },
  { text: 'Når du ønsker en ekstra identitetskontrol.', sub: 'Før du overfører penge eller deler noget privat.', icon: IconPlus },
];

const PRIVACY = [
  { text: 'Vi anvender MitID gennem en godkendt identitetsudbyder.', icon: IconShield },
  { text: 'Vi opbevarer aldrig dine MitID-adgangsoplysninger.', icon: IconLock },
  { text: 'Du bestemmer selv, om du vil acceptere en anmodning.', icon: IconHand },
  { text: 'Vi deler ikke dit CPR-nummer med andre brugere.', icon: IconEye },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Hvad er Det Er Mig?',
    a: 'En enkel tjeneste, hvor du kan bede en anden person om at bekræfte sin identitet med MitID. Du får en kvittering, når personen har bekræftet sig.',
  },
  {
    q: 'Skal den anden person installere en app?',
    a: 'Nej. Modtageren åbner selv Det Er Mig i sin browser, skriver koden fra SMS’en og bekræfter sig med MitID. Det kræver ingen app og ingen fast konto.',
  },
  {
    q: 'Kan I se mine MitID-oplysninger?',
    a: 'Nej. Du logger ind direkte hos MitID gennem en godkendt identitetsudbyder. Vi ser aldrig dit bruger-ID, din adgangskode eller dine koder.',
  },
  {
    q: 'Får den anden person mit CPR-nummer?',
    a: 'Nej, aldrig. Den anden person ser kun dit visningsnavn – og dit navn fra MitID, hvis du selv vælger at dele det.',
  },
  {
    q: 'Beviser en bekræftelse, at personen er ærlig?',
    a: 'Nej. Den viser, at en rigtig person har bekræftet sig med MitID i forbindelse med netop din anmodning. Det er en ekstra tryghed – ikke en garanti mod svindel. Brug stadig din sunde fornuft.',
  },
  {
    q: 'Vil Det Er Mig nogensinde bede om mine koder?',
    a: 'Nej. Vi beder aldrig om MitID-koder, adgangskoder eller betalingsoplysninger via SMS, telefon eller mail. Får du sådan en henvendelse, er det svindel.',
  },
  {
    q: 'Hvad koster det?',
    a: 'Din første bekræftelse er gratis. Derefter er de foreløbige priser 5 kr. pr. bekræftelse, 19 kr. om måneden for et privat abonnement eller 39 kr. om måneden for familien. Priserne kan blive justeret inden lancering.',
  },
  {
    q: 'Hvor længe gemmer I mine oplysninger?',
    a: 'Personlige beskeder slettes automatisk efter en fast periode. Du kan altid hente dine data eller slette din konto under “Min profil”.',
  },
  {
    q: 'Hvad gør jeg, hvis jeg får en anmodning, jeg ikke forventede?',
    a: 'Du kan bare afvise den. Du kan også anmelde den og blokere flere anmodninger fra afsenderen. Du er aldrig forpligtet til at bekræfte dig.',
  },
];

export default function Landing() {
  const { session } = useSession();
  return (
    <div className="min-h-dvh">
      <a href="#indhold" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:p-3">
        Gå til indhold
      </a>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Logo />
        <Link to={session ? '/app' : '/log-ind'} className="rounded-xl px-4 py-2.5 text-lg font-semibold text-teal-dark focus-ring hover:bg-teal-light">
          {session ? 'Til min side' : 'Log ind'}
        </Link>
      </header>

      <main id="indhold">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-14 pt-6 md:grid-cols-2 md:pt-14">
          <div className="fade-in">
            <p className="mb-3 inline-block rounded-full bg-teal-light px-3.5 py-1 text-base font-semibold text-teal-dark">
              Når du vil vide, hvem du taler med.
            </p>
            <h1 className="text-[2.7rem] font-extrabold leading-[1.05] tracking-tight text-ink sm:text-6xl">Er det virkelig dig?</h1>
            <p className="mt-5 text-xl leading-relaxed text-ink-soft">
              Med Det Er Mig kan du bede en anden person om at bekræfte sin identitet med MitID.
            </p>
            <p className="mt-3 text-xl leading-relaxed text-ink-soft">
              Nemt, personligt og uden at dele flere oplysninger end nødvendigt.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink to={session ? '/app/send' : '/log-ind?til=/app/send'} className="sm:min-w-[220px]">
                Tjek en person
              </ButtonLink>
              <ButtonLink to="/svar" variant="secondary" className="whitespace-nowrap">
                Jeg har modtaget en anmodning
              </ButtonLink>
            </div>
          </div>
          <TwoPeopleIllustration className="mx-auto w-full max-w-lg" />
        </section>

        {/* Sådan virker det */}
        <section className="bg-white py-16" aria-labelledby="saadan">
          <div className="mx-auto max-w-6xl px-5">
            <h2 id="saadan" className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Sådan virker det</h2>
            <ol className="mt-8 grid gap-5 md:grid-cols-3">
              {STEPS.map((s) => (
                <li key={s.n} className="rounded-3xl bg-paper p-6">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-teal text-xl font-extrabold text-white">{s.n}</span>
                    <s.icon size={30} className="text-teal" />
                  </div>
                  <h3 className="text-xl font-bold text-ink">{s.title}</h3>
                  <p className="mt-2 text-lg text-ink-soft">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Hvornår */}
        <section className="py-16" aria-labelledby="hvornaar">
          <div className="mx-auto max-w-6xl px-5">
            <h2 id="hvornaar" className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Hvornår kan du bruge Det Er Mig?</h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {USES.map((u) => (
                <li key={u.text} className="flex gap-4 rounded-3xl bg-white p-5 shadow-soft">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-leaf-light text-leaf">
                    <u.icon size={30} />
                  </span>
                  <span>
                    <span className="block text-lg font-bold text-ink">{u.text}</span>
                    <span className="mt-1 block text-base text-ink-soft">{u.sub}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Sikkerhed */}
        <section className="bg-ink py-16 text-white" aria-labelledby="sikkerhed">
          <div className="mx-auto max-w-6xl px-5">
            <h2 id="sikkerhed" className="text-3xl font-extrabold tracking-tight sm:text-4xl">Sikkerhed og privatliv</h2>
            <p className="mt-3 max-w-2xl text-lg text-white/80">Vi har bygget Det Er Mig, så du deler så lidt som muligt.</p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {PRIVACY.map((p) => (
                <li key={p.text} className="flex items-center gap-4 rounded-3xl bg-white/10 p-5">
                  <p.icon size={30} className="shrink-0 text-[#7FD6CF]" />
                  <span className="text-lg font-semibold">{p.text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-3xl border-2 border-white/25 p-5 text-lg">
              <strong>Vigtigt:</strong> En bekræftelse er ikke en garanti mod svindel. Den viser, at en rigtig person har bekræftet
              sig med MitID – ikke at personen har gode hensigter.
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-16" aria-labelledby="faq">
          <div className="mx-auto max-w-3xl px-5">
            <h2 id="faq" className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Spørgsmål og svar</h2>
            <div className="mt-8 space-y-3">
              {FAQ.map((f) => (
                <details key={f.q} className="group rounded-2xl bg-white p-5 shadow-soft open:pb-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold text-ink focus-ring">
                    {f.q}
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sand text-xl transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-lg leading-relaxed text-ink-soft">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="pb-16">
          <div className="mx-auto max-w-3xl rounded-[2rem] bg-teal px-6 py-10 text-center text-white sm:px-10">
            <p className="text-2xl font-extrabold sm:text-3xl">En lille bekræftelse. En større tryghed.</p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink to={session ? '/app/send' : '/log-ind?til=/app/send'} variant="secondary">
                Tjek en person
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink/10 py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 text-base text-ink-mute sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <nav className="flex flex-wrap gap-5" aria-label="Juridisk">
            <Link className="hover:text-ink focus-ring" to="/privatliv">Privatlivspolitik</Link>
            <Link className="hover:text-ink focus-ring" to="/vilkaar">Vilkår</Link>
            <Link className="hover:text-ink focus-ring" to="/svar">Besvar en anmodning</Link>
          </nav>
          <p>Det Er Mig er ikke en del af MitID eller Digitaliseringsstyrelsen.</p>
        </div>
      </footer>
    </div>
  );
}
