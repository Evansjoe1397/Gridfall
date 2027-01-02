import * as THREE from 'three';
import { CELL, Effect, clamp01, easeIn, easeOut, flight, join, mix, ramp, spring, swell, v3, type Cast, type Palette, type V3 } from './kit.ts';
import { createSpiritGuardian } from '../spiritGuardianModel.ts';
import { updateSpiritGuardianVisuals } from '../spiritGuardianVisuals.ts';

const LIGHT: Palette = { core: 0xffe9a8, main: 0xffb83a, deep: 0xc06a10, smoke: 0x7a6748, spark: 0xfff3cc, cells: [CELL.spark, CELL.star, CELL.spark, CELL.cross] };
const WHITE: Palette = { core: 0xfff8e4, main: 0xffdf96, deep: 0xd79a3c, smoke: 0xb8ab90, cells: [CELL.spark, CELL.star, CELL.feather] };
const BLOOD: Palette = { core: 0xffb08a, main: 0xff3a24, deep: 0x8c0a14, smoke: 0x1c070b, spark: 0xffd2a0, cells: [CELL.spark, CELL.ember, CELL.spark] };
/** In Spirit Form the same prayers burn red. */
const own = (cast: Cast): Palette => cast.spirit ? BLOOD : LIGHT;
const headOf = (cast: Cast): ((t: number) => V3) => (t) => cast.at('Scepter', t).add(v3(0, .58, 0).applyQuaternion(cast.turn('Scepter', t)));

function circle(fx: Effect, p: Palette, from: number, to: number, size = 1.2, at = v3(0, .02, 0)): void {
  fx.flat({ look: 'holy', a: p.core, b: p.main, at, size, spin: .35, reveal: (t) => ramp(t, from, from + .55), glow: (t) => .85 * swell(t, from, from + .2, to - .1, to + .4) });
  fx.flat({ look: 'glow', a: p.main, b: p.deep, at: at.clone().setY(at.y - .005), size: size * 1.5, glow: (t) => .6 * swell(t, from, from + .4, to - .1, to + .4) }); fx.lasts(to + .4);
}
/** Light falling from above on a spot. */
function shaft(fx: Effect, p: Palette, at: V3, from: number, to: number, size = .8, glow = 1): void {
  for (const [r, g, look] of [[1, .8, 'rays'], [.55, 1, 'rays'], [1.15, .35, 'swirl']] as const) fx.column({ look, a: p.core, b: p.main, foot: .62, head: 1, flow: .8, place: (_, o) => { o.position.copy(at); o.position.y += 4.6; o.rotation.x = Math.PI; o.scale.set(size * r, 4.6, size * r); }, reveal: (t) => easeIn(clamp01((t - from) / .16)), glow: (t) => glow * g * swell(t, from, from + .12, to, to + .45) });
  fx.flat({ look: 'glow', a: p.core, b: p.main, at: v3(at.x, at.y + .025, at.z), size: size * 1.9, glow: (t) => glow * swell(t, from + .1, from + .22, to, to + .45) });
  fx.lamp(at.clone().add(v3(0, 1.7, 0)), p.main, (t) => .8 * glow * swell(t, from + .05, from + .2, to, to + .4)); fx.lasts(to + .45);
}
/** A sign of light that comes down and stays over his head: the Blessing he has made. */
function blessing(fx: Effect, cast: Cast, p: Palette, from: number, mark: number, tone = p): void {
  const at = (t: number): V3 => cast.at('Head', t).add(v3(0, mix(1.05, .52, easeOut((t - from) / .5)), 0));
  fx.flat({ look: 'seal', seed: mark, a: tone.core, b: tone.main, at, size: .27, face: 'camera', reveal: (t) => ramp(t, from, from + .35), glow: (t) => 1.25 * swell(t, from, from + .2, from + .8, from + 1.15) });
  fx.flat({ look: 'rays', a: tone.core, b: tone.main, at, size: .62, face: 'camera', spin: .8, glow: (t) => .7 * swell(t, from, from + .3, from + .7, from + 1.15) });
  fx.motes(from + .25, 18, () => at(from + .4).addScaledVector(fx.way(), .22), tone, { over: .5, size: .05, vel: () => v3(fx.between(-.2, .2), fx.between(-.7, -.2), 0), life: .8 }); fx.lasts(from + 1.15);
}
/** Large soft wings; `side` is 1 for his left. */
function wing(side: number, tone: number, tips: number): THREE.BufferGeometry {
  const list: (readonly [THREE.BufferGeometry, number])[] = [];
  const row = (n: number, size: number, from: number, to: number, out: number, z: number, color: number): void => {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), a = mix(from, to, k), length = size * (.62 + .5 * Math.sin(k * 2.4 + .35)), width = length * .13, shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.bezierCurveTo(width * .9, length * .25, width, length * .75, width * .25, length); shape.bezierCurveTo(-width * .5, length * .98, -width, length * .5, 0, 0);
      const root = v3((.1 + out * Math.sin(k * 1.5)) * side, .05 + out * .55 * Math.sin(k * 2.6), z - k * .03);
      const g = new THREE.ShapeGeometry(shape, 6), p = g.getAttribute('position') as THREE.BufferAttribute; for (let q = 0; q < p.count; q++) p.setZ(q, -.05 * Math.pow(p.getY(q) / length, 2) * size + Math.abs(p.getX(q)) * .25);
      g.rotateZ(-a * side).translate(root.x, root.y, root.z); g.computeVertexNormals(); list.push([g, color]);
    }
  };
  row(13, 1.05, 2.75, .62, .62, 0, tips); row(12, .7, 2.6, .7, .55, .03, tone); row(10, .42, 2.4, .8, .46, .06, tone);
  return join(list);
}
function wings(fx: Effect, cast: Cast, p: Palette, from: number, to: number, o: { size?: number; shift?: (t: number) => V3; tone?: number; beat?: number } = {}): void {
  for (const side of [1, -1]) fx.solid({ geometry: wing(side, 0xffffff, 0xffe9c0), tone: o.tone ?? p.main, glowTone: p.core, ghost: 1, place: (t, q) => { q.position.copy(cast.at('Chest', t)).add(v3(0, .12, -.2)); if (o.shift) q.position.add(o.shift(t)); const open = spring((t - from) / .4); q.rotation.set(-.12, side * mix(-1.25, -.25 + .16 * Math.sin((t - from) * (o.beat ?? 7)), open), 0); q.scale.setScalar((o.size ?? 1) * mix(.2, 1, open)); }, show: (t) => swell(t, from, from + .16, to, to + .4), shine: () => .35, burn: (t) => ramp(t, to, to + .4) });
  fx.motes(from + .15, 16, () => cast.at('Chest', from + .2).add(o.shift ? o.shift(from + .2) : v3()).add(v3(fx.between(-1.1, 1.1), fx.between(-.1, .9), -.25)), { ...p, cells: [CELL.feather] }, { over: .5, size: .11, life: 1.5, vel: () => v3(fx.between(-.4, .4), fx.between(-.2, .3), fx.between(-.4, .1)), gravity: .45, cover: .5, twinkle: false, power: 1 }); fx.lasts(to + .4);
}
/** A crown of thorns round somebody's head. */
function thornCrown(fx: Effect, at: V3, from: number, to: number, p: Palette): void {
  const list: (readonly [THREE.BufferGeometry, number])[] = [];
  for (let k = 0; k < 3; k++) list.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, w = a * 5 + k * 2.094; return v3(Math.cos(a) * (.19 + .018 * Math.cos(w)), .03 * Math.sin(w), Math.sin(a) * (.19 + .018 * Math.cos(w))); }), true), 72, .0085, 5, true), 0x7a4a1c]);
  for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; list.push([new THREE.ConeGeometry(.009, .085, 5).translate(0, .04, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), v3(Math.cos(a), i % 3 - .8, Math.sin(a)).normalize())).translate(Math.cos(a) * .2, 0, Math.sin(a) * .2), 0xd8a24a]); }
  fx.solid({ geometry: join(list), glowTone: p.main, place: (t, o) => { o.position.copy(at).add(v3(0, mix(.5, 0, easeIn((t - from) / .22)), 0)); o.rotation.y = t * 1.6; o.scale.setScalar(mix(1.7, 1, easeIn((t - from) / .22))); }, show: (t) => swell(t, from, from + .08, to, to + .3), shine: () => .9, burn: (t) => ramp(t, to - .1, to + .3) });
  fx.flat({ look: 'shock', a: p.core, b: p.main, at, size: .7, reveal: (t) => easeOut((t - from - .2) / .4), glow: (t) => t < from + .2 ? 0 : 1.1 * (1 - ramp(t, from + .28, from + .65)) });
  fx.sparks(from + .21, at, 18, 1.7, p); fx.motes(from + .2, 20, () => at.clone().addScaledVector(fx.way(.3), .25), { ...p, cells: [CELL.star, CELL.spark] }, { over: to - from - .2, life: .6, size: .05, swirl: 3, mid: at, vel: () => v3(0, .25, 0) }); fx.lasts(to + .3);
}

