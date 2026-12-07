import { redirect } from '../lib/nav';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { API_MODE, api } from '../api';
import { TEST_IDENTITIES, mockBroker } from '../api/mock';
import { Button, Card, Notice, PageTitle, SimpleShell, Spinner, TextField } from '../components/ui';
import { IconCheck, IconLock, IconShield } from '../components/icons';
import { useSession } from '../session';

/** Kun relative stier inden for appen må bruges som retur-mål (åben redirect-beskyttelse). */
export function safeReturn(p: string | null, fallback = '/app') {
  return p && p.startsWith('/') && !p.startsWith('//') ? p : fallback;
}

export function MitIDButton({ onClick, loading, label = 'Fortsæt med MitID' }: { onClick: () => void; loading?: boolean; label?: string }) {
  // NB: I production skal brokerens/MitID's officielle knap-retningslinjer følges.
  return (
    <Button onClick={onClick} loading={loading} className="w-full">
      <IconLock size={22} /> {label}
    </Button>
  );
}

export function Login() {
  const [params] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { session } = useSession();
  const nav = useNavigate();
  const returnTo = safeReturn(params.get('til'));

  useEffect(() => {
    if (session?.onboarded) nav(returnTo, { replace: true });
  }, [session, nav, returnTo]);

  return (
    <SimpleShell>
      <PageTitle title="Log ind" sub="Du logger ind med MitID. Det tager kun et øjeblik." />
      <Card className="space-y-5">
        <ul className="space-y-3 text-lg text-ink">
          <li className="flex gap-3"><IconShield className="mt-0.5 shrink-0 text-teal" /> Du sendes til MitID gennem en godkendt identitetsudbyder.</li>
          <li className="flex gap-3"><IconLock className="mt-0.5 shrink-0 text-teal" /> Vi ser aldrig dit MitID-bruger-ID, din adgangskode eller dine koder.</li>
          <li className="flex gap-3"><IconCheck className="mt-0.5 shrink-0 text-teal" /> Er det første gang, opretter vi din profil bagefter.</li>
        </ul>
        {err && <Notice tone="error">{err}</Notice>}
        <MitIDButton
          loading={loading}
          onClick={async () => {
            setLoading(true);
            setErr(null);
            try {
              redirect(await api.beginMitID('login', { returnTo }));
            } catch (e) {
              setErr((e as Error).message);
              setLoading(false);
            }
          }}
        />
      </Card>
      <p className="mt-6 text-center text-lg text-ink-soft">
        Har du fået en SMS med en kode?{' '}
        <Link to="/svar" className="font-semibold text-teal-dark underline focus-ring">
          Besvar anmodningen her
        </Link>
        . Det kræver ingen konto.
      </p>
    </SimpleShell>
  );
}

/**
 * ⚠️ SIMULERET MITID – kun i mock-tilstand.
 * Står i stedet for brokerens hostede MitID-side. Findes ikke i http-tilstand.
 */
