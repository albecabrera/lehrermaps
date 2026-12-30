import { StrictMode, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { takeRecoveryFragment } from './lib/securityModal';
import { isWidgetDestination } from './lib/deepLinks';
let initialRecoveryToken = takeRecoveryFragment(window.location, window.history);
import ErrorBoundary from './components/ErrorBoundary';
import WorkspaceSurfaceProvider from './components/presentify/WorkspaceSurfaceProvider';
import LoginPanel from './pages/LoginPanel';
import LoginWelcome from './components/LoginWelcome';
import { ThemeProvider } from './contexts/ThemeContext';
import { LangProvider } from './contexts/LangContext';

// Authenticated workspaces load only after login and share a capture/portal
// surface so presentation tools also work over dialogs and app fullscreen.
const loadApp = () => import('./pages/App');
const App = lazy(loadApp);
const ExamBoard = lazy(() => import('./components/ExamBoard'));

function AppLoading() {
  return <main role="status" aria-live="polite" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
    LehrerMaps wird geladen …
  </main>;
}

// Arc-only flicker guard. Arc's compositor repaints heavy gradient/shadow layers
// on the login screen (Chrome does not). Arc injects --arc-palette-* CSS vars on
// the document element; Chrome never does — so this tags Arc only, leaving Chrome
// untouched (the prior lm-arc-safe attempt wrongly targeted all of Chromium).
(function tagArc() {
  const detect = () => {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue('--arc-palette-title');
    if (v && v.trim() !== '') {
      document.documentElement.classList.add('lm-arc');
      return true;
    }
    return false;
  };
  if (!detect()) {
    // Arc may inject its palette vars slightly after first paint — retry briefly.
    let tries = 0;
    const id = setInterval(() => {
      if (detect() || ++tries > 10) clearInterval(id);
    }, 50);
  }
}());

// Tokens are accepted only through authenticated API headers. If an old link
// still contains one, remove it without importing it into browser storage.
(function discardUrlToken() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('token')) return;
  url.searchParams.delete('token');
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}());

function teacherSettingsScope(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return String(payload.id || payload.userId || payload.sub || payload.username || 'teacher');
  } catch { return 'teacher'; }
}

function isTeacherToken(token) {
  try {
    return JSON.parse(atob(token.split('.')[1])).role === 'lehrer';
  } catch { return null; }
}

const SESSION_EXAMS_KEY = 'lm_exams_board_seen';

function Root() {
  const token = localStorage.getItem('lm_token');
  const isWidgetOpen = isWidgetDestination(window.location.hash);
  const [recoveryToken, setRecoveryToken] = useState(() => initialRecoveryToken);
  useEffect(() => {
    const take = () => { const grant = takeRecoveryFragment(window.location, window.history); if (grant) setRecoveryToken(grant); };
    window.addEventListener('hashchange', take);
    return () => window.removeEventListener('hashchange', take);
  }, []);
  const consumeRecovery = () => { initialRecoveryToken = null; setRecoveryToken(null); };
  const [tick, setTick] = useState(0);
  const [examsDismissed, setExamsDismissed] = useState(true);
  // Ordinary app opens replay the welcome screen; widget destinations go straight
  // to their requested section (authentication remains mandatory).
  const [showLoginWelcome, setShowLoginWelcome] = useState(Boolean(token) && !isWidgetOpen);
  const [welcomeSubjectId, setWelcomeSubjectId] = useState(null);
  const isTeacher = token ? isTeacherToken(token) : false;

  useEffect(() => {
    if (!isTeacher || !showLoginWelcome) return;
    // Fetch the lazy app chunk while the welcome screen is visible without
    // mounting App (and therefore without starting its data requests).
    loadApp().catch(() => {});
  }, [isTeacher, showLoginWelcome]);

  const handleLogin = () => {
    sessionStorage.removeItem(SESSION_EXAMS_KEY);
    setExamsDismissed(true);
    setWelcomeSubjectId(null);
    setShowLoginWelcome(!isWidgetOpen);
    setTick((n) => n + 1);
  };

  const handleLogout = () => {
    consumeRecovery();
    localStorage.removeItem('lm_token');
    setWelcomeSubjectId(null);
    setShowLoginWelcome(false);
    setTick((n) => n + 1);
  };

  const handleExamsDismiss = () => {
    sessionStorage.setItem(SESSION_EXAMS_KEY, '1');
    setExamsDismissed(true);
  };

  if (isTeacher) {
    if (showLoginWelcome) {
      return <LoginWelcome onComplete={(subjectId) => {
        setWelcomeSubjectId(subjectId || null);
        if (subjectId) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        setShowLoginWelcome(false);
      }} />;
    }
    return (
      <WorkspaceSurfaceProvider userKey={teacherSettingsScope(token)} recoveryToken={recoveryToken} onRecoveryConsumed={consumeRecovery} onRotated={() => { initialRecoveryToken = null; setTick((n) => n + 1); }}>
        <Suspense fallback={<AppLoading />}>
          {!examsDismissed && <ExamBoard onDismiss={handleExamsDismiss} />}
          <App onLogout={handleLogout} userKey={teacherSettingsScope(token)} initialSubjectId={welcomeSubjectId} />
        </Suspense>
      </WorkspaceSurfaceProvider>
    );
  }
  return <LoginPanel onLogin={handleLogin} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <LangProvider>
          <Root />
        </LangProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  });
}
