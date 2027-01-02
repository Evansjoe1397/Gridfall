import * as THREE from 'three';
import { CELL, Effect, clamp01, easeIn, easeOut, flight, join, mix, ramp, shade, spring, swell, v3, type Cast, type Palette, type V3 } from './kit.ts';

/** The Force has hardly any colour: pale water, moved air, and whatever dust was lying about. */
const FORCE: Palette = { core: 0xe2f4ff, main: 0x86c2f2, deep: 0x2a5f9c, smoke: 0x8f949a, spark: 0xf2fbff, cells: [CELL.spark, CELL.glow, CELL.spark] };
const DUST = 0x66635d;
const HOT: Palette = { core: 0xfff0c4, main: 0xff9a3a, deep: 0xa83a0c, smoke: 0x3a342e, spark: 0xfff2d0 };

/** Dust driven out along the floor. */
function dust(fx: Effect, t: number, at: V3, n: number, size = 1, way?: V3): void {
  fx.smoke(t, n, () => v3(at.x + fx.between(-.25, .25) * size, .07, at.z + fx.between(-.25, .25) * size), DUST, { size: .2 * size, grow: 3, cover: .5, life: .85, vel: () => { const a = fx.r() * 6.283; return way ? way.clone().multiplyScalar(fx.between(.5, 1.1)).add(v3(fx.between(-.6, .6), fx.between(.05, .4), fx.between(-.5, .5))) : v3(Math.cos(a) * 1.7 * size, fx.between(.05, .35), Math.sin(a) * 1.7 * size); } });
}
/** A ring of pressed air. */
function press(fx: Effect, t: number, at: V3 | ((t: number) => V3), size: number, face: 'camera' | 'ground' | V3, glow = 1, seconds = .5): void {
  fx.flat({ look: 'shock', a: FORCE.core, b: FORCE.main, cover: .15, at, size, face, reveal: (x) => easeOut((x - t) / seconds), glow: (x) => x < t ? 0 : glow * (1 - ramp(x, t + seconds * .3, t + seconds)) }); fx.lasts(t + seconds);
}
/** A blow with the hand or foot: short, white and physical. */
function smack(fx: Effect, t: number, at: V3, size: number, way = v3(0, .2, 1)): void {
  fx.flash(t, at, size * .6, FORCE, .16); fx.sparks(t, at, 20 * size, 3 * size, FORCE, { along: way, size: .035, life: .35 }); press(fx, t, at, size * .75, 'camera', 1, .32);
  for (let k = 0; k < 7; k++) { const a = k * .898, out = v3(Math.cos(a), Math.sin(a), 0); fx.grain({ born: t, life: .2, pos: at.clone().addScaledVector(out, size * .22), vel: out.clone().multiplyScalar(size * 2.2), size: .1 * size, grow: .03, tone: 0xffffff, fade: FORCE.main, cell: CELL.streak, stretch: .6, rise: .05, drag: 3 }); }
  fx.lamp(at, FORCE.main, (x) => x < t ? 0 : .5 * Math.exp(-(x - t) * 12)); fx.hits.push(t);
}
/** A hit that can be read from across the board: a white star, hot sparks, and rings of pressed air on the body and on the floor. */
function strike(fx: Effect, t: number, at: V3, size: number, way = v3(0, .2, 1)): void {
  fx.flash(t, at, size * .8, { ...FORCE, main: 0xb9dcff }, .2); fx.grain({ born: t, life: .13, pos: at, size: size * .95, grow: size * .5, tone: 0xffffff, fade: HOT.core, power: 2, cell: CELL.star, rise: .04, die: 2, cover: .5 });
  for (let k = 0; k < 11; k++) { const a = k * .571 + size, out = v3(Math.cos(a), Math.sin(a), 0), long = k % 2 ? 1 : .6; fx.grain({ born: t, life: .24, pos: at.clone().addScaledVector(out, size * .24), vel: out.clone().multiplyScalar(size * 4.4 * long), size: .15 * size, grow: .03, tone: 0xffffff, fade: k % 3 ? HOT.core : FORCE.main, power: 1.7, cell: CELL.streak, stretch: .75 * long, rise: .04, drag: 4.5, cover: .4 }); }
  fx.sparks(t, at, 30 * size, 4.2 * size, HOT, { along: way, size: .05, life: .5, gravity: 7 }); press(fx, t, at, size * .8, 'camera', .8, .3); press(fx, t + .03, at, size * .7, way, 1.1, .36); press(fx, t, v3(at.x, fx.level(at) + .03, at.z), size * .95, 'ground', .6, .45);
  fx.smoke(t, Math.round(5 * size), () => at.clone().addScaledVector(fx.way(), .1), DUST, { size: .16 * size, grow: 2.6, cover: .35, life: .5, vel: () => way.clone().multiplyScalar(1.4).addScaledVector(fx.way(), .6) });
  fx.lamp(at, 0xffe2b8, (x) => x < t ? 0 : .95 * size * Math.exp(-(x - t) * 9)); fx.hits.push(t); fx.lasts(t + .55);
}
/** Limbs leave a wake only while they are fast. */
function wake(fx: Effect, where: (t: number) => V3, from: number, to: number, width: number, glow = .9): void { fx.trail(where, from, to, width, FORCE.core, FORCE.main, { look: 'silk', length: .16, glow, fade: .16 }); }

