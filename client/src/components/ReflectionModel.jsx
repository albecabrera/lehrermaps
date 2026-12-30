import { useEffect, useRef, useState } from 'react';
import { loadReflectionStage } from '../lib/reflectionStage';
import { TRASH_THROW_DELAY } from '../lib/reflectionMotion';
import kofferClosed from '../assets/reflexion/koffer-zu.webp';
import kofferOpen from '../assets/reflexion/koffer-auf.webp';
import muellkorbClosed from '../assets/reflexion/muellkorb-zu.webp';
import muellkorbOpen from '../assets/reflexion/muellkorb-auf.webp';
import './ReflectionModel.css';

const POSTERS = {
  koffer: { closed: kofferClosed, open: kofferOpen },
  muellkorb: { closed: muellkorbClosed, open: muellkorbOpen },
};
const INTERACTIVE_AREA = '.lm-reflection-column, .lm-reflection-destination';

/**
 * Koffer oder Müllkorb in 3D. Bis WebGL bereit ist, ohne WebGL und bei
 * reduzierter Bewegung (still) erscheint das deckungsgleiche Standbild.
 */
export default function ReflectionModel({ model, open = false, playback = false, still = false }) {
  const hostRef = useRef(null);
  const stageRef = useRef(null);
  const openRef = useRef(open);
  openRef.current = open;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (still) return undefined;
    const host = hostRef.current;
    const area = host.closest(INTERACTIVE_AREA);
    const startAt = playback ? performance.now() + (model === 'muellkorb' ? TRASH_THROW_DELAY : 0) : null;
    let active = true;
    const showPoster = () => { stageRef.current = null; if (active) { setReady(false); setFailed(true); } };
    loadReflectionStage(model).then((stage) => {
      if (!active) return;
      stageRef.current = stage;
      stage.attach(host, { open: openRef.current, startAt, onLost: showPoster });
      setFailed(false);
      setReady(true);
    }).catch(showPoster);

    const tilt = (event) => {
      if (event.pointerType !== 'mouse') return;
      const box = area.getBoundingClientRect();
      stageRef.current?.setTilt(((event.clientX - box.left) / box.width) * 2 - 1);
    };
    const level = () => stageRef.current?.setTilt(0);
    area?.addEventListener('pointermove', tilt);
    area?.addEventListener('pointerleave', level);
    return () => {
      active = false;
      area?.removeEventListener('pointermove', tilt);
      area?.removeEventListener('pointerleave', level);
      stageRef.current?.detach(host);
      stageRef.current = null;
      setReady(false);
    };
  }, [model, playback, still]);

  useEffect(() => { stageRef.current?.setOpen(open); }, [open]);

  // Der Müllkorb bleibt als Standbild zu: Das offene Bild zeigt das Papier im Flug.
  const posterOpen = (open || (playback && model === 'koffer')) && (still || failed);
  return (
    <span ref={hostRef} className={`lm-reflection-model lm-reflection-model--${model}${ready ? ' is-ready' : ''}`} aria-hidden="true">
      <img src={POSTERS[model][posterOpen ? 'open' : 'closed']} alt="" draggable={false} />
    </span>
  );
}
