import informatikUrl from '../assets/portal3d/informatik.glb?url';
import spanischUrl from '../assets/portal3d/spanisch.glb?url';
import sportUrl from '../assets/portal3d/sport.glb?url';
import logoUrl from '../assets/portal3d/logo.glb?url';
import themaUrl from '../assets/portal3d/thema.glb?url';
import { portalPose } from './portalMotion';
import { canHover, startModelStage } from './modelStage';

// Kameras wie in design/blender/portal.py, damit Standbild und 3D deckungsgleich sind.
const MODELS = {
  informatik: { url: informatikUrl, target: [0, 0.62, -0.05], distance: 5.2, height: 2.5, shadow: true },
  spanisch: { url: spanischUrl, target: [0, 0.86, 0], distance: 5.2, height: 2.5, shadow: true },
  sport: { url: sportUrl, target: [0, 0.42, -0.05], distance: 5.2, height: 2.5, shadow: true },
  logo: { url: logoUrl, target: [0, 0.78, 0], distance: 5, height: 2 },
  thema: { url: themaUrl, target: [0, 1, 0], distance: 4.6, height: 1.6 },
};

/** Willkommensportal: Flaeche ueber dem ganzen Fenster, mit Begruessung und Schweben. */
export const startPortalStage = (portal, { dark, onLive }) => startModelStage(portal, {
  models: MODELS,
  pose: portalPose,
  trigger: 'button, .welcome-portal-brand',
  className: 'welcome-portal-stage',
  size: () => [window.innerWidth, window.innerHeight],
  dark,
  greet: true,
  floating: canHover(),                    // Touchgeraete zeichnen nur bei Bedarf
  onLive,
});
