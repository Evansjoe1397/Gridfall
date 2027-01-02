import * as THREE from 'three';
import { CELL, Effect, clamp01, easeIn, easeOut, flight, join, mix, ramp, spring, swell, v3, zigzag, type Cast, type Palette, type V3 } from './kit.ts';

const ARCANE: Palette = { core: 0xf09cff, main: 0xb63cff, deep: 0x5a12c8, smoke: 0x2c1146, cells: [CELL.spark, CELL.spark, CELL.glow, CELL.rune + 2, CELL.rune + 7] };
const VIOLET: Palette = { core: 0xb09cff, main: 0x7853ff, deep: 0x2b17b4, smoke: 0x1b1747, cells: [CELL.spark, CELL.spark, CELL.glow, CELL.rune + 4] };
const CYAN: Palette = { core: 0x8cecff, main: 0x16caff, deep: 0x0a4fd0, smoke: 0x0c2b4a, cells: [CELL.spark, CELL.glow, CELL.spark, CELL.bubble] };
const TEAL: Palette = { core: 0x9cffea, main: 0x35e0c4, deep: 0x0b6f8e, smoke: 0x0c3b44, cells: [CELL.spark, CELL.glow, CELL.rune + 9] };
const STORM: Palette = { core: 0xc8bcff, main: 0x9a86ff, deep: 0x3c2be0, smoke: 0x1c1b3c, spark: 0xffffff };
const ICE: Palette = { core: 0xf4fdff, main: 0x9fdcff, deep: 0x3f86dc, smoke: 0xb9d8ec, cells: [CELL.flake, CELL.flake, CELL.spark] };
const GOLD: Palette = { core: 0xfff6d8, main: 0xffc457, deep: 0xb86412, smoke: 0x4a3212, cells: [CELL.spark, CELL.star] };

/** The circle that opens under his feet; every bigger spell starts with one. */
function footCircle(fx: Effect, p: Palette, from: number, to: number, size = 1.1): void {
  fx.flat({ look: 'arcane', a: p.core, b: p.main, at: v3(0, .02, 0), size, spin: .9, reveal: (t) => ramp(t, from, from + .5), glow: (t) => .8 * swell(t, from, from + .25, to - .1, to + .35) });
  fx.flat({ look: 'glow', a: p.main, b: p.deep, at: v3(0, .015, 0), size: size * 1.5, glow: (t) => .6 * swell(t, from, from + .4, to - .1, to + .35) });
  fx.lasts(to + .35);
}
/** Light collecting in a hand before it is let go. */
function charge(fx: Effect, where: (t: number) => V3, from: number, to: number, size: number, p: Palette): void {
  fx.gather(Math.max(0, from), to, 26, where, .62, p);
  fx.body({ look: 'plasma', a: p.core, b: p.main, cover: .5, place: (t, o) => { o.position.copy(where(t)); o.scale.setScalar(size * .5 * easeOut((t - from) / (to - from)) * (1 + .09 * Math.sin(t * 46))); o.rotation.set(t * 3, t * 5, 0); }, glow: (t) => t < from || t > to + .02 ? 0 : 1.25 });
  fx.flat({ look: 'rays', a: p.core, b: p.main, at: where, size: (t) => size * 2.2 * ramp(t, from, to), face: 'camera', spin: 2, glow: (t) => t < from ? 0 : .9 * (1 - ramp(t, to, to + .1)) });
  fx.lamp(where, p.main, (t) => .6 * swell(t, from, to, to, to + .12));
}
/** A burning ball of mana in flight, with its coiling tails. Returns when it lands. */
function comet(fx: Effect, from: number, a: V3, b: V3, seconds: number, size: number, p: Palette, o: { lift?: number; bend?: number; coils?: number; blow?: number; cracks?: boolean; seal?: boolean } = {}): number {
  const line = flight(a, b, o.lift ?? .12, o.bend ?? 0), land = from + seconds, at = (t: number): V3 => line(easeIn((t - from) / seconds, 1.25)), on = (t: number): boolean => t >= from && t < land;
  fx.body({ look: 'plasma', a: p.core, b: p.main, cover: .6, place: (t, q) => { q.position.copy(at(t)); q.scale.setScalar(size * .5); q.rotation.set(t * 9, t * 6, 0); }, glow: (t) => on(t) ? 1.5 : 0 });
  fx.flat({ look: 'glow', a: p.main, b: p.deep, at, size: size * 1.9, face: 'camera', glow: (t) => on(t) ? 1 : 0 });
  fx.trail(at, from, land, size * 1.25, p.core, p.main, { look: 'plasma', length: .26, glow: 1.3, fade: .22, cover: .35 });
  fx.trail(at, from, land, size * 2.3, p.main, p.deep, { look: 'smoke', length: .44, glow: .7, fade: .35, cover: .25 });
  const side = b.clone().sub(a).cross(v3(0, 1, 0)).normalize();
  for (let k = 0; k < (o.coils ?? 2); k++) fx.trail(at, from, land, size * .24, p.core, p.main, { length: .34, glow: 1.2, fade: .2, offset: (u, t) => { const w = (t - u * .34) * 30 + k * Math.PI * 2 / (o.coils ?? 2), r = size * .62 * Math.sin(Math.min(1, u * 3 + .25) * 1.57); return side.clone().multiplyScalar(Math.cos(w) * r).add(v3(0, Math.sin(w) * r, 0)); } });
  fx.scatter(Math.round(26 * size / .3), (k) => { const t = mix(from, land, k); return [t, at(t).addScaledVector(fx.way(), size * .3)]; }, p);
  fx.lamp(at, p.main, (t) => on(t) ? .7 : 0);
  if (o.blow !== 0) { fx.blow(land, b, o.blow ?? 1, p, { along: b.clone().sub(a).normalize().multiplyScalar(-.5), cracks: o.cracks ?? false }); fx.hits.push(land); }
  if (o.seal) fx.flat({ look: 'arcane', a: p.core, b: p.main, at: b, size: (t) => .5 + .75 * easeOut((t - land) / .4), face: 'camera', spin: 2.4, glow: (t) => t < land ? 0 : 1.1 * (1 - ramp(t, land + .12, land + .6)) });
  return land;
}

// ------------------------------------------------------------------------------------------------ attacks

/** His signature: a magenta comet wound in two coils, and his own circle branded on the blow. */
export function arcaneBolt(cast: Cast): Effect {
  const fx = new Effect(cast, 1), t0 = cast.cue.release!, hand = (t: number): V3 => cast.palm('Left', t);
  footCircle(fx, ARCANE, .02, t0 + .15, .95); charge(fx, hand, .06, t0, .3, ARCANE);
  fx.flash(t0, hand(t0), .5, ARCANE); comet(fx, t0, hand(t0), cast.chest.clone(), .36, .36, ARCANE, { coils: 3, blow: 1.15, cracks: true, seal: true });
  return fx;
}

