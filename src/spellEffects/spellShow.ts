import * as THREE from 'three';
import { canAdvanceClip } from '../animation-playback.ts';
import { FREMEN_CUES, LOGAN_CUES, POPE_CUES, type Cues } from './cues.ts';
import { OBI } from './fremen.ts';
import { clamp01, Effect, shade, v3, type Cast, type V3 } from './kit.ts';
import { clouds, shapes } from './atlas.ts';
import { hand } from './hand.ts';
import { LOGAN } from './logan.ts';
import { JOHN } from './pope.ts';
import { Track, makeCast } from './track.ts';

/**
 * The spell effects on the board. Each one belongs to a clip of Long Hat Logan, The Pope or Fremen and keeps to that
 * clip's clock, so a held pose holds its light too. Rules and the moment of Damage do not depend on any of this.
 */
export type SpellLook = 'comet' | 'pope' | 'fremen';
type Spells = Record<string, { clip: string; make: (cast: Cast) => Effect }>;
const LOOKS: Record<SpellLook, { spells: Spells; cues: Record<string, Cues> }> = { comet: { spells: LOGAN, cues: LOGAN_CUES }, pope: { spells: JOHN, cues: POPE_CUES }, fremen: { spells: OBI, cues: FREMEN_CUES } };

/** What an effect needs to know about a figure: the one on the board, and the untouched one its clips were made for. */
export interface SpellRig { look: SpellLook; model: THREE.Object3D; source: THREE.Object3D; clips: readonly THREE.AnimationClip[]; tint?: number }
/** One square, in metres of the board. */
const SQUARE = 1.92;
/** Damage never waits longer than this for a picture. */
const LATEST_MS = 6000;

const tracks = new WeakMap<THREE.AnimationClip, Track>();
function trackOf(rig: SpellRig, clip: THREE.AnimationClip): Track { let track = tracks.get(clip); if (!track) { track = new Track(rig.source, clip); tracks.set(clip, track); } return track; }
/** Gets a figure ready for its first spell, a few milliseconds at a time: reads its clips, paints the textures and shapes the big hand of Magic Hand. */
export function prepareSpells(rig: SpellRig): () => boolean {
  const clips = Object.values(LOOKS[rig.look].spells).map((spell) => rig.clips.find((clip) => clip.name === spell.clip)).filter((clip) => clip !== undefined);
  const rest = [shapes, clouds, ...(rig.look === 'comet' ? [hand] : [])];
  return () => { const clip = clips.pop(); if (clip) trackOf(rig, clip); else for (let i = 0; i < 4 && rest.length; i++) if (!rest[0]!.step()) rest.shift(); return clips.length > 0 || rest.length > 0; };
}
export const spellOfClip = (look: SpellLook, clip: string): string | undefined => Object.entries(LOOKS[look].spells).find(([, spell]) => spell.clip === clip)?.[0];

export interface ShowOptions {
  /** Board positions: the target's feet, where the target is at the moment, and where the caster comes out again. */
  target?: THREE.Vector3; foe?: () => THREE.Vector3 | undefined; away?: THREE.Vector3;
  bonus?: boolean; burns?: boolean; cue?: Record<string, number | readonly [number, number]>;
  /** Called once for every blow the game shows Damage for. */
  onBeat?: (index: number, last: boolean) => void;
  /** Held poses wait with him; everything else plays on. Before \`until\` a broken-off spell simply goes out. */
  holds?: { until: number };
  /** The caster's body rises with the effect. */
  lifts?: boolean;
}

export interface Show { readonly effect: Effect; readonly alive: boolean; readonly blocking: boolean; readonly time: number; update(now: number): boolean; dispose(): void }

/** A frame of reference: the caster's feet, the way to the target, and his scale. */
class Place {
  private readonly back = new THREE.Quaternion();
  constructor(readonly position: THREE.Vector3, readonly yaw: number, readonly scale: number) { this.back.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw); }
  inside(point: THREE.Vector3): V3 { return point.clone().sub(this.position).applyQuaternion(this.back).divideScalar(this.scale); }
  outside(point: V3): THREE.Vector3 { return point.clone().multiplyScalar(this.scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(this.position); }
  seat(group: THREE.Object3D): void { group.position.copy(this.position); group.rotation.set(0, this.yaw, 0); group.scale.setScalar(this.scale); }
}