// ------------------------------------------------------------------------------------------------ attacks

/** His palm opens like a rose window; the light goes through the target and comes back as a Blessing. */
export function blessedLight(cast: Cast): Effect {
  const fx = new Effect(cast, 21), p = own(cast), t0 = cast.cue.release!, palm = (t: number): V3 => cast.palm('Left', t).add(v3(0, 0, .06)), goal = cast.chest.clone(), land = t0 + .2, way = goal.clone().sub(palm(t0));
  circle(fx, p, .02, t0 + .5); fx.gather(.04, t0, 30, palm, .7, p);
  for (const [s, spin, d] of [[.62, 1.2, 0], [.36, -2.4, .12]] as const) fx.flat({ look: 'holy', a: p.core, b: p.main, at: (t) => palm(t).add(v3(0, 0, d)), size: (t) => s * (.5 + .5 * spring((t - t0 + .25) / .3)), face: way, spin, reveal: (t) => ramp(t, t0 - .28, t0), glow: (t) => 1.15 * swell(t, t0 - .28, t0 - .05, t0 + .35, t0 + .65) });
  fx.flash(t0, palm(t0), .8, p, .3, CELL.rays);
  for (let k = 0; k < 7; k++) { const a = k * .898, off = k ? v3(Math.cos(a) * .2, Math.sin(a) * .2, 0) : v3(); fx.ribbon({ look: k ? 'trail' : 'plasma', n: 24, a: p.core, b: p.main, flow: 5, path: (u, t) => palm(t0).add(off).lerp(goal.clone().addScaledVector(off, -.5), u * easeOut((t - t0) / .2, 1.4)), width: (u) => k ? .09 : .2 + .34 * u, glow: (t) => t < t0 ? 0 : (k ? 1.2 : 1.9) * (1 - ramp(t, t0 + .28, t0 + .58)) }); }
  fx.blow(land, goal, 1.1, p, { smoke: 3 }); fx.hits.push(land); fx.flat({ look: 'rays', a: p.core, b: p.main, at: goal, size: 1.9, face: 'camera', spin: .5, glow: (t) => t < land ? 0 : 1.2 * (1 - ramp(t, land + .15, land + .8)) });
  shaft(fx, p, cast.target, land, land + .45, .75); fx.motes(land + .1, 46, () => cast.target.clone().add(v3(fx.between(-.7, .7), fx.between(.3, 2.2), fx.between(-.7, .7))), p, { over: .6, life: 1.1, size: .06 });
  blessing(fx, cast, p, land + .28, 0); return fx;
}

/** One white ring sweeps everything off the target; what it leaves behind catches fire. */
export function cleanse(cast: Cast): Effect {
  const fx = new Effect(cast, 22), p = cast.spirit ? BLOOD : WHITE, { circle: open, release, burn } = cast.cue as Record<string, number>, head = headOf(cast), goal = cast.chest, pass = release! + .2;
  circle(fx, p, open! - .25, release! + .3, 1.15); fx.gather(.08, release! - .12, 26, head, .6, p);
  fx.flat({ look: 'holy', a: p.core, b: p.main, at: (t) => head(t), size: .55, face: 'ground', spin: 2, reveal: (t) => ramp(t, open! - .2, open! + .05), glow: (t) => 1.1 * swell(t, open! - .2, open!, release! - .05, release! + .1) });
  fx.sweep({ root: (t) => cast.at('Scepter', t), tip: (t) => { const g = cast.at('Scepter', t); return g.add(head(t).sub(g).multiplyScalar(1.9)); }, from: open! + .2, to: release! + .08, length: .16, a: p.core, b: p.main, glow: 1, fade: .3 }); fx.flash(release! - .05, head(release! - .05), .7, p, .3, CELL.rays);
  // A wave of washed light that widens as it goes.
  for (let k = 0; k < 3; k++) fx.ribbon({ look: 'silk', n: 60, a: p.core, b: p.main, flow: 1.5, repeat: 1.2, path: (u0, t) => { const u = u0 * .92 + .04, r = .5 + easeOut((t - release! + .05 - k * .05) / .55, 1.6) * Math.max(4.3, cast.target.z + .7), a = (u - .5) * Math.min(mix(1.9, 1.15, clamp01(r / 4)), 5 / r); return v3(Math.sin(a) * r, 1.05 + Math.sin(u * 9 + k * 2 + t * 6) * .09 + (k - 1) * .18, Math.cos(a) * r); }, width: () => 1.1 - k * .2, glow: (t) => 1.1 * swell(t, release! - .05 + k * .05, release! + .04 + k * .05, release! + .3, release! + .62) });
  // Borrowed strength, in three colours, washed out of the target.
  ([[0x57a7ff, 0], [0x6fe07a, 2.1], [0xc98bff, 4.2]] as const).forEach(([tone, a]) => { const orbit = (t: number): V3 => goal.clone().add(v3(Math.cos(a + t * 3) * .52, .25 * Math.sin(a * 2 + t * 2), Math.sin(a + t * 3) * .52)), pop = orbit(pass); fx.flat({ look: 'glow', a: tone, b: tone, at: orbit, size: .2, face: 'camera', glow: (t) => 1.3 * swell(t, .15, .4, pass - .03, pass + .04) }); fx.trail(orbit, .25, pass, .09, tone, tone, { length: .5 }); fx.sparks(pass, pop, 10, 2, { ...p, core: tone, main: tone, spark: tone }, { along: v3(0, .3, 1) }); });
  fx.hits.push(pass); fx.flash(pass, goal, .8, p); fx.motes(pass, 30, () => goal.clone().addScaledVector(fx.way(), .4), p, { vel: () => v3(fx.between(-.5, .5), fx.between(.2, 1), fx.between(.4, 1.8)) });
  if (cast.burns === false) return fx;
  // Burning.
  const fire: Palette = { core: 0xffd277, main: 0xff6a12, deep: 0xb01e06, smoke: 0x1d1410, cells: [CELL.ember, CELL.spark] };
  for (const [r, h, g] of [[.5, 1.5, .62], [.34, 2, .5], [.66, .7, .4]] as const) fx.column({ look: 'flame', a: fire.core, b: fire.main, foot: 1, head: .5, flow: 1.7, cover: .35, place: (t, o) => { o.position.copy(cast.target); o.rotation.y = r * 9; o.scale.set(r, h * (.6 + .4 * ramp(t, burn!, burn! + .25)), r); }, glow: (t) => g * swell(t, burn!, burn! + .12, burn! + .65, burn! + 1.15) });
  fx.motes(burn!, 44, () => cast.target.clone().add(v3(fx.between(-.4, .4), fx.between(.05, 1), fx.between(-.4, .4))), fire, { over: .9, vel: () => v3(fx.between(-.3, .3), fx.between(.9, 2.2), fx.between(-.3, .3)), life: .8, size: .05 }); fx.smoke(burn! + .2, 9, () => cast.target.clone().add(v3(fx.between(-.2, .2), 1.5, 0)), 0x241a16, { over: .7, vel: () => v3(0, .9, 0), cover: .4, size: .3 });
  fx.flat({ look: 'cracks', a: fire.core, b: fire.main, cover: .8, at: cast.target.clone().add(v3(0, .013, 0)), size: .85, reveal: (t) => easeOut((t - burn!) / .25) * 1.1, glow: (t) => t < burn! ? 0 : 1.1 * (1 - ramp(t, burn! + .6, burn! + 1.4)) });
  fx.lamp(cast.target.clone().add(v3(0, 1, 0)), fire.main, (t) => swell(t, burn!, burn! + .1, burn! + .6, burn! + 1.1) * (.7 + .15 * Math.sin(t * 31))); fx.lasts(burn! + 1.4); return fx;
}

