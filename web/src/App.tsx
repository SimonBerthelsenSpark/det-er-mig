import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ROUTER } from './lib/nav';
import { useEffect } from 'react';
import { SessionProvider, RequireAuth } from './session';
import { DemoBar } from './components/ui';
import Landing from './pages/Landing';
import Respond from './pages/Respond';
import { DevBroker, Login, MitIDReturn, Onboarding, TestMitID } from './pages/Auth';
import { Home, RequestDetail, RequestList, SendRequest } from './pages/Sender';
import { Admin, Privacy, Profile, Terms } from './pages/Other';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const Router = ROUTER === 'hash' ? HashRouter : BrowserRouter;

export default function App() {
  return (
    <Router>
      <SessionProvider>
        <ScrollTop />
        <DemoBar />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/log-ind" element={<Login />} />
          <Route path="/test-mitid" element={<TestMitID />} />
          {import.meta.env.DEV && <Route path="/test-mitid-dev" element={<DevBroker />} />}
          <Route path="/mitid/retur" element={<MitIDReturn />} />
          <Route path="/velkommen" element={<Onboarding />} />
          <Route path="/svar" element={<Respond />} />
          <Route path="/privatliv" element={<Privacy />} />
          <Route path="/vilkaar" element={<Terms />} />
          <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
          <Route path="/app" element={<RequireAuth><Home /></RequireAuth>} />
          <Route path="/app/send" element={<RequireAuth><SendRequest /></RequireAuth>} />
          <Route path="/app/anmodninger" element={<RequireAuth><RequestList /></RequireAuth>} />
          <Route path="/app/anmodninger/:id" element={<RequireAuth><RequestDetail /></RequireAuth>} />
          <Route path="/app/historik" element={<RequireAuth><RequestList history /></RequireAuth>} />
          <Route path="/app/profil" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SessionProvider>
    </Router>
  );
}
