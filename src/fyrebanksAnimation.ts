import * as THREE from 'three';
import { canAdvanceClip } from './animation-playback.ts';
import { FyrebanksPlayingFire } from './fyrebanksPlayingFire.ts';

const playingClip = 'Fyrebanks Playing';
const idleDelay = 6;
// The opening Idle frame provides a steady base for combat and the procedural Slide pose.
const stillClip = 'Fyrebanks Idle Still';

export const FYREBANKS_SCALE = 1.65;
// Local X/Z of the extended right middle fingertip at the Low_cut release frame.
const pocketLensHand = { x: .50047, z: .30633 };
export const POCKET_LENS_HAND_YAW = Math.atan2(pocketLensHand.x, pocketLensHand.z);
export const POCKET_LENS_SLIDE_MS = 1000;
export function pocketLensSlideStartSeconds(routeDistance: number) {
  const reach = Math.hypot(pocketLensHand.x, pocketLensHand.z) * FYREBANKS_SCALE;
  const fractionAtRelease = routeDistance > 0 ? Math.min(1, reach / routeDistance) : 0;
  return Math.max(0, FYREBANKS_RELEASE_SECONDS.Low_cut - fractionAtRelease * POCKET_LENS_SLIDE_MS / 1000);
}
export const DRAGON_CLAWS_CLIP = 'Fyrebanks Dragon Claws';
export const BLOCK_CLIP = 'Fyrebanks Block';
export const EVOCATION_CLIP = 'Fyrebanks Cast';
export const FLAME_WARD_CLIP = 'Fyrebanks Evocation';
export const IMMOLATE_CLIP = 'Fyrebanks Cast 2';
export const FYREBANKS_PILOT_CLIP = 'Fyrebanks Pilot';
export const FYREBANKS_SHOVED_CLIP = 'Firebanks Shoved';
export const IMMOLATE_BEAM_END_SECONDS = (80 - 1) / 30;
// The Blender action starts at frame 1. Its exported first sample is at zero.
export const FYREBANKS_RELEASE_SECONDS = {
  [BLOCK_CLIP]: 0,
  [EVOCATION_CLIP]: 1.2,
  Finger: 36 / 30, Cast_6: 40 / 30, Low_cut: 29 / 30,
  [DRAGON_CLAWS_CLIP]: (65 - 1) / 30, [FLAME_WARD_CLIP]: (23 - 1) / 30,
  [IMMOLATE_CLIP]: (35 - 1) / 30,
} as const;
export type FyrebanksCast = keyof typeof FYREBANKS_RELEASE_SECONDS;
export const fyrebanksGait = (squares: number, fastRun = false) => !fastRun && squares <= 2 ? 'Look_around_walk' : 'Running';
export const fyrebanksMovementDuration = (squares: number, distance = squares * 1.92, fastRun = false) =>
  fyrebanksGait(squares, fastRun) === 'Running' ? squares * 350 : distance * 870 / 1.92;

export type FyrebanksMotion = { squares: number; travelledDistance: number; fastRun?: boolean };

export class FyrebanksAnimation {
  readonly wardAnchor?: THREE.Object3D;
  readonly dashHips?: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly fingers: THREE.Object3D[];
  private readonly clawFingers: THREE.Object3D[];
  private readonly hands: THREE.Object3D[];
  private readonly walkTimes: Float32Array;
  private readonly walkDistances: Float32Array;
  private current?: THREE.AnimationAction;
  private cast?: FyrebanksCast;
  private deathEndsAt?: number;

  private idleSeconds = 0;
  private playingFire?: FyrebanksPlayingFire;

