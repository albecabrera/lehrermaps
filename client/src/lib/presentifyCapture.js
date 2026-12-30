import { captureBlocked } from './securityModal.js';
// No frames are consumed until source identity has been proven. The detached
// video is never rendered directly into the DOM.
export class PresentifyCapture {
  constructor({ surface, overlays, mediaDevices = navigator.mediaDevices, onEnded = () => {} }) {
    this.surface = surface; this.overlays = overlays; this.mediaDevices = mediaDevices; this.onEnded = onEnded;
    this.nonce = crypto.randomUUID(); this.generation = 0;
    try { mediaDevices?.setCaptureHandleConfig?.({ handle: this.nonce, exposeOrigin: true, permittedOrigins: [location.origin] }); } catch { /* Capture-only capability; drawing remains available. */ }
  }
  async start() {
    if (captureBlocked()) throw new Error('Erfassung für Kontosicherheit deaktiviert.');
    if (this.video) return this.mode;
    const generation = ++this.generation;
    if (!this.mediaDevices?.getDisplayMedia) throw new Error('Tab-Erfassung wird von diesem Browser nicht unterstützt.');
    const stream = await this.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude' });
    if (generation !== this.generation || captureBlocked()) { stream.getTracks().forEach((t) => t.stop()); throw new Error('Erfassung abgebrochen.'); }
    this.stream = stream; const track = stream.getVideoTracks()[0]; this.track = track;
    try {
      let verified = this.isSelf(track);
      if (globalThis.RestrictionTarget?.fromElement && track.restrictTo) {
        // RestrictTo is only permitted for self-capture, providing independent
        // source proof on browsers without Capture Handle on self-capture.
        try {
          await track.restrictTo(await RestrictionTarget.fromElement(this.surface));
          verified = true; this.mode = 'live'; this.restricted = true;
        } catch (error) {
          if (!verified) throw error;
          this.mode = 'snapshot'; this.restricted = false;
        }
      } else { this.mode = 'snapshot'; this.restricted = false; }
      if (!verified) throw new Error('Bitte ausschließlich den aktuellen LehrerMaps-Tab freigeben. Die Quelle konnte nicht bestätigt werden.');
      if (generation !== this.generation || captureBlocked()) throw new Error('Erfassung abgebrochen.');
      track.addEventListener('ended', () => { this.stop(); this.onEnded(); }, { once: true });
      track.addEventListener('capturehandlechange', () => { if (!this.isSelf(track)) { this.stop(); this.onEnded(); } });
      const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream; this.video = video;
      await video.play(); await this.nextFrame();
      if (generation !== this.generation || captureBlocked()) throw new Error('Erfassung beendet.');
      return this.mode;
    } catch (error) { this.stop(); throw error; }
  }
  isSelf(track) { const handle = track?.getCaptureHandle?.(); return handle?.handle === this.nonce && handle?.origin === location.origin && track.getSettings?.().displaySurface === 'browser'; }
  async nextFrame() {
    const video = this.video;
    if (!this.restricted && !this.isSelf(this.track)) { this.stop(); throw new Error('Tab-Quelle geändert. Erfassung beendet.'); }
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Keine aktuellen Tab-Bilder verfügbar.')), 2500);
      const done = () => { clearTimeout(timeout); resolve(); };
      if (video?.requestVideoFrameCallback) video.requestVideoFrameCallback(done); else setTimeout(done, 120);
    });
    if (!this.video || (!this.restricted && !this.isSelf(this.track))) { this.stop(); throw new Error('Tab-Quelle geändert. Erfassung beendet.'); }
  }
  async snapshot() {
    if (captureBlocked()) throw new Error('Erfassung für Kontosicherheit deaktiviert.');
    const previous = this.overlays.style.visibility;
    try {
      if (this.mode === 'snapshot') { this.overlays.style.visibility = 'hidden'; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await this.nextFrame(); await this.nextFrame(); }
      if (captureBlocked()) throw new Error('Erfassung für Kontosicherheit deaktiviert.');
      const video = this.video;
      if (!this.restricted && !this.isSelf(this.track)) { this.stop(); throw new Error('Tab-Quelle geändert. Erfassung beendet.'); }
      if (!video?.videoWidth) throw new Error('Kein Tab-Bild verfügbar.');
      const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0); return canvas;
    } finally { this.overlays.style.visibility = previous; }
  }
  stop() { ++this.generation; this.stream?.getTracks().forEach((t) => t.stop()); if (this.video) { this.video.pause(); this.video.srcObject = null; } this.video = null; this.stream = null; this.track = null; this.mode = null; this.restricted = false; }
  dispose() { this.stop(); try { this.mediaDevices?.setCaptureHandleConfig?.({ handle: '', exposeOrigin: false, permittedOrigins: [] }); } catch { /* Best-effort removal on unsupported browsers. */ } }
}