/** A wide wash of cyan mana that tears loose what the target was holding. */
export function manaBlast(cast: Cast): Effect {
  const fx = new Effect(cast, 2), t0 = cast.cue.release!, hands = (t: number): V3 => cast.palm('Left', t).lerp(cast.palm('Right', t), .5).add(v3(0, 0, .12)), from = hands(t0 + .05), goal = cast.chest.clone(), far = goal.clone().sub(from), land = t0 + .16;
  footCircle(fx, CYAN, .05, t0 + .3); charge(fx, hands, .1, t0, .44, CYAN); fx.flash(t0, from, .8, CYAN);
  const beam = (width: number, look: 'plasma' | 'trail' | 'silk', glow: number, a: number, b: number, flow: number): void => fx.ribbon({ look, n: 30, a, b, cover: .35, flow, repeat: 1.4, path: (u, t) => hands(t).addScaledVector(far, u * easeOut((t - t0) / .16, 1.5) * 1.06), width: (u) => width * (.42 + .75 * u), glow: (t) => t < t0 ? 0 : glow * (1 - ramp(t, t0 + .34, t0 + .62)) * (1 + .12 * Math.sin(t * 70)) });
  beam(.62, 'plasma', 2, CYAN.core, CYAN.main, 4.5); beam(1.25, 'silk', 1.15, CYAN.main, CYAN.deep, 6); beam(.26, 'trail', 2.2, 0xffffff, CYAN.core, 7);
  fx.column({ look: 'swirl', a: CYAN.core, b: CYAN.main, foot: .18, head: .62, flow: 5, place: (t, o) => { o.position.copy(from); o.quaternion.setFromUnitVectors(v3(0, 1, 0), far.clone().normalize()); o.scale.set(1, far.length(), 1); }, reveal: (t) => ramp(t, t0, t0 + .15), glow: (t) => t < t0 ? 0 : .9 * (1 - ramp(t, t0 + .3, t0 + .65)) });
  for (let k = 0; k < 4; k++) fx.flat({ look: 'shock', a: CYAN.core, b: CYAN.main, at: (t) => from.clone().addScaledVector(far, .12 + k * .24 + .1 * clamp01((t - t0) / .5)), size: .34 + k * .14, face: far, reveal: (t) => easeOut((t - t0 - k * .035) / .3), glow: (t) => t < t0 + k * .035 ? 0 : .95 * (1 - ramp(t, t0 + .12 + k * .035, t0 + .42 + k * .035)) });
  fx.blow(land, goal, 1.3, CYAN, { along: v3(0, .25, .8), sparks: 70 }); fx.hits.push(land);
  // Two cards knocked out of the target's hands.
  fx.pieces(3, (i) => ({ born: land + i * .03, life: 1.1, pos: goal.clone().add(v3((i - 1) * .2, -.1, -.15)), vel: v3((i - 1) * 1.6, 2.6 + i * .3, .9), size: v3(.15, .006, .22), spin: 9 + i * 3, gravity: 6.5, drag: .8 }), { geometry: new THREE.BoxGeometry(1, 1, 1), tone: 0x1c3f66, glowTone: CYAN.main, shine: () => .9 });
  return fx;
}

/** Three bolts from alternate hands, each on its own curve, then the one that cannot be stopped. */
export function manaBarrage(cast: Cast): Effect {
  const fx = new Effect(cast, 3), { release, second, third, bonus } = cast.cue as Record<string, number>, goal = cast.chest, more = cast.bonus ?? true;
  footCircle(fx, VIOLET, .02, (more ? bonus! : third!) - .1, 1.15); fx.beats = [third! + .3];
  ([[release!, 'Left', -.55], [second!, 'Right', .55], [third!, 'Left', -.3]] as const).forEach(([t, side, bend], k) => {
    const hand = (x: number): V3 => cast.palm(side, x); charge(fx, hand, t - .24, t, .2, VIOLET); fx.flash(t, hand(t), .34, VIOLET);
    comet(fx, t, hand(t), goal.clone().add(v3((1 - k) * .16, .12 - k * .1, -.1)), .3, .24, VIOLET, { bend, lift: .25, coils: 2, blow: .62 });
  });
  if (!more) return fx;
  const over = (k: number): V3 => v3(Math.sin(k * 2.1) * .7, 2.35 + .2 * Math.cos(k * 2.1), .25);
  for (let k = 0; k < 3; k++) { // the bonus bolts hang over his head like stars, then dive
    const born = release! + k * .18, go = bonus! + k * .05, hang = over(k - 1);
    fx.body({ look: 'plasma', a: VIOLET.core, b: VIOLET.main, place: (t, o) => { o.position.copy(hang).add(v3(0, Math.sin(t * 5 + k) * .04, 0)); o.scale.setScalar(.085 * spring((t - born) / .3)); o.rotation.y = t * 4; }, glow: (t) => t < born || t > go ? 0 : 1.4 });
    fx.flat({ look: 'glow', a: VIOLET.main, b: VIOLET.deep, at: hang, size: .3, face: 'camera', glow: (t) => .9 * swell(t, born, born + .2, go - .03, go) });
    comet(fx, go, hang, goal.clone().add(v3(0, .1, 0)), .24, .2, ARCANE, { bend: (k - 1) * .5, lift: .35, blow: k === 2 ? 1.1 : .5 });
  }
  fx.beats.push(bonus! + .34);
  return fx;
}

/** A hush, cold, then one perfect snowball. The card itself flies back to him. */
export function snowball(cast: Cast): Effect {
  const fx = new Effect(cast, 4), { hush, release, returns } = cast.cue as Record<string, number>, hand = (t: number): V3 => cast.palm('Right', t).add(v3(0, .05, 0)), goal = cast.chest.clone().add(v3(0, .18, -.12));
  fx.flat({ look: 'frost', a: ICE.core, b: ICE.main, cover: .5, at: v3(0, .018, 0), size: 1.25, reveal: (t) => ramp(t, .1, release!) * 1.1, glow: (t) => .75 * swell(t, .1, .7, release! + .1, release! + 1) });
  fx.column({ look: 'smoke', a: 0xdff3ff, b: 0x8fc4ee, foot: 1.1, head: 1.3, flow: .5, place: (_, o) => o.scale.set(1, .5, 1), glow: (t) => .5 * swell(t, .2, .7, release!, release! + .6) });
  fx.motes(.1, 60, () => v3(fx.between(-1.3, 1.3), fx.between(1.6, 2.7), fx.between(-.9, 1.3)), ICE, { vel: () => v3(fx.between(-.2, .2), fx.between(-.75, -.35), 0), life: 2, over: 1.4, size: .075, wander: .12, drag: 0, power: 1.1, cover: .45 });
  fx.gather(hush!, release! - .1, 46, hand, .55, ICE, { cells: [CELL.flake, CELL.spark], streak: false, size: .06 });
  const size = (t: number): number => .105 * easeOut((t - hush!) / (release! - hush! - .2), 2), line = flight(hand(release!), goal, .5), land = release! + .42, lump = new THREE.IcosahedronGeometry(1, 3), p = lump.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const q = v3().fromBufferAttribute(p, i), k = 1 + .045 * Math.sin(q.x * 9 + q.y * 5) * Math.cos(q.z * 8 - q.y * 7); p.setXYZ(i, q.x * k, q.y * k, q.z * k); } lump.computeVertexNormals();
  const where = (t: number): V3 => t < release! ? hand(t) : line((t - release!) / .42);
  fx.solid({ geometry: lump, tone: 0xe9f6ff, glowTone: ICE.main, gloss: .7, place: (t, o) => { o.position.copy(where(t)); o.scale.setScalar(Math.max(.001, size(t))); o.rotation.set(t * 11, t * 4, 0); }, show: (t) => t < hush! || t > land ? 0 : 1, shine: () => .55 });
  fx.flat({ look: 'glow', a: ICE.main, b: ICE.deep, at: where, size: .3, face: 'camera', glow: (t) => t > land ? 0 : .55 * ramp(t, hush!, release!) });
  fx.trail(where, release!, land, .22, 0xffffff, ICE.main, { look: 'smoke', length: .3, cover: .7 }); fx.scatter(34, (k) => { const t = mix(release!, land, k); return [t, where(t).addScaledVector(fx.way(), .06)]; }, ICE, { cell: CELL.flake, size: .06 });
  // The burst: powder, splinters, and frost where it fell.
  fx.smoke(land, 22, () => goal.clone().addScaledVector(fx.way(), .1), 0xf2faff, { size: .28, grow: 3, cover: .85, fade: 0xa9d0ee, vel: () => fx.way().multiplyScalar(1.5), life: 1 });
  fx.flash(land, goal, .6, ICE, .22); fx.hits.push(land);
  fx.pieces(26, () => ({ born: land, life: fx.between(.6, 1.1), pos: goal.clone(), vel: fx.way().multiplyScalar(fx.between(1, 3.4)).add(v3(0, 1, -.6)), size: v3(.035, fx.between(.07, .15), .035), gravity: 8, drag: 1 }), { tone: 0xd9f1ff, glowTone: ICE.main, shine: () => .5, ghost: .45 });
  fx.motes(land, 40, () => goal.clone(), ICE, { vel: () => fx.way().multiplyScalar(1.7), size: .085, life: 1.2, gravity: 1.3, cover: .5 });
  fx.flat({ look: 'frost', a: ICE.core, b: ICE.main, cover: .5, at: v3(goal.x, .02, goal.z), size: 1.05, reveal: (t) => easeOut((t - land) / .4) * 1.1, glow: (t) => t < land ? 0 : .8 * (1 - ramp(t, land + .6, land + 1.4)) });
  fx.lamp(goal, ICE.main, (t) => t < land ? 0 : Math.exp(-(t - land) * 6)); fx.lamp(hand, ICE.main, (t) => .35 * swell(t, hush!, release!, release!, release! + .1));
  // Back to his hand, signed with the year's star.
  const back = (t: number): V3 => flight(goal, cast.palm('Left', returns! + .2), .9, .35)(ramp(t, land + .08, returns!)), card = join([[new THREE.BoxGeometry(.21, .3, .008), 0xdbeeff], [new THREE.BoxGeometry(.18, .27, .012), 0x3d74c4]]);
  fx.solid({ geometry: card, glowTone: ICE.core, place: (t, o) => { o.position.copy(back(t)); if (t > returns!) o.position.copy(cast.palm('Left', t)); o.rotation.set(.2, (1 - ramp(t, land, returns!)) * 14, .15); o.scale.setScalar(ramp(t, land + .05, land + .2) * (1 - ramp(t, returns! + .25, returns! + .5))); }, show: (t) => t < land || t > returns! + .5 ? 0 : 1, shine: (t) => .5 + .6 * swell(t, returns! - .1, returns!, returns!, returns! + .4) });
  fx.flat({ look: 'rays', a: ICE.core, b: ICE.main, at: (t) => back(t).add(v3(0, 0, .02)), size: .34, face: 'camera', spin: 1.5, glow: (t) => .8 * swell(t, land + .1, land + .3, returns!, returns! + .3) });
  fx.trail(back, land + .08, returns!, .16, ICE.core, ICE.main, { length: .3 }); fx.flash(returns!, back(returns!), .32, ICE, .3); fx.lasts(returns! + .55);
  return fx;
}