/** The blade itself: lit from the hilt he holds, with its hum, its light on the floor and the sheet it leaves behind. */
function saber(fx: Effect, cast: Cast): { root: (t: number) => V3; tip: (t: number) => V3 } {
  const [lit, out] = cast.cue.blade as unknown as [number, number], dir = (t: number): V3 => v3(0, 1, 0).applyQuaternion(cast.turn('Saber', t)), LONG = 1.02, root = (t: number): V3 => cast.at('Saber', t).addScaledVector(dir(t), .142), grow = (t: number): number => easeOut((t - lit) / .16, 2) * (1 - ramp(t, out - .14, out)), tip = (t: number): V3 => root(t).addScaledVector(dir(t), LONG * grow(t)), tint = shade(cast.tint), pale = tint.clone().lerp(new THREE.Color(1, 1, 1), .55), on = (t: number): boolean => t > lit && t < out;
  const hum = (t: number): number => 1 + .07 * Math.sin(t * 91) + .05 * Math.sin(t * 57);
  // On the board the figure holds a blade of its own; only its light is added.
  if (!cast.board) fx.ribbon({ look: 'blade', n: 12, a: 0xffffff, b: pale, cover: 1, path: (u, t) => root(t).lerp(tip(t), u), width: () => .088, glow: (t) => on(t) ? 1.5 * hum(t) : 0 });
  fx.ribbon({ look: 'bolt', n: 12, a: tint, b: tint, cover: .1, path: (u, t) => root(t).lerp(tip(t), u * 1.04 - .02), width: () => .46, glow: (t) => on(t) ? (cast.board ? .6 : .9) * hum(t) : 0 });
  fx.sweep({ root: (t) => root(t).lerp(tip(t), .12), tip, from: lit + .14, to: out - .12, length: .13, a: pale, b: tint, glow: 1.15, fade: .1 });
  fx.flash(lit, root(lit + .02), .38, { core: 0xffffff, main: cast.tint, deep: cast.tint, smoke: 0 }, .22); fx.sparks(lit, root(lit + .02), 12, 1.6, { ...FORCE, main: cast.tint });
  fx.flat({ look: 'glow', a: pale, b: tint, at: (t) => root(t).lerp(tip(t), .5).setY(.02), size: 1.05, glow: (t) => .5 * swell(t, lit, lit + .12, out - .12, out) });
  fx.lamp((t) => root(t).lerp(tip(t), .5), cast.tint, (t) => .62 * swell(t, lit, lit + .1, out - .12, out) * hum(t)); return { root, tip };
}
/** A cut that stays in the air glowing, and cools. */
function cut(fx: Effect, cast: Cast, t: number, at: V3, slope: number, size = .6): void {
  const way = v3(Math.cos(slope), Math.sin(slope), 0), tint = shade(cast.tint), pale = tint.clone().lerp(new THREE.Color(1, 1, 1), .6);
  fx.ribbon({ look: 'blade', n: 20, a: 0xffffff, b: pale, cover: .6, path: (u, x) => at.clone().addScaledVector(way, (u * 2 - 1) * size * easeOut((x - t + .02) / .07)).add(v3(0, 0, -.12 * (1 - (u * 2 - 1) ** 2))), width: (u) => .16 * Math.sin(u * 3.1416), glow: (x) => x < t - .02 ? 0 : 1.7 * (1 - ramp(x, t + .07, t + .3)) });
  fx.ribbon({ look: 'plasma', n: 20, a: HOT.core, b: HOT.main, flow: .3, path: (u) => at.clone().addScaledVector(way, (u * 1.7 - .85) * size), width: (u) => .1 * Math.sin(u * 3.1416), glow: (x) => x < t ? 0 : 1.1 * (1 - ramp(x, t + .25, t + .85)) });
  fx.flash(t, at, size * .9, { core: 0xffffff, main: cast.tint, deep: cast.tint, smoke: 0 }, .18); fx.sparks(t, at, 34, 3.6, HOT, { along: way.clone().multiplyScalar(.9).add(v3(0, .3, -.3)), gravity: 8, life: .7 }); fx.hits.push(t); fx.lasts(t + .85);
}
/** Something heavy hangs on its feet: a slow, cold ring. */
function slowed(fx: Effect, at: V3, t: number): void {
  for (let k = 0; k < 2; k++) fx.flat({ look: 'vortex', a: FORCE.core, b: FORCE.deep, at: v3(at.x, .03 + k * .14, at.z), size: .62 - k * .16, spin: 2.2 - k * 5, glow: (x) => .9 * swell(x, t, t + .15, t + .7, t + 1.1) });
  fx.motes(t, 16, () => at.clone().add(v3(fx.between(-.4, .4), .55, fx.between(-.4, .4))), FORCE, { over: .5, vel: () => v3(0, -.5, 0), life: .7, size: .05 }); fx.lasts(t + 1.1);
}
/** Small stones that forget their weight for a moment. */
function stones(fx: Effect, from: number, seconds: number, n: number, at: V3, radius: number, up = 1, push = v3()): void {
  fx.pieces(n, () => { const a = fx.r() * 6.283, r = radius * fx.between(.35, 1); return { born: from + fx.r() * .15, life: seconds * fx.between(.7, 1.1), pos: at.clone().add(v3(Math.cos(a) * r, .04, Math.sin(a) * r)), vel: v3(0, up * fx.between(.5, 1.2), 0).add(push.clone().multiplyScalar(fx.between(.6, 1.2))), size: v3(.07, .08, .06).multiplyScalar(fx.between(.5, 1.5)), gravity: .35, drag: 1.5, spin: fx.between(1, 4) }; }, { tone: 0x77756f, gloss: .1, glowTone: FORCE.main, shine: () => .35 });
}

// ------------------------------------------------------------------------------------------------ attacks

/** One button, one cut. */
export function lightTheSaber(cast: Cast): Effect {
  const fx = new Effect(cast, 41), t0 = cast.cue.release!; saber(fx, cast);
  cut(fx, cast, t0, cast.chest.clone().add(v3(0, .02, -.16)), -.72, .72); dust(fx, t0, v3(0, 0, .5), 7, .8, v3(0, 0, 1.2)); slowed(fx, cast.target, t0 + .15);
  fx.smoke(t0 + .1, 6, () => cast.chest.clone().add(v3(fx.between(-.25, .25), fx.between(-.15, .15), -.2)), 0x55565c, { size: .14, vel: () => v3(0, .6, 0), cover: .35, over: .5 }); return fx;
}

/** He goes low, and the blade does the talking: one wide cut at the knees. The steps that follow it are `danceStep`. */
export function danceThrough(cast: Cast): Effect {
  const fx = new Effect(cast, 42), t0 = cast.cue.release!, blade = saber(fx, cast), tint = shade(cast.tint), pale = tint.clone().lerp(new THREE.Color(1, 1, 1), .6);
  // The air he draws round himself on the way down.
  for (const [bone, w, g] of [['LeftHand', .2, .7], ['LeftFoot', .24, .9], ['RightFoot', .24, .9]] as const) fx.trail((t) => cast.at(bone, t), .12, t0 + .2, w, FORCE.core, FORCE.main, { look: 'silk', length: .22, glow: g, fade: .22, n: 40 });
  fx.sweep({ root: (t) => blade.root(t).lerp(blade.tip(t), .25), tip: (t) => blade.root(t).lerp(blade.tip(t), 1.08), from: t0 - .26, to: t0 + .12, length: .2, a: pale, b: tint, glow: .95, fade: .2 });
  // The cut runs on past the blade as a low crescent, through the target and out behind it.
  for (const [lag, wide, g] of [[0, .34, 1.45], [.05, .2, .9]] as const) fx.ribbon({ look: lag ? 'silk' : 'plasma', n: 46, a: lag ? FORCE.core : 0xffffff, b: lag ? FORCE.main : pale, flow: 1.4, path: (u, t) => { const r = mix(.8, cast.target.z + .55, easeOut((t - t0 + .06 - lag) / .24, 1.6)), a = (u - .5) * Math.min(1.7, 3.1 / r); return v3(Math.sin(a) * r, fx.level(cast.target) * clamp01(r / cast.target.z) + .5 + .1 * Math.sin(u * 3.14), Math.cos(a) * r); }, width: (u) => wide * Math.sin(u * 3.14), glow: (t) => g * swell(t, t0 - .06 + lag, t0 + lag, t0 + .2, t0 + .44) });
  const knees = cast.chest.clone().add(v3(0, -.5, -.2)); cut(fx, cast, t0, knees, .1, 1); cut(fx, cast, t0 + .1, knees.clone().add(v3(.04, .42, -.02)), -.62, .7); strike(fx, t0 + .01, knees, 1.35, v3(.5, .3, .7));
  dust(fx, t0 - .1, v3(0, 0, .4), 12, 1, v3(0, 0, 1.5)); dust(fx, t0, cast.target, 10, 1.1); press(fx, t0 - .3, v3(0, .03, 0), 1.5, 'ground', .7, .6);
  fx.flat({ look: 'cracks', a: pale, b: tint, cover: .6, at: cast.target.clone().add(v3(0, .013, 0)), size: .95, reveal: (t) => easeOut((t - t0) / .18) * 1.1, glow: (t) => t < t0 ? 0 : .95 * (1 - ramp(t, t0 + .4, t0 + 1.1)) });
  slowed(fx, cast.target, t0 + .2); fx.hits.length = 1; return fx;
}

