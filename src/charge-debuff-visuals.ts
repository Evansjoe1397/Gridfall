import * as THREE from 'three';

export type ChargeDebuff = 'concussion' | 'stun';

type Point = [x: number, y: number, z: number];

/** Flat ribbon in the horizontal plane; width and brightness follow the callbacks. */
function ribbon(steps: number, point: (t: number) => Point, width: (t: number) => number, brightness: (t: number) => number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y, z] = point(t);
    const radius = Math.hypot(x, z) || 1;
    const half = width(t) / 2;
    for (const side of [-1, 1]) {
      positions.push(x + x / radius * half * side, y, z + z / radius * half * side);
      const shade = brightness(t);
      colors.push(shade, shade, shade);
    }
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

function glow(color: number, opacity: number) {
  // Additive black is invisible, so vertex colors fade the tapered tails.
  return new THREE.MeshBasicMaterial({ color, opacity, transparent: true, vertexColors: true, toneMapped: false,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
}

/** Pale green swooshes chasing each other, each with a bright head and a thin tail. */
function createStunVisual() {
  const group = new THREE.Group();
  for (const [index, radius] of [0.58, 0.46, 0.34].entries()) {
    const start = index * Math.PI * 2 / 3;
    const arc = (t: number): Point => {
      const angle = start + t * Math.PI * 1.25;
      const reach = radius * (0.86 + t * 0.14);
      return [Math.cos(angle) * reach, 0.05 * index + 0.05 * Math.sin(t * Math.PI), Math.sin(angle) * reach];
    };
    const taper = (t: number) => Math.sin(Math.PI * Math.min(1, t ** 1.8));
    group.add(
      new THREE.Mesh(ribbon(40, arc, (t) => 0.17 * taper(t), (t) => t), glow(0x35d889, 0.6)),
      new THREE.Mesh(ribbon(40, arc, (t) => 0.06 * taper(t), (t) => t), glow(0xdcffec, 0.95)),
    );
  }
  return group;
}

/** Orange jagged shock ring with four-point sparks, distinct from the smooth Stun arcs. */
function createConcussionVisual() {
  const group = new THREE.Group();
  const teeth = 9;
  const jagged = (t: number): Point => {
    const angle = t * Math.PI * 2;
    const reach = Math.round(t * teeth * 2) % 2 ? 0.37 : 0.55;
    return [Math.cos(angle) * reach, 0, Math.sin(angle) * reach];
  };
  group.add(
    new THREE.Mesh(ribbon(teeth * 2, jagged, () => 0.13, () => 1), glow(0xff6a12, 0.6)),
    new THREE.Mesh(ribbon(teeth * 2, jagged, () => 0.045, () => 1), glow(0xffd79a, 0.95)),
  );
  const star = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const reach = i % 2 ? 0.035 : 0.13;
    const angle = i * Math.PI / 4;
    if (i) star.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    else star.moveTo(reach, 0);
  }
  const starGeometry = new THREE.ShapeGeometry(star);
  for (let i = 0; i < 3; i++) {
    const spark = new THREE.Mesh(starGeometry, new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.95,
      toneMapped: false, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const angle = i * Math.PI * 2 / 3;
    spark.name = 'ConcussionSpark';
    spark.position.set(Math.cos(angle) * 0.7, 0.08, Math.sin(angle) * 0.7);
    group.add(spark);
  }
  return group;
}

/** One marker per character: Stun replaces Concussion instead of stacking with it. */
export class ChargeDebuffVisual {
  readonly root = new THREE.Group();
  private kind?: ChargeDebuff;
  private marker?: THREE.Group;
  private shownAt = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.root.name = 'ChargeDebuffVisual';
    scene.add(this.root);
  }

  set(kind: ChargeDebuff, time: number) {
    if (this.kind === kind) return;
    this.clearMarker();
    this.kind = kind;
    this.marker = kind === 'stun' ? createStunVisual() : createConcussionVisual();
    this.shownAt = time;
    this.root.add(this.marker);
  }

  update(time: number, head: THREE.Vector3, visible: boolean) {
    this.root.visible = visible;
    if (!this.marker || !visible) return;
    this.root.position.copy(head);
    const age = Math.max(0, time - this.shownAt);
    const appear = THREE.MathUtils.smoothstep(age, 0, 180);
    const stun = this.kind === 'stun';
    this.marker.rotation.y = stun ? -time * 0.0042 : time * 0.0016;
    // Concussion throbs like a shock wave; Stun keeps an even spin.
    this.marker.scale.setScalar(Math.max(0.001, appear) * (stun ? 1 : 1 + Math.sin(time * 0.009) * 0.1));
    for (const child of this.marker.children) if (child.name === 'ConcussionSpark') child.rotation.y = time * 0.006;
  }

  dispose() {
    this.clearMarker();
    this.scene.remove(this.root);
  }

  private clearMarker() {
    this.marker?.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    });
    this.marker?.removeFromParent();
    this.marker = undefined;
    this.kind = undefined;
  }
}