export function TestMitID() {
  const [params] = useSearchParams();
  const tx = params.get('tx') ?? '';
  const info = API_MODE === 'mock' ? mockBroker.getTx(tx) : null;
  const [chosen, setChosen] = useState(TEST_IDENTITIES[0].sub);
  if (API_MODE !== 'mock') return <SimpleShell><Notice tone="error">Siden findes ikke.</Notice></SimpleShell>;

  const purposeText = {
    login: 'Log ind på Det Er Mig',
    sender_verify: 'Bekræft dig selv (gensidig anmodning)',
    recipient_verify: 'Bekræft din identitet over for afsenderen',
  };

  return (
    <div className="min-h-dvh bg-[#EEF1F5]">
      <div className="bg-coral px-4 py-3 text-center text-base font-bold text-white">
        TESTMILJØ · SIMULERET MITID · Ikke rigtig MitID og ikke tilgængelig i production
      </div>
      <main className="mx-auto max-w-md px-5 py-10">
        <div className="rounded-3xl bg-white p-6 shadow-soft">
          <p className="text-sm font-semibold uppercase tracking-wide text-ink-mute">Simuleret identitetsudbyder</p>
          <h1 className="mt-1 text-2xl font-extrabold text-ink">{info ? purposeText[info.purpose] : 'Ukendt forespørgsel'}</h1>
          {!info ? (
            <Notice tone="error">Login-forsøget findes ikke eller er allerede brugt.</Notice>
          ) : (
            <>
              <p className="mt-3 text-base text-ink-soft">
                Her ville du normalt se MitID-appen eller kodeviseren. Vælg en testperson for at fortsætte.
              </p>
              <fieldset className="mt-5 space-y-3">
                <legend className="sr-only">Testperson</legend>
                {TEST_IDENTITIES.map((t) => (
                  <label key={t.sub} className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-4 ${chosen === t.sub ? 'border-teal bg-teal-light/50' : 'border-ink/10'}`}>
                    <input type="radio" name="tid" className="h-5 w-5 shrink-0 accent-[#137F7B]" checked={chosen === t.sub} onChange={() => setChosen(t.sub)} />
                    <span>
                      <span className="block text-lg font-semibold text-ink">{t.name}</span>
                      <span className="block text-sm text-ink-mute">{t.description}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="mt-6 flex flex-col gap-3">
                <Button
                  onClick={() => {
                    const id = TEST_IDENTITIES.find((t) => t.sub === chosen)!;
                    redirect(mockBroker.complete(tx, id));
                  }}
                >
                  Godkend (simuleret)
                </Button>
                <Button variant="secondary" onClick={() => redirect(mockBroker.cancel(tx))}>
                  Afbryd
                </Button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

/** Retur-side fra brokeren. Al validering sker server-side i finishMitID. */
export function MitIDReturn() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { refresh } = useSession();
  const { search } = useLocation();
  const [err, setErr] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (params.get('error')) {
      setErr('Du afbrød MitID. Der er ikke sket noget – du kan bare prøve igen.');
      return;
    }
    api
      .finishMitID(search)
      .then(async ({ purpose, returnTo }) => {
        const s = await refresh();
        if (purpose === 'login' && s && !s.onboarded) nav(`/velkommen?til=${encodeURIComponent(returnTo)}`, { replace: true });
        else nav(safeReturn(returnTo), { replace: true });
      })
      .catch((e) => setErr((e as Error).message));
  }, [params, nav, refresh, search]);

  return (
    <SimpleShell>
      <div className="py-16 text-center">
        {err ? (
          <div className="space-y-6 text-left">
            <Notice tone="warn">{err}</Notice>
            <Button variant="secondary" className="w-full" onClick={() => nav(-2)}>
              Gå tilbage
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 text-xl text-ink-soft" role="status">
            <Spinner /> Vi kontrollerer din MitID-bekræftelse …
          </div>
        )}
      </div>
    </SimpleShell>
  );
}

export function Onboarding() {
  const { session, setSession } = useSession();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const returnTo = safeReturn(params.get('til'));

  useEffect(() => {
    if (!session) nav('/log-ind', { replace: true });
  }, [session, nav]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SimpleShell>
      <div className="mb-6 flex gap-2" aria-label={`Trin ${step + 1} af 3`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i <= step ? 'bg-teal' : 'bg-ink/10'}`} />
        ))}
      </div>

      {step === 0 && (
        <div className="fade-in">
          <PageTitle title="Velkommen til Det Er Mig" sub="Du er logget ind med MitID. Nu mangler vi bare et par ting." />
          <Card className="space-y-4">
            <h2 className="text-xl font-bold text-ink">Det gemmer vi om dig</h2>
            <ul className="space-y-2 text-lg text-ink-soft">
              <li>• En intern reference fra MitID-udbyderen, så vi kan genkende dig næste gang</li>
              <li>• Det visningsnavn, du selv vælger</li>
              <li>• Dit telefonnummer, hvis du vælger at tilføje det</li>
              <li>• Dine anmodninger, beskeder og kvitteringer – i en begrænset periode</li>
            </ul>
            <h2 className="pt-2 text-xl font-bold text-ink">Det gemmer vi aldrig</h2>
            <ul className="space-y-2 text-lg text-ink-soft">
              <li>• Dit CPR-nummer</li>
              <li>• Dit MitID-bruger-ID, adgangskoder eller koder</li>
            </ul>
            <Button className="w-full" onClick={() => setStep(1)}>Fortsæt</Button>
          </Card>
        </div>
      )}

      {step === 1 && (
        <div className="fade-in">
          <PageTitle title="Hvad skal du hedde?" sub="Dit visningsnavn er det, andre ser, når du sender en anmodning." />
          <Card className="space-y-5">
            <TextField label="Visningsnavn" hint="Fx dit fornavn. Du kan ændre det senere." value={name} onChange={setName} maxLength={30} autoComplete="given-name" placeholder="Inge" />
            <Notice>Visningsnavnet er valgt af dig selv. Det vises altid adskilt fra et navn, der er bekræftet af MitID.</Notice>
            <label className="flex items-start gap-3 text-lg text-ink">
              <input type="checkbox" className="mt-1 h-6 w-6 shrink-0 accent-[#137F7B]" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
              <span>Jeg accepterer <Link to="/vilkaar" target="_blank" className="font-semibold text-teal-dark underline">vilkårene</Link></span>
            </label>
            <label className="flex items-start gap-3 text-lg text-ink">
              <input type="checkbox" className="mt-1 h-6 w-6 shrink-0 accent-[#137F7B]" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} />
              <span>Jeg har læst <Link to="/privatliv" target="_blank" className="font-semibold text-teal-dark underline">privatlivspolitikken</Link></span>
            </label>
            {err && <Notice tone="error">{err}</Notice>}
            <Button
              className="w-full"
              loading={busy}
              disabled={name.trim().length < 2 || !terms || !privacy}
              onClick={() =>
                run(async () => {
                  setSession(await api.completeOnboarding({ displayName: name, acceptedTerms: terms, acceptedPrivacy: privacy }));
                  setStep(2);
                })
              }
            >
              Gem og fortsæt
            </Button>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="fade-in">
          <PageTitle title="Tilføj dit telefonnummer" sub="Valgfrit. Så kan vi give dig besked, når nogen svarer." />
          <Card className="space-y-5">
            {!codeSent ? (
              <>
                <TextField label="Mobilnummer" inputMode="tel" autoComplete="tel" placeholder="12 34 56 78" value={phone} onChange={setPhone} />
                <Notice>Dit telefonnummer bruges kun til beskeder. Det er aldrig et bevis på, hvem du er.</Notice>
                {err && <Notice tone="error">{err}</Notice>}
                <Button className="w-full" loading={busy} onClick={() => run(async () => { await api.startPhoneVerification(phone); setCodeSent(true); })}>
                  Send kode
                </Button>
              </>
            ) : (
              <>
                <TextField label="Kode fra SMS" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={setCode} maxLength={6} />
                {API_MODE === 'mock' && <Notice tone="warn">Demo: alle 6-cifrede koder virker, fx 123456.</Notice>}
                {err && <Notice tone="error">{err}</Notice>}
                <Button className="w-full" loading={busy} onClick={() => run(async () => { setSession(await api.confirmPhoneVerification(code)); nav(returnTo, { replace: true }); })}>
                  Bekræft nummer
                </Button>
              </>
            )}
            <Button variant="ghost" className="w-full" onClick={() => nav(returnTo, { replace: true })}>
              Spring over
            </Button>
          </Card>
        </div>
      )}
    </SimpleShell>
  );
}

/**
 * ⚠️ Kun `npm run dev` mod lokal backend med IDENTITY_PROVIDER=mock.
 * Svarer til backendens MockIdentityProvider. Indgår ikke i production-builds.
 */
export function DevBroker() {
  const [params] = useSearchParams();
  if (!import.meta.env.DEV) return <SimpleShell><Notice tone="error">Siden findes ikke.</Notice></SimpleShell>;
  const state = params.get('state') ?? '';
  return (
    <SimpleShell>
      <div className="mb-4 rounded-2xl bg-coral p-3 text-center font-bold text-white">DEVELOPMENT · SIMULERET MITID</div>
      <Card className="space-y-3">
        {TEST_IDENTITIES.map((t) => (
          <Button key={t.sub} variant="secondary" className="w-full" onClick={() => redirect(`/mitid/retur?code=${t.sub}&state=${encodeURIComponent(state)}`)}>
            {t.name}
          </Button>
        ))}
      </Card>
    </SimpleShell>
  );
}
