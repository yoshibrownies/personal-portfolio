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
  Vector3,
  WebGLRenderer,
} from 'three';
import { anatomicalBrain, gears, moduleStack, mulberry32, thoughtCloud } from './shapes';

/* Ashima Arts 3D simplex noise (MIT), used for the flow-field drift. */
const noise = /* glsl */ `
  vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
  vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
  float snoise(vec3 v){
    const vec2 C=vec2(1.0/6.0,1.0/3.0);
    const vec4 D=vec4(0.0,0.5,1.0,2.0);
    vec3 i=floor(v+dot(v,C.yyy));
    vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz);
    vec3 l=1.0-g;
    vec3 i1=min(g.xyz,l.zxy);
    vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx;
    vec3 x2=x0-i2+C.yyy;
    vec3 x3=x0-D.yyy;
    i=mod289(i);
    vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
    float n_=0.142857142857;
    vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.0*floor(p*ns.z*ns.z);
    vec4 x_=floor(j*ns.z);
    vec4 y_=floor(j-7.0*x_);
    vec4 x=x_*ns.x+ns.yyyy;
    vec4 y=y_*ns.x+ns.yyyy;
    vec4 h=1.0-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy);
    vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.0+1.0;
    vec4 s1=floor(b1)*2.0+1.0;
    vec4 sh=-step(h,vec4(0.0));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
    vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x);
    vec3 p1=vec3(a0.zw,h.y);
    vec3 p2=vec3(a1.xy,h.z);
    vec3 p3=vec3(a1.zw,h.w);
    vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
    vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
    m=m*m;
    return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }
`;

const vertex = /* glsl */ `
  attribute vec3 aA;
  attribute vec3 aB;
  attribute vec3 aC;
  attribute vec3 aD;
  attribute float aSeed;
  attribute float aAccent;
  attribute float aTint;
  attribute vec3 aGear; // gear centre xy + rotation ratio (Engine stage)
  attribute float aShade; // baked light + groove shading (Mind stage)
  attribute float aSlab; // which project slab a point belongs to (Structure stage)

  uniform float uProgress;
  uniform float uGear;
  uniform float uAssemble; // 0..1 through the Projects section
  uniform vec3 uSlabFrom[6]; // where each slab starts its flight
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform float uAspect;
  uniform float uVelocity;
  uniform float uFocus;

  varying float vAccent;
  varying float vTint;
  varying float vBlur;
  varying float vDepth;
  varying float vSeed;
  varying float vShade;
  varying float vGlow;

  ${noise}

  float seg(float p, float i) {
    // per-particle stagger so the morph travels through the cloud
    float t = clamp((p - i - aSeed * 0.35) / 0.65, 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  void main() {
    // spin each gear about its own axle; ratio sign makes the pair counter-rotate
    vec3 gearPos = aD;
    float ga = uGear * aGear.z;
    vec2 rel = gearPos.xy - aGear.xy;
    gearPos.xy = aGear.xy + vec2(rel.x * cos(ga) - rel.y * sin(ga), rel.x * sin(ga) + rel.y * cos(ga));

    // module stack: slab k flies in from uSlabFrom[k] and locks while its card scrolls past
    float k = aSlab;
    float st = k * 0.13;
    float lock = smoothstep(st, st + 0.3, uAssemble);
    float fly = 1.0 - lock;
    vec3 stackPos = aB + uSlabFrom[int(k + 0.5)] * fly * fly;
    float spinA = fly * 1.4 * (mod(k, 2.0) * 2.0 - 1.0);
    stackPos.xz = vec2(stackPos.x * cos(spinA) - stackPos.z * sin(spinA), stackPos.x * sin(spinA) + stackPos.z * cos(spinA));
    float structure = seg(uProgress, 0.0) * (1.0 - seg(uProgress, 1.0));
    vGlow = structure * clamp(lock * fly * 5.0, 0.0, 1.0);

    vec3 pos = mix(aA, stackPos, seg(uProgress, 0.0));
    pos = mix(pos, aC, seg(uProgress, 1.0));
    pos = mix(pos, gearPos, seg(uProgress, 2.0));

    // Flow field: calm at rest, turbulent mid-morph and while scrolling fast.
    float f = fract(uProgress);
    float morph = sin(3.14159265 * f);
    float amp = 0.012 + morph * 0.42 + uVelocity * 0.22;
    vec3 q = pos * 0.85 + vec3(0.0, 0.0, uTime * 0.12);
    vec3 flow = vec3(
      snoise(q + vec3(aSeed * 0.2, 0.0, 0.0)),
      snoise(q + vec3(31.4, aSeed * 0.2, 0.0)),
      snoise(q + vec3(0.0, 17.1, aSeed * 0.2))
    );
    pos += flow * amp;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vec4 clip = projectionMatrix * mv;
    vec2 ndc = clip.xy / clip.w;
    vec2 diff = (ndc - uPointer) * vec2(uAspect, 1.0);
    float d = length(diff);
    float force = smoothstep(0.42, 0.0, d) * uPointerStrength;
    mv.xyz += vec3(normalize(diff + 1e-5), 0.6) * force * 0.38;

    gl_Position = projectionMatrix * mv;

    // Depth of field: points away from the focal plane grow and soften.
    float depth = -mv.z;
    vBlur = clamp((abs(depth - uFocus) - 0.8) / 6.0, 0.0, 1.0);
    float size = uSize * (0.55 + aSeed * aSeed * 0.9) * (1.0 + vBlur * 0.6);
    gl_PointSize = size * uPixelRatio / depth;

    // no scattered orange specks on the brain: they hide the folds
    float mindStage = seg(uProgress, 1.0) * (1.0 - seg(uProgress, 2.0));
    vAccent = max(aAccent * (1.0 - mindStage), vGlow);
    vTint = aTint;
    vDepth = clamp((depth - 3.0) / 8.0, 0.0, 1.0);
    vSeed = aSeed;
    // brain shading applies only while the Mind stage is showing
    float mind = seg(uProgress, 1.0) * (1.0 - seg(uProgress, 2.0));
    vShade = mix(1.0, aShade, mind);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uBone;
  uniform vec3 uCool;
  uniform vec3 uSignal;
  uniform float uOpacity;
  uniform float uTime;
  varying float vAccent;
  varying float vTint;
  varying float vBlur;
  varying float vDepth;
  varying float vSeed;
  varying float vShade;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    // crisp core + soft halo; blurred points lose the core
    float core = 1.0 - smoothstep(0.38, 0.62, d);
    float halo = exp(-d * d * 6.0);
    float shape = mix(core * 0.9 + halo * 0.15, halo * 0.6, vBlur);

    vec3 base = mix(uBone, uCool, vTint);
    vec3 col = mix(base, uSignal, vAccent);
    col += core * 0.15 * (1.0 - vBlur); // hot centre

    float twinkle = 0.86 + 0.14 * sin(uTime * (1.2 + vSeed * 2.6) + vSeed * 60.0);
    col *= 0.55 + 0.45 * vShade;
    float alpha = shape * uOpacity * twinkle * (0.12 + 0.88 * vShade * vShade);
    alpha *= mix(1.0, 0.5, vDepth) / (1.0 + vBlur * 1.2);
    alpha *= mix(0.6, 1.15, vAccent);
    gl_FragColor = vec4(col, alpha);
  }
`;