/** He asks for it politely, once. */
export function forceDisarm(cast: Cast): Effect {
  const fx = new Effect(cast, 43), { grip, release } = cast.cue as Record<string, number>, hand = (t: number): V3 => cast.palm('Left', t), goal = cast.chest.clone().add(v3(-.25, -.05, -.25)), caught = release! + .34;
  fx.gather(.1, grip!, 24, hand, .5, FORCE); for (let k = 0; k < 4; k++) fx.flat({ look: 'ripple', a: FORCE.core, b: FORCE.main, cover: .15, at: (t) => hand(grip!).lerp(goal, clamp01((t - grip! + .2 - k * .05) / .2)), size: .42, face: v3(0, 0, 1), reveal: () => .85, glow: (t) => 1.2 * swell(t, grip! - .2 + k * .05, grip! - .1 + k * .05, grip! + k * .05, grip! + .06 + k * .05) });
  fx.body({ look: 'water', a: FORCE.core, b: FORCE.main, cover: .12, place: (t, o) => { o.position.copy(goal); o.scale.setScalar(.36 * (1 - .2 * ramp(t, grip!, release!)) + .012 * Math.sin(t * 60)); }, glow: (t) => 1.1 * swell(t, grip! - .05, grip! + .05, release!, release! + .1) });
  // What he takes: the card comes across the board turning over, and stops in his hand.
  const line = flight(goal, hand(caught), .35, -.3), where = (t: number): V3 => t < release! ? goal.clone().add(v3(Math.sin(t * 80) * .012, 0, 0)) : t < caught ? line(easeIn(clamp01((t - release!) / (caught - release!)), 1.3)) : hand(t), card = join([[new THREE.BoxGeometry(.26, .37, .012), 0xe4d6c2], [new THREE.BoxGeometry(.225, .335, .016), 0x9c2b26], [new THREE.BoxGeometry(.028, .24, .022).rotateZ(.7), 0xf1e2c4], [new THREE.BoxGeometry(.028, .24, .022).rotateZ(-.7), 0xf1e2c4]]);
  fx.solid({ geometry: card, glowTone: FORCE.main, place: (t, o) => { o.position.copy(where(t)); o.rotation.set(.2, ramp(t, release!, caught) * 12.566, .15 + Math.sin(t * 70) * .05 * (1 - ramp(t, release!, release! + .05))); }, show: (t) => swell(t, grip! - .1, grip! + .03, caught + .55, caught + .8), shine: () => .6, burn: (t) => ramp(t, caught + .45, caught + .8) });
  fx.trail(where, release!, caught, .3, FORCE.core, FORCE.main, { look: 'silk', length: .2, glow: 1.25 }); press(fx, release!, goal, .85, 'camera', 1.1, .4); fx.sparks(release!, goal, 20, 2.4, FORCE, { along: v3(0, .3, -1) }); press(fx, caught, hand(caught), .5, 'camera', 1, .35); fx.flash(caught, hand(caught), .3, FORCE);
  for (let k = 0; k < 5; k++) fx.trail((t) => flight(goal.clone().add(v3(Math.cos(k * 1.26) * .3, Math.sin(k * 1.26) * .3, 0)), hand(release!), 0)(clamp01((t - release! - k * .015) / .24)), release! + k * .015, release! + .25 + k * .015, .1, FORCE.core, FORCE.main, { length: .12, glow: .9 });
  fx.hits.push(release!); return fx;
}

/** Low, flat and very rude. */
export function cutThemLegs(cast: Cast): Effect {
  const fx = new Effect(cast, 44), { sweep, release } = cast.cue as Record<string, number>, foot = ['LeftToes', 'RightToes'].map((b) => [b, cast.at(b, release!).clone().setY(0).length()] as const).sort((a, b) => b[1] - a[1])[0]![0], toe = (t: number): V3 => { const p = cast.at(foot, t); return p.setY(Math.max(.05, p.y)); }, heart = (t: number): V3 => cast.at('Hips', t).setY(.16);
  fx.sweep({ root: (t) => heart(t).lerp(toe(t), .45), tip: (t) => heart(t).lerp(toe(t), 1.25), from: sweep! - .12, to: release! + .14, length: .2, a: FORCE.core, b: FORCE.main, glow: 1.5, fade: .22 }); fx.trail(toe, sweep! - .12, release! + .14, .34, FORCE.core, FORCE.main, { look: 'silk', length: .22, glow: 1.3 });
  // A scythe of air leaves his foot and keeps going.
  fx.ribbon({ look: 'plasma', n: 50, a: FORCE.core, b: FORCE.main, flow: 1, path: (u, t) => { const r = .7 + easeOut((t - release! + .05) / .3, 1.6) * 1.5, a = (u - .5) * 2.1; return v3(Math.sin(a) * r, .17, Math.cos(a) * r); }, width: (u) => .3 * Math.sin(u * 3.14), glow: (t) => 1.3 * swell(t, release! - .06, release!, release! + .14, release! + .36) });
  fx.smoke(sweep!, 30, () => { const a = fx.r() * 6.283; return v3(Math.cos(a) * .8, .07, Math.sin(a) * .8); }, DUST, { over: .25, size: .2, cover: .5, vel: () => { const a = fx.r() * 6.283; return v3(Math.cos(a) * 1.7, fx.between(.1, .5), Math.sin(a) * 1.7); }, life: .9 });
  press(fx, release!, v3(0, .03, 0), 1.7, 'ground', 1, .55); const shin = cast.target.clone().add(v3(0, .3, -.2)); smack(fx, release! + .05, shin, 1.05, v3(.8, .3, 0)); fx.pieces(14, () => ({ born: release! + .05, life: fx.between(.5, 1), pos: shin.clone().setY(.08), vel: v3(fx.between(-.5, 2.2), fx.between(1, 2.6), fx.between(-.6, .8)), size: v3(.05, .06, .05).multiplyScalar(fx.between(.5, 1.5)) }), { tone: 0x6f6c66, gloss: .1 }); slowed(fx, cast.target, release! + .2); return fx;
}

/** Good manners first. */
export function helloThere(cast: Cast): Effect {
  const fx = new Effect(cast, 45), { greet, release } = cast.cue as Record<string, number>;
  press(fx, greet!, v3(0, .03, 0), 1.6, 'ground', .8, .8); fx.flat({ look: 'rays', a: FORCE.core, b: FORCE.main, at: (t) => cast.at('Chest', t).add(v3(0, .1, -.35)), size: 1.5, face: 'camera', spin: .4, order: 6, glow: (t) => .7 * swell(t, greet! - .15, greet! + .1, greet! + .35, greet! + .6) }); fx.motes(greet! - .1, 30, () => v3(fx.between(-.9, .9), fx.between(.2, 2), fx.between(-.3, .6)), { ...FORCE, cells: [CELL.star, CELL.spark] }, { over: .5, size: .055, life: .8 });
  saber(fx, cast); const at = cast.chest.clone().add(v3(0, .05, -.18)); cut(fx, cast, release!, at, .95, .85); cut(fx, cast, release! + .08, at.clone().add(v3(.05, -.12, .02)), 2.35, .7); cut(fx, cast, release! + .16, at.clone().add(v3(0, -.28, 0)), .1, .75);
  fx.blow(release!, at, 1.1, { core: 0xeaf6ff, main: cast.tint, deep: 0x143a8c, smoke: 0x3a4150 }, { along: v3(0, .3, .7), cracks: true }); dust(fx, release!, v3(0, 0, .6), 12, 1.1, v3(0, 0, 1.8));
  // A headache, going round and round.
  const crown = cast.chest.clone().add(v3(0, .86, 0)); for (let k = 0; k < 5; k++) { const orbit = (t: number): V3 => { const a = k * 1.257 + t * 5; return crown.clone().add(v3(Math.cos(a) * .32, .05 * Math.sin(a * 2 + t), Math.sin(a) * .32)); }; fx.flat({ look: 'rays', a: 0xfff6c9, b: 0xffc74a, at: orbit, size: .15, face: 'camera', spin: 3, glow: (t) => 1.5 * swell(t, release! + .3, release! + .45, release! + 1.1, release! + 1.4) }); fx.trail(orbit, release! + .3, release! + 1.15, .06, 0xfff2b0, 0xffb43a, { length: .2, glow: .9 }); } fx.lasts(release! + 1.4); return fx;
}

// ------------------------------------------------------------------------------------------------ defences

const INCOMING: Palette = { core: 0xffd9b0, main: 0xff7a34, deep: 0x9a2a10, smoke: 0x2c201c, spark: 0xffe9cc };