/** Two blows on his own breast; the third one everyone near him feels. */
export function repent(cast: Cast): Effect {
  const fx = new Effect(cast, 23), p = own(cast), { strike, second, release } = cast.cue as Record<string, number>, heart = (t: number): V3 => cast.at('Chest', t).add(v3(0, .1, .17)), far = cast.target.z + .5;
  for (const [t, s] of [[strike!, .55], [second!, .75]] as const) { fx.flash(t, heart(t), s, BLOOD, .3, CELL.cross); fx.sparks(t, heart(t), 16, 2, BLOOD, { along: v3(0, .2, .8) }); fx.flat({ look: 'ripple', a: BLOOD.core, b: BLOOD.main, at: heart(t), size: s * 1.5, face: 'camera', reveal: (x) => clamp01((x - t) / .55) * 1.3, glow: (x) => x < t ? 0 : 1 - ramp(x, t + .2, t + .55) }); fx.lamp(heart(t), BLOOD.main, (x) => x < t ? 0 : .9 * Math.exp(-(x - t) * 8)); }
  circle(fx, p, strike!, release! + .5, 1.3); fx.gather(second!, release!, 34, heart, 1.1, p); fx.flash(release!, heart(release!), 1.5, p, .34, CELL.rays);
  for (const k of [0, 1, 2]) fx.flat({ look: 'shock', a: p.core, b: p.main, at: v3(0, .03 + k * .03, 0), size: far * (1.05 - k * .14), reveal: (t) => easeOut((t - release! - k * .07) / .7, 2.2), glow: (t) => t < release! + k * .07 ? 0 : 1.15 * (1 - ramp(t, release! + .35 + k * .07, release! + .9 + k * .07)) });
  fx.flat({ look: 'cracks', a: p.core, b: p.main, cover: .7, at: v3(0, .012, 0), size: far * .8, reveal: (t) => easeOut((t - release!) / .5) * 1.1, glow: (t) => t < release! ? 0 : 1.05 * (1 - ramp(t, release! + .6, release! + 1.3)) });
  // Spears of judgement break out of the floor, ring after ring.
  const spear = new THREE.ConeGeometry(.5, 1, 4, 1).translate(0, .5, 0);
  for (let ring = 0; ring < 3; ring++) { const r = [1.15, 2.2, 3.35][ring]!, n = [7, 12, 17][ring]!, born = release! + .08 + ring * .11; for (let i = 0; i < n; i++) { const a = (i + ring * .5) / n * Math.PI * 2 + fx.between(-.07, .07), h = fx.between(.75, 1.25) * (1.15 - ring * .12), x = Math.sin(a) * r, z = Math.cos(a) * r, late = born + fx.r() * .05; fx.solid({ geometry: spear.clone(), tone: p.main, glowTone: p.core, ghost: 1, place: (t, o) => { o.position.set(x, 0, z); o.rotation.set(.34 * Math.cos(a), a, -.34 * Math.sin(a), 'XYZ'); o.scale.set(.17, h * spring((t - late) / .16), .17); }, show: (t) => swell(t, late, late + .03, late + .28, late + .6), shine: () => .7, burn: (t) => ramp(t, late + .28, late + .6) }); } fx.scatter(n * 2, (k) => { const a = k * 6.283; return [born, v3(Math.sin(a) * r, .1, Math.cos(a) * r)]; }, p, { drop: -1.5 }); }
  const land = release! + .32; fx.hits.push(land); fx.blow(land, cast.chest, .9, p, { along: v3(0, .4, .7) }); fx.lasts(release! + 1.35); return fx;
}

/** The law comes down: a great seal stamps the target, and a crown of thorns closes on its head. */
export function enforce(cast: Cast): Effect {
  const fx = new Effect(cast, 24), p = own(cast), { release, crown } = cast.cue as Record<string, number>, head = headOf(cast), stamp = release! + .24, top = cast.target.clone().add(v3(0, 2.9, 0));
  circle(fx, p, .02, release! + .4, 1.1); fx.gather(.06, release!, 26, head, .6, p); fx.flash(release!, head(release!), .75, p, .3, CELL.rays); fx.trail((t) => head(t), .1, release! + .1, .18, p.core, p.main, { length: .24 });
  fx.bolt((t) => head(t), () => top.clone(), release!, stamp + .05, .17, { ...p, main: p.main }, { branches: 2, size: .12 });
  const fall = (t: number): number => mix(2.9, .05, easeIn(clamp01((t - release! - .04) / .2), 2.6));
  for (const [s, dy, mark] of [[1.05, 0, 5], [.72, .16, 1]] as const) fx.flat({ look: 'seal', seed: mark, a: p.core, b: p.main, cover: .45, at: (t) => cast.target.clone().add(v3(0, fall(t) + dy * (1 - ramp(t, stamp - .03, stamp)), 0)), size: s, reveal: (t) => ramp(t, release! - .02, release! + .1), glow: (t) => 1.25 * swell(t, release! - .02, release! + .06, stamp + .5, stamp + 1) });
  fx.column({ look: 'rays', a: p.core, b: p.main, place: (t, o) => { o.position.copy(cast.target); o.position.y += fall(t); o.scale.set(.95, 2.3, .95); }, glow: (t) => .8 * swell(t, release!, release! + .1, stamp + .1, stamp + .5) });
  fx.blow(stamp, cast.target.clone().add(v3(0, .25, 0)), 1.25, p, { cracks: true, smoke: 12 }); fx.hits.push(stamp);
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + .6, post = cast.target.clone().add(v3(Math.cos(a) * 1.05, .02, Math.sin(a) * 1.05)); fx.ribbon({ look: 'blade', n: 24, a: p.core, b: p.main, path: (u, t) => { const q = post.clone().lerp(cast.chest, u * ramp(t, stamp + k * .03, stamp + .14 + k * .03)); q.y += Math.sin(u * 3.14) * .12 * Math.sin(t * 19 + k); return q; }, width: () => .06, glow: (t) => .9 * swell(t, stamp, stamp + .1, crown! + .5, crown! + .8) }); }
  thornCrown(fx, cast.chest.clone().add(v3(0, .62, 0)), crown!, crown! + 1, p); return fx;
}

/** A hammer of light twice his height, brought down with both hands. */
export function blessedMight(cast: Cast): Effect {
  const fx = new Effect(cast, 25), p = own(cast), { raised, release } = cast.cue as Record<string, number>, hands = (t: number): V3 => cast.palm('Left', t).lerp(cast.palm('Right', t), .5), land = release! + .02;
  // Out of reach of its shaft he throws it: it flies there while it falls.
  const LONG = 3, far = Math.hypot(cast.target.z - .75, .9) > LONG, reach = Math.min(LONG, Math.hypot(cast.target.z - .75, .9)), pivot = v3(0, cast.target.y + 1, cast.target.z - .15 - reach), grip = (t: number): V3 => far ? hands(t).lerp(pivot, easeIn(clamp01((t - raised! - .03) / (land - raised! - .03)), 1.5)) : hands(t);
  // It leans back over his shoulder, hangs, then falls on a quarter circle.
  const pitch = (t: number): number => t < raised! ? mix(-.5, -.35, ramp(t, .1, raised!)) : mix(-.35, 1.86, easeIn(clamp01((t - raised! - .05) / (land - raised! - .05)), 2.4)), way = (t: number): V3 => v3(0, Math.cos(pitch(t)), Math.sin(pitch(t)));
  const box = (x: number, y: number, z: number, at: V3, tone: number): readonly [THREE.BufferGeometry, number] => [new THREE.BoxGeometry(x, y, z, 2, 2, 2).translate(at.x, at.y, at.z), tone], R = reach;
  const hammer = join([[new THREE.CylinderGeometry(.045, .045, R + .2, 12).translate(0, R / 2 - .1, 0), 0xffe2a0], box(.52, .5, .92, v3(0, R, 0), 0xffffff), box(.62, .6, .12, v3(0, R, .46), 0xffd070), box(.62, .6, .12, v3(0, R, -.46), 0xffd070), box(.56, .12, .3, v3(0, R, 0), 0xffc050), box(.16, .62, .3, v3(0, R, 0), 0xffc050), [new THREE.SphereGeometry(.1, 12, 8).translate(0, -.25, 0), 0xffc050]]);
  const made = (t: number): number => swell(t, .16, raised! - .02, land + .3, land + .75);
  fx.solid({ geometry: hammer, tone: p.main, glowTone: p.core, ghost: 1, place: (t, o) => { o.position.copy(grip(t)); o.quaternion.setFromUnitVectors(v3(0, 1, 0), way(t)); const s = mix(.35, 1, ramp(t, .16, raised!)); o.scale.set(s, s, s); }, show: made, shine: (t) => .2 + .25 * ramp(t, raised! - .1, raised!), burn: (t) => t < raised! ? 1 - ramp(t, .16, raised!) : ramp(t, land + .25, land + .75) });
  const tip = (t: number): V3 => grip(t).addScaledVector(way(t), reach); fx.sweep({ root: (t) => grip(t).addScaledVector(way(t), reach * .45), tip: (t) => grip(t).addScaledVector(way(t), reach + .3), from: raised!, to: land, length: .16, a: p.core, b: p.main, glow: 1.5, fade: .3 });
  circle(fx, p, .02, land + .3, 1.3); fx.gather(.1, raised!, 40, tip, 1, p); fx.flat({ look: 'rays', a: p.core, b: p.main, at: tip, size: 1.3, face: 'camera', glow: (t) => .9 * swell(t, .25, raised!, land, land + .2) }); fx.lamp(tip, p.main, (t) => .8 * made(t));
  const spot = cast.target.clone().add(v3(0, .3, 0)); fx.hits.push(land); fx.blow(land, spot, 1.7, p, { cracks: true, sparks: 80, smoke: 14, lamp: 1.6 });
  for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, r = fx.between(.7, 1.3), at = cast.target.clone().add(v3(Math.cos(a) * r, 0, Math.sin(a) * r)), h = fx.between(.9, 2); fx.column({ look: 'rays', a: p.core, b: p.main, place: (_, o) => { o.position.copy(at); o.scale.set(.11, h, .11); }, reveal: (t) => easeOut((t - land) / .14), glow: (t) => t < land ? 0 : 1.2 * (1 - ramp(t, land + .12, land + .65)) }); }
  fx.pieces(22, () => ({ born: land, life: fx.between(.7, 1.3), pos: spot.clone(), vel: fx.way().multiplyScalar(fx.between(1.4, 3.6)).add(v3(0, 2.6, .5)), size: v3(.09, .11, .08).multiplyScalar(fx.between(.5, 1.5)) }), { tone: 0x6a6760, glowTone: p.main, shine: (t) => 1.2 * (1 - ramp(t, land, land + .6)), gloss: .1 });
  blessing(fx, cast, p, land + .45, 5); return fx;
}