const dustVertex = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScroll;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    // parallax: deeper dust drifts less, so scrolling reads as moving through space
    float depthFactor = 1.0 - clamp((-p.z) / 18.0, 0.0, 1.0);
    p.y += uScroll * 9.0 * (0.25 + depthFactor);
    p.y = mod(p.y + 9.0, 18.0) - 9.0;
    p.x += sin(uTime * 0.1 + aSeed * 40.0) * 0.15;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (6.0 + aSeed * 14.0) * uPixelRatio / -mv.z;
    vAlpha = (0.25 + 0.55 * aSeed) * (0.6 + 0.4 * sin(uTime * 0.8 + aSeed * 90.0));
  }
`;

const dustFragment = /* glsl */ `
  uniform vec3 uBone;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = exp(-d * d * 4.0) * vAlpha * uOpacity;
    gl_FragColor = vec4(uBone, a);
  }
`;

/** Per-chapter staging: where the cloud sits, how big, how bright, and where the camera looks from. */
type StagePose = {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  cam: [number, number, number];
  tiltX: number;
  /** 0 = orbits with scroll, 1 = faces the camera with a gentle sway (graph and gears read best head-on). */
  facing: number;
  /** extra yaw for facing stages (radians) */
  yaw: number;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Field {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(35, 1, 0.1, 60);
  private group = new Group();
  private material: ShaderMaterial;
  private geometry = new BufferGeometry();
  private dustMaterial: ShaderMaterial;
  private dustGeometry = new BufferGeometry();
  private raf = 0;
  private running = false;
  private lastTime = 0;
  private elapsed = 0;
  private lookAt = new Vector3();

  private targetProgress = 0;
  private progress = 0;
  private scroll = { target: 0, current: 0, velocity: 0, vTarget: 0 };
  private spin = 0;
  private assemble = { target: 0, current: 0 };
  private pointer = { x: 0, y: 0, tx: 0, ty: 0, strength: 0, tStrength: 0 };
  private mobile = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private reducedMotion: boolean,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);

    this.mobile = window.matchMedia('(max-width: 760px)').matches;
    const count = this.mobile ? 18000 : 42000;
    const rand = mulberry32(20261204);

    const a = thoughtCloud(count, rand);
    const engine = gears(count, rand);
    this.geometry.setAttribute('position', new BufferAttribute(a, 3));
    this.geometry.setAttribute('aA', new BufferAttribute(a, 3));
    const stack = moduleStack(count, rand);
    this.geometry.setAttribute('aB', new BufferAttribute(stack.positions, 3));
    this.geometry.setAttribute('aSlab', new BufferAttribute(stack.slab, 1));
    const mind = anatomicalBrain(count, rand);
    this.geometry.setAttribute('aC', new BufferAttribute(mind.positions, 3));
    this.geometry.setAttribute('aShade', new BufferAttribute(mind.shade, 1));
    this.geometry.setAttribute('aD', new BufferAttribute(engine.positions, 3));
    this.geometry.setAttribute('aGear', new BufferAttribute(engine.gear, 3));
    const seeds = new Float32Array(count);
    const accents = new Float32Array(count);
    const tints = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i] = rand();
      accents[i] = rand() < 0.055 ? 1 : 0;
      tints[i] = Math.pow(rand(), 2.2);
    }
    this.geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    this.geometry.setAttribute('aAccent', new BufferAttribute(accents, 1));
    this.geometry.setAttribute('aTint', new BufferAttribute(tints, 1));

    this.material = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uProgress: { value: 0 },
        uGear: { value: 0 },
        uAssemble: { value: 0 },
        uSlabFrom: {
          value: [
            new Vector3(-4.5, -1.5, 0.5),
            new Vector3(4.5, 0.4, -1.0),
            new Vector3(-1.0, 3.6, 1.5),
            new Vector3(3.5, 2.8, 2.0),
            new Vector3(-3.5, 3.2, -2.0),
            new Vector3(4.0, -1.8, 1.0),
          ],
        },
        uTime: { value: 0 },
        uSize: { value: this.mobile ? 18 : 17 },
        uPixelRatio: { value: 1 },
        uPointer: { value: [0, 0] },
        uPointerStrength: { value: 0 },
        uAspect: { value: 1 },
        uOpacity: { value: 0.9 },
        uVelocity: { value: 0 },
        uFocus: { value: 7.5 },
        uBone: { value: new Color('#f1ebdf') },
        uCool: { value: new Color('#8f98a6') },
        uSignal: { value: new Color('#ff5a1f') },
      },
    });
    const points = new Points(this.geometry, this.material);
    points.frustumCulled = false;
    this.group.add(points);
    this.scene.add(this.group);

    // Background dust for depth and scroll parallax.
    const dustCount = this.mobile ? 900 : 2200;
    const dust = new Float32Array(dustCount * 3);
    const dustSeed = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dust[i * 3] = (rand() - 0.5) * 24;
      dust[i * 3 + 1] = (rand() - 0.5) * 18;
      dust[i * 3 + 2] = -rand() * 18 + 2;
      dustSeed[i] = rand();
    }
    this.dustGeometry.setAttribute('position', new BufferAttribute(dust, 3));
    this.dustGeometry.setAttribute('aSeed', new BufferAttribute(dustSeed, 1));
    this.dustMaterial = new ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uScroll: { value: 0 },
        uOpacity: { value: 0.55 },
        uBone: { value: new Color('#ece6da') },
      },
    });
    const dustPoints = new Points(this.dustGeometry, this.dustMaterial);
    dustPoints.frustumCulled = false;
    this.scene.add(dustPoints);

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
        { x: 0, y: 0.35, scale: 0.78, opacity: 0.66, cam: [0, 0, 7.5], tiltX: 0, facing: 0, yaw: 0 },
        { x: 0, y: 0, scale: 0.6, opacity: 0.42, cam: [0, 0.3, 7.6], tiltX: 0.5, facing: 1, yaw: 0.6 },
        { x: 0, y: 0.1, scale: 0.8, opacity: 1.3, cam: [0, 0.2, 7.2], tiltX: 0.12, facing: 0, yaw: 0 },
        { x: 0, y: 0.2, scale: 0.72, opacity: 0.4, cam: [0, 0, 7.4], tiltX: 0, facing: 1, yaw: 0 },
      ];
    }
    return [
      { x: 1.25, y: 0.1, scale: 1.05, opacity: 0.95, cam: [0, 0, 7.5], tiltX: 0, facing: 0, yaw: 0 },
      { x: 1.0, y: -0.05, scale: 0.95, opacity: 0.62, cam: [0, 0.4, 7.2], tiltX: 0.55, facing: 1, yaw: 0.6 },
      { x: 1.05, y: 0.05, scale: 1.1, opacity: 1.7, cam: [0.4, 0.3, 7.0], tiltX: 0.12, facing: 0, yaw: 0 },
      { x: 1.2, y: 0.05, scale: 1.0, opacity: 0.5, cam: [0, -0.2, 7.0], tiltX: 0, facing: 1, yaw: 0 },
    ];
  }

  setProgress(p: number) {
    this.targetProgress = Math.max(0, Math.min(p, 3));
    if (this.reducedMotion) {
      this.progress = this.targetProgress;
      this.renderOnce();
    }
  }

  /** Page scroll position (0–1) and Lenis velocity (px/frame) drive spin, parallax and turbulence. */
  setScroll(progress: number, velocity: number) {
    this.scroll.target = progress;
    this.scroll.vTarget = Math.min(Math.abs(velocity) / 40, 1);
  }

  /** 0..1 progress through the Projects section: drives the slab assembly. */
  setAssemble(p: number) {
    this.assemble.target = Math.max(0, Math.min(p, 1));
    if (this.reducedMotion) {
      this.assemble.current = 1;
      this.renderOnce();
    }
  }

  /** Jump straight to a chapter state and draw one frame (used for debugging and static renders). */
  snapTo(p: number, assemble?: number) {
    this.targetProgress = this.progress = p;
    if (assemble !== undefined) this.assemble.target = this.assemble.current = assemble;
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
    const s = this.scroll;
    s.current += (s.target - s.current) * (1 - Math.pow(0.004, dt));
    this.assemble.current += (this.assemble.target - this.assemble.current) * (1 - Math.pow(0.003, dt));
    s.velocity += (s.vTarget - s.velocity) * (1 - Math.pow(0.02, dt));
    s.vTarget *= Math.pow(0.05, dt); // decays when Lenis stops reporting
    const p = this.pointer;
    p.x += (p.tx - p.x) * k;
    p.y += (p.ty - p.y) * k;
    p.strength += (p.tStrength - p.strength) * (1 - Math.pow(0.02, dt));

    // idle spin plus extra from scroll speed; the brain (Mind stage) turns noticeably faster
    const mindWeight = Math.max(0, 1 - Math.abs(this.progress - 2));
    this.spin += dt * (0.06 + mindWeight * 0.32 + s.velocity * 0.9);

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
    const s = this.scroll;
    const p = this.pointer;

    this.group.position.set(lerp(a.x, b.x, e), lerp(a.y, b.y, e), 0);
    this.group.scale.setScalar(lerp(a.scale, b.scale, e));
    // Orbiting stages turn with scroll (1.5 turns over the page). Facing stages snap to the
    // nearest front-on angle (a whole number of turns away, so it looks identical) plus a sway.
    const orbit = this.spin + s.current * Math.PI * 3;
    const front =
      Math.round(orbit / (Math.PI * 2)) * Math.PI * 2 + lerp(a.yaw, b.yaw, e) + Math.sin(time * 0.25) * 0.28 + p.x * 0.25;
    const facing = lerp(a.facing, b.facing, e);
    this.group.rotation.y = lerp(orbit, front, facing);
    this.group.rotation.x = lerp(a.tiltX, b.tiltX, e) - p.y * 0.12 + s.velocity * 0.15;
    this.group.rotation.z = p.x * 0.05;

    // camera glides between chapter viewpoints, with a slow dolly over the whole page
    const dolly = Math.sin(s.current * Math.PI) * 0.6;
    this.camera.position.set(
      lerp(a.cam[0], b.cam[0], e) + p.x * 0.25,
      lerp(a.cam[1], b.cam[1], e) + p.y * 0.15,
      lerp(a.cam[2], b.cam[2], e) - dolly,
    );
    this.lookAt.set(this.group.position.x * 0.35, this.group.position.y * 0.5, 0);
    this.camera.lookAt(this.lookAt);

    const u = this.material.uniforms;
    u.uProgress.value = this.progress;
    // gears turn slowly on their own and much faster with scroll
    u.uGear.value = time * 0.25 + s.current * 14;
    u.uAssemble.value = this.reducedMotion ? 1 : this.assemble.current;
    u.uTime.value = time;
    u.uOpacity.value = lerp(a.opacity, b.opacity, e);
    u.uPointer.value = [p.x, p.y];
    u.uPointerStrength.value = p.strength;
    u.uVelocity.value = s.velocity;
    u.uFocus.value = this.camera.position.distanceTo(this.group.position);

    const du = this.dustMaterial.uniforms;
    du.uTime.value = time;
    du.uScroll.value = s.current;
  }

  private renderOnce() {
    this.spin = 0.6;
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
    this.dustMaterial.uniforms.uPixelRatio.value = dpr;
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
    this.dustGeometry.dispose();
    this.dustMaterial.dispose();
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
