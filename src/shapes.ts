/**
 * Procedural point clouds for each chapter of the page.
 * Every shape returns `count * 3` floats so the shader can morph between them 1:1.
 *
 *   0 Thought   — a folded, soft cloud (an idea before it has a shape)
 *   1 Structure — six project slabs that fly in and lock into a stack
 *   2 Mind      — a brain: winding gyri, Sylvian fissure, temporal lobe, cerebellum, one surface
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

export type StackCloud = { positions: Float32Array; slab: Float32Array };

export const SLABS = 6;

/**
 * Six stacked slabs, one per project (bottom = first card). Each top face carries its own
 * pattern so the layers read as different modules. `slab` holds the index; the shader flies
 * each slab in from its own direction and locks it into place as the Projects section scrolls.
 */
export function moduleStack(count: number, rand: Rand): StackCloud {
  const positions = new Float32Array(count * 3);
  const slab = new Float32Array(count);
  const W = 2.5;
  const D = 1.55;
  const Hs = 0.16;
  const gap = 0.3;
  const y0 = -0.77; // keeps the taller stack centred

  // circuit traces for the last slab: fixed manhattan segments in top-face uv space
  const traces: [number, number, number, number][] = [];
  for (let t = 0; t < 14; t++) {
    const u = 0.08 + rand() * 0.84;
    const v = 0.08 + rand() * 0.84;
    const horiz = rand() < 0.5;
    const len = 0.15 + rand() * 0.4;
    traces.push(horiz ? [u, v, Math.min(0.94, u + len), v] : [u, v, u, Math.min(0.94, v + len)]);
  }

  /** Is (u, v) on slab k's pattern? */
  const onPattern = (k: number, u: number, v: number): boolean => {
    switch (k) {
      case 0: // grid
        return Math.abs(((u * 8) % 1) - 0.5) > 0.44 || Math.abs(((v * 5) % 1) - 0.5) > 0.44;
      case 1: // concentric rings
        return Math.abs(((Math.hypot((u - 0.5) * 1.6, v - 0.5) * 9) % 1) - 0.5) > 0.38;
      case 2: // dot matrix
        return Math.hypot(((u * 12) % 1) - 0.5, ((v * 7) % 1) - 0.5) < 0.16;
      case 3: // diagonal hatching
        return Math.abs((((u * 1.6 + v) * 7) % 1) - 0.5) > 0.42;
      case 4: // nested frames
        return Math.abs(((Math.max(Math.abs(u - 0.5) * 1.6, Math.abs(v - 0.5)) * 9) % 1) - 0.5) > 0.4;
      default: // circuit traces with pads
        for (const [u1, v1, u2, v2] of traces) {
          const du = u2 - u1;
          const dv = v2 - v1;
          const t = Math.max(0, Math.min(1, ((u - u1) * du + (v - v1) * dv) / (du * du + dv * dv || 1)));
          const dd = Math.hypot(u - (u1 + du * t), v - (v1 + dv * t));
          if (dd < 0.008 || Math.hypot(u - u2, v - v2) < 0.025) return true;
        }
        return false;
    }
  };

  let i = 0;
  while (i < count) {
    const k = Math.floor(rand() * SLABS);
    const patternShare = k === SLABS - 1 ? 0.62 : 0.3;
    const yc = y0 + k * gap;
    const r = rand();
    let x: number;
    let y: number;
    let z: number;
    if (r < 0.92 - patternShare) {
      // the 12 box edges
      const e = Math.floor(rand() * 12);
      const t = rand();
      const sx = e & 1 ? 1 : -1;
      const sz = e & 2 ? 1 : -1;
      if (e < 4) {
        x = (t - 0.5) * W;
        y = yc + (e & 1 ? Hs : -Hs) / 2;
        z = sz * D * 0.5;
      } else if (e < 8) {
        x = sx * W * 0.5;
        y = yc + (e & 2 ? Hs : -Hs) / 2;
        z = (t - 0.5) * D;
      } else {
        x = sx * W * 0.5;
        y = yc + (t - 0.5) * Hs;
        z = sz * D * 0.5;
      }
    } else if (r < 0.92) {
      // top-face pattern: retry within this slab so sparse patterns keep their share of points
      let u = rand();
      let v = rand();
      for (let tries = 0; tries < 400 && !onPattern(k, u, v); tries++) {
        u = rand();
        v = rand();
      }
      x = (u - 0.5) * W * 0.94;
      y = yc + Hs / 2;
      z = (v - 0.5) * D * 0.94;
    } else {
      // sparse side faces
      const u = rand();
      const front = rand() < 0.5;
      x = front ? (u - 0.5) * W : (rand() < 0.5 ? -1 : 1) * W * 0.5;
      z = front ? (rand() < 0.5 ? -1 : 1) * D * 0.5 : (u - 0.5) * D;
      y = yc + (rand() - 0.5) * Hs;
    }
    const j = 0.006;
    positions[i * 3] = x + (rand() - 0.5) * j;
    positions[i * 3 + 1] = y + (rand() - 0.5) * j;
    positions[i * 3 + 2] = z + (rand() - 0.5) * j;
    slab[i] = k;
    i++;
  }
  return { positions, slab };
}

/* ---------------------------------------------------------------- 2 Mind */

