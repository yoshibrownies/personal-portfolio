/**
 * Procedural point clouds for each chapter of the page.
 * Every shape returns `count * 3` floats so the shader can morph between them 1:1.
 *
 *   0 Thought   — a folded, soft cloud (an idea before it has a shape)
 *   1 Structure — a git commit graph: main, feature branches, merges, one open branch
 *   2 Mind      — an anatomical brain: two hemispheres with gyri, cerebellum, brainstem
 *   3 Engine    — two meshing gears (they turn in the shader as you scroll)
 */

type Rand = () => number;

/** Small deterministic PRNG so the field looks the same on every load. */
export function mulberry32(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomDir(rand: Rand): [number, number, number] {
  const u = rand() * 2 - 1;
  const th = rand() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return [s * Math.cos(th), u, s * Math.sin(th)];
}

/* ---------------------------------------------------------------- 0 Thought */

export function thoughtCloud(count: number, rand: Rand): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = randomDir(rand);
    const fold = 1 + 0.07 * Math.sin(x * 11 + y * 7) * Math.sin(z * 13 - y * 5) + 0.04 * Math.sin(y * 23 + z * 17);
    const shell = rand() < 0.72 ? 0.93 + rand() * 0.07 : Math.cbrt(rand()) * 0.9;
    const r = 1.35 * fold * shell;
    const side = Math.sign(x) || 1;
    out[i * 3] = x * r * 1.18 + side * 0.07;
    out[i * 3 + 1] = y * r * 0.86 + (y < -0.4 ? 0.12 * y : 0);
    out[i * 3 + 2] = z * r * 1.02;
  }
  return out;
}

/* ---------------------------------------------------------------- 1 Structure */

type Branch = { from: number; to: number; lane: [number, number]; open?: boolean };

/** Smooth lane change used where a branch leaves or rejoins main. */
const ease = (t: number) => t * t * (3 - 2 * t);

export function commitGraph(count: number, rand: Rand): Float32Array {
  const out = new Float32Array(count * 3);
  const x0 = -2.5;
  const x1 = 2.5;
  const mainY = -0.75;
  const step = 0.42; // spacing between commits
  const branches: Branch[] = [
    { from: -2.1, to: -0.4, lane: [0.25, 0.35] },
    { from: -1.25, to: 1.3, lane: [1.05, -0.3] },
    { from: 0.45, to: 2.3, lane: [0.35, -0.55] },
    { from: 1.6, to: 2.5, lane: [-1.6, 0.25], open: true }, // an open pull request
  ];
  const changeLen = 0.45;

  /** Position along a branch at x: leaves main, runs in its lane, rejoins (unless open). */
  const branchAt = (b: Branch, x: number): [number, number, number] => {
    let t = 1;
    if (x < b.from + changeLen) t = ease(Math.max(0, (x - b.from) / changeLen));
    if (!b.open && x > b.to - changeLen) t = Math.min(t, ease(Math.max(0, (b.to - x) / changeLen)));
    return [x, mainY + (b.lane[0] - mainY) * t, b.lane[1] * t];
  };

  // commit nodes: on main every `step`, on branches inside their lane
  const nodes: [number, number, number, number][] = []; // x, y, z, radius
  for (let x = x0; x <= x1 + 1e-6; x += step) nodes.push([x, mainY, 0, 0.085]);
  for (const b of branches) {
    const end = b.open ? b.to : b.to - changeLen;
    for (let x = b.from + changeLen + 0.1; x <= end + 1e-6; x += step) {
      const [px, py, pz] = branchAt(b, x);
      nodes.push([px, py, pz, 0.075]);
    }
  }

  for (let i = 0; i < count; i++) {
    let px: number;
    let py: number;
    let pz: number;
    const r = rand();
    if (r < 0.5) {
      // node: a small hollow sphere with a bright core
      const n = nodes[Math.floor(rand() * nodes.length)];
      const [dx, dy, dz] = randomDir(rand);
      const rad = n[3] * (rand() < 0.8 ? 1 : rand() * 0.5);
      px = n[0] + dx * rad;
      py = n[1] + dy * rad;
      pz = n[2] + dz * rad;
    } else if (r < 0.68) {
      // main line
      px = x0 + rand() * (x1 - x0);
      py = mainY;
      pz = 0;
    } else {
      // branch edges, including the curves that leave and rejoin main
      const b = branches[Math.floor(rand() * branches.length)];
      const x = b.from + rand() * (b.to - b.from);
      [px, py, pz] = branchAt(b, x);
    }
    const j = 0.012;
    out[i * 3] = px + (rand() - 0.5) * j;
    out[i * 3 + 1] = py + 0.55 + (rand() - 0.5) * j; // lift so the graph sits centred
    out[i * 3 + 2] = pz + (rand() - 0.5) * j;
  }
  return out;
}