/** A tome in chains: the links burst, the pages turn, and the words themselves go for the target's hand. */
export function grimoireCleanse(cast: Cast): Effect {
  const fx = new Effect(cast, 5), { summon, burst, release } = cast.cue as Record<string, number>, seat = (t: number): V3 => cast.palm('Left', .9).lerp(cast.palm('Right', .9), .5).setX(0).add(v3(0, .16 + .03 * Math.sin(t * 3), .22)), gone = release! + .75;
  footCircle(fx, CYAN, .05, release! + .1, 1.15);
  const show = (t: number): number => swell(t, summon! - .1, summon! + .12, gone - .1, gone + .15), open = (t: number): number => spring((t - burst!) / .32), pose = (t: number, o: THREE.Object3D): void => { o.position.copy(seat(t)); o.rotation.set(-.42 + .1 * Math.sin(t * 2), 0, 0); o.scale.setScalar(.95 * spring((t - summon! + .1) / .35)); };
  for (const s of [-1, 1]) {
    const cover = join([[new THREE.BoxGeometry(.25, .36, .025).translate(s * .125, 0, 0), 0x18315e], [new THREE.BoxGeometry(.2, .31, .006).translate(s * .13, 0, -.015), 0x27508c], [new THREE.BoxGeometry(.04, .04, .034).translate(s * .23, .16, 0), 0xc9a557], [new THREE.BoxGeometry(.04, .04, .034).translate(s * .23, -.16, 0), 0xc9a557], [new THREE.BoxGeometry(.225, .33, .05).translate(s * .115, 0, .035), 0xe9e2c8]]);
    fx.solid({ geometry: cover, glowTone: CYAN.main, place: (t, o) => { pose(t, o); const a = (1 - Math.min(1.1, open(t))) * 1.5 + .12; o.rotateY(s * -a); }, show, shine: (t) => .5 + 1.2 * swell(t, burst! - .5, burst!, burst! + .1, release! + .3), burn: (t) => ramp(t, gone - .35, gone) });
  }
  for (let k = 0; k < 7; k++) { // pages turning by themselves
    const start = burst! + .1 + k * .075, leaf = new THREE.PlaneGeometry(.21, .31, 10, 1).translate(.105, 0, 0);
    fx.solid({ geometry: leaf, tone: 0xf3ecd2, glowTone: CYAN.main, place: (t, o) => { pose(t, o); o.translateZ(.07); o.rotateY(-(.15 + 2.8 * ramp(t, start, start + .2))); }, show: (t) => t < burst! ? 0 : show(t), shine: () => .55, burn: (t) => ramp(t, gone - .4, gone - .05) });
  }
  const link = new THREE.TorusGeometry(.03, .0085, 6, 14).scale(1, 1.5, 1);
  for (let band = 0; band < 2; band++) for (let k = 0; k < 9; k++) {
    const x = (k - 4) * .062; // the chain, before it breaks
    fx.solid({ geometry: link.clone(), tone: 0xb9c6da, glowTone: CYAN.core, gloss: 1, place: (t, o) => { pose(t, o); o.translateX(x + (Math.sin(t * 70 + k) * .006) * ramp(t, burst! - .35, burst!)); o.translateY(x * (band ? .9 : -.9)); o.translateZ(.075); o.rotateZ(Math.PI / 2 + (band ? .73 : -.73)); o.rotateY(k % 2 ? 1.57 : 0); }, show: (t) => t > burst! ? 0 : ramp(t, summon! + .05, summon! + .2), shine: (t) => 1.6 * ramp(t, burst! - .4, burst!) });
  }
  const heart = seat(burst!).add(v3(0, 0, .08));
  fx.pieces(30, (i) => ({ born: burst!, life: fx.between(.7, 1.3), pos: heart.clone().add(v3((i % 9 - 4) * .06, (i % 9 - 4) * (i % 2 ? .055 : -.055), 0)), vel: fx.way().multiplyScalar(fx.between(1, 3)).add(v3(0, 1.4, .8)), size: v3(1, 1, 1), spin: fx.between(6, 20), gravity: 8 }), { geometry: link, tone: 0xb9c6da, glowTone: CYAN.main, shine: (t) => 1.4 * (1 - ramp(t, burst!, burst! + .5)), gloss: 1 });
  fx.blow(burst!, heart, .75, CYAN, { ground: false, smoke: 4 });
  fx.column({ look: 'rays', a: CYAN.core, b: CYAN.main, foot: .17, head: .8, place: (t, o) => { o.position.copy(seat(t)); o.rotation.x = .35; o.scale.set(1, 1.6, 1); }, reveal: (t) => ramp(t, burst!, burst! + .25), glow: (t) => .9 * swell(t, burst!, burst! + .15, release! + .2, gone) });
  // Runes stream from the pages and burn the cards out of the target's hand.
  const goal = cast.chest.clone().add(v3(0, -.05, -.3)), land = release! + .36;
  for (let k = 0; k < 46; k++) { const born = release! - .1 + k * .011, life = .36 + fx.r() * .1, from = heart.clone().add(v3(fx.between(-.2, .2), fx.between(-.1, .15), 0)); fx.grain({ born, life, pos: from, vel: goal.clone().addScaledVector(fx.way(), .24).sub(from).divideScalar(life), ease: 1.4, size: fx.between(.09, .17), grow: .07, tone: CYAN.core, fade: CYAN.main, power: 1.5, cell: CELL.rune + k % 16, spin: fx.between(-3, 3), wander: .1, rise: .1, die: .4 }); }
  for (let k = 0; k < 3; k++) fx.ribbon({ look: 'silk', n: 36, a: CYAN.core, b: CYAN.main, flow: 3, repeat: 1.3, path: (u, t) => { const q = flight(heart, goal, .3, (k - 1) * .5)(u * ramp(t, release! - .06, land)); return q.add(v3(0, Math.sin(u * 7 + t * 9 + k * 2) * .08, 0)); }, width: () => .3, glow: (t) => 1.1 * swell(t, release! - .05, release! + .1, land + .1, land + .45) });
  fx.hits.push(land); fx.blow(land, goal, .8, CYAN);
  const page = new THREE.BoxGeometry(.17, .25, .006);
  for (const s of [-1, 1]) { fx.solid({ geometry: page.clone(), tone: 0x6c4a8f, glowTone: CYAN.main, place: (t, o) => { o.position.copy(goal).add(v3(s * .16, .16 + .35 * easeOut((t - land) / .9), -.05)); o.rotation.set(.2, Math.PI + s * .3, s * -.2); }, show: (t) => swell(t, release! + .1, land, land + 1, land + 1.1), shine: () => 1, burn: (t) => ramp(t, land + .1, land + .95) }); }
  fx.motes(land + .15, 36, () => goal.clone().add(v3(fx.between(-.25, .25), fx.between(.1, .5), 0)), CYAN, { over: .7, life: .9, size: .05 }); fx.lasts(land + 1.1); fx.lamp(seat, CYAN.main, (t) => .55 * show(t));
  return fx;
}

