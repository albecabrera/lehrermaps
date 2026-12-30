import { websiteTarget } from '../lib/websiteNavigation';
import { useEffect, useRef, useState } from 'react';
import { EXTERNAL_APP_RAIL_LAUNCHERS } from '../constants/appLaunchers';
import { getAppRailOrder, saveAppRailOrder } from '../lib/api';
import { reconcileRailOrder, moveRailItem } from '../lib/appRailOrder';
import { normalizeSidebarSectionOrder, SIDEBAR_SECTIONS, groupSidebarApps } from '../lib/sidebarSections';
import { AppIcon } from './AppIcons';
import { SectionIcon, useSectionStage } from './SectionIcons';
import './AppLauncherNavigation.css';

const defaultIds = ['school-home', ...EXTERNAL_APP_RAIL_LAUNCHERS.map(app => app.id).filter(id => !['school-home', 'excalidraw'].includes(id)), 'excalidraw'];
export function useLauncherApps(customApps, account) {
  const [order, setOrder] = useState([]);
  const orderRef = useRef([]);
  const queue = useRef(Promise.resolve());
  const locallyEdited = useRef(false);
  useEffect(() => {
    let active = true; locallyEdited.current = false;
    // Claim the old unscoped device order once, then keep each account separate.
    let saved = [];
    try {
      const key = `lm-mixed-app-rail-order:${account}`;
      const own = localStorage.getItem(key);
      saved = JSON.parse(own || localStorage.getItem('lm-mixed-app-rail-order') || '[]');
      if (!own && localStorage.getItem('lm-mixed-app-rail-order')) { localStorage.setItem(key, JSON.stringify(saved)); localStorage.removeItem('lm-mixed-app-rail-order'); }
    } catch { /* Optional local order. */ }
    if (!Array.isArray(saved)) saved = [];
    orderRef.current = saved; setOrder(saved);
    getAppRailOrder().then(remote => {
      if (active && !saved.length && !locallyEdited.current && Array.isArray(remote)) { orderRef.current = remote; setOrder(remote); }
    }).catch(() => {});
    return () => { active = false; };
  }, [account]);
  const all = [...EXTERNAL_APP_RAIL_LAUNCHERS, ...customApps.map(app => ({ ...app, id: `custom:${app.id}`, customId: app.id, custom: true }))];
  const ids = reconcileRailOrder(order, [...defaultIds, ...customApps.map(app => `custom:${app.id}`)]);
  orderRef.current = ids;
  const move = (source, target, placement) => {
    const next = moveRailItem(orderRef.current, source, target, placement);
    if (next === orderRef.current) return;
    locallyEdited.current = true; orderRef.current = next; setOrder(next);
    try { localStorage.setItem(`lm-mixed-app-rail-order:${account}`, JSON.stringify(next)); } catch { /* Local order is optional. */ }
    const builtIn = next.filter(id => EXTERNAL_APP_RAIL_LAUNCHERS.some(app => app.id === id));
    queue.current = queue.current.catch(() => {}).then(() => saveAppRailOrder(builtIn)).catch(() => {});
  };
  return { apps: ids.map(id => all.find(app => app.id === id)).filter(Boolean), move };
}

