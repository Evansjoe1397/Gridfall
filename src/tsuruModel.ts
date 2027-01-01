/** Tsuru's rigged figure: clips, glaive trail, impact effects. The rig comes from scripts/tsuru. */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { canAdvanceClip } from './animation-playback.ts';

export const TSURU_STRIKES = ['Cleave', 'Sweep', 'Thrust'] as const;
export const TSURU_GUARDS = ['Windmill', 'Veil', 'Parry'] as const;
export type TsuruStrike = typeof TSURU_STRIKES[number];
export type TsuruGuard = typeof TSURU_GUARDS[number];
export type TsuruMove = TsuruStrike | TsuruGuard | 'Wheel';
type TsuruClip = 'Idle' | 'Walk' | 'Run' | 'Fall' | TsuruMove;

export const tsuruMoves: readonly TsuruMove[] = [...TSURU_STRIKES, ...TSURU_GUARDS, 'Wheel'];
const clips: readonly TsuruClip[] = ['Idle', 'Walk', 'Run', 'Fall', ...tsuruMoves];
const loops = new Set<TsuruClip>(['Idle', 'Walk', 'Run']);
const locomotionSpeed: Partial<Record<TsuruClip, number>> = { Walk: 1.3, Run: 1.1 };

/** Contact frames, as authored in scripts/tsuru/perform.py. */
export const TSURU_HIT_SECONDS: Record<TsuruMove, number> = { Cleave: .68, Sweep: .62, Thrust: .54, Windmill: .45, Veil: .36, Parry: .34, Wheel: 1.32 };
/** While the blade leaves a trail. */
const trailWindows: Partial<Record<TsuruMove, readonly [number, number]>> = {
  Cleave: [.46, .84], Sweep: [.30, .92], Thrust: [.38, .72], Windmill: [.08, .98], Parry: [.62, .88], Wheel: [.34, 1.34],
};

export function tsuruStrike(cardId: string): TsuruStrike {
  return cardId === 'falling-heron' || cardId === 'attack-3' ? 'Cleave' : cardId === 'piercing-bill' || cardId === 'attack-2' ? 'Thrust' : 'Sweep';
}
export function tsuruGuard(cardId: string): TsuruGuard {
  return cardId === 'still-water' ? 'Windmill' : cardId === 'feather-veil' ? 'Veil' : 'Parry';
}

const CRIMSON = 0xff2a3c, GOLD = 0xffc760, PALE = 0xdfeaff;
const TRAIL_STEPS = 22, FEATHERS = 36, SPARKS = 28;
const BLADE_BASE = new THREE.Vector3(0, .86, 0), BLADE_TIP = new THREE.Vector3(0, 1.46, -.17);

type Burst = { kind: 'ring' | 'flash' | 'feathers' | 'sparks'; born: number; life: number; object: THREE.Object3D; velocities?: THREE.Vector3[]; size: number };

/** Every effect of one figure: created once, hidden between uses. */
class TsuruEffects {
  readonly root = new THREE.Group();
  private readonly trail: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly samples: { base: THREE.Vector3; tip: THREE.Vector3; age: number }[] = [];
  private readonly bursts: Burst[] = [];
  private readonly ringGeometry = new THREE.RingGeometry(.82, 1, 64);
  private readonly flashGeometry = new THREE.RingGeometry(.16, .52, 6);
  private readonly featherGeometry: THREE.BufferGeometry;
  private readonly sparkGeometry = new THREE.OctahedronGeometry(.028);

