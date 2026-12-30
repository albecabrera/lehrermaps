import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSection, groupSidebarApps, SidebarPlacementsSync } from '../sidebarSections.js';
const storage = () => { const values = new Map(); return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) }; };
const settle = () => new Promise(resolve => setTimeout(resolve, 5));
test('approved defaults and explicit placements preserve each category order', () => {
  assert.equal(defaultSection({id:'click-and-teach-7-8'}), 'informatik');
  assert.equal(defaultSection({id:'quizlet'}), 'spanisch');
  assert.equal(defaultSection({id:'custom:one',url:'https://codi.link/'}), 'informatik');
  assert.equal(defaultSection({id:'custom:two',url:'https://not-codi.link/'}), 'schule');
  const apps = [{id:'excalidraw'}, {id:'quizlet'}, {id:'ucs'}];
  const grouped = groupSidebarApps(apps, {excalidraw:'sport'});
  assert.deepEqual(grouped.sport, [apps[0]]); assert.deepEqual(grouped.spanisch, [apps[1]]); assert.deepEqual(grouped.schule, [apps[2]]);
});
test('placements share per-item edits, retain offline queue and isolate accounts', async () => {
  const remote = {}; let offline = false;
  const api = { load: async()=>({...remote}), put: async(key,section)=>{if(offline)throw Error('offline');remote[key]=section;} };
  const local=storage(); const first=new SidebarPlacementsSync({account:'one',storage:local,...api});
  const second=new SidebarPlacementsSync({account:'one',storage:storage(),...api});
  await first.start(); await second.start(); first.move('excalidraw','sport'); await settle(); second.move('quizlet','informatik'); await settle(); await first.refresh();
  assert.deepEqual(first.placements, {excalidraw:'sport',quizlet:'informatik'});
  offline=true; first.move('excalidraw','schule'); await settle(); first.stop();
  offline=false; const restored=new SidebarPlacementsSync({account:'one',storage:local,...api}); await restored.start(); assert.equal(remote.excalidraw,'schule');
  const other=new SidebarPlacementsSync({account:'two',storage:local,load:async()=>({}),put:async()=>{}}); await other.start(); assert.deepEqual(other.placements,{});
  assert.equal(restored.move('excalidraw','invalid'),false);
});
test('an in-flight response cannot erase a newer category or publish after stop',async()=>{
 let release; let remote={}; const gate=new Promise(resolve=>release=resolve); let count=0;
 const sync=new SidebarPlacementsSync({account:'one',storage:storage(),load:async()=>({...remote}),put:async(key,section)=>{await gate;remote[key]=section;},onChange:()=>count++});
 await sync.start(); sync.move('excalidraw','sport'); sync.move('excalidraw','spanisch'); release(); await settle(); assert.equal(sync.placements.excalidraw,'spanisch'); assert.equal(remote.excalidraw,'spanisch');
 sync.stop(); const before=count; await sync.refresh(); assert.equal(count,before);
});

test('section headers toggle independently, including closing the last section', async () => {
 const { toggleSidebarSection } = await import('../sidebarSections.js');
 let expanded = new Set(['informatik']);
 expanded = toggleSidebarSection(expanded, 'sport'); assert.deepEqual([...expanded], ['informatik', 'sport']);
 expanded = toggleSidebarSection(expanded, 'informatik'); assert.deepEqual([...expanded], ['sport']);
 expanded = toggleSidebarSection(expanded, 'sport'); assert.equal(expanded.size, 0);
 assert.equal(toggleSidebarSection(expanded, 'invalid'), expanded);
});
test('Cmd Option T opens all with the macOS physical-key fallback, never in editable contexts', async () => {
 const { isExpandAllSidebarShortcut } = await import('../sidebarSections.js');
 const event = { key: 't', code: 'KeyT', metaKey: true, altKey: true, target: { closest: () => null } };
 assert.equal(isExpandAllSidebarShortcut(event), true);
 assert.equal(isExpandAllSidebarShortcut({ ...event, key: '†' }), true);
 for (const variant of [{ctrlKey:true},{shiftKey:true},{metaKey:false},{altKey:false},{key:'s',code:'KeyS'},{isComposing:true},{target:{isContentEditable:true}},{target:{closest:()=>({})}}]) assert.equal(isExpandAllSidebarShortcut({...event,...variant}),false);
});
test('toggle-all opens partial/empty sets, closes all, then reopens without mutating state', async () => {
 const { toggleAllSidebarSections } = await import('../sidebarSections.js');
 const partial = new Set(['informatik']);
 const all = toggleAllSidebarSections(partial);
 assert.deepEqual([...all], ['schule','mathematik','informatik','spanisch','sport']);
 assert.deepEqual([...partial], ['informatik']);
 const closed = toggleAllSidebarSections(all); assert.equal(closed.size, 0);
 assert.deepEqual([...toggleAllSidebarSections(closed)], [...all]);
 const incomplete = new Set(all); incomplete.delete('sport');
 assert.deepEqual([...toggleAllSidebarSections(incomplete)], [...all]);
});

test('sidebar section order supports moving sections, normalization, and invalid drops', async () => {
 const { normalizeSidebarSectionOrder, reorderSidebarSections } = await import('../sidebarSections.js');
 const defaults = ['schule','mathematik','informatik','spanisch','sport'];
 assert.deepEqual(normalizeSidebarSectionOrder(['sport','schule','sport','invalid']), ['sport','schule','mathematik','informatik','spanisch']);
 assert.deepEqual(reorderSidebarSections(defaults,'mathematik','sport','after'), ['schule','informatik','spanisch','sport','mathematik']);
 assert.deepEqual(reorderSidebarSections(defaults,'schule','schule','before'), defaults);
 assert.deepEqual(reorderSidebarSections(defaults,'unknown','sport','before'), defaults);
});

test('Mathematics is an equal section for grouping, expansion and persisted placements', async () => {
 const { SIDEBAR_SECTIONS, toggleSidebarSection } = await import('../sidebarSections.js');
 assert.equal(SIDEBAR_SECTIONS.find(section => section.id === 'mathematik')?.name, 'Mathematik');
 const app = { id: 'custom:math' };
 assert.deepEqual(groupSidebarApps([app], { [app.id]: 'mathematik' }).mathematik, [app]);
 assert.deepEqual([...toggleSidebarSection(new Set(), 'mathematik')], ['mathematik']);
 const remote = {}; const local = storage();
 const api = { load: async () => ({ ...remote }), put: async (key, section) => { remote[key] = section; } };
 const sync = new SidebarPlacementsSync({ account: 'math', storage: local, ...api });
 await sync.start(); assert.equal(sync.move(app.id, 'mathematik'), true); await settle(); sync.stop();
 const restored = new SidebarPlacementsSync({ account: 'math', storage: local, ...api });
 await restored.start(); assert.deepEqual(restored.placements, { [app.id]: 'mathematik' }); restored.stop();
});
