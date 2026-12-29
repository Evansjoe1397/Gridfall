import * as THREE from 'three';
import { canAdvanceClip } from './animation-playback.ts';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

type Phylacteries = { might: boolean; ritual: boolean; wisdom: boolean };
export type WrecknaCombatClip = 'Cast' | 'Ward';
type Clip = 'Hover' | 'Glide' | WrecknaCombatClip | 'Fall';

const clips: readonly Clip[] = ['Hover', 'Glide', 'Cast', 'Ward', 'Fall'];
const glowSurfaces = [
  { name: 'Might oxblood enamel', key: 'might', color: 0xc51523, intensity: 0.95 },
  { name: 'Might ruby channels', key: 'might', color: 0xff392b, intensity: 3.0 },
  { name: 'Ritual brocade', key: 'ritual', color: 0xffac37, intensity: .58 },
  { name: 'Ritual gilt embroidery', key: 'ritual', color: 0xffc65c, intensity: 2.4 },
  { name: 'Wisdom crown silver', key: 'wisdom', color: 0x289edc, intensity: 1.2 },
  { name: 'Wisdom witchfire', key: 'wisdom', color: 0x60ddff, intensity: 3.8 },
] as const;

const figures = new WeakMap<THREE.Group, WrecknaFigure>();
export function wrecknaFigure(root: THREE.Group) { return figures.get(root); }

export function createWrecknaFigure(color: number, asset: Promise<GLTF>, track: (pending: Promise<void>) => void) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'WrecknaBody';
  root.add(body);
  root.userData.player = true;
  root.userData.facingSide = 'positive-z';
  root.userData.characterModelLoadSettled = false;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.56, .65, .12, 32),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .65 }));
  base.name = 'WrecknaBase';
  base.position.y = .10;
  const ring = new THREE.Mesh(new THREE.RingGeometry(.72, .88, 48),
    new THREE.MeshBasicMaterial({ color: 0x72dcff, side: THREE.DoubleSide, transparent: true, opacity: .9 }));
  ring.name = 'TargetRing';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .035;
  ring.visible = false;
  root.add(base, ring);

  const figure = new WrecknaFigure();
  figures.set(root, figure);
  track(asset.then(template => {
    if (!figures.has(root)) return;
    figure.attach(body, template, root.userData.playerId);
    root.userData.deathAnimationAvailable = true;
  }).finally(() => { root.userData.characterModelLoadSettled = true; }));
  return root;
}

export function disposeWrecknaFigure(root: THREE.Group) {
  const figure = figures.get(root);
  if (!figure) return;
  figures.delete(root);
  figure.dispose();
  // The base and targeting ring are the only instance-owned geometries.
  for (const child of root.children) {
    if (child instanceof THREE.Mesh && (child.name === 'WrecknaBase' || child.name === 'TargetRing')) {
      child.geometry.dispose(); child.material.dispose();
    }
  }
}

class WrecknaFigure {
  private mixer?: THREE.AnimationMixer;
  private actions = new Map<Clip, THREE.AnimationAction>();
  private current: Clip = 'Hover';
  private deathEnd?: number;
  private readonly flags: Phylacteries = { might: false, ritual: false, wisdom: false };
  private readonly glows: { material: THREE.MeshStandardMaterial; key: keyof Phylacteries;
    color: THREE.Color; intensity: number; baseColor: THREE.Color; baseIntensity: number }[] = [];
  private readonly lights = new Map<keyof Phylacteries, THREE.PointLight>();
  private readonly skeletons = new Set<THREE.Skeleton>();

