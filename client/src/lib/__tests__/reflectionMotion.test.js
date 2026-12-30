import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPEN_SECONDS, PLAYBACK_SECONDS, PRESENTATION_DURATION, TRASH_THROW_DELAY, openPose, playbackPose } from '../reflectionMotion.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test('both models start closed and end open', () => {
  for (const [model, lid, angle] of [['koffer', 'Koffer_Deckel', -1.83], ['muellkorb', 'Muellkorb_Deckel', -1.75]]) {
    near(openPose(model, 0)[lid].rotation[0], 0);
    near(openPose(model, OPEN_SECONDS[model])[lid].rotation[0], angle);
  }
});

test('the bin stays shut while the sentence is read and shuts again after the throw', () => {
  const before = playbackPose('muellkorb', -1);
  near(before.Muellkorb_Deckel.rotation[0], 0);
  assert.ok(before.Muellkorb_Papier.scale < 0.01);
  const after = playbackPose('muellkorb', PLAYBACK_SECONDS.muellkorb);
  near(after.Muellkorb_Deckel.rotation[0], 0);
  near(after.Muellkorb_Papier.position[1], 0.88);
});

test('the lid is open while the paper passes the rim', () => {
  for (let t = 0; t <= 1.5; t += 0.01) {
    const { Muellkorb_Deckel: lid, Muellkorb_Papier: paper } = playbackPose('muellkorb', t);
    if (paper.scale > 0.05 && paper.position[1] > 1.1) assert.ok(lid.rotation[0] < -0.2 || paper.position[1] > 1.9, `t=${t}`);
  }
});

test('controls unlock after the animation, and CSS shares the throw delay', () => {
  for (const model of ['koffer', 'muellkorb']) assert.ok(PRESENTATION_DURATION[model] >= PLAYBACK_SECONDS[model] * 1000);
  const css = readFileSync(new URL('../../components/ReflectionModel.css', import.meta.url), 'utf8');
  assert.ok(css.includes(`lm-reflection-crumple 320ms ${TRASH_THROW_DELAY}ms`));
});
