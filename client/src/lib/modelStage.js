import { GESTURE_SECONDS } from './portalMotion';
import { disposeModel, loadThree, studioEnvironment, sunLight } from './three';

const FOV = 28.84;
const BLEED = 1.5;                       // Platz um das Objekt, damit Spruenge nicht abgeschnitten werden
const IDLE_FRAME_MS = 32;                // Schweben mit 30 fps, Interaktion mit voller Rate
export const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const damp = (from, to, speed, delta) => from + (to - from) * (1 - Math.exp(-speed * delta));

class Slot {
  constructor(T, element, gltf, environment, { model, pose, trigger, gesture, phase }) {
    this.element = element;
    this.pose = pose;
    const { target, distance, height, shadow } = model;
    this.trigger = element.closest(trigger);
    this.root = gltf.scene;
    this.scene = new T.Scene();
    this.scene.environment = environment.texture;
    this.scene.environmentIntensity = 0.55;
    this.sun = sunLight(T, 512);
    this.sun.castShadow = Boolean(shadow);
    this.root.traverse((object) => { if (object.isMesh && shadow) object.castShadow = object.receiveShadow = true; });
    this.scene.add(this.root, this.sun);
    this.camera = new T.PerspectiveCamera((2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * BLEED) * 180) / Math.PI, 1, 0.5, 20);
    this.camera.position.set(-distance * 0.36, height, distance);
    this.camera.lookAt(...target);
    this.parts = new Map();
    this.hovered = false;
    this.hover = this.yaw = this.pitch = this.px = this.py = 0;
    this.phase = phase;
    this.gesture = gesture;
  }

  part(name) {
    if (!this.parts.has(name)) {
      const node = this.root.getObjectByName(name);
      this.parts.set(name, node && { node, position: node.position.clone(), rotation: node.rotation.clone() });
    }
    return this.parts.get(name);
  }

  greet() { if (this.gesture < 0 || this.gesture >= 1) this.gesture = 0; }

  get active() {
    return this.hovered || this.gesture < 1 || this.hover > 0.003 || Math.abs(this.yaw) + Math.abs(this.pitch) > 0.003;
  }

  update(delta, time, dark, floating) {
    if (this.gesture < 1) this.gesture = Math.min(this.gesture + delta / GESTURE_SECONDS, 1);
    this.hover = damp(this.hover, this.hovered ? 1 : 0, 6, delta);
    this.yaw = damp(this.yaw, this.hovered ? this.px * 0.45 : 0, 8, delta);
    this.pitch = damp(this.pitch, this.hovered ? this.py * 0.16 : 0, 8, delta);
    const clock = floating ? time + this.phase : 0;
    const gesture = this.gesture >= 1 ? 0 : Math.max(this.gesture, 0);
    this.root.rotation.set(this.pitch, this.yaw + (floating ? 0.05 * Math.sin(clock * 0.8) : 0), 0);
    const pose = this.pose({ gesture, hover: this.hover, time: clock, dark });
    for (const [name, { move = [0, 0, 0], turn = [0, 0, 0], scale = 1, squash = 0, stretch = 1 }] of Object.entries(pose)) {
      const part = this.part(name);
      if (!part) continue;
      const { node, position, rotation } = part;
      node.position.set(position.x + move[0], position.y + move[1], position.z + move[2]);
      node.rotation.set(rotation.x + turn[0], rotation.y + turn[1], rotation.z + turn[2]);
      node.scale.set(scale * stretch * (1 + squash / 2), scale * (1 - squash), scale * (1 + squash / 2));
    }
  }
}

/**
 * Zeichnet alle [data-model]-Platzhalter eines Bereichs auf eine gemeinsame,
 * klickdurchlaessige Flaeche: ein WebGL-Kontext fuer alle, und die Objekte
 * duerfen ueber ihren Rahmen hinausragen.
 *
 * models   Name -> { url, target, distance, height, shadow }
 * pose     (Name, Zustand) -> Stellung der Teile
 * trigger  Selektor des Elements, das ein Objekt anspricht
 * size     () -> [Breite, Hoehe] der Flaeche
 * greet    alle Objekte stellen sich nacheinander vor
 * floating sanftes Schweben in Ruhe (sonst wird nur bei Bewegung gezeichnet)
 * onLive   true, sobald gezeichnet wird; false bei jedem Fehler (Standbilder zeigen)
 */