/** Classic 3D gradient noise (Perlin), seeded from `rand`. Returns roughly -1..1. */
function makeNoise(rand: Rand) {
  const p = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h: number, x: number, y: number, z: number) => {
    const g = h & 15;
    const u = g < 8 ? x : y;
    const v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return ((g & 1) === 0 ? u : -u) + ((g & 2) === 0 ? v : -v);
  };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return (x: number, y: number, z: number) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = p[X] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const B = p[X + 1] + Y;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u), lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
      lerp(
        lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u),
        lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u),
        v,
      ),
      w,
    );
  };
}

export type BrainCloud = { positions: Float32Array; shade: Float32Array };

/**
 * A brain modelled on a lateral-view reference: thick winding gyri separated by narrow, deep
 * sulci, a pronounced lateral (Sylvian) fissure with the temporal lobe bulging below it, and a
 * cerebellum grown out of the same surface at the lower back (fine folia, no separate lobes).
 * Gyri come from the zero-crossings of domain-warped 3D noise; each gyrus is pushed outward with a
 * rounded profile and shaded brightest along its crest, so the folds read as raised tubes.
 * `shade` (0..1) carries that crest shading plus a fixed light.
 */
export function anatomicalBrain(count: number, rand: Rand): BrainCloud {
  const positions = new Float32Array(count * 3);
  const shade = new Float32Array(count);
  const noise = makeNoise(rand);
  const light = [0.4, 0.75, 0.55];
  const ll = Math.hypot(light[0], light[1], light[2]);
  const L = light.map((v) => v / ll);

  let i = 0;
  while (i < count) {
    let px: number;
    let py: number;
    let pz: number;
    let sh: number;

    {
      // ---- one continuous surface per hemisphere (outer side), front = +x
      const side = rand() < 0.5 ? -1 : 1;
      const [dx, dy, dz0] = randomDir(rand);
      const dz = Math.abs(dz0) * side;
      const ex = dx > 0 ? 1.36 : 1.26; // fuller frontal lobe
      const ey = dy < 0 ? 0.74 : 1.0 - 0.08 * Math.max(0, -dx); // dome lowers toward the occipital lobe
      const ez = 0.6 + 0.06 * Math.max(0, dy);
      let x = dx * ex;
      let y = dy * ey;
      let z = dz * ez;
      // frontal lobe underside sits a little higher than the temporal lobe
      if (dx > 0.35 && dy < -0.15) y *= 0.82;
      // temporal lobe: bulges down and out below the fissure
      const temporal = Math.exp(-((dx - 0.05) ** 2) * 3.2 - (dy + 0.62) ** 2 * 7);
      y -= temporal * 0.12;
      z += side * temporal * 0.1;
      // cerebellum, grown out of the same surface at the lower back (no separate lobes)
      const cereb = Math.exp(-((dx + 0.78) ** 2) * 7 - (dy + 0.62) ** 2 * 9);
      x -= cereb * 0.1;
      y -= cereb * 0.1;

      // gyri: zero-crossings of domain-warped noise give thick, winding folds
      const w = 0.75 * noise(x * 1.4 + 7, y * 1.4 + 1, z * 1.4 + side * 5);
      const n = noise(x * 3.2 + w, y * 3.2 + w * 0.8 + 2, z * 3.2 + side * 9 - w);
      const a = Math.abs(n);
      let groove = Math.max(0, 1 - a / 0.075); // 1 at the centre of a sulcus
      let crest = Math.sqrt(Math.min(1, a / 0.2)); // rounded gyrus profile: 0 at edges, 1 on top
      // in the cerebellum region the folds become fine horizontal folia
      if (cereb > 0.08) {
        const f = Math.abs(Math.sin((y + 0.04 * Math.sin(z * 6)) * 46));
        const k = Math.min(1, (cereb - 0.08) / 0.3);
        groove = groove * (1 - k) + Math.max(0, 1 - f / 0.22) * k;
        crest = crest * (1 - k) + Math.sqrt(Math.min(1, f / 0.6)) * k * 0.8;
      }

      // lateral (Sylvian) fissure: deep groove rising from the front-bottom toward the back-middle
      const fy = -0.28 + (0.75 - x) * 0.22;
      if (x > -0.45 && x < 0.95 && dz0 !== 0) {
        const fis = Math.exp(-(((y - fy) / 0.06) ** 2));
        groove = Math.max(groove, fis);
        crest *= 1 - fis;
      }
      // points gather on the gyrus crests and thin out toward the sulci, so each fold reads as a tube
      if (rand() < groove * 0.95) continue;
      if (rand() > 0.12 + 0.88 * crest) continue;

      // push along the surface normal: crests out, sulci in
      const nx = dx / ex;
      const ny = dy / ey;
      const nz = dz / ez;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const disp = 0.1 * crest - 0.12 * groove - 0.05;
      x += (nx / nl) * disp;
      y += (ny / nl) * disp;
      z += (nz / nl) * disp;

      const lambert = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl);
      sh = (0.4 + 0.6 * lambert) * (0.22 + 0.78 * crest) * (1 - 0.8 * groove);
      px = x + 0.08;
      py = y + 0.14;
      pz = z + side * 0.035; // longitudinal fissure between the hemispheres
    }
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    shade[i] = sh;
    i++;
  }
  return { positions, shade };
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
