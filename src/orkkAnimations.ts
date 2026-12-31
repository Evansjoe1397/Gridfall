import * as THREE from 'three';
import { removeLeapForwardMotion } from './orkk-leap.ts';

type OrkkClip = {
  /** Name of the clip inside public/models/da-orkh-optimized-skill03.glb. */
  clip: string;
  /** Plays once and holds its last pose; the game then returns him to idle. Omit for a loop. */
  once?: true;
  speed?: number;
  /** Uses only the first frames of the clip, at 24 frames per second. */
  frames?: number;
  /** Moves the whole clip so it starts where he stands when idle. */
  centred?: true;
  /** Removes forward travel, for moves the board performs itself. */
  inPlace?: true;
};

/**
 * Every animation Da Orkk can play. All of his looks share one skeleton and take their clips from
 * the classic model's file, so one row here reaches every look. See docs/orkk-animations.md.
 */
export const ORKK_ANIMATIONS = {
  IdleWithShield: { clip: 'DaOrkh_Idle_With_Shield' },
  IdleNoShield: { clip: 'DaOrkh_Idle_No_Shield' },
  // One board square needs only the first step cycle, not the full multi-step source clip.
  CasualWalk: { clip: 'DaOrkh_Casual_Walk', centred: true, frames: 33, speed: 1.2 },
  Walking: { clip: 'DaOrkh_Walking', centred: true, speed: 1.1 },
  Running: { clip: 'DaOrkh_Running', centred: true, speed: 1.1 },
  Encourage: { clip: 'DaOrkh_Skill_01', once: true },
  ShieldThrow: { clip: 'DaOrkh_Shield_Throw', once: true },
  CharacterAttack: { clip: 'DaOrkh_Skill_03', once: true },
  BoxAttack: { clip: 'DaOrkh_Base_UUID', once: true, frames: 45, speed: 1.4 },
  Leap: { clip: 'Leap', once: true, inPlace: true },
  Dead: { clip: 'DaOrkh_Dead', once: true },
  // npm run orkk:add-animation adds new rows above this line.
} as const satisfies Record<string, OrkkClip>;

export type OrkkAnimationName = keyof typeof ORKK_ANIMATIONS;
/** Animations playOrkkOneShot accepts. Dead is excluded because it never returns to idle. */
export type OrkkOneShot = Exclude<{
  [Name in OrkkAnimationName]: typeof ORKK_ANIMATIONS[Name] extends { once: true } ? Name : never
}[OrkkAnimationName], 'Dead'>;

const FPS = 24;
const WALKING_FRAMES = 24.8;
const RUNNING_FRAMES_PER_CELL = 8;
const BASE_ATTACK_IMPACT_FRAME = 23;
export const ORKK_BASE_ATTACK_IMPACT_MS = BASE_ATTACK_IMPACT_FRAME / FPS * 1000 / ORKK_ANIMATIONS.BoxAttack.speed;

export function orkkMovementDuration(travelSquares: number, fastRun = false) {
  const { CasualWalk, Walking, Running } = ORKK_ANIMATIONS;
  if (!fastRun && travelSquares <= 1) return CasualWalk.frames / FPS / CasualWalk.speed * 1000;
  if (!fastRun && travelSquares === 2) return WALKING_FRAMES / FPS / Walking.speed * 1000;
  return travelSquares * RUNNING_FRAMES_PER_CELL / FPS / Running.speed * 1000;
}

function alignLocomotionRoot(source: THREE.AnimationClip, idle: THREE.AnimationClip) {
  const clip = source.clone();
  const idleHips = idle.tracks.find((track) => track.name.endsWith('Hips.position'));
  const movingHips = clip.tracks.find((track) => track.name.endsWith('Hips.position'));
  if (!idleHips || !movingHips || idleHips.getValueSize() !== 3 || movingHips.getValueSize() !== 3) return clip;
  const offsetX = idleHips.values[0] - movingHips.values[0];
  const offsetZ = idleHips.values[2] - movingHips.values[2];
  for (let index = 0; index < movingHips.values.length; index += 3) {
    movingHips.values[index] += offsetX;
    movingHips.values[index + 2] += offsetZ;
  }
  return clip;
}

/** Prepares one action per row for a figure wearing any look. */
export function createOrkkActions(mixer: THREE.AnimationMixer, animations: readonly THREE.AnimationClip[]) {
  const clips = new Map(animations.map(clip => [clip.name, clip]));
  const missing = Object.values(ORKK_ANIMATIONS).filter(({ clip }) => !clips.has(clip));
  if (missing.length) throw new Error(`Da Orkk GLB is missing: ${missing.map(({ clip }) => clip).join(', ')}`);
  const used = new Set<THREE.AnimationClip>();
  const idle = clips.get(ORKK_ANIMATIONS.IdleWithShield.clip)!;
  return Object.fromEntries(Object.entries<OrkkClip>(ORKK_ANIMATIONS).map(([name, row]) => {
    let clip = clips.get(row.clip)!;
    if (row.centred) clip = alignLocomotionRoot(clip, idle);
    if (row.inPlace) clip = removeLeapForwardMotion(clip, clips.get(ORKK_ANIMATIONS.IdleNoShield.clip)!);
    if (row.frames) clip = THREE.AnimationUtils.subclip(clip, `${row.clip}_First_${row.frames}_Frames`, 0, row.frames, FPS);
    if (used.has(clip)) clip = clip.clone(); // The mixer keeps one action per clip, and rows may share one.
    used.add(clip);
    const action = mixer.clipAction(clip);
    action.timeScale = row.speed ?? 1;
    if (row.once) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; }
    return [name, action];
  })) as Record<OrkkAnimationName, THREE.AnimationAction>;
}