export function startModelStage(container, { models, pose, trigger, className, size, dark = false, greet = false, floating = false, onLive }) {
  let stopped = false;
  let darkTarget = dark ? 1 : 0;
  let darkValue = darkTarget;
  let renderer = null;
  let environment = null;
  let slots = [];
  let frame = 0;
  let last = 0;
  let announced = false;
  let width = 0;
  let height = 0;
  const cleanups = [];
  const listen = (target, event, handler, options) => {
    target.addEventListener(event, handler, options);
    cleanups.push(() => target.removeEventListener(event, handler, options));
  };

  const request = () => { if (!frame && renderer && !stopped) frame = requestAnimationFrame(draw); };

  function fit() {
    const [nextWidth, nextHeight] = size();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (nextWidth === width && nextHeight === height && ratio === renderer.getPixelRatio()) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height);
  }

  function draw(now) {
    frame = 0;
    const active = slots.some((slot) => slot.active) || Math.abs(darkTarget - darkValue) > 0.001;
    if (!active && floating && now - last < IDLE_FRAME_MS) { request(); return; }
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    darkValue = Math.abs(darkTarget - darkValue) > 0.001 ? damp(darkValue, darkTarget, 6, delta) : darkTarget;
    fit();
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    const origin = renderer.domElement.getBoundingClientRect();
    for (const slot of slots) {
      slot.update(delta, now / 1000, darkValue, floating);
      const box = slot.element.getBoundingClientRect();
      const top = box.top - origin.top;
      if (!box.width || top + box.height * 2 < 0 || top - box.height > height) continue;
      const side = Math.min(box.width, box.height) * BLEED;
      const x = box.left - origin.left + box.width / 2 - side / 2;
      const y = height - (top + box.height / 2) - side / 2;
      renderer.setViewport(x, y, side, side);
      renderer.setScissor(x, y, side, side);
      renderer.clearDepth();
      renderer.render(slot.scene, slot.camera);
    }
    if (!announced) { announced = true; onLive?.(true); }
    if (active || floating) request(); else last = 0;
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    cleanups.forEach((cleanup) => cleanup());
    slots.forEach((slot) => { disposeModel(slot.root); slot.sun.dispose(); });
    environment?.dispose();
    if (renderer) {
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }

  function bind(slot) {
    const { trigger: area } = slot;
    const enter = () => { slot.hovered = true; slot.greet(); request(); };
    const leave = () => { slot.hovered = false; slot.px = slot.py = 0; request(); };
    listen(area, 'pointerenter', (event) => { if (event.pointerType === 'mouse') enter(); });
    listen(area, 'pointerleave', leave);
    listen(area, 'pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const box = area.getBoundingClientRect();
      slot.px = ((event.clientX - box.left) / box.width) * 2 - 1;
      slot.py = ((event.clientY - box.top) / box.height) * 2 - 1;
      request();
    });
    listen(area, 'pointerdown', () => { slot.greet(); request(); });
    listen(area, 'focus', () => { if (area.matches(':focus-visible')) enter(); });
    listen(area, 'blur', leave);
    // Wurde die Buehne erst durch dieses Element geweckt, reagiert es sofort.
    if (!greet && (area.matches(':focus-visible') || (canHover() && area.matches(':hover')))) enter();
  }

  async function start() {
    const elements = [...container.querySelectorAll('[data-model]')];
    const T = await loadThree();
    const loader = new T.GLTFLoader();
    const loaded = await Promise.all(elements.map((element) => loader.loadAsync(models[element.dataset.model].url)));
    if (stopped) { loaded.forEach((gltf) => disposeModel(gltf.scene)); return; }
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.autoClear = false;
    environment = studioEnvironment(T, renderer);
    slots = elements.map((element, index) => new Slot(T, element, loaded[index], environment, {
      model: models[element.dataset.model],
      pose: (state) => pose(element.dataset.model, state),
      trigger,
      gesture: greet ? -0.35 - index * 0.28 : 1,
      phase: index * 1.3,
    }));

    const canvas = renderer.domElement;
    canvas.className = className;
    canvas.setAttribute('aria-hidden', 'true');
    listen(canvas, 'webglcontextlost', (event) => { event.preventDefault(); stop(); onLive?.(false); });
    container.append(canvas);
    slots.forEach(bind);
    listen(window, 'resize', request);
    listen(document, 'visibilitychange', request);
    listen(container, 'scroll', request, { passive: true });
    listen(container, 'animationend', request);
    // Nachgeladene Schrift, Umsortieren und Aufklappen verschieben die Platzhalter.
    const resizes = new ResizeObserver(request);
    [...container.children].forEach((child) => { if (child !== canvas) resizes.observe(child); });
    const moves = new MutationObserver(request);
    moves.observe(container, { childList: true });
    cleanups.push(() => { resizes.disconnect(); moves.disconnect(); });
    request();
  }

  if (navigator.connection?.saveData) onLive?.(false);
  else start().catch(() => { stop(); onLive?.(false); });

  return {
    stop,
    refresh: request,
    setDark(value) { darkTarget = value ? 1 : 0; request(); },
  };
}
