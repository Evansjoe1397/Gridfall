import * as THREE from 'three';
import { canAdvanceClip } from './animation-playback.ts';
import { CLASSIC_MERYLIN, type MerylinRig } from './merylinRig.ts';
import { merylinHitSeconds, type MerylinWeapon } from './merylinWeapons.ts';

export const MERYLIN_SCALE = CLASSIC_MERYLIN.scale;
export const MERYLIN_CLIPS = ['Idle', 'Idle_Wielding', 'Casual_Walk', 'Running', 'Dead', 'Alert', 'Alert_Wielding', 'Boom_Dance', 'You_Groove', 'Attack_Swing', 'Attack_DoubleSwing', 'Attack'] as const;
// Export retains Blender timeline seconds (first sample is frame 1 / 24).
export const MERYLIN_SWING_IMPACT_SECONDS = 28 / 24;
export const MERYLIN_MOONLIGHT_RELEASE_SECONDS = 26 / 24;
export type MerylinClip = string;
export type MerylinGait = 'Casual_Walk' | 'Running';
export function merylinGait(squares: number, fastRun = false): MerylinGait {
  return !fastRun && squares <= 1 ? 'Casual_Walk' : 'Running';
}
export function merylinMovementDuration(squares: number, fastRun = false, rig = CLASSIC_MERYLIN): number {
  return Math.max(1, squares) * 1.92 / (rig.stanceSpeed[merylinGait(squares, fastRun)] * rig.scale) * 1000;
}
export function merylinPlaybackRate(gait: MerylinGait, distance: number, durationMs: number, bodyScale = 1, rig = CLASSIC_MERYLIN): number {
  return distance / Math.max(.001, durationMs / 1000) / (rig.stanceSpeed[gait] * rig.scale * bodyScale);
}
export interface MerylinMovement {
  fastRun?: boolean;
  squares: number;
  distance: number;
  durationMs: number;
  elapsedMs: number;
  bodyScale: number;
  travelledDistance?: number;
}

/** Matches the board's equal-time-per-segment path interpolation, including diagonals. */
export function merylinRouteMotion(points: Array<{ x: number; z: number }>, progress: number) {
  const lengths = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.z - points[i].z));
  if (!lengths.length) return { distance: 0, travelledDistance: 0 };
  const scaled = THREE.MathUtils.clamp(progress, 0, 1) * lengths.length;
  const segment = Math.min(lengths.length - 1, Math.floor(scaled));
  return {
    distance: lengths[segment] * lengths.length,
    travelledDistance: lengths.slice(0, segment).reduce((a, b) => a + b, 0) + lengths[segment] * (scaled - segment),
  };
}

/** Exactly one active action: movement/death always interrupt ambient performances. */
export class MerylinAnimation {
  readonly mixer: THREE.AnimationMixer;
  readonly actions: Record<MerylinClip, THREE.AnimationAction>;
  current: MerylinClip = 'Idle';
  deathEndsAt?: number;
  private idleTime = 0;
  private nextAlert = 10;
  private nextDance = 60;
  private wasBusy = false;
  private summoned = false;
  private swingImpactReached = false;
  attackWeapon: MerylinWeapon='frostmourne';

  constructor(model: THREE.Object3D, clips: THREE.AnimationClip[], private readonly random = Math.random, readonly rig: MerylinRig = CLASSIC_MERYLIN) {
    this.mixer = new THREE.AnimationMixer(model);
    const source = new Map(clips.map(clip => [clip.name, clip]));
    for (const name of rig.clips) if (!source.has(name)) throw new Error(`Merylin GLB missing ${name}`);
    const idleHips = source.get('Idle')!.tracks.find(t => t.name.endsWith('Hips.position'));
    this.actions = Object.fromEntries(rig.clips.map(name => {
      let clip = source.get(name)!.clone();
      if(name==='Attack_DoubleSwing') {
        // Sample endpoints exactly, including frame 20; retain source unmodified.
        clip.tracks=clip.tracks.map(track=>{
          const times=[...Array(20)].map((_,i)=>(i+1)/24);
          const interpolate=(track as THREE.KeyframeTrack & { createInterpolant: () => THREE.Interpolant }).createInterpolant();
          const values=times.flatMap(t=>Array.from(interpolate.evaluate(t)));
          const cut=track.clone();
          cut.times=new Float32Array(times.map(t=>t-1/24));
          cut.values=new Float32Array(values);
          return cut;
        });
        clip.duration=19/24;
      }
      // Board movement owns translation. Keep breathing/bobbing, pin horizontal root motion.
      const hips = clip.tracks.find(t => t.name.endsWith('Hips.position'));
      if (rig.pinRoot && hips && idleHips && name !== 'Dead') {
        for (let i = 0; i < hips.values.length; i += 3) {
          hips.values[i] = idleHips.values[0];
          hips.values[i + 2] = idleHips.values[2];
        }
      }
      const action = this.mixer.clipAction(clip);
      const once = !rig.loops.includes(name);
      action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      action.clampWhenFinished = once;
      return [name, action];
    })) as Record<MerylinClip, THREE.AnimationAction>;
    this.actions.Idle.play();
    this.mixer.update(0);
  }

