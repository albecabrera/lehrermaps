import { useEffect, useRef, useState } from 'react';
import { getSidebarPlacements, putSidebarPlacement } from '../lib/api';
import { SidebarPlacementsSync } from '../lib/sidebarSections';
import { SIDEBAR_APPS_REFRESH_MS } from '../lib/sidebarAppsSync';

export function useSidebarPlacements(account) {
  const [state, setState] = useState({ placements: {}, status: 'loading' });
  const syncRef = useRef(null);
  useEffect(() => {
    let storage; try { storage = window.localStorage; } catch { /* Optional cache. */ }
    const sync = new SidebarPlacementsSync({ account, storage, load: getSidebarPlacements, put: putSidebarPlacement, onChange: setState });
    syncRef.current = sync; sync.start();
    const refresh = () => { if (!document.hidden) sync.refresh(); };
    const timer = window.setInterval(refresh, SIDEBAR_APPS_REFRESH_MS);
    window.addEventListener('online', refresh); window.addEventListener('focus', refresh); window.addEventListener('pageshow', refresh); document.addEventListener('visibilitychange', refresh);
    return () => {
      sync.stop(); syncRef.current = null; window.clearInterval(timer);
      window.removeEventListener('online', refresh); window.removeEventListener('focus', refresh); window.removeEventListener('pageshow', refresh); document.removeEventListener('visibilitychange', refresh);
    };
  }, [account]);
  return { ...state, move: (key, section) => syncRef.current?.move(key, section) };
}
