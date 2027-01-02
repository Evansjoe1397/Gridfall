import * as THREE from 'three';
import { Track, makeCast } from '../../src/spellEffects/track.ts';
import { shade, v3, type Effect, type V3 } from '../../src/spellEffects/kit.ts';
import { LOGAN } from '../../src/spellEffects/logan.ts';
import { JOHN } from '../../src/spellEffects/pope.ts';
import { OBI } from '../../src/spellEffects/fremen.ts';

export type Who = 'logan' | 'john' | 'spirit' | 'obi';
export interface Model { root: THREE.Object3D; clips: THREE.AnimationClip[]; cues: Readonly<Record<string, Readonly<Record<string, unknown>>>> }
export interface Spell { who: Who; id: string; name: string; clip: string; make: (cast: import('../../src/spellEffects/kit.ts').Cast) => Effect; near?: number }

export const SPELLS: Spell[] = [
  ...Object.entries(LOGAN).map(([id, s]) => ({ who: 'logan' as const, id, ...s })),
  ...Object.entries(JOHN).map(([id, s]) => ({ who: 'john' as const, id, ...s })),
  ...Object.entries(OBI).map(([id, s]) => ({ who: 'obi' as const, id, ...s })),
];
const TARGET: Record<Who, Who> = { logan: 'obi', john: 'logan', spirit: 'logan', obi: 'john' };

class Actor {
  readonly holder = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly tracks = new Map<string, Track>();
  constructor(readonly model: Model) { this.holder.add(model.root); this.mixer = new THREE.AnimationMixer(model.root); this.holder.visible = false; model.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; }); }
  clip(name: string): THREE.AnimationClip { const clip = this.model.clips.find((c) => c.name === name); if (!clip) throw new Error(`No clip ${name}`); return clip; }
  track(name: string): Track { let t = this.tracks.get(name); if (!t) { t = new Track(this.model.root, this.clip(name)); this.tracks.set(name, t); } return t; }
  /** Shows exactly one moment of a clip, or a mix of two. */
  pose(name: string, time: number, loop: boolean, over?: readonly [string, number, number]): void {
    for (const action of this.actions.values()) { action.enabled = false; action.weight = 0; }
    const set = (clipName: string, t: number, weight: number, repeat: boolean): void => {
      const clip = this.clip(clipName); let action = this.actions.get(clipName); if (!action) { action = this.mixer.clipAction(clip); this.actions.set(clipName, action); action.play(); }
      action.enabled = true; action.paused = false; action.weight = weight; action.time = repeat ? t % clip.duration : Math.max(0, Math.min(clip.duration - 1e-4, t));
    };
    set(name, time, over ? 1 - over[2] : 1, loop); if (over) set(over[0], over[1], over[2], false);
    this.mixer.update(0);
  }
}

