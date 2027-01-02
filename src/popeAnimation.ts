import * as THREE from 'three';
import type { JohnAnimationName, JohnAttackAnimationName } from './johnChristLocomotion.ts';

/** The Pope: a figure with a rig and clips of his own, built by scripts/troupe/john. Spirit Form stays the shared model. */
export const POPE_MODEL = 'models/john-christ-pope.glb';
/** As tall on the board as the classic model, mitre included. */
export const POPE_SCALE = 2.5 / 2.491;

/** Two slots beside the classic ones: a card without an attack, and what he does while he waits. */
export type JohnClipSlot = JohnAnimationName | 'Gesture' | 'Ambient';
type Actions = Record<JohnClipSlot, THREE.AnimationAction>;
type Slots = { actions: Actions; current: JohnClipSlot };

/** `release` is when the effect starts: the cues of scripts/troupe/john/act.py, in seconds. A beam is held at `hold` and let go at `recover`. */
export type PopeAttack = { clip: string; release: number; hold: number; recover: number; palm?: boolean };
const strike = (clip: string, release: number): PopeAttack => ({ clip, release, hold: Infinity, recover: Infinity });
export const POPE_ATTACKS: Record<string, PopeAttack> = {
  'blessed-light': { clip: 'Blessed_Light', release: .46, hold: .74, recover: 1.05, palm: true },
  'blessed-might': { clip: 'Blessed_Might', release: .70, hold: .86, recover: 1.14 },
  cleanse: strike('Cleanse', .74),
  repent: strike('Repent', .96),
  enforce: strike('Enforce', .52),
  'mind-blast': strike('Mind_Blast', .68),
};
const SLOT_ATTACK: Record<JohnAttackAnimationName, string> = { Attack: 'enforce', Cleanse: 'cleanse', MindBlast: 'mind-blast', BlessedBeam: 'blessed-light' };
export const popeAttack = (slot: JohnAttackAnimationName, cardId?: string) => POPE_ATTACKS[cardId ?? ''] ?? POPE_ATTACKS[SLOT_ATTACK[slot]];

/** Cards that need no target, and where in the clip to start so that it meets the effect. */
export const POPE_GESTURES: Record<string, { clip: string; from: number }> = {
  'blessed-block': { clip: 'Blessed_Block', from: 0 },
  'feed-the-spirit': { clip: 'Feed_The_Spirit', from: 0 },
  thorns: { clip: 'Thorns', from: 0 },
  'blessed-swiftness': { clip: 'Blessed_Swiftness', from: 0 },
  // He has risen off the ground by the time the light takes him.
  resurrection: { clip: 'Resurrection', from: 1.06 },
  'fear-the-justice': { clip: 'Fear_The_Justice', from: .40 },
  'spirit-guardian': { clip: 'Spirit_Guardian', from: 0 },
};
/** Receiving a Blessing. Prayer and Faith come from his perks and have clips of their own; the rest he signs. */
export const POPE_BLESSINGS: Record<string, { clip: string; from: number; release: number; end: number }> = {
  'blessing-prayer': { clip: 'Blessed_Prayer', from: 0, release: 1.5, end: 2.95 },
  'blessing-faith': { clip: 'Inner_Peace', from: 0, release: 1.24, end: 2.6 },
};
const SIGN = { clip: 'Idle_Blessing', from: 1.2, release: 2.25, end: 3.3 };
export const popeBlessing = (cardId: string) => POPE_BLESSINGS[cardId] ?? SIGN;

const SLOTS: Record<JohnClipSlot, string> = {
  Idle: 'Idle', Walk: 'Walk', Run: 'Running', Attack: 'Enforce', Cleanse: 'Cleanse', MindBlast: 'Mind_Blast', BlessedBeam: 'Blessed_Light',
  Blessing: 'Blessed_Prayer', Gesture: 'Hit', Ambient: 'Idle_Scepter',
};
const AMBIENT = ['Idle_Scepter', 'Idle_Blessing'];
const AMBIENT_WAIT_SECONDS = 18;
const loops = new Set(['Idle', 'Walk', 'Running']);
export const POPE_CLIPS = [...new Set(['Idle', 'Walk', 'Running', 'Hit', 'Dead', ...AMBIENT, ...Object.values(POPE_ATTACKS).map(attack => attack.clip),
  ...Object.values(POPE_GESTURES).map(gesture => gesture.clip), ...Object.values(POPE_BLESSINGS).map(blessing => blessing.clip)])];

