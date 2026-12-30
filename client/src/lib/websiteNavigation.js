export const WEBSITE_OPEN_EVENT = 'lm:open-website';
const nativeProtocols = new Set(['onenote:', 'idoceo:', 'mailto:', 'tel:']);
// Identity providers keep their top-level sign-in context. The other hosts send
// X-Frame-Options or frame-ancestors headers that forbid embedding (checked
// 2026-12-30), so a frame would stay blank. Match host boundaries, never substrings.
const externalHosts = [
  'accounts.google.com', 'login.microsoftonline.com', 'login.live.com', 'appleid.apple.com',
  'click-and-teach.de', 'anton.app', 'bridge.klett.de', 'quizlet.com', 'eduki.com', 'create.kahoot.it',
  'classroomscreen.com', 'tafino.verlagruhr.de', 'master.schulen-bn.de', 'pls1.netcologne.de',
  'ticket.netcologne-its.de', 'notion.so', 'notion.com', 'chatgpt.com', 'onedrive.live.com',
];

export function websiteTarget(value, base) {
  if (typeof value !== 'string' || !value.trim()) return { mode: 'blocked' };
  try {
    const url = new URL(value, base);
    if (url.username || url.password) return { mode: 'blocked' };
    if (nativeProtocols.has(url.protocol)) return { mode: 'native', url: url.href };
    if (!['http:', 'https:'].includes(url.protocol)) return { mode: 'blocked' };
    if (url.origin === new URL(base).origin) return { mode: 'local', url: url.href };
    const hostname = url.hostname.replace(/\.$/, '');
    const external = url.protocol === 'http:' || externalHosts.some(host => hostname === host || hostname.endsWith(`.${host}`));
    return { mode: external ? 'external' : 'internal', url: url.href };
  } catch { return { mode: 'blocked' }; }
}

export function openWebsite(value, name = '', windowRef = window) {
  const target = websiteTarget(value, windowRef.location.href);
  if (target.mode === 'internal') {
    windowRef.dispatchEvent(new windowRef.CustomEvent(WEBSITE_OPEN_EVENT, { detail: { url: target.url, name: name || new URL(target.url).hostname } }));
  } else if (target.mode === 'external' || target.mode === 'local') {
    windowRef.open(target.url, '_blank', 'noopener,noreferrer');
  } else if (target.mode === 'native') windowRef.location.href = target.url;
  return target.mode;
}

// One delegated listener includes links in portals and previously saved notes.
// Explicit escape hatches and browser modifier gestures retain their semantics.
export function handleWebsiteClick(event, open = openWebsite, base = window.location.href) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const anchor = event.target?.closest?.('a[href]');
  if (!anchor || anchor.hasAttribute('download') || anchor.hasAttribute('data-open-external') || anchor.closest('[contenteditable="true"]')) return;
  const target = websiteTarget(anchor.href, base);
  if (target.mode === 'local' || target.mode === 'native') return;
  event.preventDefault();
  if (target.mode !== 'blocked') open(target.url, anchor.getAttribute?.('data-app-name') || anchor.textContent?.trim());
}