  constructor(private readonly model: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(model);
    this.wardAnchor = model.getObjectByName('mixamorigHeadTop_End');
    this.dashHips = model.getObjectByName('mixamorigHips');
    this.fingers = ['mixamorigRightHandIndex4', 'mixamorigRightHandMiddle4'].map(name => {
      const finger = model.getObjectByName(name);
      if (!finger) throw new Error(`Crimson Archmage is missing ${name}`);
      return finger;
    });
    this.clawFingers = ['Left', 'Right'].flatMap(side => ['Index', 'Middle', 'Ring'].map(finger => {
      const bone = model.getObjectByName(`mixamorig${side}Hand${finger}4`);
      if (!bone) throw new Error(`Missing Dragon Claws fingertip: ${side} ${finger}`);
      return bone;
    }));
    this.hands = ['Left', 'Right'].map(side => {
      const hand = model.getObjectByName(`mixamorig${side}Hand`);
      if (!hand) throw new Error(`Crimson Archmage is missing the ${side} hand`);
      return hand;
    });
    const walk = clips.find(clip => clip.name === 'Look_around_walk');
    if (!walk) throw new Error('Crimson Archmage is missing Look_around_walk');
    const inPlace = this.walkInPlace(walk);
    this.walkTimes = inPlace.times;
    this.walkDistances = inPlace.distances;
    for (const clip of clips) {
      const source = clip === walk ? inPlace.clip : clip.name === 'Low_cut' ? this.recoilInPlace(clip) : clip;
      this.actions.set(clip.name, this.mixer.clipAction(source));
    }
    const idle = this.actions.get('Idle')?.getClip();
    if (idle) this.actions.set(stillClip, this.mixer.clipAction(new THREE.AnimationClip(stillClip, idle.duration, idle.tracks)));
    this.play('Idle', false);
    this.mixer.update(0);
  }

  private recoilInPlace(clip: THREE.AnimationClip) {
    const result = clip.clone();
    const hips = result.tracks.find(track => track.name === 'mixamorigHips.position');
    if (!hips) throw new Error('Crimson Archmage Low_cut is missing hip motion');
    // Board movement supplies the horizontal slide. Keep the authored vertical pose.
    for (let i = 3; i < hips.values.length; i += 3) {
      hips.values[i] = hips.values[0];
      hips.values[i + 2] = hips.values[2];
    }
    return result;
  }

  private walkInPlace(clip: THREE.AnimationClip) {
    const result = clip.clone();
    const hips = result.tracks.find(track => track.name === 'mixamorigHips.position');
    if (!hips) throw new Error('Crimson Archmage walk is missing hip motion');
    const distances = new Float32Array(hips.times.length);
    const startZ = hips.values[2];
    const last = hips.values.length - 3;
    const lateralDrift = hips.values[last] - hips.values[0];
    for (let i = 0; i < hips.times.length; i++) {
      distances[i] = hips.values[i * 3 + 2] - startZ;
      hips.values[i * 3 + 2] = startZ;
      hips.values[i * 3] -= lateralDrift * hips.times[i] / clip.duration;
    }
    return { clip: result, times: hips.times, distances };
  }

  private walkTime(travelledDistance: number) {
    const times = this.walkTimes;
    const distances = this.walkDistances;
    const distance = THREE.MathUtils.clamp(travelledDistance / FYREBANKS_SCALE, 0, distances[distances.length - 1]);
    // The exported walking hips advance monotonically. Find the two authored
    // frames surrounding the board distance instead of estimating stride speed.
    let first = 0;
    let last = distances.length - 1;
    while (last - first > 1) {
      const sample = (first + last) >>> 1;
      if (distances[sample] <= distance) first = sample;
      else last = sample;
    }
    const progress = (distance - distances[first]) / (distances[last] - distances[first]);
    return THREE.MathUtils.lerp(times[first], times[last], progress);
  }

  private play(name: string, once: boolean, fade = 0) {
    this.idleSeconds = 0;
    this.playingFire?.dispose();
    this.playingFire = name === playingClip || name === EVOCATION_CLIP ? new FyrebanksPlayingFire(this.model) : undefined;
    const next = this.actions.get(name);
    if (!next) throw new Error(`Crimson Archmage is missing ${name}`);
    if (fade && this.current !== next) this.current?.fadeOut(fade);
    else this.mixer.stopAllAction();
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.play();
    if (fade && this.current !== next) next.fadeIn(fade);
    this.current = next;
    return next;
  }

  startCast(clip: FyrebanksCast) {
    this.cast = clip;
    this.play(clip, true, clip === BLOCK_CLIP ? 0 : .1);
    if (clip === BLOCK_CLIP) this.mixer.update(0);
  }

  reachedRelease(clip: FyrebanksCast) {
    return this.cast === clip && (this.current?.time ?? 0) + 1e-8 >= FYREBANKS_RELEASE_SECONDS[clip];
  }

  get casting() { return this.cast !== undefined; }
  ownsCast(clip: FyrebanksCast) {
    return this.cast === clip && this.current === this.actions.get(clip)
      && (this.reachedRelease(clip) || Boolean(this.current && canAdvanceClip(this.current)));
  }

  cancelCast() {
    if (!this.cast) return;
    this.cast = undefined;
    this.play('Idle', false);
  }

