import test from 'node:test';
import assert from 'node:assert/strict';
import { websiteTarget, openWebsite, handleWebsiteClick, WEBSITE_OPEN_EVENT } from '../websiteNavigation.js';

const base = 'https://lehrermaps.example/';
test('web apps open internally; blocked frames, logins and insecure HTTP open externally', () => {
  for (const url of ['https://excalidraw.com/', 'https://www.taskcards.de/', 'https://esg.webuntis.com/WebUntis/', 'https://miro.com/app/board/x/', 'https://example.org/resource']) {
    assert.equal(websiteTarget(url, base).mode, 'internal');
  }
  for (const url of ['https://www.click-and-teach.de/Player/id/1280', 'https://anton.app/', 'https://bridge.klett.de/DUA-1/', 'https://quizlet.com/de', 'https://www.notion.so/page', 'https://app.notion.com/page', 'https://create.kahoot.it/', 'https://accounts.google.com/login', 'https://login.microsoftonline.com/common', 'http://example.org/']) {
    assert.equal(websiteTarget(url, base).mode, 'external');
  }
  assert.equal(websiteTarget('https://click-and-teach.de.evil.example/', base).mode, 'internal');
  for (const url of ['https://www.click-and-teach.de./Player/id/1280', 'https://accounts.google.com./login']) {
    assert.equal(websiteTarget(url, base).mode, 'external', 'DNS absolute hostnames retain the external exception');
  }
});
test('unsafe schemes, credentials and invalid URLs never open; native handlers stay native', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///etc/passwd', 'https://user:pass@example.org', 'https://', '']) {
    assert.equal(websiteTarget(url, base).mode, 'blocked', url);
  }
  for (const url of ['onenote:https://example.org', 'idoceo://', 'mailto:teacher@example.org', 'tel:+49123']) {
    assert.equal(websiteTarget(url, base).mode, 'native');
  }
  assert.equal(websiteTarget('/api/files/1/view', base).mode, 'local');
  assert.equal(websiteTarget('#today', base).mode, 'local');
});
test('imperative opening dispatches internal requests without a popup and rejects invalid input without effects', () => {
  const events = [], popups = [];
  const windowRef = { location: { href: base }, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } }, dispatchEvent: e => events.push(e), open: (...args) => popups.push(args) };
  openWebsite('https://example.org/', 'Material', windowRef);
  assert.equal(events[0].type, WEBSITE_OPEN_EVENT);
  assert.equal(events[0].detail.name, 'Material');
  assert.equal(popups.length, 0);
  openWebsite('https://www.click-and-teach.de/', 'Book', windowRef);
  assert.deepEqual(popups, [['https://www.click-and-teach.de/', '_blank', 'noopener,noreferrer']]);
  for (const url of ['javascript:alert(1)', 'data:text/html,test', 'https://user:pass@example.org', 'https://', '']) {
    assert.equal(openWebsite(url, '', windowRef), 'blocked');
    assert.equal(events.length, 1); assert.equal(popups.length, 1);
    assert.equal(windowRef.location.href, base);
  }
  assert.equal(openWebsite('/api/files/1/view', '', windowRef), 'local');
  assert.deepEqual(popups[1], [`${base}api/files/1/view`, '_blank', 'noopener,noreferrer']);
  assert.equal(openWebsite('idoceo://', '', windowRef), 'native');
  assert.equal(windowRef.location.href, 'idoceo://');
  assert.equal(events.length, 1); assert.equal(popups.length, 2);
});
test('shared anchor routing covers saved HTML and portals, preserving explicit fallbacks, downloads, modifiers and local routes', () => {
  let opened = 0, prevented = 0;
  const anchor = { href: 'https://example.org/', textContent: 'Saved note link', hasAttribute: () => false, closest: () => null };
  const event = { button: 0, target: { closest: () => anchor }, preventDefault: () => prevented++ };
  const route = e => handleWebsiteClick(e, () => opened++, base);
  route(event); assert.equal(opened, 1); assert.equal(prevented, 1);
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) route({ ...event, ...extra });
  for (const attribute of ['download', 'data-open-external']) route({ ...event, target: { closest: () => ({ ...anchor, hasAttribute: name => name === attribute }) } });
  route({ ...event, target: { closest: () => ({ ...anchor, href: `${base}#today` }) } });
  assert.equal(opened, 1); assert.equal(prevented, 1);
  route({ ...event, target: { closest: () => ({ ...anchor, href: 'javascript:alert(1)' }) } });
  assert.equal(opened, 1); assert.equal(prevented, 2);
});