// ------------------------------------------------------------------------------------------------ defences

/** A tower shield out of a cathedral window. */
export function blessedBlock(cast: Cast): Effect {
  const fx = new Effect(cast, 26), p = own(cast), { release, hold } = cast.cue as Record<string, number>, struck = release! + .22, front = v3(0, 1.15, .98);
  circle(fx, p, .02, hold!, 1.15); fx.gather(.02, release!, 28, (t) => cast.palm('Left', t), .7, p);
  const kite = (() => { const g = new THREE.PlaneGeometry(1, 1, 40, 56), q = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { const y = q.getY(i) + .5, x = q.getX(i) * 2, w = .66 * (y > .62 ? 1 - .1 * Math.pow((y - .62) / .38, 2) : Math.pow(Math.sin((y / .62) * Math.PI / 2), .62)); q.setXYZ(i, x * w, mix(.08, 2.22, y) + (y > .9 ? .12 * (1 - x * x) * (y - .9) * 10 : 0), .97 - .3 * x * x * w - .06 * Math.pow(y - .5, 2)); } g.computeVertexNormals(); return g; })();
  const live = (t: number): number => swell(t, release! - .14, release!, hold!, hold! + .5), burn = (t: number): number => ramp(t, hold!, hold! + .5);
  fx.body({ look: 'tracery', a: p.core, b: p.main, cover: .5, shape: kite, tiles: [5, 8], hits: [[.5, .5, struck]], place: () => undefined, reveal: (t) => ramp(t, release! - .15, release! + .12), glow: (t) => .8 * live(t), burn });
  fx.flat({ look: 'seal', seed: 1, a: 0xffffff, b: p.core, cover: .5, at: v3(0, 1.3, 1.02), size: .5, face: v3(0, 0, 1), reveal: (t) => ramp(t, release! - .05, release! + .25), glow: (t) => 1.25 * live(t) });
  const edge = (u: number): V3 => { const a = u * 2, left = a < 1 ? -1 : 1, y = a < 1 ? a : 2 - a, w = .66 * (y > .62 ? 1 - .1 * Math.pow((y - .62) / .38, 2) : Math.pow(Math.sin((y / .62) * Math.PI / 2), .62)); return v3(left * w, mix(.08, 2.22, y), .97 - .3 * w); };
  for (const h of [0, 1]) fx.ribbon({ look: 'blade', n: 30, a: 0xffffff, b: p.main, path: (u) => edge(h ? 1 - u * .5 : u * .5), width: () => .09, glow: (t) => .95 * live(t) });
  fx.blow(struck, front, .75, p, { along: v3(0, .25, .9), ground: false }); fx.hits.length = 0;
  shaft(fx, p, v3(0, 0, .35), release! - .1, release! + .35, .8, .6); fx.motes(release!, 36, () => v3(fx.between(-.7, .7), fx.between(.1, 2), fx.between(.6, 1)), p, { over: .9, size: .05 }); fx.lamp(v3(0, 1.2, .7), p.main, (t) => .5 * live(t));
  blessing(fx, cast, p, hold! + .1, 7); return fx;
}

/** He takes the blow in his hand, shows it mercy, and presses it to his heart. */
export function feedTheSpirit(cast: Cast): Effect {
  const fx = new Effect(cast, 27), p = own(cast), { catch: caught, release, heal } = cast.cue as Record<string, number>, palm = (t: number): V3 => cast.palm('Left', t), heart = (t: number): V3 => cast.at('Chest', t).add(v3(0, .1, .16)), blow = flight(cast.chest, palm(caught!), .15), come = (t: number): V3 => blow(clamp01((t - caught! + .28) / .28));
  fx.trail(come, caught! - .28, caught!, .34, BLOOD.core, BLOOD.main, { look: 'plasma', length: .18, glow: 1.3, fade: .15 }); fx.flash(caught!, palm(caught!), .6, BLOOD); fx.sparks(caught!, palm(caught!), 24, 2.6, BLOOD, { along: v3(0, .2, .8) });
  const turned = (t: number): number => ramp(t, caught! + .05, release! - .1), held = (t: number): number => swell(t, caught!, caught! + .06, release! + .1, release! + .26), soul = (t: number): V3 => palm(t).lerp(heart(t), ramp(t, release! - .05, release! + .2));
  for (const [q, g] of [[BLOOD, (t: number) => 1 - turned(t)], [WHITE, turned]] as const) { fx.body({ look: 'plasma', a: q.core, b: q.main, place: (t, o) => { o.position.copy(soul(t)); o.scale.setScalar(.15 + .012 * Math.sin(t * 21)); o.rotation.set(t * 2, t * 3, 0); }, glow: (t) => 1.25 * held(t) * g(t) }); fx.flat({ look: 'rays', a: q.core, b: q.main, at: soul, size: .7, face: 'camera', spin: 1, glow: (t) => .9 * held(t) * g(t) }); fx.lamp(soul, q.main, (t) => .6 * held(t) * g(t)); }
  // The soul flickers upward like a candle.
  fx.column({ look: 'flame', a: WHITE.core, b: p.main, foot: 1, head: .2, flow: 1.3, place: (t, o) => { o.position.copy(soul(t)).add(v3(0, -.05, 0)); o.scale.set(.12, .5, .12); }, glow: (t) => 1.1 * held(t) * turned(t) });
  circle(fx, p, caught!, heal! + .5, 1.15); fx.flash(release! + .2, heart(release! + .2), .8, p, .35, CELL.rays); fx.flat({ look: 'ripple', a: p.core, b: p.main, at: v3(0, .03, 0), size: 1.9, reveal: (t) => clamp01((t - heal! + .08) / .8) * 1.35, glow: (t) => t < heal! - .08 ? 0 : 1 - ramp(t, heal! + .3, heal! + .75) });
  for (let k = 0; k < 3; k++) fx.trail((t) => { const q = clamp01((t - release! - .15) / 1), a = k * 2.094 + q * 8, r = .62 - .2 * q; return v3(Math.cos(a) * r, .15 + q * 2.1, Math.sin(a) * r); }, release! + .15, release! + 1.1, .16, WHITE.core, p.main, { look: k ? 'trail' : 'silk', length: .36, glow: 1.15, fade: .3 });
  fx.motes(heal! - .1, 40, () => { const a = fx.r() * 6.283; return v3(Math.cos(a) * .55, fx.between(.1, 1.2), Math.sin(a) * .55); }, { ...p, cells: [CELL.cross, CELL.spark, CELL.star] }, { over: .5, size: .085, vel: () => v3(0, fx.between(.5, 1.2), 0), life: 1, swirl: .7 }); fx.lasts(heal! + .9); return fx;
}

