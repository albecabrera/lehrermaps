import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { isEditingTarget, isThemeToggleShortcut } from '../lib/themeShortcut';

const SMARTBOARD_STORAGE_KEY = 'lm_smartboard_mode';
const SMARTBOARD_MODES = new Set(['auto', 'on', 'off']);
const SMARTBOARD_MEDIA_QUERY = '(any-pointer: coarse)';
const COLOR_SCHEME_QUERY = '(prefers-color-scheme: light)';

function readInitialTheme() {
  try {
    for (const key of ['lm_theme', 'lm_welcome_theme']) {
      const saved = localStorage.getItem(key);
      if (saved === 'light' || saved === 'dark') return saved === 'dark';
    }
  } catch { /* Storage can be unavailable. */ }
  return !window.matchMedia(COLOR_SCHEME_QUERY).matches;
}

const readSmartboardMode = () => {
  const stored = localStorage.getItem(SMARTBOARD_STORAGE_KEY);
  return SMARTBOARD_MODES.has(stored) ? stored : 'auto';
};

const ThemeContext = createContext({
  isDark: false,
  toggle: () => {},
  smartboardMode: 'auto',
  smartboardActive: false,
  setSmartboardMode: () => {},
  toggleSmartboard: () => {},
  cycleSmartboardMode: () => {},
});

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(readInitialTheme);
  const [smartboardMode, setSmartboardModeState] = useState(readSmartboardMode);
  const [coarsePointer, setCoarsePointer] = useState(() => window.matchMedia(SMARTBOARD_MEDIA_QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(SMARTBOARD_MEDIA_QUERY);
    const update = (event) => setCoarsePointer(event.matches);
    setCoarsePointer(media.matches);
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    const handleThemeShortcut = (event) => {
      // The workspace owns its configurable binding; retain the login-page shortcut.
      if (document.getElementById('lm-workspace-shell') || event.defaultPrevented || !isThemeToggleShortcut(event) || isEditingTarget(event.target)) return;
      event.preventDefault();
      setIsDark((dark) => !dark);
    };

    document.addEventListener('keydown', handleThemeShortcut);
    return () => document.removeEventListener('keydown', handleThemeShortcut);
  }, []);

  const smartboardActive = smartboardMode === 'on' || (smartboardMode === 'auto' && coarsePointer);

  const setSmartboardMode = (mode) => {
    if (!SMARTBOARD_MODES.has(mode)) return;
    setSmartboardModeState(mode);
  };

  const toggleSmartboard = () => setSmartboardModeState(smartboardActive ? 'off' : 'on');
  const cycleSmartboardMode = () => setSmartboardModeState((mode) => (
    mode === 'auto' ? 'on' : mode === 'on' ? 'off' : 'auto'
  ));

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    const theme = isDark ? 'dark' : 'light';
    localStorage.setItem('lm_theme', theme);
    // Keep the former Portal preference readable by clients that still use it.
    localStorage.setItem('lm_welcome_theme', theme);
    // Keep standalone and browser chrome aligned with the editorial shell.
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', isDark ? '#090D16' : '#EEF3F6');
    // Remove no-transition guard once theme is applied
    document.documentElement.classList.remove('lm-no-transition');
  }, [isDark]);

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-smartboard-mode', smartboardMode);
    if (smartboardActive) document.documentElement.setAttribute('data-smartboard', 'true');
    else document.documentElement.removeAttribute('data-smartboard');
    localStorage.setItem(SMARTBOARD_STORAGE_KEY, smartboardMode);
  }, [smartboardActive, smartboardMode]);

  const value = useMemo(() => ({
    isDark,
    toggle: () => setIsDark((d) => !d),
    smartboardMode,
    smartboardActive,
    setSmartboardMode,
    toggleSmartboard,
    cycleSmartboardMode,
  }), [isDark, smartboardActive, smartboardMode]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
