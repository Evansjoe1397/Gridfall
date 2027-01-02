import * as THREE from 'three';
import { gradual } from './atlas.ts';

/**
 * A left hand seen from the palm (+z), fingers up, about 1.2 from wrist to fingertip, for Magic Hand.
 * It is one closed skin: the shape is written down as distances to bones and pads that melt into each other,
 * then covered with a net of triangles. The joints bend in the vertex shader (`HAND_BEND`).
 */
type P = readonly [number, number, number];
const add = (a: P, b: P, k: number): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: P): P => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x: number): number => Math.min(1, Math.max(0, x)), step = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const melt = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

interface Finger { joints: P[]; radii: number[]; way: P; axis: P }
/** Knuckle, direction and bone lengths; radii at the knuckle, the two joints and the tip. */
const finger = (root: P, way: P, lengths: number[], radii: number[], axis: P): Finger => { const u = unit(way), joints: P[] = [root]; for (const l of lengths) joints.push(add(joints.at(-1)!, u, l)); return { joints, radii, way: u, axis: unit(axis) }; };
const ACROSS: P = [1, 0, 0];
export const FINGERS: readonly Finger[] = [
  finger([-.168, .2, 0], [-.13, 1, .02], [.185, .118, .082], [.058, .05, .044, .034], ACROSS),
  finger([-.053, .225, .004], [-.03, 1, .02], [.205, .135, .088], [.06, .052, .046, .035], ACROSS),
  finger([.06, .208, .002], [.07, 1, .02], [.19, .125, .085], [.057, .049, .043, .033], ACROSS),
  finger([.163, .165, -.004], [.2, 1, .02], [.142, .09, .072], [.049, .042, .036, .028], ACROSS),
  finger([-.1, -.17, .035], [-.62, .78, .16], [.17, .15, .115], [.085, .062, .053, .038], [.62, .58, -.43]),
];

/** A tapering bone; `flat` squeezes it from palm to back. */
function bone(p: P, a: P, b: P, ra: number, rb: number, flat = 1): number {
  const ab = sub(b, a), ap = sub(p, a), h = clamp(dot(ap, ab) / dot(ab, ab)), x = ap[0] - ab[0] * h, y = ap[1] - ab[1] * h, z = (ap[2] - ab[2] * h) / flat;
  return (Math.hypot(x, y, z) - (ra + (rb - ra) * h)) * Math.min(1, flat);
}
function pad(p: P, c: P, r: P): number { const k0 = Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]), k1 = Math.hypot((p[0] - c[0]) / r[0] ** 2, (p[1] - c[1]) / r[1] ** 2, (p[2] - c[2]) / r[2] ** 2); return k1 ? k0 * (k0 - 1) / k1 : -Math.min(...r); }

function fingerDistance(p: P, f: Finger): number {
  let d = 9;
  for (let j = 0; j < 3; j++) { // each bone has its waist, its pad on the palm side and a joint that is a little thicker
    const a = f.joints[j]!, b = f.joints[j + 1]!, ra = f.radii[j]!, rb = f.radii[j + 1]!, mid = add(a, sub(b, a), .5), tip = j === 2;
    d = melt(d, bone(p, a, b, ra * .93, rb * (tip ? .96 : .93), .9), .012);
    d = melt(d, pad(p, [mid[0], mid[1], mid[2] + ra * .3], [ra * .8, Math.hypot(...sub(b, a)) * (tip ? .5 : .36), ra * .72]), .03);
    if (!tip) d = melt(d, pad(p, [b[0], b[1], b[2] - rb * .22], [rb * 1.02, rb * .95, rb * .9]), .03);
  }
  return d;
}
function palmDistance(p: P): number {
  let d = bone(p, [-.085, -.24, 0], [-.145, .17, 0], .085, .077, .74);
  d = melt(d, bone(p, [-.03, -.27, 0], [-.05, .2, 0], .09, .08, .74), .05); d = melt(d, bone(p, [.03, -.27, 0], [.055, .18, 0], .088, .077, .74), .05); d = melt(d, bone(p, [.065, -.24, 0], [.145, .135, 0], .082, .072, .74), .05);
  d = melt(d, pad(p, [-.125, -.1, .05], [.09, .15, .062]), .06); d = melt(d, pad(p, [.115, -.13, .045], [.068, .15, .052]), .06); // the mounds of thumb and little finger
  for (let k = 0; k < 4; k++) { const r = FINGERS[k]!.joints[0]!; d = melt(d, pad(p, [r[0], r[1] - .035, .045], [.055, .04, .03]), .035); d = melt(d, pad(p, [r[0], r[1] + .005, -.04], [.036, .04, .028]), .035); }
  const hollow = pad(p, [.005, -.02, .125], [.085, .14, .07]), cupped = Math.max(d, -hollow); d = d + (cupped - d) * .8;
  return melt(d, bone(p, [0, -.27, -.004], [.006, -.9, -.01], .092, .125, .74), .09); // the wrist, and the forearm it fades into
}
function distance(p: P): number {
  const palm = palmDistance(p); let d = palm;
  FINGERS.forEach((f, i) => { const g = fingerDistance(p, f); d = i === 4 ? Math.min(melt(palm, g, .07), d) : Math.min(d, melt(palm, g, .03)); });
  return d;
}

