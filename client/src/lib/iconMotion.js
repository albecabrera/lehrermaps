// Bewegungen der Bereichssymbole; Bedeutung der Felder wie in portalMotion.js.
const TAU = Math.PI * 2;
const clamp = (x) => Math.min(Math.max(x, 0), 1);
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const bump = (x) => Math.sin(clamp(x) * Math.PI);
const sway = (x, turns) => Math.sin(clamp(x) * TAU * turns) * (1 - clamp(x));

const POSES = {
  // Tueren auf, Uhr dreht eine Runde, Fahne flattert.
  schule: ({ gesture, hover }) => ({
    Schule_Tuer_L: { turn: [0, -1.75 * smooth(hover), 0] },
    Schule_Tuer_R: { turn: [0, 1.75 * smooth(hover), 0] },
    Schule_Zeiger: { turn: [0, 0, -TAU * smooth(gesture)] },
    Schule_Fahne: { turn: [0, 0.6 * sway(gesture, 3), 0] },
  }),
  // Tasten werden der Reihe nach gedrueckt, das Plus springt.
  mathematik: ({ gesture, hover }) => ({
    ...Object.fromEntries(Array.from({ length: 9 }, (_, index) => [
      `Mathe_Taste_${index + 1}`,
      { move: [0, 0, -0.075 * bump((gesture - index * 0.08) / 0.3)] },
    ])),
    Mathe_Plus: { move: [0, 0.14 * bump(gesture), 0], turn: [0, 0, (-TAU / 2) * smooth(gesture)], scale: 1 + 0.12 * hover },
  }),
  informatik: ({ gesture, hover }) => {
    const code = (delay, x) => ({
      move: [x * 0.09 * hover, 0.2 * bump((gesture - delay) / 0.7), 0.16 * hover],
      turn: [0, TAU * smooth((gesture - delay) / 0.7), 0],
    });
    return { Info_Code_L: code(0, -1), Info_Code_M: code(0.12, 0), Info_Code_R: code(0.24, 1) };
  },
  spanisch: ({ gesture, hover }) => ({
    Espanol_Enje: { turn: [0, 0, 0.16 * sway(gesture, 2)], scale: 1 + 0.05 * hover },
    Espanol_Frage: { move: [0, 0.16 * bump((gesture - 0.15) / 0.6), 0.1 * hover], turn: [0, 0, -0.3 * sway((gesture - 0.15) / 0.85, 2)], scale: 1 + 0.1 * hover },
  }),
  sport: ({ gesture }) => {
    const high = gesture < 0.62;
    const landing = Math.max(0, 1 - Math.abs(gesture - 0.62) / 0.07);
    return {
      Ballsport_Ball: {
        move: [0, (high ? 0.42 : 0.14) * bump(high ? gesture / 0.62 : (gesture - 0.62) / 0.38), 0],
        turn: [TAU * smooth(gesture), 0, 0],
        squash: 0.12 * landing,
      },
    };
  },
};

export const iconPose = (section, state) => POSES[section](state);
