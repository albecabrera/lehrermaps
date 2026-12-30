#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const requireClient = createRequire(new URL('../client/package.json', import.meta.url));
const requireServer = createRequire(new URL('../server/package.json', import.meta.url));
const { chromium } = requireClient('playwright');
const express = requireServer('express');
const jwt = requireServer('jsonwebtoken');
const directory = mkdtempSync(path.join(tmpdir(), 'sidebar-sync-e2e-'));
process.env.SQLITE_PATH = path.join(directory, 'test.sqlite');
const { initSchema, default: pool } = await import('../server/db.js');
await initSchema();
const { default: router } = await import('../server/routes/appPreferences.js');
const api = express(); api.use(express.json()); api.use('/api', router);
const { createServer } = await import('../client/node_modules/vite/dist/node/index.js');
const entry = `import React from 'react'; import {createRoot} from 'react-dom/client'; import App from '/src/pages/App.jsx'; import {LangProvider} from '/src/contexts/LangContext.jsx'; import {ThemeProvider} from '/src/contexts/ThemeContext.jsx'; import '/src/index.css'; createRoot(document.getElementById('root')).render(<LangProvider><ThemeProvider><App userKey="1" initialSubjectId={new URLSearchParams(location.search).get('subject') || 'informatik'} onLogout={()=>{}} /></ThemeProvider></LangProvider>);`;
api.get('/api/folders', (req,res)=>res.json([{id:101,subject:'informatik',group_name:'Klasse 6',name:'Dokumente Test',parent_id:null,sort_order:0}]));
api.use('/api', (req,res)=>res.json([]));

const server = await createServer({ root: fileURLToPath(new URL('../client/', import.meta.url)), configFile: false, server: { host: '127.0.0.1', port: 0 }, esbuild: { jsx: 'automatic' }, plugins: [{
  name: 'sidebar-sync-harness',
  configureServer(vite) {
    vite.middlewares.use(api);
    vite.middlewares.use(async (req, res, next) => {
      if (req.url === '/__sidebar.jsx') { const result = await vite.transformRequest('/__virtual-sidebar.jsx'); res.setHeader('Content-Type','application/javascript'); res.end(result.code); }
      else if (req.url === '/__sidebar' || req.url.startsWith('/__sidebar?')) { res.setHeader('Content-Type','text/html'); res.end('<html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><div id="lm-workspace-portals"></div><script type="module" src="/__sidebar.jsx"></script></html>'); }
      else next();
    });
  },
  resolveId(id) { if (id === '/__virtual-sidebar.jsx') return id; },
  load(id) { if (id === '/__virtual-sidebar.jsx') return entry; },
}] });
let browser; const debugPages=[]; const debugErrors=[];
const showOnlySection = async (cards, name) => {
 for (const section of ['Schule','Mathematik','Informatik','Spanisch','Sport']) {
  const button=cards.getByRole('button',{name:section,exact:true});
  if ((await button.getAttribute('aria-expanded')==='true') !== (section===name)) await button.click();
 }
};

