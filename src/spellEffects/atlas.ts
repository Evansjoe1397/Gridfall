import * as THREE from 'three';

/** All pictures the effects use are painted here at load: nothing to download. */

export const CELL = {
  glow: 0, spark: 1, star: 2, puff: 3, wisp: 4, flake: 5, shard: 6, feather: 7,
  ring: 8, streak: 9, petal: 10, rays: 11, ember: 12, smoke: 13, bubble: 14, cross: 15,
  rune: 16, // 16 … 31 arcane runes
  holy: 32, // 32 … 39 church marks
} as const;

export const GRID = 8;
const SIZE = 128;

export function random(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Value noise that repeats every `period` cells. */
function lattice(seed: number, period: number): (x: number, y: number) => number {
  const next = random(seed), grid = new Float32Array(period * period).map(() => next());
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    const a = ((i % period) + period) % period, b = (a + 1) % period, c = ((j % period) + period) % period * period, d = (((j + 1) % period) + period) % period * period;
    const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
    return (grid[a + c]! * (1 - s) + grid[b + c]! * s) * (1 - t) + (grid[a + d]! * (1 - s) + grid[b + d]! * s) * t;
  };
}

function fbm(seed: number, period: number, octaves: number): (x: number, y: number) => number {
  const layers = Array.from({ length: octaves }, (_, k) => lattice(seed + k * 17, period << k));
  return (x, y) => { let sum = 0, gain = .5, total = 0; layers.forEach((layer, k) => { sum += layer(x * (1 << k), y * (1 << k)) * gain; total += gain; gain *= .5; }); return sum / total; };
}

type Stroke = readonly [number, number, number, number];
const segment = (x: number, y: number, [ax, ay, bx, by]: Stroke): number => {
  const px = x - ax, py = y - ay, qx = bx - ax, qy = by - ay, h = clamp((px * qx + py * qy) / (qx * qx + qy * qy || 1));
  return Math.hypot(px - qx * h, py - qy * h);
};

function rune(seed: number): Stroke[] {
  // A tall stem with a few slanted arms, like carved staves.
  const next = random(900 + seed), strokes: Stroke[] = [], two = next() > .55, x = two ? -.26 : (next() - .5) * .3;
  strokes.push([x, -.62, x, .62]);
  if (two) strokes.push([.26, -.62, .26, next() > .5 ? .62 : .1]);
  const arms = 2 + Math.floor(next() * 2);
  for (let k = 0; k < arms; k++) {
    const y = .5 - k * .42 - next() * .1, reach = two ? .52 : (next() > .3 ? .42 : -.42), drop = (next() > .35 ? -1 : 1) * (.2 + next() * .16);
    strokes.push([x, y, x + reach, y + drop]);
    if (next() > .6) strokes.push([x + reach, y + drop, x, y + drop * 2]);
  }
  return strokes;
}

const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 10): Stroke[] => Array.from({ length: n }, (_, k) => {
  const a = from + (to - from) * k / n, b = from + (to - from) * (k + 1) / n;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(b) * r, cy + Math.sin(b) * r] as const;
});

const MARKS: Stroke[][] = [
  [[0, -.66, 0, .66], [-.36, .24, .36, .24]],                                                            // cross
  [[0, -.66, 0, .66], [-.24, .36, .24, .36], [-.42, .1, .42, .1]],                                       // patriarch's cross
  [[0, -.66, 0, .5], ...arc(.17, .36, .2, -Math.PI / 2, Math.PI / 2), [0, .56, .17, .56], [0, .16, .17, .16], [-.36, -.36, .36, .3], [-.36, .3, .36, -.36]], // chi-rho
  [[-.36, -.5, 0, .56], [0, .56, .36, -.5], [-.22, -.1, .22, -.1]],                                       // alpha
  [...arc(0, .1, .4, -.95, Math.PI + .95, 14), [-.24, -.24, -.24, -.46], [-.24, -.46, -.46, -.46], [.24, -.24, .24, -.46], [.24, -.46, .46, -.46]], // omega
  [[0, -.5, 0, .5], [-.5, 0, .5, 0], [-.5, -.16, -.5, .16], [.5, -.16, .5, .16], [-.16, .5, .16, .5], [-.16, -.5, .16, -.5]], // cross potent
  [[0, -.6, 0, .6], ...arc(-.2, .1, .2, 0, Math.PI, 8), ...arc(.2, .1, .2, 0, Math.PI, 8), [-.3, -.26, .3, -.26]], // lily
  [...arc(0, 0, .46, 0, Math.PI * 2, 20), [0, -.46, 0, .46], [-.46, 0, .46, 0]],                          // wheel cross
];

