import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { canAdvanceClip } from './animation-playback.ts';

/** Release times are authored in scripts/kazka/animate.py. */
export const KAZKA_RELEASE_SECONDS = { Qombucha: 1.12, Escalation: 1.16, Mockingjay: 1.0, Attack: .42 } as const;
export type KazkaCast = keyof typeof KAZKA_RELEASE_SECONDS;
export type KazkaOneShot = KazkaCast | 'Ward' | 'Narrate';
export const VESPER_RELEASE_SECONDS = { Rake: .39, Dive: .61 } as const;
export type VesperStrike = keyof typeof VESPER_RELEASE_SECONDS;
export const vesperStrike = (card: string): VesperStrike => card === 'attack-3' ? 'Dive' : 'Rake';
export const vesperMoves = ['Rake', 'Mantle', 'Dive', 'Parry', 'Zenith'] as const;
type FigureMove = KazkaOneShot | typeof vesperMoves[number];
type KazkaClip = 'Idle' | 'Walk' | 'Run' | 'Fall' | FigureMove;

const clips: readonly KazkaClip[] = ['Idle', 'Walk', 'Run', 'Qombucha', 'Escalation', 'Mockingjay', 'Attack', 'Ward', 'Narrate', 'Fall'];
const loops = new Set<KazkaClip>(['Idle', 'Walk', 'Run']);
export type KazkaGait = 'Walk' | 'Run';
/** Backward speed of a planted foot, board units per second: 2 * reach / (stance * period) in scripts/kazka/animate.py. */
export const KAZKA_STANCE_SPEED: Record<KazkaGait, number> = { Walk: 1.5385, Run: 3.7333 };
/** Her usual playback rate; it keeps short moves brisk without lengthening the stride under the gown. */
const pace: Record<KazkaGait, number> = { Walk: 1.15, Run: 1.2 };
/** Vesper shares this figure class but not her stride, so keeps their own playback rates. */
const vesperPace: Record<KazkaGait, number> = { Walk: 1.45, Run: 1.15 };
export function vesperGait(squares: number, fastRun = false): KazkaGait {
  return fastRun || squares > 2 ? 'Run' : 'Walk';
}
/** Board time for Vesper and Tsuru moves. */
export function legacyMovementDuration(squares: number, fastRun = false) {
  return fastRun || squares > 2 ? 200 + squares * 300 : 240 + squares * 520;
}
/** Eyes burn crimson as she attacks, blue as she defends and gold as she narrates. */
const moods: Partial<Record<KazkaClip, number>> = {
  Rake: 0x30ffe1, Dive: 0x30ffe1, Zenith: 0xffc65c, Mantle: 0x30ffe1, Parry: 0x30ffe1,
  Qombucha: 0xffa02e, Escalation: 0xff1432, Mockingjay: 0xff4a24, Attack: 0xff1432, Ward: 0x209bff, Narrate: 0xffc65c,
};

export function kazkaCast(cardId: string): KazkaCast {
  return cardId === 'qombucha' ? 'Qombucha' : cardId === 'escalation' ? 'Escalation' : cardId === 'mockingjay' ? 'Mockingjay' : 'Attack';
}

export function kazkaGait(squares: number, fastRun = false): KazkaGait {
  return !fastRun && squares <= 1 ? 'Walk' : 'Run';
}

export function kazkaMovementDuration(squares: number, fastRun = false) {
  const gait = kazkaGait(squares, fastRun);
  return Math.max(1, squares) * 1.92 / (KAZKA_STANCE_SPEED[gait] * pace[gait]) * 1000;
}

const figures = new WeakMap<THREE.Object3D, KazkaFigure>();
export function kazkaFigure(root: THREE.Object3D) { return figures.get(root); }

export function createKazkaFigure(asset: Promise<GLTF>, track: (pending: Promise<void>) => void, vesper = false) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'KazkaBody';
  root.add(body);
  root.userData.player = true;
  root.userData.facingSide = 'positive-z';
  root.userData.characterModelLoadSettled = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(.76, .90, 48),
    new THREE.MeshBasicMaterial({ color: 0x72dcff, side: THREE.DoubleSide, transparent: true, opacity: .9 }));
  ring.name = 'TargetRing';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .035;
  ring.visible = false;
  root.add(ring);

  const figure = new KazkaFigure(body, vesper);
  figures.set(root, figure);
  track(asset.then(template => {
    if (figures.get(root) !== figure) return;
    figure.attach(template, root.userData.playerId);
    root.userData.deathAnimationAvailable = true;
  }).finally(() => { root.userData.characterModelLoadSettled = true; }));
  return root;
}

export function disposeKazkaFigure(root: THREE.Object3D) {
  const figure = figures.get(root);
  if (!figure) return;
  figures.delete(root);
  figure.dispose();
  for (const child of root.children) {
    if (child instanceof THREE.Mesh && child.name === 'TargetRing') {
      child.geometry.dispose(); child.material.dispose();
    }
  }
}

export class KazkaFigure {
  private mixer?: THREE.AnimationMixer;
  private readonly actions = new Map<KazkaClip, THREE.AnimationAction>();
  private current: KazkaClip = 'Idle';
  private deathEnd?: number;
  private irises?: THREE.MeshStandardMaterial;
  private readonly hands: THREE.Object3D[] = [];
  private readonly skeletons = new Set<THREE.Skeleton>();
  /** Always lit in the scene graph: changing the light count would recompile shaders. */
  private readonly glow = new THREE.PointLight(0xff1737, 0, 1.9);
  private readonly mood = new THREE.Color(0x481920);
  private heat = 0;