/** Surface nets: one vertex per cell that the skin passes through, pulled onto the skin. */
function* net(size: number, low: P, high: P): Generator<void, { at: number[]; index: number[] }> {
  const n = low.map((l, i) => Math.ceil((high[i]! - l) / size) + 1) as [number, number, number], [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number): number => i + nx * (j + ny * k), spot = (i: number, j: number, k: number): P => [low[0] + i * size, low[1] + j * size, low[2] + k * size];
  // Far from the skin one sample speaks for its whole block.
  const B = 4; for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const c = distance(spot(i0 + 1.5, j0 + 1.5, k0 + 1.5)), far = Math.abs(c) > size * 6;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) field[id(i, j, k)] = far ? c : distance(spot(i, j, k));
    if (i0 + B >= nx) yield;
  }
  const at: number[] = [], index: number[] = [], cell = new Int32Array(nx * ny * nz).fill(-1);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sum = [0, 0, 0], count = 0;
    for (const d of [1, 2, 4]) for (let corner = 0; corner < 8; corner++) { if (corner & d) continue; const a = [corner & 1, corner >> 1 & 1, corner >> 2 & 1], other = corner | d, b = [other & 1, other >> 1 & 1, other >> 2 & 1], fa = field[id(i + a[0]!, j + a[1]!, k + a[2]!)]!, fb = field[id(i + b[0]!, j + b[1]!, k + b[2]!)]!; if (fa < 0 === fb < 0) continue; const q = fa / (fa - fb); sum = sum.map((s, x) => s + a[x]! + (b[x]! - a[x]!) * q); count++; }
    if (!count) continue;
    cell[id(i, j, k)] = at.length / 3; at.push(low[0] + (i + sum[0]! / count) * size, low[1] + (j + sum[1]! / count) * size, low[2] + (k + sum[2]! / count) * size);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => { if (a < 0 || b < 0 || c < 0 || d < 0) return; index.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const inside = field[id(i, j, k)]! < 0;
    if (inside !== field[id(i + 1, j, k)]! < 0) quad(cell[id(i, j - 1, k - 1)]!, cell[id(i, j, k - 1)]!, cell[id(i, j, k)]!, cell[id(i, j - 1, k)]!, !inside);
    if (inside !== field[id(i, j + 1, k)]! < 0) quad(cell[id(i - 1, j, k - 1)]!, cell[id(i - 1, j, k)]!, cell[id(i, j, k)]!, cell[id(i, j, k - 1)]!, !inside);
    if (inside !== field[id(i, j, k + 1)]! < 0) quad(cell[id(i - 1, j - 1, k)]!, cell[id(i, j - 1, k)]!, cell[id(i, j, k)]!, cell[id(i - 1, j, k)]!, !inside);
  }
  return { at, index };
}

