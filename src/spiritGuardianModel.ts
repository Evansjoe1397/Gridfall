import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addSpiritGuardianVisuals, spiritSurface } from './spiritGuardianVisuals.ts';

type Vec = [number, number, number];
type Parts = { ivory: THREE.BufferGeometry; gold: THREE.BufferGeometry; dark: THREE.BufferGeometry; light: THREE.BufferGeometry;
  robe: THREE.BufferGeometry; wings: THREE.BufferGeometry[]; lowerWings: THREE.BufferGeometry[]; halo: THREE.BufferGeometry; rays: THREE.BufferGeometry };

// Every Guardian draws the same sculpt. Disposing one only frees its GPU copy; Three.js uploads it again on demand.
let parts: Parts | undefined;

const flat = (geometry: THREE.BufferGeometry) => {
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  result.deleteAttribute('uv');
  return result;
};
const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(flat))!;
const place = (geometry: THREE.BufferGeometry, position: Vec, rotation: Vec = [0, 0, 0], scale: Vec = [1, 1, 1]) =>
  geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale)));
const lathe = (profile: [number, number][], segments = 32) =>
  new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(profile.length * 4), segments);
const limb = (from: Vec, to: Vec, r1: number, r2: number) => {
  const a = new THREE.Vector3(...from), direction = new THREE.Vector3(...to).sub(a), length = direction.length();
  return lathe([[0.001, -r1 * 0.7], [r1 * 0.85, -r1 * 0.25], [r1, length * 0.22], [r2, length * 0.9], [r2 * 0.6, length + r2 * 0.5], [0.001, length + r2 * 0.7]], 14)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())).translate(a.x, a.y, a.z);
};
const outline = (points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
const plate = (shape: THREE.Shape, depth: number, bevel = 0.012) =>
  new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14, steps: 1 });
/** Wrap a flat plate around the vertical axis so that shields and tassets catch the light. */
const bend = (geometry: THREE.BufferGeometry, amount: number) => {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setZ(i, position.getZ(i) - position.getX(i) ** 2 * amount);
  geometry.computeVertexNormals();
  return geometry;
};
const sun = (inner: number, outer: number, rays: number) => {
  const points: [number, number][] = [];
  for (let i = 0; i < rays * 2; i++) {
    const angle = i / (rays * 2) * Math.PI * 2 + Math.PI / 2, radius = i % 2 ? inner : i % 4 ? outer * 0.72 : outer;
    points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return outline(points);
};
const kite = (scale: number) => {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.45 * scale);
  shape.quadraticCurveTo(0.19 * scale, 0.43 * scale, 0.33 * scale, 0.31 * scale);
  shape.bezierCurveTo(0.36 * scale, 0, 0.2 * scale, -0.36 * scale, 0, -0.62 * scale);
  shape.bezierCurveTo(-0.2 * scale, -0.36 * scale, -0.36 * scale, 0, -0.33 * scale, 0.31 * scale);
  shape.quadraticCurveTo(-0.19 * scale, 0.43 * scale, 0, 0.45 * scale);
  return shape;
};

/** One cambered feather: quill, raised spine and a rounded, softly translucent tip. */
function feather(root: THREE.Vector3, angle: number, length: number, width: number, depth: number, side: number, tint: number) {
  const rows = 9, positions: number[] = [], colors: number[] = [], index: number[] = [];
  const along = new THREE.Vector2(Math.cos(angle), Math.sin(angle)), across = new THREE.Vector2(-along.y, along.x);
  const ivory = new THREE.Color(0xfff4da), amber = new THREE.Color(0xe0983a), color = new THREE.Color();
  for (let row = 0; row <= rows; row++) {
    const t = row / rows, half = width * Math.min(1, 0.28 + t * 2.6) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (t - 0.62) / 0.38) ** 2));
    // Feather tips curl gently downwards and away from the viewer.
    const droop = -t * t * length * 0.1;
    for (const edge of [-1, 0, 1]) {
      const x = root.x + along.x * length * t + across.x * half * edge;
      const y = root.y + along.y * length * t + across.y * half * edge + droop;
      positions.push(x * side, y, root.z + depth + (edge ? 0 : width * 0.28) - t * t * length * 0.12);
      color.copy(ivory).lerp(amber, Math.min(1, (1 - t) * 0.5 + (edge ? 0.16 : 0) + tint));
      colors.push(color.r, color.g, color.b, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2 * 0.5);
    }
    if (row === rows) continue;
    for (const column of [0, 1]) {
      const a = row * 3 + column, b = a + 1, c = a + 3, d = a + 4;
      index.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(index); geometry.computeVertexNormals();
  return geometry;
}

