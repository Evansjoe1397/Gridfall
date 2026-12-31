import * as THREE from 'three';
import type { MerylinLook } from '../shared/merylin-look.ts';
import type { MerylinWeapon } from './merylinWeapons.ts';

/** Everything that differs between Merylin's selectable models. */
export interface MerylinRig {
  look: MerylinLook;
  label: string;
  scale: number;
  /** Ground-contact foot speeds measured on the rig, units/second before scaling. */
  stanceSpeed: { Casual_Walk: number; Running: number };
  clips: readonly string[];
  loops: readonly string[];
  attackClip: Record<MerylinWeapon, string>;
  /** Gaits for a drawn sword; the unarmed ones serve both when absent. */
  armedGait?: { Casual_Walk: string; Running: string };
  performances: readonly [string, string];
  /** Classic clips drift from the square; the newer ones were authored in place. */
  pinRoot: boolean;
  /** Seconds of blending between clips. Zero cuts, as the classic clips expect. */
  fade: number;
}

export const CLASSIC_MERYLIN: MerylinRig = {
  look: 'classic', label: 'Classic', scale: 2.5 / 1.7,
  stanceSpeed: { Casual_Walk: 0.6364168525, Running: 4.3751138449 },
  clips: ['Idle', 'Idle_Wielding', 'Casual_Walk', 'Running', 'Dead', 'Alert', 'Alert_Wielding', 'Boom_Dance', 'You_Groove', 'Attack_Swing', 'Attack_DoubleSwing', 'Attack'],
  loops: ['Idle', 'Idle_Wielding', 'Casual_Walk', 'Running'],
  attackClip: { frostmourne: 'Attack_Swing', sting: 'Attack_DoubleSwing', excalibur: 'Attack', moonlight: 'Attack_Swing', lightbringer: 'Attack' },
  performances: ['Boom_Dance', 'You_Groove'],
  pinRoot: true, fade: 0,
};

/** Built by scripts/merylin. A planted foot covers 2 * reach in stance * period seconds. */
export const STARWEAVER_MERYLIN: MerylinRig = {
  look: 'starweaver', label: 'Starweaver', scale: 1,
  stanceSpeed: { Casual_Walk: 2 * .28 / (.56 * .84), Running: 2 * .38 / (.31 * .56) },
  clips: ['Idle', 'Idle_Wielding', 'Casual_Walk', 'Walk_Wielding', 'Running', 'Run_Wielding', 'Dead', 'Alert', 'Alert_Wielding', 'Stargazing', 'Moon_Waltz',
    'Attack_Frostmourne', 'Attack_Sting', 'Attack_Excalibur', 'Attack_Moonlight', 'Attack_Lightbringer'],
  loops: ['Idle', 'Idle_Wielding', 'Casual_Walk', 'Walk_Wielding', 'Running', 'Run_Wielding'],
  attackClip: { frostmourne: 'Attack_Frostmourne', sting: 'Attack_Sting', excalibur: 'Attack_Excalibur', moonlight: 'Attack_Moonlight', lightbringer: 'Attack_Lightbringer' },
  armedGait: { Casual_Walk: 'Walk_Wielding', Running: 'Run_Wielding' },
  performances: ['Stargazing', 'Moon_Waltz'],
  pinRoot: false, fade: .18,
};

export const MERYLIN_RIGS: Record<MerylinLook, MerylinRig> = { classic: CLASSIC_MERYLIN, starweaver: STARWEAVER_MERYLIN };

/** Blade and edge directions, grip centre and size of each sword mesh, in its own units. */
const swords: Record<MerylinWeapon, { blade: number[]; edge: number[]; grip: number; offset: number; scale: number }> = {
  frostmourne: { blade: [0, 0, -1], edge: [1, 0, 0], grip: -.68, offset: 0, scale: .819 },
  sting: { blade: [-1, 0, 0], edge: [0, 1, 0], grip: -.62, offset: 0, scale: .465 },
  excalibur: { blade: [0, -1, 0], edge: [1, 0, 0], grip: -.66, offset: .008, scale: .95 },
  moonlight: { blade: [-.707, -.707, 0], edge: [.713, -.701, 0], grip: -.5, offset: -.007, scale: 1.248 },
  lightbringer: { blade: [1, 0, 0], edge: [0, 1, 0], grip: -.32, offset: .12, scale: 1.471 },
};
const placements: Record<Exclude<MerylinWeapon, 'frostmourne'>, readonly string[]> = {
  sting: ['idle', 'running'], excalibur: ['idle', 'running', 'attack'],
  moonlight: ['idle', 'alert', 'casual', 'running', 'attack'], lightbringer: ['idle', 'alert', 'casual', 'running', 'attack'],
};

/**
 * Seat the shared swords in the Starweaver's palm. Her rig carries a Grip bone whose +Y runs up the
 * blade, so one placement serves every clip. Call it in the bind pose, before any clip plays.
 */
export function fitStarweaverSwords(model: THREE.Object3D, weapons: Record<MerylinWeapon, THREE.Object3D>) {
  model.updateMatrixWorld(true);
  const hand = model.getObjectByName('RightHand')!, forearm = model.getObjectByName('RightForeArm')!, grip = model.getObjectByName('Grip')!;
  const centre = grip.getWorldPosition(new THREE.Vector3());
  const up = new THREE.Vector3().setFromMatrixColumn(grip.matrixWorld, 1).normalize();
  const knuckles = hand.getWorldPosition(new THREE.Vector3()).sub(forearm.getWorldPosition(new THREE.Vector3()));
  knuckles.addScaledVector(up, -knuckles.dot(up)).normalize();
  const palm = new THREE.Matrix4().makeBasis(up, knuckles, new THREE.Vector3().crossVectors(up, knuckles)).setPosition(centre);
  const toHand = hand.matrixWorld.clone().invert();
  for (const [name, sword] of Object.entries(swords) as [MerylinWeapon, typeof swords[MerylinWeapon]][]) {
    const blade = new THREE.Vector3().fromArray(sword.blade).normalize();
    const edge = new THREE.Vector3().fromArray(sword.edge);
    edge.addScaledVector(blade, -edge.dot(blade)).normalize();
    const local = new THREE.Matrix4().makeBasis(blade, edge, new THREE.Vector3().crossVectors(blade, edge)).transpose();
    const placed = toHand.clone().multiply(palm).multiply(new THREE.Matrix4().makeScale(sword.scale, sword.scale, sword.scale))
      .multiply(new THREE.Matrix4().makeTranslation(-sword.grip, -sword.offset, 0)).multiply(local);
    const root = weapons[name];
    let mesh: THREE.Object3D = root;
    root.traverse(child => { if (mesh === root && child instanceof THREE.Mesh) mesh = child; });
    // Express the placement for the node that carries the mesh, however deep the mesh sits.
    for (let node: THREE.Object3D | null = mesh; node && node !== root; node = node.parent) {
      node.updateMatrix();
      placed.multiply(node.matrix.clone().invert());
    }
    placed.decompose(root.position, root.quaternion, root.scale);
    root.updateMatrix();
    if (name !== 'frostmourne') {
      for (const key of placements[name]) root.userData[`${name}_${key}_matrix`] = root.matrix.toArray();
    }
  }
}
