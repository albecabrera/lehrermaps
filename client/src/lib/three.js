// Maestro liefert three.js bereits aus; dieselbe URL teilt sich den Cache.
// Fehlt die Datei, bleiben ueberall die gerenderten Standbilder stehen.
const THREE_URL = '/maestro/assets/three.js?v=1';

export const loadThree = () => import(/* @vite-ignore */ THREE_URL);

/** Weiches Studiolicht fuer spiegelnde Materialien. */
export function studioEnvironment(T, renderer) {
  const generator = new T.PMREMGenerator(renderer);
  const room = new T.RoomEnvironment();
  const environment = generator.fromScene(room, 0.04);
  room.dispose();
  generator.dispose();
  return environment;
}

export function sunLight(T, shadowSize = 1024) {
  const sun = new T.DirectionalLight('#fff1dc', 1.9);
  sun.position.set(-3.2, 5, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 12 });
  return sun;
}

export function disposeModel(root) {
  root.traverse((object) => {
    object.geometry?.dispose();
    object.material?.normalMap?.dispose();
    object.material?.dispose();
  });
}
