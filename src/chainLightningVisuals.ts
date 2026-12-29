import * as THREE from 'three';

export const CHAIN_LIGHTNING_TRAVEL_MS = 130;
export const CHAIN_LIGHTNING_STRIKE_MS = 320;

type Batch = THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
type Strand = { start: THREE.Vector3; end: THREE.Vector3; core: Batch; glow: Batch; count: number; width: number; seed: number; startProgress: number; endProgress: number };
type LightningData = { strands: Strand[]; flash: THREE.Mesh; sparks: Batch[]; light: THREE.PointLight; tick: number };
const maxSegments = 36;
const pose = new THREE.Object3D();
const up = new THREE.Vector3(0, 1, 0);
const direction = new THREE.Vector3();
const previous = new THREE.Vector3();
const next = new THREE.Vector3();
const side = new THREE.Vector3();
const vertical = new THREE.Vector3();

function noise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

const sparkDirections = Array.from({ length: 12 }, (_, index) =>
  new THREE.Vector3(noise(index + 31), noise(index + 47), noise(index + 63)).normalize());

function additive(color: number) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}

function batch(geometry: THREE.CylinderGeometry, material: THREE.MeshBasicMaterial, capacity: number) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.boundingSphere = new THREE.Sphere();
  return mesh;
}

/** World-space lightning built from narrow tubes, so width is reliable on WebGL. */
export function createChainLightning(): THREE.Mesh {
  const root = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ visible: false }));
  root.name = 'ChainLightning';
  const tube = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  const halo = new THREE.CylinderGeometry(2.8, 2.8, 1, 5, 1, true);
  const forkCore = additive(0x9eb9ff), forkGlow = additive(0x8653ff);
  const strands: Strand[] = [];
  // Segments within a strand always have identical colors and opacity. Reveal
  // the prefix of each instance buffer as the discharge travels to its target.
  for (let i = 0; i < 5; i++) {
    const core = batch(tube, i ? forkCore : additive(0xebfaff), maxSegments);
    const glow = batch(halo, i ? forkGlow : additive(0x528bff), maxSegments);
    const startProgress = i ? 0.22 + (i - 1) * 0.17 : 0;
    strands.push({ core, glow, start: new THREE.Vector3(), end: new THREE.Vector3(), count: 0,
      width: i ? 0.009 : 0.025, seed: i ? i + 12 : 1, startProgress, endProgress: i ? startProgress + 0.13 : 1 });
    root.add(core, glow);
  }
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), additive(0xd8eaff));
  const spark = new THREE.CylinderGeometry(0.012, 0.004, 1, 4);
  const sparks = [batch(spark, additive(0x9fe7ff), 6), batch(spark, additive(0xb597ff), 6)];
  const light = new THREE.PointLight(0x739aff, 0, 3.4);
  root.add(flash, ...sparks, light);
  root.userData.lightning = { strands, flash, sparks, light, tick: -1 } satisfies LightningData;
  return root;
}

export function aimChainLightning(root: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
  const data = root.userData.lightning as LightningData;
  root.position.copy(from);
  const destination = data.flash.position.subVectors(to, from);
  data.tick = -1;
  data.flash.visible = false;
  data.light.position.copy(destination);
  data.light.intensity = 0;
  for (let i = 0; i < data.strands.length; i++) {
    const strand = data.strands[i];
    strand.start.copy(destination).multiplyScalar(strand.startProgress);
    strand.end.copy(destination);
    if (i) {
      next.set(noise(i + 2) * 0.55, noise(i + 10) * 0.5, noise(i + 16) * 0.55);
      strand.end.copy(strand.start).addScaledVector(destination, 0.13).add(next);
    }
    const length = strand.start.distanceTo(strand.end);
    strand.count = THREE.MathUtils.clamp(Math.ceil(length / 0.22), 4, maxSegments);
    // Include the full path and jitter even if only the first tube is visible.
    const bounds = strand.core.boundingSphere!;
    bounds.center.lerpVectors(strand.start, strand.end, 0.5);
    bounds.radius = length * 0.5 + 0.4;
    strand.glow.boundingSphere!.copy(bounds);
    strand.core.visible = strand.glow.visible = false;
  }
  for (const spark of data.sparks) {
    spark.visible = false;
    spark.boundingSphere!.set(destination, 1);
  }
}