/** Shoulder at the origin; the wrist rises before long primaries fan outwards. */
function wing(side: number, size: number) {
  const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.17, 0.25, 0), new THREE.Vector3(0.4, 0.43, 0), new THREE.Vector3(0.6, 0.4, 0)]);
  const feathers: THREE.BufferGeometry[] = [];
  const row = (count: number, first: number, last: number, from: number, to: number, long: number, short: number, width: number, z: number, tint: number) => {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      feathers.push(feather(arm.getPoint(first + (last - first) * t), THREE.MathUtils.degToRad(from + (to - from) * t),
        long + (short - long) * t, width, z + i * 0.004, side, tint));
    }
  };
  row(10, 1, 0.68, 58, -52, 0.86, 0.8, 0.058, 0, 0);
  row(9, 0.68, 0.06, -58, -92, 0.76, 0.46, 0.06, 0.012, 0.03);
  row(11, 1, 0.5, 52, -60, 0.46, 0.42, 0.05, 0.06, 0.12);
  row(8, 0.55, 0.06, -62, -92, 0.4, 0.27, 0.05, 0.068, 0.14);
  row(13, 1, 0.04, 40, -88, 0.23, 0.17, 0.042, 0.105, 0.24);
  const bone = flat(new THREE.TubeGeometry(arm, 24, 0.036, 8));
  if (side < 0) {
    // Mirror and restore the winding.
    const position = bone.getAttribute('position');
    for (let i = 0; i < position.count; i += 3) {
      const triangle = [0, 2, 1].map(j => new THREE.Vector3().fromBufferAttribute(position, i + j));
      triangle.forEach((p, j) => position.setXYZ(i + j, -p.x, p.y, p.z));
    }
    bone.computeVertexNormals();
  }
  bone.translate(0, 0, 0.1);
  bone.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: bone.getAttribute('position').count }, () => [1, 0.72, 0.32, 1]).flat(), 4));
  return merge([...feathers, bone]).scale(size, size, size);
}

