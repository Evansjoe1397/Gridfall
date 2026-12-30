import * as THREE from 'three';

// Frames measured in the authored 30 FPS Leap clip at the in-game scale.
const FPS = 30;
const TAKEOFF = 13 / FPS;
const TOUCHDOWN = 36.5 / FPS;
/** The Hips stop travelling here; the rest of the clip only stands back up. */
export const ORKK_LEAP_SETTLE_SECONDS = 44 / FPS;
export const ORKK_LEAP_RECOVERY_TIME_SCALE = 1.7;
const RUN_UP_TIME_SCALE = 1.5;
const LANDING_TIME_SCALE = 1.3;
/** World units covered on the ground before takeoff and after touchdown. */
const RUN_UP_DISTANCE = 1.32;
const LANDING_DISTANCE = 0.7;
/** Stay on the launch Square when the leap climbs a wall or High Ground edge. */
const CLIMB_RUN_UP_DISTANCE = 0.8;

export type OrkkLeap = { runUp: number; landing: number; distance: number; takeoffMs: number; touchdownMs: number; durationMs: number };

/** Only the flight stretches with distance. Its time grows slower than the distance, so long leaps are faster. */
export function planOrkkLeap(from: THREE.Vector3, to: THREE.Vector3): OrkkLeap {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const scale = Math.min(1, distance * 0.45 / (RUN_UP_DISTANCE + LANDING_DISTANCE));
  const climbing = to.y - from.y > 0.05;
  const runUp = Math.min(RUN_UP_DISTANCE * scale, climbing ? CLIMB_RUN_UP_DISTANCE : Infinity);
  const takeoffMs = TAKEOFF * 1000 / RUN_UP_TIME_SCALE;
  const touchdownMs = takeoffMs + Math.min(950, 380 + distance * 36);
  return { runUp, landing: LANDING_DISTANCE * scale, distance, takeoffMs, touchdownMs,
    durationMs: touchdownMs + (ORKK_LEAP_SETTLE_SECONDS - TOUCHDOWN) * 1000 / LANDING_TIME_SCALE };
}

/** Clip time and board position share one clock, keeping the feet and the flight together. */
export function sampleOrkkLeap(leap: OrkkLeap, elapsedMs: number, from: THREE.Vector3, to: THREE.Vector3, position: THREE.Vector3) {
  const elapsed = THREE.MathUtils.clamp(elapsedMs, 0, leap.durationMs);
  const flight = THREE.MathUtils.clamp((elapsed - leap.takeoffMs) / (leap.touchdownMs - leap.takeoffMs), 0, 1);
  let clipTime: number;
  let travelled: number;
  if (elapsed < leap.takeoffMs) {
    const t = elapsed / leap.takeoffMs;
    clipTime = t * TAKEOFF;
    travelled = leap.runUp * t;
  } else if (elapsed < leap.touchdownMs) {
    clipTime = THREE.MathUtils.lerp(TAKEOFF, TOUCHDOWN, flight);
    travelled = THREE.MathUtils.lerp(leap.runUp, leap.distance - leap.landing, flight);
  } else {
    const t = (elapsed - leap.touchdownMs) / (leap.durationMs - leap.touchdownMs);
    clipTime = THREE.MathUtils.lerp(TOUCHDOWN, ORKK_LEAP_SETTLE_SECONDS, t);
    travelled = leap.distance - leap.landing * (1 - t) ** 2;
  }
  position.lerpVectors(from, to, leap.distance > 0 ? travelled / leap.distance : 1);
  // Rise early onto High Ground and drop late from it, so the body clears the edge.
  position.y = THREE.MathUtils.lerp(from.y, to.y, to.y > from.y ? 1 - (1 - flight) ** 3 : flight ** 3);
  return { clipTime, landed: elapsed >= leap.touchdownMs };
}

/** The board moves the character, so keep only the clip's vertical and sideways Hips motion. */
export function removeLeapForwardMotion(source: THREE.AnimationClip, idle: THREE.AnimationClip): THREE.AnimationClip {
  const clip = source.clone();
  const hips = clip.tracks.find((track) => track.name.endsWith('Hips.position'));
  const idleHips = idle.tracks.find((track) => track.name.endsWith('Hips.position'));
  if (!hips || !idleHips) return clip;
  for (let i = 2; i < hips.values.length; i += 3) hips.values[i] = idleHips.values[2];
  return clip;
}
