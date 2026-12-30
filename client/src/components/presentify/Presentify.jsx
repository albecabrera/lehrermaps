import ToolIcon from '../ToolIcons';
import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../contexts/LangContext';
import { PRESENTIFY_ACTION_NAMES as ACTION_NAMES, annotationColors, readSettings, shortcutAction, shortcutFor, editableTarget, constrainPoint, bounds, hit, connectable, connectorAnchor, expandGroupSelection, groupItems, ungroupItems, unlinkConnectors, historyPush, historyUndo, historyRedo, drawItem, projectItem, moveViewportItems, paintWhiteboard, textFontSize, resizeTextFont, resizeTextItems, TEXT_SIZE_LIMITS } from '../../lib/presentify';
import { appShortcutAction, readAppBindings, resetPresentifyShortcuts, shortcutConflict, SHORTCUTS_CHANGED } from '../../lib/keyboardShortcuts';
import { captureBlocked, subscribeSecurityModal } from '../../lib/securityModal';
import { isWorkspaceFullscreen, requestWorkspaceFullscreen } from '../../lib/workspaceSurface';
import { PresentifyCapture } from '../../lib/presentifyCapture';
import DocumentCamera from './DocumentCamera';
import RevealMasks from './RevealMasks';

const EMPTY = () => ({ items: [], past: [], future: [] });
const TOOLS = { pen: 'Freihand', highlighter: 'Textmarker', arrow: 'Pfeil', connect: 'Verbinden', line: 'Linie', eraser: 'Radierer', rectangle: 'Rechteck', ellipse: 'Kreis', text: 'Text', select: 'Auswahl' };