/** A small stage that plays one spell between two fighters. Used by the review page and by the contact sheets. */
export class Theatre {
  readonly scene = new THREE.Scene();
  distance = 3.6;
  effect: Effect | null = null; spell: Spell | null = null;
  /** A clip shown by itself, without an effect or a target. */
  private alone: { who: Who; clip: string } | null = null;
  form: 'john' | 'spirit' = 'john';
  private readonly actors: Partial<Record<Who, Actor>> = {};
  private readonly lamp = new THREE.PointLight(0xffffff, 0, 7, 1.6);
  constructor(models: Partial<Record<Who, Model>>) {
    for (const [who, model] of Object.entries(models) as [Who, Model][]) { const actor = this.actors[who] = new Actor(model); this.scene.add(actor.holder); }
    this.scene.background = new THREE.Color(0x12161c);
    const key = new THREE.DirectionalLight(0xfff1dc, 2.8); key.position.set(4, 8, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .02; Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 }); this.scene.add(new THREE.HemisphereLight(0xbde8dc, 0x07100e, 1.6), key, this.lamp, floor());
  }
  has(who: Who): boolean { return !!this.actors[who]; }
  /** Starts a spell; with `bare` the clip alone is shown. */
  play(spell: Spell): void {
    this.stop(); this.spell = spell; const who = this.body(spell), actor = this.actors[who]!, clip = actor.clip(spell.clip), cue = actor.model.cues[spell.clip] as Record<string, number>;
    this.distance = spell.near ?? 3.6;
    this.effect = spell.make(makeCast(actor.track(spell.clip), clip.duration, cue, this.distance, who === 'spirit')); this.scene.add(this.effect.group);
  }
  solo(who: Who, clip: string): void { this.stop(); this.alone = { who, clip }; }
  /** How long the current spell or clip lasts. */
  get length(): number { const { alone, effect, spell } = this; if (alone) return this.actors[alone.who]!.clip(alone.clip).duration; return effect && spell ? Math.max(effect.end, this.actors[this.body(spell)]!.clip(spell.clip).duration) : 0; }
  private body(spell: Spell): Who { return spell.who === 'john' && this.form === 'spirit' && spell.id !== 'fear-the-justice' || spell.id === 'inner-peace' ? 'spirit' : spell.who; }
  stop(): void { this.effect?.dispose(); this.effect = null; this.alone = null; this.lamp.intensity = 0; for (const actor of Object.values(this.actors)) actor.holder.visible = false; }
  /** Draws the whole scene as it is at a moment; any moment, in any order. Returns false when the spell is over. */
  seek(time: number, effects = true): boolean {
    if (this.alone) { const { who, clip } = this.alone, actor = this.actors[who]!; actor.pose(clip, time, !!(actor.model.cues[clip] as { loop?: boolean }).loop); actor.holder.visible = true; actor.holder.position.set(0, 0, 0); actor.holder.rotation.set(0, 0, 0); return time < this.length; }
    const { effect, spell } = this; if (!effect || !spell) return false;
    for (const actor of Object.values(this.actors)) actor.holder.visible = false;
    const state = effects ? effect.actor?.(time) ?? {} : {}, who = (state.form as Who | undefined) ?? this.body(spell), actor = this.actors[who] ?? this.actors[spell.who]!, clip = actor.clip(spell.clip);
    const back = Math.max(0, Math.min(1, (time - clip.duration + .2) / .2));
    actor.pose(spell.clip, time, false, back > 0 ? ['Idle', Math.max(0, time - clip.duration), back] : undefined);
    actor.holder.visible = !state.hidden; actor.holder.position.copy(state.shift ?? v3()); actor.holder.rotation.set(0, 0, 0);
    const foe = this.actors[TARGET[spell.who]];
    if (foe) {
      const hurt = effects ? effect.victim?.(time) ?? {} : {}, hit = [...effect.hits].reverse().find((t) => time >= t), since = hit === undefined ? 9 : time - hit, length = foe.clip('Hit').duration, k = Math.min(1, since / .05) * Math.max(0, Math.min(1, (length - since) / .25));
      foe.pose('Idle', time + .7, true, k > 0 ? ['Hit', since + .05, k] : undefined);
      foe.holder.visible = !hurt.hidden; foe.holder.position.set(0, 0, this.distance).add(hurt.shift ?? v3()); foe.holder.rotation.y = Math.PI;
    }
    effect.group.visible = effects; const alive = effect.update(time);
    let best = 0; this.lamp.intensity = 0; const spot: V3 = v3();
    if (effects) for (const lamp of effect.lamps) { const p = lamp.power(time); if (p > best) { best = p; spot.copy(typeof lamp.at === 'function' ? lamp.at(time) : lamp.at); this.lamp.color.copy(shade(lamp.tone)); } }
    this.lamp.intensity = best * 9; this.lamp.position.copy(spot).add(v3(0, .15, 0));
    return alive;
  }
}

/** Dark flagstones, about as bright as the board. */
function floor(): THREE.Mesh {
  const n = 512, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i % 128, w = j % 128, d = Math.min(u, 127 - u, w, 127 - w), id = (i >> 7) * 7 + (j >> 7) * 13, grain = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1, tone = (d < 2 ? 24 : d < 4 ? 68 : 52 + (id * 37 % 11)) + grain * 7;
    data.set([tone * .96, tone * 1.02, tone * 1.08, 255], (j * n + i) * 4);
  }
  const map = new THREE.DataTexture(data, n, n); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(4, 4); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(19.2, 19.2), new THREE.MeshStandardMaterial({ map, roughness: .85 })); mesh.rotation.x = -Math.PI / 2; mesh.receiveShadow = true; return mesh;
}
