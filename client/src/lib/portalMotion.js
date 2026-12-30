// Bewegungen der Portal-Objekte als Abweichung von der Ruhestellung im Modell:
// move und turn werden addiert, scale multipliziert. Winkel in Bogenmass.
const TAU = Math.PI * 2;
const clamp = (x) => Math.min(Math.max(x, 0), 1);
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const bump = (x) => Math.sin(clamp(x) * Math.PI);
const HIDDEN = 0.001;

export const GESTURE_SECONDS = 1.3;

/**
 * gesture: 0..1 Fortschritt der einmaligen Geste (0 und 1 sind Ruhe)
 * hover:   0..1 wie stark das Objekt gerade angesprochen ist
 * time:    Sekunden fuer das sanfte Schweben
 * dark:    0 Sonne ... 1 Mond
 */
const POSES = {
  informatik: ({ gesture, hover, time }) => {
    const code = (delay, x) => ({
      move: [x * 0.15 * hover, 0.08 * hover + 0.32 * bump((gesture - delay) / 0.7) + 0.025 * Math.sin(time * 1.7 + delay * 9), 0.12 * hover],
      turn: [0, TAU * smooth((gesture - delay) / 0.7), 0],
    });
    return {
      Informatik_Deckel: { turn: [0.3 * bump(gesture / 0.6) - 0.08 * hover, 0, 0] },
      Informatik_Code_L: code(0, -1),
      Informatik_Code_M: code(0.12, 0),
      Informatik_Code_R: code(0.24, 1),
    };
  },
  spanisch: ({ gesture, hover, time }) => {
    const bubble = (delay, amount) => {
      const t = clamp((gesture - delay) / (1 - delay));
      const wobble = Math.sin(t * TAU * 2) * (1 - t);
      return {
        move: [0, 0.10 * hover + 0.03 * Math.sin(time * 1.5 + delay * 8), 0.12 * hover],
        turn: [0, 0, amount * wobble],
        scale: 1 + 0.07 * hover + 0.12 * bump(t * 1.6),
      };
    };
    return {
      Spanisch_Seite: { turn: [0, 0, (Math.PI - 0.6) * smooth(hover)] },
      Spanisch_Hola: bubble(0, 0.16),
      Spanisch_Frage: bubble(0.18, -0.24),
    };
  },
  sport: ({ gesture }) => {
    const high = gesture < 0.62;
    const hop = high ? bump(gesture / 0.62) : bump((gesture - 0.62) / 0.38);
    const landing = Math.max(0, 1 - Math.abs(gesture - 0.62) / 0.06);
    return {
      Sport_Ball: { move: [0, (high ? 0.72 : 0.24) * hop, 0], turn: [TAU * smooth(gesture), 0, 0], squash: 0.14 * landing },
      Sport_Huetchen: { turn: [0, 0, 0.24 * Math.sin(clamp((gesture - 0.6) / 0.4) * TAU * 2) * (1 - gesture)] },
    };
  },
  logo: ({ gesture, hover, time }) => ({
    Logo_Nadel: { move: [0, 0.34 * bump(gesture) + 0.05 * hover * (1 + Math.sin(time * 3)), 0], turn: [0, TAU * smooth(gesture), 0] },
    Logo_Karte: { stretch: 1 - 0.28 * bump(gesture / 0.7) },
  }),
  thema: ({ gesture, hover, dark, time }) => ({
    Thema_Sonne: { turn: [0, 0, -Math.PI * smooth(dark) - (Math.PI / 4) * smooth(gesture) - 0.1 * hover * Math.sin(time * 2)], scale: Math.max(smooth(1 - dark * 2), HIDDEN) },
    Thema_Mond: { turn: [0, 0, 1.6 * (1 - smooth(dark)) + 0.3 * bump(gesture)], scale: Math.max(smooth(dark * 2 - 1), HIDDEN) },
  }),
};

export const portalPose = (model, state) => POSES[model](state);