class SpellShow implements Show {
  alive = true;
  time: number;
  private clock: number;
  private last?: number;
  private held = 0;
  private following: boolean;
  private readonly bornAt = performance.now();
  private beat = 0;
  private lastBeatAt = -Infinity;
  private readonly beats: readonly number[];
  constructor(readonly effect: Effect, private readonly pace: (() => number | undefined) | undefined, start: number, private readonly o: ShowOptions, private readonly body?: THREE.Object3D) {
    this.time = this.clock = start; this.following = pace !== undefined; this.beats = o.onBeat ? effect.beats ?? [effect.hits[0] ?? effect.cast.cue.release ?? 0] : [];
    effect.group.traverse((part) => { part.raycast = () => undefined; }); effect.group.userData.characterEffect = true;
  }
  get blocking(): boolean { return this.alive && this.beats.length > 0 && (this.beat < this.beats.length || performance.now() - this.lastBeatAt < 450); }
  update(now: number): boolean {
    if (!this.alive) return false;
    const passed = Math.min(.25, Math.max(0, (now - (this.last ?? now)) / 1000)); this.last = now; this.clock += passed;
    let shown = this.time;
    if (this.following) {
      const t = this.pace!();
      // A clip that starts again, or stops, belongs to something else now.
      if (t === undefined || t < this.time - .3) { this.following = false; if (this.o.holds && this.time < this.o.holds.until) { this.dispose(); return false; } }
      else { this.held = t > this.time + 1e-4 ? 0 : this.held + passed; this.time = Math.max(this.time, t); }
    }
    if (!this.following) { this.time += passed; this.held = 0; }
    // While he holds still the sparks drift to and fro instead of hanging in the air.
    shown = this.time - .05 * (1 - Math.cos(this.held * 2.4)) / 2 * clamp01(this.held * 2);
    while (this.beat < this.beats.length && (this.time >= this.beats[this.beat]! || now - this.bornAt > LATEST_MS)) { const index = this.beat++; this.lastBeatAt = now; this.o.onBeat!(index, this.beat === this.beats.length); if (!this.alive) return false; }
    const going = this.effect.update(shown, this.clock);
    if (this.body) this.body.position.y = (this.effect.actor?.(shown).shift?.y ?? 0) * this.body.scale.y;
    if (!going && !(this.following && this.held > 0)) this.dispose();
    return this.alive;
  }
  dispose(): void { if (!this.alive) return; this.alive = false; if (this.body) this.body.position.y = 0; this.effect.dispose(); }
}

/** Where he stands and looks: towards the target, or straight ahead. */
function placeOf(rig: SpellRig, target?: THREE.Vector3): Place {
  rig.model.updateWorldMatrix(true, false);
  const position = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(); rig.model.matrixWorld.decompose(position, turn, size);
  const ahead = target ? target.clone().sub(position).setY(0) : v3(), facing = ahead.lengthSq() > .01 ? ahead : v3(0, 0, 1).applyQuaternion(turn); return new Place(position, Math.atan2(facing.x, facing.z), size.x || 1);
}
/** Where a hand is, on the board, at the moment the spell of this clip leaves it. */
export function leavingPoint(rig: SpellRig, clipName: string, side: 'Left' | 'Right', target: THREE.Vector3): THREE.Vector3 {
  const place = placeOf(rig, target), clip = rig.clips.find((candidate) => candidate.name === clipName), cue = LOOKS[rig.look].cues[clipName]; if (!clip || !cue) return place.outside(v3(0, 1.3, .3));
  return place.outside(makeCast(trackOf(rig, clip), clip.duration, cue, 1).palm(side, cue.release ?? 0));
}

