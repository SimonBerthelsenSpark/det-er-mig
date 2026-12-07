import { redirect } from '../lib/nav';
import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { STATUS_LABEL, type RequestStatus } from '@shared/domain';
import { API_MODE, api, type SmsLogEntry } from '../api';
import { IconAlert, IconBack, IconClock, IconHome, IconInfo, IconList, IconPhone, IconShield, IconUser, IconX } from './icons';

// ---------- Logo ----------
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M13 6h38a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H29l-10 9v-9h-6A10 10 0 0 1 3 40V16A10 10 0 0 1 13 6z" fill="#137F7B" />
      <circle cx="32" cy="21" r="7" fill="#FBF8F3" />
      <path d="M19 42c1.5-7.5 7-11 13-11s11.5 3.5 13 11z" fill="#FBF8F3" />
      <circle cx="50" cy="48" r="11" fill="#2A7D52" stroke="#FBF8F3" strokeWidth="3" />
      <path d="M45 48.5l3.5 3.5 6.5-7" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-xl focus-ring" aria-label="Det Er Mig – forsiden">
      <LogoMark size={40} />
      <span className="text-[1.35rem] font-extrabold tracking-tight text-ink">
        Det Er <span className="text-teal">Mig</span>
      </span>
    </Link>
  );
}

// ---------- Knapper ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet';
const variants: Record<Variant, string> = {
  primary: 'bg-teal text-white hover:bg-teal-dark shadow-soft',
  secondary: 'bg-white text-ink border-2 border-ink/15 hover:border-teal hover:text-teal-dark',
  ghost: 'bg-transparent text-teal-dark hover:bg-teal-light',
  danger: 'bg-white text-coral border-2 border-coral/30 hover:bg-coral-light',
  quiet: 'bg-sand text-ink hover:bg-[#ebe3d5]',
};

