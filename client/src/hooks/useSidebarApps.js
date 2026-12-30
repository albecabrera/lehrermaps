import { useEffect, useRef, useState } from 'react';
import { getSidebarApps, putSidebarApp, removeSidebarApp } from '../lib/api';
import { SidebarAppsSync, SIDEBAR_APPS_REFRESH_MS } from '../lib/sidebarAppsSync';

export function useSidebarApps(account) {
  const [state, setState] = useState({ apps: [], status: 'loading' });
  const syncRef = useRef(null);
  useEffect(() => {
    let storage;
    try { storage = window.localStorage; } catch { /* Sync still works without a local cache. */ }
    const sync = new SidebarAppsSync({ account, storage, load: getSidebarApps, put: putSidebarApp, remove: removeSidebarApp, onChange: setState });
    syncRef.current = sync;
    sync.start();
    const refresh = () => { if (!document.hidden) sync.refresh(); };
    const interval = window.setInterval(refresh, SIDEBAR_APPS_REFRESH_MS);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      sync.stop(); syncRef.current = null;
      window.clearInterval(interval);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [account]);
  return { ...state, add: (app) => syncRef.current?.add(app), remove: (id) => syncRef.current?.delete(id) };
}
