import { useEffect, useState } from 'react';
import { readAppBindings, SHORTCUTS_CHANGED } from '../lib/keyboardShortcuts';

export function useAppShortcuts(userKey) {
  const [bindings, setBindings] = useState(() => readAppBindings(localStorage, userKey));
  useEffect(() => {
    const sync = () => setBindings(readAppBindings(localStorage, userKey));
    sync();
    window.addEventListener(SHORTCUTS_CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(SHORTCUTS_CHANGED, sync); window.removeEventListener('storage', sync); };
  }, [userKey]);
  return bindings;
}