// ------------------------------------------------------------------------------------------------ defences

const BLOW = (cast: Cast): V3 => cast.chest.clone().setZ(0).add(v3(0, 0, .95));

/** A crescent wall of rune bricks; the blow sinks in, and runs back along the seams to his hand as mana. */
export function spellblock(cast: Cast): Effect {
  const fx = new Effect(cast, 6), { release, hold } = cast.cue as Record<string, number>, struck = release! + .24, at = BLOW(cast), hand = (t: number): V3 => cast.palm('Left', t);
  footCircle(fx, VIOLET, 0, hold!, 1);
  for (const [r, glow, seedSize] of [[1, 1.05, 1], [.93, .34, .96]] as const) fx.body({ look: 'tiles', a: r === 1 ? 0xcfa8ff : TEAL.core, b: r === 1 ? 0x6a35f0 : TEAL.main, cover: .5, shape: 'wall', tiles: [9, 7], hits: [[.5, .52, struck]], place: (_, o) => { o.position.set(0, 1.08, .02); o.scale.set(r * .98, r * 1.5 * seedSize, r * .96); }, reveal: (t) => ramp(t, release! - .16, release! + .16), glow: (t) => glow * swell(t, release! - .16, release! - .05, hold!, hold! + .5), burn: (t) => ramp(t, hold! + .05, hold! + .5) });
  for (const s of [-1, 1]) fx.ribbon({ look: 'blade', n: 40, a: 0xffffff, b: 0xa06bff, cover: .4, path: (u) => { const e = (u - .5) * 2.5; return v3(s * .98 * Math.sin(.97) * Math.cos(e * .45) * (1 - .25 * e * e * .3), 1.08 + Math.sin(e * .62) * 1.02, .96 * Math.cos(.97) + .1 * (1 - e * e * .5)); }, width: (u) => .17 * Math.sin(u * Math.PI), glow: (t) => .95 * swell(t, release! - .06, release! + .1, hold!, hold! + .35) });
  fx.blow(struck, at, .7, VIOLET, { along: v3(0, .2, .9), ground: false });
  // The absorbed force, gold for a moment, then his.
  for (let k = 0; k < 26; k++) { const a = fx.between(-1, 1), born = struck + .1 + fx.r() * .5, life = fx.between(.35, .6), from = v3(Math.sin(a * .95) * .98, 1.08 + fx.between(-.8, .9), Math.cos(a * .95) * .96), goal = hand(born + life); fx.grain({ born, life, pos: from, vel: goal.sub(from).divideScalar(life), ease: 2, size: .1, grow: .05, tone: GOLD.main, fade: ARCANE.main, power: 1.7, cell: k % 3 ? CELL.spark : CELL.rune + k % 16, rise: .2, die: .3 }); }
  for (let k = 0; k < 5; k++) fx.ribbon({ look: 'trail', n: 30, a: GOLD.core, b: GOLD.main, flow: 3, path: (u, t) => { const a = (k - 2) * .42, k2 = ramp(t, struck + .05 + k * .04, struck + .5 + k * .04) - u * .5, p0 = v3(Math.sin(a) * .98, 1.1 + (k % 2 ? .5 : -.35), Math.cos(a) * .97); return p0.lerp(hand(t), clamp01(k2)).add(v3(0, Math.sin(clamp01(k2) * 3.1) * .2, 0)); }, width: () => .07, glow: (t) => 1.1 * swell(t, struck + .05, struck + .15, struck + .6, struck + .85) });
  fx.body({ look: 'plasma', a: GOLD.core, b: ARCANE.main, place: (t, o) => { o.position.copy(hand(t)); o.scale.setScalar(.11 * ramp(t, struck + .3, struck + .8)); o.rotation.y = t * 5; }, glow: (t) => 1.2 * swell(t, struck + .3, struck + .5, hold! + .2, hold! + .45) });
  fx.lamp((t) => at.clone().setZ(.7), VIOLET.main, (t) => .5 * swell(t, release! - .1, release!, hold!, hold! + .4)); fx.lasts(hold! + .55);
  return fx;
}

/** Every stored point of mana flies out of him and closes into a shell. */
export function manaShield(cast: Cast): Effect {
  const fx = new Effect(cast, 7), { release, impact, open } = cast.cue as Record<string, number>, gone = cast.seconds + .1, at = BLOW(cast), heart = (t: number): V3 => cast.at('Chest', t).add(v3(0, .05, .16));
  footCircle(fx, CYAN, 0, open! + .2, 1.2);
  for (let k = 0; k < 6; k++) fx.trail((t) => { const a = k * Math.PI / 3 + t * 9, q = ramp(t, 0, release! + .12), r = mix(.12, 1.02, easeOut(q, 2)); return heart(t).setX(0).setZ(0).add(v3(Math.cos(a) * r, mix(0, .5 * Math.sin(k * 2.4), q), Math.sin(a) * r)); }, 0, release! + .14, .09, CYAN.core, CYAN.main, { length: .22, glow: 1.3 });
  const egg = (r: number) => (t: number, o: THREE.Object3D): void => { o.position.set(0, 1.0, 0); const s = r * (1 + .02 * Math.sin(t * 3)) * (1 - .05 * Math.exp(-Math.max(0, t - impact!) * 9) * (t > impact! ? 1 : 0)); o.scale.set(s, s * 1.16, s); o.rotation.y = -Math.PI / 2; };
  const live = (t: number): number => swell(t, release! - .05, release! + .1, gone - .5, gone), burn = (t: number): number => ramp(t, gone - .55, gone);
  fx.body({ look: 'hex', a: 0xcff6ff, b: 0x1fb0ff, cover: .32, tiles: [26, 9], hits: [[.5, .52, impact!]], place: egg(1.04), reveal: (t) => ramp(t, release! - .06, release! + .24), glow: (t) => .8 * live(t), burn });
  fx.body({ look: 'shell', a: CYAN.core, b: 0x2f6bff, cover: .22, place: egg(1.01), reveal: (t) => ramp(t, release! - .06, release! + .2), glow: (t) => .75 * live(t), burn });
  fx.blow(impact!, at.clone().setZ(1.02), .75, CYAN, { along: v3(0, .2, .9), ground: false });
  fx.flat({ look: 'ripple', a: CYAN.core, b: CYAN.main, at: v3(0, .02, 0), size: 1.9, reveal: (t) => clamp01((t - release!) / .9) * 1.3, glow: (t) => t < release! ? 0 : .9 * (1 - ramp(t, release! + .5, release! + 1)) });
  fx.motes(release!, 46, () => { const a = fx.r() * 6.28; return v3(Math.cos(a) * 1.04, fx.between(.1, 1.5), Math.sin(a) * 1.04); }, CYAN, { over: 1, swirl: 1.1, life: .9, size: .055, vel: () => v3(0, fx.between(.2, .6), 0) });
  fx.lamp(v3(0, 1.2, .7), CYAN.main, (t) => .5 * live(t)); fx.lasts(gone);
  return fx;
}

