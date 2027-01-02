import * as THREE from 'three';

export type IdleAnimationState = { mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction>; current: string };
const idleNames = ['Idle', 'Idle_Saber', 'Idle_Wielding', 'IdleWithShield', 'IdleNoShield'];
const ambientIdle: Record<string, string> = { Conjure: 'Idle', Brim: 'Idle', Alert: 'Idle', Alert_Wielding: 'Idle_Wielding', Boom_Dance: 'Idle', You_Groove: 'Idle',
  Ambient: 'Idle', Idle_Hood: 'Idle', Idle_Kata: 'Idle' };

export function effectIdleHoldActive(phase: string, postCombatSequence: boolean, effectsPending: boolean, specialMovementPending: boolean) {
  return phase === 'double-jump' || phase === 'dance-through' || specialMovementPending || (postCombatSequence && effectsPending);
}

/** Pause only idle actions, leaving attacks, movement and effects on their own clocks. */
export class IdleAnimationHold {
  private readonly paused = new Map<THREE.AnimationAction, boolean>();

  sync(state: IdleAnimationState, hold: boolean) {
    if (!hold) {
      if (!this.paused.size) return;
      for (const name of idleNames) {
        const action = state.actions[name];
        if (!action) continue;
        const previous = this.paused.get(action);
        if (previous !== undefined) { action.paused = previous; this.paused.delete(action); }
      }
      return;
    }
    const idle = ambientIdle[state.current];
    if (idle && state.actions[idle]) {
      state.actions[state.current].stop();
      state.current = idle;
      state.actions[idle].reset().setEffectiveWeight(1).play();
    }
    let changed = false;
    for (const name of idleNames) {
      const action = state.actions[name];
      if (!action) continue;
      // A new .reset().play() during a hold supersedes a natural idle pause.
      if (!this.paused.has(action) || !action.paused) this.paused.set(action, action.paused);
      if (action.time === 0 && action.paused) continue;
      if (action.isScheduled() && action.enabled) changed = true;
      action.time = 0;
      action.paused = true;
    }
    if (changed) state.mixer.update(0);
  }
}