/** Built once, then shared: never dispose it. `bend` = how much each of the three joints turns a point, and which finger it belongs to. */
export const hand = gradual(function* (): Generator<void, THREE.BufferGeometry> {
  const { at, index } = yield* net(.0135, [-.46, -.66, -.14], [.36, .74, .19]), count = at.length / 3, normal = new Float32Array(at.length), bend = new Float32Array(count * 4), line = new Float32Array(count), h = .004;
  for (let i = 0; i < count; i++) {
    if (i % 48 === 47) yield;
    const p: P = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!], n = unit([distance([p[0] + h, p[1], p[2]]) - distance([p[0] - h, p[1], p[2]]), distance([p[0], p[1] + h, p[2]]) - distance([p[0], p[1] - h, p[2]]), distance([p[0], p[1], p[2] + h]) - distance([p[0], p[1], p[2] - h])]); normal.set(n, i * 3);
    let best = -1, near = .012; const palm = palmDistance(p); FINGERS.forEach((f, k) => { const d = fingerDistance(p, f); if (d < near && (d < palm + .03 || best < 0)) { near = d; best = k; } });
    if (best >= 0) {
      const f = FINGERS[best]!, s = f.joints.map((joint) => dot(sub(p, joint), f.way)), soft = best === 4 ? .07 : .045;
      bend.set([step(-soft * .55, soft, s[0]!), step(-.032, .032, s[1]!), step(-.026, .026, s[2]!), best], i * 4);
      // Creases on the palm side of every joint, and the edge of a nail on the back.
      if (n[2] > 0) for (const j of [0, 1, 2]) line[i] = Math.max(line[i]!, Math.exp(-(((s[j]! - (j ? 0 : .012)) / .0075) ** 2)) * n[2]);
      else { const q = s[3]! + f.radii[3]! * .1, side = Math.hypot(p[0] - f.joints[3]![0], 0); line[i] = Math.exp(-(((Math.hypot(side * 1.15, q + .012) - f.radii[3]! * .82) / .006) ** 2)) * step(.2, .7, -n[2]) * .8; }
    } else if (n[2] > .2) {
      // The three lines of the palm.
      const curve = (x0: number, y0: number, r: number, from: number, to: number): number => { const a = Math.atan2(p[1] - y0, p[0] - x0); return Math.exp(-(((Math.hypot(p[0] - x0, p[1] - y0) - r) / .0075) ** 2)) * step(from, from + .25, a) * (1 - step(to - .25, to, a)); };
      line[i] = Math.max(curve(-.165, -.105, .125, -1, 1.35), curve(.02, .42, .345, -2.15, -1.25), curve(-.02, -.42, .44, 1.05, 1.95)) * n[2] * .85;
    }
  }
  const skin = new THREE.BufferGeometry(); skin.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); skin.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); skin.setAttribute('bend', new THREE.BufferAttribute(bend, 4)); skin.setAttribute('line', new THREE.BufferAttribute(line, 1)); skin.setIndex(index);
  return skin;
});
export const handGeometry = (): THREE.BufferGeometry => hand.get();

/** Bends a point and its normal: the far joint first, then the ones nearer to the palm. */
export const HAND_BEND = /* glsl */`
  attribute vec4 bend; attribute float line; uniform vec3 uCurl[5]; uniform vec3 uJoint[15]; uniform vec3 uAxis[5];
  vec3 turn3(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
  void bendHand(inout vec3 p, inout vec3 n) {
    int f = int(bend.w + .5); vec3 k = uAxis[f], a = uCurl[f] * bend.xyz;
    p = uJoint[f * 3 + 2] + turn3(p - uJoint[f * 3 + 2], k, a.z); p = uJoint[f * 3 + 1] + turn3(p - uJoint[f * 3 + 1], k, a.y); p = uJoint[f * 3] + turn3(p - uJoint[f * 3], k, a.x);
    n = turn3(n, k, a.x + a.y + a.z);
  }`;
export const handUniforms = (): { uCurl: THREE.IUniform<THREE.Vector3[]>; uJoint: THREE.IUniform<THREE.Vector3[]>; uAxis: THREE.IUniform<THREE.Vector3[]> } => ({
  uCurl: { value: FINGERS.map(() => new THREE.Vector3()) }, uJoint: { value: FINGERS.flatMap((f) => f.joints.slice(0, 3).map((j) => new THREE.Vector3(...j))) }, uAxis: { value: FINGERS.map((f) => new THREE.Vector3(...f.axis)) },
});
