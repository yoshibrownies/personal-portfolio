/**
 * Procedural point clouds for each chapter of the page.
 * Every shape returns `count * 3` floats so the shader can morph between them 1:1.
 *
 *   0 Thought   — a folded, two-lobed "brain" cloud
 *   1 Structure — a tilted wave lattice (code, grids, systems)
 *   2 Identity  — a double helix (biology, the "who")
 *   3 Signal    — a thin ring, an open door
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

export function brain(count: number, rand: Rand): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = randomDir(rand);
    // gyri-like folds
    const fold = 1 + 0.07 * Math.sin(x * 11 + y * 7) * Math.sin(z * 13 - y * 5) + 0.04 * Math.sin(y * 23 + z * 17);
    // surface-heavy distribution with a thin interior haze
    const shell = rand() < 0.72 ? 0.93 + rand() * 0.07 : Math.cbrt(rand()) * 0.9;
    const r = 1.35 * fold * shell;
    const side = Math.sign(x) || 1;
    out[i * 3] = x * r * 1.18 + side * 0.07; // longitudinal fissure
    out[i * 3 + 1] = y * r * 0.86 + (y < -0.4 ? 0.12 * y : 0);
    out[i * 3 + 2] = z * r * 1.02;
  }
  return out;
}

export function lattice(count: number, rand: Rand): Float32Array {
  const out = new Float32Array(count * 3);
  const lines = 26;
  const size = 4.2;
  const tilt = -0.95;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  for (let i = 0; i < count; i++) {
    const alongX = i % 2 === 0;
    const k = Math.floor(rand() * lines);
    const a = (k / (lines - 1) - 0.5) * size;
    const b = (rand() - 0.5) * size;
    const px = alongX ? b : a;
    const pz = alongX ? a : b;
    const py = 0.22 * Math.sin(px * 1.6) * Math.cos(pz * 1.3);
    // rotate around X so the grid reads as a floor receding into depth
    out[i * 3] = px;
    out[i * 3 + 1] = py * ct - pz * st - 0.2;
    out[i * 3 + 2] = py * st + pz * ct;
  }
  return out;
}

export function helix(count: number, rand: Rand): Float32Array {
  const out = new Float32Array(count * 3);
  const length = 5.2;
  const turns = 3.2;
  const radius = 0.62;
  for (let i = 0; i < count; i++) {
    const t = rand();
    const ang = t * turns * Math.PI * 2;
    const x = (t - 0.5) * length;
    const pick = rand();
    let y: number;
    let z: number;
    if (pick < 0.78) {
      const phase = pick < 0.39 ? 0 : Math.PI;
      const jitter = 0.05;
      y = Math.cos(ang + phase) * radius + (rand() - 0.5) * jitter;
      z = Math.sin(ang + phase) * radius + (rand() - 0.5) * jitter;
    } else {
      // base-pair rungs
      const rungT = Math.round(t * 48) / 48;
      const rAng = rungT * turns * Math.PI * 2;
      const s = rand() * 2 - 1;
      y = Math.cos(rAng) * radius * s;
      z = Math.sin(rAng) * radius * s;
      out[i * 3] = (rungT - 0.5) * length;
      out[i * 3 + 1] = y;
      out[i * 3 + 2] = z;
      continue;
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

export function ring(count: number, rand: Rand): Float32Array {
  const out = new Float32Array(count * 3);
  const R = 1.75;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const spread = rand() < 0.9 ? 0.035 : 0.35;
    const r = R + (rand() - 0.5) * spread * 2;
    out[i * 3] = Math.cos(a) * r;
    out[i * 3 + 1] = Math.sin(a) * r;
    out[i * 3 + 2] = (rand() - 0.5) * spread;
  }
  return out;
}
