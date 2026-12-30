import { isEditingTarget } from './themeShortcut.js';

export const SIDEBAR_SECTIONS = [
  { id: 'schule', name: 'Schule', color: '#64748b', icon: 'school' },
  { id: 'mathematik', name: 'Mathematik', color: '#2563eb', icon: 'calculator' },
  { id: 'informatik', name: 'Informatik', color: '#6366f1', icon: 'code' },
  { id: 'spanisch', name: 'Spanisch', color: '#d97706', icon: 'language' },
  { id: 'sport', name: 'Sport', color: '#059669', icon: 'sport' },
];
const validSection = value => SIDEBAR_SECTIONS.some(section => section.id === value);
export function normalizeSidebarSectionOrder(order) {
  const known = new Set(SIDEBAR_SECTIONS.map(section => section.id));
  const unique = [...new Set(Array.isArray(order) ? order.filter(id => known.has(id)) : [])];
  return [...unique, ...SIDEBAR_SECTIONS.map(section => section.id).filter(id => !unique.includes(id))];
}
export function reorderSidebarSections(order, source, target, placement = 'before') {
  const current = normalizeSidebarSectionOrder(order);
  if (!current.includes(source) || !current.includes(target) || source === target || !['before', 'after'].includes(placement)) return current;
  const next = current.filter(id => id !== source);
  const targetIndex = next.indexOf(target) + (placement === 'after' ? 1 : 0);
  next.splice(targetIndex, 0, source);
  return next;
}
const validKey = key => typeof key === 'string' && /^(?:custom:)?[a-zA-Z0-9_-]{1,80}$/.test(key);
const normalize = value => Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).filter(([key, section]) => validKey(key) && validSection(section)));
export function defaultSection(app) {
  if (['click-and-teach-5-6', 'click-and-teach-7-8', 'click-and-teach-9-10', 'excalidraw'].includes(app.id)) return 'informatik';
  try { if (new URL(app.url || app.href).hostname === 'codi.link') return 'informatik'; } catch { /* Built-in IDs need no URL. */ }
  return ['vamos-1', 'vamos-2', 'quizlet', 'linguacode'].includes(app.id) ? 'spanisch' : 'schule';
}
export function groupSidebarApps(apps, placements) {
  const groups = Object.fromEntries(SIDEBAR_SECTIONS.map(section => [section.id, []]));
  for (const app of apps) if (app) groups[validSection(placements[app.id]) ? placements[app.id] : defaultSection(app)].push(app);
  return groups;
}

// Per-app overrides preserve unrelated changes from other devices. Defaults are
// derived, never uploaded as a stale snapshot by a newly opened device.
export class SidebarPlacementsSync {
  constructor({ account, storage, load, put, onChange = () => {} }) {
    Object.assign(this, { storage, load, put, onChange });
    this.key = `lm_sidebar_placements_v1:${account}`;
    let cached; try { cached = JSON.parse(storage?.getItem(this.key) || 'null'); } catch { /* Storage is optional. */ }
    this.placements = normalize(cached?.placements);
    this.pending = new Map(Object.entries(normalize(cached?.pending)));
    this.active = true; this.running = false;
  }
  persist() { try { this.storage?.setItem(this.key, JSON.stringify({ placements: this.placements, pending: Object.fromEntries(this.pending) })); } catch { /* In-memory sync still works. */ } }
  publish(status) { if (this.active) this.onChange({ placements: this.placements, status }); }
  move(key, section) {
    if (!this.active || !validKey(key) || !validSection(section)) return false;
    this.pending.set(key, section); this.placements = { ...this.placements, [key]: section };
    this.persist(); this.publish('pending'); this.refresh(); return true;
  }
  async refresh() {
    if (!this.active) return;
    if (this.running) { this.again = true; return; }
    this.running = true;
    try {
      do {
        this.again = false;
        for (const [key, section] of [...this.pending]) {
          if (!this.active) return;
          await this.put(key, section);
          if (!this.active) return;
          if (this.pending.get(key) === section) this.pending.delete(key);
          this.persist();
        }
        const remote = normalize(await this.load());
        if (!this.active) return;
        this.placements = { ...remote, ...Object.fromEntries(this.pending) };
        this.persist(); this.publish(this.pending.size ? 'pending' : 'saved');
      } while (this.again && this.active);
    } catch { this.publish(this.pending.size ? 'pending' : 'unavailable'); }
    finally { this.running = false; }
  }
  start() { this.publish(this.pending.size ? 'pending' : 'loading'); return this.refresh(); }
  stop() { this.active = false; }
}

export function toggleSidebarSection(expanded, section) {
  if (!validSection(section)) return expanded;
  const next = new Set(expanded);
  if (next.has(section)) next.delete(section); else next.add(section);
  return next;
}
export function isExpandAllSidebarShortcut(event) {
  return Boolean(event?.metaKey && event.altKey && !event.ctrlKey && !event.shiftKey && !event.isComposing
    && (event.key?.toLowerCase() === 't' || event.code === 'KeyT') && !isEditingTarget(event.target));
}

export function toggleAllSidebarSections(expanded) {
  return SIDEBAR_SECTIONS.every(section => expanded.has(section.id))
    ? new Set()
    : new Set(SIDEBAR_SECTIONS.map(section => section.id));
}
