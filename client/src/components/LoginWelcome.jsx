import { useEffect, useRef, useState } from 'react';
import schoolCourtyard from '../assets/school-courtyard.webp';
import profile from '../assets/portal/profile.webp';
import workspacePoster from '../assets/portal/workspace-poster.webp';
import workspaceVideo from '../assets/portal/workspace-moment.mp4';
import spanishPoster from '../assets/portal/spanish-poster.webp';
import spanishVideo from '../assets/portal/spanish-monologue.mp4';
import sportPoster from '../assets/portal/sport-poster.webp';
import sportVideo from '../assets/portal/sport-training.mp4';
import { useTheme } from '../contexts/ThemeContext';
import { watchWelcomeVideos } from '../lib/welcomeVideoPlayback';
import { bindTilt } from '../lib/pointerTilt';
import { startPortalStage } from '../lib/portalStage';
import logoStill from '../assets/portal3d/logo.webp';
import sunStill from '../assets/portal3d/thema-sonne.webp';
import moonStill from '../assets/portal3d/thema-mond.webp';
import informatikStill from '../assets/portal3d/informatik.webp';
import spanischStill from '../assets/portal3d/spanisch.webp';
import sportStill from '../assets/portal3d/sport.webp';
import './LoginWelcome.css';

const SESSION_KEY = 'lm_welcome_premium_v1';
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const MOBILE_QUERY = '(max-width: 700px)';
const SUBJECTS = [
  { id: 'informatik', name: 'Informatik', number: '01', poster: workspacePoster, video: workspaceVideo, still: informatikStill },
  { id: 'spanisch', name: 'Spanisch', number: '02', poster: spanishPoster, video: spanishVideo, still: spanischStill },
  { id: 'sport', name: 'Sport', number: '03', poster: sportPoster, video: sportVideo, still: sportStill },
];

// Platzhalter fuer ein 3D-Objekt: Das Standbild bleibt, bis die Buehne zeichnet.
function PortalObject({ model, still }) {
  return <span className={`welcome-portal-object welcome-portal-object-${model}`} data-model={model} aria-hidden="true">
    <img src={still} alt="" draggable={false} />
  </span>;
}

function wasPlayed() {
  try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch { return false; }
}

