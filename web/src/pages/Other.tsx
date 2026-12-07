import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_MODE, api } from '../api';
import { AppShell, Button, Card, Notice, PageTitle, SimpleShell, TextField } from '../components/ui';
import { useSession } from '../session';
import { useAsync } from '../lib/useAsync';

export function Profile() {
  const { session, setSession } = useSession();
  const nav = useNavigate();
  const [name, setName] = useState(session?.displayName ?? '');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <AppShell>
      <PageTitle title="Min profil" />
      <div className="space-y-5">
        <Card className="space-y-4">
          <TextField label="Visningsnavn" value={name} onChange={setName} maxLength={30} hint="Det navn andre ser. Det er valgt af dig selv." />
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                setSession(await api.updateDisplayName(name));
                setMsg({ tone: 'ok', text: 'Dit navn er gemt.' });
              } catch (e) {
                setMsg({ tone: 'error', text: (e as Error).message });
              }
            }}
          >
            Gem navn
          </Button>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        </Card>

        <Card className="space-y-2">
          <h2 className="text-lg font-bold text-ink">Telefonnummer</h2>
          <p className="text-lg text-ink-soft">{session?.phone ?? 'Ikke tilføjet'}</p>
          <p className="text-base text-ink-mute">Bruges kun til beskeder – aldrig som bevis på, hvem du er.</p>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold text-ink">Dine data</h2>
          <p className="text-lg text-ink-soft">
            Vi gemmer aldrig dit CPR-nummer eller dine MitID-oplysninger. Personlige beskeder slettes automatisk efter 90 dage.
          </p>
          <Button
            variant="secondary"
            onClick={async () => {
              const json = await api.exportMyData();
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
              a.download = 'det-er-mig-mine-data.json';
              a.click();
            }}
          >
            Hent mine data
          </Button>
          {!confirmDelete ? (
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              Slet min konto
            </Button>
          ) : (
            <Notice tone="warn">
              <p className="mb-3">Er du sikker? Dine anmodninger og beskeder slettes. Det kan ikke fortrydes.</p>
              <Button
                variant="danger"
                onClick={async () => {
                  await api.deleteAccount();
                  setSession(null);
                  nav('/', { replace: true });
                }}
              >
                Ja, slet min konto
              </Button>
            </Notice>
          )}
        </Card>

        <Button
          variant="quiet"
          className="w-full"
          onClick={async () => {
            await api.logout();
            setSession(null);
            nav('/', { replace: true });
          }}
        >
          Log ud
        </Button>
      </div>
    </AppShell>
  );
}

export function Admin() {
  const { data } = useAsync(() => api.adminStats(), []);
  const kr = (n: number | null) => (n === null ? '–' : `${n.toFixed(2).replace('.', ',')} kr.`);
  const tiles: [string, string][] = data
    ? [
        ['Brugere', String(data.users)],
        ['Anmodninger', String(data.requests)],
        ['Gennemførte verificeringer', String(data.verified)],
        ['Afviste anmodninger', String(data.declined)],
        ['Gennemførelsesprocent', `${Math.round(data.completionRate * 100)} %`],
        ['Gns. verificeringstid', data.avgVerifySeconds === null ? '–' : `${data.avgVerifySeconds} sek.`],
        ['SMS-forbrug', String(data.smsSent)],
        ['MitID-forbrug', String(data.mitidAuths)],
        ['Omkostning pr. verificering', kr(data.costPerVerificationDkk)],
        ['Omsætning', kr(data.revenueDkk)],
        ['Rapporteret misbrug', String(data.abuseReports)],
        ['Tekniske fejl', String(data.technicalErrors)],
        ['Sikkerhedshændelser', String(data.securityEvents)],
      ]
    : [];
  return (
    <SimpleShell narrow={false}>
      <PageTitle title="Administration" sub="Kun aggregerede tal. Private beskeder og identitetsoplysninger er ikke tilgængelige her." />
      {API_MODE === 'mock' && (
        <div className="mb-5">
          <Notice tone="warn">Demo: tallene beregnes fra data i denne browser. Omkostninger bruger hypotetiske enhedspriser.</Notice>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map(([k, v]) => (
          <div key={k} className="rounded-3xl bg-white p-5 shadow-soft">
            <p className="text-base text-ink-mute">{k}</p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-ink">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-6">
        <Notice>
          Administratorer kan ikke markere brugere som MitID-verificeret og kan ikke læse beskeder. Adgang kræver stærk autentifikation og logges.
        </Notice>
      </div>
    </SimpleShell>
  );
}

export function Privacy() {
  return (
    <SimpleShell>
      <PageTitle title="Privatlivspolitik" back sub="Udkast – skal gennemgås juridisk før lancering." />
      <Card className="space-y-4 text-lg leading-relaxed text-ink-soft">
        <p><strong className="text-ink">Dataansvarlig:</strong> [Virksomhedsnavn, CVR, adresse – udfyldes].</p>
        <p><strong className="text-ink">Hvad vi behandler:</strong> En pseudonym reference fra vores MitID-udbyder, dit visningsnavn, evt. telefonnummer, anmodninger, beskeder, kvitteringer samt tekniske logs. Hvis du vælger det, dit navn fra MitID i den konkrete kvittering.</p>
        <p><strong className="text-ink">Hvad vi aldrig behandler:</strong> MitID-bruger-ID, adgangskoder og engangskoder. CPR-numre opbevares ikke og deles aldrig med andre brugere.</p>
        <p><strong className="text-ink">Formål og grundlag:</strong> At levere tjenesten, du beder om (GDPR art. 6, stk. 1, litra b), sikkerhed og forebyggelse af misbrug (litra f) samt opfyldelse af bogføringsregler (litra c).</p>
        <p><strong className="text-ink">Opbevaring:</strong> Personlige beskeder og verificeringsdetaljer slettes efter 90 dage. Kvitteringer udløber efter 90 dage. Minimale sikkerhedslogs gemmes i op til 12 måneder. Betalingsdata efter bogføringsloven.</p>
        <p><strong className="text-ink">Databehandlere:</strong> MitID-broker, SMS-udbyder, Google Cloud (EU), Netlify, betalingsudbyder. Se den fulde liste i bilag.</p>
        <p><strong className="text-ink">Dine rettigheder:</strong> Indsigt, berigtigelse, sletning, dataportabilitet og indsigelse. Du kan hente og slette dine data under “Min profil”. Du kan klage til Datatilsynet.</p>
      </Card>
    </SimpleShell>
  );
}

export function Terms() {
  return (
    <SimpleShell>
      <PageTitle title="Vilkår" back sub="Udkast – skal gennemgås juridisk før lancering." />
      <Card className="space-y-4 text-lg leading-relaxed text-ink-soft">
        <p>Det Er Mig lader dig bede en anden person om at bekræfte sin identitet med MitID. En bekræftelse viser, at en person har gennemført MitID i forbindelse med den konkrete anmodning.</p>
        <p><strong className="text-ink">En bekræftelse er ikke en garanti mod svindel</strong> og beviser ikke, at personen ejer et bestemt telefonnummer eller en bestemt profil.</p>
        <p>Du må ikke bruge tjenesten til chikane, masseudsendelser, overvågning af andre eller forsøg på at skaffe dig oplysninger om personer, der ikke selv ønsker at dele dem.</p>
        <p>Vi kan begrænse eller lukke konti ved misbrug. Priser fremgår af prissiden og kan ændres med varsel.</p>
      </Card>
    </SimpleShell>
  );
}