/* ---------------------------------------------------------------- 2 Mind */

/**
 * Fold pattern for the cortex. Contour bands of a smooth, warped 3D field give
 * meandering ridge lines that read as gyri; returns ~1 on a ridge, ~0 in a sulcus.
 */
function gyri(x: number, y: number, z: number): number {
  const f =
    Math.sin(4.6 * x + 1.9 * Math.sin(3.1 * y + 0.7)) +
    Math.sin(4.9 * y + 1.7 * Math.sin(3.3 * z + 1.3)) +
    Math.sin(5.2 * z + 1.8 * Math.sin(2.9 * x + 2.1));
  const band = Math.abs((((f * 1.35) % 1) + 1) % 1 - 0.5); // 0 at the centre of a contour band
  return Math.max(0, 1 - band / 0.17);
}

export function anatomicalBrain(count: number, rand: Rand): Float32Array {
  const out = new Float32Array(count * 3);
  let i = 0;
  while (i < count) {
    const r = rand();
    let px: number;
    let py: number;
    let pz: number;

    if (r < 0.82) {
      // cerebrum: two half-ellipsoids with a flat base, taller at the back of the frontal lobe
      const side = rand() < 0.5 ? -1 : 1;
      const [dx, dy, dz0] = randomDir(rand);
      const dz = Math.abs(dz0) * side; // each hemisphere's outer surface faces away from the midline
      const ex = 1.55;
      const ey = dy < 0 ? 0.62 : 1.0 + 0.08 * Math.cos(dx * 2.2);
      const ez = 0.64;
      let x = dx * ex;
      let y = dy * ey;
      let z = dz * ez;
      // temporal lobe: bulge down and out at the lower front-middle
      const temporal = Math.exp(-((dx - 0.15) ** 2) * 7 - (dy + 0.5) ** 2 * 9);
      y -= temporal * 0.22;
      z += side * temporal * 0.1;
      // keep most points on the ridges; a thin even layer keeps the volume readable
      const g = gyri(x, y, z);
      if (rand() > 0.08 + 0.92 * g) continue;
      const lift = 1 + 0.035 * g; // ridges stand slightly proud of the sulci
      x *= lift;
      y *= lift;
      z = z * lift + side * 0.045; // longitudinal fissure
      px = x + 0.1;
      py = y + 0.22;
      pz = z;
    } else if (r < 0.95) {
      // cerebellum: two small lobes tucked under the back, with fine horizontal folia
      const side = rand() < 0.5 ? -1 : 1;
      const [dx, dy, dz] = randomDir(rand);
      const x = dx * 0.5;
      const y = dy * 0.34;
      const z = dz * 0.42 + side * 0.3;
      const folia = Math.abs(Math.sin((y + 0.02 * Math.sin(z * 9)) * 42));
      if (rand() > 0.12 + 0.88 * (1 - folia)) continue;
      px = x - 0.98;
      py = y - 0.48;
      pz = z;
    } else {
      // brainstem: a short tapered column angling down and back
      const t = rand();
      const a = rand() * Math.PI * 2;
      const rad = 0.15 - t * 0.04;
      px = -0.3 - t * 0.18 + Math.cos(a) * rad;
      py = -0.38 - t * 0.68;
      pz = Math.sin(a) * rad;
    }
    out[i * 3] = px;
    out[i * 3 + 1] = py;
    out[i * 3 + 2] = pz;
    i++;
  }
  return out;
}