  constructor(private readonly body: THREE.Group, private readonly vesper = false) {
    this.glow.name = 'KazkaEyeLight';
    this.glow.position.set(0, 2.12, .42);
    body.add(this.glow);
  }

  attach(asset: GLTF, playerId?: string) {
    const model = cloneSkeleton(asset.scene);
    const mixer = new THREE.AnimationMixer(model);
    const required: readonly KazkaClip[] = this.vesper ? ['Idle', 'Walk', 'Run', 'Fall', ...vesperMoves] : clips;
    for (const name of required) {
      const clip = THREE.AnimationClip.findByName(asset.animations, name);
      if (!clip) throw new Error(`${this.vesper ? 'Vesper' : 'Kazka'} is missing the ${name} animation`);
      const action = mixer.clipAction(clip);
      if (!loops.has(name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      action.setEffectiveTimeScale(name === 'Walk' || name === 'Run' ? (this.vesper ? vesperPace : pace)[name] : 1);
      this.actions.set(name, action);
    }
    model.traverse(child => {
      if (playerId) child.userData.playerId = playerId;
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      // Raised arms and the flying train leave the bind-pose bounds.
      child.frustumCulled = false;
      if (child instanceof THREE.SkinnedMesh) this.skeletons.add(child.skeleton);
      const source = child.material as THREE.Material;
      if (source.name === 'Kazka irises' && source instanceof THREE.MeshStandardMaterial) {
        this.irises = source.clone();
        this.irises.emissiveMap = source.map;
        this.irises.emissive.setHex(0x000000);
        child.material = this.irises;
      }
    });
    for (const name of ['LeftHand', 'RightHand']) this.hands.push(model.getObjectByName(name)!);
    this.body.add(model);
    this.mixer = mixer;
    this.actions.get(this.current)!.play();
    mixer.update(0);
  }

  private play(name: KazkaClip, fade = .16) {
    const previous = this.actions.get(this.current);
    const next = this.actions.get(name);
    if (!next) return;
    this.current = name;
    next.reset().setEffectiveWeight(1).play();
    if (previous && previous !== next) previous.crossFadeTo(next, fade, false);
  }

  perform(name: FigureMove) {
    if (this.mixer && this.deathEnd === undefined) this.play(name, .10);
  }

  die(time: number) {
    if (this.deathEnd !== undefined) return this.deathEnd;
    const action = this.actions.get('Fall');
    if (!action) return null;
    this.play('Fall');
    this.deathEnd = time + action.getClip().duration * 1000;
    return this.deathEnd;
  }

  get inCombat() { return Boolean(this.mixer) && !loops.has(this.current) && this.current !== 'Fall'; }
  get animationMixer() { return this.mixer; }
  get activeAction() { return this.actions.get(this.current); }

  /** Seconds into the named cast, or undefined once another clip owns the rig. */
  castTime(name: KazkaCast | VesperStrike) {
    return this.mixer && this.current === name ? this.actions.get(name)!.time : undefined;
  }

  /** World position between the palms, or of the leading right palm. */
  palm(target: THREE.Vector3, right = false) {
    const [a, b] = this.hands;
    if (!a || !b) return this.body.localToWorld(target.set(0, 1.6, .45));
    b.getWorldPosition(target);
    if (!right) target.add(a.getWorldPosition(palmScratch)).multiplyScalar(.5);
    return target;
  }

  /** `speed` is her board speed; the stride follows it so planted feet stay put. */
  update(delta: number, time: number, gait?: KazkaGait, holdIdle = false, defeated = false, speed?: number) {
    if (!this.mixer) return;
    if (!defeated && this.deathEnd !== undefined) {
      this.deathEnd = undefined;
      this.play('Idle');
    }
    if (this.deathEnd === undefined) {
      const action = this.actions.get(this.current)!;
      if (!this.inCombat || action.time >= action.getClip().duration || !canAdvanceClip(action)) {
        const next = gait ?? 'Idle';
        if (next !== this.current) this.play(next, this.inCombat ? .22 : .16);
        if (gait) this.actions.get(gait)!.setEffectiveTimeScale(speed ? THREE.MathUtils.clamp(speed / KAZKA_STANCE_SPEED[gait], .5, 2) : (this.vesper ? vesperPace : pace)[gait]);
      }
    }
    this.actions.get('Idle')!.paused = holdIdle && this.current === 'Idle';
    this.mixer.update(delta);
    const mood = moods[this.current];
    if (mood !== undefined) this.mood.setHex(mood);
    this.heat = THREE.MathUtils.damp(this.heat, mood === undefined ? 0 : 1, 7, delta);
    const pulse = this.heat * (.86 + .14 * Math.sin(time * .011));
    this.glow.color.copy(this.mood);
    this.glow.intensity = pulse * 1.1;
    if (this.irises) {
      this.irises.emissive.copy(this.mood);
      this.irises.emissiveIntensity = pulse * 3.2;
    }
  }

  dispose() {
    this.mixer?.stopAllAction();
    if (this.mixer) this.mixer.uncacheRoot(this.mixer.getRoot());
    this.irises?.dispose();
    for (const skeleton of this.skeletons) skeleton.dispose();
    this.glow.dispose();
  }
}

const palmScratch = new THREE.Vector3();
