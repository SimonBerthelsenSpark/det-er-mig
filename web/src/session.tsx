import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, type Session } from './api';

interface Ctx {
  session: Session | null;
  loading: boolean;
  refresh: () => Promise<Session | null>;
  setSession: (s: Session | null) => void;
}
const SessionCtx = createContext<Ctx>(null as never);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const s = await api.getSession().catch(() => null);
    setSession(s);
    setLoading(false);
    return s;
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return <SessionCtx.Provider value={{ session, loading, refresh, setSession }}>{children}</SessionCtx.Provider>;
}

export const useSession = () => useContext(SessionCtx);

/** Beskytter sider, der kræver login + gennemført oprettelse. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useSession();
  const loc = useLocation();
  if (loading) return <div className="p-10 text-center text-lg text-ink-mute">Et øjeblik …</div>;
  if (!session) return <Navigate to={`/log-ind?til=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!session.onboarded && loc.pathname !== '/velkommen') return <Navigate to="/velkommen" replace />;
  return <>{children}</>;
}