function paint(cell: number): (x: number, y: number) => number {
  const noise = fbm(cell + 3, 4, 4);
  if (cell >= CELL.holy && cell < CELL.holy + MARKS.length) return strokes(MARKS[cell - CELL.holy]!, .052);
  if (cell >= CELL.rune && cell < CELL.rune + 16) return strokes(rune(cell), .05);
  switch (cell) {
    case CELL.glow: return (x, y) => { const r = Math.hypot(x, y); return Math.exp(-r * r * 5.2) * smooth(1, .75, r); };
    case CELL.spark: return (x, y) => { const r = Math.hypot(x, y); return clamp(Math.exp(-r * r * 46) * 1.25 + Math.exp(-r * r * 9) * .32) * smooth(1, .7, r); };
    case CELL.star: return (x, y) => { const r = Math.hypot(x, y), arm = (u: number, v: number): number => Math.exp(-Math.abs(u) * (16 + 60 * Math.abs(v))) * Math.pow(clamp(1 - Math.abs(v)), 2.2); return clamp(arm(x, y) + arm(y, x) + Math.exp(-r * r * 34) * .8) * smooth(1, .9, r); };
    case CELL.rays: return (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); let v = Math.exp(-r * r * 26) * .9; for (let k = 0; k < 8; k++) { const d = Math.abs(Math.atan2(Math.sin(a - k * Math.PI / 4), Math.cos(a - k * Math.PI / 4))); v += Math.exp(-d * r * (k % 2 ? 46 : 30)) * Math.pow(clamp(1 - r / (k % 2 ? .6 : .98)), 1.7) * .8; } return clamp(v); };
    case CELL.puff: return (x, y) => { const r = Math.hypot(x, y), n = noise((x + 1) * 2, (y + 1) * 2); return clamp(smooth(1, .1, r + (n - .5) * 1.1) * (.45 + n * .9)) * smooth(1, .82, r); };
    case CELL.smoke: return (x, y) => { const r = Math.hypot(x * 1.05, y * .95), n = noise((x + 1) * 2, (y + 1) * 2), m = Math.abs(noise((x + 1) * 4 + 3, (y + 1) * 4) * 2 - 1); return clamp(smooth(.98, .25, r + (n - .5) * .9) * (.35 + (1 - m) * .75)) * smooth(1, .85, r); };
    case CELL.wisp: return (x, y) => { const n = noise((x + 1) * 2, (y + 1) * 1.2), d = Math.abs(y + (n - .5) * .9 * (1 - x * x)); return clamp(Math.exp(-d * 9) * smooth(1, .35, Math.abs(x)) * (.4 + n)) * smooth(1, .8, Math.abs(y)); };
    case CELL.flake: return (x, y) => { let best = 9; const r = Math.hypot(x, y); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, u = x * Math.cos(a) + y * Math.sin(a), v = Math.abs(-x * Math.sin(a) + y * Math.cos(a)); best = Math.min(best, segment(u, v, [0, 0, .82, 0]), segment(u, v, [.36, 0, .56, .22]), segment(u, v, [.58, 0, .74, .17])); } return clamp(smooth(.06, .02, best) + Math.exp(-best * 14) * .35 + Math.exp(-r * r * 30) * .3) * smooth(1, .88, r); };
    case CELL.shard: return (x, y) => { const d = Math.abs(x) * 2.7 + Math.abs(y) * 1.08; return clamp(smooth(1, .9, d) * (.45 + .55 * smooth(.02, -.02, x + y * .12) + smooth(.08, 0, Math.abs(x + y * .12)) * .5)); };
    case CELL.feather: return (x, y) => { const spine = .1 * Math.sin(y * 1.5), u = x - spine, width = .3 * Math.pow(clamp((y + .95) / 1.8), .45) * Math.sqrt(clamp(1 - y * 1.06)), edge = Math.abs(u) / Math.max(.001, width), barbs = .72 + .28 * Math.sin((y * 1 - Math.abs(u) * 1.5) * 58), split = noise(3 + y * 3, u < 0 ? 1 : 5) > .74 ? .55 : 1; return clamp(smooth(1, .78, edge) * barbs * split + smooth(.03, .008, Math.abs(u)) * smooth(-.98, -.9, y) * smooth(.9, .7, y)); };
    case CELL.ring: return (x, y) => { const r = Math.hypot(x, y); return clamp(Math.exp(-Math.pow((r - .78) * 20, 2)) + Math.exp(-Math.pow((r - .74) * 6, 2)) * .32) * smooth(1, .93, r); };
    case CELL.streak: return (x, y) => Math.exp(-x * x * 42) * Math.pow(clamp(1 - Math.abs(y)), 1.4);
    case CELL.petal: return (x, y) => { const d = Math.hypot(x * 1.7, y) + .3 * Math.pow(Math.abs(y), 2); return clamp(smooth(.9, .74, d) * (.7 + .3 * smooth(.12, 0, Math.abs(x)))); };
    case CELL.ember: return (x, y) => { const n = noise((x + 1) * 2, (y + 1) * 2), r = Math.hypot(x, y * 1.2); return clamp(smooth(.42, .26, r + (n - .5) * .5) + Math.exp(-r * r * 8) * .3) * smooth(1, .8, r); };
    case CELL.bubble: return (x, y) => { const r = Math.hypot(x, y); return clamp(Math.pow(clamp(r / .86), 5) * smooth(.9, .84, r) + Math.exp(-(Math.pow(x + .32, 2) + Math.pow(y - .36, 2)) * 60) * .8); };
    case CELL.cross: return (x, y) => { const r = Math.hypot(x, y), d = Math.min(segment(x, y, [0, -.66, 0, .62]), segment(x, y, [-.34, .2, .34, .2])); return clamp(smooth(.085, .04, d) + Math.exp(-d * 9) * .36) * smooth(1, .8, r); };
    default: return () => 0;
  }
}