/** He stamps; a wall of writing leaps from the floor and shoves. */
export function arcaneBarrier(cast: Cast): Effect {
  const fx = new Effect(cast, 8), { stamp, push } = cast.cue as Record<string, number>, foot = cast.at('RightToes', stamp!).setY(.02), slide = (t: number): number => .72 + easeOut((t - push!) / .42, 2.4) * 1.15, live = (t: number): number => swell(t, stamp!, stamp! + .08, push! + .5, push! + .85);
  fx.gather(.02, stamp!, 24, (t) => cast.palm('Left', t).lerp(cast.palm('Right', t), .5), .6, ARCANE);
  fx.flat({ look: 'shock', a: ARCANE.core, b: ARCANE.main, at: foot, size: 1.5, reveal: (t) => easeOut((t - stamp!) / .5), glow: (t) => t < stamp! ? 0 : 1 - ramp(t, stamp! + .1, stamp! + .5) });
  fx.flat({ look: 'cracks', a: ARCANE.core, b: ARCANE.main, cover: .8, at: foot.clone().setY(.014), size: 1, reveal: (t) => easeOut((t - stamp!) / .16) * 1.15, glow: (t) => t < stamp! ? 0 : 1.15 * (1 - ramp(t, stamp! + .4, stamp! + 1.3)) });
  footCircle(fx, ARCANE, .05, push! + .3, 1);
  for (const [dz, glow, kind] of [[0, 1.15, 'runes'], [-.07, .45, 'hex']] as const) fx.body({ look: kind, a: ARCANE.core, b: ARCANE.main, cover: .45, shape: 'wall', tiles: kind === 'runes' ? [9, 6] : [16, 11], place: (t, o) => { const up = spring((t - stamp!) / .2), z = slide(t) + dz; o.position.set(0, 1.0 * up, z - 1.05); o.scale.set(1.25, 1.55 * Math.max(.01, up), 1.05); }, reveal: (t) => ramp(t, stamp!, stamp! + .2), glow: (t) => glow * live(t), burn: (t) => ramp(t, push! + .45, push! + .85) });
  fx.column({ look: 'flame', a: ARCANE.core, b: ARCANE.main, foot: 1, head: 1.06, flow: 1.6, place: (t, o) => { o.position.set(0, 0, slide(t) - 1.0); o.scale.set(1.02, .75, 1.02); }, glow: (t) => .5 * live(t) });
  const wave = push! + .07;
  fx.smoke(push!, 26, () => { const a = fx.between(-.95, .95); return v3(Math.sin(a) * 1.05, .08, .3 + Math.cos(a) * .7); }, 0x8a7f96, { size: .2, grow: 3, cover: .5, vel: () => v3(fx.between(-.5, .5), fx.between(.1, .5), fx.between(1.6, 3)), over: .22, life: .8 });
  fx.sparks(wave, v3(0, .9, 1.45), 54, 4.5, ARCANE, { along: v3(0, .15, 1), spread: 1.1 });
  fx.flash(wave, v3(0, 1.1, 1.3), .8, ARCANE); fx.victim = (t) => ({ shift: v3(0, 0, 1.3 * easeOut((t - wave) / .45, 2)) }); fx.hits.push(wave);
  fx.lamp((t) => v3(0, 1, slide(t)), ARCANE.main, (t) => .8 * live(t)); fx.lasts(push! + 1.2);
  return fx;
}

/** He catches the spell, turns it inside out, and hands it back as a headache. */
export function counterspell(cast: Cast): Effect {
  const fx = new Effect(cast, 9), caught = cast.cue.catch!, t0 = cast.cue.release!, hand = (t: number): V3 => cast.palm('Right', t), hostile: Palette = { core: 0xffe2c4, main: 0xff6a2c, deep: 0xa81a10, smoke: 0x3a1610 };
  const inbound = flight(cast.chest, hand(caught), .2), arrive = (t: number): V3 => inbound((t - caught + .32) / .32);
  fx.trail(arrive, caught - .32, caught, .3, hostile.core, hostile.main, { look: 'plasma', length: .2, glow: 1.2, fade: .1 });
  fx.body({ look: 'plasma', a: hostile.core, b: hostile.main, place: (t, o) => { o.position.copy(arrive(t)); o.scale.setScalar(.13); o.rotation.x = t * 8; }, glow: (t) => t > caught - .32 && t < caught ? 1.3 : 0 });
  fx.flash(caught, hand(caught), .55, hostile); fx.flat({ look: 'shock', a: VIOLET.core, b: VIOLET.main, at: hand, size: .8, face: 'camera', reveal: (t) => easeOut((t - caught) / .35), glow: (t) => t < caught ? 0 : 1 - ramp(t, caught + .1, caught + .4) });
  // Held: three rings of runes lock round it while orange turns violet.
  const turned = (t: number): number => ramp(t, caught + .1, t0 - .1), held = (t: number): number => swell(t, caught - .02, caught + .08, t0, t0 + .05);
  for (const [a, b, g] of [[hostile.core, hostile.main, (t: number) => 1 - turned(t)], [VIOLET.core, VIOLET.main, turned]] as const) fx.body({ look: 'plasma', a, b, place: (t, o) => { o.position.copy(hand(t)); o.scale.setScalar(.15 * (1 + .18 * Math.sin(t * 50) * (1 - turned(t)))); o.rotation.set(t * 7, t * 4, 0); }, glow: (t) => 1.35 * held(t) * g(t) });
  for (let k = 0; k < 3; k++) fx.flat({ look: 'arcane', a: VIOLET.core, b: VIOLET.main, at: hand, size: (t) => mix(.62, .3, turned(t)) * (1 - k * .16), face: (t) => v3(Math.sin(t * (4 + k) + k * 2.1), Math.cos(t * 3 + k * 2.1) * .7, Math.cos(t * (4 + k) + k * 2.1)), spin: 4, reveal: (t) => ramp(t, caught + k * .06, caught + .22 + k * .06), glow: (t) => 1.15 * held(t) });
  fx.gather(caught + .1, t0, 28, hand, .5, VIOLET); footCircle(fx, VIOLET, caught, t0 + .2, 1.1); fx.lamp(hand, VIOLET.main, (t) => .7 * held(t));
  const head = cast.chest.clone().add(v3(0, .5, -.05)); fx.flash(t0, hand(t0), .6, VIOLET); const land = comet(fx, t0, hand(t0), head, .3, .3, VIOLET, { coils: 3, bend: .25, blow: .9, seal: true });
  // The headache: a jagged crown that will not stop turning.
  const crown = head.clone().add(v3(0, .36, .05)), ache = (t: number): number => swell(t, land + .05, land + .2, land + .9, land + 1.3);
  for (let k = 0; k < 2; k++) fx.ribbon({ look: 'bolt', n: 73, a: k ? 0xff9fd6 : VIOLET.core, b: k ? 0xff2f8e : VIOLET.main, path: (u, t) => { const a = u * 6.283 + t * (k ? -5 : 4), step = Math.abs(u * 18 % 1 - .5) * 2, r = (.27 + k * .05) + .07 * step; return crown.clone().add(v3(Math.cos(a) * r, (step - .5) * .12 + k * .04, Math.sin(a) * r)); }, width: () => .11, glow: (t) => 1.1 * ache(t) * (.75 + .25 * Math.sin(t * 27 + k)) });
  fx.motes(land + .1, 22, () => crown.clone().addScaledVector(fx.way(.3), .3), { ...VIOLET, cells: [CELL.star, CELL.spark] }, { over: .9, life: .6, size: .1, swirl: 4, mid: crown, vel: () => v3(0, .15, 0) }); fx.lasts(land + 1.3);
  return fx;
}

