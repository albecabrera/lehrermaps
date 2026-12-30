#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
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
const entry = `import React from 'react'; import {createRoot} from 'react-dom/client'; import {useSidebarApps} from '/src/hooks/useSidebarApps.js';
function Harness(){const {apps,add,remove,status}=useSidebarApps('1');return <main><button onClick={()=>add({id:crypto.randomUUID(),name:'New app',url:'https://example.com/'})}>Add app</button><div data-status>{status}</div><ul>{apps.map(app=><li key={app.id}>{app.name}<button onClick={()=>remove(app.id)}>Remove {app.name}</button></li>)}</ul></main>};createRoot(document.getElementById('root')).render(<Harness/>);`;
const server = await createServer({ root: fileURLToPath(new URL('../client/', import.meta.url)), configFile: false, server: { host: '127.0.0.1', port: 0 }, esbuild: { jsx: 'automatic' }, plugins: [{
  name: 'sidebar-sync-harness',
  configureServer(vite) {
    vite.middlewares.use(api);
    vite.middlewares.use(async (req, res, next) => {
      if (req.url === '/__sidebar.jsx') { const result = await vite.transformRequest('/__virtual-sidebar.jsx'); res.setHeader('Content-Type','application/javascript'); res.end(result.code); }
      else if (req.url === '/__sidebar') { res.setHeader('Content-Type','text/html'); res.end('<html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/__sidebar.jsx"></script></html>'); }
      else next();
    });
  },
  resolveId(id) { if (id === '/__virtual-sidebar.jsx') return id; },
  load(id) { if (id === '/__virtual-sidebar.jsx') return entry; },
}] });
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const token = jwt.sign({role:'lehrer',id:1}, process.env.JWT_SECRET || 'dev_secret');
  browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  const contexts = await Promise.all([{width:1440,height:900},{width:1024,height:1366},{width:390,height:844}].map(viewport=>browser.newContext({viewport})));
  const pages = [];
  for (const [index,context] of contexts.entries()) {
    await context.addInitScript(({token,index})=>{localStorage.setItem('lm_token',token);if(index===0&&!localStorage.getItem('lm_custom_sidebar_apps_migrated_to')) localStorage.setItem('lm_custom_sidebar_apps',JSON.stringify([{id:'legacy-codi',name:'Codi',url:'https://codi.link/'}]));},{token,index});
    const page = await context.newPage(); pages.push(page); await page.goto(`${origin}/__sidebar`);
    await page.waitForFunction(()=>document.querySelector('[data-status]')?.textContent==='saved');
    assert.equal(await page.getByRole('button',{name:'Remove Codi',exact:true}).count(),1,'all isolated device contexts see migrated codi.link');
  }
  const [mac,ipad,iphone] = pages;
  await mac.getByRole('button',{name:'Add app',exact:true}).click();
  await mac.waitForFunction(()=>document.querySelector('[data-status]').textContent==='saved');
  await ipad.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await ipad.getByRole('button',{name:'Remove New app',exact:true}).waitFor();
  // Leave iPhone untouched: normal foreground polling must update it as well.
  await iphone.getByRole('button',{name:'Remove New app',exact:true}).waitFor({timeout:20000});
  await ipad.getByRole('button',{name:'Remove Codi',exact:true}).click();
  await ipad.waitForFunction(()=>document.querySelector('[data-status]').textContent==='saved');
  await iphone.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await iphone.waitForFunction(()=>!document.querySelector('ul').textContent.includes('Codi'));
  await contexts[0].setOffline(true);
  await mac.getByRole('button',{name:'Add app',exact:true}).click();
  await mac.waitForFunction(()=>document.querySelector('[data-status]').textContent==='pending');
  await contexts[0].setOffline(false);
  await mac.evaluate(()=>window.dispatchEvent(new Event('online')));
  await mac.waitForFunction(()=>document.querySelector('[data-status]').textContent==='saved');
  await iphone.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await iphone.waitForFunction(()=>document.querySelectorAll('li').length===2);
  await iphone.reload();
  await iphone.waitForFunction(()=>document.querySelector('[data-status]').textContent==='saved');
  assert.equal(await iphone.locator('li').count(),2,'confirmed additions survive reload and deleted legacy app stays absent');
  console.log('PASS: isolated MacBook/iPad/iPhone viewports share migrated apps, additions, polling, foreground refresh, deletion, offline retry and reload.');
} finally { await browser?.close(); await server.close(); pool.end(); rmSync(directory,{recursive:true,force:true}); }