/** The show for the clip that \`action\` plays, or undefined if that clip has none. Without \`pace\` it runs by itself from \`from\`. */
export function castShow(rig: SpellRig, clipName: string, pace: (() => number | undefined) | undefined, from: number, o: ShowOptions): Show | undefined {
  const id = spellOfClip(rig.look, clipName), clip = rig.clips.find((candidate) => candidate.name === clipName); if (!id || !clip) return undefined;
  const place = placeOf(rig, o.target), to = o.target ? place.inside(o.target) : v3(0, 0, SQUARE / place.scale), distance = Math.max(.9, Math.hypot(to.x, to.z)), base = makeCast(trackOf(rig, clip), clip.duration, { ...LOOKS[rig.look].cues[clipName], ...o.cue } as Cues, distance, false, rig.tint), foe = o.foe;
  let seen = v3(0, to.y, distance);
  const cast: Cast = { ...base, target: v3(0, to.y, distance), chest: v3(0, to.y + 1.22, distance), board: true, bonus: o.bonus ?? false, burns: o.burns ?? false, away: o.away && place.inside(o.away), foe: foe && ((): V3 => { const at = foe(); if (at) seen = place.inside(at); return seen.clone(); }) };
  const effect = LOOKS[rig.look].spells[id]!.make(cast); place.seat(effect.group);
  return new SpellShow(effect, pace, from, o, o.lifts ? rig.model : undefined);
}
/** Follows an action for as long as this run of it lasts. */
export function paceOf(action: THREE.AnimationAction, holds = false): () => number | undefined {
  const length = action.getClip().duration;
  return () => action.time < length - 2e-3 && (canAdvanceClip(action) || holds && action.paused && action.isScheduled() && action.getEffectiveWeight() > 0) ? action.time : undefined;
}

export interface MomentOptions { target?: THREE.Vector3; route?: readonly THREE.Vector3[]; index?: number; count?: number; scale?: number; tint?: number; delayMs?: number }
/** Something that happens at a place rather than in a hand: a landing, a leap of lightning, the Guardian's arrival. */
class Moment implements Show {
  alive = true; time = 0;
  private startsAt?: number;
  readonly blocking = false;
  constructor(readonly effect: Effect, private readonly delay: number) { effect.group.visible = false; effect.group.userData.characterEffect = true; effect.group.traverse((part) => { part.raycast = () => undefined; }); }
  update(now: number): boolean {
    if (!this.alive) return false; this.startsAt ??= now + this.delay; if (now < this.startsAt) return true;
    this.effect.group.visible = true; this.time = (now - this.startsAt) / 1000; if (!this.effect.update(this.time)) this.dispose(); return this.alive;
  }
  dispose(): void { if (this.alive) { this.alive = false; this.effect.dispose(); } }
}
const nowhere = (): never => { throw new Error('This effect has no clip.'); };
export function momentShow(make: (cast: Cast) => Effect, at: THREE.Vector3, yaw = 0, o: MomentOptions = {}): Show {
  const place = new Place(at.clone(), yaw, o.scale ?? 1.03), target = o.target ? place.inside(o.target) : v3(), effect = make({ target, chest: target.clone().add(v3(0, 1.22, 0)), cue: { index: o.index ?? 0 }, seconds: .1, at: nowhere, turn: nowhere, palm: nowhere, tint: o.tint ?? 0x4aa8ff, board: true, count: o.count, route: o.route?.map((point) => place.inside(point)) });
  place.seat(effect.group); return new Moment(effect, o.delayMs ?? 0);
}

/** One of everything the effects are drawn with. Shown once before a match, it keeps the first spell from stopping the picture; it is never disposed. */
export function spellWarmup(): THREE.Object3D {
  const at = v3(), up = v3(0, 1, 0), fx = new Effect({ target: at, chest: at, cue: {}, seconds: 1, at: nowhere, turn: nowhere, palm: nowhere, tint: 0xffffff }), place = (): void => undefined, one = (): number => 1;
  fx.grain({ born: -1, life: 9, pos: v3(), size: .1, tone: 0xffffff }); fx.ribbon({ look: 'trail', a: 0xffffff, b: 0xffffff, path: (u) => v3(u, 0, 0), width: one, glow: one }); fx.sweep({ root: () => v3(), tip: () => v3(0, 1, 0), from: -1, to: 9, length: .1, a: 0xffffff, b: 0xffffff });
  fx.flat({ look: 'arcane', a: 0xffffff, b: 0xffffff, at, size: 1, glow: one }); fx.body({ look: 'shell', a: 0xffffff, b: 0xffffff, place, glow: one }); fx.column({ look: 'rays', a: 0xffffff, b: 0xffffff, place, glow: one });
  fx.solid({ geometry: new THREE.BoxGeometry(.1, .1, .1), place, show: one }); fx.hand({ tone: 0xffffff, glowTone: 0xffffff, place, show: one, shine: one, burn: () => 0, curl: () => undefined }); fx.pieces(1, () => ({ born: -1, life: 9, pos: v3(), axis: up }), { tone: 0xffffff });
  fx.update(.5); fx.group.name = 'SpellEffectWarmup'; return fx.group;
}