/** A violet tear in the air: he folds into it, the blow passes through where he was, and another tear lets him out. */
export function blink(cast: Cast): Effect {
  const fx = new Effect(cast, 10), { vanish, appear } = cast.cue as Record<string, number>, here = (t: number): V3 => cast.at('Hips', t).setY(1.02), away = cast.away ?? v3(-1.5, 0, .5), there = cast.at('Hips', appear!).setY(1.02).add(away);
  const tear = (at: V3, a: number, b: number, c: number, d: number): void => {
    fx.flat({ look: 'rift', a: 0xf0d4ff, b: 0x4a18b8, cover: .9, at, size: 1.3, tall: 1, face: 'camera', reveal: (t) => .62 * swell(t, a, b, c, d), glow: (t) => swell(t, a, a + .06, d - .06, d), order: 7 });
    fx.flat({ look: 'rays', a: ARCANE.core, b: ARCANE.main, at, size: 1.5, face: 'camera', spin: .6, glow: (t) => .55 * swell(t, a, b, c, d), order: 6 });
    fx.flat({ look: 'vortex', a: ARCANE.core, b: VIOLET.main, at: v3(at.x, .02, at.z), size: 1.15, spin: -5, glow: (t) => .9 * swell(t, a, b, c, d) });
    fx.lamp(at, ARCANE.main, (t) => .9 * swell(t, a, b, c, d));
  };
  const out = here(vanish!); tear(out.clone().add(v3(0, 0, -.12)), .16, vanish! - .08, vanish! + .02, vanish! + .3); tear(there.clone().add(v3(0, 0, -.12)), appear! - .22, appear! - .02, appear! + .1, appear! + .45);
  // His outline breaks into motes that pour into the tear, and out of the other.
  const bones = ['Head', 'Chest', 'Spine', 'Hips', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftUpLeg', 'RightUpLeg', 'Hat'];
  for (let k = 0; k < 130; k++) {
    const t = vanish! - .1 + fx.r() * .12, from = cast.at(bones[k % bones.length]!, t).addScaledVector(fx.way(), .12), life = fx.between(.2, .42), s = fx.between(.05, .13);
    fx.grain({ born: t, life, pos: from, vel: out.clone().addScaledVector(fx.way(), .1).sub(from).divideScalar(life), ease: 2, size: s, grow: s * .3, tone: ARCANE.core, fade: VIOLET.main, power: 1.4, cell: k % 5 ? CELL.spark : CELL.rune + k % 16, swirl: 3, mid: out, rise: .1, die: .5 });
    const t2 = appear! - .06 + fx.r() * .1, to = cast.at(bones[k % bones.length]!, appear! + .2).add(away).addScaledVector(fx.way(), .1);
    fx.grain({ born: t2, life: life * 1.5, pos: there.clone(), vel: to.sub(there).divideScalar(life), ease: .6, size: s, grow: s * .4, tone: ARCANE.core, fade: VIOLET.main, power: 1.3, cell: k % 5 ? CELL.spark : CELL.rune + k % 16, rise: .05, die: 1.1, wander: .05 });
  }
  fx.smoke(vanish!, 12, () => out.clone().addScaledVector(fx.way(), .3), ARCANE.smoke, { size: .35, cover: .7 }); fx.smoke(appear!, 10, () => there.clone().addScaledVector(fx.way(), .3), ARCANE.smoke, { size: .3, cover: .6 });
  fx.flash(vanish!, out, 1, ARCANE, .24); fx.flash(appear!, there, 1, ARCANE, .24);
  // The attack that was meant for him.
  if (!cast.board) {
  const miss: Palette = { core: 0xffe9cf, main: 0xff8a3c, deep: 0x9a2410, smoke: 0x331a12 }, pass = flight(cast.chest, v3(0, 1.15, -2.6)); fx.trail((t) => pass(clamp01((t - vanish! + .02) / .34)), vanish! - .02, vanish! + .32, .34, miss.core, miss.main, { look: 'silk', length: .2, glow: 1.3, fade: .2 });
  }
  for (let k = 0; k < 3; k++) fx.ribbon({ look: 'silk', n: 40, a: ARCANE.core, b: VIOLET.main, flow: 2, path: (u, t) => { const q = clamp01(ramp(t, vanish!, appear!) * 1.25 - u * .35); return out.clone().lerp(there, q).add(v3(0, Math.sin(q * 3.14) * .35 + Math.sin(u * 9 + k * 2 + t * 12) * .07, Math.cos(u * 8 + k * 2) * .07)); }, width: () => .2, glow: (t) => .8 * swell(t, vanish!, vanish! + .08, appear!, appear! + .2) });
  fx.actor = (t) => t < vanish! ? {} : t < appear! ? { hidden: true } : { shift: away }; fx.lasts(appear! + .6);
  return fx;
}

// ------------------------------------------------------------------------------------------------ perks

/** The circle opens, the room's loose mana comes to heel, and a card steps out of the light. */
export function preparation(cast: Cast): Effect {
  const fx = new Effect(cast, 11), { release, card } = cast.cue as Record<string, number>, hand = (t: number): V3 => cast.palm('Right', t), over = (t: number): V3 => hand(t).add(v3(0, .12, .02));
  footCircle(fx, VIOLET, .05, card! + .3, 1.25);
  fx.flat({ look: 'arcane', a: CYAN.core, b: CYAN.main, at: (t) => v3(0, .12 + 1.05 * ramp(t, .35, release!), 0), size: (t) => mix(1.05, .5, ramp(t, .35, release!)), face: 'ground', spin: -2.2, reveal: (t) => ramp(t, .25, .75), glow: (t) => .85 * swell(t, .25, .5, release! - .05, release! + .25) });
  fx.column({ look: 'swirl', a: VIOLET.core, b: VIOLET.main, foot: 1.05, head: .55, flow: 1.3, place: (_, o) => o.scale.set(1, 1.9, 1), reveal: (t) => ramp(t, .2, 1), glow: (t) => .6 * swell(t, .2, .7, release!, release! + .5) });
  fx.motes(.1, 70, () => { const a = fx.r() * 6.283, r = fx.between(.6, 1.3); return v3(Math.cos(a) * r, fx.between(.02, .5), Math.sin(a) * r); }, VIOLET, { over: 1, swirl: 2.2, life: 1, vel: () => v3(0, fx.between(.5, 1.4), 0), size: .06, drag: 0 });
  fx.gather(.55, release!, 34, over, .8, CYAN, { swirl: 2 }); fx.flash(release!, over(release!), .6, VIOLET, .32);
  const shape = join([[new THREE.BoxGeometry(.24, .34, .01), 0xd9ccff], [new THREE.BoxGeometry(.21, .31, .014), 0x3a2a8c], [new THREE.BoxGeometry(.1, .1, .018).rotateZ(.785), 0x9fe8ff]]), live = (t: number): number => swell(t, release!, release! + .1, cast.seconds - .25, cast.seconds + .1);
  fx.solid({ geometry: shape, glowTone: CYAN.main, place: (t, o) => { const k = spring((t - release!) / .4); o.position.copy(over(t)).add(v3(0, .16 * k, 0)); o.rotation.set(-.1, (1 - ramp(t, release!, card! + .15)) * 11, .05); o.scale.setScalar(Math.max(.01, k)); }, show: live, shine: (t) => .7 + .8 * (1 - ramp(t, card!, card! + .5)), burn: (t) => ramp(t, cast.seconds - .25, cast.seconds + .1) });
  fx.flat({ look: 'rays', a: CYAN.core, b: VIOLET.main, at: (t) => over(t).add(v3(0, .16, -.05)), size: .75, face: 'camera', spin: .9, glow: (t) => .8 * live(t), order: 7 });
  fx.motes(card!, 22, () => over(card!).add(v3(0, .16, 0)).addScaledVector(fx.way(), .16), { ...CYAN, cells: [CELL.star, CELL.spark] }, { vel: () => fx.way().multiplyScalar(.7), size: .1, life: .8 });
  fx.lamp(over, VIOLET.main, (t) => .8 * swell(t, .6, release!, card!, cast.seconds)); fx.lasts(cast.seconds + .1);
  return fx;
}

/** Three darts that weave round each other and round whatever stands in the way. */
export function arcaneMissile(cast: Cast): Effect {
  const fx = new Effect(cast, 12), t0 = cast.cue.release!, hand = (t: number): V3 => cast.palm('Right', t); charge(fx, hand, .06, t0, .2, ARCANE); fx.flash(t0, hand(t0), .45, ARCANE);
  fx.flat({ look: 'arcane', a: ARCANE.core, b: ARCANE.main, at: hand(t0).add(v3(0, 0, .1)), size: (t) => .2 + .3 * easeOut((t - t0 + .1) / .3), face: v3(0, 0, 1), spin: 5, reveal: (t) => ramp(t, t0 - .14, t0), glow: (t) => 1.1 * swell(t, t0 - .14, t0, t0 + .12, t0 + .4) });
  const from = hand(t0); if (!cast.board) for (let k = 0; k < 3; k++) dart(fx, t0 + k * .07, flight(from, cast.chest.clone().add(v3((k - 1) * .13, (k % 2) * .14, -.06)), .15), k, k === 2);
  return fx;
}
const DART_SECONDS = .52;
/** One dart along a line that runs from 0 to 1, curling round it. */
function dart(fx: Effect, go: number, line: (k: number) => V3, k: number, last: boolean): void {
  const land = go + DART_SECONDS, at = (t: number): V3 => { const q = easeIn((t - go) / DART_SECONDS, 1.35), a = q * 7.2 + k * 2.094, r = .46 * Math.sin(q * Math.PI); return line(q).add(v3(Math.cos(a) * r, Math.sin(a) * r, 0)); }, flies = (t: number): boolean => t >= go && t < land;
  fx.solid({ geometry: new THREE.ConeGeometry(.5, 2.4, 6).rotateX(Math.PI / 2), tone: 0xe6b8ff, glowTone: 0xffffff, ghost: 1, place: (t, o) => { const p = at(t), way = at(t + .02).sub(p); o.position.copy(p); if (way.lengthSq() > 1e-9) o.quaternion.setFromUnitVectors(v3(0, 0, 1), way.normalize()); o.rotateZ(t * 20); o.scale.setScalar(.07); }, show: (t) => flies(t) ? 1 : 0, shine: () => 1.5 });
  fx.flat({ look: 'glow', a: ARCANE.main, b: ARCANE.deep, at, size: .26, face: 'camera', glow: (t) => flies(t) ? 1.2 : 0 });
  fx.trail(at, go, land, .13, ARCANE.core, ARCANE.main, { length: .28, glow: 1.5, fade: .25 }); fx.trail(at, go, land, .32, ARCANE.main, ARCANE.deep, { look: 'smoke', length: .4, glow: .6, fade: .3 });
  fx.scatter(14, (q) => { const t = mix(go, land, q); return [t, at(t)]; }, ARCANE); fx.blow(land, line(1), last ? .8 : .5, ARCANE, { ground: last }); fx.hits.push(land); fx.lamp(at, ARCANE.main, (t) => flies(t) ? .35 : 0);
}
/** On the board each dart knows its own way round whatever stands between: `route`, in the caster's space. */
export function missileDart(cast: Cast): Effect {
  const fx = new Effect(cast, 16 + (cast.cue.index ?? 0)), points = cast.route!, curve = points.length > 2 ? new THREE.CatmullRomCurve3(points.map((p) => p.clone()), false, 'catmullrom', .35) : undefined;
  dart(fx, 0, curve ? (q) => curve.getPointAt(clamp01(q)) : flight(points[0]!, points.at(-1)!, .15), cast.cue.index ?? 0, (cast.cue.index ?? 0) + 1 >= (cast.count ?? 1)); return fx;
}

/** Lightning that finds one body, then the next, then the next. */
export function chainLightning(cast: Cast): Effect {
  const fx = new Effect(cast, 13), { release, jump, last } = cast.cue as Record<string, number>, hand = (t: number): V3 => cast.palm('Right', t), one = cast.chest.clone(), two = cast.target.clone().add(v3(2.1, 1.1, .9)), three = cast.target.clone().add(v3(-1.5, 1.1, 1.9)), still = (p: V3) => (): V3 => p.clone();
  footCircle(fx, STORM, .02, release! + .1, 1); // on the board every leap of the lightning is a `lightningHop`
  for (let k = 0; k < 5; k++) { const a = fx.way(), seed = .05 + k * .11; fx.bolt(hand, (t) => cast.at(['LeftHand', 'RightForeArm', 'RightArm', 'Head', 'Chest'][k]!, t).addScaledVector(a, .12), seed, Math.min(release!, seed + .22), .1, STORM, { branches: 1, size: .5 }); }
  charge(fx, hand, .12, release!, .24, STORM); fx.flash(release!, hand(release!), .8, STORM, .2); if (cast.board) return fx;
  hop(fx, release!, hand, one, .1 + jump! - release!, .34, 1); hop(fx, jump!, still(one), two, last! - jump! + .1, .26, .85); hop(fx, last!, still(two), three, .34, .22, .85); fx.hits.length = 1;
  return fx;
}
function hop(fx: Effect, t: number, from: (t: number) => V3, p: V3, seconds: number, width: number, s: number): void {
  const still = (at: V3) => (): V3 => at.clone(), floor = fx.level(p); fx.bolt(from, still(p), t, t + seconds, width, STORM, { branches: width > .3 ? 7 : 5, size: width > .3 ? .24 : .35 });
  fx.blow(t + .03, p.clone(), s, STORM, { cracks: true, smoke: 5 }); fx.hits.push(t + .03);
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + s, foot = v3(p.x + Math.cos(a) * .55, floor + .02, p.z + Math.sin(a) * .55); fx.bolt(still(p), still(foot), t + .06 + k * .05, t + .32 + k * .06, .1, STORM, { branches: 1, size: .5 }); }
  fx.smoke(t + .15, 6, () => v3(p.x, floor + .1, p.z).addScaledVector(fx.way(.1), .3), 0x4a4a5c, { vel: () => v3(0, fx.between(.4, .9), 0), life: 1.3, cover: .35 });
}
/** One leap, from `route[0]` to `route[1]`. */
export function lightningHop(cast: Cast): Effect { const fx = new Effect(cast, 17 + (cast.cue.index ?? 0)), [from, to] = cast.route as [V3, V3]; hop(fx, 0, () => from.clone(), to, .34, cast.cue.index ? .24 : .32, cast.cue.index ? .85 : 1); return fx; }

