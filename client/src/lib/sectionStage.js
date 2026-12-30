import schuleUrl from '../assets/icons3d/icon-schule.glb?url';
import mathematikUrl from '../assets/icons3d/icon-mathematik.glb?url';
import informatikUrl from '../assets/icons3d/icon-informatik.glb?url';
import spanischUrl from '../assets/icons3d/icon-spanisch.glb?url';
import sportUrl from '../assets/icons3d/icon-sport.glb?url';
import { iconPose } from './iconMotion';
import { startModelStage } from './modelStage';

// Kameras wie in design/blender/icons.py.
const MODELS = {
  schule: { url: schuleUrl, target: [0, 0.98, 0], distance: 5.3, height: 2.3 },
  mathematik: { url: mathematikUrl, target: [0.12, 1.12, 0], distance: 5.1, height: 1.9 },
  informatik: { url: informatikUrl, target: [0, 0.98, 0], distance: 4.9, height: 1.9 },
  spanisch: { url: spanischUrl, target: [0.12, 1.02, 0], distance: 5, height: 1.9 },
  sport: { url: sportUrl, target: [0, 1, 0], distance: 4.6, height: 1.9 },
};

export const startSectionStage = (container, onLive) => startModelStage(container, {
  models: MODELS,
  pose: iconPose,
  trigger: '.lm-focus-heading > button',
  className: 'lm-section-stage',
  // Nur so hoch wie noetig: Die Flaeche scrollt mit und endet unter dem letzten Symbol.
  size: () => {
    const top = container.getBoundingClientRect().top - container.scrollTop;
    const icons = [...container.querySelectorAll('[data-model]')];
    return [container.clientWidth, Math.ceil(Math.max(0, ...icons.map((icon) => icon.getBoundingClientRect().bottom - top)) + 8)];
  },
  onLive,
});
