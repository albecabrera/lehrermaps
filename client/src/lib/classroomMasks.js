export const MIN_MASK_SIZE = 20;
export function maskFromDrag(start, end, viewport) {
  const clamp = (value, max) => Math.max(0, Math.min(max, value));
  const x1 = clamp(Math.min(start.x, end.x), viewport.w);
  const x2 = clamp(Math.max(start.x, end.x), viewport.w);
  const y1 = clamp(Math.min(start.y, end.y), viewport.h);
  const y2 = clamp(Math.max(start.y, end.y), viewport.h);
  if (x2 - x1 < MIN_MASK_SIZE || y2 - y1 < MIN_MASK_SIZE) return null;
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
export function moveMask(mask, dx, dy, viewport) {
  return { ...mask, x: Math.max(0, Math.min(viewport.w - mask.w, mask.x + dx)), y: Math.max(0, Math.min(viewport.h - mask.h, mask.y + dy)) };
}
