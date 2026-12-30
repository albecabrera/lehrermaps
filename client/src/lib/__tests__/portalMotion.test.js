import test from 'node:test';
import assert from 'node:assert/strict';
import { portalPose } from '../portalMotion.js';
import { iconPose } from '../iconMotion.js';

const MODELS = [
  ...['informatik', 'spanisch', 'sport', 'logo', 'thema'].map((name) => [portalPose, name]),
  ...['schule', 'mathematik', 'informatik', 'spanisch', 'sport'].map((name) => [iconPose, name]),
];
const state = { gesture: 0, hover: 0, time: 0, dark: 0 };
const wrap = (angle) => Math.abs(Math.sin(angle / 2));

test('a gesture ends exactly where it began, so objects never jump', () => {
  for (const [pose, model] of MODELS) {
    const start = pose(model, state);
    const end = pose(model, { ...state, gesture: 1 });
    for (const [name, a] of Object.entries(start)) {
      const b = end[name];
      (a.move || []).forEach((value, axis) => assert.ok(Math.abs(value - b.move[axis]) < 1e-6, `${name} move ${axis}`));
      // Gleich aussehende Drehungen: Sonne alle 45 Grad, Plus alle 90 Grad.
      const symmetry = { Thema_Sonne: 8, Mathe_Plus: 4 }[name] || 1;
      (a.turn || []).forEach((value, axis) => assert.ok(wrap((value - b.turn[axis]) * symmetry) < 1e-6, `${name} turn ${axis}`));
      assert.ok(Math.abs((a.scale ?? 1) - (b.scale ?? 1)) < 1e-6, `${name} scale`);
    }
  }
});

test('the ball never sinks into the pitch', () => {
  for (let gesture = 0; gesture <= 1; gesture += 0.01) {
    assert.ok(portalPose('sport', { ...state, gesture }).Sport_Ball.move[1] >= -1e-9);
  }
});

test('sun and moon swap completely', () => {
  const light = portalPose('thema', state);
  const dark = portalPose('thema', { ...state, dark: 1 });
  assert.ok(light.Thema_Sonne.scale === 1 && light.Thema_Mond.scale < 0.01);
  assert.ok(dark.Thema_Mond.scale === 1 && dark.Thema_Sonne.scale < 0.01);
});