/** The floor answers for him: a hedge of iron briars, and whoever struck him is standing in it. */
export function thorns(cast: Cast): Effect {
  const fx = new Effect(cast, 28), p = own(cast), { release, full } = cast.cue as Record<string, number>, gone = cast.seconds - .1;
  const vine = (reach: number, high: number, twist: number): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3([v3(0, -.1, 0), v3(.05 * twist, high * .55, reach * .1), v3(-.12 * twist, high, reach * .42), v3(.12 * twist, high * .86, reach * .78), v3(0, high * .42, reach)]), tube = new THREE.TubeGeometry(curve, 34, .042, 7), q = tube.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < q.count; i++) { const k = Math.floor(i / 8) / 34, c = curve.getPointAt(k), s = Math.pow(1 - k, .6) * (.9 + .25 * Math.sin(k * 40)); q.setXYZ(i, c.x + (q.getX(i) - c.x) * s, c.y + (q.getY(i) - c.y) * s, c.z + (q.getZ(i) - c.z) * s); } tube.computeVertexNormals();
    const list: (readonly [THREE.BufferGeometry, number])[] = [[tube, 0x5a3a22]];
    for (let i = 2; i < 17; i++) { const k = i / 17, c = curve.getPointAt(k), along = curve.getTangentAt(k), a = i * 2.4, out = v3(Math.cos(a), Math.sin(a), 0).cross(along).normalize().addScaledVector(along, .5).normalize(); list.push([new THREE.ConeGeometry(.022 * (1.2 - k * .6), .17 * (1.15 - k * .5), 5).translate(0, .08, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), out)).translate(c.x, c.y, c.z), 0xd9a552]); }
    return join(list);
  };
  for (let k = 0; k < 13; k++) { const front = k < 8, a = front ? (k - 3.5) * .27 : Math.PI + (k - 10) * .62, r = front ? .62 : .75, late = (front ? 0 : .06) + Math.abs(front ? k - 3.5 : k - 10) * .018, reach = front ? fx.between(.75, 1.05) : .5, high = front ? fx.between(.95, 1.5) : .7; fx.solid({ geometry: vine(reach, high, k % 2 ? 1 : -1), glowTone: p.main, gloss: .9, place: (t, o) => { const up = spring((t - release! + .05 - late) / (full! - release! + .05)); o.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); o.rotation.y = a; o.scale.set(Math.max(.01, up), Math.max(.01, up), Math.max(.01, up)); }, show: (t) => t < release! - .05 + late || t > gone + .45 ? 0 : 1, shine: (t) => .3 + 1.3 * swell(t, release!, full!, full! + .1, full! + .6), burn: (t) => ramp(t, gone - .05, gone + .45) }); }
  circle(fx, p, .03, gone - .1, 1.25); fx.flat({ look: 'cracks', a: p.core, b: p.main, cover: .9, at: v3(0, .013, .35), size: 1.6, reveal: (t) => easeOut((t - release!) / .2) * 1.1, glow: (t) => t < release! ? 0 : 1.1 * (1 - ramp(t, gone - .1, gone + .5)) });
  fx.smoke(release!, 18, () => { const a = fx.between(-1.2, 1.2); return v3(Math.sin(a) * .8, .08, Math.cos(a) * .8); }, 0x6e6250, { size: .25, cover: .5, vel: () => v3(fx.between(-.6, .6), fx.between(.3, .9), fx.between(.1, .9)) });
  fx.pieces(26, () => { const a = fx.between(-1.3, 1.3); return { born: release! + fx.r() * .08, life: fx.between(.6, 1.2), pos: v3(Math.sin(a) * .75, .05, Math.cos(a) * .75), vel: v3(fx.between(-1, 1), fx.between(2, 4), fx.between(0, 1.6)), size: v3(.07, .08, .06).multiplyScalar(fx.between(.5, 1.4)) }; }, { tone: 0x5d564c, gloss: .1 });
  fx.hits.push(full!); fx.blow(full!, cast.chest.clone().add(v3(0, -.15, -.25)), .8, { ...BLOOD, main: cast.spirit ? BLOOD.main : 0xffa24a }, { along: v3(0, .3, .7), ground: false }); fx.lasts(gone + .5); return fx;
}

/** The wind that carries him is the wind the other one has lost. */
export function blessedSwiftness(cast: Cast): Effect {
  const fx = new Effect(cast, 29), p = own(cast), { turn, release } = cast.cue as Record<string, number>, air: Palette = cast.spirit ? BLOOD : { core: 0xf4ffef, main: 0xbfe8d0, deep: 0x6fae9a, smoke: 0xb8c4b4, cells: [CELL.feather, CELL.spark] }, feet = cast.target.clone().add(v3(0, .1, 0)), bind = release! + .2;
  wings(fx, cast, p, turn!, release! + .35, { size: .82, beat: 11 }); circle(fx, p, .03, release! + .3, 1.1);
  for (let k = 0; k < 7; k++) { const h = .2 + k * .27, r = .55 + .1 * Math.sin(k * 2), a0 = k * 1.7; fx.trail((t) => { const a = a0 + (t - turn!) * 11; return v3(Math.cos(a) * r, h + .12 * Math.sin(a), Math.sin(a) * r); }, turn!, release! + .1, .16, air.core, air.main, { look: 'silk', length: .32, glow: .95, fade: .25 }); }
  const gust = (k: number) => flight(cast.palm('Left', release!).add(v3((k - 2) * .1, (k % 2) * .2, 0)), feet.clone().add(v3((k - 2) * .18, .15 + (k % 3) * .2, 0)), .25, (k - 2) * .22);
  for (let k = 0; k < 5; k++) fx.trail((t) => gust(k)(clamp01((t - release! - k * .02) / .24)), release! + k * .02, release! + .26 + k * .02, .34, air.core, air.main, { look: 'silk', length: .17, glow: 1.3, fade: .22 }); fx.flash(release!, cast.palm('Left', release!), .55, p);
  // Three bands of light close on its ankles.
  for (let k = 0; k < 3; k++) fx.ribbon({ look: 'blade', n: 48, a: p.core, b: p.main, path: (u, t) => { const r = mix(1.15, .33 + k * .02, easeIn((t - bind - k * .06) / .2)), a = u * 6.45 + k * 2; return feet.clone().add(v3(Math.cos(a) * r, .08 + k * .17 + .03 * Math.sin(a * 2 + t * 5), Math.sin(a) * r)); }, width: () => .085, glow: (t) => 1.1 * swell(t, bind + k * .06, bind + .12 + k * .06, bind + 1, bind + 1.35) });
  fx.hits.push(bind + .2); fx.flash(bind + .22, feet.clone().add(v3(0, .2, 0)), .7, p); fx.sparks(bind + .22, feet.clone().add(v3(0, .15, 0)), 26, 2, p); fx.flat({ look: 'holy', a: p.core, b: p.main, at: cast.target.clone().add(v3(0, .02, 0)), size: .85, reveal: (t) => ramp(t, bind, bind + .25), glow: (t) => swell(t, bind, bind + .2, bind + .95, bind + 1.3) });
  for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, at = cast.target.clone().add(v3(Math.cos(a) * 1.2, fx.between(.2, .8), Math.sin(a) * 1.2)); fx.grain({ born: bind + fx.r() * .15, life: .5, pos: at, vel: feet.clone().sub(at).multiplyScalar(1.8), size: .13, grow: .06, tone: air.main, fade: p.main, cell: CELL.streak, stretch: .2 }); }
  fx.lamp(feet.clone().add(v3(0, .4, 0)), p.main, (t) => .6 * swell(t, bind + .1, bind + .2, bind + .8, bind + 1.2)); fx.lasts(bind + 1.35); return fx;
}

