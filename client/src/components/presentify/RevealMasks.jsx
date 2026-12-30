import { useRef, useState } from 'react';
import { maskFromDrag, moveMask } from '../../lib/classroomMasks';

export default function RevealMasks({ mode, masks, setMasks, viewport }) {
  const gesture = useRef(null);
  const [draft, setDraft] = useState(null);
  const editing = mode === 'edit';
  function down(event) {
    if (!editing || event.button !== 0) return;
    const id = event.target.closest?.('[data-mask-id]')?.dataset.maskId;
    gesture.current = id ? { id, x: event.clientX, y: event.clientY, original: masks.find((mask) => mask.id === id), moved: false } : { start: { x: event.clientX, y: event.clientY } };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
  function move(event) {
    const current = gesture.current;
    if (!current) return;
    if (current.id) {
      const dx = event.clientX - current.x, dy = event.clientY - current.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) current.moved = true;
      if (current.moved) setMasks((items) => items.map((mask) => mask.id === current.id ? moveMask(current.original, dx, dy, viewport) : mask));
    } else setDraft(maskFromDrag(current.start, { x: event.clientX, y: event.clientY }, viewport));
  }
  function up(event) {
    const current = gesture.current;
    if (!current) return;
    if (current.id && !current.moved) setMasks((items) => items.filter((mask) => mask.id !== current.id));
    if (current.start) {
      const mask = maskFromDrag(current.start, { x: event.clientX, y: event.clientY }, viewport);
      if (mask) setMasks((items) => [...items, { ...mask, id: crypto.randomUUID() }]);
    }
    gesture.current = null; setDraft(null);
  }
  function keyMask(event, mask) {
    if (!editing || mask.id === 'draft') return;
    if (event.key === 'Delete' || event.key === 'Backspace' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault(); event.stopPropagation();
      setMasks((items) => items.filter((item) => item.id !== mask.id));
    } else {
      const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
      if (!delta) return;
      event.preventDefault(); event.stopPropagation();
      setMasks((items) => items.map((item) => item.id === mask.id ? moveMask(item, ...delta, viewport) : item));
    }
  }
  return <div className={`lm-reveal-layer${editing ? ' is-editing' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { gesture.current = null; setDraft(null); }} aria-label={editing ? 'Abdeckungen erstellen und verschieben' : undefined}>
    {[...masks, ...(draft ? [{ ...draft, id: 'draft' }] : [])].map((mask) => <div key={mask.id} data-mask-id={mask.id} className="lm-reveal-mask" role={editing && mask.id !== 'draft' ? 'button' : undefined} tabIndex={editing && mask.id !== 'draft' ? 0 : undefined} aria-label={editing && mask.id !== 'draft' ? 'Abdeckung: Pfeiltasten verschieben, Eingabe aufdecken' : undefined} onKeyDown={(event) => keyMask(event, mask)} style={{ left: mask.x, top: mask.y, width: mask.w, height: mask.h }} title={editing ? 'Ziehen zum Verschieben, klicken zum Aufdecken' : undefined} />)}
  </div>;
}
