import * as THREE from 'three';
import { canAdvanceClip } from './animation-playback.ts';
import { ARCHMAGE_SCALE, type ArchmageMotion, type ArchmagePower } from './archmageAnimation.ts';
import { ArchmageConjure } from './archmageConjure.ts';

/** The Comet Chaser: a figure with a rig and clips of his own, built by scripts/logan. */
export const LOGAN_COMET_MODEL = 'models/long-hat-logan-comet.glb';
/** As tall on the board as the classic model, hat included. */
export const LOGAN_SCALE = 2.75 / 2.541;

type Hand = 'Left' | 'Right';
/** `release` is when the spell leaves his hand: the cues of scripts/logan/act.py, in seconds. */
export const LOGAN_CASTS: Record<string, { clip: string; release: number; hand: Hand }> = {
  'arcane-bolt': { clip: 'Arcane_Bolt', release: .44, hand: 'Left' },
  'mana-blast': { clip: 'Mana_Blast', release: .70, hand: 'Left' },
  'mana-barrage': { clip: 'Mana_Barrage', release: .42, hand: 'Left' },
  'grimoire-cleanse': { clip: 'Grimoire_Cleanse', release: 1.38, hand: 'Right' },
  'snowball-effect': { clip: 'Snowball_Effect', release: 1.28, hand: 'Right' },
  'arcane-missle': { clip: 'Arcane_Missile', release: .40, hand: 'Right' },
  'chain-lightning': { clip: 'Chain_Lightning', release: .66, hand: 'Left' },
  'magic-hand': { clip: 'Magic_Hand', release: .58, hand: 'Left' },
};
/** Cards without a projectile of their own, and where in the clip to start so that it meets the effect. */
export const LOGAN_GESTURES: Record<string, { clip: string; from: number }> = {
  preparation: { clip: 'Preparation', from: 0 },
  'mana-shield': { clip: 'Mana_Shield', from: 0 },
  counterspell: { clip: 'Counterspell', from: 0 },
  'arcane-barrier': { clip: 'Arcane_Barrier', from: .26 },
  blink: { clip: 'Blink', from: .10 },
};
/** Perk projectiles leave at once, so those casts skip most of the wind-up. */
const PERK_LEAD_SECONDS = .2;
const MAGIC_HAND = { hold: .80, sway: .06, throwAt: 1.50, hurry: 2.2 };
const SPELLBLOCK_HOLD_SECONDS = 1.2;
const SHIZZLE = { start: .20, glide: .62, land: .95 };
const loops = new Set(['Idle', 'Conjure', 'Walk', 'Running']);
const rest = new Set(['Idle', 'Conjure', 'Brim']);
/** Names the game uses for the ambient clips; the rest keep their own. */
const clipNames: Record<string, string> = { Conjure: 'Idle_Conjure', Brim: 'Idle_Brim' };
export const LOGAN_CLIPS = ['Idle', 'Conjure', 'Brim', 'Walk', 'Running', 'Hit', 'Dead', 'Spellblock', 'Shizzle',
  ...Object.values(LOGAN_CASTS).map(cast => cast.clip), ...Object.values(LOGAN_GESTURES).map(gesture => gesture.clip)];

/** Backward speed of a planted foot, before scaling (see `speed` in scripts/logan/act.py), and his usual playback rate. */
export const LOGAN_STANCE_SPEED = { Walk: 1.059, Running: 4.375 };
const pace = { Walk: 1.4, Running: 1.25 };
export const loganGait = (squares: number, fastRun = false) => !fastRun && squares <= 1 ? 'Walk' : 'Running';
export function loganMovementDuration(squares: number, fastRun = false) {
  const gait = loganGait(squares, fastRun);
  return Math.max(1, squares) * 1.92 / (LOGAN_STANCE_SPEED[gait] * LOGAN_SCALE * pace[gait]) * 1000;
}

/** Plays a clip for every card. The board drives it exactly as it drives ArchmageAnimation. */
export class LoganAnimation {
  readonly mixer: THREE.AnimationMixer;
  readonly actions: Record<string, THREE.AnimationAction> = {};
  readonly hatTip?: THREE.Object3D;
  current = 'Idle';
  power?: ArchmagePower;
  deathEndsAt?: number;
  wall = false;
  private idleSeconds = 0;
  private heldSeconds = 0;
  private gliding = false;
  private readonly palms: Record<Hand, THREE.Object3D | undefined>;
  private readonly conjure: ArchmageConjure;

