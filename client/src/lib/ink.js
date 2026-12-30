/**
 * Fach- und Statusfarben als Schriftfarbe. Hell bleibt der Ton unveraendert,
 * im Dunkelmodus hellt --c-ink-share ihn auf, damit er lesbar bleibt.
 */
export const ink = (color) => `color-mix(in srgb, ${color} var(--c-ink-share), #fff)`;
