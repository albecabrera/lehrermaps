import { EXTERNAL_APP_RAIL_LAUNCHERS } from '../constants/appLaunchers.js';

const BUILT_IN = new Set(EXTERNAL_APP_RAIL_LAUNCHERS.map((app) => app.id));
const BY_HOST = {
  'codi.link': 'codi',
  'kahoot.it': 'kahoot-play',
  'create.kahoot.it': 'kahoot',
  'inf-tools.de': 'inf-tools',
  'xlogo.inf.ethz.ch': 'xlogo',
  'mathe-tafel.de': 'mathe-tafel',
};

/** Welches gezeichnete Symbol zu einer App gehoert; null heisst Anfangsbuchstaben. */
export function appIconKey(app) {
  if (!app.custom) return BUILT_IN.has(app.id) ? app.id : null;
  let host = '';
  try { host = new URL(app.url).hostname.replace(/^www\./, ''); } catch { return null; }
  // Greenfoot und BlueJ liegen unter derselben Adresse, nur der Name trennt sie.
  if (host === 'w9k.de') {
    if (/greenfoot/i.test(app.name)) return 'greenfoot';
    if (/blue?j/i.test(app.name)) return 'bluej';
    return null;
  }
  return Object.hasOwn(BY_HOST, host) ? BY_HOST[host] : null;
}