/** An open hand is enough. */
export function block(cast: Cast): Effect {
  const fx = new Effect(cast, 46), t0 = cast.cue.release!, hand = (t: number): V3 => cast.palm('Left', t).add(v3(0, 0, .1)), line = flight(cast.chest, hand(t0), .1), come = (t: number): V3 => line(clamp01((t - t0 + .22) / .22));
  fx.trail(come, t0 - .22, t0, .34, INCOMING.core, INCOMING.main, { look: 'plasma', length: .15, glow: 1.2, fade: .12 });
  fx.body({ look: 'hex', a: FORCE.core, b: FORCE.main, cover: .2, shape: 'wall', tiles: [12, 8], hits: [[.5, .55, t0]], place: (_, o) => { o.position.copy(hand(t0)).add(v3(0, 0, -.9)); o.scale.set(.85, 1.15, 1); }, reveal: (t) => .6 * ramp(t, t0 - .12, t0 + .1), glow: (t) => .85 * swell(t, t0 - .12, t0, t0 + .45, t0 + .85), burn: (t) => ramp(t, t0 + .4, t0 + .85) });
  for (let k = 0; k < 3; k++) fx.flat({ look: 'ripple', a: FORCE.core, b: FORCE.main, cover: .1, at: hand(t0), size: .95 + k * .2, face: v3(0, 0, 1), reveal: (t) => clamp01((t - t0 - k * .07) / .5) * 1.3, glow: (t) => t < t0 + k * .07 ? 0 : 1.2 * (1 - ramp(t, t0 + .2 + k * .07, t0 + .5 + k * .07)) });
  fx.flash(t0, hand(t0), .6, FORCE, .22); fx.sparks(t0, hand(t0), 40, 3.4, INCOMING, { along: v3(0, .25, .7), spread: 1.2 }); dust(fx, t0, v3(0, 0, .1), 12, .9, v3(0, 0, -1.5)); fx.lamp(hand, FORCE.main, (t) => t < t0 ? 0 : .8 * Math.exp(-(t - t0) * 6)); fx.lasts(t0 + .85); return fx;
}

/** Four answers before the question is finished. */
export function flurry(cast: Cast): Effect {
  const fx = new Effect(cast, 47), { parry, release, last } = cast.cue as Record<string, number>, goal = cast.chest.clone().add(v3(0, 0, -.28));
  press(fx, parry!, cast.palm('Left', parry!), .6, 'camera', 1.1, .32); fx.sparks(parry!, cast.palm('Left', parry!), 26, 3, INCOMING, { along: v3(.8, .3, .2) }); fx.flash(parry!, cast.palm('Left', parry!), .4, INCOMING, .18);
  const step = (last! - release!) / 3; for (let k = 0; k < 4; k++) { const t = release! + step * k, side = k % 2 ? 'Right' : 'Left', from = cast.palm(side, t); wake(fx, (x) => cast.palm(side, x), t - .14, t + .02, .26, 1.3);
    const spot = goal.clone().add(v3((k % 2 ? 1 : -1) * .15, [.3, .02, .2, -.02][k]!, 0)), end = k === 3;
    for (let q = 0; q < 4; q++) fx.ribbon({ look: 'silk', n: 18, a: 0xffffff, b: FORCE.main, flow: 4, path: (u) => from.clone().add(v3((q - 1.5) * .08, (q % 2) * .1, -.35)).lerp(spot, 1 - u), width: (u) => .22 * (1 - u * .6), glow: (x) => 1.7 * swell(x, t - .06, t - .01, t + .05, t + .2) });
    strike(fx, t, spot, end ? 1.35 : .95, v3((k % 2 ? -.5 : .5), .25, 1)); }
  // The last palm goes right through: a cone of air bursts out behind the target.
  const way = v3(0, .06, 1); for (let k = 0; k < 4; k++) press(fx, last! + k * .035, (t) => goal.clone().addScaledVector(way, .2 + k * .3 + .5 * clamp01((t - last!) / .4)), .7 + k * .22, way, 1.2 - k * .18, .42);
  fx.flat({ look: 'rays', a: 0xffffff, b: FORCE.main, at: goal.clone(), size: 1.5, face: 'camera', glow: (t) => t < last! ? 0 : 1.1 * (1 - ramp(t, last! + .06, last! + .34)) });
  dust(fx, last!, v3(0, 0, .5), 9, .9, v3(0, 0, 1.5)); return fx;
}

/** Everything thrown at him gets as far as his calm, and stops. */
export function calmness(cast: Cast): Effect {
  const fx = new Effect(cast, 48), { release, hold } = cast.cue as Record<string, number>, heart = v3(0, .85, 0), R = 1.28, live = (t: number): number => swell(t, release! - .15, release! + .15, hold!, hold! + .45);
  for (let k = 0; k < 5; k++) fx.flat({ look: 'ripple', a: FORCE.core, b: FORCE.main, cover: .1, at: v3(0, .025, 0), size: 2.5, reveal: (t) => clamp01((t - release! + .1 - k * .28) / 1.15) * 1.25, glow: (t) => t < release! - .1 + k * .28 ? 0 : .8 * (1 - ramp(t, release! + .45 + k * .28, release! + 1.05 + k * .28)) });
  fx.flat({ look: 'glow', a: FORCE.core, b: FORCE.main, at: v3(0, .02, 0), size: 1.7, glow: (t) => .55 * live(t) });
  const darts = [[-.5, .5, .1], [.35, .95, .2], [-.15, 1.5, .26], [.6, .35, .33], [0, .8, .05]] as const;
  fx.body({ look: 'water', a: FORCE.core, b: FORCE.main, cover: .12, hits: darts.slice(0, 4).map(([x, y, d]) => [.25 + x * .12, .5 + (y - .8) * .3, release! + d] as const), place: (t, o) => { o.position.copy(heart); o.scale.setScalar(R * (.3 + .7 * easeOut((t - release! + .15) / .35)) * (1 + .012 * Math.sin(t * 4))); o.rotation.y = -Math.PI / 2; }, glow: (t) => .85 * live(t) });
  const spike = new THREE.ConeGeometry(.5, 3.4, 6).rotateX(-Math.PI / 2); darts.forEach(([x, y, d], k) => {
    const t1 = release! + d, way = v3(x, y - .85, 1).normalize(), stop = heart.clone().addScaledVector(way, R + .1), start = stop.clone().addScaledVector(way, 2.3), at = (t: number): V3 => start.clone().lerp(stop, easeOut((t - t1 + .2) / .2, 1.5)).add(v3(0, t > hold! ? -4 * Math.pow(Math.max(0, t - hold! - k * .04), 2) : Math.sin(t * 3 + k) * .012, 0));
    fx.solid({ geometry: spike.clone(), tone: 0xffb070, glowTone: INCOMING.main, place: (t, o) => { o.position.copy(at(t)).setY(Math.max(.05, at(t).y)); o.quaternion.setFromUnitVectors(v3(0, 0, 1), way); o.scale.setScalar(.085); }, show: (t) => swell(t, t1 - .2, t1 - .15, hold! + .5, hold! + .7), shine: (t) => 1.6 * (1 - ramp(t, t1, hold!)), burn: (t) => ramp(t, hold! + .25, hold! + .7) });
    fx.trail(at, t1 - .2, t1 + .02, .16, INCOMING.core, INCOMING.main, { length: .14, glow: 1.3, fade: .3 }); press(fx, t1, stop, .42, way, 1.1, .6);
  }); stones(fx, release! - .1, hold! - release! + .6, 16, v3(), 1.1, .7);
  fx.motes(release!, 40, () => { const a = fx.r() * 6.283, r = fx.between(.3, 1.2); return v3(Math.cos(a) * r, fx.between(.05, 1.8), Math.sin(a) * r); }, FORCE, { over: .9, swirl: .5, vel: () => v3(0, .12, 0), size: .045, life: 1.2 }); fx.lamp(heart.clone().add(v3(0, 0, .7)), FORCE.main, (t) => .4 * live(t)); fx.lasts(hold! + .75); return fx;
}