/** Pleated gown that dissolves into light above the seal. */
function robe() {
  const columns = 120, rows = 22, positions: number[] = [], colors: number[] = [], index: number[] = [];
  const top = new THREE.Color(0xf4e6c8), low = new THREE.Color(0xf0b65a), color = new THREE.Color();
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
    const t = row / rows, angle = column / columns * Math.PI * 2;
    const pleat = Math.sin(angle * 13 + Math.sin(angle * 3) * 0.8 + t * 0.7);
    const radius = 0.195 + 0.29 * t ** 1.25 + pleat * 0.034 * Math.min(1, t * 1.8) + Math.sin(angle * 4 + 1) * 0.022 * t;
    const back = Math.max(0, -Math.cos(angle)) * t * t * 0.16;
    positions.push(Math.sin(angle) * radius, 1.1 - t * (1.02 + Math.sin(angle * 5) * 0.035), Math.cos(angle) * radius * 0.88 - back);
    color.copy(top).lerp(low, t * 0.75).multiplyScalar(0.82 + pleat * 0.18);
    colors.push(color.r, color.g, color.b, 1 - THREE.MathUtils.smoothstep(t, 0.62, 1));
    if (row < rows && column < columns) {
      const a = row * (columns + 1) + column, b = a + 1, c = a + columns + 1, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(index); geometry.computeVertexNormals();
  return geometry;
}

function buildParts(): Parts {
  const ivory: THREE.BufferGeometry[] = [], gold: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], light: THREE.BufferGeometry[] = [];
  const ring = (radius: number, tube: number, position: Vec, scale: Vec = [1, 1, 1], rotation: Vec = [Math.PI / 2, 0, 0]) =>
    place(new THREE.TorusGeometry(radius, tube, 8, 36), [0, 0, 0], rotation).scale(...scale).translate(...position);

  // Cuirass, gorget and belt.
  dark.push(place(lathe([[0.17, 1], [0.165, 1.14], [0.2, 1.3], [0.1, 1.6], [0.085, 1.72]]), [0, 0, 0], [0, 0, 0], [1, 1, 0.8]));
  ivory.push(place(lathe([[0.18, 1.14], [0.205, 1.24], [0.262, 1.4], [0.255, 1.5], [0.17, 1.59], [0.1, 1.62]]), [0, 0, 0], [0, 0, 0], [1, 1, 0.78]));
  gold.push(ring(0.186, 0.02, [0, 1.15, 0], [1, 1, 0.8]), ring(0.196, 0.028, [0, 1.065, 0], [1, 1, 0.86]), ring(0.118, 0.022, [0, 1.625, 0], [1, 1, 0.9]));
  gold.push(place(plate(sun(0.05, 0.13, 8), 0.018, 0.006), [0, 1.42, 0.196], [-0.12, 0, 0]));
  light.push(place(new THREE.SphereGeometry(0.036, 14, 10), [0, 1.42, 0.226], [0, 0, 0], [1, 1, 0.6]));
  // Pointed fauld plates over the gown.
  const tasset = outline([[-0.075, 0.03], [0.075, 0.03], [0.085, -0.15], [0, -0.27], [-0.085, -0.15]]);
  const tassetRim = outline([[-0.09, 0.03], [0.09, 0.03], [0.102, -0.157], [0, -0.298], [-0.102, -0.157]]);
  for (let i = 0; i < 7; i++) {
    const angle = (i - 3) * 0.72 + Math.PI, turn = new THREE.Matrix4().makeRotationY(angle);
    ivory.push(place(bend(plate(tasset, 0.012), 1.6), [0, 1.04, 0.212], [-0.3, 0, 0]).applyMatrix4(turn));
    gold.push(place(bend(plate(tassetRim, 0.006, 0.005), 1.6), [0, 1.04, 0.2], [-0.3, 0, 0]).applyMatrix4(turn));
  }
  // Long tabard down the front, lifted clear of the pleats.
  const tabard = outline([[-0.085, 0], [0.085, 0], [0.115, -0.62], [0, -0.76], [-0.115, -0.62]]);
  const tabardRim = outline([[-0.1, 0], [0.1, 0], [0.134, -0.63], [0, -0.79], [-0.134, -0.63]]);
  dark.push(place(bend(plate(tabard, 0.008, 0.004), 1.2), [0, 1.05, 0.232], [-0.29, 0, 0]));
  gold.push(place(bend(plate(tabardRim, 0.004, 0.003), 1.2), [0, 1.05, 0.222], [-0.29, 0, 0]));
  gold.push(place(plate(sun(0.028, 0.075, 8), 0.008, 0.004), [0, 0.56, 0.405], [-0.29, 0, 0]));

  // Layered pauldrons and arms: right hand on the spear, left behind the shield.
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 3; layer++) {
      const radius = 0.158 - layer * 0.014;
      const cap = new THREE.SphereGeometry(radius, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.46);
      const transform = (g: THREE.BufferGeometry) => place(g, [side * (0.268 + layer * 0.047), 1.5 - layer * 0.067, 0], [0, 0, side * (-0.42 - layer * 0.2)], [1.02, 0.95, 1.04]);
      ivory.push(transform(cap));
      gold.push(transform(place(new THREE.TorusGeometry(radius * 0.99, 0.0115, 6, 32), [0, radius * 0.13, 0], [Math.PI / 2, 0, 0])));
    }
    gold.push(place(new THREE.ConeGeometry(0.03, 0.15, 8), [side * 0.33, 1.7, 0], [0, 0, side * -0.4]));
  }
  const rightElbow: Vec = [-0.46, 1.2, 0.02], rightHand: Vec = [-0.5, 1.2, 0.3], leftElbow: Vec = [0.44, 1.18, 0.06], leftHand: Vec = [0.36, 1.13, 0.31];
  dark.push(limb([-0.29, 1.46, 0], rightElbow, 0.075, 0.06), limb([0.29, 1.46, 0], leftElbow, 0.075, 0.06));
  ivory.push(limb(rightElbow, rightHand, 0.068, 0.05), limb(leftElbow, leftHand, 0.068, 0.05));
  gold.push(place(new THREE.SphereGeometry(0.066, 14, 10), rightElbow), place(new THREE.SphereGeometry(0.066, 14, 10), leftElbow));
  dark.push(place(new THREE.SphereGeometry(0.062, 14, 10), rightHand, [0, 0, 0], [1, 1.15, 1]), place(new THREE.SphereGeometry(0.058, 14, 10), leftHand));

  // Winged great helm; the face is a cross of light.
  ivory.push(place(lathe([[0.1, 1.68], [0.137, 1.71], [0.15, 1.82], [0.146, 1.92], [0.11, 2.01], [0.045, 2.055], [0.001, 2.065]]), [0, 0, 0], [0, 0, 0], [0.94, 1, 1.06]));
  gold.push(ring(0.148, 0.013, [0, 1.905, 0], [0.96, 1, 1.08]), ring(0.128, 0.014, [0, 1.7, 0], [0.96, 1, 1.06]));
  const crest = new THREE.Shape(); crest.moveTo(0.17, 1.9); crest.quadraticCurveTo(0.15, 2.13, -0.04, 2.19); crest.quadraticCurveTo(-0.17, 2.2, -0.25, 2.04); crest.quadraticCurveTo(-0.12, 2.09, -0.06, 2.03); crest.quadraticCurveTo(0.1, 2.03, 0.13, 1.9);
  gold.push(place(plate(crest, 0.016, 0.007), [-0.008, 0, 0], [0, -Math.PI / 2, 0]));
  dark.push(place(bend(new THREE.BoxGeometry(0.225, 0.062, 0.018, 12), 3), [0, 1.85, 0.152]), place(new THREE.BoxGeometry(0.052, 0.16, 0.018), [0, 1.785, 0.151]));
  light.push(place(bend(new THREE.BoxGeometry(0.19, 0.026, 0.018, 12), 3), [0, 1.85, 0.158]));
  light.push(place(new THREE.BoxGeometry(0.02, 0.125, 0.018), [0, 1.79, 0.158]));
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    gold.push(place(new THREE.ConeGeometry(0.022, 0.24 - i * 0.045, 6), [side * (0.165 + i * 0.012), 1.985 - i * 0.05, -0.05 - i * 0.012], [-0.35, 0, side * (-0.28 - i * 0.28)], [0.6, 1, 1.4]));
  }

  // Kite shield with a sunburst boss.
  const shield = (g: THREE.BufferGeometry) => place(g, [0.35, 1.08, 0.37], [-0.05, 0.3, 0]);
  gold.push(shield(bend(plate(kite(1), 0.02), 0.75)));
  ivory.push(shield(bend(plate(kite(0.88), 0.022), 0.75).translate(0, 0, 0.022)));
  gold.push(shield(plate(sun(0.085, 0.235, 16), 0.012, 0.006).translate(0, 0.05, 0.05)));
  gold.push(shield(place(new THREE.TorusGeometry(0.088, 0.017, 8, 32), [0, 0.05, 0.07])));
  light.push(shield(place(new THREE.SphereGeometry(0.072, 20, 12), [0, 0.05, 0.066], [0, 0, 0], [1, 1, 0.55])));

  // Spear: slim shaft, winged collar, broad blade with a burning core.
  const sx = -0.5, sz = 0.31;
  dark.push(place(new THREE.CylinderGeometry(0.02, 0.022, 1.98, 12), [sx, 1.19, sz]));
  for (const y of [0.24, 1.02, 1.38, 2.14]) gold.push(place(new THREE.CylinderGeometry(0.031, 0.031, 0.055, 14), [sx, y, sz]));
  gold.push(place(new THREE.ConeGeometry(0.03, 0.14, 10), [sx, 0.15, sz], [Math.PI, 0, 0]));
  const blade = outline([[0, 0.52], [0.055, 0.36], [0.085, 0.14], [0.045, 0.03], [0, 0], [-0.045, 0.03], [-0.085, 0.14], [-0.055, 0.36]]);
  ivory.push(place(plate(blade, 0.012, 0.014), [sx, 2.18, sz - 0.006]));
  light.push(place(plate(outline([[0, 0.4], [0.019, 0.17], [0, 0.07], [-0.019, 0.17]]), 0.05, 0.002), [sx, 2.18, sz - 0.025]));
  const barb = new THREE.Shape(); barb.moveTo(0, 0); barb.quadraticCurveTo(0.12, 0, 0.18, 0.15); barb.quadraticCurveTo(0.08, 0.07, 0, 0.09);
  for (const side of [0, Math.PI]) gold.push(place(plate(barb, 0.012, 0.005), [sx, 2.13, sz + (side ? 0.006 : -0.006)], [0, side, 0]));

  const spokes = Array.from({ length: 16 }, (_, i) => {
    const length = i % 2 ? 0.1 : 0.19;
    return place(new THREE.ConeGeometry(0.017, length, 4), [0, 0.36 + length / 2, 0], [0, 0, 0], [1, 1, 0.4]).applyMatrix4(new THREE.Matrix4().makeRotationZ(i / 16 * Math.PI * 2));
  });
  return {
    ivory: merge(ivory), gold: merge(gold), dark: merge(dark), light: merge(light), robe: robe(),
    wings: [wing(-1, 0.88), wing(1, 0.88)], lowerWings: [wing(-1, 0.6), wing(1, 0.6)],
    halo: merge([new THREE.TorusGeometry(0.31, 0.016, 8, 64), new THREE.TorusGeometry(0.255, 0.006, 6, 64)]), rays: merge(spokes),
  };
}