/** Light behind a body that the game itself moves: where its bones were is written down frame by frame. */
class Wake implements Show {
  alive = true; time = 0;
  readonly blocking = false; readonly effect: Effect;
  private readonly bones: { name: string; bone: THREE.Object3D }[];
  private readonly rows: { t: number; at: Float32Array }[] = [];
  private startedAt?: number;
  private stopped = Infinity;
  constructor(model: THREE.Object3D, names: readonly string[], make: (cast: Cast, until: () => number) => Effect, private readonly moving: () => boolean) {
    this.bones = names.map((name) => ({ name, bone: model.getObjectByName(name) })).filter((entry): entry is { name: string; bone: THREE.Object3D } => entry.bone !== undefined);
    this.effect = make({ target: v3(0, 0, 1e6), chest: v3(0, 0, 1e6), cue: {}, seconds: .1, at: (bone, t) => this.at(bone, t), turn: nowhere, palm: nowhere, tint: 0xffffff, board: true }, () => this.stopped);
    this.effect.group.userData.characterEffect = true; this.effect.group.traverse((part) => { part.raycast = () => undefined; }); this.write(0);
  }
  private write(t: number): void { const at = new Float32Array(this.bones.length * 3), p = new THREE.Vector3(); this.bones.forEach(({ bone }, i) => { bone.updateWorldMatrix(true, false); p.setFromMatrixPosition(bone.matrixWorld).toArray(at, i * 3); }); this.rows.push({ t, at }); while (this.rows.length > 2 && this.rows[1]!.t < t - .7) this.rows.shift(); }
  private at(bone: string, t: number): V3 {
    const i = this.bones.findIndex((entry) => entry.name === bone) * 3, { rows } = this; if (i < 0) return v3(0, -50, 0); let b = rows.length - 1; while (b > 0 && rows[b - 1]!.t > t) b--; const to = rows[b]!, from = rows[Math.max(0, b - 1)]!, k = to.t > from.t ? clamp01((t - from.t) / (to.t - from.t)) : 1;
    return v3().fromArray(from.at, i).lerp(v3().fromArray(to.at, i), k);
  }
  update(now: number): boolean {
    if (!this.alive) return false; this.startedAt ??= now; this.time = (now - this.startedAt) / 1000;
    if (this.stopped === Infinity) { if (this.time > 0) this.write(this.time); if (!this.moving()) this.stopped = this.time; }
    this.effect.update(this.time); if (this.time > this.stopped + .35) this.dispose(); return this.alive;
  }
  dispose(): void { if (this.alive) { this.alive = false; this.effect.dispose(); } }
}
export const wakeShow = (...args: ConstructorParameters<typeof Wake>): Show => new Wake(...args);

/** Everything that is playing, and the one light they share. */
export class SpellStage {
  /** The earlier effects of these looks still keep time for the game, but out of sight. */
  readonly offstage = new THREE.Scene();
  private readonly lamp = new THREE.PointLight(0xffffff, 0, 7, 1.6);
  private readonly shows: Show[] = [];
  constructor(private readonly scene: THREE.Scene) { this.lamp.name = 'SpellLamp'; this.lamp.visible = false; scene.add(this.lamp); }
  add<T extends Show | undefined>(show: T): T { if (show) { this.shows.push(show); this.scene.add(show.effect.group); } return show; }
  get blocking(): boolean { return this.shows.some((show) => show.blocking); }
  get size(): number { return this.shows.length; }
  update(now: number): void {
    let best = 0; const spot = v3();
    for (let i = this.shows.length - 1; i >= 0; i--) {
      const show = this.shows[i]; if (!show) continue; // a blow may have ended the match
      if (!show.update(now)) { const at = this.shows.indexOf(show); if (at >= 0) this.shows.splice(at, 1); continue; }
      if (show.effect.group.visible) for (const lamp of show.effect.lamps) { const power = lamp.power(show.time); if (power <= best) continue; best = power; spot.copy(typeof lamp.at === 'function' ? lamp.at(show.time) : lamp.at).add(v3(0, .15, 0)).applyMatrix4(show.effect.group.matrix.compose(show.effect.group.position, show.effect.group.quaternion, show.effect.group.scale)); this.lamp.color.copy(shade(lamp.tone)); }
    }
    this.lamp.visible = best > .01; this.lamp.intensity = best * 9; if (this.lamp.visible) this.lamp.position.copy(spot);
  }
  clear(): void { for (const show of this.shows.splice(0)) show.dispose(); this.lamp.visible = false; }
}