/** He falls, the roof opens, and he is carried home. */
export function resurrection(cast: Cast): Effect {
  const fx = new Effect(cast, 30), p = own(cast), { struck, light, rise, vanish, appear } = cast.cue as Record<string, number>, away = cast.away ?? v3(-1.7, 0, 1), shift = (t: number): V3 => t < vanish! ? v3() : away.clone();
  fx.blow(struck!, cast.chest.clone().setZ(.25).setY(1.35), .7, BLOOD, { along: v3(0, .1, -.8), ground: false, smoke: 4 }); fx.motes(struck!, 20, () => v3(0, 1.3, .15), BLOOD, { vel: () => fx.way().multiplyScalar(.9), gravity: 2.4, life: .8 });
  const fade = (t: number): number => swell(t, .25, light!, light! + .05, light! + .35); fx.flat({ look: 'glow', a: 0x12080a, b: 0x080406, cover: 2.2, at: v3(0, .014, 0), size: 1.6, glow: (t) => .5 * fade(t) });
  shaft(fx, p, v3(), light! - .12, vanish! + .05, .95, 1.1); circle(fx, p, light! - .05, vanish! + .1, 1.45); wings(fx, cast, WHITE, rise! - .22, vanish! - .02, { size: 1.15, beat: 5 });
  const halo = (t: number): V3 => cast.at('Head', t).add(v3(0, .2, -.16)); fx.flat({ look: 'holy', a: WHITE.core, b: p.main, at: halo, size: .5, face: v3(0, 0, 1), spin: .6, reveal: (t) => ramp(t, rise! - .25, rise! + .1), glow: (t) => 1.15 * swell(t, rise! - .25, rise!, vanish!, vanish! + .1) });
  for (let k = 0; k < 4; k++) fx.trail((t) => { const q = (t - light!) / (vanish! - light!), a = k * 1.571 + q * 9; return v3(Math.cos(a) * (.85 - q * .25), .1 + q * 2.5, Math.sin(a) * (.85 - q * .25)); }, light!, vanish!, .12, p.core, p.main, { length: .4, glow: 1.1 });
  fx.motes(light!, 80, () => v3(fx.between(-.9, .9), fx.between(0, 2), fx.between(-.9, .9)), p, { over: .7, vel: () => v3(0, fx.between(.7, 1.9), 0), life: .9, size: .055 });
  const mid = cast.at('Chest', vanish!); fx.flash(vanish!, mid, 1.9, WHITE, .36, CELL.rays); fx.motes(vanish!, 46, () => mid.clone().add(v3(fx.between(-.35, .35), fx.between(-.9, .6), fx.between(-.2, .2))), { ...WHITE, cells: [CELL.feather, CELL.feather, CELL.spark] }, { vel: () => fx.way().multiplyScalar(1.2).add(v3(0, .8, 0)), size: .1, life: 1.5, gravity: .5, cover: .55, twinkle: false, power: 1.05 });
  shaft(fx, p, away, appear! - .14, appear! + .45, .8, 1); circle(fx, p, appear! - .12, appear! + .55, 1.2, away.clone().setY(.02)); fx.flash(appear!, mid.clone().add(away), 1.4, WHITE, .34, CELL.rays); fx.smoke(appear! + .1, 10, () => away.clone().add(v3(fx.between(-.4, .4), .08, fx.between(-.4, .4))), 0xcfc2a2, { size: .25, cover: .35, vel: () => fx.way(.15).multiplyScalar(1.1) });
  wings(fx, { ...cast, at: (b, t) => cast.at(b, t) }, WHITE, appear! - .02, appear! + .25, { size: 1, shift }); fx.actor = (t) => t >= vanish! && t < appear! ? { hidden: true } : { shift: shift(t) }; fx.lasts(appear! + 1); return fx;
}

// ------------------------------------------------------------------------------------------------ perks

/** Kneeling in a pool of light until something answers. */
export function blessedPrayer(cast: Cast): Effect {
  const fx = new Effect(cast, 31), p = own(cast), { kneel, release } = cast.cue as Record<string, number>, hands = (t: number): V3 => cast.palm('Left', t).lerp(cast.palm('Right', t), .5).add(v3(0, .14, .02)), end = cast.seconds - .55;
  circle(fx, p, .35, end, 1.5); shaft(fx, p, v3(0, 0, .1), kneel!, end - .1, .8, .7);
  for (let k = 0; k < 3; k++) fx.flat({ look: 'ripple', a: p.core, b: p.main, at: v3(0, .03, 0), size: 2.2, reveal: (t) => clamp01((t - kneel! - k * .42) / 1) * 1.3, glow: (t) => t < kneel! + k * .42 ? 0 : .7 * (1 - ramp(t, kneel! + .5 + k * .42, kneel! + 1 + k * .42)) });
  const halo = (t: number): V3 => cast.at('Head', t).add(v3(0, .16, -.14)); fx.flat({ look: 'holy', a: p.core, b: p.main, at: halo, size: .46, face: v3(0, .1, 1), spin: .5, reveal: (t) => ramp(t, kneel! + .1, release!), glow: (t) => swell(t, kneel! + .1, release!, end - .1, end + .35) });
  fx.flat({ look: 'rays', a: p.core, b: p.main, at: hands, size: .8, face: 'camera', spin: .5, glow: (t) => .9 * swell(t, kneel!, release!, end - .1, end + .2) }); fx.gather(kneel!, release!, 40, hands, .9, p); fx.flash(release!, hands(release!), .8, p, .4, CELL.rays);
  fx.motes(kneel!, 64, () => { const a = fx.r() * 6.283, r = fx.between(.3, 1.3); return v3(Math.cos(a) * r, .03, Math.sin(a) * r); }, { ...p, cells: [CELL.spark, CELL.cross, CELL.spark, CELL.glow] }, { over: 1.3, vel: () => v3(0, fx.between(.4, 1.1), 0), life: 1.5, size: .055, drag: 0, swirl: .35 });
  // The answer: a card of light, lowered to his hands.
  const card = join([[new THREE.BoxGeometry(.24, .34, .01), 0xf7e6b4], [new THREE.BoxGeometry(.205, .305, .014), 0x8c2a22], [new THREE.BoxGeometry(.03, .2, .02), 0xffd678], [new THREE.BoxGeometry(.13, .03, .02).translate(0, .035, 0), 0xffd678]]), fall = (t: number): V3 => hands(t).add(v3(0, mix(1.9, .22, easeOut((t - release! + .15) / .55)), .04));
  fx.solid({ geometry: card, glowTone: p.main, place: (t, o) => { o.position.copy(fall(t)); o.rotation.set(0, (1 - ramp(t, release! - .15, release! + .5)) * 7, 0); }, show: (t) => swell(t, release! - .15, release!, end + .1, end + .4), shine: () => .7, burn: (t) => ramp(t, end, end + .4) }); fx.flat({ look: 'rays', a: p.core, b: p.main, at: (t) => fall(t).add(v3(0, 0, -.03)), size: .6, face: 'camera', order: 7, glow: (t) => .8 * swell(t, release! - .1, release! + .1, end, end + .3) });
  fx.lamp(hands, p.main, (t) => .7 * swell(t, kneel!, release!, end, end + .3)); fx.lasts(end + .45); return fx;
}