/** Celestial sentinel. Level 2 stands taller; level 3 gains a second pair of wings and a crown of rays. */
export function createSpiritGuardian(level: number): THREE.Group {
  const sculpt = parts ??= buildParts();
  const root = new THREE.Group();
  const add = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, order: number, parent: THREE.Object3D = root) => {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.renderOrder = order; parent.add(mesh); return mesh;
  };
  const surface = (parameters: THREE.MeshStandardMaterialParameters) => spiritSurface(new THREE.MeshStandardMaterial({ transparent: true, ...parameters }));
  // The arena has no environment map, so moderate metalness keeps the armour bright.
  const ivory = surface({ color: 0xf5ead2, roughness: 0.34, metalness: 0.18, emissive: 0x6b4a1c, emissiveIntensity: 0.28 });
  const gold = surface({ color: 0xe9a93a, roughness: 0.27, metalness: 0.5, emissive: 0x8a4a08, emissiveIntensity: 0.5 });
  const dark = surface({ color: 0x7d1c2b, roughness: 0.58, metalness: 0.12, emissive: 0x3a0810, emissiveIntensity: 0.4 });
  const cloth = surface({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, emissive: 0x7a4c18, emissiveIntensity: 0.3 });
  const plumage = surface({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x8a5a20, emissiveIntensity: 0.38 });
  const light = new THREE.MeshBasicMaterial({ color: 0xfff0b4, transparent: true });
  const haloLight = new THREE.MeshBasicMaterial({ color: 0xffd36e, transparent: true, depthWrite: false, side: THREE.DoubleSide });

  add('GuardianArmour', sculpt.ivory, ivory, 1); add('GuardianGilding', sculpt.gold, gold, 1); add('GuardianLeather', sculpt.dark, dark, 1);
  add('GuardianLight', sculpt.light, light, 1);
  for (const lower of level >= 3 ? [true, false] : [false]) for (const [index, side] of [-1, 1].entries()) {
    const pivot = new THREE.Group(); pivot.name = `GuardianWing${lower ? 'Lower' : ''}${side}`;
    pivot.userData = { side, lower };
    pivot.position.set(side * 0.1, lower ? 1.24 : 1.42, lower ? -0.21 : -0.16);
    root.add(pivot);
    add('GuardianPlumage', (lower ? sculpt.lowerWings : sculpt.wings)[index], plumage, 2, pivot);
  }
  add('GuardianRobe', sculpt.robe, cloth, 3);
  const halo = new THREE.Group(); halo.name = 'GuardianHalo'; halo.position.set(0, 1.92, -0.17); root.add(halo);
  add('GuardianHaloRing', sculpt.halo, haloLight, 4, halo);
  if (level >= 3) add('GuardianHaloRays', sculpt.rays, haloLight, 4, halo);
  const glow = new THREE.PointLight(0xffc74f, level >= 2 ? 4.5 : 3, 5); glow.position.set(0, 1.5, 0.7); root.add(glow);
  root.scale.setScalar(level >= 2 ? 1.13 : 0.88);
  addSpiritGuardianVisuals(root);

  // Pick a simple volume instead of testing every feather on pointer movement.
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 2.3, 12), new THREE.MeshBasicMaterial({ visible: false }));
  hit.name = 'CharacterHitArea'; hit.position.y = 1.15; root.add(hit);
  return root;
}