  private play(name: MerylinClip, fade = this.rig.fade) {
    const next = this.actions[name];
    if (fade > 0 && name !== this.current) {
      for (const action of Object.values(this.actions)) if (action !== next && action.getEffectiveWeight() > 0) action.fadeOut(fade);
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).fadeIn(fade).play();
    } else {
      this.mixer.stopAllAction();
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
    }
    this.current = name;
  }

  reset() {
    this.deathEndsAt = undefined;
    this.idleTime = 0; this.nextAlert = 10; this.nextDance = 60; this.wasBusy = false;
    this.summoned = false;
    this.swingImpactReached = false;
    this.play('Idle', 0);
  }

  die(now: number) {
    if (this.deathEndsAt !== undefined) return this.deathEndsAt;
    this.play('Dead');
    return this.deathEndsAt = now + this.actions.Dead.getClip().duration * 1000;
  }

  attack(weapon: MerylinWeapon='frostmourne') {
    if (this.deathEndsAt !== undefined) return;
    this.swingImpactReached = false;
    this.attackWeapon=weapon;
    this.play(this.rig.attackClip[weapon], Math.min(this.rig.fade, .1));
    this.wasBusy = true;
  }

  get isAttacking() { return this.current.startsWith('Attack') && canAdvanceClip(this.actions[this.current]); }
  get hasSwingImpact() { return this.swingImpactReached; }
  get hasMoonlightRelease() { return this.actions[this.rig.attackClip.moonlight].time >= MERYLIN_MOONLIGHT_RELEASE_SECONDS; }

  update(delta: number, movement?: MerylinMovement, busy = false, summoned = false) {
    if (this.deathEndsAt !== undefined) { this.mixer.update(delta); return; }
    if (this.isAttacking && (!movement || !this.hasSwingImpact)) {
      this.mixer.update(delta);
      this.swingImpactReached ||= this.actions[this.current].time >= merylinHitSeconds(this.attackWeapon);
      return;
    }
    if (movement) {
      const gait = merylinGait(movement.squares, movement.fastRun);
      const stride = summoned ? this.rig.armedGait?.[gait] ?? gait : gait;
      if (this.current !== stride) this.play(stride);
      const action = this.actions[stride];
      const rate = merylinPlaybackRate(gait, movement.distance, movement.durationMs, movement.bodyScale, this.rig);
      action.setEffectiveTimeScale(rate);
      // Same travel clock as the board: works for path turns, slow movement, and late loading.
      const phase = movement.travelledDistance === undefined
        ? movement.elapsedMs / 1000 * rate
        : movement.travelledDistance / (this.rig.stanceSpeed[gait] * this.rig.scale * movement.bodyScale);
      action.time = Math.max(0, phase) % action.getClip().duration;
      if (this.rig.fade > 0) {
        // Travel sets the stride; the clock only finishes blending out of the previous clip.
        action.setEffectiveTimeScale(0);
        this.mixer.update(delta);
      } else this.mixer.update(0);
      this.wasBusy = true;
      return;
    }
    const idle = summoned ? 'Idle_Wielding' : 'Idle';
    if (summoned !== this.summoned) {
      this.summoned = summoned;
      this.idleTime = 0;
      this.nextAlert = summoned ? 20 : 10;
      this.nextDance = 60;
      if (this.current !== idle) this.play(idle);
    }
    if (busy || this.wasBusy) {
      if (this.current !== idle) this.play(idle);
      this.idleTime = 0; this.nextAlert = summoned ? 20 : 10; this.nextDance = 60;
      this.wasBusy = busy;
    }
    if (!busy) this.idleTime += delta;
    const performing = ['Alert', 'Alert_Wielding', ...this.rig.performances].includes(this.current);
    if (performing && !this.actions[this.current].isRunning()) this.play(idle);
    if (!busy && this.current === idle) {
      if (summoned) {
        if (this.idleTime >= this.nextAlert) {
          this.play('Alert_Wielding');
          this.nextAlert = this.idleTime + 20;
        }
      } else {
        // Dance wins simultaneous deadlines. Missed Alerts are skipped, never stacked.
        if (this.idleTime >= this.nextDance) {
          this.play(this.rig.performances[this.random() < .5 ? 0 : 1]);
          this.nextDance = this.idleTime + 60;
          this.nextAlert = this.idleTime + 10;
        } else if (this.idleTime >= this.nextAlert) {
          this.play('Alert');
          this.nextAlert = this.idleTime + 10;
        }
      }
    }
    this.mixer.update(delta);
  }
}
