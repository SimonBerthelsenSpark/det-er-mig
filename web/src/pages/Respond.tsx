import { redirect } from '../lib/nav';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MAX_MESSAGE_LENGTH, REPLY_SUGGESTIONS, SHARE_LABEL, type ShareChoice } from '@shared/domain';
import { API_MODE, api, type RecipientView } from '../api';
import { BigShield, Button, Card, Choice, Notice, PageTitle, SimpleShell, TextArea, TextField, fmtDateTime } from '../components/ui';
import { IconFlag, IconLock, IconShield, IconX } from '../components/icons';
import { MitIDButton } from './Auth';

type Step = 'code' | 'phone' | 'view' | 'reply' | 'done' | 'declined' | 'reported' | 'report';
const TOKEN_KEY = 'dem-recipient-token';

export default function Respond() {
  const [params] = useSearchParams();
  const [step, setStep] = useState<Step>('code');
  const [code, setCode] = useState(params.get('kode') ?? '');
  const [lookup, setLookup] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [v, setV] = useState<RecipientView | null>(null);
  const [pick, setPick] = useState(0);
  const [reply, setReply] = useState(REPLY_SUGGESTIONS[0]);
  const [share, setShare] = useState<ShareChoice>('verified_first_name');
  const [block, setBlock] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Retur fra MitID: genoptag med den gemte, kortlivede modtager-token.
  useEffect(() => {
    const t = sessionStorage.getItem(TOKEN_KEY);
    if (!params.get('retur') || !t) return;
    api
      .getRecipientView(t)
      .then((view) => {
        setV(view);
        if (view.status === 'verified' || view.status === 'mutually_verified') {
          setStep('done');
          sessionStorage.removeItem(TOKEN_KEY);
        } else setStep('view');
      })
      .catch((e) => setErr((e as Error).message));
  }, [params]);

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

  const created = v ? fmtDateTime(v.createdAt) : null;

  return (
    <SimpleShell>
      {step === 'code' && (
        <div className="fade-in">
          <PageTitle title="Besvar en anmodning" sub="Skriv koden fra den SMS, du har fået." />
          <Card className="space-y-5">
            <TextField
              label="Anmodningskode"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6 cifre"
              maxLength={7}
              value={code}
              onChange={(x) => setCode(x.replace(/[^\d ]/g, ''))}
              className="min-h-[64px] rounded-2xl border-2 border-ink/15 bg-white px-4 text-center font-mono text-3xl tracking-[0.35em] text-ink focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/20"
            />
            {API_MODE === 'mock' && <Notice tone="warn">Demo: alle 6-cifrede koder virker, fx 123456.</Notice>}
            {err && <Notice tone="error">{err}</Notice>}
            <Button className="w-full" loading={busy} disabled={code.replace(/\s/g, '').length !== 6} onClick={() => run(async () => { setLookup((await api.lookupCode(code)).lookupToken); setStep('phone'); })}>
              Fortsæt
            </Button>
          </Card>
          <div className="mt-6 flex gap-3 rounded-2xl bg-teal-light/70 p-4 text-lg text-ink">
            <IconLock className="mt-1 shrink-0 text-teal-dark" />
            <p>Det Er Mig beder <strong>aldrig</strong> om dine MitID-koder via SMS, telefon eller mail. Du skal kun bruge MitID inde på siden her.</p>
          </div>
        </div>
      )}

      {step === 'phone' && (
        <div className="fade-in">
          <PageTitle title="Ét ekstra tjek" sub="Skriv det mobilnummer, SMS’en blev sendt til. Så ved vi, at koden er din." />
          <Card className="space-y-5">
            <TextField label="Dit mobilnummer" inputMode="tel" autoComplete="tel" placeholder="12 34 56 78" value={phone} onChange={setPhone} />
            {API_MODE === 'mock' && <Notice tone="warn">Demo: alle danske mobilnumre med 8 cifre virker.</Notice>}
            {err && <Notice tone="error">{err}</Notice>}
            <Button
              className="w-full"
              loading={busy}
              onClick={() =>
                run(async () => {
                  const view = await api.openRequest(lookup!, phone);
                  sessionStorage.setItem(TOKEN_KEY, view.token);
                  setV(view);
                  setStep('view');
                })
              }
            >
              Vis anmodningen
            </Button>
          </Card>
        </div>
      )}

      {step === 'view' && v && (
        <div className="fade-in space-y-5">
          <PageTitle title={`${v.senderDisplayName} vil gerne have bekræftet din identitet.`} />
          <Card className="space-y-4">
            <blockquote className="rounded-2xl bg-sand p-5 text-xl italic leading-relaxed text-ink">“{v.message}”</blockquote>
            {v.sharedReference && (
              <p className="text-lg text-ink-soft">
                Fælles reference fra jeres samtale: <strong className="text-ink">{v.sharedReference}</strong>
              </p>
            )}
            <ul className="space-y-2 text-lg text-ink">
              <li className="flex gap-3">
                <IconShield className="mt-0.5 shrink-0 text-leaf" />
                <span>
                  <strong>{v.senderDisplayName}</strong> er logget ind med MitID.{' '}
                  {v.senderVerifiedName ? (
                    <>Navn bekræftet af MitID: <strong>{v.senderVerifiedName}</strong>.</>
                  ) : (
                    <span className="text-ink-soft">“{v.senderDisplayName}” er et navn, personen selv har valgt.</span>
                  )}
                </span>
              </li>
              <li className="text-ink-soft">Sendt {created!.date} kl. {created!.time}</li>
            </ul>
          </Card>
          <Card className="space-y-2">
            <h2 className="text-lg font-bold text-ink">Hvad betyder det, hvis du bekræfter?</h2>
            <p className="text-lg text-ink-soft">
              {v.senderDisplayName} får at vide, at en person har bekræftet sig med MitID i forbindelse med denne anmodning – og den hilsen, du skriver. Du vælger selv, om dit navn fra MitID må vises. Dit CPR-nummer deles aldrig.
            </p>
          </Card>
          {err && <Notice tone="error">{err}</Notice>}
          <div className="grid gap-3">
            <Button onClick={() => setStep('reply')}>
              <IconShield size={22} /> Bekræft med MitID
            </Button>
            <Button variant="secondary" loading={busy} onClick={() => run(async () => { await api.recipientDecline(v.token); sessionStorage.removeItem(TOKEN_KEY); setStep('declined'); })}>
              <IconX size={22} /> Afvis anmodningen
            </Button>
            <Button variant="ghost" onClick={() => setStep('report')}>
              <IconFlag size={20} /> Anmeld anmodningen
            </Button>
          </div>
          <p className="text-center text-base text-ink-mute">Du er aldrig forpligtet til at bekræfte dig.</p>
        </div>
      )}

      {step === 'reply' && v && (
        <div className="fade-in space-y-5">
          <PageTitle title={`Skriv en hilsen til ${v.senderDisplayName}`} sub="Den vises sammen med din bekræftelse." />
          <Card className="space-y-4">
            <fieldset className="space-y-3">
              <legend className="sr-only">Vælg et svar</legend>
              {REPLY_SUGGESTIONS.map((s, i) => (
                <Choice key={s} name="reply" checked={pick === i} onSelect={() => { setPick(i); setReply(s); }} title={s} />
              ))}
              <Choice name="reply" checked={pick === -1} onSelect={() => { setPick(-1); setReply(''); }} title="Skriv dit eget svar" />
            </fieldset>
            {pick === -1 && <TextArea label="Dit svar" value={reply} onChange={setReply} max={MAX_MESSAGE_LENGTH} rows={3} />}
          </Card>
          <Card className="space-y-3">
            <fieldset className="space-y-3">
              <legend className="mb-1 text-lg font-bold text-ink">Hvad må {v.senderDisplayName} se?</legend>
              {(['verified_first_name', 'confirmation_only', 'verified_full_name'] as ShareChoice[]).map((s) => (
                <Choice key={s} name="share" checked={share === s} onSelect={() => setShare(s)} title={SHARE_LABEL[s]} />
              ))}
            </fieldset>
          </Card>
          {err && <Notice tone="error">{err}</Notice>}
          <MitIDButton
            label="Bekræft med MitID"
            loading={busy}
            onClick={() =>
              run(async () => {
                await api.prepareRecipientVerification(v.token, { reply, share });
                redirect(await api.beginMitID('recipient_verify', { returnTo: '/svar?retur=1', recipientToken: v.token }));
              })
            }
          />
          <Button variant="ghost" className="w-full" onClick={() => setStep('view')}>Tilbage</Button>
        </div>
      )}

      {step === 'report' && v && (
        <div className="fade-in space-y-5">
          <PageTitle title="Anmeld anmodningen" sub="Virker anmodningen mistænkelig eller uønsket? Så sig det til os." />
          <Card className="space-y-4">
            <label className="flex items-start gap-3 text-lg text-ink">
              <input type="checkbox" className="mt-1 h-6 w-6 shrink-0 accent-[#137F7B]" checked={block} onChange={(e) => setBlock(e.target.checked)} />
              Bloker flere anmodninger fra {v.senderDisplayName}
            </label>
            {err && <Notice tone="error">{err}</Notice>}
            <Button variant="danger" className="w-full" loading={busy} onClick={() => run(async () => { await api.recipientReport(v.token, 'recipient_report', block); sessionStorage.removeItem(TOKEN_KEY); setStep('reported'); })}>
              Anmeld
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setStep('view')}>Fortryd</Button>
          </Card>
        </div>
      )}

      {step === 'done' && v && (
        <div className="fade-in space-y-5 pt-4 text-center">
          <BigShield />
          <h1 className="text-3xl font-extrabold text-ink">Tak! Du har bekræftet dig.</h1>
          <p className="text-xl text-ink-soft">{v.senderDisplayName} får nu besked sammen med din hilsen:</p>
          {v.reply && <blockquote className="rounded-2xl bg-leaf-light p-5 text-left text-xl italic text-ink">“{v.reply}”</blockquote>}
          <p className="text-lg text-ink-soft">Du kan roligt lukke siden.</p>
        </div>
      )}

      {(step === 'declined' || step === 'reported') && (
        <div className="fade-in space-y-5 pt-4">
          <PageTitle title={step === 'declined' ? 'Anmodningen er afvist' : 'Tak for din anmeldelse'} />
          <Card>
            <p className="text-lg text-ink-soft">
              {step === 'declined'
                ? 'Afsenderen får besked om, at du har afvist. Du har ikke delt nogen oplysninger.'
                : 'Vi kigger på anmeldelsen. Du har ikke delt nogen oplysninger.'}
            </p>
          </Card>
          <Link to="/" className="block text-center text-lg font-semibold text-teal-dark underline">Til forsiden</Link>
        </div>
      )}

      {!v && err && step !== 'code' && step !== 'phone' && <Notice tone="error">{err}</Notice>}
    </SimpleShell>
  );
}