function strokes(list: Stroke[], width: number): (x: number, y: number) => number {
  return (x, y) => { let d = 9; for (const line of list) d = Math.min(d, segment(x, y, line)); return clamp(smooth(width + .02, width - .015, d) + Math.exp(-d * 11) * .34) * smooth(1, .84, Math.max(Math.abs(x), Math.abs(y))); };
}

/** Something made once: about a millisecond at a time with `step` (true while there is more to do), or all at once when it is needed. */
export function gradual<T>(make: () => Generator<void, T>): { step(): boolean; get(): T } {
  let made: { value: T } | undefined, work: Generator<void, T> | undefined;
  const step = (): boolean => { if (made) return false; const next = (work ??= make()).next(); if (next.done) made = { value: next.value }; return !made; };
  return { step, get: () => { while (step()); return made!.value; } };
}

function finish(texture: THREE.DataTexture, repeat: boolean): THREE.DataTexture {
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true; texture.anisotropy = 4; texture.needsUpdate = true;
  return texture;
}

/** Sprite shapes: 8 × 8 cells of 128 pixels, one byte each. */
export const shapes = gradual(function* (): Generator<void, THREE.DataTexture> {
  const data = new Uint8Array((GRID * SIZE) ** 2);
  for (let cell = 0; cell < 40; cell++) {
    yield;
    const draw = paint(cell), ox = cell % GRID * SIZE, oy = Math.floor(cell / GRID) * SIZE;
    for (let j = 2; j < SIZE - 2; j++) for (let i = 2; i < SIZE - 2; i++) data[(oy + j) * GRID * SIZE + ox + i] = Math.round(draw((i + .5) / SIZE * 2 - 1, (j + .5) / SIZE * 2 - 1) * 255);
  }
  return finish(new THREE.DataTexture(data, GRID * SIZE, GRID * SIZE, THREE.RedFormat), false);
});
export const shapeTexture = (): THREE.DataTexture => shapes.get();

/** Tiling clouds: soft (r), finer (g), veins (b), cells (a). */
export const clouds = gradual(function* (): Generator<void, THREE.DataTexture> {
  const n = 256, data = new Uint8Array(n * n * 4), a = fbm(11, 4, 6), b = fbm(47, 8, 5), c = fbm(83, 4, 5), next = random(5);
  const points = Array.from({ length: 64 }, (_, k) => [(k % 8 + next()) / 8, (Math.floor(k / 8) + next()) / 8] as const);
  const stretch = (v: number): number => clamp((v - .5) * 1.9 + .5);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (!i && j % 2) yield;
    const u = i / n, v = j / n, k = (j * n + i) * 4;
    let d1 = 9, d2 = 9;
    for (const [x, y] of points) { const dx = Math.abs(u - x), dy = Math.abs(v - y), d = Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy)); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    data[k] = stretch(a(u * 4, v * 4)) * 255; data[k + 1] = stretch(b(u * 8, v * 8)) * 255;
    data[k + 2] = Math.pow(1 - Math.abs(c(u * 4, v * 4) * 2 - 1), 5) * 255; data[k + 3] = clamp((d2 - d1) * 9) * 255;
  }
  return finish(new THREE.DataTexture(data, n, n, THREE.RGBAFormat), true);
});
export const cloudTexture = (): THREE.DataTexture => clouds.get();
