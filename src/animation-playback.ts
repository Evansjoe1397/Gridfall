import type { AnimationAction } from 'three';

/** For forward, mixer-driven one-shots only. isRunning() ignores a stopped
 * mixer. Movement sampling and authored holds have their own release rules. */
export function canAdvanceClip(action: AnimationAction) {
  return action.isRunning() && action.getMixer().timeScale > 0 && action.getEffectiveTimeScale() > 0;
}
