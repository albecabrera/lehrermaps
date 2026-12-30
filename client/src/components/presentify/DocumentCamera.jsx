import ToolIcon from '../ToolIcons';
import { useEffect, useRef, useState } from 'react';
import { ClassroomCameraSession } from '../../lib/classroomCamera';
import { requestWorkspaceFullscreen, isWorkspaceFullscreen } from '../../lib/workspaceSurface';

export default function DocumentCamera({ onClose }) {
  const videoRef = useRef(null);
  const sessionRef = useRef(null);
  const [devices, setDevices] = useState([]);
  const [selected, setSelected] = useState('');
  const [mirror, setMirror] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const alive = useRef(true);
  const startRequest = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    alive.current = true;
    const session = new ClassroomCameraSession(navigator.mediaDevices, () => {
      if (alive.current) { setError('Kameraverbindung beendet.'); onCloseRef.current(); }
    });
    sessionRef.current = session;
    const visibility = () => { if (document.hidden) onCloseRef.current(); };
    const syncFullscreen = () => setFullscreen(isWorkspaceFullscreen(document.getElementById('lm-workspace-capture')));
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', syncFullscreen);
    const pagehide = () => onCloseRef.current();
    window.addEventListener('pagehide', pagehide);
    syncFullscreen();
    return () => {
      alive.current = false;
      session.stop();
      if (videoRef.current) videoRef.current.srcObject = null;
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', syncFullscreen);
      window.removeEventListener('pagehide', pagehide);
    };
  }, []);

  async function refreshDevices() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      if (alive.current) setDevices(all.filter((device) => device.kind === 'videoinput'));
    } catch { /* Camera still works without a device list. */ }
  }
  async function start(deviceId = selected) {
    if (!navigator.mediaDevices?.getUserMedia) { setError('Kamera wird in diesem Browser oder ohne HTTPS nicht unterstützt.'); return; }
    const request = ++startRequest.current;
    setBusy(true); setError('');
    try {
      const stream = await sessionRef.current.start(deviceId);
      if (!stream || !alive.current || request !== startRequest.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      if (!alive.current || request !== startRequest.current) return;
      setSelected(stream.getVideoTracks()[0]?.getSettings?.().deviceId || deviceId);
      void refreshDevices();
    } catch (err) {
      if (!alive.current || request !== startRequest.current) return;
      sessionRef.current.stop();
      if (videoRef.current) videoRef.current.srcObject = null;
      setError(err.name === 'NotAllowedError' ? 'Kamerazugriff abgelehnt. Bitte Browserberechtigung prüfen.' : 'Kamera konnte nicht gestartet werden. Bitte Gerät und Browserberechtigung prüfen.');
    } finally { if (alive.current && request === startRequest.current) setBusy(false); }
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await requestWorkspaceFullscreen(document.getElementById('lm-workspace-capture'));
    } catch { setError('Vollbild konnte nicht geöffnet werden.'); }
  }
  return <section className="lm-document-camera" aria-label="Dokumentenkamera">
    <video ref={videoRef} autoPlay playsInline muted aria-label="Livebild der Dokumentenkamera" style={{ transform: mirror ? 'scaleX(-1)' : undefined }} />
    <div className="lm-document-camera-controls">
      <strong>Dokumentenkamera</strong>
      <button className="lm-icon-host lm-tool-button" type="button" onClick={() => start()} disabled={busy}><ToolIcon name="camera" />{busy ? 'Kamera wird gestartet …' : 'Kamera starten'}</button>
      {devices.length > 1 && <label>Kamera <select aria-label="Kamera auswählen" value={selected} onChange={(event) => { setSelected(event.target.value); void start(event.target.value); }}><option value="">Standardkamera</option>{devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Kamera ${index + 1}`}</option>)}</select></label>}
      <button className="lm-icon-host lm-tool-button" type="button" onClick={() => setMirror((value) => !value)} aria-pressed={mirror}><ToolIcon name="mirror" />Spiegeln</button>
      <button className="lm-icon-host lm-tool-button" type="button" onClick={toggleFullscreen}><ToolIcon name={fullscreen ? 'shrink' : 'expand'} />{fullscreen ? 'Vollbild beenden' : 'Vollbild'}</button>
      <button className="lm-icon-host lm-tool-button" type="button" onClick={onClose} aria-label="Dokumentenkamera schließen"><ToolIcon name="close" />Schließen</button>
      {error && <span role="alert">{error}</span>}
    </div>
  </section>;
}