/** A hand of light big enough to pick up a boulder, copying his own. */
export function magicHand(cast: Cast): Effect {
  const fx = new Effect(cast, 14), { raised, grip, release } = cast.cue as Record<string, number>, lift = (t: number): number => .55 * ramp(t, grip! + .08, grip! + .55) * (1 - ramp(t, release! - .05, release! + .12)), shove = (t: number): number => 1.7 * easeOut((t - release!) / .45, 2.2);
  // On the board the game lifts and carries the target, and the hand goes with it.
  const foe = cast.foe, feet = (t: number): V3 => foe ? foe() : v3(0, lift(t), cast.target.z + shove(t)), hold = .78, floor = cast.target.clone();
  fx.trail((t) => cast.palm('Left', t), .05, release! + .2, .12, CYAN.core, CYAN.main, { length: .3 }); footCircle(fx, CYAN, .02, release! + .1, 1);
  const pose = (t: number, o: THREE.Object3D): void => { const k = ramp(t, raised! - .12, grip!), at = feet(t); o.position.set(at.x, at.y + mix(2.2, .98, k), at.z - mix(1.15, hold, k)); o.rotation.set(mix(-.75, -.06, k), 0, .05 * Math.sin(t * 2.1)); o.scale.setScalar(1.5 * spring((t - raised! + .14) / .35)); };
  const live = (t: number): number => swell(t, raised! - .14, raised! + .06, release! + .3, release! + .62), curl = (t: number): number => ramp(t, grip! - .16, grip! + .06) * (1 - ramp(t, release!, release! + .12)), burn = (t: number): number => ramp(t, release! + .2, release! + .62);
  fx.hand({ tone: 0x1e8cf5, glowTone: 0xd9f6ff, place: pose, show: live, shine: (t) => .55 + .45 * curl(t), burn, curl: (t, f, out) => {
    // The little finger closes first, the thumb last; an open hand is never quite straight.
    const late = f === 4 ? .05 : (3 - f) * .018, c = curl(t - late), wave = .05 * Math.sin(t * 4.2 + f * .9);
    if (f === 4) out.set(mix(.02 + wave, .62, c), mix(.1, .5, c), mix(.12, .55, c)); else out.set(mix(.1 + wave + f * .03, .74 + f * .05, c), mix(.2 + wave, 1.02, c), mix(.12 + wave * .5, .6, c));
  } });
  fx.flat({ look: 'glow', a: CYAN.main, b: CYAN.deep, at: (t) => feet(t).add(v3(0, 1, -hold - .15)), size: 1.15, face: 'camera', order: 4, glow: (t) => .42 * live(t) });
  fx.column({ look: 'swirl', a: CYAN.core, b: CYAN.main, foot: .3, head: .16, place: (t, o) => { pose(t, o); o.translateY(-.34); o.rotateX(Math.PI); o.scale.multiplyScalar(.85); }, glow: (t) => .5 * live(t) });
  fx.flat({ look: 'arcane', a: CYAN.core, b: CYAN.main, at: (t) => feet(t).setY(.02), size: 1, spin: 1.4, reveal: (t) => ramp(t, raised!, grip!), glow: (t) => .9 * swell(t, raised!, grip!, release!, release! + .3) });
  fx.motes(grip!, 30, () => floor.clone().add(v3(fx.between(-.5, .5), fx.between(.05, .3), fx.between(-.5, .5))), CYAN, { over: .8, vel: () => v3(0, fx.between(.6, 1.6), 0), size: .05 }); fx.sparks(grip!, cast.chest.clone().add(v3(0, 0, -.2)), 30, 2.6, CYAN);
  if (!cast.board) { fx.smoke(release!, 20, () => floor.clone().add(v3(fx.between(-.4, .4), .08, fx.between(-.2, .6))), 0x7b8794, { size: .22, cover: .45, vel: () => v3(fx.between(-.6, .6), .3, fx.between(.4, 2.4)), over: .3 }); fx.flash(release!, cast.chest.clone().add(v3(0, .2, -.4)), .8, CYAN); }
  fx.victim = (t) => ({ shift: v3(0, lift(t) * (t > grip! ? 1 : 0), shove(t)) }); fx.hits.push(grip! + .04, release! + .05); fx.lamp((t) => feet(t).add(v3(0, 1.5, -.9)), CYAN.main, (t) => .7 * live(t)); fx.lasts(release! + .65);
  return fx;
}

