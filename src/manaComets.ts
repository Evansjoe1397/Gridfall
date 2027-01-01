import * as THREE from 'three';

/** Logan can store this much Mana (see grantMana in shared/game.ts). */
export const MANA_COMETS = 3;
const RADIUS = .47, TAIL = 1.2; // Metres at the model's own size, and radians of the orbit that a tail covers.
const ORBIT_MS = 7_000, ARRIVAL_MS = 420;
const palettes = {
  generate: { core: 0xd2f4ff, dust: 0x3f97ff, coma: 0x86d6ff, ice: 0xb8e6ff, glow: 0x1d4f78 },
  consume: { core: 0xf3e2ff, dust: 0x8b3cff, coma: 0xbf93ff, ice: 0xdcc2ff, glow: 0x4c1f86 },
};
type Mode = keyof typeof palettes;

/** Repeatable, so that every comet has the same sparks in every match. */
function numbers(seed: number) {
  return () => (seed = seed * 16_807 % 2_147_483_647) / 2_147_483_647;
}

/** A point `angle` radians along the orbit from the comet's head. Its tail lies at negative angles. */
function along(angle: number, radius = RADIUS, height = 0) {
  return new THREE.Vector3(radius * Math.cos(angle), height, -radius * Math.sin(angle));
}

/** Everything that glows, in one draw: dust and core of the tail, two streamers, the coma and sparks. Alpha fades per vertex. */
function createLight(mode: Mode) {
  const { core, dust, coma } = palettes[mode];
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const tint = new THREE.Color();
  const surface = (rows: THREE.Vector3[][], color: number, alpha: (row: number) => number) => {
    const start = positions.length / 3, width = rows[0].length;
    tint.set(color);
    rows.forEach((row, i) => row.forEach(point => { positions.push(...point.toArray()); colors.push(tint.r, tint.g, tint.b, alpha(i)); }));
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < width; j++) {
      const a = start + i * width + j, b = start + i * width + (j + 1) % width;
      indices.push(a, b, b + width, a, b + width, a + width);
    }
  };
  const tail = (color: number, from: number, to: number, squash: number, length: number, strength: number, lift = 0, out = 0) => {
    const steps = 20, sides = 14;
    surface(Array.from({ length: steps + 1 }, (_, i) => {
      const f = i / steps, width = (from + (to - from) * f ** .8) * (1 + .05 * Math.sin(f * 17));
      return Array.from({ length: sides }, (_, k) => {
        const a = k / sides * Math.PI * 2;
        return along(-length * f, RADIUS + out * f + width * Math.cos(a), lift * f + width * squash * Math.sin(a));
      });
    }), color, i => strength * (1 - i / steps) ** 1.5);
  };
  // Nested skins of dust make its edge soft.
  for (const [size, strength] of [[1.25, .07], [1, .10], [.72, .12]]) tail(dust, .040 * size, .082 * size, .62, TAIL, strength, .045, .030);
  for (let i = 7; i >= 0; i--) {
    const size = .036 + .0052 * i, rings = 12, sides = 20;
    surface(Array.from({ length: rings + 1 }, (_, row) => {
      const a = row / rings * Math.PI, back = -Math.cos(a) * size * (row < rings / 2 ? 1 : 1.9); // Drawn out towards the tail like a drop.
      return Array.from({ length: sides }, (_, k) => {
        const b = k / sides * Math.PI * 2;
        return new THREE.Vector3(RADIUS + Math.sin(a) * size * Math.cos(b), Math.sin(a) * size * Math.sin(b), back);
      });
    }), coma, () => .085 - .006 * i);
  }
  tail(core, .024, .006, 1, TAIL * .80, .5);
  tail(core, .010, .003, 1, TAIL * .62, .5, .045, .010);
  tail(core, .009, .003, 1, TAIL * .55, .5, -.030, .015);
  const random = numbers(3);
  tint.set(core);
  for (let i = 0; i < 9; i++) {
    const f = .1 + random() * .85, size = .0075 * (1.15 - .6 * f), spread = .07 * (f + .3);
    const point = along(-TAIL * f, RADIUS + (random() - .5) * spread, .03 * f + (random() - .5) * spread), start = positions.length / 3;
    for (const [x, y, z] of [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]]) {
      positions.push(point.x + x * size * .5, point.y + y * size, point.z + z * size * .5); colors.push(tint.r, tint.g, tint.b, .9);
    }
    for (let k = 0; k < 4; k++) indices.push(start, start + 1 + k, start + 1 + (k + 1) % 4, start + 5, start + 1 + (k + 1) % 4, start + 1 + k);
  }
  return new THREE.BufferGeometry().setIndex(indices)
    .setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)).setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
}

