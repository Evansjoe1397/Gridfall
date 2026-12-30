import * as THREE from 'three';

const DURATION_MS = 1500;
const DUST_MS = 650;
const CHIPS_MS = 700;
const CRACKS = 9;
const PUFFS = 14;
const CHIPS = 16;

/** Repeatable variety without calling the rules' random source. */
const vary = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Jagged tapered cracks, kept inside one board Square. */
function crackGeometry() {
  const positions: number[] = [];
  const indices: number[] = [];
  const steps = 5;
  for (let crack = 0; crack < CRACKS; crack++) {
    const base = (crack + vary(crack) * 0.6) / CRACKS * Math.PI * 2;
    const length = 0.5 + vary(crack + 20) * 0.32;
    const first = positions.length / 3;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const angle = base + (step ? (vary(crack * 7 + step) - 0.5) * 0.4 : 0);
      const reach = 0.05 + length * t;
      const half = 0.045 * (1 - t) + 0.002;
      const x = Math.cos(angle) * reach, z = Math.sin(angle) * reach;
      positions.push(x - Math.sin(base) * half, 0, z + Math.cos(base) * half, x + Math.sin(base) * half, 0, z - Math.cos(base) * half);
      if (step < steps) {
        const a = first + step * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Da Orkk's landing: cracked ground, a low dust wave and stone chips. Purely cosmetic. */
export class LeapImpactVisual {
  readonly root = new THREE.Group();
  private readonly crackMaterial = new THREE.MeshBasicMaterial({ color: 0x120c08, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private readonly dustMaterial = new THREE.MeshBasicMaterial({ color: 0xb09a7c, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  private readonly chipMaterial = new THREE.MeshBasicMaterial({ color: 0x6d6253 });
  private readonly cracks = new THREE.Mesh(crackGeometry(), this.crackMaterial);
  private readonly wave = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 40), this.dustMaterial);
  private readonly puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 1), this.dustMaterial, PUFFS);
  private readonly chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.07), this.chipMaterial, CHIPS);
  private readonly dummy = new THREE.Object3D();
  private disposed = false;

  constructor(scene: THREE.Scene, position: THREE.Vector3, private readonly startedAt: number) {
    this.root.name = 'LeapImpact';
    this.root.position.copy(position);
    this.cracks.position.y = 0.03;
    this.wave.rotation.x = -Math.PI / 2;
    this.wave.position.y = 0.05;
    // Instances travel outside their initial bounds.
    this.puffs.frustumCulled = this.chips.frustumCulled = false;
    this.root.add(this.cracks, this.wave, this.puffs, this.chips);
    this.root.traverse((child) => { child.raycast = () => {}; });
    scene.add(this.root);
    this.update(startedAt);
  }

  update(time: number): boolean {
    if (this.disposed) return false;
    const age = Math.max(0, time - this.startedAt);
    if (age >= DURATION_MS) { this.dispose(); return false; }

    this.cracks.scale.setScalar(0.35 + 0.65 * THREE.MathUtils.smoothstep(age, 0, 90));
    this.crackMaterial.opacity = 0.85 * (1 - THREE.MathUtils.smoothstep(age, 800, DURATION_MS));

    const dust = Math.min(1, age / DUST_MS);
    const spread = 1 - (1 - dust) ** 3;
    this.wave.visible = this.puffs.visible = dust < 1;
    this.dustMaterial.opacity = 0.42 * (1 - dust);
    this.wave.scale.setScalar(0.3 + spread * 0.95);
    for (let i = 0; i < PUFFS; i++) {
      const angle = (i + vary(i + 40) * 0.5) / PUFFS * Math.PI * 2;
      const reach = 0.3 + spread * (0.6 + vary(i + 60) * 0.3);
      this.dummy.position.set(Math.cos(angle) * reach, 0.08 + spread * (0.12 + vary(i + 80) * 0.2), Math.sin(angle) * reach);
      this.dummy.rotation.set(0, angle, 0);
      this.dummy.scale.setScalar(0.5 + spread * (0.8 + vary(i) * 0.5));
      this.dummy.updateMatrix();
      this.puffs.setMatrixAt(i, this.dummy.matrix);
    }
    this.puffs.instanceMatrix.needsUpdate = true;

    const flight = Math.min(1, age / CHIPS_MS);
    this.chips.visible = flight < 1;
    for (let i = 0; i < CHIPS; i++) {
      const angle = i * 2.39996;
      const reach = 0.25 + flight * (0.45 + vary(i + 100) * 0.4);
      const height = (0.45 + vary(i + 120) * 0.55) * 4 * flight * (1 - flight);
      this.dummy.position.set(Math.cos(angle) * reach, 0.04 + height, Math.sin(angle) * reach);
      this.dummy.rotation.set(flight * 9 + i, flight * 7, i);
      this.dummy.scale.setScalar((0.6 + vary(i + 140) * 0.8) * (1 - THREE.MathUtils.smoothstep(flight, 0.75, 1)));
      this.dummy.updateMatrix();
      this.chips.setMatrixAt(i, this.dummy.matrix);
    }
    this.chips.instanceMatrix.needsUpdate = true;
    return true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    for (const mesh of [this.cracks, this.wave, this.puffs, this.chips]) mesh.geometry.dispose();
    this.puffs.dispose();
    this.chips.dispose();
    for (const material of [this.crackMaterial, this.dustMaterial, this.chipMaterial]) material.dispose();
  }
}
