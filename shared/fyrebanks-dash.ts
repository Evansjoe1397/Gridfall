export const FYREBANKS_DASH_STEP_MS = 250;
export const FYREBANKS_SHOVED_WINDUP_MS = 100;
// Shoved retains 77 samples at 30 FPS after cutting the first 20 frames.
export const FYREBANKS_SHOVED_MS = (77 - 1) * 1000 / 30;

export function fyrebanksShovedDelay(squares: number): number {
  return Math.max(0, squares - 1) * FYREBANKS_DASH_STEP_MS;
}

export function fyrebanksLandingMovementElapsed(elapsedMs: number, squares: number): number {
  const approach = fyrebanksShovedDelay(squares);
  const windup = Math.min(FYREBANKS_SHOVED_WINDUP_MS, Math.max(0, elapsedMs - approach));
  return elapsedMs - windup;
}
