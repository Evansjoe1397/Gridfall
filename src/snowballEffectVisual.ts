import * as THREE from 'three';

// Local +Z points at the target. Keep the tip at the origin for precise contact.
function frostCrystal() {
  const geometry = new THREE.OctahedronGeometry(1);
  const position = geometry.getAttribute('position');
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    position.setZ(i, z > 0 ? 0 : z < 0 ? -1 : -0.68);
    const color = z > 0 ? 0xffffff : z < 0 ? 0x98faff
      : position.getY(i) > 0 ? 0x85ecff : position.getX(i) > 0 ? 0x239dfd : 0x2559c9;
    colors.push(...new THREE.Color(color).toArray());
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
}

export class SnowballEffectVisual {
  readonly root = new THREE.Group();
  static readonly impactMs = 245;
  static readonly durationMs = SnowballEffectVisual.impactMs + 1150;
  private readonly bolt = new THREE.Group();
  private readonly crystal = frostCrystal();
  private readonly flash = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 6), new THREE.MeshBasicMaterial({
    color: 0x98faff, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  private readonly axis = new THREE.Vector3();
  private distance = 0;
  private readonly flakes: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private strength = 1;
  private startedAt = 0;
  private onImpact?: () => void;
  private impacted = false;
  private disposed = false;

  constructor(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3, consume: boolean,
    startedAt: number, onImpact: () => void, private readonly reusable = false) {
    this.bolt.name = 'Frostbolt';
    this.bolt.add(this.crystal);
    this.flakes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({
      color: 0xe6faff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false,
    }), 112);
    this.flakes.frustumCulled = false;
    this.flakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.flakes.count; i++) {
      this.flakes.setColorAt(i, new THREE.Color(i % 3 === 0 ? 0x489cff : i % 3 === 1 ? 0x83edff : 0xffffff));
    }
    this.root.name = 'SnowballEffectCast';
    this.root.add(this.bolt, this.flash, this.flakes);
    this.root.traverse(part => { part.raycast = () => {}; });
    this.start(scene, from, to, consume, startedAt, onImpact);
  }

  start(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3, consume: boolean, startedAt: number, onImpact: () => void) {
    this.from.copy(from);
    this.to.copy(to);
    this.strength = consume ? 1.3 : 1;
    this.startedAt = startedAt;
    this.onImpact = onImpact;
    this.impacted = false;
    const axis = this.axis.subVectors(to, from);
    this.distance = axis.length();
    axis.normalize();
    if (axis.lengthSq() < 0.001) axis.set(0, 0, 1);
    this.bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    this.flash.position.copy(to);
    this.flash.quaternion.copy(this.bolt.quaternion);
    scene.add(this.root);
    this.update(startedAt);
  }

  update(time: number): boolean {
    if (this.disposed || !this.root.parent) return false;
    const age = Math.max(0, time - this.startedAt);
    const hit = age >= SnowballEffectVisual.impactMs;
    if (age >= SnowballEffectVisual.durationMs) {
      if (!this.impacted) { this.impacted = true; this.onImpact?.(); }
      this.stop();
      return false;
    }
    const flight = Math.min(1, age / SnowballEffectVisual.impactMs);
    const burst = Math.max(0, age - SnowballEffectVisual.impactMs)
      / (SnowballEffectVisual.durationMs - SnowballEffectVisual.impactMs);

    // The tip moves immediately. Grow the shaft only into space already travelled.
    const travel = this.distance * flight;
    const length = Math.min(1.15 * this.strength, travel);
    const width = Math.min(0.18 * this.strength, length * 0.32);
    this.bolt.visible = !hit;
    this.bolt.position.lerpVectors(this.from, this.to, flight);
    this.crystal.scale.set(width, width, length);
    this.crystal.rotation.z = age * 0.009;
    this.flash.visible = hit && burst < 0.3;
    this.flash.scale.setScalar((0.12 + burst * 3.8) * this.strength);
    this.flash.material.opacity = Math.max(0, 1 - burst / 0.3) ** 2;

    this.flakes.visible = hit;
    if (!hit) return true;
    for (let i = 0; i < this.flakes.count; i++) {
      const f = (i + 0.5) / this.flakes.count;
      const angle = i * 2.399963;
      // Fixed launch directions keep the shards ballistic as they fall.
      const y = 1 - 2 * f;
      const radius = Math.sqrt(1 - y * y);
      const spread = (0.08 + (1 - (1 - burst) ** 4) * (0.55 + (i % 7) * 0.18)) * this.strength;
      this.dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
        .multiplyScalar(spread).add(this.to);
      this.dummy.position.y -= burst * burst * 1.4;
      this.dummy.rotation.set(angle + burst * 5, i * 0.8, angle * 0.7 + burst * 3);
      const size = (0.022 + (i % 5) * 0.012) * (1 - burst) ** 1.5 * this.strength;
      this.dummy.scale.set(size, size * (i % 3 === 0 ? 4 : 1.3), size);
      this.dummy.updateMatrix();
      this.flakes.setMatrixAt(i, this.dummy.matrix);
    }
    this.flakes.instanceMatrix.needsUpdate = true;
    if (!this.impacted) { this.impacted = true; this.onImpact?.(); }
    return true;
  }

  stop() {
    this.root.removeFromParent();
    this.onImpact = undefined;
    if (!this.reusable) this.dispose();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.onImpact = undefined;
    this.root.removeFromParent();
    this.root.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      for (const material of Array.isArray(part.material) ? part.material : [part.material]) material.dispose();
    });
    this.flakes.dispose();
  }
}
