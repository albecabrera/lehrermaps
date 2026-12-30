const LEGACY_KEY = 'lm_custom_sidebar_apps';
const LEGACY_OWNER_KEY = 'lm_custom_sidebar_apps_migrated_to';
export const SIDEBAR_APPS_REFRESH_MS = 15_000;

export function normalizeSidebarApp(app) {
  try {
    const url = new URL(app.url);
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(app.id) || typeof app.name !== 'string' || !app.name.trim() || app.name.trim().length > 120 || url.protocol !== 'https:' || url.href.length > 2048 || url.username || url.password) return null;
    return { id: app.id, name: app.name.trim(), url: url.href };
  } catch { return null; }
}
const normalizeApps = (apps) => Array.isArray(apps) ? apps.map(normalizeSidebarApp).filter(Boolean) : [];
const read = (storage, key) => { try { return JSON.parse(storage?.getItem(key) || 'null'); } catch { return null; } };

// Only explicit per-ID changes are uploaded. A cached list is never a server
// replacement: empty/stale devices cannot erase somebody else's additions.
export class SidebarAppsSync {
  constructor({ account, storage, load, put, remove, onChange = () => {} }) {
    Object.assign(this, { account, storage, load, put, remove, onChange });
    this.key = `lm_sidebar_apps_v1:${account}`;
    const saved = read(storage, this.key);
    this.apps = normalizeApps(saved?.apps);
    this.pending = new Map();
    for (const operation of Array.isArray(saved?.pending) ? saved.pending : []) {
      if (!operation || typeof operation !== 'object') continue;
      if (operation.deleted && /^[a-zA-Z0-9_-]{1,80}$/.test(operation.id)) this.pending.set(operation.id, { id: operation.id, deleted: true });
      else { const app = normalizeSidebarApp(operation); if (app) this.pending.set(app.id, app); }
    }
    this.active = true;
    this.running = false;
  }
  persist() {
    try { this.storage?.setItem(this.key, JSON.stringify({ apps: this.apps, pending: [...this.pending.values()] })); return true; }
    catch { return false; }
  }
  publish(status) { if (this.active) this.onChange({ apps: this.apps, status }); }
  migrate() {
    // Legacy storage had no account owner. Claim it once, on the first signed-in
    // account after upgrading; never import it into subsequent accounts.
    if (this.storage?.getItem(LEGACY_OWNER_KEY)) return;
    for (const app of normalizeApps(read(this.storage, LEGACY_KEY))) {
      if (!this.pending.has(app.id) && !this.apps.some(item => item.id === app.id)) {
        this.apps.push(app); this.pending.set(app.id, app);
      }
    }
    if (this.persist()) {
      try { this.storage?.setItem(LEGACY_OWNER_KEY, this.account); this.storage?.removeItem(LEGACY_KEY); } catch { /* Retain recoverable legacy data. */ }
    }
  }
  add(value) {
    const app = normalizeSidebarApp(value);
    if (!app) return false;
    this.apps = [...this.apps.filter(item => item.id !== app.id), app];
    this.pending.set(app.id, app);
    this.persist(); this.publish('pending'); this.refresh();
    return true;
  }
  delete(id) {
    this.apps = this.apps.filter(app => app.id !== id);
    this.pending.set(id, { id, deleted: true });
    this.persist(); this.publish('pending'); this.refresh();
  }
  async refresh() {
    if (!this.active) return;
    if (this.running) { this.again = true; return; }
    this.running = true;
    try {
      do {
        this.again = false;
        for (const operation of [...this.pending.values()]) {
          if (!this.active) return;
          this.publish('pending');
          if (operation.deleted) await this.remove(operation.id);
          else await this.put(operation);
          if (!this.active) return;
          if (this.pending.get(operation.id) === operation) this.pending.delete(operation.id);
          this.persist();
        }
        const remote = normalizeApps(await this.load());
        if (!this.active) return;
        const apps = new Map(remote.map(app => [app.id, app]));
        for (const operation of this.pending.values()) {
          if (operation.deleted) apps.delete(operation.id);
          else apps.set(operation.id, operation);
        }
        this.apps = [...apps.values()];
        this.persist(); this.publish(this.pending.size ? 'pending' : 'saved');
      } while (this.again && this.active);
    } catch { this.publish(this.pending.size ? 'pending' : 'unavailable'); }
    finally { this.running = false; }
  }
  start() {
    try { this.migrate(); } catch { /* Storage may be unavailable. */ }
    this.publish(this.pending.size ? 'pending' : 'loading');
    return this.refresh();
  }
  stop() { this.active = false; }
}