/** An uneven lump of ice, darker in its hollows. */
function createIce() {
  const ice = new THREE.SphereGeometry(.031, 24, 16), position = ice.getAttribute('position'), random = numbers(5);
  const bumps = Array.from({ length: 14 }, () => ({
    at: new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize(), size: random() * .58 - .28,
  }));
  const point = new THREE.Vector3(), direction = new THREE.Vector3(), colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    direction.copy(point.fromBufferAttribute(position, i)).normalize();
    const height = 1 + bumps.reduce((sum, bump) => sum + Math.exp(6 * (direction.dot(bump.at) - 1)) * bump.size, 0);
    point.multiplyScalar(height); position.setXYZ(i, point.x, point.y, point.z);
    const shade = THREE.MathUtils.clamp(.3 + 1.5 * (height - .62), .3, 1); colors.push(shade, shade, shade);
  }
  ice.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  ice.computeVertexNormals();
  return ice;
}

/** Stored Mana, shown as comets that circle Logan on one tilted path: one for each point, none at zero. */
export class ManaComets {
  readonly root = new THREE.Group();
  readonly comets: THREE.Group[] = [];
  private readonly ice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3 });
  private readonly arrivedAt: number[] = [];
  private count = 0;

  constructor(scale: number) {
    this.root.name = 'ManaCometAura';
    this.root.scale.setScalar(scale);
    this.root.position.set(0, 1.02, .02).multiplyScalar(scale);
    this.root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(.16, 1, .20).normalize());
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
      side: THREE.DoubleSide, forceSinglePass: true });
    const rock = createIce(), lights = { generate: createLight('generate'), consume: createLight('consume') };
    for (let i = 0; i < MANA_COMETS; i++) {
      const comet = new THREE.Group(), head = new THREE.Mesh(rock, this.ice);
      comet.name = `ManaComet${i + 1}`; comet.visible = false;
      head.name = 'ManaCometHead'; head.position.x = RADIUS;
      comet.add(head, ...(Object.keys(palettes) as Mode[]).map(mode => {
        const light = new THREE.Mesh(lights[mode], glow);
        light.name = mode; light.renderOrder = 1;
        return light;
      }));
      // Scenery around him, not part of his body: never in the way of a click.
      for (const part of comet.children) { part.raycast = () => {}; part.userData.characterEffect = true; }
      this.comets.push(comet); this.root.add(comet);
    }
    this.paint('generate');
  }

  private paint(mode: Mode) {
    this.ice.color.set(palettes[mode].ice); this.ice.emissive.set(palettes[mode].glow);
    for (const comet of this.comets) for (const light of comet.children.slice(1)) light.visible = light.name === mode;
  }

  /** Blue while he stores Mana, violet on the turn he spends it. */
  show(count: number, consume: boolean, now = performance.now()) {
    this.comets.forEach((comet, i) => {
      comet.visible = i < count;
      if (i < count && i >= this.count) this.arrivedAt[i] = now;
    });
    this.count = count;
    this.paint(consume ? 'consume' : 'generate');
  }

  update(time: number) {
    if (!this.count) return;
    this.comets.forEach((comet, i) => {
      if (!comet.visible) return;
      // Thirds of one path: the number reads at a glance and the comets never meet.
      comet.rotation.y = (time / ORBIT_MS + i / MANA_COMETS) * Math.PI * 2;
      comet.position.y = Math.sin(time * .0013 + i * 2.1) * .035;
      comet.scale.setScalar(THREE.MathUtils.clamp((time - this.arrivedAt[i]) / ARRIVAL_MS, .01, 1));
      comet.children[0].rotation.set(time * .0009 + i, time * .0013, 0);
    });
  }
}