export function updateChainLightning(root: THREE.Mesh, elapsed: number): void {
  const data = root.userData.lightning as LightningData;
  const tick = Math.floor(elapsed / 45);
  const travel = Math.min(1, elapsed / CHAIN_LIGHTNING_TRAVEL_MS);
  const fade = 1 - THREE.MathUtils.smoothstep(elapsed, CHAIN_LIGHTNING_TRAVEL_MS + 35, CHAIN_LIGHTNING_STRIKE_MS);
  const pulse = (0.72 + Math.sin(elapsed * 0.055) * 0.28) * fade;
  data.strands.forEach((strand, strandIndex) => {
    if (tick !== data.tick) {
      direction.subVectors(strand.end, strand.start).normalize();
      side.crossVectors(direction, up);
      if (side.lengthSq() < 0.001) side.set(1, 0, 0);
      side.normalize(); vertical.crossVectors(side, direction).normalize();
      previous.copy(strand.start);
      for (let index = 0; index < strand.count; index++) {
        const t = (index + 1) / strand.count;
        const envelope = Math.sin(t * Math.PI);
        const seed = strand.seed * 19 + index * 7 + tick * 31;
        next.copy(strand.start).lerp(strand.end, t)
          .addScaledVector(side, noise(seed) * envelope * 0.18)
          .addScaledVector(vertical, noise(seed + 1) * envelope * 0.12);
        direction.subVectors(next, previous);
        pose.position.copy(previous).add(next).multiplyScalar(0.5);
        pose.scale.set(strand.width, direction.length(), strand.width);
        pose.quaternion.setFromUnitVectors(up, direction.normalize());
        pose.updateMatrix();
        strand.core.setMatrixAt(index, pose.matrix);
        strand.glow.setMatrixAt(index, pose.matrix);
        previous.copy(next);
      }
      strand.core.instanceMatrix.needsUpdate = strand.glow.instanceMatrix.needsUpdate = true;
    }
    const strandProgress = (travel - strand.startProgress) / (strand.endProgress - strand.startProgress);
    const count = THREE.MathUtils.clamp(Math.ceil(strandProgress * strand.count), 0, strand.count);
    strand.core.count = strand.glow.count = count;
    strand.core.visible = strand.glow.visible = count > 0;
    strand.core.material.opacity = pulse * (strandIndex ? 0.6 : 1);
    strand.glow.material.opacity = pulse * 0.24;
  });
  data.tick = tick;
  const impactElapsed = elapsed - CHAIN_LIGHTNING_TRAVEL_MS;
  const burst = THREE.MathUtils.clamp(impactElapsed / (CHAIN_LIGHTNING_STRIKE_MS - CHAIN_LIGHTNING_TRAVEL_MS), 0, 1);
  data.flash.visible = impactElapsed >= 0;
  data.flash.scale.setScalar(1 + Math.sin(burst * Math.PI) * 1.5);
  (data.flash.material as THREE.MeshBasicMaterial).opacity = (1 - burst) * 0.8;
  data.light.intensity = data.flash.visible ? (1 - burst) * 3.5 : 0;
  for (const spark of data.sparks) {
    spark.visible = data.flash.visible;
    spark.material.opacity = (1 - burst) ** 2;
  }
  if (!data.flash.visible) return;
  pose.scale.set(1, 0.06 + (1 - burst) * 0.18, 1);
  for (let i = 0; i < sparkDirections.length; i++) {
    const vector = sparkDirections[i];
    pose.position.copy(data.flash.position).addScaledVector(vector, 0.12 + burst * 0.62);
    pose.quaternion.setFromUnitVectors(up, vector);
    pose.updateMatrix();
    data.sparks[i % 2].setMatrixAt(Math.floor(i / 2), pose.matrix);
  }
  for (const spark of data.sparks) spark.instanceMatrix.needsUpdate = true;
}
