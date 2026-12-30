import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('visible app rail exposes add action and saved web apps', async () => {
  const source = await readFile(new URL('../../pages/App.jsx', import.meta.url), 'utf8');
  const rail = source.slice(source.indexOf('function DesktopAppRail('), source.indexOf('function PleskTerminalPanel('));
  assert.match(rail, /onClick=\{onAddCustomApp\} aria-label="URL oder App hinzufügen"/);
  assert.match(rail, /fontSize: 28 \}\}>\+<\/span>/);
  assert.match(rail, /customApps\.map/);
  assert.match(rail, /onClick=\{\(\) => onOpenCustomApp\(app\)\}/);
  assert.match(source, /<DesktopAppRail customApps=\{customApps\} onAddCustomApp=\{addCustomApp\} onOpenCustomApp=\{setActiveCustomApp\}/);
});

test('app rail uses mouse drag targets, not visible reorder arrows', async () => {
  const source = await readFile(new URL('../../pages/App.jsx', import.meta.url), 'utf8');
  const rail = source.slice(source.indexOf('function DesktopAppRail('), source.indexOf('function PleskTerminalPanel('));
  assert.doesNotMatch(rail, /lm-app-rail-reorder|shiftApp/);
  assert.match(rail, /onDragStart/);
  assert.match(rail, /onDrop/);
  assert.match(rail, /rect.height \/ 2/);
});
