import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from '../lib/workspaceSurface';
import './WebsiteViewer.css';

// Docked: fills the workspace beside the app rail, which stays usable.
// Otherwise: modal above everything (phones, links opened from other dialogs).
export default function WebsiteViewer({ app, onClose, docked = false, railVisible = false }) {
  const panel = useRef(null);
  const close = useRef(null);
  const external = useRef(null);
  const frame = useRef(null);
  const [loading, setLoading] = useState(true);
  const [railWidth, setRailWidth] = useState(0);
  useLayoutEffect(() => {
    const rail = docked && panel.current?.parentElement.querySelector(':scope > .lm-focus-rail');
    if (!rail) { setRailWidth(0); return undefined; }
    const measure = () => setRailWidth(rail.offsetWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [docked, railVisible]);
  useEffect(() => {
    if (!docked) return undefined;
    setLoading(true);
    const previous = document.activeElement;
    const onKey = event => {
      if (event.key !== 'Escape' || event.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
      if (document.querySelector('[aria-modal="true"], [aria-haspopup][aria-expanded="true"]')) return;
      // Handled first: the covered view would otherwise also react and navigate away.
      event.preventDefault(); event.stopImmediatePropagation(); onClose();
    };
    // The covered view stays mounted but must not be reachable by keyboard.
    const covered = [...panel.current.parentElement.children].filter(node => node !== panel.current && !node.matches('.lm-focus-rail') && !node.inert);
    covered.forEach(node => { node.inert = true; });
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      covered.forEach(node => { node.inert = false; });
      // Focus falls back to body when the closed view contained it.
      if (document.activeElement === document.body && previous?.isConnected) previous.focus();
    };
  }, [app.url, docked, onClose]);
  useEffect(() => {
    if (docked) return undefined;
    setLoading(true);
    const previous = document.activeElement;
    close.current?.focus();
    // Make the underlying workspace and any older modal unreachable by focus.
    const hidden = [];
    for (let node = panel.current; node?.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && !sibling.inert) { sibling.inert = true; hidden.push(sibling); }
      }
    }
    const onKey = event => {
      event.stopImmediatePropagation();
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); onClose(); }
      if (event.key !== 'Tab') return;
      const controls = [...panel.current.querySelectorAll('a,button,iframe')];
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && (document.activeElement === first || !panel.current.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); hidden.forEach(node => { node.inert = false; }); if (previous?.isConnected) previous.focus(); };
  }, [app.url, docked, onClose]);
  const view = <section ref={panel} className={`lm-website-viewer${docked ? ' is-docked' : ''}`} style={docked ? { left: railWidth } : undefined}
    role={docked ? 'region' : 'dialog'} aria-modal={docked ? undefined : true} aria-label={app.name}>
    {/* Cross-origin frame keyboard events cannot reach the parent key handler. */}
    {!docked && <span className="lm-website-focus-guard" tabIndex={0} onFocus={() => frame.current?.focus()} />}
    <header>
      <div className="lm-website-title"><strong>{app.name}</strong><span>{new URL(app.url).hostname}</span></div>
      <a ref={external} href={app.url} data-open-external target="_blank" rel="noopener noreferrer">Extern öffnen</a>
      <button ref={close} type="button" onClick={onClose} aria-label="Webansicht schließen" title="Schließen (Esc)">×</button>
    </header>
    <p role="status">{loading ? 'Webseite wird geladen. ' : ''}Falls die Seite leer bleibt oder die Anmeldung nicht funktioniert, nutze „Extern öffnen“.</p>
    <iframe ref={frame} key={app.url} title={app.name} src={app.url} referrerPolicy="no-referrer"
      allow="fullscreen; clipboard-write"
      sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-storage-access-by-user-activation"
      onLoad={() => setLoading(false)} onError={() => setLoading(false)} />
    {!docked && <span className="lm-website-focus-guard" tabIndex={0} onFocus={() => external.current?.focus()} />}
  </section>;
  return docked ? view : createPortal(view, document.body);
}