/** Mercy runs out. */
export function fearTheJustice(cast: Cast): Effect {
  const fx = new Effect(cast, 32), { release, fear } = cast.cue as Record<string, number>, heart = (t: number): V3 => cast.at('Chest', t).add(v3(0, .08, .1)), p = BLOOD;
  circle(fx, LIGHT, .03, release! - .25, 1.35); circle(fx, p, release! - .3, fear! + .45, 1.55);
  fx.column({ look: 'rays', a: LIGHT.core, b: LIGHT.main, place: (_, o) => o.scale.set(.75, 2.6, .75), reveal: (t) => ramp(t, .1, .5), glow: (t) => .8 * swell(t, .1, .4, release! - .25, release! - .05) });
  // Smoke winds up him from the floor and closes over his head.
  for (const [r, h, g, flow] of [[.95, 2.5, 1, 1.6], [.7, 2.8, .9, -2.1]] as const) fx.column({ look: 'swirl', a: p.main, b: p.deep, cover: 1, foot: 1.1, head: .6, flow, place: (_, o) => o.scale.set(r, h, r), reveal: (t) => ramp(t, .35, release!), glow: (t) => g * 1.2 * swell(t, .35, .7, release! + .1, release! + .6) });
  for (let k = 0; k < 70; k++) { const a = fx.r() * 6.283, r = fx.between(.5, 1.05), born = fx.between(.3, release! - .05); fx.grain({ born, life: fx.between(.5, .9), pos: v3(Math.cos(a) * r, fx.between(0, 1.2), Math.sin(a) * r), vel: v3(0, fx.between(.6, 1.7), 0), size: fx.between(.35, .6), grow: .8, tone: 0x1b0508, fade: 0x3c0a10, cell: k % 2 ? CELL.smoke : CELL.puff, cover: .85, swirl: fx.between(3, 5), rise: .3, die: 1, spin: fx.between(-1, 1) }); }
  fx.gather(.3, release!, 46, heart, 1.3, p); for (let k = 0; k < 6; k++) fx.bolt(() => heart(release!), () => v3(Math.cos(k * 1.05) * 1.15, [.05, 1.9, .6, 2.3, .05, 1.3][k]!, Math.sin(k * 1.05) * 1.15), release! - .22 + k * .03, release! + .2, .13, p, { branches: 1, size: .4 });
  fx.flash(release!, heart(release!), 2, p, .4, CELL.rays); fx.blow(release!, v3(0, 1, 0), 1.6, p, { cracks: true, smoke: 0 });
  wings(fx, cast, p, release! + .02, fear! + .5, { size: 1.15, tone: 0xa31218, beat: 5 });
  // Judgement rolls out over everyone beside him.
  for (const k of [0, 1, 2]) fx.flat({ look: 'shock', a: p.core, b: p.main, cover: .6, at: v3(0, .04 + k * .03, 0), size: cast.target.z + .8, reveal: (t) => easeOut((t - fear! - k * .09) / .7, 2), glow: (t) => t < fear! + k * .09 ? 0 : 1.1 * (1 - ramp(t, fear! + .35 + k * .09, fear! + .85 + k * .09)) });
  const land = fear! + .22; fx.hits.push(land); fx.smoke(fear!, 34, () => { const a = fx.r() * 6.283; return v3(Math.cos(a) * .7, .2, Math.sin(a) * .7); }, 0x25070b, { size: .4, cover: .7, vel: () => { const a = fx.r() * 6.283; return v3(Math.cos(a) * 4.5, fx.between(.1, .5), Math.sin(a) * 4.5); }, life: 1 });
  const face = cast.chest.clone().add(v3(0, .62, 0)); for (let k = 0; k < 5; k++) fx.trail((t) => { const a = k * 1.257 + t * 7; return face.clone().add(v3(Math.cos(a) * .3, .06 * Math.sin(a * 3) + (k % 2) * .1 - .1, Math.sin(a) * .3)); }, land, land + .9, .1, p.core, p.main, { look: 'smoke', length: .4, glow: 1.1, cover: .6 }); fx.flat({ look: 'seal', seed: 5, a: p.core, b: p.main, at: face.clone().add(v3(0, .72, 0)), size: .28, face: 'camera', reveal: (t) => ramp(t, land, land + .25), glow: (t) => 1.2 * swell(t, land, land + .15, land + .7, land + 1) });
  fx.lamp(heart, p.main, (t) => 1.1 * swell(t, release! - .2, release!, fear! + .2, fear! + .7)); fx.actor = (t) => ({ form: t < release! ? 'john' : 'spirit' }); fx.lasts(land + 1.05); return fx;
}

/** The red goes out of him like breath on a cold day, and the water is still. */
export function innerPeace(cast: Cast): Effect {
  const fx = new Effect(cast, 33), { gather, release, calm } = cast.cue as Record<string, number>, heart = (t: number): V3 => cast.at('Chest', t).add(v3(0, .05, .14));
  for (let k = 0; k < 46; k++) { const t = fx.between(.1, release! - .2), bone = ['Head', 'Chest', 'LeftArm', 'RightArm', 'Hips', 'LeftForeArm', 'RightForeArm'][k % 7]!, at = cast.at(bone, t).addScaledVector(fx.way(), .16); fx.grain({ born: t, life: fx.between(.7, 1.2), pos: at, vel: v3(at.x * 1.1, fx.between(.5, 1.3), at.z * 1.1 - .2), size: .26, grow: .7, tone: 0x4c0b10, fade: 0x150508, cell: k % 2 ? CELL.smoke : CELL.puff, cover: .6, rise: .25, die: 1.2, swirl: .8 }); }
  fx.motes(.15, 30, () => cast.at('Chest', .5).addScaledVector(fx.way(), .5), BLOOD, { over: .8, vel: () => v3(0, fx.between(.6, 1.4), 0), size: .05 });
  fx.gather(gather!, release!, 46, heart, 1.2, WHITE); circle(fx, WHITE, gather!, calm! + .55, 1.5); fx.body({ look: 'sun', a: WHITE.core, b: LIGHT.main, place: (t, o) => { o.position.copy(heart(t)); o.scale.setScalar(.17 * ramp(t, gather!, release!)); }, glow: (t) => .9 * swell(t, gather!, release! - .1, release!, release! + .25) });
  fx.flash(release!, heart(release!), 1.9, WHITE, .5, CELL.rays); fx.body({ look: 'water', a: WHITE.core, b: LIGHT.main, place: (t, o) => { o.position.set(0, 1.05, 0); o.scale.setScalar(.3 + 1.9 * easeOut((t - release!) / .8)); }, glow: (t) => t < release! ? 0 : .9 * (1 - ramp(t, release! + .15, release! + .8)) });
  for (let k = 0; k < 4; k++) fx.flat({ look: 'ripple', a: 0xffffff, b: 0xbfe4ff, at: v3(0, .03, 0), size: 2.7, reveal: (t) => clamp01((t - release! - k * .28) / 1.1) * 1.3, glow: (t) => t < release! + k * .28 ? 0 : .75 * (1 - ramp(t, release! + .6 + k * .28, release! + 1.1 + k * .28)) });
  // A white lotus opens round his feet.
  for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 9; k++) { const a = (k + ring * .5) / 9 * 6.283, shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(.2, .14, .19, .46, 0, .66); shape.bezierCurveTo(-.19, .46, -.2, .14, 0, 0); const leaf = new THREE.ShapeGeometry(shape, 8), q = leaf.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) q.setZ(i, .35 * q.getX(i) ** 2 * 5 - .25 * q.getY(i) ** 2); leaf.computeVertexNormals(); const open = release! + .05 + ring * .1; fx.solid({ geometry: leaf, tone: ring ? 0xffe7b8 : 0xffffff, glowTone: WHITE.core, ghost: 1, place: (t, o) => { const s = spring((t - open) / .6); o.position.set(Math.sin(a) * (.42 + ring * .2), .03, Math.cos(a) * (.42 + ring * .2)); o.rotation.set(mix(-.05, .95 + ring * .25, s), a, 0, 'YXZ'); o.scale.setScalar(Math.max(.01, s * (1.05 - ring * .1))); }, show: (t) => .85 * swell(t, open, open + .25, calm! + .45, calm! + .95), shine: () => .15 }); }
  fx.motes(release!, 40, () => v3(fx.between(-1, 1), fx.between(1.2, 2.4), fx.between(-1, 1)), { ...WHITE, cells: [CELL.petal, CELL.petal, CELL.spark] }, { over: .7, vel: () => v3(fx.between(-.2, .2), fx.between(-.5, -.2), 0), life: 1.6, size: .06, cover: .5, twinkle: false, power: 1.05 });
  fx.lamp(heart, LIGHT.main, (t) => .9 * swell(t, gather!, release!, release! + .2, calm! + .5)); fx.actor = (t) => ({ form: t < release! ? 'spirit' : 'john' }); fx.lasts(calm! + 1); return fx;
}