/** Backward speed of a planted foot, before scaling (`speed` in the cues), and his usual playback rate. */
export const POPE_STANCE_SPEED = { Walk: .8815, Run: 3.5985 };
const pace = { Walk: 1.6, Run: 1.3 };
export function popeMovementDuration(squares: number, fastRun = false) {
  const gait = fastRun || squares >= 2 ? 'Run' : 'Walk';
  return Math.max(1, squares) * 1.92 / (POPE_STANCE_SPEED[gait] * POPE_SCALE * pace[gait]) * 1000;
}
export const popePlaybackRate = (gait: 'Walk' | 'Run', distance: number, durationMs: number, bodyScale = 1) =>
  distance / Math.max(durationMs / 1000, .001) / (POPE_STANCE_SPEED[gait] * POPE_SCALE * bodyScale);

/** Lends a clip to a slot. A clip that is still playing there moves aside, so that it can fade out. */
export function lendJohnClip(state: Slots, slot: JohnClipSlot, next: THREE.AnimationAction) {
  const playing = state.actions[slot];
  if (playing === next) return;
  if (state.current === slot) {
    const aside = slot === 'Gesture' ? 'Ambient' : 'Gesture';
    state.actions[aside] = playing;
    state.current = aside;
  }
  state.actions[slot] = next;
}

/** His clips, lent to the slots in which the board already drives John Christ. */
export class PopeRig {
  readonly clips: Record<string, THREE.AnimationAction> = {};
  readonly actions: Actions;
  readonly healthAnchor = new THREE.Object3D();
  attack = POPE_ATTACKS.enforce;
  blessing = SIGN;
  private readonly scepterHead = new THREE.Object3D();
  private readonly palm: THREE.Object3D;
  private waited = 0;
  private ambient = 0;

  constructor(model: THREE.Object3D, mixer: THREE.AnimationMixer, clips: THREE.AnimationClip[]) {
    const bone = (name: string) => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`The Pope is missing his ${name} bone.`);
      return found;
    };
    for (const name of POPE_CLIPS) {
      const clip = clips.find(candidate => candidate.name === name);
      if (!clip) throw new Error(`The Pope is missing ${name}.`);
      const action = this.clips[name] = mixer.clipAction(clip);
      if (loops.has(name)) continue;
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    this.actions = Object.fromEntries(Object.entries(SLOTS).map(([slot, clip]) => [slot, this.clips[clip]])) as Actions;
    this.palm = bone('LeftPalm');
    this.scepterHead.name = 'JohnChristScepterHeadSocket';
    this.scepterHead.position.set(0, .58, 0);
    bone('Scepter').add(this.scepterHead);
    // The tip of the mitre: it follows him when he bows or falls.
    this.healthAnchor.name = 'JohnHealthAnchor';
    model.updateWorldMatrix(true, true);
    const head = bone('Head').getWorldPosition(new THREE.Vector3());
    const origin = model.getWorldPosition(new THREE.Vector3());
    bone('Hat').worldToLocal(this.healthAnchor.position.set(head.x, origin.y + 2.491 * model.getWorldScale(new THREE.Vector3()).y, head.z));
    bone('Hat').add(this.healthAnchor);
  }

  /** Where the current spell leaves him: his open hand, or the wheel of the scepter. */
  get castPoint() { return this.attack.palm ? this.palm : this.scepterHead; }

  private lend(state: Slots, slot: JohnClipSlot, clip: string) { lendJohnClip(state, slot, this.clips[clip]); }
  prepareAttack(state: Slots, slot: JohnAttackAnimationName, cardId?: string) {
    this.waited = 0;
    this.attack = popeAttack(slot, cardId);
    this.lend(state, slot, this.attack.clip);
    return this.attack;
  }
  prepareBlessing(state: Slots, cardId: string) {
    this.waited = 0;
    this.blessing = popeBlessing(cardId);
    this.lend(state, 'Blessing', this.blessing.clip);
    return this.blessing;
  }
  /** The start of the card's clip, or undefined for a card without one. */
  prepareGesture(state: Slots, cardId: string) {
    const gesture = cardId === 'hit' ? { clip: 'Hit', from: 0 } : POPE_GESTURES[cardId];
    if (!gesture) return undefined;
    this.waited = 0;
    this.lend(state, 'Gesture', gesture.clip);
    return gesture.from;
  }
  /** True when he has stood long enough to do something else for a moment. */
  prepareAmbient(state: Slots, seconds: number) {
    this.waited += seconds;
    if (this.waited < AMBIENT_WAIT_SECONDS) return false;
    this.waited = 0;
    this.lend(state, 'Ambient', AMBIENT[this.ambient++ % AMBIENT.length]);
    return true;
  }
  rest() { this.waited = 0; }
}

