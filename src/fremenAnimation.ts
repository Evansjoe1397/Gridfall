import * as THREE from 'three';
import { OBI_WAN_DANCE_THROUGH_CLIP } from './obiWanDanceThroughAnimation.ts';
import { OBI_WAN_CUT_THEM_LEGS_CLIP, OBI_WAN_DOUBLE_SWING_CLIP, OBI_WAN_LEG_KICK_CLIP, type ObiWanAttackClip } from './obiWanAttackAnimation.ts';
import { OBI_WAN_FLIP_CLIP, OBI_WAN_FLIP_FPS, type ObiWanFlipTiming } from './obiWanFlipAnimation.ts';

/** Fremen: a figure with a rig and clips of his own, built by scripts/troupe/obi. */
export const FREMEN_MODEL = 'models/shinobi-fremen.glb';
/** As tall on the board as the classic model, hood included. */
export const FREMEN_SCALE = 2.312 / 2.256;

/** `hit` is when the blow lands: the cues of scripts/troupe/obi/act.py, in seconds. With a lit saber he leaves the clip at `armedEnd`, before he would hang it back. At `dance` he stands as the dance on the board begins, and goes straight on. */
type FremenAttack = { clip: string; from: number; hit: number; armedEnd?: number; dance?: number; fade?: number; classic: ObiWanAttackClip };
export const FREMEN_ATTACKS = {
  Fremen_Light_The_Saber: { clip: 'Light_The_Saber', from: 0, hit: .84, armedEnd: 1.5, classic: OBI_WAN_LEG_KICK_CLIP },
  // A plain attack while the saber is already burning: the same cut, without the draw.
  Fremen_Saber_Strike: { clip: 'Light_The_Saber', from: .5, hit: .84, armedEnd: 1.5, classic: OBI_WAN_DOUBLE_SWING_CLIP },
  Fremen_Dance_Through: { clip: 'Dance_Through', from: 0, hit: .84, dance: 1.5, classic: OBI_WAN_LEG_KICK_CLIP },
  // The saber is in his hand already: he only sinks into the stance.
  Fremen_Dance_Through_Saber: { clip: 'Dance_Through', from: .3, hit: .84, armedEnd: 1.92, dance: 1.5, fade: .16, classic: OBI_WAN_LEG_KICK_CLIP },
  Fremen_Force_Disarm: { clip: 'Force_Disarm', from: 0, hit: .72, classic: OBI_WAN_LEG_KICK_CLIP },
  Fremen_Cut_Them_Legs: { clip: 'Cut_Them_Legs', from: 0, hit: .48, classic: OBI_WAN_CUT_THEM_LEGS_CLIP },
  Fremen_Hello_There: { clip: 'Hello_There', from: .24, hit: 1.14, armedEnd: 1.5, classic: OBI_WAN_LEG_KICK_CLIP },
  Fremen_Kick: { clip: 'Kick', from: 0, hit: .46, classic: OBI_WAN_LEG_KICK_CLIP },
} satisfies Record<string, FremenAttack>;
export type FremenAttackClip = keyof typeof FREMEN_ATTACKS;
const CARD_ATTACK: Record<string, FremenAttackClip> = {
  'light-the-saber': 'Fremen_Light_The_Saber', 'dance-through': 'Fremen_Dance_Through', 'force-disarm': 'Fremen_Force_Disarm',
  'cut-them-legs': 'Fremen_Cut_Them_Legs', 'hello-there': 'Fremen_Hello_There',
};
export const fremenAttackClip = (lightsaberBuff: boolean | undefined, cardId?: string): FremenAttackClip =>
  lightsaberBuff && cardId === 'dance-through' ? 'Fremen_Dance_Through_Saber' : CARD_ATTACK[cardId ?? ''] ?? (lightsaberBuff ? 'Fremen_Saber_Strike' : 'Fremen_Kick');
export const fremenAttack = (clip: string): FremenAttack | undefined => FREMEN_ATTACKS[clip as FremenAttackClip];

/** Cards that need no target, and a blow taken. */
export const FREMEN_GESTURES: Record<string, { clip: string; armedEnd?: number }> = {
  block: { clip: 'Block' },
  'flurry-defensive-strikes': { clip: 'Flurry' },
  calmness: { clip: 'Calmness' },
  'not-a-shinobi': { clip: 'Not_A_Shinobi' },
  'higround-advantage': { clip: 'Higround_Advantage', armedEnd: 1.5 },
  swiftform: { clip: 'Swiftform' },
  'mind-tricks': { clip: 'Mind_Tricks' },
  hit: { clip: 'Hit' },
};
/** He holds the Force at `hold` while the target is chosen, and is free again at `done`. */
export const FREMEN_POWERS = {
  throw: { clip: 'Force_Throw', hold: .46, done: 1.14 },
  pull: { clip: 'Force_Pull', hold: .52, done: 1.18 },
};
/** Double Jump in frames of the board's flip clock, and a little slower than authored. */
export const FREMEN_FLIP: ObiWanFlipTiming = {
  takeoff: .24 * OBI_WAN_FLIP_FPS, split: .66 * OBI_WAN_FLIP_FPS, landing: 1.12 * OBI_WAN_FLIP_FPS, end: 1.9 * OBI_WAN_FLIP_FPS, slow: 1.2,
};
/** Seconds to sink into the dance from any other pose, and to stand up after the last step. */
export const FREMEN_DANCE_FADE = { sink: .16, rise: .4 };
/** When a clip lights its own blade, in seconds: on, off. */
const BLADE: Record<string, readonly [number, number]> = { Light_The_Saber: [.44, 1.84], Dance_Through: [.4, 1.96], Hello_There: [1.02, 1.72], Higround_Advantage: [.44, 1.74] };
const BLADE_LENGTH = 1.02, BLADE_ROOT = .142;