const screenshots = '/tmp/lehrermaps-premium-focus'; mkdirSync(screenshots, { recursive:true });
try {
 await server.listen(); const origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 const token=jwt.sign({role:'lehrer',id:1},process.env.JWT_SECRET||'dev_secret');
 browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const workspaceContext = await browser.newContext({viewport:{width:1440,height:900}});
 await workspaceContext.addInitScript(token=>localStorage.setItem('lm_token',token),token);
 const workspace=await workspaceContext.newPage();
 await workspace.goto(`${origin}/__sidebar?subject=workspace`);
 await workspace.locator('.lm-folder-overview h1').waitFor();
 assert.doesNotMatch(await workspace.locator('body').innerText(), /subject\.workspace/i, 'internal workspace sentinel must not surface as an untranslated label');
 assert.equal(await workspace.getByRole('heading',{name:'Arbeitsbereich',exact:true}).count(),1,'workspace fallback uses its display name');
 await workspace.getByRole('button',{name:'Sidebar einklappen',exact:true}).click();
 await workspace.getByRole('button',{name:'Sidebar ausklappen',exact:true}).click();
 await workspace.locator('.lm-sidebar').getByRole('button',{name:'Informatik',exact:true}).click();
 await workspace.getByRole('heading',{name:'Informatik',level:1,exact:true}).waitFor();
 await workspaceContext.close();
 console.log('PASS: workspace label absent, fallback display name and sidebar controls/real-subject selection preserved.');
 if (process.argv.includes('--reorder-only')) {
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addInitScript(token=>{localStorage.setItem('lm_token',token);localStorage.setItem('lm_custom_sidebar_apps',JSON.stringify([{id:'math-order-test',name:'Test App',url:'https://example.com/'}]));},token);
  const page=await context.newPage();debugPages.push(page);await page.goto(`${origin}/__sidebar`);
  const cards=page.locator('.lm-focus-desktop .lm-focus-cards');
  await cards.getByRole('button',{name:'Mathematik',exact:true}).waitFor();
  const math=cards.getByRole('button',{name:'Mathematik',exact:true});
  const sport=cards.getByRole('button',{name:'Sport',exact:true});
  const order=()=>cards.locator('.lm-focus-card').evaluateAll(nodes=>nodes.map(node=>node.querySelector('.lm-focus-heading button > span:nth-child(2)').textContent));
  await math.dragTo(sport.locator('xpath=ancestor::section[contains(@class,"lm-focus-card")]'),{targetPosition:{x:35,y:48},force:true});
  assert.deepEqual(await order(),['Schule','Informatik','Spanisch','Sport','Mathematik'],'drag-and-drop moves Mathematics to the bottom');
  await page.reload();await cards.getByRole('button',{name:'Mathematik',exact:true}).waitFor();
  assert.deepEqual(await order(),['Schule','Informatik','Spanisch','Sport','Mathematik'],'custom order survives reload');
  await context.close();console.log('PASS: section drag-and-drop reorders Mathematics to the bottom and persists after reload.');
 } else if (!process.argv.includes('--workspace-only')) {
 const errors=[]; const pages=[]; const contexts=[];
 for(const width of [1440,1024,768,390]) {
  const context=await browser.newContext({viewport:{width,height:1000},hasTouch:width<1100,colorScheme:width===768?'dark':'light',reducedMotion:width===768?'reduce':'no-preference'});contexts.push(context);
  await context.addInitScript(({token,width})=>{localStorage.setItem('lm_token',token);localStorage.setItem('lm_theme',width===768?'dark':'light');localStorage.setItem('lm_custom_sidebar_apps',JSON.stringify([{id:'legacy-codi',name:'codi.link',url:'https://codi.link/'}]));},{token,width});
  const page=await context.newPage();pages.push(page);debugPages.push(page);page.on('pageerror',e=>{errors.push(e.message);debugErrors.push(e.message);});await page.goto(`${origin}/__sidebar`);
  if(width===390) {
   await page.getByRole('button',{name:'Menü öffnen',exact:true}).click();
   await page.getByRole('button',{name:'App-Leiste einblenden',exact:true}).click();
   await page.getByRole('button',{name:'Informatik Apps öffnen',exact:true}).click();
  }
  const cards=width===390?page.locator('.lm-focus-cards:visible'):page.locator('.lm-focus-desktop .lm-focus-cards');
  await cards.getByRole('button',{name:'codi.link',exact:true}).waitFor();
  assert.equal(await cards.locator('.lm-focus-card').count(),5);
  const mathematics = cards.getByRole('button', { name: 'Mathematik', exact: true });
  await mathematics.waitFor();
  assert.equal(await mathematics.locator('[data-model="mathematik"] img').evaluate(async img => { await img.decode(); return img.naturalWidth > 0 ? 1 : 0; }), 1, 'Mathematics has its calculator icon');
  await showOnlySection(cards, 'Mathematik');
  await cards.getByRole('button', { name: 'App zu Mathematik hinzufügen', exact: true }).waitFor();
  await showOnlySection(cards, 'Informatik');
  assert.equal(await cards.getByRole('link').first().evaluate(el=>getComputedStyle(el).textDecorationLine),'none','navigation links do not inherit document underlines');
  assert.ok((await cards.getByRole('button',{name:'Optionen für codi.link'}).boundingBox()).width>=44,'touch target width');
  assert.equal(await cards.locator('.lm-focus-panel:visible').count(),1);
  assert.deepEqual(await cards.locator('.lm-focus-panel:visible .lm-focus-app-name').allTextContents(),['click & teach 5/6','click & teach 7/8','click & teach 9/10','Excalidraw','codi.link']);
  const informatik=cards.locator('.lm-focus-heading button').filter({hasText:'Informatik'});
  await informatik.click();assert.equal(await cards.locator('.lm-focus-panel:visible').count(),0,'same section click closes it');
  await informatik.click();
  const sport=cards.locator('.lm-focus-heading button').filter({hasText:'Sport'});await sport.focus();await sport.press('Enter');
  assert.equal(await cards.locator('.lm-focus-panel:visible').count(),2,'opening another section preserves Informatik');
  await sport.press('Enter');assert.equal(await sport.getAttribute('aria-expanded'),'false');
  await page.keyboard.press('Meta+Alt+t');assert.equal(await cards.locator('.lm-focus-panel:visible').count(),5,'Cmd Option T expands all');
  await page.keyboard.press('Meta+Alt+t');assert.equal(await cards.locator('.lm-focus-panel:visible').count(),0,'second shortcut closes all');
  await page.keyboard.press('Meta+Alt+t');assert.equal(await cards.locator('.lm-focus-panel:visible').count(),5,'third shortcut reopens all');
  await showOnlySection(cards,'Informatik');
  await page.evaluate(()=>{const input=document.createElement('input');input.id='shortcut-editing';document.body.append(input);input.focus();});
  await page.keyboard.press('Meta+Alt+t');assert.equal(await cards.locator('.lm-focus-panel:visible').count(),1,'typing does not expand sections');
  await page.evaluate(()=>{document.getElementById('shortcut-editing').remove();const editor=document.createElement('div');editor.id='shortcut-editing';editor.contentEditable='true';document.body.append(editor);editor.focus();});
  await page.keyboard.press('Meta+Alt+t');assert.equal(await cards.locator('.lm-focus-panel:visible').count(),1,'contenteditable is protected');
  await page.evaluate(()=>{document.getElementById('shortcut-editing').remove();const dialog=document.createElement('div');dialog.id='shortcut-modal';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');document.body.append(dialog);});
  await page.keyboard.press('Meta+Alt+t');assert.equal(await cards.locator('.lm-focus-panel:visible').count(),1,'modal keeps shortcut isolated');
  await page.evaluate(()=>document.getElementById('shortcut-modal').remove());
  if(width===390){await page.keyboard.press('Escape');assert.equal(await cards.count(),0);await page.keyboard.press('Meta+Alt+t');await cards.waitFor();assert.equal(await cards.locator('.lm-focus-panel:visible').count(),5,'phone shortcut opens drawer and all sections');await showOnlySection(cards,'Informatik');}
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'no horizontal overflow');
  const rail=page.locator('.lm-focus-rail');if(width===390)assert.equal(Math.round((await rail.boundingBox()).width),58);
  if(width===1440) {
   await page.locator('.lm-sidebar').getByText('Dokumente Test',{exact:true}).click();
   await page.getByRole('heading',{name:'Dokumente Test',exact:true}).waitFor();
  }
  await page.screenshot({path:`${screenshots}/focus-${width}.png`,fullPage:true});
 }
 const [mac,ipad,tablet,phone]=pages;
 const macCards=mac.locator('.lm-focus-desktop .lm-focus-cards');
 const mathHeading=macCards.getByRole('button',{name:'Mathematik',exact:true});
 const sportHeading=macCards.getByRole('button',{name:'Sport',exact:true});
 await mathHeading.dragTo(sportHeading.locator('xpath=ancestor::section[contains(@class,"lm-focus-card")]'),{targetPosition:{x:35,y:48},force:true});
 const sectionOrder=()=>macCards.locator('.lm-focus-card').evaluateAll(nodes=>nodes.map(node=>node.querySelector('.lm-focus-heading button > span:nth-child(2)').textContent));
 assert.deepEqual(await sectionOrder(),['Schule','Informatik','Spanisch','Sport','Mathematik'],'section drag-and-drop reorders categories');
 await mac.reload();
 await mac.locator('.lm-focus-desktop .lm-focus-cards').getByRole('button',{name:'Mathematik',exact:true}).waitFor();
 assert.deepEqual(await sectionOrder(),['Schule','Informatik','Spanisch','Sport','Mathematik'],'section order persists after reload');
 await macCards.getByRole('button',{name:'Optionen für codi.link',exact:true}).click();
 await macCards.getByLabel('Bereich für codi.link',{exact:true}).selectOption('mathematik');
 await showOnlySection(macCards,'Mathematik');
 await macCards.getByRole('button',{name:'codi.link',exact:true}).waitFor();
 await mac.reload();
 await mac.locator('.lm-focus-desktop .lm-focus-cards').getByRole('button',{name:'Mathematik',exact:true}).waitFor();
 await showOnlySection(macCards,'Mathematik');
 await macCards.getByRole('button',{name:'codi.link',exact:true}).waitFor();
 await macCards.getByRole('button',{name:'Optionen für codi.link',exact:true}).click();
 await macCards.getByLabel('Bereich für codi.link',{exact:true}).selectOption('sport');
 for(const page of [ipad,tablet,phone]) {
  if(page!==tablet) await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  const cards=page.locator(page===phone?'.lm-drawer .lm-focus-cards':'.lm-focus-desktop .lm-focus-cards');
  await showOnlySection(cards,'Sport');
  await cards.getByRole('button',{name:'codi.link',exact:true}).waitFor({timeout:20000});
 }
 await contexts[0].setOffline(true);
 await showOnlySection(macCards,'Sport');await macCards.getByRole('button',{name:'Optionen für codi.link',exact:true}).click();await macCards.getByLabel('Bereich für codi.link',{exact:true}).selectOption('spanisch');
 await contexts[0].setOffline(false);await mac.evaluate(()=>window.dispatchEvent(new Event('online')));
 await ipad.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await showOnlySection(ipad.locator('.lm-focus-desktop .lm-focus-cards'),'Spanisch');await ipad.getByRole('button',{name:'codi.link',exact:true}).waitFor();
 await showOnlySection(macCards,'Spanisch');
 await macCards.getByRole('button',{name:'Optionen für codi.link',exact:true}).click();await macCards.getByLabel('Bereich für codi.link',{exact:true}).selectOption('informatik');
 await showOnlySection(macCards,'Informatik');
 await macCards.getByRole('button',{name:'Optionen für codi.link',exact:true}).click();await macCards.getByRole('button',{name:'↑ Nach oben',exact:true}).click();
 assert.deepEqual((await macCards.locator('.lm-focus-panel:visible .lm-focus-app-name').allTextContents()).slice(-2),['codi.link','Excalidraw']);
 await mac.reload();await mac.locator('.lm-focus-desktop').getByRole('button',{name:'codi.link',exact:true}).waitFor();assert.deepEqual((await mac.locator('.lm-focus-desktop .lm-focus-panel:visible .lm-focus-app-name').allTextContents()).slice(-2),['codi.link','Excalidraw']);
 let prompt=0;mac.on('dialog',dialog=>dialog.accept(++prompt===1?'https://example.com/':'Neue Sport-App'));
 await showOnlySection(mac.locator('.lm-focus-desktop .lm-focus-cards'),'Sport');await mac.locator('.lm-focus-desktop').getByRole('button',{name:'App zu Sport hinzufügen'}).click();await mac.getByRole('button',{name:'Neue Sport-App',exact:true}).waitFor();
 await phone.evaluate(()=>window.dispatchEvent(new Event('focus')));await phone.keyboard.press('Meta+Alt+t');await showOnlySection(phone.locator('.lm-focus-cards:visible').last(),'Sport');await phone.getByRole('button',{name:'Neue Sport-App',exact:true}).waitFor();
 const external=mac.locator('.lm-focus-desktop');await showOnlySection(external.locator('.lm-focus-cards'),'Informatik');assert.equal(await external.getByRole('link',{name:'click & teach 5/6 öffnen (öffnet extern)',exact:true}).getAttribute('href'),'https://www.click-and-teach.de/Player/id/1280/page/8');
 assert.deepEqual(errors,[],'no runtime errors');console.log(`PASS: Premium Focus App shell, 4 widths, independent toggles/Cmd-Option-T/editing-modal guards/phone shortcut, dark/reduced motion, document navigation, migration, placement sync, offline retry, reorder/reload, section-specific addition; screenshots ${screenshots}`);
}
} catch(error) {console.log('DEBUG errors',debugErrors);for(const page of debugPages){console.log((await page.locator('body').innerText()).slice(0,5000));await page.screenshot({path: screenshots+'/failure.png'});}throw error;} finally {await browser?.close();await server.close();pool.end();rmSync(directory,{recursive:true,force:true});}