/** A thought with the weight of a bell. */
export function mindBlast(cast: Cast): Effect {
  const fx = new Effect(cast, 34), p = own(cast), { gather, release } = cast.cue as Record<string, number>, brow = (t: number): V3 => cast.at('Head', t).add(v3(0, .13, .15)), skull = cast.chest.clone().add(v3(0, .46, -.02)), from = brow(release!), way = skull.clone().sub(from), land = release! + .2;
  for (let k = 0; k < 3; k++) fx.flat({ look: 'holy', a: p.core, b: p.main, at: brow, size: (t) => mix(.85, .2, ramp(t, gather! - .25, release!)) * (1 - k * .2), face: (t) => v3(Math.sin(t * 5 + k * 2.1) * .7, Math.cos(t * 4 + k * 2.1) * .7, 1), spin: 3 - k * 2.5, reveal: (t) => ramp(t, gather! - .25 + k * .05, gather! + k * .05), glow: (t) => 1.05 * swell(t, gather! - .25, gather!, release! - .03, release! + .05) });
  fx.gather(.05, release!, 34, brow, .8, p); fx.flash(release!, from, .9, p, .3, CELL.rays); fx.lamp(brow, p.main, (t) => .8 * swell(t, gather! - .2, release! - .05, release!, release! + .2));
  for (let k = 0; k < 9; k++) { const go = release! + k * .035, q = (t: number): number => clamp01((t - go) / .3); fx.flat({ look: 'ripple', a: p.core, b: p.main, at: (t) => from.clone().addScaledVector(way, q(t)), size: (t) => .18 + .5 * q(t), face: way, reveal: () => .8, glow: (t) => t < go || q(t) >= 1 ? 0 : 1.5 }); }
  fx.ribbon({ look: 'silk', n: 30, a: p.core, b: p.main, flow: 6, path: (u, t) => from.clone().addScaledVector(way, u * easeOut((t - release!) / .2, 1.4)), width: (u) => .25 + .6 * u, glow: (t) => t < release! ? 0 : 1.15 * (1 - ramp(t, release! + .28, release! + .5)) });
  for (const hit of [land, land + .16]) { fx.flash(hit, skull, hit === land ? 1 : .7, p); fx.flat({ look: 'shock', a: p.core, b: p.main, at: skull, size: 1.1, face: 'camera', reveal: (t) => easeOut((t - hit) / .4), glow: (t) => t < hit ? 0 : 1 - ramp(t, hit + .1, hit + .42) }); }
  fx.hits.push(land); fx.sparks(land, skull, 30, 3, p, { along: v3(0, .3, .8) }); // a memory breaks like stained glass
  fx.pieces(26, () => ({ born: land, life: fx.between(.7, 1.3), pos: skull.clone().addScaledVector(fx.way(), .12), vel: fx.way().multiplyScalar(fx.between(.8, 2.2)).add(v3(0, 1.1, .8)), size: v3(.1, .12, .012).multiplyScalar(fx.between(.5, 1.3)), gravity: 5, drag: .7 }), { tone: p.main, glowTone: p.core, ghost: .6, shine: () => .5 });
  for (let k = 0; k < 4; k++) fx.trail((t) => { const a = k * 1.571 + (t - land) * 9, r = .28 + .06 * Math.sin(t * 13 + k); return skull.clone().add(v3(Math.cos(a) * r, .22 + .05 * Math.sin(a * 2), Math.sin(a) * r)); }, land + .1, land + 1, .09, p.core, p.main, { length: .3 }); fx.motes(land + .1, 16, () => skull.clone().add(v3(0, .24, 0)).addScaledVector(fx.way(.3), .3), { ...p, cells: [CELL.star] }, { over: .8, life: .6, swirl: 4, mid: skull, size: .06, vel: () => v3(0, .1, 0) }); fx.lasts(land + 1.3); return fx;
}

/** He calls, and the floor lets somebody through. On the board the Guardian comes by itself, see `guardianArrival`. */
export function spiritGuardian(cast: Cast): Effect {
  const fx = new Effect(cast, 35), p = own(cast), { call, release, risen } = cast.cue as Record<string, number>, spot = v3(-1.15, 0, 1.55), hand = (t: number): V3 => cast.palm('Left', t);
  circle(fx, p, .03, release!, 1); fx.gather(.05, release!, 26, hand, .6, p); fx.flash(release! - .05, hand(release! - .05), .4, p, .24, CELL.rays);
  const goal = cast.board ? v3(0, .05, 1.1) : spot; fx.trail((t) => flight(hand(release! - .05), goal, .6, .3)(clamp01((t - release! + .18) / .22)), release! - .18, release! + .04, .2, p.core, p.main, { look: 'plasma', length: .16, glow: 1.3 });
  fx.lamp(hand, p.main, (t) => .5 * swell(t, .1, release! - .1, release!, release! + .3));
  if (cast.board) { fx.flat({ look: 'shock', a: p.core, b: p.main, at: goal, size: .9, reveal: (t) => easeOut((t - release!) / .4), glow: (t) => t < release! ? 0 : .8 * (1 - ramp(t, release! + .1, release! + .45)) }); fx.lasts(release! + .5); return fx; }
  // The Guardian itself is the model the game already has. It brings its own arrival; here that is only played at the pace of his hand.
  const end = cast.seconds + .35, guardian = createSpiritGuardian(2), lights: THREE.Object3D[] = []; guardian.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o); }); lights.forEach((l) => l.removeFromParent());
  const start = release! - .05, state = guardian.userData.guardianVisual as { age: number };
  fx.prop(guardian, (t, o) => { o.visible = t > start && t < end + .6; if (!o.visible) return; o.position.copy(spot); o.rotation.y = .15; state.age = (t - start) * 1.15 / (risen! - start); updateSpiritGuardianVisuals(guardian, 0); }, () => undefined);
  arrive(fx, p, spot, call!, release!, risen!); fx.lasts(end + .6); return fx;
}
/** The floor opens, and light closes round whoever steps out. It stays thin enough to see them both. */
function arrive(fx: Effect, p: Palette, spot: V3, open: number, rise: number, risen: number): void {
  const at = (x: number, y: number, z: number): V3 => spot.clone().add(v3(x, y, z)); circle(fx, p, open, risen + .25, 1.35, at(0, .022, 0));
  fx.blow(rise + .04, at(0, .15, 0), .62, p, { cracks: true, smoke: 8 }); shaft(fx, p, spot, rise, risen - .2, .62, .34);
  for (let k = 0; k < 4; k++) fx.trail((t) => { const q = clamp01((t - rise) / (risen - rise)), a = k * 1.571 - q * 10; return at(Math.cos(a) * (.95 - .3 * q), .05 + q * 2.3, Math.sin(a) * (.95 - .3 * q)); }, rise, risen, .11, p.core, p.main, { length: .34, glow: .95 });
  fx.pieces(18, () => { const a = fx.r() * 6.283; return { born: rise + fx.r() * .3, life: fx.between(.8, 1.4), pos: at(Math.cos(a) * .8, .05, Math.sin(a) * .8), vel: v3(Math.cos(a) * .4, fx.between(1.5, 3), Math.sin(a) * .4), size: v3(.09, .09, .08).multiplyScalar(fx.between(.5, 1.3)), gravity: 4, swirl: 1.2, mid: spot }; }, { tone: 0x66625a, glowTone: p.main, shine: () => .5, gloss: .1 });
  fx.flash(risen, at(0, 1.5, 0), .55, WHITE, .3, CELL.rays); fx.flat({ look: 'shock', a: p.core, b: p.main, at: at(0, .04, 0), size: 2.1, reveal: (t) => easeOut((t - risen) / .6), glow: (t) => t < risen ? 0 : .8 * (1 - ramp(t, risen + .15, risen + .65)) });
  fx.motes(risen - .05, 30, () => at(fx.between(-1, 1), fx.between(1, 2.2), fx.between(-.3, .3)), { ...WHITE, cells: [CELL.feather, CELL.feather, CELL.spark] }, { over: .3, vel: () => v3(fx.between(-.7, .7), fx.between(0, .5), fx.between(-.3, .5)), gravity: .5, life: 1.5, size: .1, cover: .5, twinkle: false, power: 1 }); fx.lasts(risen + 1);
}
export function guardianArrival(cast: Cast): Effect { const fx = new Effect(cast, 36); arrive(fx, own(cast), v3(), 0, .1, .95); return fx; }

export const JOHN: Record<string, { name: string; clip: string; near?: number; make: (cast: Cast) => Effect }> = {
  'blessed-light': { name: 'Blessed Light', clip: 'Blessed_Light', make: blessedLight }, cleanse: { name: 'Cleanse', clip: 'Cleanse', make: cleanse }, repent: { name: 'Repent!', clip: 'Repent', near: 2.6, make: repent }, enforce: { name: 'Enforce', clip: 'Enforce', make: enforce }, 'blessed-might': { name: 'Blessed Might', clip: 'Blessed_Might', make: blessedMight },
  'blessed-block': { name: 'Blessed Block', clip: 'Blessed_Block', make: blessedBlock }, 'feed-the-spirit': { name: 'Feed the Spirit', clip: 'Feed_The_Spirit', make: feedTheSpirit }, thorns: { name: 'Thorns', clip: 'Thorns', near: 1.8, make: thorns }, 'blessed-swiftness': { name: 'Blessed Swiftness', clip: 'Blessed_Swiftness', make: blessedSwiftness }, resurrection: { name: 'Resurrection', clip: 'Resurrection', make: resurrection },
  'blessed-prayer': { name: 'Blessed Prayer', clip: 'Blessed_Prayer', make: blessedPrayer }, 'fear-the-justice': { name: 'Fear the Justice', clip: 'Fear_The_Justice', near: 2.6, make: fearTheJustice }, 'inner-peace': { name: 'Inner Peace', clip: 'Inner_Peace', make: innerPeace }, 'mind-blast': { name: 'Mind Blast', clip: 'Mind_Blast', make: mindBlast }, 'spirit-guardian': { name: 'Spirit Guardian', clip: 'Spirit_Guardian', make: spiritGuardian },
};