/** These are not the troubles you are looking for. */
export function notAShinobi(cast: Cast): Effect {
  const fx = new Effect(cast, 49), { release, clean } = cast.cue as Record<string, number>, hand = (t: number): V3 => cast.palm('Left', t), body = (t: number): V3 => cast.at('Chest', t);
  // His troubles: three dark cards and the smoke they trail.
  const card = (tone: number): THREE.BufferGeometry => join([[new THREE.BoxGeometry(.21, .3, .01), 0x2a2030], [new THREE.BoxGeometry(.18, .27, .014), tone], [new THREE.OctahedronGeometry(.05), 0x120c14]]);
  [0x6b2f86, 0x8c2a2a, 0x4d6b2c].forEach((tone, k) => { const orbit = (t: number): V3 => { const a = k * 2.094 + t * 2.6, away = easeIn((t - release! - k * .09) / .55), r = .62 + away * 1.3; return v3(Math.cos(a) * r, 1.15 + .2 * Math.sin(a * 1.3 + k) + away * .7, Math.sin(a) * r); }, off = release! + .1 + k * .09;
    fx.solid({ geometry: card(tone), glowTone: FORCE.main, place: (t, o) => { o.position.copy(orbit(t)); o.rotation.set(.1, -(k * 2.094 + t * 2.6) + Math.PI / 2, .2 * Math.sin(t * 3 + k)); }, show: (t) => swell(t, .05, .25, off + .45, off + .6), shine: (t) => .1 + 1.2 * ramp(t, off, off + .3), burn: (t) => ramp(t, off, off + .55) });
    fx.trail(orbit, .1, off + .4, .2, 0x3a2744, 0x180f20, { look: 'smoke', length: .4, cover: 1.4, glow: .6 }); fx.scatter(26, (q) => { const t = off + q * .5; return [t, orbit(t).add(v3(fx.between(-.1, .1), fx.between(-.15, .15), 0))]; }, FORCE, { drop: -.8, size: .05 }); });
  fx.trail(hand, release! - .25, clean!, .5, FORCE.core, FORCE.main, { look: 'silk', length: .42, glow: 1.25, fade: .3 }); fx.trail(hand, release! - .25, clean!, .14, 0xffffff, FORCE.main, { length: .3, glow: 1 });
  for (let k = 0; k < 3; k++) fx.ribbon({ look: 'silk', n: 54, a: FORCE.core, b: FORCE.main, flow: .8, path: (u, t) => { const a = u * 5.4 + t * 2.4 + k * 2.1, r = .75 + .12 * k; return v3(Math.cos(a) * r, .55 + k * .48 + .1 * Math.sin(a * 2), Math.sin(a) * r); }, width: () => .36, glow: (t) => .85 * swell(t, release!, release! + .3, clean! + .1, clean! + .5) });
  fx.column({ look: 'rays', a: FORCE.core, b: FORCE.main, place: (_, o) => o.scale.set(.72, 2.3, .72), reveal: (t) => ramp(t, clean! - .15, clean! + .2), glow: (t) => .75 * swell(t, clean! - .15, clean! + .05, clean! + .3, clean! + .8) }); press(fx, clean!, v3(0, .03, 0), 1.7, 'ground', 1, .7); fx.motes(clean! - .05, 36, () => body(clean!).add(v3(fx.between(-.4, .4), fx.between(-.9, .5), fx.between(-.3, .3))), { ...FORCE, cells: [CELL.spark, CELL.star] }, { over: .3, vel: () => v3(0, fx.between(.5, 1.3), 0), life: 1, size: .055 });
  fx.lamp(hand, FORCE.main, (t) => .5 * swell(t, release! - .2, release!, clean!, clean! + .5)); fx.lasts(clean! + .9); return fx;
}