  attach(body: THREE.Group, asset: GLTF, playerId?: string) {
    const model = cloneSkeleton(asset.scene);
    const mixer = new THREE.AnimationMixer(model);
    for (const name of clips) {
      const clip = THREE.AnimationClip.findByName(asset.animations, name);
      if (!clip) throw new Error(`Wreckna is missing the ${name} animation`);
      const action = mixer.clipAction(clip);
      if (name !== 'Hover' && name !== 'Glide') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(name, action);
    }
    const clones = new Map<THREE.Material, THREE.Material>();
    const localMaterial = (source: THREE.Material) => {
      const surface = glowSurfaces.find(entry => entry.name === source.name);
      if (!surface || !(source instanceof THREE.MeshStandardMaterial)) return source;
      const prior = clones.get(source);
      if (prior) return prior;
      const material = source.clone();
      clones.set(source, material);
      this.glows.push({ material, key: surface.key, color: new THREE.Color(surface.color), intensity: surface.intensity,
        baseColor: material.emissive.clone(), baseIntensity: material.emissiveIntensity });
      return material;
    };
    model.traverse(child => {
      if (playerId) child.userData.playerId = playerId;
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.material = Array.isArray(child.material) ? child.material.map(localMaterial) : localMaterial(child.material);
      if (child instanceof THREE.SkinnedMesh) this.skeletons.add(child.skeleton);
    });
    // Small bone-mounted lights put coloured spill on the metalwork and lining.
    for (const [key, joint, color, offset] of [
      ['might', 'RightForeArm', 0xff2638, [.08, .10, .06]],
      ['wisdom', 'Head', 0x26bfff, [0, .21, .05]],
      ['ritual', 'Cape', 0xffbb52, [0, .28, .23]],
    ] as const) {
      const light = new THREE.PointLight(color, 0, 1.45);
      light.name = `Wreckna-${key}-light`;
      light.position.fromArray(offset);
      model.getObjectByName(joint)!.add(light);
      this.lights.set(key, light);
    }

    body.add(model);
    this.mixer = mixer;
    this.actions.get(this.current)!.play();
    mixer.update(0);
    this.refreshGlow(1);
  }

  setPhylacteries(might: boolean, wisdom: boolean, ritual: boolean) {
    Object.assign(this.flags, { might, wisdom, ritual });
    this.refreshGlow(1);
  }

  private refreshGlow(pulse: number) {
    for (const [key, light] of this.lights) {
      light.visible = this.flags[key];
      light.intensity = (key === 'might' ? .52 : .8) * pulse;
    }
    for (const surface of this.glows) {
      const active = this.flags[surface.key];
      surface.material.emissive.copy(active ? surface.color : surface.baseColor);
      surface.material.emissiveIntensity = active ? surface.intensity * pulse : surface.baseIntensity;
    }
  }

  private play(name: Clip) {
    const previous = this.actions.get(this.current);
    const next = this.actions.get(name);
    this.current = name;
    if (!next) return;
    next.reset().setEffectiveWeight(1).play();
    if (previous && previous !== next) previous.crossFadeTo(next, .10, false);
  }

  combat(name: WrecknaCombatClip) {
    if (this.deathEnd === undefined) this.play(name);
  }

  die(time: number) {
    if (this.deathEnd !== undefined) return this.deathEnd;
    const action = this.actions.get('Fall');
    if (!action) return null;
    this.play('Fall');
    this.deathEnd = time + action.getClip().duration * 1000;
    return this.deathEnd;
  }

  get inCombat() { return Boolean(this.mixer) && (this.current === 'Cast' || this.current === 'Ward'); }
  get animationMixer() { return this.mixer; }
  get activeAction() { return this.actions.get(this.current); }

  update(delta: number, time: number, moving = false, holdIdle = false, defeated = false) {
    if (!this.mixer) return;
    if (!defeated && this.deathEnd !== undefined) {
      this.deathEnd = undefined;
      this.play('Hover');
    }
    if (this.deathEnd === undefined) {
      const action = this.actions.get(this.current)!;
      if (!this.inCombat || action.time >= action.getClip().duration || !canAdvanceClip(action)) {
        const next = moving ? 'Glide' : 'Hover';
        if (next !== this.current) this.play(next);
      }
    }
    this.actions.get('Hover')!.paused = holdIdle && this.current === 'Hover';
    this.mixer.update(delta);
    if (this.flags.might || this.flags.ritual || this.flags.wisdom) this.refreshGlow(1 + .12 * Math.sin(time * .006));
  }

  dispose() {
    this.mixer?.stopAllAction();
    if (this.mixer) this.mixer.uncacheRoot(this.mixer.getRoot());
    for (const surface of this.glows) surface.material.dispose();
    for (const skeleton of this.skeletons) skeleton.dispose();
    for (const light of this.lights.values()) light.dispose();
  }
}