  constructor(model: THREE.Object3D, clips: THREE.AnimationClip[]) {
    const source = new Map(clips.map(clip => [clip.name, clip]));
    const hat = model.getObjectByName('Hat');
    if (hat) {
      // Top of the bend in his hat. It follows the hat when he tips it or falls.
      model.updateMatrixWorld(true);
      this.hatTip = new THREE.Object3D();
      hat.worldToLocal(model.localToWorld(this.hatTip.position.set(-.18, 2.541, -.059)));
      hat.add(this.hatTip);
    }
    this.palms = { Left: model.getObjectByName('LeftPalm'), Right: model.getObjectByName('RightPalm') };
    this.mixer = new THREE.AnimationMixer(model);
    for (const name of LOGAN_CLIPS) {
      const clip = source.get(clipNames[name] ?? name);
      if (!clip) throw new Error(`The Comet Chaser is missing ${clipNames[name] ?? name}.`);
      const action = this.actions[name] = this.mixer.clipAction(clip);
      if (loops.has(name)) continue;
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    this.actions.Idle.play();
    this.mixer.update(0);
    this.conjure = new ArchmageConjure(model, { left: 'LeftPalm', right: 'RightPalm' }, ARCHMAGE_SCALE / LOGAN_SCALE);
  }

  private play(name: string, from = 0, fade = .14) {
    if (this.current === name && loops.has(name)) return;
    // Two clips at most: an interrupted blend must never leak into a held pose.
    for (const [key, action] of Object.entries(this.actions)) if (key !== this.current && key !== name) action.stop();
    const next = this.actions[name];
    if (this.current !== name) this.actions[this.current].fadeOut(fade);
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);
    if (this.current !== name) next.fadeIn(fade);
    next.time = from;
    next.play();
    this.current = name;
  }

  /** Let a held clip run out from here. */
  private release(action: THREE.AnimationAction, from: number) {
    action.paused = false;
    action.setEffectiveTimeScale(1);
    action.time = from;
  }

  /** A card's clip that is still to finish. It never delays the next one. */
  private get performing() {
    const action = this.actions[this.current];
    return !loops.has(this.current) && !rest.has(this.current) && action.time < action.getClip().duration - 1e-3 && canAdvanceClip(action);
  }
  private get cast() { return LOGAN_CASTS[this.power?.spell ?? ''] ?? LOGAN_CASTS['arcane-missle']; }
  get casting() { return Boolean(this.power && this.current === this.cast.clip); }
  get powerRaised() { return this.casting && this.actions[this.current].time >= this.cast.release - 1e-6; }
  get raising() { return this.casting && !this.powerRaised && canAdvanceClip(this.actions[this.current]); }
  /** Seconds from a cast without a target hold to its release. */
  get castSeconds() { return PERK_LEAD_SECONDS; }
  /** Where the current spell leaves him. */
  get castPoint() { return this.palms[this.cast.hand]; }

  startPower(power: ArchmagePower) {
    this.idleSeconds = this.heldSeconds = 0;
    this.wall = this.gliding = false;
    this.power = power;
    this.play(this.cast.clip, power.holdAtEnd ? 0 : Math.max(0, this.cast.release - PERK_LEAD_SECONDS), .12);
  }
  resolvePower(now: number) {
    if (!this.power) return;
    this.power.phase = 'resolving';
    this.power.resolvedAt = now;
  }
  cancelPower() {
    this.power = undefined;
    this.idleSeconds = 0;
    this.play('Idle', 0, .22);
  }
  /** A defence or a perk that needs no target. A spell or a wall he already holds goes first. */
  perform(cardId: string) {
    const gesture = LOGAN_GESTURES[cardId];
    if (!gesture || this.power || this.wall || this.gliding || this.deathEndsAt !== undefined) return false;
    this.idleSeconds = 0;
    this.play(gesture.clip, gesture.from, .12);
    return true;
  }
  /** Staggers, unless he is busy with anything else. */
  flinch() {
    if (!rest.has(this.current) || this.power || this.wall || this.deathEndsAt !== undefined) return;
    this.idleSeconds = 0;
    this.play('Hit', 0, .06);
  }
  startDeath(now: number) {
    if (this.deathEndsAt !== undefined) return this.deathEndsAt;
    this.power = undefined;
    this.wall = this.gliding = false;
    this.play('Dead');
    this.deathEndsAt = now + this.actions.Dead.getClip().duration * 1000;
    return this.deathEndsAt;
  }
  reset() {
    this.conjure.reset();
    this.mixer.stopAllAction();
    this.power = undefined;
    this.wall = this.gliding = false;
    this.deathEndsAt = undefined;
    this.idleSeconds = 0;
    this.current = 'Idle';
    this.actions.Idle.reset().setEffectiveWeight(1).play();
    this.mixer.update(0);
  }

