// Bewegungen der 3D-Modelle, identisch mit design/blender/koffer_muellkorb.py.
// Alle Zeiten in Sekunden, alle Winkel in Bogenmass.
const phase = (t, start, end) => Math.min(Math.max((t - start) / (end - start), 0), 1);
const easeOut = (x) => 1 - (1 - x) ** 3;
const easeBack = (x, amount = 1.4) => 1 + (amount + 1) * (x - 1) ** 3 + amount * (x - 1) ** 2;
const mix = (a, b, x) => a + (b - a) * x;

const HIDDEN = 0.001;
const PAPER_START = [0, 2.35, 0.1];
const PAPER_REST = [0.02, 0.88, 0.12];
const hiddenPaper = { position: PAPER_REST, rotation: [0, 0, 0], scale: HIDDEN };

export const OPEN_SECONDS = { koffer: 1.4, muellkorb: 0.42 };
export const PLAYBACK_SECONDS = { koffer: 1.4, muellkorb: 1.5 };

// Der Satz bleibt lesbar stehen, bevor er zerknuellt in den Muellkorb faellt.
// Muss zur Verzoegerung von lm-reflection-crumple in ReflectionModel.css passen.
export const TRASH_THROW_DELAY = 2900;
export const PRESENTATION_DURATION = {
  koffer: 2600,
  muellkorb: TRASH_THROW_DELAY + PLAYBACK_SECONDS.muellkorb * 1000 + 50,
};

function kofferPose(t) {
  const swing = Math.max(t - 0.1, 0);
  return {
    Koffer_Schnalle_L: { rotation: [2 * easeBack(phase(t, 0, 0.28)), 0, 0] },
    Koffer_Schnalle_R: { rotation: [2 * easeBack(phase(t, 0.06, 0.34)), 0, 0] },
    Koffer_Deckel: { rotation: [-1.83 * easeBack(phase(t, 0.2, 0.85), 0.9), 0, 0] },
    Koffer_Anhaenger: { rotation: [0, 0, -0.22 * Math.sin(swing * 13) * Math.exp(-swing * 3.2) * (1 - phase(t, 1.1, 1.4))] },
  };
}

function binOpenPose(t) {
  return {
    Muellkorb_Pedal: { rotation: [0.22 * easeOut(phase(t, 0, 0.12)), 0, 0] },
    Muellkorb_Deckel: { rotation: [-1.75 * easeBack(phase(t, 0.05, 0.42), 1), 0, 0] },
    Muellkorb_Papier: hiddenPaper,
  };
}

function binThrowPose(t) {
  if (t <= 0) return binOpenPose(0);
  const press = easeOut(phase(t, 0, 0.12)) - easeOut(phase(t, 0.92, 1.08));
  let lid = t < 0.98 ? easeBack(phase(t, 0.05, 0.42), 1) : 1 - phase(t, 0.98, 1.24) ** 2;
  if (t > 1.24) lid = 0.05 * Math.abs(Math.sin((t - 1.24) * Math.PI / 0.13)) * (1 - phase(t, 1.24, 1.5));
  const fall = phase(t, 0.38, 0.86) ** 2;
  return {
    Muellkorb_Pedal: { rotation: [0.22 * press, 0, 0] },
    Muellkorb_Deckel: { rotation: [-1.75 * lid, 0, 0] },
    Muellkorb_Papier: {
      position: PAPER_START.map((value, axis) => mix(value, PAPER_REST[axis], fall)),
      rotation: [4.2 * (1 - fall), 0, -2.6 * (1 - fall)],
      scale: Math.max(easeBack(phase(t, 0.08, 0.34)), HIDDEN),
    },
  };
}

/** Stellung beim Oeffnen (t = 0 geschlossen, OPEN_SECONDS offen). */
export const openPose = (model, t) => (model === 'koffer' ? kofferPose(t) : binOpenPose(t));
/** Stellung waehrend der Praesentation. */
export const playbackPose = (model, t) => (model === 'koffer' ? kofferPose(Math.max(t, 0)) : binThrowPose(t));
