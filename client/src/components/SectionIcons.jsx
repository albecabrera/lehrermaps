import { useEffect, useRef } from 'react';
import { startSectionStage } from '../lib/sectionStage';
import schule from '../assets/icons3d/icon-schule.webp';
import mathematik from '../assets/icons3d/icon-mathematik.webp';
import informatik from '../assets/icons3d/icon-informatik.webp';
import spanisch from '../assets/icons3d/icon-spanisch.webp';
import sport from '../assets/icons3d/icon-sport.webp';

const STILLS = { schule, mathematik, informatik, spanisch, sport };

export function SectionIcon({ section }) {
  return <span className="lm-section-model" data-model={section} aria-hidden="true"><img src={STILLS[section]} alt="" draggable={false} /></span>;
}

/**
 * Macht die Symbole eines Bereichs lebendig, sobald jemand sie anspricht.
 * Bis dahin (und bei reduzierter Bewegung) stehen dort nur die Standbilder.
 */
export function useSectionStage() {
  const ref = useRef(null);
  useEffect(() => {
    const container = ref.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wakeEvents = ['pointerover', 'pointerdown', 'focusin'];
    let stage = null;
    let failures = 0;
    const setLive = (live) => {
      container.classList.toggle('is-live', live);
      if (!live) { stage = null; failures += 1; }
    };
    const wake = () => {
      if (stage || media.matches || failures > 2) return;
      stage = startSectionStage(container, setLive);
    };
    const sleep = () => {
      if (!media.matches) return;
      stage?.stop();
      stage = null;
      container.classList.remove('is-live');
    };
    wakeEvents.forEach((name) => container.addEventListener(name, wake, { passive: true }));
    media.addEventListener('change', sleep);
    return () => {
      wakeEvents.forEach((name) => container.removeEventListener(name, wake));
      media.removeEventListener('change', sleep);
      stage?.stop();
      container.classList.remove('is-live');
    };
  }, []);
  return ref;
}
