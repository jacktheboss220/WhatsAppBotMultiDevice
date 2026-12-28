import { lazy, Suspense, useState, useEffect, createContext, useContext, useCallback } from 'react';
import { Toaster, toast } from 'sonner';
import { useTheme } from './lib/theme.jsx';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Commands = lazy(() => import('./pages/Commands.jsx'));
const Groups = lazy(() => import('./pages/Groups.jsx'));
const Members = lazy(() => import('./pages/Members.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Health = lazy(() => import('./pages/Health.jsx'));
const Logs = lazy(() => import('./pages/Logs.jsx'));
const Message = lazy(() => import('./pages/Message.jsx'));
const Stickers = lazy(() => import('./pages/Stickers.jsx'));
const Scheduled = lazy(() => import('./pages/Scheduled.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
import { Loading, Spinner } from './components/ui.jsx';
import { ConfirmHost } from './components/Confirm.jsx';

// ── Contexts ───────────────────────────────────────────────────────────────────
export const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

// ── Auth guard ─────────────────────────────────────────────────────────────────
function AuthGuard({ children }) {
  const { auth } = useAuth();
  const location = useLocation();
  if (auth === null)
    return (
      <div className='flex items-center justify-center h-screen bg-bg'>
        <Spinner />
      </div>
    );
  if (auth === false) return <Navigate to='/login' state={{ from: location }} replace />;
  return children;
}

// Sonner toasts, themed through the same CSS variables as the rest of the app.
function ThemedToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      position='top-center'
      style={{
        '--normal-bg': 'var(--s1)',
        '--normal-text': 'var(--ink)',
        '--normal-border': 'var(--line-hi)',
        '--border-radius': '10px',
      }}
    />
  );
}

// ── App root ───────────────────────────────────────────────────────────────────
export default function App() {
  const [auth, setAuth] = useState(null); // null=loading, true/false
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(false);

  useEffect(() => {
    fetch('/api/admin/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        setAuth(data.authenticated === true);
        setGoogleAuthEnabled(!!data.googleAuthEnabled);
      })
      .catch(() => setAuth(false));
  }, []);

  const showToast = useCallback((msg, ok = true) => (ok ? toast.success(msg) : toast.error(msg)), []);

  // In dev: base is '/', in prod: base is '/admin/'
  const base = import.meta.env.BASE_URL;
  const basename = base === '/' ? '' : base.replace(/\/$/, '');

  return (
    <AuthCtx.Provider value={{ auth, setAuth, googleAuthEnabled }}>
      <ToastCtx.Provider value={showToast}>
        <BrowserRouter basename={basename}>
          <Routes>
            <Route path='/login' element={<Login />} />
            <Route
              path='/*'
              element={
                <AuthGuard>
                  <Layout>
                    <Suspense fallback={<Loading />}>
                    <Routes>
                      <Route index element={<Dashboard />} />
                      <Route path='commands' element={<Commands />} />
                      <Route path='groups' element={<Groups />} />
                      <Route path='members' element={<Members />} />
                      <Route path='analytics' element={<Analytics />} />
                      <Route path='health' element={<Health />} />
                      <Route path='logs' element={<Logs />} />
                      <Route path='dm' element={<Message />} />
                      <Route path='stickers' element={<Stickers />} />
                      <Route path='scheduled' element={<Scheduled />} />
                      <Route path='settings' element={<Settings />} />
                      <Route path='*' element={<Navigate to='/' replace />} />
                    </Routes>
                    </Suspense>
                  </Layout>
                </AuthGuard>
              }
            />
          </Routes>
        </BrowserRouter>
        <ThemedToaster />
        <ConfirmHost />
      </ToastCtx.Provider>
    </AuthCtx.Provider>
  );
}