export default function LoginWelcome({ onComplete }) {
  const { isDark, toggle } = useTheme();
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  const [reduced, setReduced] = useState(() => window.matchMedia(MOTION_QUERY).matches);
  const [playing, setPlaying] = useState(() => !window.matchMedia(MOTION_QUERY).matches && !wasPlayed());
  const [schoolFailed, setSchoolFailed] = useState(false);
  const [profileFailed, setProfileFailed] = useState(false);
  const [failedVideos, setFailedVideos] = useState({});
  const videoRefs = useRef({});
  const playbackRef = useRef(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const portalRef = useRef(null);
  const stageRef = useRef(null);
  const showDark = isDark && !isMobile;
  const darkRef = useRef(showDark);
  darkRef.current = showDark;
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (reduced) return undefined;
    const portal = portalRef.current;
    const releaseTilt = bindTilt(portal.querySelectorAll('[data-tilt]'));
    const stage = startPortalStage(portal, { dark: darkRef.current, onLive: setLive });
    stageRef.current = stage;
    return () => {
      releaseTilt();
      stage.stop();
      stageRef.current = null;
      setLive(false);
    };
  }, [reduced]);

  useEffect(() => { stageRef.current?.setDark(showDark); }, [showDark]);
  // Die Hinweiszeilen verschieben die Karten, ohne dass sich deren Größe ändert.
  useEffect(() => { stageRef.current?.refresh(); }, [playing, autoplayBlocked]);

  useEffect(() => {
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* Storage can be unavailable. */ }
    const query = window.matchMedia(MOTION_QUERY);
    const onChange = () => {
      setReduced(query.matches);
      if (query.matches) setPlaying(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!playing || reduced) return undefined;
    const timer = window.setTimeout(() => setPlaying(false), 5000);
    return () => window.clearTimeout(timer);
  }, [playing, reduced]);

  useEffect(() => {
    const videos = Object.values(videoRefs.current).filter(Boolean);
    setAutoplayBlocked(false);
    if (reduced) {
      videos.forEach(video => video.pause());
      return undefined;
    }
    const playback = watchWelcomeVideos(videos, setAutoplayBlocked);
    playbackRef.current = playback;
    return () => {
      playbackRef.current = null;
      playback.stop();
    };
  }, [reduced, failedVideos]);

  return <main ref={portalRef} className={`welcome-portal${playing && !reduced ? ' is-playing' : ' is-settled'}${live ? ' is-live' : ''}`} data-theme={isMobile || !isDark ? 'light' : 'dark'} aria-label="LehrerMaps Portal">
    <div className={`welcome-portal-backdrop${schoolFailed ? ' has-no-photo' : ''}`} aria-hidden="true">
      {!schoolFailed && <img src={schoolCourtyard} alt="" onError={() => setSchoolFailed(true)} />}
    </div>
    <div className="welcome-portal-inner">
      <header className="welcome-portal-brand">
        <PortalObject model="logo" still={logoStill} />
        <span>LehrerMaps<small>DEIN RAUM FÜR UNTERRICHT</small></span>
        <button
          type="button"
          className="welcome-portal-theme"
          aria-label="Dunkelmodus"
          aria-pressed={isDark}
          title={isDark ? 'Dunkelmodus' : 'Hellmodus'}
          onClick={toggle}
        >
          <PortalObject model="thema" still={isDark ? moonStill : sunStill} />
        </button>
        <div className="welcome-portal-header-actions">
          <div className="welcome-portal-teacher" data-tilt="4">
            {!profileFailed && <img src={profile} alt="Porträt von Alberto Cabrera" width="64" height="64" onError={() => setProfileFailed(true)} />}
            <span><strong>Alberto Cabrera</strong><small>Informatik · Spanisch · Sport<br />Elisabeth-Selbert-Gesamtschule Bonn</small></span>
          </div>
          <button type="button" className="welcome-portal-enter" data-tilt="10" onClick={() => onComplete?.()} aria-label="App">App <span aria-hidden="true">↗</span></button>
        </div>
      </header>

      {!reduced && playing && <div className="welcome-portal-motion-row">
        <button type="button" className="welcome-portal-motion" onClick={() => setPlaying(false)}>Animation überspringen</button>
      </div>}
      {!reduced && autoplayBlocked && <div className="welcome-portal-motion-row">
        <button type="button" className="welcome-portal-motion" onClick={() => playbackRef.current?.retry()}>Videos starten</button>
      </div>}

      <section className="welcome-portal-subjects" aria-label="Fach wählen">
        {SUBJECTS.map(({ id, name: subjectName, number, poster, video, still }) => <button
          key={id}
          type="button"
          className={`welcome-portal-subject welcome-portal-subject-${id}`}
          data-tilt="7"
          onClick={() => onComplete?.(id)}
        >
          <span className="welcome-portal-subject-media" aria-hidden="true">
            <img src={poster} alt="" />
            {!failedVideos[id] && <video
              ref={element => { videoRefs.current[id] = element; }}
              poster={poster}
              autoPlay={!reduced}
              loop
              muted
              playsInline
              preload="auto"
              onError={() => setFailedVideos(current => ({ ...current, [id]: true }))}
            ><source src={video} type="video/mp4" /></video>}
          </span>
          <span className="welcome-portal-subject-glare" aria-hidden="true" />
          <PortalObject model={id} still={still} />
          <span className="welcome-portal-subject-number">{number} / FACH</span>
          <span className="welcome-portal-subject-copy"><strong className="welcome-portal-subject-name">{subjectName}</strong><span className="welcome-portal-subject-action">Arbeitsbereich öffnen <span aria-hidden="true">↗</span></span></span>
        </button>)}
      </section>
      <footer className="welcome-portal-footer"><span>LEHRERMAPS · ESG BONN</span><span>DEIN WISSEN. DEIN WEG.</span></footer>
    </div>
  </main>;
}
