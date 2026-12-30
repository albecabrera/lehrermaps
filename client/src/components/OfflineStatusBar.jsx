import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '../contexts/LangContext';
import { clearOfflineSnapshot, getOfflineSnapshot, hasOfflineFallback } from '../lib/offlineSnapshot';
import { syncOfflineSnapshot } from '../lib/api';

const ENABLE_KEY = 'lm-offline-snapshot-enabled';

export default function OfflineStatusBar() {
  const { t } = useLang();
  const [snapshot, setSnapshot] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [usingCachedFallback, setUsingCachedFallback] = useState(hasOfflineFallback);
  const [enabled, setEnabled] = useState(() => localStorage.getItem(ENABLE_KEY) === '1');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const toastTimer = useRef(null);
  const [toast, setToast] = useState('');
  const [message, setMessage] = useState('');
  const [headerSlot, setHeaderSlot] = useState(null);

  const notify = useCallback((text) => {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast('');
      toastTimer.current = null;
    }, 6000);
  }, []);

  const refreshStatus = useCallback(async () => setSnapshot(await getOfflineSnapshot()), []);

  useEffect(() => {
    const findHeader = () => {
      const header = document.querySelector('.lm-tabbar');
      setHeaderSlot((current) => current === header ? current : header);
    };
    findHeader();
    const observer = new MutationObserver(findHeader);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const sync = useCallback(async ({ silentSuccess = false } = {}) => {
    if (!navigator.onLine || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setMessage('');
    try {
      await syncOfflineSnapshot();
      await refreshStatus();
      setMessage(t('offline.synced'));
      if (!silentSuccess) notify(t('offline.synced'));
    } catch {
      setMessage(t('offline.sync_error'));
      notify(t('offline.sync_error'));
    } finally { busyRef.current = false; setBusy(false); }
  }, [notify, refreshStatus, t]);

  useEffect(() => {
    if (!navigator.onLine) notify(t('offline.offline'));
    const updateOnline = () => {
      const nextOnline = navigator.onLine;
      setOnline(nextOnline);
      notify(t(nextOnline ? 'offline.online' : 'offline.offline'));
      if (nextOnline && enabled) sync({ silentSuccess: true });
    };
    const updateSnapshot = () => { refreshStatus(); };
    const blockedWrite = () => {
      const text = t('offline.network_required');
      setMessage(text);
      notify(text);
    };
    const cachedFallbackUsed = () => {
      setUsingCachedFallback(true);
      notify(t('offline.stale'));
    };
    const snapshotSynced = () => {
      setUsingCachedFallback(false);
      setMessage('');
    };
    const snapshotCleared = () => setUsingCachedFallback(false);
    const updateVisible = () => { if (document.visibilityState === 'visible' && enabled && navigator.onLine) sync({ silentSuccess: true }); };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('lm-offline-snapshot-updated', updateSnapshot);
    window.addEventListener('lm-offline-write-blocked', blockedWrite);
    window.addEventListener('lm-offline-fallback-used', cachedFallbackUsed);
    window.addEventListener('lm-offline-snapshot-synced', snapshotSynced);
    window.addEventListener('lm-offline-snapshot-cleared', snapshotCleared);
    document.addEventListener('visibilitychange', updateVisible);
    if (enabled && navigator.onLine) sync({ silentSuccess: true });
    const interval = enabled && navigator.onLine ? window.setInterval(() => sync({ silentSuccess: true }), 10 * 60 * 1000) : null;
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('lm-offline-snapshot-updated', updateSnapshot);
      window.removeEventListener('lm-offline-write-blocked', blockedWrite);
      window.removeEventListener('lm-offline-fallback-used', cachedFallbackUsed);
      window.removeEventListener('lm-offline-snapshot-synced', snapshotSynced);
      window.removeEventListener('lm-offline-snapshot-cleared', snapshotCleared);
      document.removeEventListener('visibilitychange', updateVisible);
      if (interval) window.clearInterval(interval);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = null;
    };
  }, [enabled, notify, refreshStatus, sync, t]);

  const enableAndSync = async () => {
    localStorage.setItem(ENABLE_KEY, '1');
    setEnabled(true);
  };

  const clear = async () => {
    localStorage.removeItem(ENABLE_KEY);
    setEnabled(false);
    await clearOfflineSnapshot();
    setMessage(t('offline.cleared'));
    notify(t('offline.cleared'));
  };

  return (
    <>
      {toast && <div className={`lm-offline-toast${online ? '' : ' is-offline'}`} role="status" aria-live="polite" aria-atomic="true">{toast.startsWith('offline.') ? t(toast) : toast}</div>}
      {headerSlot && createPortal(<details className="lm-offline-manager">
        <summary aria-label={t('offline.manage')} title={t('offline.manage')}>{t('offline.trigger')}</summary>
        <section className={`lm-offline-panel${online ? (usingCachedFallback ? ' is-stale' : '') : ' is-offline'}`} aria-label={t('offline.manage')}>
          <strong>{online ? (usingCachedFallback ? t('offline.stale') : t('offline.online')) : t('offline.offline')}</strong>
          <p>{t('offline.privacy_warning')}</p>
          {snapshot?.fetchedAt && <p>{t('offline.last_sync', { time: new Date(snapshot.fetchedAt).toLocaleString() })}</p>}
          {message && <p>{message}</p>}
          <div className="lm-offline-status-actions">
            {!enabled && <button type="button" onClick={enableAndSync} disabled={!online || busy}>{t('offline.enable')}</button>}
            {enabled && <button type="button" onClick={() => sync()} disabled={!online || busy}>{busy ? t('offline.syncing') : t('offline.sync_now')}</button>}
            {(snapshot || enabled) && <button type="button" onClick={clear}>{t('offline.clear')}</button>}
          </div>
        </section>
      </details>, headerSlot)}
    </>
  );
}