  get castTime() { return this.current?.time ?? 0; }
  get activeAction() { return this.current; }

  clawTips() {
    const tips = this.clawFingers.map(bone => bone.getWorldPosition(new THREE.Vector3()));
    for (const base of [0, 3]) {
      const middle = tips[base + 1];
      for (const index of [base, base + 2]) tips[index].sub(middle).multiplyScalar(2.4).add(middle);
    }
    return tips;
  }

  muzzle() {
    const point = new THREE.Vector3();
    const tip = new THREE.Vector3();
    for (const finger of this.fingers) point.add(finger.getWorldPosition(tip));
    return point.multiplyScalar(.5);
  }

  immolateMuzzle() {
    const point = new THREE.Vector3();
    const tip = new THREE.Vector3();
    for (const [index, hand] of this.hands.entries()) {
      point.add(hand.getWorldPosition(tip));
      point.add(this.clawFingers[index * 3 + 1].getWorldPosition(tip));
    }
    return point.multiplyScalar(.25);
  }

  die(time: number) {
    if (this.deathEndsAt !== undefined) return this.deathEndsAt;
    this.cast = undefined;
    this.deathEndsAt = time + this.play('Dead', true).getClip().duration * 1000;
    return this.deathEndsAt;
  }

  updatePreview(delta: number) {
    if (this.current?.getClip().name !== playingClip || !this.current.isRunning()) this.play(playingClip, true);
    this.advance(delta);
  }

  updateDash(delta: number, shovedSeconds?: number) {
    const name = shovedSeconds === undefined ? FYREBANKS_PILOT_CLIP : FYREBANKS_SHOVED_CLIP;
    this.cast = undefined;
    const action = this.current?.getClip().name === name ? this.current : this.play(name, shovedSeconds !== undefined);
    if (shovedSeconds === undefined) {
      this.mixer.update(delta);
    } else {
      action.paused = true;
      action.time = Math.min(shovedSeconds, action.getClip().duration);
      this.mixer.update(0);
    }
  }

  update(delta: number, defeated: boolean, motion?: FyrebanksMotion, holdIdle = false, busy = false, inCombat = false, sliding = false) {
    // Authoritative HP may reach zero before the pending cast releases.
    // Preserve its exact hand pose until the cue has consumed that frame.
    if (this.cast && (!this.current || !canAdvanceClip(this.current))) this.cast = undefined;
    if (defeated && !this.cast) { this.mixer.update(delta); return; }
    if (this.deathEndsAt !== undefined) {
      this.deathEndsAt = undefined;
      this.play('Idle', false);
    }
    if (this.current?.getClip().name === FYREBANKS_PILOT_CLIP || this.current?.getClip().name === FYREBANKS_SHOVED_CLIP) {
      this.play('Idle', false);
      this.mixer.update(0);
    }
    if (!this.cast) {
      let name = motion ? fyrebanksGait(motion.squares, motion.fastRun) : 'Idle';
      if (sliding || (name === 'Idle' && inCombat)) name = stillClip;
      if (name === 'Idle' && !holdIdle && !busy) {
        if (this.playingFire && this.current?.isRunning()) name = playingClip;
        else if (this.current?.getClip().name === 'Idle') {
          this.idleSeconds += delta;
          if (this.idleSeconds >= idleDelay) name = playingClip;
        }
      } else this.idleSeconds = 0;
      if (this.current?.getClip().name !== name) {
        const startWalk = name === 'Look_around_walk' && this.current?.getClip().name !== stillClip;
        this.play(name, name === playingClip, startWalk || holdIdle ? 0 : .12);
        if (name === stillClip) this.current!.paused = true;
        if (holdIdle && name === 'Idle') this.mixer.update(0);
      }
      if (motion && name === 'Look_around_walk' && this.current) {
        this.current.paused = true;
        this.current.time = this.walkTime(motion.travelledDistance);
      }
      if (holdIdle && name === 'Idle') return;
    }
    // Sample the authored release pose even when a render frame straddles it.
    if (this.cast && this.current && !this.reachedRelease(this.cast)) {
      delta = Math.min(delta, FYREBANKS_RELEASE_SECONDS[this.cast] - this.current.time);
    }
    this.advance(delta);
  }

  private advance(delta: number) {
    this.mixer.update(delta);
    if (this.playingFire && this.current) this.playingFire.update(this.current.time, this.current.getClip().duration);
  }
}
