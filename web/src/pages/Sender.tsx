import { redirect } from '../lib/nav';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  MAX_MESSAGE_LENGTH,
  MAX_RESENDS,
  MESSAGE_SUGGESTIONS,
  SHARE_LABEL,
  VERIFICATION_DISCLAIMER,
  isOpen,
  normalizeDanishPhone,
  type RequestMode,
  type ShareChoice,
} from '@shared/domain';
import { api, type IdentityRequestView } from '../api';
import {
  AppShell,
  BigShield,
  Button,
  ButtonLink,
  Card,
  Choice,
  Notice,
  PageTitle,
  StatusChip,
  TextArea,
  TextField,
  fmtDateTime,
} from '../components/ui';
import { IconCheck, IconChevron, IconClock, IconFlag, IconInbox, IconList, IconSend, IconShield } from '../components/icons';
import { useSession } from '../session';
import { useAsync } from '../lib/useAsync';

const isDone = (r: IdentityRequestView) => r.status === 'verified' || r.status === 'mutually_verified';

// ---------------------------------------------------------------- Hjem
export function Home() {
  const { session } = useSession();
  const { data } = useAsync(() => api.listRequests(), []);
  const unread = (data ?? []).filter((r) => r.unread);
  const waiting = (data ?? []).filter((r) => isOpen(r.status) && r.status !== 'draft');

  return (
    <AppShell>
      <h1 className="text-[2.2rem] font-extrabold tracking-tight text-ink">Hej, {session?.displayName}</h1>
      <p className="mt-1 text-xl text-ink-soft">Hvad vil du gerne gøre?</p>

      {unread.length > 0 && (
        <section className="mt-6 space-y-3" aria-label="Nye svar">
          {unread.map((r) => (
            <Link key={r.id} to={`/app/anmodninger/${r.id}`} className="fade-in flex items-center gap-4 rounded-3xl bg-leaf-light p-5 focus-ring">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-white ${isDone(r) ? 'bg-leaf' : 'bg-coral'}`}>
                {isDone(r) ? <IconShield size={26} /> : <IconFlag size={24} />}
              </span>
              <span className="flex-1">
                <span className="block text-lg font-bold text-ink">
                  {isDone(r) ? `${r.recipientLabel ?? 'Modtageren'} har bekræftet sig` : `${r.recipientLabel ?? 'Modtageren'} afviste anmodningen`}
                </span>
                <span className="block text-base text-ink-soft">Tryk for at se kvitteringen</span>
              </span>
              <IconChevron />
            </Link>
          ))}
        </section>
      )}

      <div className="mt-6 grid gap-4">
        <BigAction to="/app/send" icon={IconSend} title="Send en anmodning" sub="Bed en person bekræfte, hvem de er" primary />
        <BigAction to="/svar" icon={IconInbox} title="Besvar en anmodning" sub="Har du fået en SMS med en kode?" />
        <BigAction to="/app/anmodninger" icon={IconList} title="Mine anmodninger" sub={waiting.length ? `${waiting.length} venter på svar` : 'Se status og kvitteringer'} />
      </div>
    </AppShell>
  );
}

function BigAction({ to, icon: Icon, title, sub, primary }: { to: string; icon: typeof IconSend; title: string; sub: string; primary?: boolean }) {
  return (
    <Link
      to={to}
      className={`flex min-h-[96px] items-center gap-5 rounded-3xl p-5 shadow-soft transition focus-ring hover:-translate-y-0.5 ${primary ? 'bg-teal text-white' : 'bg-white text-ink'}`}
    >
      <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${primary ? 'bg-white/20' : 'bg-teal-light text-teal-dark'}`}>
        <Icon size={30} />
      </span>
      <span className="flex-1">
        <span className="block text-xl font-bold">{title}</span>
        <span className={`block text-base ${primary ? 'text-white/85' : 'text-ink-soft'}`}>{sub}</span>
      </span>
      <IconChevron />
    </Link>
  );
}

// ---------------------------------------------------------------- Send
export function SendRequest() {
  const { session } = useSession();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [phone, setPhone] = useState('');
  const [label, setLabel] = useState('');
  const [pick, setPick] = useState<number>(-1);
  const [message, setMessage] = useState('');
  const [ref, setRef] = useState('');
  const [mode, setMode] = useState<RequestMode>('mutual');
  const [share, setShare] = useState<ShareChoice>('verified_first_name');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const phoneOk = !!normalizeDanishPhone(phone);
  const who = label.trim() || 'Modtageren';
  const digits = (normalizeDanishPhone(phone) ?? '').replace('+45', '');
  const prettyPhone = digits ? digits.replace(/(\d{2})(?=\d)/g, '$1 ') : phone;

  const compose = (i: number) => {
    setPick(i);
    const hi = label.trim() ? `Hej ${label.trim()}. ` : 'Hej. ';
    setMessage(`${hi}${MESSAGE_SUGGESTIONS[i]} Hilsen ${session?.displayName ?? ''}`.slice(0, MAX_MESSAGE_LENGTH));
  };

  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      const draft = await api.createDraft({
        phone,
        recipientLabel: label,
        message,
        mode,
        sharedReference: ref,
        senderShare: mode === 'mutual' ? share : undefined,
      });
      if (mode === 'mutual') {
        // Frisk MitID binder afsenderens bekræftelse til netop denne anmodning, og sender den.
        redirect(await api.beginMitID('sender_verify', { returnTo: `/app/anmodninger/${draft.id}?sendt=1`, requestId: draft.id }));
      } else {
        await api.sendRequest(draft.id);
        nav(`/app/anmodninger/${draft.id}?sendt=1`, { replace: true });
      }
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const titles = ['Hvem vil du tjekke?', 'Skriv en kort besked', 'Hvem skal bekræfte sig?', 'Se det igennem'];

  return (
    <AppShell>
      <PageTitle title={titles[step]} back={step === 0 ? '/app' : undefined} />
      {step > 0 && (
        <button onClick={() => setStep(step - 1)} className="-mt-4 mb-4 text-lg font-semibold text-teal-dark underline focus-ring">
          ← Forrige trin
        </button>
      )}
      <div className="mb-6 flex gap-2" aria-label={`Trin ${step + 1} af 4`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i <= step ? 'bg-teal' : 'bg-ink/10'}`} />
        ))}
      </div>

      {step === 0 && (
        <Card className="fade-in space-y-5">
          <TextField
            label="Modtagerens mobilnummer"
            inputMode="tel"
            autoComplete="off"
            placeholder="12 34 56 78"
            value={phone}
            onChange={setPhone}
            error={phone.length >= 8 && !phoneOk ? 'Skriv et dansk mobilnummer med 8 cifre.' : null}
          />
          <TextField label="Navn eller kaldenavn (valgfrit)" hint="Kun til dig selv – så du kan kende anmodningen igen." value={label} onChange={setLabel} maxLength={40} placeholder="Peter (sofaen)" />
          <Button className="w-full" disabled={!phoneOk} onClick={() => {
              if (!message) compose(0);
              setStep(1);
            }}>
            Videre
          </Button>
        </Card>
      )}

      {step === 1 && (
        <Card className="fade-in space-y-4">
          <TextArea label="Din besked" hint="Vi har skrevet et forslag. Du kan rette i det." value={message} onChange={setMessage} max={MAX_MESSAGE_LENGTH} />
          <button
            type="button"
            onClick={() => compose((pick + 1) % MESSAGE_SUGGESTIONS.length)}
            className="text-lg font-semibold text-teal-dark underline focus-ring"
          >
            Vis et andet forslag
          </button>
          <Button className="w-full" disabled={!message.trim()} onClick={() => setStep(2)}>
            Videre
          </Button>
          <details className="pt-1">
            <summary className="cursor-pointer text-base text-ink-mute">Tilføj en fælles reference (valgfrit)</summary>
            <p className="mt-2 text-base text-ink-soft">
              Et par ord fra jeres samtale, fx “blå sofa på DBA”. Modtageren ser det og kan genkende sammenhængen.
            </p>
            <div className="mt-3">
              <TextField label="Fælles reference" value={ref} onChange={setRef} maxLength={40} />
            </div>
          </details>
        </Card>
      )}

      {step === 2 && (
        <Card className="fade-in space-y-4">
          <Choice
            name="mode"
            checked={mode === 'mutual'}
            onSelect={() => setMode('mutual')}
            title="Vi bekræfter os begge"
            badge="Anbefalet"
            desc="Du bekræfter dig også med MitID. Så kan modtageren se, at du er den, du siger."
          />
          <Choice
            name="mode"
            checked={mode === 'recipient_only'}
            onSelect={() => setMode('recipient_only')}
            title="Kun modtageren bekræfter sig"
            desc="Modtageren kan se, at du er logget ind med MitID, men ikke dit navn."
          />
          {mode === 'mutual' && (
            <fieldset className="space-y-3 pt-2">
              <legend className="mb-2 text-lg font-semibold text-ink">Hvad må modtageren se om dig?</legend>
              {(['verified_first_name', 'confirmation_only', 'verified_full_name'] as ShareChoice[]).map((s) => (
                <Choice key={s} name="share" checked={share === s} onSelect={() => setShare(s)} title={SHARE_LABEL[s]} />
              ))}
            </fieldset>
          )}
          <Button className="w-full" onClick={() => setStep(3)}>
            Videre
          </Button>
        </Card>
      )}

      {step === 3 && (
        <div className="fade-in space-y-5">
          <Card className="space-y-3">
            <p className="text-base font-semibold uppercase tracking-wide text-ink-mute">Modtageren ser</p>
            <p className="text-xl font-bold text-ink">{session?.displayName} vil gerne have bekræftet din identitet.</p>
            <blockquote className="rounded-2xl bg-sand p-4 text-lg italic text-ink">“{message}”</blockquote>
            {ref && <p className="text-base text-ink-soft">Fælles reference: <strong>{ref}</strong></p>}
            <p className="text-base text-ink-soft">
              {mode === 'mutual' ? 'I bekræfter jer begge med MitID.' : 'Kun modtageren bekræfter sig med MitID.'}
            </p>
          </Card>
          <Card className="space-y-4">
            <h2 className="text-xl font-bold text-ink">Sådan får {who} besked</h2>
            <ol className="space-y-3 text-lg text-ink-soft">
              <li className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-light font-bold text-teal-dark">1</span>
                <span>
                  {who === 'Modtageren' ? 'Modtageren' : who} får en kort SMS fra os på <strong className="whitespace-nowrap text-ink">{prettyPhone}</strong>. Den indeholder kun en kode.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-light font-bold text-teal-dark">2</span>
                <span>Når koden tastes ind på Det Er Mig, vises din hilsen.</span>
              </li>
            </ol>
            <div className="rounded-2xl bg-sand p-4 text-base text-ink-soft">
              <strong className="text-ink">Hvorfor står din hilsen ikke i SMS’en?</strong> Så kan svindlere ikke bruge Det Er Mig til at sende falske beskeder i vores navn. En rigtig SMS fra os indeholder aldrig et link.
            </div>
          </Card>
          {mode === 'mutual' && <Notice>Når du trykker “Send anmodning”, bekræfter du dig selv med MitID. Derefter sendes anmodningen.</Notice>}
          {err && <Notice tone="error">{err}</Notice>}
          <Button className="w-full" loading={busy} onClick={send}>
            <IconSend size={22} /> Send anmodning
          </Button>
        </div>
      )}
    </AppShell>
  );
}

// ---------------------------------------------------------------- Lister
export function RequestList({ history = false }: { history?: boolean }) {
  const { data, loading } = useAsync(() => api.listRequests(), []);
  const list = (data ?? []).filter((r) => (history ? !isOpen(r.status) : isOpen(r.status)));
  return (
    <AppShell>
      <PageTitle
        title={history ? 'Historik' : 'Anmodninger'}
        sub={history ? 'Afsluttede anmodninger og kvitteringer.' : 'Anmodninger, der venter på svar.'}
      />
      {loading && <p className="text-lg text-ink-mute">Henter …</p>}
      {!loading && list.length === 0 && (
        <Card className="space-y-4 text-center">
          <p className="text-lg text-ink-soft">{history ? 'Der er ingen afsluttede anmodninger endnu.' : 'Du har ingen åbne anmodninger.'}</p>
          <ButtonLink to="/app/send">Send en anmodning</ButtonLink>
        </Card>
      )}
      <ul className="space-y-3">
        {list.map((r) => {
          const { date, time } = fmtDateTime(r.createdAt);
          return (
            <li key={r.id}>
              <Link to={`/app/anmodninger/${r.id}`} className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-soft focus-ring">
                <span className="flex-1 space-y-1.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold text-ink">{r.recipientLabel ?? r.recipientPhoneMasked}</span>
                    {r.unread && <span className="h-2.5 w-2.5 rounded-full bg-coral" aria-label="Ulæst" />}
                  </span>
                  <StatusChip status={r.status} />
                  <span className="block text-base text-ink-mute">
                    {date} kl. {time} · {r.mode === 'mutual' ? 'Gensidig' : 'Kun modtager'}
                  </span>
                </span>
                <IconChevron />
              </Link>
            </li>
          );
        })}
      </ul>
    </AppShell>
  );
}

// ---------------------------------------------------------------- Detalje / kvittering
export function RequestDetail() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { data: r, error, setData } = useAsync(() => api.getRequest(id), [id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [sigOk, setSigOk] = useState<boolean | null>(null);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (r?.unread) api.markRead(r.id);
  }, [r?.unread, r?.id]);

  if (error) {
    return (
      <AppShell>
        <PageTitle title="Anmodning" back="/app/anmodninger" />
        <Notice tone="error">{error}</Notice>
      </AppShell>
    );
  }
  if (!r) return <AppShell><p className="text-lg text-ink-mute">Henter …</p></AppShell>;

  const act = async (key: string, fn: () => Promise<IdentityRequestView | void>, ok: string) => {
    setBusy(key);
    setMsg(null);
    try {
      const res = await fn();
      if (res) setData(res);
      setMsg({ tone: 'ok', text: ok });
    } catch (e) {
      setMsg({ tone: 'error', text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const created = fmtDateTime(r.createdAt);
  const done = isDone(r);
  const verifiedAt = r.recipient ? fmtDateTime(r.recipient.verifiedAt) : null;
  const who = r.recipientLabel ?? 'Modtageren';

  return (
    <AppShell>
      <PageTitle title={done ? 'Identitet bekræftet med MitID' : who} back="/app/anmodninger" />
      {params.get('sendt') && !done && isOpen(r.status) && (
        <Notice tone="ok">
          Anmodningen er sendt. Vi giver dig besked, når {who === 'Modtageren' ? 'modtageren' : who} har svaret.
        </Notice>
      )}

      {done ? (
        <section className="fade-in mt-2 space-y-5">
          <Card className="space-y-4 text-center">
            <BigShield />
            <p className="text-2xl font-extrabold text-ink">
              {r.status === 'mutually_verified' ? 'I har begge bekræftet jer' : `${who} har bekræftet sin identitet`}
            </p>
            {r.reply && <blockquote className="rounded-2xl bg-leaf-light p-5 text-left text-xl italic leading-relaxed text-ink">“{r.reply}”</blockquote>}
          </Card>

          <Card>
            <dl className="divide-y divide-ink/10 text-lg">
              <Row k="Dato" v={verifiedAt!.date} />
              <Row k="Klokkeslæt" v={verifiedAt!.time} />
              <Row k="Anmodnings-ID" v={<span className="font-mono">{r.shortId}</span>} />
              <Row k="Status" v={<StatusChip status={r.status} />} />
              <Row k="Gensidig" v={r.mode === 'mutual' ? 'Ja' : 'Nej'} />
              <Row
                k="Delte oplysninger"
                v={
                  r.recipient?.verifiedName ? (
                    <span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-leaf-light px-2.5 py-0.5 font-semibold text-leaf">
                        <IconShield size={16} /> {r.recipient.verifiedName}
                      </span>
                      <span className="mt-1 block text-base text-ink-mute">Navn bekræftet af MitID</span>
                    </span>
                  ) : (
                    'Kun bekræftelse – intet navn delt'
                  )
                }
              />
            </dl>
          </Card>

          {r.mode === 'mutual' && <MutualSteps r={r} />}

          <Notice tone="warn">{VERIFICATION_DISCLAIMER}</Notice>

          {r.receipt && (
            <Card className="space-y-3">
              <h2 className="text-lg font-bold text-ink">Digital kvittering</h2>
              <p className="text-base text-ink-soft">
                Kvitteringen er digitalt signeret, så ingen kan ændre beskeder eller tidspunkt bagefter. Gyldig til{' '}
                {fmtDateTime(r.receipt.expiresAt).date}.
              </p>
              <Button
                variant="secondary"
                className="w-full"
                onClick={async () => setSigOk(await api.verifyReceipt(r.receipt!))}
              >
                Kontrollér kvitteringen
              </Button>
              {sigOk !== null && (
                <Notice tone={sigOk ? 'ok' : 'error'}>
                  {sigOk ? 'Kvitteringen er ægte og uændret.' : 'Kvitteringen kunne ikke bekræftes. Den kan være ændret, udløbet eller tilbagekaldt.'}
                </Notice>
              )}
            </Card>
          )}
        </section>
      ) : (
        <section className="space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <StatusChip status={r.status} />
              <span className="font-mono text-base text-ink-mute">{r.shortId}</span>
            </div>
            <StatusExplain r={r} />
            {r.mode === 'mutual' && <MutualSteps r={r} />}
          </Card>
          <Card className="space-y-3">
            <h2 className="text-lg font-bold text-ink">Din besked</h2>
            <blockquote className="rounded-2xl bg-sand p-4 text-lg italic text-ink">“{r.message}”</blockquote>
            <p className="text-base text-ink-mute">
              Sendt til {r.recipientPhoneMasked} · {created.date} kl. {created.time}
            </p>
          </Card>
        </section>
      )}

      {msg && <div className="mt-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      <div className="mt-6 grid gap-3">
        {['sent', 'delivered', 'failed'].includes(r.status) && r.resendCount < MAX_RESENDS && (
          <Button variant="secondary" loading={busy === 'resend'} onClick={() => act('resend', () => api.resendRequest(r.id), 'SMS’en er sendt igen.')}>
            Send SMS igen ({MAX_RESENDS - r.resendCount} tilbage)
          </Button>
        )}
        {isOpen(r.status) && (
          <Button variant="danger" loading={busy === 'cancel'} onClick={() => act('cancel', () => api.cancelRequest(r.id), 'Anmodningen er annulleret.')}>
            Annullér anmodningen
          </Button>
        )}
        {!reporting ? (
          <Button variant="ghost" onClick={() => setReporting(true)}>
            <IconFlag size={20} /> Anmeld misbrug
          </Button>
        ) : (
          <Card className="space-y-3">
            <p className="text-lg text-ink">Vil du anmelde, at noget ved denne anmodning virker forkert?</p>
            <Button variant="danger" loading={busy === 'report'} onClick={() => act('report', () => api.reportRequest(r.id, 'sender_report'), 'Tak. Vi har modtaget din anmeldelse.').then(() => setReporting(false))}>
              Ja, anmeld
            </Button>
          </Card>
        )}
        {!isOpen(r.status) && (
          <Button
            variant="ghost"
            loading={busy === 'delete'}
            onClick={async () => {
              if (!window.confirm('Slette anmodningen og de personlige beskeder fra din historik?')) return;
              await api.deleteRequest(r.id);
              nav('/app/historik', { replace: true });
            }}
          >
            Slet fra historik
          </Button>
        )}
      </div>
    </AppShell>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 py-3">
      <dt className="text-ink-mute">{k}</dt>
      <dd className="text-right font-semibold text-ink">{v}</dd>
    </div>
  );
}

function MutualSteps({ r }: { r: IdentityRequestView }) {
  const items = [
    { ok: !!r.sender, text: 'Du har bekræftet dig.' },
    { ok: !!r.recipient, text: 'Modparten har bekræftet sig.' },
    { ok: !!r.sender && !!r.recipient, text: 'Begge har gennemført identitetskontrol.' },
  ];
  return (
    <ul className="space-y-2.5 rounded-2xl bg-paper p-4">
      {items.map((i) => (
        <li key={i.text} className="flex items-center gap-3 text-lg">
          <span className={`grid h-8 w-8 place-items-center rounded-full ${i.ok ? 'bg-leaf text-white' : 'bg-ink/10 text-ink-mute'}`}>
            {i.ok ? <IconCheck size={18} /> : <IconClock size={18} />}
          </span>
          <span className={i.ok ? 'font-semibold text-ink' : 'text-ink-mute'}>{i.text}</span>
        </li>
      ))}
    </ul>
  );
}

function StatusExplain({ r }: { r: IdentityRequestView }) {
  const t: Record<string, string> = {
    draft: 'Anmodningen er ikke sendt endnu.',
    sent: 'SMS’en er på vej til modtageren.',
    delivered: 'SMS’en er leveret. Vi venter på, at modtageren åbner anmodningen.',
    awaiting_response: 'Modtageren har åbnet anmodningen.',
    awaiting_mitid: 'Modtageren er ved at bekræfte sig med MitID.',
    declined: 'Modtageren har afvist anmodningen.',
    expired: 'Anmodningen er udløbet uden svar.',
    cancelled: 'Du har annulleret anmodningen.',
    failed: 'SMS’en kunne ikke leveres. Tjek nummeret, eller send igen.',
  };
  const exp = fmtDateTime(r.expiresAt);
  return (
    <div className="space-y-1">
      <p className="text-lg text-ink">{t[r.status]}</p>
      {isOpen(r.status) && r.status !== 'draft' && (
        <p className="text-base text-ink-mute">
          Udløber {exp.date} kl. {exp.time}
        </p>
      )}
    </div>
  );
}