/* ---------------------------------------------------------------- 3 Engine */

export type GearCloud = { positions: Float32Array; gear: Float32Array };

/**
 * Two meshing spur gears. `gear` holds, per point, the gear centre (x, y) and its
 * rotation ratio, so the shader can spin each gear about its own axis in opposite directions.
 */
export function gears(count: number, rand: Rand): GearCloud {
  const positions = new Float32Array(count * 3);
  const gear = new Float32Array(count * 3);
  const R1 = 1.0;
  const T1 = 15;
  const R2 = (R1 * 10) / 15;
  const T2 = 10;
  const c1: [number, number] = [-0.62, 0.32];
  const ang = -0.45;
  const c2: [number, number] = [c1[0] + (R1 + R2) * Math.cos(ang), c1[1] + (R1 + R2) * Math.sin(ang)];
  const defs = [
    { c: c1, R: R1, T: T1, ratio: 1, phase: 0 },
    // gear 2 turns the other way, faster, offset half a tooth so the teeth interlock
    { c: c2, R: R2, T: T2, ratio: -T1 / T2, phase: Math.PI / T2 + ang * (1 + T1 / T2) },
  ];
  const depth = 0.2;

  /** Tooth profile: radius at angle a (trapezoid teeth). */
  const profile = (R: number, T: number, a: number) => {
    const h = 0.13;
    const u = ((((a * T) / (Math.PI * 2)) % 1) + 1) % 1; // 0..1 across one tooth
    let k: number;
    if (u < 0.15) k = u / 0.15;
    else if (u < 0.45) k = 1;
    else if (u < 0.6) k = 1 - (u - 0.45) / 0.15;
    else k = 0;
    return R - h * 0.5 + h * k;
  };

  for (let i = 0; i < count; i++) {
    const g = rand() < 0.62 ? defs[0] : defs[1];
    const r = rand();
    let lx: number;
    let ly: number;
    let lz: number;
    if (r < 0.55) {
      // toothed rim, extruded front and back
      const a = rand() * Math.PI * 2;
      const rad = profile(g.R, g.T, a - g.phase) - (rand() < 0.75 ? 0 : rand() * 0.12);
      lx = Math.cos(a) * rad;
      ly = Math.sin(a) * rad;
      lz = (rand() < 0.5 ? -1 : 1) * depth * 0.5 * (rand() < 0.7 ? 1 : rand());
    } else if (r < 0.72) {
      // inner rim
      const a = rand() * Math.PI * 2;
      const rad = g.R * 0.72;
      lx = Math.cos(a) * rad;
      ly = Math.sin(a) * rad;
      lz = (rand() - 0.5) * depth;
    } else if (r < 0.9) {
      // spokes
      const spokes = 5;
      const s = Math.floor(rand() * spokes);
      const a = (s / spokes) * Math.PI * 2 + g.phase;
      const t = g.R * (0.24 + rand() * 0.48);
      const w = (rand() - 0.5) * 0.09;
      lx = Math.cos(a) * t - Math.sin(a) * w;
      ly = Math.sin(a) * t + Math.cos(a) * w;
      lz = (rand() - 0.5) * depth * 0.7;
    } else {
      // hub with an axle hole
      const a = rand() * Math.PI * 2;
      const rad = g.R * (0.12 + rand() * 0.12);
      lx = Math.cos(a) * rad;
      ly = Math.sin(a) * rad;
      lz = (rand() - 0.5) * depth * 1.3;
    }
    positions[i * 3] = g.c[0] + lx;
    positions[i * 3 + 1] = g.c[1] + ly;
    positions[i * 3 + 2] = lz;
    gear[i * 3] = g.c[0];
    gear[i * 3 + 1] = g.c[1];
    gear[i * 3 + 2] = g.ratio;
  }
  return { positions, gear };
}