export function Button({
  variant = 'primary',
  loading,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl px-6 text-lg font-semibold transition focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  to,
  variant = 'primary',
  className = '',
  children,
}: {
  to: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl px-6 text-lg font-semibold transition focus-ring ${variants[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Spinner() {
  return <span className="inline-block h-5 w-5 animate-spin rounded-full border-[3px] border-current border-r-transparent" aria-hidden="true" />;
}

// ---------- Formularfelter ----------
export function TextField({
  label,
  hint,
  error,
  value,
  onChange,
  ...rest
}: {
  label: string;
  hint?: string;
  error?: string | null;
  value: string;
  onChange: (v: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-lg font-semibold text-ink">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-ink-mute">
          {hint}
        </p>
      )}
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error || undefined}
        aria-describedby={[hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ') || undefined}
        className="min-h-[58px] rounded-2xl border-2 border-ink/15 bg-white px-4 text-xl text-ink placeholder:text-ink-mute/70 focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/20 aria-[invalid]:border-coral"
        {...rest}
      />
      {error && (
        <p id={`${id}-err`} role="alert" className="flex items-center gap-2 text-base font-medium text-coral">
          <IconAlert size={18} /> {error}
        </p>
      )}
    </div>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  max,
  hint,
  rows = 4,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  hint?: string;
  rows?: number;
}) {
  const id = useId();
  const left = max - value.length;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-lg font-semibold text-ink">
        {label}
      </label>
      {hint && <p className="-mt-1 text-base text-ink-mute">{hint}</p>}
      <textarea
        id={id}
        rows={rows}
        value={value}
        maxLength={max}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={`${id}-count`}
        className="rounded-2xl border-2 border-ink/15 bg-white p-4 text-lg leading-relaxed text-ink focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/20"
      />
      <p id={`${id}-count`} className={`text-right text-base ${left < 20 ? 'text-coral' : 'text-ink-mute'}`} aria-live="polite">
        {left} tegn tilbage
      </p>
    </div>
  );
}

export function Choice({
  checked,
  onSelect,
  title,
  desc,
  badge,
  name,
}: {
  checked: boolean;
  onSelect: () => void;
  title: string;
  desc?: string;
  badge?: string;
  name: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-4 rounded-2xl border-2 p-4 transition ${
        checked ? 'border-teal bg-teal-light/60' : 'border-ink/10 bg-white hover:border-ink/25'
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="mt-1 h-6 w-6 shrink-0 accent-[#137F7B]" />
      <span className="flex flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-lg font-semibold text-ink">
          {title}
          {badge && <span className="rounded-full bg-leaf px-2.5 py-0.5 text-sm font-semibold text-white">{badge}</span>}
        </span>
        {desc && <span className="text-base text-ink-soft">{desc}</span>}
      </span>
    </label>
  );
}

// ---------- Indhold ----------
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-white p-5 shadow-soft sm:p-6 ${className}`}>{children}</div>;
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) {
  const t = {
    info: 'bg-teal-light/70 text-ink',
    warn: 'bg-amber-light text-ink',
    error: 'bg-coral-light text-ink',
    ok: 'bg-leaf-light text-ink',
  }[tone];
  const Icon = tone === 'info' || tone === 'ok' ? IconInfo : IconAlert;
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={`flex gap-3 rounded-2xl p-4 text-base leading-relaxed ${t}`}>
      <Icon size={22} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

const chipTone: Record<RequestStatus, string> = {
  draft: 'bg-sand text-ink-soft',
  sent: 'bg-sand text-ink',
  delivered: 'bg-sand text-ink',
  awaiting_response: 'bg-amber-light text-amber',
  awaiting_mitid: 'bg-amber-light text-amber',
  verified: 'bg-leaf-light text-leaf',
  mutually_verified: 'bg-leaf-light text-leaf',
  declined: 'bg-coral-light text-coral',
  expired: 'bg-sand text-ink-mute',
  cancelled: 'bg-sand text-ink-mute',
  failed: 'bg-coral-light text-coral',
};
export function StatusChip({ status }: { status: RequestStatus }) {
  const ok = status === 'verified' || status === 'mutually_verified';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.95rem] font-semibold ${chipTone[status]}`}>
      {ok && <IconShield size={16} />}
      {STATUS_LABEL[status]}
    </span>
  );
}

export function BigShield({ ok = true }: { ok?: boolean }) {
  return (
    <div className="relative mx-auto grid h-28 w-28 place-items-center">
      <div className={`absolute inset-0 rounded-full ${ok ? 'bg-leaf-light' : 'bg-sand'} animate-[pulse_2.4s_ease-in-out_1]`} />
      <svg viewBox="0 0 64 64" width="84" height="84" aria-hidden="true" className="relative">
        <path d="M32 6l20 8v15c0 12.5-8.6 22.5-20 26-11.4-3.5-20-13.5-20-26V14z" fill={ok ? '#2A7D52' : '#8B95A7'} />
        <path d="M22 32.5l7 7 13-13.5" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function fmtDateTime(isoStr: string) {
  const d = new Date(isoStr);
  return {
    date: d.toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' }),
    time: d.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' }),
  };
}

// ---------- Layout ----------
export function PageTitle({ title, back, sub }: { title: string; back?: string | true; sub?: string }) {
  const nav = useNavigate();
  return (
    <div className="mb-6 flex flex-col gap-2">
      {back && (
        <button
          onClick={() => (back === true ? nav(-1) : nav(back))}
          className="-ml-2 inline-flex w-fit items-center gap-1 rounded-xl px-2 py-2 text-lg font-semibold text-teal-dark focus-ring hover:bg-teal-light"
        >
          <IconBack size={22} /> Tilbage
        </button>
      )}
      <h1 className="text-[2rem] font-extrabold leading-tight tracking-tight text-ink sm:text-4xl">{title}</h1>
      {sub && <p className="text-lg text-ink-soft">{sub}</p>}
    </div>
  );
}

const NAV = [
  { to: '/app', label: 'Hjem', icon: IconHome, end: true },
  { to: '/app/anmodninger', label: 'Anmodninger', icon: IconList, end: false },
  { to: '/app/historik', label: 'Historik', icon: IconClock, end: false },
  { to: '/app/profil', label: 'Min profil', icon: IconUser, end: false },
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-28 md:pb-10">
      <header className="sticky top-0 z-20 border-b border-ink/5 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-3">
          <Logo to="/app" />
          <nav aria-label="Hovedmenu" className="hidden gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `rounded-xl px-3.5 py-2 text-base font-semibold focus-ring ${isActive ? 'bg-teal-light text-teal-dark' : 'text-ink-soft hover:bg-sand'}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="indhold" className="mx-auto max-w-3xl px-5 pt-6">
        {children}
      </main>
      <nav
        aria-label="Hovedmenu"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-4">
          {NAV.map((n) => (
            <li key={n.to}>
              <NavLink
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex min-h-[68px] flex-col items-center justify-center gap-1 text-[0.85rem] font-semibold focus-ring ${
                    isActive ? 'text-teal-dark' : 'text-ink-mute'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`grid h-8 w-14 place-items-center rounded-full ${isActive ? 'bg-teal-light' : ''}`}>
                      <n.icon size={24} />
                    </span>
                    {n.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function SimpleShell({ children, narrow = true }: { children: ReactNode; narrow?: boolean }) {
  return (
    <div className="min-h-dvh pb-16">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Logo />
      </header>
      <main id="indhold" className={`mx-auto px-5 ${narrow ? 'max-w-xl' : 'max-w-5xl'}`}>
        {children}
      </main>
    </div>
  );
}

// ---------- Demo-værktøjer (kun mock) ----------
export function DemoBar() {
  const [open, setOpen] = useState(false);
  const [sms, setSms] = useState<SmsLogEntry[]>([]);
  useEffect(() => {
    if (API_MODE !== 'mock') return;
    const load = () => api.demoSmsLog?.().then(setSms);
    load();
    window.addEventListener('dem-db-change', load);
    return () => window.removeEventListener('dem-db-change', load);
  }, []);
  if (API_MODE !== 'mock') return null;
  return (
    <>
      <div className="flex items-center justify-between gap-3 bg-ink px-4 py-1.5 text-sm font-semibold text-white">
        <span>DEMO<span className="hidden sm:inline"> · Simuleret MitID og SMS</span></span>
        <button onClick={() => setOpen(true)} className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/15 px-3 py-1 focus-ring hover:bg-white/25">
          <IconPhone size={16} /> Demo-SMS {sms.length > 0 && <span className="rounded-full bg-teal px-1.5 text-xs">{sms.length}</span>}
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 flex justify-end bg-ink/40" onClick={() => setOpen(false)}>
          <aside
            role="dialog"
            aria-label="Demo-telefon"
            className="flex h-full w-full max-w-md flex-col bg-paper shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-ink/10 p-5">
              <div>
                <h2 className="text-xl font-bold text-ink">Demo-telefon</h2>
                <p className="text-sm text-ink-mute">SMS’er, som den rigtige SMS-udbyder ville sende.</p>
              </div>
              <button onClick={() => setOpen(false)} className="rounded-xl p-2 focus-ring hover:bg-sand" aria-label="Luk">
                <IconX />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {sms.length === 0 && <p className="text-ink-mute">Ingen SMS’er endnu.</p>}
              {sms.map((m) => (
                <div key={m.id} className="rounded-2xl bg-white p-4 shadow-soft">
                  <div className="mb-2 flex justify-between text-sm text-ink-mute">
                    <span>Til {m.to}</span>
                    <span>{m.status === 'failed' ? '✕ Ikke leveret' : '✓ Leveret'}</span>
                  </div>
                  <p className="whitespace-pre-line text-base text-ink">{m.body}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-ink/10 p-5 text-sm text-ink-mute">
              Tip: Numre der ender på 0000 simulerer en fejlet levering.
              <button
                className="mt-3 block font-semibold text-coral underline"
                onClick={async () => {
                  await api.demoReset?.();
                  redirect('/');
                }}
              >
                Nulstil hele demoen
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