export default function Presentify({ userKey }) {
  const { t } = useLang();
  const storageKey = `lm_presentify_v1:${userKey}`;
  const [settings, setSettings] = useState(() => readSettings(localStorage, storageKey));
  const [state, setState] = useState({ annotate: false, halo: false, spotlight: false, zoom: false, whiteboard: false, interact: false, fullZoom: false });
  const [fullscreen, setFullscreen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [maskMode, setMaskMode] = useState('off');
  const [masks, setMasks] = useState([]);
  useEffect(() => { const sync = () => setFullscreen(isWorkspaceFullscreen(document.getElementById('lm-workspace-capture'))); document.addEventListener('fullscreenchange', sync); sync(); return () => document.removeEventListener('fullscreenchange', sync); }, []);
  async function toggleFullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await requestWorkspaceFullscreen(document.getElementById('lm-workspace-capture')); }
    catch { setNotice('Vollbild wird von diesem Browser nicht unterstützt oder wurde abgelehnt.'); }
  }
  const [controls, setControls] = useState(true), [collapsed, setCollapsed] = useState(false);
  const [tool, setTool] = useState('pen'), [colorIndex, setColorIndex] = useState(0), [gradient, setGradient] = useState(false), [randomColors, setRandomColors] = useState(false);
  const [viewKey, setViewKey] = useState('initial');
  const [scrollTick, setScrollTick] = useState(0);
  const scrollOwners = useRef(new Map());
  const [boards, setBoards] = useState({});
  const [selected, setSelected] = useState([]), [draft, setDraft] = useState(null), [marquee, setMarquee] = useState(null);
  const [position, setPosition] = useState({ x: innerWidth < 600 ? 8 : 24, y: innerWidth < 600 ? Math.max(8, innerHeight - 420) : 84 }), [point, setPoint] = useState({ x: 250, y: 250 });
  const [clicks, setClicks] = useState([]), [panel, setPanel] = useState(null), [recording, setRecording] = useState(null);
  const [notice, setNotice] = useState(''), [captureMode, setCaptureMode] = useState(null), [busy, setBusy] = useState(false);
  const [text, setText] = useState(null), [modifiers, setModifiers] = useState({ meta: false, fn: false });
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight });
  const textResizeRef = useRef(null);
  const canvasRef = useRef(null), lensRef = useRef(null), overlayRef = useRef(null), captureRef = useRef(null), frozenRef = useRef(null), gestureRef = useRef(null), aliveRef = useRef(true), latestRef = useRef(null);
  const boardKey = `${viewKey}:${state.whiteboard ? 'whiteboard' : 'screen'}`, history = boards[boardKey] || EMPTY();
  const project = (item) => { const owner = scrollOwners.current.get(item.scrollId); return projectItem(item, size, owner ? { x: owner.scrollLeft - item.scrollX, y: owner.scrollTop - item.scrollY } : undefined); };
  const visibleItems = history.items.map(project);
  const active = state.annotate || state.halo || state.spotlight || state.zoom || panel || cameraOpen || maskMode !== 'off';
  const drawing = state.annotate && !state.interact && !modifiers.fn && maskMode !== 'edit';
  latestRef.current = { text, panel, active, project, state, settings, boardKey, boards, history, point, tool, selected, gradient, colorIndex, captureMode, clicks };
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { setNotice('Einstellungen konnten nicht lokal gespeichert werden.'); } }, [settings, storageKey]);
  useEffect(() => {
    const sync = () => setSettings(readSettings(localStorage, storageKey));
    window.addEventListener(SHORTCUTS_CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(SHORTCUTS_CHANGED, sync); window.removeEventListener('storage', sync); };
  }, [storageKey]);
  useEffect(() => {
    aliveRef.current = true;
    setViewKey(document.getElementById('lm-workspace-capture')?.dataset.presentifyView || 'initial');
    const capture = new PresentifyCapture({ surface: document.getElementById('lm-workspace-capture'), overlays: overlayRef.current, onEnded: () => { frozenRef.current = null; setCaptureMode(null); setState((s) => ({ ...s, zoom: false })); setNotice('Tab-Freigabe beendet. Zeichnen bleibt verfügbar.'); } });
    captureRef.current = capture;
    const resize = () => { setSize({ w: innerWidth, h: innerHeight }); setPosition((p) => ({ x: Math.max(8, Math.min(p.x, Math.max(8, innerWidth - Math.min(720, innerWidth - 16)))), y: Math.max(8, Math.min(p.y, innerHeight - 80)) })); };
    const open = () => { if (captureBlocked()) return; setState((s) => ({ ...s, annotate: true, interact: false })); setControls(true); setCollapsed(false); };
    const changeView = (event) => { capture.stop(); frozenRef.current = null; setCaptureMode(null); setState((s) => ({ ...s, zoom: false, fullZoom: false })); setViewKey(event.detail); setCameraOpen(false); setMasks([]); setMaskMode('off'); setSelected([]); setText(null); setDraft(null); setMarquee(null); gestureRef.current = null; };
    const scroll = () => setScrollTick((n) => n + 1);
    const endSession = () => { capture.stop(); frozenRef.current = null; setBoards({}); };
    window.addEventListener('pagehide', endSession);
    window.addEventListener('lm-presentify-view', changeView); window.addEventListener('scroll', scroll, true);
    const move = (e) => { const s = latestRef.current.state; if (s.halo || s.spotlight || s.zoom) setPoint({ x: e.clientX, y: e.clientY }); };
    const click = (e) => { if (!latestRef.current.settings.clicks || !(latestRef.current.state.halo || latestRef.current.state.spotlight)) return; const id = crypto.randomUUID(); setClicks((c) => [...c.slice(-8), { id, x: e.clientX, y: e.clientY, right: e.button === 2 }]); setTimeout(() => { if (aliveRef.current) setClicks((c) => c.filter((a) => a.id !== id)); }, 650); };
    const unsubscribe = subscribeSecurityModal((blocked) => { if (!blocked) return; setCameraOpen(false); capture.stop(); if (frozenRef.current) frozenRef.current.width = frozenRef.current.height = 0; frozenRef.current = null; for (const node of [canvasRef.current, lensRef.current]) if (node) node.width = node.height = 0; });
    window.addEventListener('resize', resize); window.addEventListener('lm-presentify-open', open); window.addEventListener('pointermove', move, true); window.addEventListener('pointerdown', click, true);
    return () => { window.removeEventListener('pagehide', endSession); window.removeEventListener('lm-presentify-view', changeView); window.removeEventListener('scroll', scroll, true); unsubscribe(); aliveRef.current = false; capture.dispose(); frozenRef.current = null; window.removeEventListener('resize', resize); window.removeEventListener('lm-presentify-open', open); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerdown', click, true); };
  }, []);
  const updateSettings = (patch) => setSettings((s) => ({ ...s, ...patch }));
  const push = (items, key = latestRef.current.boardKey) => setBoards((b) => ({ ...b, [key]: historyPush(b[key] || EMPTY(), items) }));
  const deleteItems = () => { const current = latestRef.current; const ids = expandGroupSelection(current.history.items, current.selected); push(current.selected.length ? current.history.items.filter((a) => !ids.includes(a.id)) : []); setSelected([]); };
  const stopCapture = () => { captureRef.current?.stop(); if (frozenRef.current) frozenRef.current.width = frozenRef.current.height = 0; frozenRef.current = null; setCaptureMode(null); };
  async function startZoom(refresh = false) {
    if (latestRef.current.state.zoom && !refresh) { stopCapture(); setState((s) => ({ ...s, zoom: false, fullZoom: false })); return; }
    if (captureBlocked()) return;
    setBusy(true); setNotice('Bitte ausschließlich diesen LehrerMaps-Tab freigeben. Keine Aufzeichnung, kein Audio, kein Upload.');
    try {
      const mode = await captureRef.current.start();
      if (mode === 'snapshot') { const image = await captureRef.current.snapshot(); captureRef.current.stop(); if (!aliveRef.current || captureBlocked()) { image.width = image.height = 0; return; } if (frozenRef.current) frozenRef.current.width = frozenRef.current.height = 0; frozenRef.current = image; }
      if (!aliveRef.current || captureBlocked()) return;
      setCaptureMode(mode); setState((s) => ({ ...s, zoom: true })); setControls(true);
      setNotice(mode === 'snapshot' ? 'Standbild-Lupe · eingefroren. Zum Aktualisieren erneut freigeben.' : 'Live-Lupe · nur dieser Tab. Geschützte Inhalte können leer bleiben.');
    } catch (error) { stopCapture(); if (aliveRef.current) { setState((s) => ({ ...s, zoom: false })); setNotice(error.name === 'NotAllowedError' ? 'Tab-Freigabe abgebrochen. Zeichnen bleibt verfügbar.' : error.message); } }
    finally { if (aliveRef.current) setBusy(false); }
  }
  async function savePng() {
    if (busy || captureBlocked()) return;
    setBusy(true);
    const alreadyLive = captureRef.current.mode === 'live';
    try {
      let output;
      if (latestRef.current.state.whiteboard) { output = document.createElement('canvas'); output.width = innerWidth; output.height = innerHeight; const ctx = output.getContext('2d'); paintWhiteboard(ctx, { w: output.width, h: output.height }, latestRef.current.settings); }
      else { await captureRef.current.start(); output = await captureRef.current.snapshot(); }
      if (!aliveRef.current || captureBlocked()) { output.width = output.height = 0; return; }
      const ctx = output.getContext('2d'); ctx.save(); ctx.scale(output.width / innerWidth, output.height / innerHeight); latestRef.current.history.items.map(latestRef.current.project).forEach((a) => drawItem(ctx, a));
      const current = latestRef.current;
      if (current.state.spotlight) { const shade = ctx.createRadialGradient(current.point.x, current.point.y, current.settings.cursorSize * .95, current.point.x, current.point.y, current.settings.cursorSize); shade.addColorStop(0, 'transparent'); shade.addColorStop(1, `rgba(0,0,0,${current.settings.spotlightOpacity})`); ctx.fillStyle = shade; ctx.fillRect(0, 0, innerWidth, innerHeight); }
      if (current.state.zoom && lensRef.current) { const lens = lensRef.current; const diameter = Math.min(current.settings.cursorSize * 3, 500, innerWidth - 16, innerHeight - 16); const x = current.state.fullZoom ? 0 : Math.min(Math.max(0, current.point.x - diameter / 2), innerWidth - diameter), y = current.state.fullZoom ? 0 : Math.min(Math.max(0, current.point.y - diameter / 2), innerHeight - diameter); ctx.save(); if (!current.state.fullZoom) { ctx.beginPath(); ctx.arc(x + diameter / 2, y + diameter / 2, diameter / 2, 0, Math.PI * 2); ctx.clip(); } ctx.drawImage(lens, x, y); ctx.restore(); }
      if (current.state.halo) { ctx.strokeStyle = current.settings.cursorColor; ctx.lineWidth = 3; ctx.fillStyle = `${current.settings.cursorColor}20`; ctx.beginPath(); const radius = current.settings.cursorSize / 2; if (current.settings.cursorShape === 'rhombus') { ctx.moveTo(current.point.x, current.point.y - radius); ctx.lineTo(current.point.x + radius, current.point.y); ctx.lineTo(current.point.x, current.point.y + radius); ctx.lineTo(current.point.x - radius, current.point.y); ctx.closePath(); } else if (current.settings.cursorShape === 'squircle') ctx.roundRect(current.point.x - radius, current.point.y - radius, radius * 2, radius * 2, radius * .56); else ctx.arc(current.point.x, current.point.y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.restore();
      const blob = await new Promise((resolve) => output.toBlob(resolve, 'image/png')); if (!blob) throw new Error('PNG konnte nicht erstellt werden.'); if (!aliveRef.current || captureBlocked()) { output.width = output.height = 0; return; }
      const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = `lehrermaps-presentify-${Date.now()}.png`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); output.width = output.height = 0; setNotice('PNG lokal gespeichert.');
    } catch (error) { setNotice(error.name === 'NotAllowedError' ? 'Tab-Freigabe abgebrochen.' : error.message); }
    finally { if (!alreadyLive) captureRef.current.stop(); if (aliveRef.current) setBusy(false); }
  }
  const actionRef = useRef(null);
  actionRef.current = (action) => {
    if (captureBlocked()) return;
    if (action === 'annotate' || action === 'bare') { setState((s) => ({ ...s, annotate: !s.annotate, interact: false })); setControls(action !== 'bare'); }
    else if (['halo', 'spotlight', 'whiteboard', 'fullZoom'].includes(action)) { if (action === 'whiteboard') { setSelected([]); setCameraOpen(false); } setState((s) => ({ ...s, [action]: !s[action] })); setControls(true); }
    else if (action === 'zoom') { if (!busy) void startZoom(); }
    else if (action === 'smaller' || action === 'larger') updateSettings({ cursorSize: Math.max(30, Math.min(500, settings.cursorSize + (action === 'larger' ? 10 : -10))) });
    else if (action === 'zoomOut' || action === 'zoomIn') updateSettings({ zoomLevel: Math.max(1.2, Math.min(8, settings.zoomLevel + (action === 'zoomIn' ? .2 : -.2))) });
    else if (Object.keys(TOOLS).some((name) => name === action)) { setTool(action); setState((v) => ({ ...v, annotate: true, interact: false })); }
    else if (action === 'thinner' || action === 'thicker') updateSettings({ width: Math.max(1, Math.min(9, settings.width + (action === 'thicker' ? 1 : -1))) });
    else if (action.startsWith('width')) updateSettings({ width: Number(action.slice(5)) });
    else if (action.startsWith('color')) { setColorIndex(Number(action.slice(5)) - 1); setGradient(false); setRandomColors(false); }
    else if (action === 'gradient') { setGradient((s) => !s); setRandomColors(false); }
    else if (action === 'randomColors') { setRandomColors((s) => !s); setGradient(false); }
    else if (action === 'touch') updateSettings({ touch: !settings.touch });
    else if (action === 'clear') deleteItems();
    else if (action === 'group') { const current = latestRef.current; const items = groupItems(current.history.items, current.selected, crypto.randomUUID()); if (items !== current.history.items) { push(items); setSelected(expandGroupSelection(items, current.selected)); } }
    else if (action === 'ungroup') { const current = latestRef.current; const items = ungroupItems(current.history.items, current.selected); if (items.some((item, index) => item !== current.history.items[index])) push(items); }
    else if (action === 'disconnect') { const current = latestRef.current; const connectors = current.history.items.filter((item) => current.selected.includes(item.id) && item.connectedItemIds?.length).map((item) => item.id); const items = unlinkConnectors(current.history.items, connectors); if (items !== current.history.items) { push(items); setSelected(connectors); } }
    else if (action === 'undo' || action === 'redo') { setBoards((b) => ({ ...b, [boardKey]: (action === 'undo' ? historyUndo : historyRedo)(b[boardKey]) })); setSelected([]); }
    else if (action === 'save') void savePng();
    else if (action === 'help') setPanel((p) => p === 'help' ? null : 'help');
  };
  useEffect(() => {
    const keydown = (event) => {
      if (captureBlocked() || document.querySelector('[data-shortcut-studio]')) return;
      if (recording && !['Control', 'Alt', 'Meta', 'Shift'].includes(event.key)) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (event.key === 'Escape') { setRecording(null); return; }
        const chord = event.key === 'Backspace' ? '' : shortcutFor(event);
        const conflict = shortcutConflict(`presentify:${recording}`, chord, readAppBindings(localStorage, userKey), latestRef.current.settings.shortcuts);
        if (conflict) { setNotice(conflict); return; }
        setSettings((s) => ({ ...s, shortcuts: { ...s.shortcuts, [recording]: chord } })); setRecording(null); return;
      }
      if (!recording && appShortcutAction(event, readAppBindings(localStorage, userKey))) return;
      if (event.code === 'Space' && latestRef.current.state.annotate && !editableTarget(event.target)) { event.preventDefault(); setModifiers((s) => ({ ...s, fn: true })); return; }
      if (event.key === 'Meta' || event.key === 'Fn') setModifiers((s) => ({ ...s, [event.key === 'Meta' ? 'meta' : 'fn']: true }));
      if (event.key === 'Escape' && latestRef.current.active && (!editableTarget(event.target) || latestRef.current.text || latestRef.current.panel)) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (latestRef.current.text) setText(null);
        else if (latestRef.current.panel) { setPanel(null); setRecording(null); }
        else if (latestRef.current.state.zoom) { stopCapture(); setState((s) => ({ ...s, zoom: false, fullZoom: false })); }
        else close();
        return;
      }
      const action = shortcutAction(event, latestRef.current.settings, latestRef.current.state, latestRef.current.selected);
      if (action) { event.preventDefault(); event.stopImmediatePropagation(); actionRef.current(action); }
    };
    const keyup = (e) => { if (e.code === 'Space') setModifiers((s) => ({ ...s, fn: false })); if (e.key === 'Meta' || e.key === 'Fn') setModifiers((s) => ({ ...s, [e.key === 'Meta' ? 'meta' : 'fn']: false })); };
    const blur = () => { if (gestureRef.current?.kind === 'resize-text') cancelGesture(); setModifiers({ meta: false, fn: false }); gestureRef.current = null; setDraft(null); };
    window.addEventListener('keydown', keydown, true); window.addEventListener('keyup', keyup, true); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', keydown, true); window.removeEventListener('keyup', keyup, true); window.removeEventListener('blur', blur); };
  }, [recording, userKey]);
  useEffect(() => {
    const timer = setInterval(() => setBoards((b) => {
      let changed = false;
      const next = Object.fromEntries(Object.entries(b).map(([key, h]) => {
        const items = h.items.filter((a) => !a.expires || a.expires > Date.now());
        if (items.length === h.items.length) return [key, h];
        changed = true; return [key, { ...h, items }];
      }));
      return changed ? next : b;
    }), 100);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ratio = devicePixelRatio || 1; canvas.width = size.w * ratio; canvas.height = size.h * ratio;
    const ctx = canvas.getContext('2d'); ctx.scale(ratio, ratio); if (state.whiteboard) paintWhiteboard(ctx, size, settings); visibleItems.forEach((a) => drawItem(ctx, a)); if (draft) drawItem(ctx, draft);
    ctx.strokeStyle = '#41b7ff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
    visibleItems.filter((a) => selected.includes(a.id)).forEach((a) => { const b = bounds(a); ctx.strokeRect(b.x, b.y, b.w, b.h); });
    if (marquee) ctx.strokeRect(marquee.x, marquee.y, marquee.w, marquee.h);
  }, [state.annotate, history.items, draft, selected, marquee, size, scrollTick, settings, state.whiteboard, viewKey]);
  useEffect(() => {
    if (!state.zoom) return;
    let id;
    const render = () => {
      const current = latestRef.current, canvas = lensRef.current;
      const source = captureRef.current.mode === 'live' ? captureRef.current.video : frozenRef.current;
      if (canvas && source && (source.videoWidth || source.width)) {
        const w = current.state.fullZoom ? innerWidth : Math.min(current.settings.cursorSize * 3, 500, innerWidth - 16, innerHeight - 16), h = current.state.fullZoom ? innerHeight : w;
        canvas.width = w; canvas.height = h; const ctx = canvas.getContext('2d');
        const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height, scaleX = sw / innerWidth, scaleY = sh / innerHeight;
        const cropW = w * scaleX / current.settings.zoomLevel, cropH = h * scaleY / current.settings.zoomLevel;
        const x = Math.max(0, Math.min(sw - cropW, current.point.x * scaleX - cropW / 2)), y = Math.max(0, Math.min(sh - cropH, current.point.y * scaleY - cropH / 2));
        if (current.state.whiteboard) { paintWhiteboard(ctx, { w, h }, current.settings); } else ctx.drawImage(source, x, y, cropW, cropH, 0, 0, w, h);
        ctx.save(); ctx.scale(w / cropW * scaleX, h / cropH * scaleY); ctx.translate(-x / scaleX, -y / scaleY); current.history.items.map(current.project).forEach((a) => drawItem(ctx, a)); ctx.restore();
      }
      id = requestAnimationFrame(render);
    }; render(); return () => cancelAnimationFrame(id);
  }, [state.zoom]);
  function pointerDown(e) {
    if (e.button !== 0 || (e.pointerType === 'touch' && !settings.touch)) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, y: e.clientY };
    if (tool === 'select' || e.metaKey || modifiers.meta) {
      const found = [...visibleItems].reverse().find((a) => hit(a, p));
      if (found) { const ids = expandGroupSelection(history.items, selected.includes(found.id) ? selected : e.shiftKey || e.metaKey ? [...selected, found.id] : [found.id]); setSelected(ids); gestureRef.current = { kind: 'move', start: p, original: history.items, ids }; }
      else { setSelected([]); gestureRef.current = { kind: 'select', start: p }; setMarquee({ ...p, w: 0, h: 0 }); }
      return;
    }
    if (tool === 'eraser') { const ids = expandGroupSelection(history.items, visibleItems.filter((item) => hit(item, p)).map((item) => item.id)); gestureRef.current = { kind: 'erase', original: history.items }; setBoards((b) => ({ ...b, [boardKey]: { ...history, items: history.items.filter((item) => !ids.includes(item.id)) } })); return; }
    const under = document.elementsFromPoint(p.x, p.y).find((node) => !node.closest('#lm-presentify-overlay'));
    let owner = under; while (owner && owner.scrollHeight <= owner.clientHeight && owner.scrollWidth <= owner.clientWidth) owner = owner.parentElement;
    const scrollId = !state.whiteboard && owner ? [...scrollOwners.current].find(([, node]) => node === owner)?.[0] || crypto.randomUUID() : null; if (scrollId) scrollOwners.current.set(scrollId, owner);
    if (tool === 'connect') {
      const source = [...visibleItems].reverse().find((item) => connectable(item) && hit(item, p));
      if (!source) { setNotice('Zum Verbinden auf ein Textfeld oder eine Form ziehen.'); return; }
      const sourceItem = history.items.find((item) => item.id === source.id);
      const toStored = (point) => ({ x: (point.x + (owner?.scrollLeft || 0) - (sourceItem.scrollX || 0)) * (sourceItem.viewport?.w || size.w) / size.w, y: (point.y + (owner?.scrollTop || 0) - (sourceItem.scrollY || 0)) * (sourceItem.viewport?.h || size.h) / size.h });
      const anchor = connectorAnchor(source, p);
      const item = { id: crypto.randomUUID(), kind: 'arrow', width: settings.width, color: settings.colors[colorIndex], opacity: settings.opacity, viewport: sourceItem.viewport || { ...size }, scrollId: sourceItem.scrollId || null, scrollX: sourceItem.scrollX || 0, scrollY: sourceItem.scrollY || 0, connectedItemIds: [source.id], points: [toStored(anchor), toStored(p)] };
      gestureRef.current = { kind: 'connect', pointerId: e.pointerId, sourceId: source.id, item, start: p, original: history.items, targetId: null, toStored };
      setSelected(expandGroupSelection(history.items, [source.id])); setDraft(item); return;
    }
    if (tool === 'text') { setText({ ...p, viewport: { ...size }, scrollId, scrollX: owner?.scrollLeft || 0, scrollY: owner?.scrollTop || 0, value: '', fontSize: textFontSize({ width: settings.width }), ...annotationColors({ colors: settings.colors, colorIndex, gradient, randomColors }) }); return; }
    setSelected([]);
    const item = { viewport: { ...size }, scrollId, scrollX: owner?.scrollLeft || 0, scrollY: owner?.scrollTop || 0, opacity: tool === 'highlighter' ? settings.highlighterOpacity : settings.opacity, id: crypto.randomUUID(), kind: tool, width: settings.width, ...annotationColors({ colors: settings.colors, colorIndex, gradient, randomColors }), fill: (settings.fill || e.altKey) && ['rectangle', 'ellipse'].includes(tool), points: [p], expires: (settings.autoErase !== e.ctrlKey) ? Date.now() + settings.eraseSeconds * 1000 : null };
    gestureRef.current = { kind: 'draw', start: p, item }; setDraft(item);
  }
  function pointerMove(e) {
    const g = gestureRef.current; if (!g || (g.kind === 'resize-text' && g.pointerId !== e.pointerId)) return; const p = { x: e.clientX, y: e.clientY };
    if (g.kind === 'draw') { const end = constrainPoint(g.start, p, tool, e.shiftKey); g.item = { ...g.item, expires: (settings.autoErase !== e.ctrlKey) ? Date.now() + settings.eraseSeconds * 1000 : null, points: ['pen', 'highlighter'].includes(tool) && !e.shiftKey ? [...g.item.points, end] : [g.start, end], fill: (settings.fill || e.altKey) && ['rectangle', 'ellipse'].includes(tool) }; setDraft(g.item); }
    if (g.kind === 'connect') {
      const current = latestRef.current.history.items.map(project), source = current.find((item) => item.id === g.sourceId);
      const target = [...current].reverse().find((item) => item.id !== g.sourceId && connectable(item) && hit(item, p));
      const end = target ? connectorAnchor(target, { x: source ? bounds(source).x + bounds(source).w / 2 : p.x, y: source ? bounds(source).y + bounds(source).h / 2 : p.y }) : p;
      g.targetId = target?.id || null;
      g.item = { ...g.item, connectedItemIds: target ? [g.sourceId, target.id] : [g.sourceId], points: [g.toStored(connectorAnchor(source, end)), g.toStored(end)] };
      setDraft(g.item);
    }
    if (g.kind === 'erase') { const hitIds = latestRef.current.history.items.map(project).filter((item) => hit(item, p)).map((item) => item.id); const ids = expandGroupSelection(latestRef.current.history.items, hitIds); setBoards((b) => ({ ...b, [boardKey]: { ...b[boardKey], items: b[boardKey].items.filter((item) => !ids.includes(item.id)) } })); }
    if (g.kind === 'move') { const items = moveViewportItems(g.original, g.ids, { x: p.x - g.start.x, y: p.y - g.start.y }, size); setBoards((b) => ({ ...b, [boardKey]: { ...b[boardKey], items } })); }
    if (g.kind === 'resize-text') { const items = resizeTextItems(g.original, g.id, resizeTextFont(g.fontSize, g.start, p, g.box)); setBoards((b) => ({ ...b, [boardKey]: { ...b[boardKey], items } })); }
    if (g.kind === 'select') setMarquee({ x: Math.min(g.start.x, p.x), y: Math.min(g.start.y, p.y), w: Math.abs(g.start.x - p.x), h: Math.abs(g.start.y - p.y) });
  }
  function pointerUp(e) {
    const g = gestureRef.current; if (g?.kind === 'resize-text' && g.pointerId !== e.pointerId) return; gestureRef.current = null; if (!g) return;
    if (g.kind === 'draw') push([...latestRef.current.history.items, { ...g.item, expires: g.item.expires ? Date.now() + settings.eraseSeconds * 1000 : null }]);
    if (g.kind === 'connect') {
      const p = { x: e.clientX, y: e.clientY }, current = latestRef.current.history.items.map(project), source = current.find((item) => item.id === g.sourceId);
      const target = [...current].reverse().find((item) => item.id !== g.sourceId && connectable(item) && hit(item, p));
      if (target) {
        const center = (item) => { const b = bounds(item); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
        const points = [connectorAnchor(source, center(target)), connectorAnchor(target, center(source))].map(g.toStored);
        const connector = { ...g.item, connectedItemIds: [g.sourceId, target.id], points };
        push([...latestRef.current.history.items, connector]); setSelected(expandGroupSelection(latestRef.current.history.items.concat(connector), [g.sourceId])); setNotice('Verbindung erstellt. Textfeld, Form und Pfeil bewegen sich gemeinsam.');
      } else { setSelected([]); setNotice('Verbindung nicht erstellt: Ziehen Sie bis zu einem anderen Textfeld oder einer Form.'); }
    }
    if (g.kind === 'move' || g.kind === 'erase' || (g.kind === 'resize-text' && textFontSize(latestRef.current.history.items.find((item) => item.id === g.id) || { fontSize: g.fontSize }) !== g.fontSize)) { const moved = latestRef.current.history.items; setBoards((b) => ({ ...b, [boardKey]: historyPush({ ...b[boardKey], items: g.original }, moved) })); }
    if (g.kind === 'select' && marquee) setSelected(expandGroupSelection(history.items, visibleItems.filter((a) => { const b = bounds(a); return b.x < marquee.x + marquee.w && b.x + b.w > marquee.x && b.y < marquee.y + marquee.h && b.y + b.h > marquee.y; }).map((a) => a.id)));
    setDraft(null); setMarquee(null);
  }
  function startSelectedTextResize(e) {
    if (e.button !== 0 || (e.pointerType === 'touch' && !settings.touch)) return;
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    gestureRef.current = { kind: 'resize-text', pointerId: e.pointerId, boardKey, start: { x: e.clientX, y: e.clientY }, original: history.items, id: selectedText.id, fontSize: textFontSize(selectedText), box: { w: selectedTextBounds.w, h: selectedTextBounds.h } };
  }
  function cancelGesture() {
    const g = gestureRef.current;
    const key = g?.boardKey || latestRef.current.boardKey;
    if (g?.original) setBoards((b) => ({ ...b, [key]: { ...b[key], items: g.original } }));
    gestureRef.current = null; setDraft(null); setMarquee(null);
  }
  function nextTextSize(e, fontSize) {
    const delta = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (delta === undefined && !['Home', 'End'].includes(e.key)) return null;
    e.preventDefault(); e.stopPropagation();
    return textFontSize({ fontSize: e.key === 'Home' ? TEXT_SIZE_LIMITS.min : e.key === 'End' ? TEXT_SIZE_LIMITS.max : fontSize + delta * (e.shiftKey ? 10 : 2) });
  }
  function keySelectedTextResize(e) {
    const fontSize = nextTextSize(e, textFontSize(selectedText));
    if (fontSize !== null && fontSize !== textFontSize(selectedText)) push(resizeTextItems(history.items, selectedText.id, fontSize));
  }
  function startTextResize(e) {
    if (e.button !== 0 || (e.pointerType === 'touch' && !settings.touch)) return;
    e.preventDefault();
    const rect = e.currentTarget.closest('form').getBoundingClientRect();
    textResizeRef.current = { pointerId: e.pointerId, start: { x: e.clientX, y: e.clientY }, box: { w: rect.width, h: rect.height }, fontSize: text.fontSize };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveTextResize(e) {
    const gesture = textResizeRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    setText((current) => current && ({ ...current, fontSize: resizeTextFont(gesture.fontSize, gesture.start, { x: e.clientX, y: e.clientY }, gesture.box) }));
  }
  function endTextResize(e, cancelled = false) {
    const gesture = textResizeRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    if (cancelled) setText((current) => current && ({ ...current, fontSize: gesture.fontSize }));
    else moveTextResize(e);
    textResizeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  function keyTextResize(e) {
    const fontSize = nextTextSize(e, text.fontSize);
    if (fontSize !== null) setText((current) => ({ ...current, fontSize }));
  }
  function commitText() { if (text?.value.trim()) push([...history.items, { id: crypto.randomUUID(), kind: 'text', fontSize: text.fontSize, viewport: text.viewport, scrollId: text.scrollId, scrollX: text.scrollX, scrollY: text.scrollY, opacity: settings.opacity, width: settings.width, color: text.color, endColor: text.endColor, gradient: text.gradient, text: text.value, points: [{ x: text.x, y: text.y }], expires: settings.autoErase ? Date.now() + settings.eraseSeconds * 1000 : null }]); setText(null); }
  const button = (label, onClick, pressed, content = label, disabled = false) => <button type="button" className="lm-icon-host" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>{content}</button>;
  const captioned = (icon, caption) => <><ToolIcon name={icon} /><span className="lm-presentify-caption">{caption}</span></>;
  const badge = (action) => { const chord = settings.shortcuts[action]; return chord ? <kbd>{chord.length === 1 ? chord.toUpperCase() : chord.replace('Meta', '⌘').replace('Ctrl', 'Strg')}</kbd> : null; };
  const toolButton = (action, label, icon, pressed, disabled = false) => button(label, () => actionRef.current(action), pressed, <><ToolIcon name={icon} />{badge(action)}</>, disabled);
  const close = () => { stopCapture(); setCameraOpen(false); setMasks([]); setMaskMode('off'); setState({ annotate: false, halo: false, spotlight: false, zoom: false, whiteboard: false, interact: false, fullZoom: false }); setText(null); setPanel(null); };
  const selectedText = drawing && tool === 'select' && selected.length === 1 ? visibleItems.find((item) => item.id === selected[0] && item.kind === 'text') : null;
  const selectedTextBounds = selectedText ? bounds(selectedText) : null;
  const selectedConnectors = visibleItems.filter((item) => selected.includes(item.id) && item.connectedItemIds?.length);
  const textEditorWidth = text ? Math.min(size.w - 16, Math.max(264, text.value.length * text.fontSize * .6 + 68)) : 0;
  const lensSize = Math.min(settings.cursorSize * 3, 500, size.w - 16, size.h - 16);
  return <div ref={overlayRef} id="lm-presentify-overlay" data-view={viewKey} data-active={Boolean(active)} data-drawing={drawing}>
    {cameraOpen && <DocumentCamera onClose={() => setCameraOpen(false)} />}
    {state.annotate && <><div className={`lm-presentify-ink${state.whiteboard ? ' is-whiteboard' : ''}`} style={{ pointerEvents: drawing ? 'auto' : 'none' }}><canvas ref={canvasRef} aria-label="Präsentations-Zeichenfläche" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelGesture} style={{ touchAction: settings.touch && drawing ? 'none' : 'auto', cursor: tool === 'select' || modifiers.meta ? 'move' : 'crosshair' }} /></div>{text && <form className="lm-presentify-text" style={{ left: Math.max(8, Math.min(text.x, size.w - textEditorWidth - 8)), top: Math.max(8, Math.min(text.y - text.fontSize, size.h - text.fontSize * 1.2 - 54)), width: textEditorWidth }} onSubmit={(e) => { e.preventDefault(); commitText(); }}>
      <input autoFocus aria-label="Annotationstext" style={{ fontSize: text.fontSize, color: text.color }} value={text.value} onChange={(e) => setText((v) => ({ ...v, value: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setText(null); setTool('pen'); } }} />
      <button className="lm-icon-host lm-tool-button" type="submit" aria-label="Text übernehmen"><ToolIcon name="check" /></button>
      <small className="lm-presentify-text-size">{text.fontSize} px · Ecke ziehen</small>
      <button type="button" className="lm-presentify-text-resize" role="slider" aria-label="Textgröße ändern" aria-valuemin={TEXT_SIZE_LIMITS.min} aria-valuemax={TEXT_SIZE_LIMITS.max} aria-valuenow={text.fontSize} aria-valuetext={`${text.fontSize} Pixel`} title="Ziehen oder Pfeiltasten verwenden" onPointerDown={startTextResize} onPointerMove={moveTextResize} onPointerUp={(e) => endTextResize(e)} onPointerCancel={(e) => endTextResize(e, true)} onLostPointerCapture={() => { textResizeRef.current = null; }} onKeyDown={keyTextResize}><ToolIcon name="resize" /></button>
    </form>}</>}
    {selectedText && <button type="button" className="lm-presentify-selection-resize" role="slider" aria-label="Ausgewählten Text vergrößern oder verkleinern" aria-valuemin={TEXT_SIZE_LIMITS.min} aria-valuemax={TEXT_SIZE_LIMITS.max} aria-valuenow={textFontSize(selectedText)} aria-valuetext={`${textFontSize(selectedText)} Pixel`} title="Textgröße ändern: ziehen oder Pfeiltasten verwenden" style={{ left: Math.max(8, Math.min(size.w - 44, selectedTextBounds.x + selectedTextBounds.w - 18)), top: Math.max(8, Math.min(size.h - 44, selectedTextBounds.y + selectedTextBounds.h - 18)) }} onPointerDown={startSelectedTextResize} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture} onKeyDown={keySelectedTextResize}><ToolIcon name="resize" /></button>}
    {state.spotlight && <div className="lm-presentify-spotlight" style={{ background: `radial-gradient(circle ${settings.cursorSize}px at ${point.x}px ${point.y}px, transparent 95%, rgba(0,0,0,${settings.spotlightOpacity}) 100%)` }} />}
    {state.zoom && <><canvas ref={lensRef} className={`lm-presentify-lens${state.fullZoom ? ' is-full' : ''}`} style={state.fullZoom ? {} : { left: Math.min(Math.max(0, point.x - lensSize / 2), size.w - lensSize), top: Math.min(Math.max(0, point.y - lensSize / 2), size.h - lensSize), width: lensSize, height: lensSize }} /><div className="lm-presentify-capture-label">{captureMode === 'live' ? 'LIVE' : 'STANDBILD'} · {settings.zoomLevel.toFixed(1)}×</div></>}
    {state.halo && <div className={`lm-presentify-halo is-${settings.cursorShape}`} style={{ left: point.x, top: point.y, width: settings.cursorSize, height: settings.cursorSize, borderColor: settings.cursorColor, background: `${settings.cursorColor}20` }} />}
    {maskMode !== 'off' && <RevealMasks mode={maskMode === 'edit' && !state.interact ? 'edit' : 'interact'} masks={masks} setMasks={setMasks} viewport={size} />}
    {clicks.map((c) => <div key={c.id} className={`lm-presentify-click${c.right ? ' is-right' : ''}`} style={{ left: c.x, top: c.y, borderColor: c.right ? '#ff426a' : settings.cursorColor }} />)}
    {!active && <button type="button" className="lm-presentify-launch lm-icon-host" aria-label={t('presentify.open')} title="Presentify · Ctrl+A" onClick={() => { setState((s) => ({ ...s, annotate: true })); setControls(true); setCollapsed(false); }}><ToolIcon name="pen" /></button>}
    {active && (!controls || collapsed) && <button type="button" className="lm-presentify-launch lm-icon-host" aria-label="Werkzeugleiste anzeigen" onClick={() => { setControls(true); setCollapsed(false); }}><ToolIcon name="pen" /></button>}
    {active && controls && !collapsed && <section className="lm-presentify-toolbar" aria-label="Presentify Werkzeugleiste" style={{ '--presentify-ink': settings.colors[colorIndex], left: position.x, top: position.y, maxHeight: `calc(100dvh - ${position.y + (size.w < 600 ? 88 : 8)}px)` }}>
      <header><button type="button" className="lm-presentify-drag" aria-label="Werkzeugleiste verschieben" title="Ziehen oder Pfeiltasten verwenden" onKeyDown={(e) => { const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]; if (delta) { e.preventDefault(); setPosition((p) => ({ x: Math.max(8, Math.min(Math.max(8, size.w - Math.min(720, size.w - 16)), p.x + delta[0])), y: Math.max(8, Math.min(size.h - 80, p.y + delta[1])) })); } }} onPointerDown={(e) => { const start = { x: e.clientX - position.x, y: e.clientY - position.y }; const node = e.currentTarget; node.setPointerCapture(e.pointerId); node.onpointermove = (ev) => setPosition({ x: Math.max(8, Math.min(Math.max(8, size.w - Math.min(720, size.w - 16)), ev.clientX - start.x)), y: Math.max(8, Math.min(size.h - 80, ev.clientY - start.y)) }); node.onpointerup = () => { node.onpointermove = null; }; }}><ToolIcon name="grip" /> <span className="lm-presentify-brand"><strong>Präsentieren</strong><small>{state.interact ? 'App bedienen' : state.annotate ? 'Zeichnen' : 'Präsentationsmodus'}</small></span></button>{button('Einklappen', () => setCollapsed(true), undefined, <ToolIcon name="collapse" />)}{button('Präsentationswerkzeug schließen', close, undefined, <ToolIcon name="close" />)}</header>
      <div className="lm-presentify-row lm-presentify-tools">
        {['pen', 'arrow', 'connect', 'rectangle', 'ellipse', 'text', 'line', 'eraser', 'select'].map((name) => { const label = TOOLS[name]; return <button type="button" className="lm-icon-host" key={name} aria-label={label} title={name === 'connect' ? 'Textfelder und Formen durch Ziehen verbinden' : label} aria-pressed={tool === name && state.annotate && !state.interact} onClick={() => { setTool(name); setState((v) => ({ ...v, annotate: true, interact: false })); if (name === 'connect') setNotice('Vom Rand eines Textfelds oder einer Form zu einem anderen Element ziehen.'); }}><ToolIcon name={name} />{badge(name)}</button>; })}
        {button('Interagieren', () => setState((v) => ({ ...v, interact: !v.interact })), state.interact, <ToolIcon name="hand" />)}
      </div>
      <div className="lm-presentify-row lm-presentify-palette">
        <div className="lm-presentify-colors">{settings.colors.map((color, i) => <button key={i} type="button" aria-label={`Farbe ${i + 1}`} aria-pressed={colorIndex === i && !gradient && !randomColors} onClick={() => { setColorIndex(i); setGradient(false); setRandomColors(false); }}><span className="lm-presentify-swatch" style={{ background: color }} />{badge(`color${i + 1}`)}</button>)}{button('Zufallsfarben', () => actionRef.current('randomColors'), randomColors, <><ToolIcon name="colors" />{badge('randomColors')}</>)}</div>
        {toolButton('highlighter', 'Textmarker', 'highlighter', tool === 'highlighter')}
        <label>Stärke <input aria-label="Linienstärke" type="range" min="1" max="9" value={settings.width} onChange={(e) => updateSettings({ width: +e.target.value })} /></label>
      </div>
      <div className="lm-presentify-row lm-presentify-actions">
        {toolButton('whiteboard', 'Whiteboard', 'board', state.whiteboard)}
        {toolButton('halo', 'Cursor hervorheben', 'halo', state.halo)}
        {toolButton('spotlight', 'Spotlight', 'spotlight', state.spotlight)}
        {button('Abdecken und Aufdecken', () => { if (maskMode !== 'off') { setMasks([]); setMaskMode('off'); } else setMaskMode('edit'); }, maskMode !== 'off', captioned('mask', 'Abdecken'))}
        {button('Dokumentenkamera', () => { if (!cameraOpen) setState((value) => ({ ...value, whiteboard: false })); setCameraOpen((value) => !value); }, cameraOpen, captioned('camera', 'Kamera'))}
        {toolButton('zoom', 'Lupe', 'zoom', state.zoom, busy)}
        {toolButton('undo', 'Rückgängig', 'undo', undefined, !history.past.length)}
        {toolButton('redo', 'Wiederholen', 'redo', undefined, !history.future.length)}
        {selected.length > 0 && button('Auswahl gruppieren (Cmd+G)', () => actionRef.current('group'), undefined, captioned('group', 'Gruppieren'))}
        {selected.length > 0 && button('Gruppierung aufheben (Cmd+Shift+G)', () => actionRef.current('ungroup'), undefined, captioned('ungroup', 'Aufheben'))}
        {selectedConnectors.length > 0 && button('Verbindung lösen', () => actionRef.current('disconnect'), undefined, captioned('disconnect', 'Lösen'))}
        {button(selected.length ? 'Auswahl löschen' : 'Alle Annotationen löschen', deleteItems, undefined, <><ToolIcon name="trash" />{badge('clear')}</>)}
        {toolButton('save', 'PNG speichern', 'image', undefined, busy)}
        {button('Einstellungen', () => setPanel((v) => v === 'settings' ? null : 'settings'), panel === 'settings', <ToolIcon name="settings" />)}
        {button('Shortcuts und Hilfe', () => setPanel((v) => v === 'help' ? null : 'help'), panel === 'help', <><ToolIcon name="help" />{badge('help')}</>)}
      </div>
      {maskMode !== 'off' && <div className="lm-presentify-row lm-reveal-controls"><span>{state.interact ? 'App bedienen · Abdeckungen bleiben sichtbar' : maskMode === 'edit' ? 'Ziehen: abdecken · Abdeckung ziehen: verschieben · Klicken: aufdecken' : 'Abdeckungen sind gesperrt'}</span>{button(maskMode === 'edit' ? 'Abdeckungen sperren' : 'Abdeckungen bearbeiten', () => setMaskMode((value) => value === 'edit' ? 'locked' : 'edit'), undefined, maskMode === 'edit' ? <><ToolIcon name="lock" />Sperren</> : <><ToolIcon name="edit" />Bearbeiten</>)}{button('Abdeckung mittig hinzufügen', () => setMasks((items) => [...items, { id: crypto.randomUUID(), x: Math.max(0, (size.w - 300) / 2), y: Math.max(0, (size.h - 170) / 2), w: Math.min(300, size.w), h: Math.min(170, size.h) }]), undefined, <><ToolIcon name="plus" />Hinzufügen</>)}{button('Letzte Abdeckung aufdecken', () => setMasks((items) => items.slice(0, -1)), undefined, <><ToolIcon name="eye" />Letzte aufdecken</>, !masks.length)}{button('Alle Abdeckungen aufdecken', () => setMasks([]), undefined, <><ToolIcon name="mask" />Alle aufdecken</>, !masks.length)}</div>}
      {state.zoom && <div className="lm-presentify-row">{button('Zoom verringern', () => actionRef.current('zoomOut'), undefined, <ToolIcon name="minus" />)}{button('Zoom erhöhen', () => actionRef.current('zoomIn'), undefined, <ToolIcon name="plus" />)}{button('Vollbild-Zoom', () => actionRef.current('fullZoom'), state.fullZoom, <ToolIcon name="expand" />)}{captureMode === 'snapshot' && button('Standbild aktualisieren', () => void startZoom(true), undefined, <ToolIcon name="refresh" />, busy)}</div>}
      <footer>{button(fullscreen ? 'Vollbild beenden' : 'Ansicht im Vollbild', () => void toggleFullscreen(), fullscreen, <><ToolIcon name={fullscreen ? 'shrink' : 'expand'} />{fullscreen ? 'Vollbild beenden' : 'Ansicht im Vollbild'}</>)}{button('Zeichnungen als PNG', () => void savePng(), undefined, <><ToolIcon name="image" />Zeichnungen als PNG</>, busy)}</footer>
      <div className="lm-presentify-mode-hint">{modifiers.fn || state.interact ? 'App bedienen · Klicks & Scrollen frei' : 'Leertaste halten, um die App zu bedienen'}</div>
    </section>}
    {active && notice && <div className="lm-presentify-notice" role="status"><span>{notice}</span><button type="button" aria-label="Hinweis schließen" className="lm-icon-host" onClick={() => setNotice('')}><ToolIcon name="close" /></button></div>}
    {panel && <section className="lm-presentify-panel" role="dialog" aria-modal="false" aria-label={panel === 'help' ? 'Presentify Hilfe' : 'Presentify Einstellungen'}><header><h2>{panel === 'help' ? 'Shortcuts & Bedienung' : 'Einstellungen'}</h2>{button('Panel schließen', () => { setPanel(null); setRecording(null); }, undefined, <ToolIcon name="close" />)}</header>
      {panel === 'settings' && <div className="lm-presentify-options"><label>Deckkraft <input aria-label="Deckkraft" type="range" min=".1" max="1" step=".05" value={tool === 'highlighter' ? settings.highlighterOpacity : settings.opacity} onChange={(e) => updateSettings({ [tool === 'highlighter' ? 'highlighterOpacity' : 'opacity']: +e.target.value })} /></label><label><input type="checkbox" checked={settings.fill} onChange={(e) => updateSettings({ fill: e.target.checked })} /> Formen füllen</label>{button('Farbverlauf', () => actionRef.current('gradient'), gradient, <><ToolIcon name="colors" />&nbsp;Farbverlauf</>)}{button('Zeichnen', () => setState((v) => ({ ...v, annotate: !v.annotate })), state.annotate, <><ToolIcon name="pen" />&nbsp;Zeichnen</>)}<label><input type="checkbox" checked={settings.autoErase} onChange={(e) => updateSettings({ autoErase: e.target.checked })} /> Automatisch ausblenden</label><label>Dauer in Sekunden <input aria-label="Ausblenddauer" type="number" min="1" max="60" value={settings.eraseSeconds} onChange={(e) => updateSettings({ eraseSeconds: Math.max(1, Math.min(60, +e.target.value)) })} /></label><label><input type="checkbox" checked={settings.touch} onChange={(e) => updateSettings({ touch: e.target.checked })} /> Mit Touch zeichnen</label><label><input type="checkbox" checked={settings.clicks} onChange={(e) => updateSettings({ clicks: e.target.checked })} /> Klickanimationen</label><label>Cursorform <select value={settings.cursorShape} onChange={(e) => updateSettings({ cursorShape: e.target.value })}><option value="ring">Ring</option><option value="squircle">Abgerundetes Quadrat</option><option value="rhombus">Raute</option></select></label><label>Cursorgröße <input aria-label="Cursorgröße" type="number" min="30" max="500" value={settings.cursorSize} onChange={(e) => updateSettings({ cursorSize: Math.max(30, Math.min(500, +e.target.value)) })} /></label><label>Zoomstufe <input aria-label="Zoomstufe" type="number" min="1.2" max="8" step=".2" value={settings.zoomLevel} onChange={(e) => updateSettings({ zoomLevel: Math.max(1.2, Math.min(8, +e.target.value)) })} /></label><label>Spotlight-Abdunklung <input aria-label="Spotlight-Abdunklung" type="range" min=".2" max=".9" step=".05" value={settings.spotlightOpacity} onChange={(e) => updateSettings({ spotlightOpacity: +e.target.value })} /></label><label>Whiteboard <select aria-label="Whiteboard-Hintergrund" value={settings.whiteboardTheme} onChange={(e) => updateSettings({ whiteboardTheme: e.target.value })}><option value="light">Hell</option><option value="dark">Dunkel</option></select></label><label><input type="checkbox" checked={settings.grid} onChange={(e) => updateSettings({ grid: e.target.checked })} /> Whiteboard-Raster</label><label>Cursorfarbe <input type="color" value={settings.cursorColor} onChange={(e) => updateSettings({ cursorColor: e.target.value })} /></label><div className="lm-presentify-row">{settings.colors.map((color, i) => <label key={i}>{i + 1}<input aria-label={`Lieblingsfarbe ${i + 1}`} type="color" value={color} onChange={(e) => updateSettings({ colors: settings.colors.map((c, index) => index === i ? e.target.value : c) })} /></label>)}</div></div>}
      <p>Shift: gerade Linie, Quadrat, Kreis · Alt: transparente Füllung · Ctrl: Auto-Ausblendung umkehren · Cmd gedrückt: Auswahl · Cmd+G: markierte Elemente gruppieren · Cmd+Shift+G: Gruppierung aufheben · Leertaste halten: App bedienen · Escape: Texteingabe, Dialog, Lupe, Präsentation schließen.</p><p>Browser-/Systemshortcuts und PDF-/Fremd-Iframes können Tasten abfangen. „Interagieren“ ist der zuverlässige sichtbare Durchgriff. Ctrl/Cmd+S bleibt der App vorbehalten. Native Medien-Vollbilder und geschützte Inhalte werden nicht unterstützt.</p>
      <div className="lm-presentify-shortcuts">{Object.entries(settings.shortcuts).map(([name, chord]) => <div key={name}><span>{ACTION_NAMES[name] || (name.startsWith('color') ? `Lieblingsfarbe ${name.slice(5)}` : `Linienstärke ${name.slice(5)}`)}</span><button type="button" aria-label={`Shortcut ${name}`} onClick={() => { if (panel === 'settings') setRecording(name); }} disabled={panel !== 'settings'}>{recording === name ? 'Tasten drücken …' : chord || '—'}</button></div>)}</div>
      {panel === 'settings' && <>{button('Original-Shortcuts wiederherstellen', () => { const result = resetPresentifyShortcuts(localStorage, userKey); if (result.error) { setNotice(result.error); return; } window.dispatchEvent(new Event(SHORTCUTS_CHANGED)); setRecording(null); })}<small>Klicken und Tastenkombination drücken. Backspace entfernt die Belegung. Einstellungen bleiben nur lokal für diesen Benutzer.</small></>}
    </section>}
  </div>;
}
