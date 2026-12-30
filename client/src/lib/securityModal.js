// Credential dialogs own suspension. Closing does not resume prior capture.
let blocked = false;
const listeners = new Set();
export const captureBlocked = () => blocked;
export function suspendForCredentials() { blocked = true; for (const listener of listeners) listener(true); }
export function releaseCredentials() { blocked = false; for (const listener of listeners) listener(false); }
export function subscribeSecurityModal(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function takeRecoveryFragment(location, history) {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has('password-recovery')) return null;
  const token = params.get('password-recovery');
  params.delete('password-recovery');
  history.replaceState(null, '', `${location.pathname}${location.search}${params.size ? `#${params}` : ''}`);
  return /^[A-Za-z0-9_-]{43}$/.test(token || '') ? token : null;
}
