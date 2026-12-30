import kofferUrl from '../assets/reflexion/koffer.glb?url';
import muellkorbUrl from '../assets/reflexion/muellkorb.glb?url';
import { OPEN_SECONDS, PLAYBACK_SECONDS, openPose, playbackPose } from './reflectionMotion';
import { disposeModel, loadThree, studioEnvironment, sunLight } from './three';

const RELEASE_DELAY = 20_000;
const MAX_TILT = 0.28;

// Kamera wie in Blender (70 mm), damit Standbild und Canvas deckungsgleich sind.
const MODELS = {
  koffer: { url: kofferUrl, target: [0, 0.76, -0.12], distance: 6, height: 3 },
  muellkorb: { url: muellkorbUrl, target: [0, 1.22, -0.1], distance: 6.6, height: 3.3 },
};

/** Ein Canvas je Modell, das zwischen Tafel und Praesentation umzieht. */
class ReflectionStage {
  constructor(T, model, root) {
    const { target, distance, height } = MODELS[model];
    this.model = model;
    this.root = root;
    this.nodes = new Map();
    this.host = null;
    this.frame = 0;
    this.openTime = 0;
    this.tilt = 0;
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.addEventListener('webglcontextlost', this.lost);

    this.scene = new T.Scene();
    this.environment = studioEnvironment(T, this.renderer);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.5;
    const sun = sunLight(T);
    this.sun = sun;
    root.traverse((object) => {
      if (object.isMesh) object.castShadow = object.receiveShadow = true;
    });
    this.scene.add(root, sun);
    this.camera = new T.PerspectiveCamera(28.84, 1, 0.5, 20);
    this.camera.position.set(-distance * 0.36, height, distance);
    this.camera.lookAt(...target);
    this.observer = new ResizeObserver(() => this.resize());
  }

  attach(host, { open = false, startAt = null, onLost } = {}) {
    window.clearTimeout(this.releaseTimer);
    this.observer.disconnect();
    Object.assign(this, { host, open, startAt, onLost, tilt: 0, tiltTarget: 0, lastFrame: 0 });
    this.openTime = open ? OPEN_SECONDS[this.model] : 0;
    host.append(this.canvas);
    this.observer.observe(host);
    this.resize();
  }

  detach(host) {
    if (this.host !== host) return;
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.host = null;
    this.canvas.remove();
    this.releaseTimer = window.setTimeout(() => this.dispose(), RELEASE_DELAY);
  }

  setOpen(open) { this.open = open; this.request(); }

  setTilt(amount) { this.tiltTarget = Math.max(-1, Math.min(1, amount)) * MAX_TILT; this.request(); }

  resize() {
    const size = this.host?.clientWidth;
    if (!size) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(size, size, false);
    this.draw(performance.now());
  }

  request() {
    if (this.host && !this.frame) this.frame = requestAnimationFrame((now) => { this.frame = 0; this.draw(now); });
  }

  // Zeichnet nur, solange sich etwas bewegt.
  draw(now) {
    if (!this.host) return;
    const delta = this.lastFrame ? Math.min((now - this.lastFrame) / 1000, 0.05) : 0;
    let moving;
    if (this.startAt !== null) {
      const t = (now - this.startAt) / 1000;
      this.apply(playbackPose(this.model, t));
      moving = t < PLAYBACK_SECONDS[this.model];
    } else {
      const goal = this.open ? OPEN_SECONDS[this.model] : 0;
      const step = delta * (this.open ? 1 : 1.6);
      this.openTime = this.open ? Math.min(this.openTime + step, goal) : Math.max(this.openTime - step, goal);
      this.apply(openPose(this.model, this.openTime));
      moving = this.openTime !== goal;
    }
    this.tilt += (this.tiltTarget - this.tilt) * (1 - Math.exp(-delta * 9));
    if (Math.abs(this.tiltTarget - this.tilt) > 0.002) moving = true;
    this.root.rotation.y = this.tilt;
    this.renderer.render(this.scene, this.camera);
    this.lastFrame = moving ? now : 0;
    if (moving) {
      if (!delta) this.lastFrame = now;
      this.request();
    }
  }

  apply(pose) {
    for (const [name, { position, rotation, scale }] of Object.entries(pose)) {
      if (!this.nodes.has(name)) this.nodes.set(name, this.root.getObjectByName(name));
      const node = this.nodes.get(name);
      if (!node) continue;
      if (position) node.position.set(...position);
      if (rotation) node.rotation.set(...rotation);
      if (scale) node.scale.setScalar(scale);
    }
  }

  lost = (event) => {
    event.preventDefault();
    const notify = this.onLost;
    this.dispose();
    notify?.();
  };

  dispose() {
    window.clearTimeout(this.releaseTimer);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
    this.host = null;
    this.canvas.remove();
    stages.delete(this.model);
    disposeModel(this.root);
    this.sun.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

const stages = new Map();

export function loadReflectionStage(model) {
  if (!stages.has(model)) {
    const loading = (async () => {
      const T = await loadThree();
      const { scene } = await new T.GLTFLoader().loadAsync(MODELS[model].url);
      return new ReflectionStage(T, model, scene);
    })();
    stages.set(model, loading);
    loading.catch(() => stages.delete(model));               // spaeter erneut versuchen
  }
  return stages.get(model);
}
