import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three';
import { brain, helix, lattice, mulberry32, ring } from './shapes';

const vertex = /* glsl */ `
  attribute vec3 aA;
  attribute vec3 aB;
  attribute vec3 aC;
  attribute vec3 aD;
  attribute float aSeed;
  attribute float aAccent;

  uniform float uProgress;
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform float uAspect;

  varying float vAccent;
  varying float vDepth;

  float seg(float p, float i) {
    // per-particle stagger so the morph travels through the cloud
    float t = clamp((p - i - aSeed * 0.35) / 0.65, 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  void main() {
    vec3 pos = mix(aA, aB, seg(uProgress, 0.0));
    pos = mix(pos, aC, seg(uProgress, 1.0));
    pos = mix(pos, aD, seg(uProgress, 2.0));

    // slow breathing drift
    float s = aSeed * 6.2831;
    pos += 0.025 * vec3(
      sin(uTime * 0.7 + s * 3.0 + pos.y * 2.0),
      cos(uTime * 0.6 + s * 2.0 + pos.x * 2.0),
      sin(uTime * 0.5 + s * 5.0)
    );

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vec4 clip = projectionMatrix * mv;
    vec2 ndc = clip.xy / clip.w;
    vec2 diff = (ndc - uPointer) * vec2(uAspect, 1.0);
    float d = length(diff);
    float force = smoothstep(0.42, 0.0, d) * uPointerStrength;
    mv.xy += normalize(diff + 1e-5) * force * 0.38;

    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (0.55 + aSeed * 0.9) / -mv.z;

    vAccent = aAccent;
    vDepth = clamp((-mv.z - 3.0) / 6.0, 0.0, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uBone;
  uniform vec3 uSignal;
  uniform float uOpacity;
  varying float vAccent;
  varying float vDepth;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    vec3 col = mix(uBone, uSignal, vAccent);
    float alpha = a * uOpacity * mix(1.0, 0.35, vDepth) * mix(0.55, 1.0, vAccent);
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Per-chapter placement: x offset, y offset, scale, opacity. */
type StagePose = { x: number; y: number; scale: number; opacity: number };

export class Field {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(35, 1, 0.1, 50);
  private group = new Group();
  private material: ShaderMaterial;
  private geometry = new BufferGeometry();
  private points: Points;
  private raf = 0;
  private running = false;
  private lastTime = 0;
  private elapsed = 0;

  private targetProgress = 0;
  private progress = 0;
  private pointer = { x: 0, y: 0, tx: 0, ty: 0, strength: 0, tStrength: 0 };
  private mobile = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private reducedMotion: boolean,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);

    this.mobile = window.matchMedia('(max-width: 760px)').matches;
    const count = this.mobile ? 7000 : 16000;
    const rand = mulberry32(20261204);

    this.geometry.setAttribute('position', new BufferAttribute(brain(count, rand), 3));
    this.geometry.setAttribute('aA', this.geometry.getAttribute('position'));
    this.geometry.setAttribute('aB', new BufferAttribute(lattice(count, rand), 3));
    this.geometry.setAttribute('aC', new BufferAttribute(helix(count, rand), 3));
    this.geometry.setAttribute('aD', new BufferAttribute(ring(count, rand), 3));
    const seeds = new Float32Array(count);
    const accents = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i] = rand();
      accents[i] = rand() < 0.06 ? 1 : 0;
    }
    this.geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    this.geometry.setAttribute('aAccent', new BufferAttribute(accents, 1));

    this.material = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uSize: { value: this.mobile ? 34 : 30 },
        uPixelRatio: { value: 1 },
        uPointer: { value: [0, 0] },
        uPointerStrength: { value: 0 },
        uAspect: { value: 1 },
        uOpacity: { value: 0.9 },
        uBone: { value: new Color('#ece6da') },
        uSignal: { value: new Color('#ff5a1f') },
      },
    });

    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this.scene.add(this.group);
    this.camera.position.set(0, 0, 7.5);

    this.resize();
    window.addEventListener('resize', this.resize);
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    if (!reducedMotion) {
      window.addEventListener('pointermove', this.onPointer, { passive: true });
      document.documentElement.addEventListener('pointerleave', this.onPointerLeave);
      window.addEventListener('blur', this.onPointerLeave);
    }
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private poses(): StagePose[] {
    if (this.mobile) {
      return [
        { x: 0, y: 0.35, scale: 0.78, opacity: 0.62 },
        { x: 0, y: -0.3, scale: 0.75, opacity: 0.3 },
        { x: 0, y: 0, scale: 0.62, opacity: 0.36 },
        { x: 0, y: 0.3, scale: 0.85, opacity: 0.55 },
      ];
    }
    return [
      { x: 1.25, y: 0.1, scale: 1.05, opacity: 0.95 },
      { x: 0, y: -0.35, scale: 1.15, opacity: 0.5 },
      { x: 0.9, y: 0, scale: 0.95, opacity: 0.45 },
      { x: 1.2, y: 0.05, scale: 1, opacity: 0.8 },
    ];
  }

  setProgress(p: number) {
    this.targetProgress = Math.max(0, Math.min(p, 3));
    if (this.reducedMotion) {
      this.progress = p;
      this.renderOnce();
    }
  }

  /** Jump straight to a chapter state and draw one frame (used for debugging and static renders). */
  snapTo(p: number) {
    this.targetProgress = this.progress = p;
    this.applyPose(this.elapsed);
    this.renderer.render(this.scene, this.camera);
  }

  start() {
    if (this.running) return;
    this.running = true;
    if (this.reducedMotion) {
      this.renderOnce();
      return;
    }
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Debug + HUD helpers. */
  getProgress() {
    return { target: this.targetProgress, current: this.progress };
  }

  getPointer() {
    return { x: this.pointer.x, y: this.pointer.y };
  }

  private tick = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0), 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    const k = 1 - Math.pow(0.0015, dt); // frame-rate independent smoothing
    this.progress += (this.targetProgress - this.progress) * k;
    const p = this.pointer;
    p.x += (p.tx - p.x) * k;
    p.y += (p.ty - p.y) * k;
    p.strength += (p.tStrength - p.strength) * (1 - Math.pow(0.02, dt));

    this.group.rotation.y += dt * 0.06;
    this.group.rotation.x = -p.y * 0.12;
    this.group.rotation.z = p.x * 0.05;

    this.applyPose(this.elapsed);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.tick);
  };

  private applyPose(time: number) {
    const poses = this.poses();
    const i = Math.max(0, Math.min(Math.floor(this.progress), poses.length - 2));
    const t = Math.min(Math.max(this.progress - i, 0), 1);
    const e = t * t * (3 - 2 * t);
    const a = poses[i];
    const b = poses[i + 1];
    this.group.position.set(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, 0);
    this.group.scale.setScalar(a.scale + (b.scale - a.scale) * e);

    const u = this.material.uniforms;
    u.uProgress.value = this.progress;
    u.uTime.value = time;
    u.uOpacity.value = a.opacity + (b.opacity - a.opacity) * e;
    u.uPointer.value = [this.pointer.x, this.pointer.y];
    u.uPointerStrength.value = this.pointer.strength;
  }

  private renderOnce() {
    this.group.rotation.set(-0.1, 0.6, 0);
    this.applyPose(0);
    this.renderer.render(this.scene, this.camera);
  }

  private resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.mobile = window.matchMedia('(max-width: 760px)').matches;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.material.uniforms.uPixelRatio.value = dpr;
    this.material.uniforms.uAspect.value = w / h;
    if (this.reducedMotion || !this.running) this.renderOnce();
  };

  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return; // touch: no repulsion, avoids fighting scroll
    this.pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    this.pointer.tStrength = 1;
  };

  private onPointerLeave = () => {
    this.pointer.tStrength = 0;
  };

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else this.start();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.stop();
    document.documentElement.classList.add('no-webgl');
  };

  dispose() {
    this.stop();
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pointermove', this.onPointer);
    window.removeEventListener('blur', this.onPointerLeave);
    document.documentElement.removeEventListener('pointerleave', this.onPointerLeave);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
  }
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}