export function AppLauncherCards({ apps, placements, expandedSections, sectionsOrder, onReorderSections, onSection, onAdd, onOpen, onMove, onReorder, onRemove, status, activeUrl, instanceId = 'rail' }) {
  const [menuId, setMenuId] = useState(null);
  const [dragged, setDragged] = useState(null);
  const groups = groupSidebarApps(apps, placements);
  const cardsRef = useSectionStage();
  const orderedSections = normalizeSidebarSectionOrder(sectionsOrder).map(id => SIDEBAR_SECTIONS.find(section => section.id === id));
  return <div ref={cardsRef} className="lm-focus-cards" aria-label="App-Bereiche">
    {orderedSections.map(section => {
      const open = expandedSections.has(section.id);
      const items = groups[section.id];
      const panelId = `lm-focus-${instanceId}-${section.id}`;
      return <section key={section.id} className={`lm-focus-card${open ? ' is-open' : ''}${dragged === section.id ? ' is-section-dragging' : ''}`} style={{ '--section-accent': section.color }}
        onDragOver={event => { if (event.dataTransfer.types.includes('application/x-lm-sidebar-section')) event.preventDefault(); }}
        onDrop={event => {
          if (!event.dataTransfer.types.includes('application/x-lm-sidebar-section')) return;
          event.preventDefault(); event.stopPropagation();
          const source = event.dataTransfer.getData('application/x-lm-sidebar-section');
          if (source && source !== section.id) { const rect = event.currentTarget.getBoundingClientRect(); onReorderSections(source, section.id, event.clientY > rect.top + rect.height / 2 ? 'after' : 'before'); }
          setDragged(null);
        }}>
        <h2 className="lm-focus-heading"><button type="button" draggable title="Zum Verschieben ziehen" aria-expanded={open} aria-controls={panelId}
          onDragStart={event => { setDragged(section.id); event.dataTransfer.setData('application/x-lm-sidebar-section', section.id); event.dataTransfer.effectAllowed = 'move'; }}
          onDragEnd={() => setDragged(null)} onClick={() => { onSection(section.id); setMenuId(null); }}>
          <span className="lm-focus-section-icon"><SectionIcon section={section.id} /></span><span>{section.name}</span><span className="lm-focus-chevron" aria-hidden="true">{open ? '⌄' : '›'}</span>
        </button></h2>
        <div id={panelId} hidden={!open} className="lm-focus-panel">
          {items.map((app, index) => { const target = websiteTarget(app.url || app.href, window.location.href); const external = target.mode === 'external'; const current = Boolean(activeUrl) && target.url === activeUrl; return <div key={app.id} className={`lm-focus-app${dragged === app.id ? ' is-dragging' : ''}`} style={{ '--app-index': index }}
            onDragOver={event => { if (dragged && items.some(item => item.id === dragged) && dragged !== app.id) event.preventDefault(); }}
            onDrop={event => { event.preventDefault(); if (items.some(item => item.id === dragged)) { const rect = event.currentTarget.getBoundingClientRect(); onReorder(dragged, app.id, event.clientY > rect.top + rect.height / 2 ? 'after' : 'before'); } setDragged(null); }}>
            <div className="lm-focus-app-row">
              {app.custom ? <button type="button" className="lm-focus-launcher lm-icon-host" onClick={() => onOpen(app)} title={app.url} aria-current={current ? 'page' : undefined}
                draggable onDragStart={event => { setDragged(app.id); event.dataTransfer.setData('text/plain', app.id); event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDragged(null)}>
                <span className="lm-focus-app-icon" aria-hidden="true"><AppIcon app={app} /></span><span className="lm-focus-app-name">{app.name}</span>{external && <span className="lm-focus-app-external" aria-hidden="true">↗</span>}
              </button> : <a className="lm-focus-launcher lm-icon-host" href={app.href} target="_blank" rel="noopener noreferrer" aria-label={`${app.label} (${external ? 'öffnet extern' : 'öffnet in LehrerMaps'})`} title={external ? `${app.name} – erlaubt keine Einbettung, öffnet extern` : app.name} aria-current={current ? 'page' : undefined}
                draggable onDragStart={event => { setDragged(app.id); event.dataTransfer.setData('text/plain', app.id); event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDragged(null)}>
                <span className="lm-focus-app-icon" aria-hidden="true"><AppIcon app={app} /></span><span className="lm-focus-app-name">{app.name}</span>{external && <span className="lm-focus-app-external" aria-hidden="true">↗</span>}
              </a>}
              <button type="button" className="lm-focus-options" aria-label={`Optionen für ${app.name}`} aria-expanded={menuId === app.id} aria-controls={`${panelId}-${app.id}-options`} onClick={() => setMenuId(menuId === app.id ? null : app.id)}>⋯</button>
            </div>
            {menuId === app.id && <div className="lm-focus-app-options" id={`${panelId}-${app.id}-options`}>
              <label>Verschieben nach<select aria-label={`Bereich für ${app.name}`} value={section.id} onChange={event => { onMove(app.id, event.target.value); setMenuId(null); }}>{SIDEBAR_SECTIONS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <div className="lm-focus-order-actions"><button type="button" disabled={index === 0} onClick={() => onReorder(app.id, items[index - 1].id, 'before')}>↑ Nach oben</button><button type="button" disabled={index === items.length - 1} onClick={() => onReorder(app.id, items[index + 1].id, 'after')}>↓ Nach unten</button></div>
              {app.custom && <button type="button" className="lm-focus-remove" onClick={() => { onRemove?.(app.customId); setMenuId(null); }}>App entfernen</button>}
            </div>}
          </div>; })}
          {!items.length && <p className="lm-focus-empty">Platz für deine Apps.</p>}
          <button type="button" className="lm-focus-add" onClick={() => onAdd(section.id)} aria-label={`App zu ${section.name} hinzufügen`}><span aria-hidden="true">＋</span> App hinzufügen</button>
        </div>
      </section>;
    })}
    {status && status !== 'saved' && <p role="status" className="lm-focus-sync">{status === 'pending' ? 'Synchronisierung ausstehend – automatischer Wiederholungsversuch.' : status === 'loading' ? 'Apps werden synchronisiert …' : 'Synchronisierung derzeit nicht erreichbar.'}</p>}
  </div>;
}

const WIDTH_KEY = 'lm-external-app-rail-width';
const clamp = value => Math.max(190, Math.min(320, value));
export function AppLauncherRail({ onCompactSection, ...props }) {
  const [width, setWidth] = useState(() => { try { return clamp(Number(localStorage.getItem(WIDTH_KEY)) || 220); } catch { return 220; } });
  const resizing = useRef(null);
  const saveWidth = value => { setWidth(value); try { localStorage.setItem(WIDTH_KEY, String(value)); } catch { /* Width is device-local. */ } };
  return <nav className="lm-focus-rail" aria-label="Externe Unterrichts-Apps" aria-keyshortcuts="Meta+Alt+T" style={{ '--focus-rail-width': `${width}px` }}>
    <div className="lm-focus-desktop"><AppLauncherCards {...props} /></div>
    <div className="lm-focus-compact">{normalizeSidebarSectionOrder(props.sectionsOrder).map(id => SIDEBAR_SECTIONS.find(section => section.id === id)).map(section => <button key={section.id} type="button" title={section.name} aria-label={`${section.name} Apps öffnen`} aria-pressed={props.expandedSections.has(section.id)} onClick={() => onCompactSection(section.id)} style={{ '--section-accent': section.color }}><SectionIcon section={section.id} /><span>{section.name === 'Informatik' ? 'Info' : section.name}</span></button>)}</div>
    <div className="lm-focus-resize" role="separator" tabIndex={0} aria-label="Breite der App-Seitenleiste ändern" aria-orientation="vertical" aria-valuemin={190} aria-valuemax={320} aria-valuenow={width}
      onPointerDown={event => { if (event.pointerType === 'mouse' && event.button !== 0) return; event.preventDefault(); resizing.current = { id: event.pointerId, x: event.clientX, width }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={event => { const start = resizing.current; if (start?.id === event.pointerId) setWidth(clamp(start.width + event.clientX - start.x)); }}
      onPointerUp={event => { if (resizing.current?.id === event.pointerId) { resizing.current = null; saveWidth(width); } }} onPointerCancel={() => { resizing.current = null; }}
      onKeyDown={event => { const next = event.key === 'ArrowRight' ? width + 10 : event.key === 'ArrowLeft' ? width - 10 : event.key === 'Home' ? 190 : event.key === 'End' ? 320 : null; if (next !== null) { event.preventDefault(); saveWidth(clamp(next)); } }} />
  </nav>;
}