  constructor() {
    this.root.name = 'TsuruEffects';
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_STEPS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_STEPS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < TRAIL_STEPS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(index);
    geometry.setDrawRange(0, 0);
    this.trail = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.trail.frustumCulled = false;
    this.root.add(this.trail);

    // A small pointed vane with a crease along the quill.
    const shape = [0, -.5, 0, -.16, -.15, .03, 0, 0, -.02, .16, -.15, .03, -.11, .25, .025, 0, .2, -.015, .11, .25, .025, 0, .55, 0];
    this.featherGeometry = new THREE.BufferGeometry();
    this.featherGeometry.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
    this.featherGeometry.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4, 2, 3, 6, 2, 6, 5, 4, 5, 7, 5, 6, 7]);
    // Keep one hidden instance of every burst ready so shader warmup sees its material.
    for (const kind of ['ring', 'flash', 'feathers', 'sparks'] as const) this.bursts.push(this.make(kind));
  }

  private make(kind: Burst['kind']): Burst {
    const material = new THREE.MeshBasicMaterial({ color: PALE, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: kind === 'feathers' ? THREE.NormalBlending : THREE.AdditiveBlending });
    let object: THREE.Object3D;
    let velocities: THREE.Vector3[] | undefined;
    if (kind === 'ring' || kind === 'flash') object = new THREE.Mesh(kind === 'ring' ? this.ringGeometry : this.flashGeometry, material);
    else {
      const count = kind === 'feathers' ? FEATHERS : SPARKS;
      const mesh = new THREE.InstancedMesh(kind === 'feathers' ? this.featherGeometry : this.sparkGeometry, material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      velocities = Array.from({ length: count }, () => new THREE.Vector3());
      object = mesh;
    }
    object.visible = false;
    this.root.add(object);
    return { kind, born: 0, life: 0, object, velocities, size: 1 };
  }

  spawn(kind: Burst['kind'], position: THREE.Vector3, colour: number, life: number, size: number, time: number) {
    let burst = this.bursts.find(entry => entry.kind === kind && !entry.object.visible);
    if (!burst) this.bursts.push(burst = this.make(kind));
    burst.born = time;
    burst.life = life;
    burst.size = size;
    burst.object.visible = true;
    burst.object.position.copy(position);
    burst.object.rotation.set(kind === 'ring' ? -Math.PI / 2 : 0, 0, 0);
    ((burst.object as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(colour);
    burst.velocities?.forEach((velocity, i) => {
      const angle = i * 2.39996, up = (i % 7) / 7;
      const speed = (kind === 'sparks' ? 2.4 : 1.1) * (.55 + .45 * ((i * 13) % 11) / 11) * size;
      velocity.set(Math.cos(angle) * speed, (kind === 'sparks' ? .3 : .7) + up * speed * .8, Math.sin(angle) * speed);
    });
    this.animate(burst, time);
  }

  /** Record the blade this frame, or let the existing ribbon burn away. */
  sweep(base: THREE.Vector3 | null, tip: THREE.Vector3 | null, delta: number) {
    for (const sample of this.samples) sample.age += delta;
    if (base && tip) this.samples.unshift({ base: base.clone(), tip: tip.clone(), age: 0 });
    while (this.samples.length > TRAIL_STEPS || this.samples.length && this.samples[this.samples.length - 1].age > .20) this.samples.pop();
    const geometry = this.trail.geometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const colour = geometry.getAttribute('color') as THREE.BufferAttribute;
    this.samples.forEach((sample, i) => {
      const fade = Math.max(0, 1 - sample.age / .20) * (1 - i / TRAIL_STEPS);
      position.setXYZ(i * 2, sample.base.x, sample.base.y, sample.base.z);
      position.setXYZ(i * 2 + 1, sample.tip.x, sample.tip.y, sample.tip.z);
      colour.setXYZ(i * 2, fade * .55, fade * .03, fade * .08);
      colour.setXYZ(i * 2 + 1, fade, fade * .80, fade * .82);
    });
    position.needsUpdate = colour.needsUpdate = true;
    geometry.setDrawRange(0, Math.max(0, this.samples.length - 1) * 6);
    this.trail.visible = this.samples.length > 1;
  }

  update(time: number) {
    for (const burst of this.bursts) if (burst.object.visible) this.animate(burst, time);
  }

  private animate(burst: Burst, time: number) {
    const age = (time - burst.born) / 1000, k = age / burst.life;
    if (k >= 1) { burst.object.visible = false; return; }
    const material = (burst.object as THREE.Mesh).material as THREE.MeshBasicMaterial;
    if (burst.kind === 'ring') {
      const radius = .25 + burst.size * (1 - (1 - k) ** 3);
      burst.object.scale.setScalar(radius);
      material.opacity = (1 - k) ** 1.4;
    } else if (burst.kind === 'flash') {
      burst.object.scale.setScalar(burst.size * (.5 + 1.4 * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2)));
      burst.object.rotation.z = k * 1.8;
      material.opacity = (1 - k) ** 2;
    } else {
      const mesh = burst.object as THREE.InstancedMesh;
      const dummy = instanceScratch;
      burst.velocities!.forEach((velocity, i) => {
        const drag = burst.kind === 'feathers' ? (1 - Math.exp(-age * 2.6)) / 2.6 : age;
        dummy.position.copy(velocity).multiplyScalar(drag);
        if (burst.kind === 'feathers') {
          dummy.position.y -= .42 * age * age;
          dummy.position.x += Math.sin(age * 5 + i) * .07 * k;
          dummy.rotation.set(Math.sin(age * 4 + i) * .9, i + age * 2.2, Math.cos(age * 3 + i * 2) * 1.1);
          dummy.scale.setScalar(.22 * Math.min(1, age * 14) * (1 - k * .35));
        } else {
          dummy.position.y -= 3.4 * age * age;
          dummy.rotation.set(age * 9, i, age * 7);
          dummy.scale.setScalar(1 - k);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, colourScratch.setHex(burst.kind === 'feathers' && i % 4 === 0 ? 0x2a2c44 : burst.kind === 'feathers' && i % 9 === 0 ? CRIMSON : 0xffffff));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      material.opacity = Math.min(1, (1 - k) * 2.2);
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.trail.geometry.dispose();
    this.trail.material.dispose();
    for (const burst of this.bursts) {
      ((burst.object as THREE.Mesh).material as THREE.Material).dispose();
      if (burst.object instanceof THREE.InstancedMesh) burst.object.dispose();
    }
    for (const geometry of [this.ringGeometry, this.flashGeometry, this.featherGeometry, this.sparkGeometry]) geometry.dispose();
  }
}

const figures = new WeakMap<THREE.Object3D, TsuruFigure>();
export function tsuruFigure(root: THREE.Object3D) { return figures.get(root); }

export function createTsuruFigure(asset: Promise<GLTF>, track: (pending: Promise<void>) => void) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'TsuruBody';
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

  const figure = new TsuruFigure(root, body);
  figures.set(root, figure);
  track(asset.then(template => {
    if (figures.get(root) !== figure) return;
    figure.attach(template, root.userData.playerId);
    root.userData.deathAnimationAvailable = true;
  }).finally(() => { root.userData.characterModelLoadSettled = true; }));
  return root;
}

export function disposeTsuruFigure(root: THREE.Object3D) {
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

export class TsuruFigure {
  private mixer?: THREE.AnimationMixer;
  private readonly actions = new Map<TsuruClip, THREE.AnimationAction>();
  private current: TsuruClip = 'Idle';
  private deathEnd?: number;
  private eyes?: THREE.MeshStandardMaterial;
  private glaive?: THREE.Object3D;
  private heat = 0;
  private hitDone = true;
  private impact?: { callback: () => void; due: number };
  private readonly effects = new TsuruEffects();
  private readonly skeletons = new Set<THREE.Skeleton>();

  constructor(private readonly root: THREE.Group, private readonly body: THREE.Group) {
    root.add(this.effects.root);
  }

  attach(asset: GLTF, playerId?: string) {
    const model = cloneSkeleton(asset.scene);
    const mixer = new THREE.AnimationMixer(model);
    for (const name of clips) {
      const clip = THREE.AnimationClip.findByName(asset.animations, name);
      if (!clip) throw new Error(`Tsuru is missing the ${name} animation`);
      const action = mixer.clipAction(clip);
      if (!loops.has(name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      action.setEffectiveTimeScale(locomotionSpeed[name] ?? 1);
      this.actions.set(name, action);
    }
    model.traverse(child => {
      if (playerId) child.userData.playerId = playerId;
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      // The glaive and leaps leave the bind-pose bounds.
      child.frustumCulled = false;
      if (child instanceof THREE.SkinnedMesh) this.skeletons.add(child.skeleton);
      const source = child.material as THREE.Material;
      if (source.name === 'Tsuru eyes' && source instanceof THREE.MeshStandardMaterial) {
        this.eyes = source.clone();
        this.eyes.emissive.setHex(CRIMSON);
        this.eyes.emissiveIntensity = .6;
        child.material = this.eyes;
      }
    });
    this.glaive = model.getObjectByName('Glaive');
    this.body.add(model);
    this.mixer = mixer;
    this.actions.get(this.current)!.play();
    mixer.update(0);
  }

  private play(name: TsuruClip, fade = .16) {
    const previous = this.actions.get(this.current);
    const next = this.actions.get(name);
    this.current = name;
    if (!next) return;
    next.reset().setEffectiveWeight(1).play();
    if (previous && previous !== next) previous.crossFadeTo(next, fade, false);
  }

  /** Play a move. `impact` fires once, on the contact frame. */
  perform(name: TsuruMove, impact?: () => void) {
    if (this.deathEnd !== undefined) { impact?.(); return; }
    this.flushImpact();
    // A figure that is still loading keeps the authored timing on the wall clock.
    if (impact) this.impact = { callback: impact, due: performance.now() + TSURU_HIT_SECONDS[name] * 1000 };
    if (this.mixer) {
      this.hitDone = false;
      this.play(name, .10);
    }
  }

  private flushImpact() {
    const pending = this.impact;
    this.impact = undefined;
    pending?.callback();
  }

  die(time: number) {
    if (this.deathEnd !== undefined) return this.deathEnd;
    const action = this.actions.get('Fall');
    if (!action) return null;
    this.flushImpact();
    this.play('Fall');
    this.deathEnd = time + action.getClip().duration * 1000;
    return this.deathEnd;
  }

  get inCombat() { return Boolean(this.mixer) && !loops.has(this.current) && this.current !== 'Fall'; }
  get animationMixer() { return this.mixer; }
  get activeAction() { return this.actions.get(this.current); }

  update(delta: number, time: number, moving = false, fastRun = false, holdIdle = false, defeated = false) {
    if (!this.mixer) {
      if (this.impact && time >= this.impact.due) this.flushImpact();
      return;
    }
    if (!defeated && this.deathEnd !== undefined) {
      this.deathEnd = undefined;
      this.play('Idle');
    }
    if (this.deathEnd === undefined) {
      const action = this.actions.get(this.current)!;
      if (!this.inCombat || action.time >= action.getClip().duration || !canAdvanceClip(action)) {
        const next = moving ? fastRun ? 'Run' : 'Walk' : 'Idle';
        if (next !== this.current) this.play(next, this.inCombat ? .22 : .16);
      }
    }
    this.actions.get('Idle')!.paused = holdIdle && this.current === 'Idle';
    this.mixer.update(delta);
    this.updateEffects(delta, time);
  }

  private updateEffects(delta: number, time: number) {
    const move = this.inCombat ? this.current as TsuruMove : undefined;
    const seconds = move ? this.actions.get(move)!.time : 0;
    const window = move && trailWindows[move];
    const live = Boolean(window && this.glaive && seconds >= window[0] && seconds <= window[1]);
    if (live) {
      this.glaive!.updateWorldMatrix(true, false);
      this.root.updateWorldMatrix(true, false);
      this.root.worldToLocal(this.glaive!.localToWorld(bladeBase.copy(BLADE_BASE)));
      this.root.worldToLocal(this.glaive!.localToWorld(bladeTip.copy(BLADE_TIP)));
    }
    this.effects.sweep(live ? bladeBase : null, live ? bladeTip : null, delta);
    if (move && !this.hitDone && seconds >= TSURU_HIT_SECONDS[move]) {
      this.hitDone = true;
      this.burst(move, time);
      this.flushImpact();
    }
    if (!move && this.impact) this.flushImpact();
    this.effects.update(time);
    this.heat = THREE.MathUtils.damp(this.heat, move ? 1 : 0, 6, delta);
    if (this.eyes) this.eyes.emissiveIntensity = .6 + this.heat * (2.6 + .4 * Math.sin(time * .012));
  }

  /** Effects in board space; +z is the way she faces. */
  private burst(move: TsuruMove, time: number) {
    const at = (x: number, y: number, z: number) => burstPosition.set(x, y, z);
    const effects = this.effects;
    if (move === 'Cleave') {
      effects.spawn('ring', at(0, .07, 1.25), CRIMSON, .55, 1.15, time);
      effects.spawn('sparks', at(0, .25, 1.35), GOLD, .6, 1, time);
      effects.spawn('feathers', at(0, 1.2, .35), PALE, 1.2, .8, time);
    } else if (move === 'Sweep') {
      effects.spawn('ring', at(0, 1.25, 0), CRIMSON, .42, 1.5, time);
      effects.spawn('feathers', at(0, 1.5, 0), PALE, 1.3, 1.1, time);
    } else if (move === 'Thrust') {
      effects.spawn('flash', at(0, 1.45, 2.05), PALE, .38, 1, time);
      effects.spawn('sparks', at(0, 1.45, 2.05), CRIMSON, .45, .8, time);
    } else if (move === 'Windmill') {
      effects.spawn('flash', at(0, 1.5, .75), GOLD, .5, 1.6, time);
    } else if (move === 'Veil') {
      effects.spawn('feathers', at(0, 1.6, .35), PALE, 1.5, 1.2, time);
      effects.spawn('flash', at(0, 1.6, .65), PALE, .42, 1.2, time);
    } else if (move === 'Parry') {
      effects.spawn('flash', at(0, 2.05, .45), GOLD, .36, 1.1, time);
      effects.spawn('sparks', at(0, 2.05, .45), GOLD, .6, 1, time);
    } else {
      effects.spawn('ring', at(0, .08, .40), GOLD, .75, 2.5, time);
      effects.spawn('ring', at(0, .10, .40), CRIMSON, .95, 2.0, time);
      effects.spawn('sparks', at(0, .2, .45), GOLD, .7, 1.3, time);
      effects.spawn('feathers', at(0, .9, .1), PALE, 1.6, 1.5, time);
    }
  }

  dispose() {
    this.impact = undefined;
    this.mixer?.stopAllAction();
    if (this.mixer) this.mixer.uncacheRoot(this.mixer.getRoot());
    this.eyes?.dispose();
    this.effects.dispose();
    for (const skeleton of this.skeletons) skeleton.dispose();
  }
}

const instanceScratch = new THREE.Object3D();
const colourScratch = new THREE.Color();
const bladeBase = new THREE.Vector3();
const bladeTip = new THREE.Vector3();
const burstPosition = new THREE.Vector3();