/** Shizzle: gone in a crackle, and everything he runs through gets it. */
export function shizzle(cast: Cast): Effect {
  const fx = new Effect(cast, 15), { dash, land } = cast.cue as Record<string, number>, far = cast.target.z + 1.4, run = (t: number): number => far * ramp(t, dash!, land! - .1), body = (bone: string) => (t: number): V3 => cast.at(bone, t).add(v3(0, 0, run(t)));
  fx.actor = (t) => ({ shift: v3(0, 0, run(t)) }); footCircle(fx, STORM, 0, dash!, .9); fx.gather(0, dash!, 26, (t) => cast.at('Hips', t), .8, STORM);
  for (const [bone, width, a, b] of [['Chest', .5, STORM.core, STORM.main], ['Hips', .42, ARCANE.core, ARCANE.main], ['LeftHand', .16, 0xffffff, CYAN.main], ['RightHand', .16, 0xffffff, CYAN.main], ['LeftFoot', .2, STORM.core, STORM.main], ['RightFoot', .2, STORM.core, STORM.main], ['Head', .26, ARCANE.core, VIOLET.main]] as const) fx.trail(body(bone), dash!, land!, width, a, b, { look: width > .3 ? 'silk' : 'trail', length: .34, glow: width > .3 ? .95 : 1.3, fade: .4, n: 44 });
  for (let k = 0; k < 6; k++) { const bone = ['Chest', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Head'][k]!, off = fx.way(); fx.bolt((t) => body(bone)(t), (t) => body(bone)(t - .12).addScaledVector(off, .55).setY(Math.max(.03, body(bone)(t).y + off.y * .5)), dash! + k * .05, land! - .05, .1, STORM, { branches: 2, size: .55 }); }
  fx.flat({ look: 'shock', a: STORM.core, b: STORM.main, at: v3(0, .02, 0), size: 1.4, reveal: (t) => easeOut((t - dash!) / .45), glow: (t) => t < dash! ? 0 : 1 - ramp(t, dash! + .1, dash! + .5) }); fx.flash(dash!, v3(0, 1, .1), .9, STORM);
  for (let k = 0; k < 7; k++) { const t = mix(dash! + .06, land! - .14, k / 6), z = run(t); fx.flat({ look: 'cracks', a: STORM.core, b: STORM.main, cover: .6, at: v3(0, .013 + k * .0006, z), size: .5, reveal: (x) => easeOut((x - t) / .12) * 1.1, glow: (x) => x < t ? 0 : .8 * (1 - ramp(x, t + .25, t + .9)) }); }
  let hit = dash!; while (run(hit) < cast.target.z - .15) hit += .005; fx.hits.push(hit); fx.blow(hit, cast.chest.clone(), 1.1, STORM, { sparks: 60 }); for (let k = 0; k < 4; k++) fx.bolt(() => cast.chest.clone(), () => cast.target.clone().add(v3(Math.cos(k * 1.6) * .6, .03, Math.sin(k * 1.6) * .6)), hit + k * .05, hit + .4 + k * .05, .1, STORM, { size: .5, branches: 1 });
  fx.blow(land!, v3(0, .12, far), .9, STORM, { cracks: true, smoke: 14 }); fx.scatter(50, (k) => { const t = mix(dash!, land!, k); return [t, body('Spine')(t).addScaledVector(fx.way(), .35)]; }, STORM, { size: .06 });
  fx.lamp(body('Chest'), STORM.main, (t) => swell(t, dash! - .1, dash!, land!, land! + .3)); return fx;
}

/** On the board he runs square by square, and the game says where: the start, each body he goes through, and the stop. */
export function shizzleStart(cast: Cast): Effect { const fx = new Effect(cast, 18); footCircle(fx, STORM, 0, .3, .9); fx.flat({ look: 'shock', a: STORM.core, b: STORM.main, at: v3(0, .02, 0), size: 1.4, reveal: (t) => easeOut(t / .45), glow: (t) => 1 - ramp(t, .1, .5) }); fx.flash(0, v3(0, 1, .1), .7, STORM); fx.sparks(0, v3(0, .8, 0), 26, 3, STORM); fx.lasts(.65); return fx; }
export function shizzlePass(cast: Cast): Effect { const fx = new Effect(cast, 19), at = v3(0, 1.1, 0); fx.blow(0, at, .95, STORM, { sparks: 60 }); for (let k = 0; k < 4; k++) fx.bolt(() => at.clone(), () => v3(Math.cos(k * 1.6) * .6, .03, Math.sin(k * 1.6) * .6), k * .05, .4 + k * .05, .1, STORM, { size: .5, branches: 1 }); return fx; }
export function shizzleStop(cast: Cast): Effect { const fx = new Effect(cast, 20); fx.blow(0, v3(0, .12, 0), .9, STORM, { cracks: true, smoke: 14 }); return fx; }
export function shizzleWake(cast: Cast, until: () => number): Effect {
  const fx = new Effect(cast, 15), body = (bone: string) => (t: number): V3 => cast.at(bone, Math.min(t, until()));
  for (const [bone, width, a, b] of [['Chest', .5, STORM.core, STORM.main], ['Hips', .42, ARCANE.core, ARCANE.main], ['LeftHand', .16, 0xffffff, CYAN.main], ['RightHand', .16, 0xffffff, CYAN.main], ['LeftFoot', .2, STORM.core, STORM.main], ['RightFoot', .2, STORM.core, STORM.main], ['Head', .26, ARCANE.core, VIOLET.main]] as const) fx.follow((t) => cast.at(bone, t), until, width, a, b, { look: width > .3 ? 'silk' : 'trail', length: .34, glow: width > .3 ? .95 : 1.3 });
  for (let k = 0; k < 5; k++) { // sparks jump from his limbs to where they just were, again and again
    const bone = ['Chest', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'][k]!, off = fx.way(), here = body(bone), behind = (t: number): V3 => { const p = here(t - .14).addScaledVector(off, .5); p.y = Math.max(here(t).y - .6, p.y); return p; };
    fx.ribbon({ look: 'bolt', n: 33, a: STORM.core, b: STORM.main, cover: .4, path: zigzag(here, behind, k * 3.1 + 1, .5, 24), width: () => .1, glow: (t) => t < .04 || t > until() ? 0 : Math.max(0, Math.sin(t * 9 + k * 1.3)) * 1.1 });
  }
  fx.lamp(body('Chest'), STORM.main, (t) => swell(t, 0, .1, until(), until() + .3)); return fx;
}

export const LOGAN: Record<string, { name: string; clip: string; near?: number; make: (cast: Cast) => Effect }> = {
  'arcane-bolt': { name: 'Arcane Bolt', clip: 'Arcane_Bolt', make: arcaneBolt }, 'snowball-effect': { name: 'Snowball Effect', clip: 'Snowball_Effect', make: snowball }, 'mana-blast': { name: 'Mana Blast', clip: 'Mana_Blast', make: manaBlast }, 'mana-barrage': { name: 'Mana Barrage', clip: 'Mana_Barrage', make: manaBarrage }, 'grimoire-cleanse': { name: 'Grimoire Cleanse', clip: 'Grimoire_Cleanse', make: grimoireCleanse },
  spellblock: { name: 'SpellBlock', clip: 'Spellblock', make: spellblock }, 'mana-shield': { name: 'Mana Shield', clip: 'Mana_Shield', make: manaShield }, 'arcane-barrier': { name: 'Arcane Barrier', clip: 'Arcane_Barrier', near: 1.75, make: arcaneBarrier }, counterspell: { name: 'Counterspell', clip: 'Counterspell', make: counterspell }, blink: { name: 'Blink', clip: 'Blink', make: blink },
  preparation: { name: 'Preparation', clip: 'Preparation', make: preparation }, 'arcane-missle': { name: 'Arcane Missile', clip: 'Arcane_Missile', make: arcaneMissile }, 'chain-lightning': { name: 'Chain Lightning', clip: 'Chain_Lightning', make: chainLightning }, 'magic-hand': { name: 'Magic Hand', clip: 'Magic_Hand', make: magicHand }, shizzle: { name: 'Shizzle', clip: 'Shizzle', make: shizzle },
};