/** Backward speed of a planted foot, before scaling (`speed` in the cues). */
export const FREMEN_STANCE_SPEED = { Walk: 1.117, Running: 5.679 };
const AMBIENT = ['Idle_Hood', 'Idle_Kata'];
const AMBIENT_WAIT_SECONDS = 16;
const loops = new Set(['Idle', 'Idle_Saber', 'Walk', 'Walk_Saber', 'Running', 'Running_Saber']);
export const FREMEN_CLIPS = [...new Set([...loops, ...AMBIENT, 'Dead', 'Dance_Step', 'Double_Jump', ...Object.values(FREMEN_ATTACKS).map(attack => attack.clip),
  ...Object.values(FREMEN_GESTURES).map(gesture => gesture.clip), ...Object.values(FREMEN_POWERS).map(power => power.clip)])];

type Slots = { actions: Record<string, THREE.AnimationAction>; current: string };

/** His clips and his saber. The board drives him through the same state as the classic Obi Wan. */
export class FremenRig {
  readonly actions: Record<string, THREE.AnimationAction> = {};
  readonly blade: THREE.Mesh;
  readonly light: THREE.PointLight;
  /** The Lightsaber status: the blade then stays lit in his hand between cards. */
  armed = false;
  power = FREMEN_POWERS.throw;
  /** The gesture that is playing, by clip name. It never delays a step or a spell. */
  performing?: { clip: string; armedEnd?: number };
  private readonly saber: THREE.Object3D;
  private waited = 0;
  private ambient = 0;

  constructor(model: THREE.Object3D, mixer: THREE.AnimationMixer, clips: THREE.AnimationClip[], bladeMaterial: (length: number) => THREE.Material, color: number) {
    for (const name of FREMEN_CLIPS) {
      const clip = clips.find(candidate => candidate.name === name);
      if (!clip) throw new Error(`Fremen is missing ${name}.`);
      const action = this.actions[name] = mixer.clipAction(clip);
      if (loops.has(name)) continue;
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    for (const [name, attack] of Object.entries(FREMEN_ATTACKS)) this.actions[name] = this.actions[attack.clip];
    this.actions[OBI_WAN_DANCE_THROUGH_CLIP] = this.actions.Dance_Step;
    this.actions[OBI_WAN_FLIP_CLIP] = this.actions.Double_Jump;
    this.actions.Power = this.actions[this.power.clip];

    const saber = model.getObjectByName('Saber');
    if (!saber) throw new Error('Fremen is missing his Saber bone.');
    this.saber = saber;
    const profile = [[.0001, 0], [.021, 0], [.021, .95], [.017, .99], [.008, 1.012], [.0001, BLADE_LENGTH]].map(([x, y]) => new THREE.Vector2(x, y));
    this.blade = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), bladeMaterial(BLADE_LENGTH));
    this.blade.name = 'FremenSaberBlade';
    this.blade.position.y = BLADE_ROOT;
    this.blade.frustumCulled = false;
    this.blade.visible = false;
    this.light = new THREE.PointLight(color, 0, 3.2, 2);
    this.light.name = 'FremenSaberLight';
    this.light.castShadow = false;
    this.light.position.y = BLADE_ROOT + BLADE_LENGTH * .5;
    saber.add(this.blade, this.light);
  }

  get rest() { return this.armed ? 'Idle_Saber' : 'Idle'; }
  gait(squares: number, fastRun = false) {
    return `${!fastRun && squares <= 1 ? 'Walk' : 'Running'}${this.armed ? '_Saber' : ''}`;
  }
  /** The moment in a gait clip that keeps his feet planted after this much travel. */
  gaitTime(clip: string, distance: number, bodyScale = 1) {
    const speed = FREMEN_STANCE_SPEED[clip.startsWith('Walk') ? 'Walk' : 'Running'];
    return distance / (speed * FREMEN_SCALE * bodyScale) % this.actions[clip].getClip().duration;
  }
  preparePower(state: Slots, pull: boolean) {
    this.stir();
    this.power = pull ? FREMEN_POWERS.pull : FREMEN_POWERS.throw;
    const playing = state.actions.Power, next = this.actions[this.power.clip];
    if (state.current === 'Power' && playing !== next) state.current = playing.getClip().name;
    state.actions.Power = next;
  }
  /** True when he has stood long enough to do something else for a moment. */
  nextAmbient(seconds: number) {
    this.waited += seconds;
    if (this.armed || this.waited < AMBIENT_WAIT_SECONDS) return undefined;
    this.waited = 0;
    return AMBIENT[this.ambient++ % AMBIENT.length];
  }
  stir() { this.waited = 0; this.performing = undefined; }

  /** `progress` is how far the Lightsaber status has drawn the blade; four cards light it themselves. */
  showBlade(state: Slots, progress: number) {
    const action = state.actions[state.current], cue = BLADE[action?.getClip().name ?? ''];
    const lit = cue ? THREE.MathUtils.clamp((action.time - cue[0]) / .16, 0, 1) * (progress > 0 ? 1 : 1 - THREE.MathUtils.clamp((action.time - cue[1] + .14) / .14, 0, 1)) : 0;
    const reveal = Math.max(progress, lit);
    // The clips shrink the hilt in his hand to nothing while the one on his belt is shown.
    const held = this.saber.scale.y > .5;
    this.blade.visible = held && reveal > 0;
    const uniform = (this.blade.material as THREE.Material).userData.reveal as { value: number } | undefined;
    if (uniform) uniform.value = reveal;
    this.light.intensity = this.blade.visible ? 5.2 * reveal : 0;
  }
}