/** He leaves the ground. */
function takeOff(fx: Effect, t: number, at = v3()): void { dust(fx, t, at, 16, 1.2); press(fx, t, at.clone().add(v3(0, .03, 0)), 1.4, 'ground', 1, .5); stones(fx, t, .9, 9, at, .7, 2); }
/** He stands on the air for a tenth of a second, and it dents. */
function airStep(fx: Effect, t: number, air: V3): void {
  for (let k = 0; k < 3; k++) fx.flat({ look: k ? 'ripple' : 'shock', a: FORCE.core, b: FORCE.main, cover: .2, at: air.clone().add(v3(0, -k * .08, 0)), size: 1.05 - k * .2, reveal: (x) => k ? clamp01((x - t) / .6) * 1.3 : easeOut((x - t) / .45), glow: (x) => x < t ? 0 : 1.5 * (1 - ramp(x, t + .15, t + .6)) });
  fx.flash(t, air, .6, FORCE, .22); fx.sparks(t, air, 30, 2.8, FORCE, { along: v3(0, -1, 0), spread: 1 }); for (let k = 0; k < 9; k++) { const a = k * .698; fx.grain({ born: t, life: .32, pos: air.clone().add(v3(Math.cos(a) * .35, 0, Math.sin(a) * .35)), vel: v3(Math.cos(a) * .7, -3.2, Math.sin(a) * .7), size: .1, grow: .04, tone: 0xffffff, fade: FORCE.main, cell: CELL.streak, stretch: .5, drag: 3 }); }
  fx.lamp(air, FORCE.main, (x) => x < t ? 0 : .7 * Math.exp(-(x - t) * 7)); fx.lasts(t + .6);
}
/** And he is down again, which the floor notices. */
function touchDown(fx: Effect, t: number, at: V3): void {
  dust(fx, t, at, 20, 1.4); press(fx, t, at.clone().add(v3(0, .03, 0)), 1.9, 'ground', 1.1, .6); fx.flat({ look: 'cracks', a: FORCE.core, b: FORCE.deep, cover: .7, at: at.clone().add(v3(0, .013, 0)), size: .8, reveal: (x) => easeOut((x - t) / .15) * 1.1, glow: (x) => x < t ? 0 : .6 * (1 - ramp(x, t + .35, t + 1)) }); fx.pieces(12, () => ({ born: t, life: fx.between(.5, .9), pos: at.clone().add(v3(0, .05, 0)), vel: fx.way().multiplyScalar(1.6).add(v3(0, 2, 0)), size: v3(.05, .06, .05).multiplyScalar(fx.between(.6, 1.5)) }), { tone: 0x6f6c66, gloss: .1 }); fx.lasts(t + 1);
}
/** The second jump is off nothing at all. */
export function doubleJump(cast: Cast): Effect {
  const fx = new Effect(cast, 50), { release, second, land } = cast.cue as Record<string, number>;
  takeOff(fx, release!); airStep(fx, second!, cast.at('Hips', second!).add(v3(0, -.55, 0))); touchDown(fx, land!, cast.at('LeftFoot', land!).lerp(cast.at('RightFoot', land!), .5).setY(0));
  for (const bone of ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand']) wake(fx, (t) => cast.at(bone, t), release!, land!, bone.includes('Foot') ? .26 : .17, 1); fx.trail((t) => cast.at('Hips', t), release!, land!, .6, FORCE.core, FORCE.main, { look: 'silk', length: .26, glow: .55 }); return fx;
}

// ---- on the board he really moves: a moment at a time, at the place where it happens

const moment = (seed: number, make: (fx: Effect, cast: Cast) => void) => (cast: Cast): Effect => { const fx = new Effect(cast, seed); make(fx, cast); return fx; };
export const jumpOff = moment(61, (fx) => takeOff(fx, 0)), jumpOnAir = moment(62, (fx) => airStep(fx, 0, v3())), jumpLand = moment(63, (fx) => touchDown(fx, 0, v3()));
/** A square of the dance: the air goes round with him, twice. */
export const danceStep = moment(64, (fx, cast) => {
  const tint = shade(cast.tint), pale = tint.clone().lerp(new THREE.Color(1, 1, 1), .5); dust(fx, 0, v3(), 10, 1); press(fx, 0, v3(0, .03, 0), 1.25, 'ground', .9, .5);
  for (let k = 0; k < 2; k++) { const t0 = .12 + k * .42, turn = k ? -1 : 1; fx.ribbon({ look: k ? 'silk' : 'plasma', n: 44, a: k ? FORCE.core : 0xffffff, b: k ? FORCE.main : pale, flow: 1.6, path: (u, t) => { const q = easeOut((t - t0) / .3, 1.7), a = turn * (q * 4.2 - u * 2.6 * q - 1.6), r = .85 + .25 * q; return v3(Math.sin(a) * r, .42 + k * .3 + .12 * Math.sin(a), Math.cos(a) * r + .5 + k * .7); }, width: (u) => .26 * Math.sin(u * 3.14), glow: (t) => 1.15 * swell(t, t0, t0 + .06, t0 + .18, t0 + .42) }); }
  fx.lasts(1);
});
/** What he leaves in the air while he runs, dances or jumps. `until` is when he stands still again. */
export function forceWake(cast: Cast, until: () => number): Effect {
  const fx = new Effect(cast, 65);
  for (const [bone, w, g] of [['Hips', .5, .5], ['LeftHand', .18, 1], ['RightHand', .18, 1], ['LeftFoot', .24, 1], ['RightFoot', .24, 1]] as const) fx.follow((t) => cast.at(bone, t), until, w, FORCE.core, FORCE.main, { look: 'silk', length: .24, glow: g });
  return fx;
}

// ------------------------------------------------------------------------------------------------ perks

/** It is over. He has it. */
export function highground(cast: Cast): Effect {
  const fx = new Effect(cast, 51), t0 = cast.cue.release!, down = cast.seconds + .1, height = (t: number): number => t < t0 - .22 ? 0 : Math.max(0, .62 * spring((t - t0 + .22) / .4) * (1 - ramp(t, down - .1, down + .35)));
  // The saber goes up with him.
  const { tip: star } = saber(fx, { ...cast, at: (bone, t) => cast.at(bone, t).add(v3(0, height(t), 0)) });
  // A plug of the board itself rises under his feet.
  const rock = new THREE.CylinderGeometry(.95, .5, 1, 22, 7), q = rock.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { const y = q.getY(i), a = Math.atan2(q.getZ(i), q.getX(i)), n = Math.sin(a * 5 + Math.floor((y + .5) * 7) * 1.9) * .6 + Math.sin(a * 11 - y * 9) * .4, k = y > .49 ? 1 + .06 * n : 1 + .16 * n; q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } rock.translate(0, -.5, 0); const bare = rock.toNonIndexed(); bare.computeVertexNormals(); rock.dispose();
  fx.solid({ geometry: bare, tone: 0x868a88, glowTone: FORCE.main, gloss: .05, stone: 1, place: (t, o) => { o.position.set(0, height(t), 0); }, show: (t) => t < t0 - .22 || t > down + .35 ? 0 : 1, shine: (t) => .04 + .4 * swell(t, t0 - .2, t0, t0 + .2, t0 + .8) }); fx.actor = (t) => ({ shift: v3(0, height(t), 0) });
  fx.flat({ look: 'cracks', a: FORCE.core, b: FORCE.deep, cover: .95, at: v3(0, .014, 0), size: 1.55, reveal: (t) => easeOut((t - t0 + .22) / .2) * 1.1, glow: (t) => t < t0 - .22 ? 0 : .7 * (1 - ramp(t, down, down + .6)) }); press(fx, t0 - .18, v3(0, .03, 0), 2.3, 'ground', 1.1, .7); dust(fx, t0 - .2, v3(), 24, 1.5);
  fx.pieces(26, () => { const a = fx.r() * 6.283; return { born: t0 - .2 + fx.r() * .15, life: fx.between(.8, 1.8), pos: v3(Math.cos(a) * .95, .05, Math.sin(a) * .95), vel: v3(Math.cos(a) * 1.1, fx.between(1.4, 3.4), Math.sin(a) * 1.1), size: v3(.11, .1, .09).multiplyScalar(fx.between(.4, 1.5)), gravity: 5 }; }, { tone: 0x6d716f, gloss: .1 }); stones(fx, t0, 1.7, 14, v3(), 1.35, .9);
  for (let k = 0; k < 3; k++) fx.trail((t) => { const u = clamp01((t - t0 + .15) / .8), a = k * 2.094 + u * 8; return v3(Math.cos(a) * (1.2 - .2 * u), .1 + u * 2.6, Math.sin(a) * (1.2 - .2 * u)); }, t0 - .15, t0 + .65, .2, FORCE.core, FORCE.main, { look: 'silk', length: .34, glow: 1, fade: .3 });
  fx.flat({ look: 'rays', a: 0xffffff, b: shade(cast.tint), at: star, size: .7, face: 'camera', spin: 1, glow: (t) => 1.1 * swell(t, t0 - .05, t0 + .05, t0 + .2, t0 + .5) }); fx.lasts(down + .6); return fx;
}

/** Push. */
export function forceThrow(cast: Cast): Effect {
  const fx = new Effect(cast, 52), { gather, release } = cast.cue as Record<string, number>, hands = (t: number): V3 => cast.palm('Left', t).lerp(cast.palm('Right', t), .5).add(v3(0, 0, .15)), from = hands(release!), goal = cast.chest.clone(), way = goal.clone().sub(from), land = release! + .13, far = 1.7;
  fx.gather(.05, release! - .04, 40, hands, .8, FORCE); stones(fx, .05, .7, 12, v3(0, 0, .5), .9, .8); fx.body({ look: 'water', a: FORCE.core, b: FORCE.main, cover: .1, place: (t, o) => { o.position.copy(hands(t)); o.scale.setScalar(.2 * ramp(t, gather! - .15, release!)); }, glow: (t) => .9 * swell(t, gather! - .15, gather!, release! - .02, release! + .04) });
  for (let k = 0; k < 8; k++) { const go = release! + k * .028, q = (t: number): number => (t - go) / .3; fx.flat({ look: k % 2 ? 'ripple' : 'shock', a: FORCE.core, b: FORCE.main, cover: .18, at: (t) => from.clone().addScaledVector(way, .1 + clamp01(q(t)) * 1.35), size: (t) => .2 + 1.2 * clamp01(q(t)), face: way, reveal: (t) => k % 2 ? .8 : .92 + .08 * clamp01(q(t)), glow: (t) => q(t) < 0 || q(t) > 1 ? 0 : (k % 2 ? 1.1 : .95) * ramp(q(t), .02, .35) * (1 - Math.pow(clamp01(q(t)), 3)) }); }
  fx.column({ look: 'swirl', a: FORCE.core, b: FORCE.main, cover: .15, foot: .3, head: 1, flow: 5, place: (_, o) => { o.position.copy(from).addScaledVector(way, .16); o.quaternion.setFromUnitVectors(v3(0, 1, 0), way.clone().normalize()); o.scale.set(1, way.length() * 1.3, 1); }, reveal: (t) => ramp(t, release!, release! + .16), glow: (t) => t < release! ? 0 : .55 * (1 - ramp(t, release! + .2, release! + .6)) });
  fx.smoke(release!, 40, () => v3(fx.between(-.5, .5), .07, fx.between(1, 1.9)), DUST, { over: .2, size: .2, grow: 2.6, cover: .42, vel: () => v3(fx.between(-.9, .9), fx.between(.05, .45), fx.between(3, 7.5)), life: 1 }); fx.pieces(26, () => ({ born: release! + fx.r() * .12, life: fx.between(.6, 1.2), pos: v3(fx.between(-.5, .5), .06, fx.between(.6, 3.2)), vel: v3(fx.between(-.9, .9), fx.between(.8, 2.6), fx.between(3, 6.5)), size: v3(.07, .07, .06).multiplyScalar(fx.between(.5, 1.6)), gravity: 7, drag: .8 }), { tone: 0x6f6c66, gloss: .1 });
  fx.flash(release!, from.clone().addScaledVector(way, .08), .36, FORCE, .16); press(fx, land, goal, 1.3, 'camera', 1.1, .45); fx.sparks(land, goal, 30, 3.4, FORCE, { along: v3(0, .2, 1) }); fx.hits.push(land); fx.victim = (t) => ({ shift: v3(0, .18 * Math.sin(clamp01((t - land) / .4) * 3.14), far * easeOut((t - land) / .5, 2.4)) }); if (!cast.board) fx.scatter(24, (k) => [land + k * .4, v3(fx.between(-.3, .3), .06, cast.target.z + far * easeOut(k, 2.4))], { ...FORCE, core: 0xffe3b0, main: 0xffa04a }, { size: .045 });
  fx.lamp((t) => from.clone().addScaledVector(way, clamp01((t - release!) / .2)), FORCE.main, (t) => .7 * swell(t, gather!, release!, release! + .1, release! + .4)); fx.lasts(land + 1); return fx;
}

/** And pull. */
export function forcePull(cast: Cast): Effect {
  const fx = new Effect(cast, 53), { grip, release } = cast.cue as Record<string, number>, hand = (t: number): V3 => cast.palm('Left', t).add(v3(0, 0, .08)), goal = cast.chest.clone(), far = 1.75, pull = (t: number): number => far * easeOut((t - release!) / .42, 2.2), body = (t: number): V3 => cast.foe ? cast.foe().add(v3(0, 1.22, 0)) : goal.clone().add(v3(0, 0, -pull(t)));
  for (let k = 0; k < 4; k++) fx.flat({ look: 'ripple', a: FORCE.core, b: FORCE.main, cover: .12, at: (t) => hand(grip!).lerp(goal, clamp01((t - grip! + .22 - k * .05) / .2)), size: (t) => .25 + .6 * clamp01((t - grip! + .22 - k * .05) / .2), face: v3(0, 0, 1), reveal: () => .85, glow: (t) => 1.1 * swell(t, grip! - .22 + k * .05, grip! - .14 + k * .05, grip! + k * .05, grip! + .07 + k * .05) });
  // Bands of water close round the target and draw tight.
  for (let k = 0; k < 4; k++) fx.ribbon({ look: 'silk', n: 50, a: FORCE.core, b: FORCE.main, flow: .8, repeat: 1.5, path: (u, t) => { const a = u * 6.6 + t * (k % 2 ? 6 : -6) + k, r = mix(.95, .42, ramp(t, grip! - .05, release!)); return body(t).add(v3(Math.cos(a) * r, -.6 + k * .38 + .07 * Math.sin(a * 2), Math.sin(a) * r)); }, width: () => .2, glow: (t) => 1.05 * swell(t, grip! - .05, grip! + .1, release! + .42, release! + .75) });
  for (let k = 0; k < 7; k++) { const a = k * .898, off = v3(Math.cos(a) * .36, Math.sin(a) * .46, 0); fx.ribbon({ look: 'silk', n: 36, a: FORCE.core, b: FORCE.main, flow: -4, repeat: 1.4, path: (u, t) => hand(t).lerp(body(t).add(off), u).add(v3(0, 0, 0).addScaledVector(off, Math.sin(u * 3.14) * .5)), width: (u) => .09 + .2 * u, glow: (t) => .85 * swell(t, grip!, grip! + .12, release! + .2, release! + .5) }); }
  for (let k = 0; k < 90; k++) { const born = grip! + fx.r() * .5, life = fx.between(.25, .45), from = v3(fx.between(-.9, .9), fx.between(.05, 2.1), fx.between(1.6, 4.4)), to = hand(born + life); fx.grain({ born, life, pos: from, vel: to.sub(from).divideScalar(life), ease: 2.2, size: .075, grow: .03, tone: FORCE.core, fade: FORCE.main, cell: CELL.streak, stretch: .16, rise: .3, die: .5 }); }
  fx.smoke(release!, 26, () => v3(fx.between(-.35, .35), .08, cast.target.z - fx.r() * .5), DUST, { over: .3, size: .22, cover: .5, vel: () => v3(fx.between(-.6, .6), fx.between(.1, .5), fx.between(-4.5, -1.5)) }); fx.victim = (t) => ({ shift: v3(0, .1 * Math.sin(clamp01((t - release!) / .42) * 3.14), -pull(t)) }); fx.hits.push(release!); fx.flash(release!, hand(release!), .5, FORCE, .2); press(fx, release!, hand(release!), .7, 'camera', 1.1, .35);
  fx.flat({ look: 'cracks', a: FORCE.core, b: FORCE.deep, cover: .5, at: v3(0, .012, cast.target.z - far / 2), size: .95, reveal: (t) => ramp(t, release!, release! + .3), glow: (t) => .5 * swell(t, release!, release! + .2, release! + .5, release! + 1) }); if (!cast.board) slowed(fx, cast.target.clone().add(v3(0, 0, -far)), release! + .4); fx.lamp(hand, FORCE.main, (t) => .6 * swell(t, grip! - .1, grip!, release! + .1, release! + .4)); return fx;
}

/** He folds the distance up and steps over it. */
export function swiftform(cast: Cast): Effect {
  const fx = new Effect(cast, 54), { gather, release } = cast.cue as Record<string, number>, far = cast.board ? 0 : 2.1, shift = (t: number): V3 => v3(0, 0, far * ramp(t, release! - .06, release! + .24)), at = (bone: string) => (t: number): V3 => cast.at(bone, t).add(shift(t));
  for (let k = 0; k < 8; k++) fx.trail((t) => { const u = clamp01(t / release!), a = k * .785 + u * u * 15, r = mix(1.15, .42, u); return v3(Math.cos(a) * r, .1 + (k % 4) * .5 + .2 * u, Math.sin(a) * r); }, .04, release!, .2, FORCE.core, FORCE.main, { look: 'silk', length: .32, glow: .5 + .1 * (k % 4), fade: .18 });
  fx.gather(.1, release! - .05, 50, (t) => cast.at('Chest', t).add(v3(0, 0, .2)), 1.15, FORCE); fx.column({ look: 'swirl', a: FORCE.core, b: FORCE.main, cover: .12, foot: 1, head: .7, flow: 3, place: (_, o) => o.scale.set(.85, 2, .85), reveal: (t) => ramp(t, .1, gather!), glow: (t) => .7 * swell(t, .1, gather!, release! - .1, release! + .1) });
  fx.actor = (t) => ({ shift: shift(t) }); dust(fx, release!, v3(), 20, 1.2, v3(0, 0, -1.8)); press(fx, release!, v3(0, 1, .2), 1.3, v3(0, 0, 1), 1.2, .45); press(fx, release!, v3(0, .03, 0), 1.7, 'ground', 1, .55); fx.flash(release!, v3(0, 1.1, .2), .8, FORCE, .2);
  // He is in several places for a moment; each of them is only wind.
  for (const [bone, w] of [['Head', .34], ['Chest', .62], ['Hips', .6], ['LeftArm', .3], ['RightArm', .3], ['LeftHand', .2], ['RightHand', .2], ['LeftLeg', .32], ['RightLeg', .32], ['LeftFoot', .24], ['RightFoot', .24]] as const) fx.trail(at(bone), release! - .08, release! + .26, w, FORCE.core, FORCE.main, { look: 'silk', length: .36, glow: .8, fade: .38, n: 44 });
  for (let k = 0; k < 26; k++) { const x = fx.between(-.8, .8), y = fx.between(.1, 2); fx.grain({ born: release! - .04 + fx.r() * .2, life: fx.between(.2, .4), pos: v3(x, y, fx.between(-.4, 1.4)), vel: v3(0, 0, 5.5), size: .07, grow: .03, tone: FORCE.core, fade: FORCE.main, cell: CELL.streak, stretch: .28, drag: 1.5 }); }
  const halt = release! + .26; dust(fx, halt, v3(0, 0, far), 14, 1, v3(0, 0, 1.6)); press(fx, halt, v3(0, .03, far), 1.3, 'ground', .9, .5); for (let k = 0; k < 2; k++) fx.ribbon({ look: 'silk', n: 40, a: FORCE.core, b: FORCE.main, flow: 2, path: (u, t) => { const a = u * 6.5 + t * 6 + k * 3.14; return v3(Math.cos(a) * .45, .14 + k * .2, far + Math.sin(a) * .45); }, width: () => .18, glow: (t) => .9 * swell(t, halt, halt + .2, halt + .7, halt + 1.1) });
  fx.lamp((t) => shift(t).add(v3(0, 1.1, .5)), FORCE.main, (t) => .7 * swell(t, gather!, release!, release! + .1, release! + .4)); fx.lasts(halt + 1.1); return fx;
}

/** You want to go home and rethink your life. */
export function mindTricks(cast: Cast): Effect {
  const fx = new Effect(cast, 55), { gather, release, sweep } = cast.cue as Record<string, number>, hand = (t: number): V3 => cast.palm('Left', t), head = cast.chest.clone().add(v3(0, .48, -.05)), crown = head.clone().add(v3(0, .34, .05)), dazed = (t: number): number => swell(t, sweep!, sweep! + .25, sweep! + 1, sweep! + 1.45);
  fx.gather(.08, gather!, 24, hand, .5, FORCE); fx.trail(hand, gather! - .2, sweep! + .15, .46, FORCE.core, FORCE.main, { look: 'silk', length: .45, glow: 1.3, fade: .35 }); fx.trail(hand, gather! - .2, sweep! + .15, .12, 0xffffff, FORCE.main, { length: .34, glow: 1.1 }); fx.flat({ look: 'vortex', a: FORCE.core, b: FORCE.main, at: (t) => hand(t).add(v3(0, 0, .08)), size: .34, face: v3(0, 0, 1), spin: -5, glow: (t) => 1.1 * swell(t, gather! - .1, release! - .1, sweep!, sweep! + .25) });
  // A lazy wave crosses the board and goes in at the eyes.
  for (let k = 0; k < 4; k++) fx.ribbon({ look: 'silk', n: 52, a: FORCE.core, b: k % 2 ? 0xb8a6f5 : FORCE.main, flow: 1.6, repeat: 1.6, path: (u, t) => { const q = u * ramp(t, release! - .05, sweep! + .1); return hand(Math.min(t, sweep!)).lerp(head, q).add(v3(Math.sin(u * 8 - t * 7 + k * 1.6) * .16 * Math.sin(u * 3.14), Math.cos(u * 6 - t * 5 + k * 1.6) * .17 * Math.sin(u * 3.14), 0)); }, width: () => .34, glow: (t) => .95 * swell(t, release! - .05, release! + .12, sweep! + .35, sweep! + .8) });
  for (let k = 0; k < 6; k++) { const go = release! + k * .07; fx.flat({ look: 'ripple', a: FORCE.core, b: FORCE.main, cover: .1, at: (t) => hand(release!).lerp(head, clamp01((t - go) / .34)), size: (t) => .22 + .35 * clamp01((t - go) / .34), face: head.clone().sub(hand(release!)), reveal: () => .8, glow: (t) => t < go || t > go + .34 ? 0 : 1.1 }); }
  fx.hits.push(sweep! + .02); press(fx, sweep!, head, .8, 'camera', 1, .5); fx.flat({ look: 'vortex', a: 0xe6ddff, b: 0x8f7bea, at: crown, size: .52, face: 'ground', spin: -6, glow: (t) => 1.15 * dazed(t) }); fx.flat({ look: 'vortex', a: FORCE.core, b: 0x8f7bea, at: head.clone().add(v3(0, 0, -.16)), size: .3, face: 'camera', spin: 5, glow: (t) => .8 * dazed(t) });
  for (let k = 0; k < 4; k++) { const orbit = (t: number): V3 => { const a = k * 1.571 + t * 4; return crown.clone().add(v3(Math.cos(a) * .36, .05 * Math.sin(a * 2), Math.sin(a) * .36)); }; fx.flat({ look: 'rays', a: 0xffffff, b: 0xb3a2ff, at: orbit, size: .14, face: 'camera', spin: 2, glow: (t) => 1.5 * dazed(t) }); fx.trail(orbit, sweep! + .05, sweep! + 1.1, .06, 0xe6ddff, 0x8f7bea, { length: .25, glow: .9 }); }
  // Two cards simply stop being important.
  const card = new THREE.BoxGeometry(.2, .29, .01); for (const s of [-1, 1]) fx.solid({ geometry: join([[card.clone(), 0xd8cdb8], [new THREE.BoxGeometry(.17, .26, .014), s > 0 ? 0x335f86 : 0x86413a]]), glowTone: FORCE.main, place: (t, o) => { const q = Math.max(0, t - sweep! - .2 - (s > 0 ? .1 : 0)); o.position.copy(cast.chest).add(v3(s * (.14 + q * .25), -.05 + .12 * Math.sin(q * 5) * (q > 0 ? 1 : 0) - q * q * .8, -.35 - q * .2)); o.rotation.set(.3 + q * 1.2, Math.PI + s * .3 + q * 2.5 * s, s * -.2 + Math.sin(q * 5) * .5); }, show: (t) => swell(t, sweep! - .1, sweep! + .05, sweep! + 1, sweep! + 1.25), shine: () => .5, burn: (t) => ramp(t, sweep! + .75, sweep! + 1.25) });
  fx.lamp(hand, FORCE.main, (t) => .5 * swell(t, gather!, release!, sweep!, sweep! + .3)); fx.lamp(head.clone().add(v3(0, .2, -.5)), 0x8f7bea, (t) => .5 * dazed(t)); fx.lasts(sweep! + 1.45); return fx;
}

export const OBI: Record<string, { name: string; clip: string; near?: number; make: (cast: Cast) => Effect }> = {
  'light-the-saber': { name: 'Light the Saber', clip: 'Light_The_Saber', near: 1.65, make: lightTheSaber }, 'dance-through': { name: 'Dance Through', clip: 'Dance_Through', near: 1.87, make: danceThrough }, 'force-disarm': { name: 'Force Disarm', clip: 'Force_Disarm', make: forceDisarm }, 'cut-them-legs': { name: 'Cut Them Legs', clip: 'Cut_Them_Legs', near: 1.5, make: cutThemLegs }, 'hello-there': { name: 'Hello There', clip: 'Hello_There', near: 1.7, make: helloThere },
  block: { name: 'Block', clip: 'Block', make: block }, 'flurry-defensive-strikes': { name: 'Flurry', clip: 'Flurry', near: 1.35, make: flurry }, calmness: { name: 'Calmness', clip: 'Calmness', make: calmness }, 'not-a-shinobi': { name: 'Not a Shinobi You Looking For', clip: 'Not_A_Shinobi', make: notAShinobi }, 'double-jump': { name: 'Double Jump', clip: 'Double_Jump', make: doubleJump },
  'higround-advantage': { name: 'Higround Advantage', clip: 'Higround_Advantage', make: highground }, 'force-throw': { name: 'Force Throw', clip: 'Force_Throw', make: forceThrow }, 'force-pull': { name: 'Force Pull', clip: 'Force_Pull', make: forcePull }, swiftform: { name: 'Swiftform', clip: 'Swiftform', make: swiftform }, 'mind-tricks': { name: 'Mind Tricks', clip: 'Mind_Tricks', make: mindTricks },
};