  private advance(delta: number) {
    this.mixer.update(delta);
    const time = this.actions.Conjure.time;
    // The spell grows between his palms until he lifts it and lets it scatter.
    this.conjure.update(delta, this.current === 'Conjure' && time > .6 && time < 4.1);
  }

  private updatePower(power: ArchmagePower, delta: number, effectFinished: boolean) {
    const action = this.actions[this.current];
    const hand = power.spell === 'magic-hand' && this.casting;
    if (hand && power.phase !== 'resolving' && action.time >= MAGIC_HAND.hold) {
      // The grip strains a little for as long as the choice takes.
      power.phase = 'holding';
      this.heldSeconds += delta;
      action.paused = true;
      action.time = MAGIC_HAND.hold + MAGIC_HAND.sway * (1 - Math.cos(this.heldSeconds * 2.4)) / 2;
    } else if (hand && power.phase === 'resolving') {
      action.paused = false;
      action.setEffectiveTimeScale(action.time < MAGIC_HAND.throwAt ? MAGIC_HAND.hurry : 1);
    }
    this.advance(delta);
    if (power.phase === 'playing' && this.powerRaised) power.phase = 'holding';
    if (power.phase !== 'resolving' || !effectFinished) return;
    // The rest of the clip is recovery: it plays on, but nothing waits for it.
    if (this.powerRaised) this.power = undefined;
    else if (!this.casting || !canAdvanceClip(action)) this.cancelPower();
  }

  update(delta: number, motion?: ArchmageMotion, wallActive = false, effectFinished = false, wallAgeSeconds?: number, glide = false, holdIdle = false) {
    if (this.deathEndsAt !== undefined) { this.advance(delta); return; }
    if (wallActive) {
      const action = this.actions.Spellblock;
      if (!this.wall) {
        this.power = undefined;
        this.wall = true;
        this.gliding = false;
        this.idleSeconds = 0;
        this.play('Spellblock');
      }
      action.paused = true;
      action.time = Math.min(SPELLBLOCK_HOLD_SECONDS, wallAgeSeconds ?? action.time + delta);
      this.advance(delta);
      return;
    }
    if (this.wall) { this.wall = false; this.release(this.actions.Spellblock, SPELLBLOCK_HOLD_SECONDS); }
    if (this.power) { this.updatePower(this.power, delta, effectFinished); return; }
    if (glide) {
      this.idleSeconds = 0;
      const action = this.actions.Shizzle;
      if (!this.gliding) { this.gliding = true; this.play('Shizzle', SHIZZLE.start, .08); }
      this.advance(delta);
      if (action.time >= SHIZZLE.glide) { action.paused = true; action.time = SHIZZLE.glide; }
      return;
    }
    if (this.gliding) { this.gliding = false; this.release(this.actions.Shizzle, SHIZZLE.land); }
    if (motion) {
      this.idleSeconds = 0;
      const gait = loganGait(motion.squares, motion.fastRun);
      this.play(gait);
      const action = this.actions[gait];
      action.paused = true;
      // Distance, rather than render delta, keeps his feet planted on diagonals and after delayed frames.
      action.time = motion.travelledDistance / (LOGAN_STANCE_SPEED[gait] * LOGAN_SCALE * motion.bodyScale) % action.getClip().duration;
    } else if (!this.performing) {
      this.idleSeconds = holdIdle ? 0 : this.idleSeconds + delta;
      const cycle = this.idleSeconds % 43;
      const ambient = cycle < 16 ? 'Idle' : cycle < 23 ? 'Conjure' : cycle < 39.5 ? 'Idle' : 'Brim';
      if (ambient !== this.current) this.play(ambient, 0, rest.has(this.current) ? .3 : .24);
    }
    this.advance(delta);
  }
}
