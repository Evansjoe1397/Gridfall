import * as THREE from 'three';
import { rewardCard } from './swamp-pickups.ts';
import { shareModelGeometry } from './model-resources.ts';

// Keep the ironwork and painted wood of the arena GLB. Cave in the inset
// panels behind the broken planks, and buckle the rim at one corner.
const dentedShells = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
export function dentedShell(source: THREE.BufferGeometry) {
  const cached = dentedShells.get(source);
  if (cached) return cached;
  const geometry = source.clone();
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const size = bounds.getSize(new THREE.Vector3());
  const pos = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  const colors = new Float32Array(pos.count * 3);
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i).sub(bounds.min).divide(size);
    const x = point.x - .5, z = point.z - .5, y = point.y;
    const edge = Math.max(Math.abs(x), Math.abs(z));
    const lid = smooth(y, .74, .85) * (1 - smooth(edge, .29, .37));
    const side = smooth(y, .24, .36) * (1 - smooth(y, .62, .72))
      * (1 - smooth(Math.min(Math.abs(x), Math.abs(z)), .22, .32));
    const crush = smooth(x + z, .05, .83) * smooth(y, .3, .94);
    point.y -= .23 * lid + .155 * crush;
    point.x -= .30 * side * x + .055 * crush;
    point.z -= .30 * side * z - .025 * crush;
    point.multiply(size).add(bounds.min);
    pos.setXYZ(i, point.x, point.y, point.z);
    const shade = 1 - .96 * Math.max(lid, side);
    colors.fill(shade, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  shareModelGeometry(geometry);
  dentedShells.set(source, geometry);
  return geometry;
}

// A splintered half-plank. Each tooth exposes a light cut face. The long
// grain comes from a strip of the existing crate texture atlas.
function plank(length: number, width: number, strip: number) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.lineTo(length - .09, width * .24);
  shape.lineTo(length + .07, width * .32);
  shape.lineTo(length - .055, width * .67);
  shape.lineTo(length + .022, width * .76);
  shape.lineTo(length - .05, width);
  shape.lineTo(0, width);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: .065, bevelEnabled: false });
  const { position, normal, uv } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    const cut = normal.getX(i) > .03;
    const light = cut ? 3.4 : normal.getZ(i) > 0 ? .72 + .12 * strip : .24;
    colors.set([light, light * .83, light * .62], i * 3);
    uv.setXY(i, .334 + y * .36, .10 + strip * .105 + x * .48);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry.translate(0, -width / 2, -.0325);
}

function brokenBoards(map: THREE.Texture | null) {
  const root = new THREE.Group();
  root.name = 'DamagedCrateBoards';
  const wood = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xb57c47, vertexColors: true, roughness: .9 });
  const board = (parent: THREE.Group, x: number, y: number, z: number, length: number, width: number, tilt: number, twist: number, strip: number) => {
    const mesh = new THREE.Mesh(plank(length, width, strip), wood);
    mesh.position.set(x, y, z);
    mesh.rotation.set(twist, tilt, x > 0 ? Math.PI : 0, 'ZYX');
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  };
  const lid = new THREE.Group();
  lid.rotation.x = -Math.PI / 2;
  root.add(lid);
  board(lid, -.52, .35, 1.22, .76, .19, .10, .04, 2);
  board(lid,  .52, .35, 1.19, .21, .18, -.12, .09, 1);
  board(lid, -.52, .14, 1.22, .34, .20, -.49, -.15, 3);
  board(lid,  .52, .14, 1.18, .37, .19, .53, .12, 0);
  board(lid, -.52, -.08, 1.22, .22, .19, .12, .06, 1);
  board(lid,  .52, -.08, 1.14, .19, .17, -.48, .03, 2);
  board(lid, -.52, -.31, 1.22, .51, .20, .38, .15, 2);
  board(lid,  .52, -.31, 1.09, .24, .19, .14, -.12, 1);
  for (let i = 0; i < 4; i++) {
    const face = new THREE.Group();
    face.rotation.y = i * Math.PI / 2;
    root.add(face);
    const flip = i % 2 ? 1 : -1;
    board(face, -.44 * flip, .79, .57, .31, .17, -.3, .12, 1);
    board(face,  .44 * flip, .79, .57, .29, .16, .32, .10, 0);
    board(face, -.44 * flip, .59, .57, .46, .17, .2, -.13, 1);
    board(face,  .44 * flip, .59, .57, .20, .16, -.35, .15, 2);
  }
  return root;
}

const healthyShells = new WeakMap<THREE.Mesh, THREE.BufferGeometry>();

export function syncCrateDamage(root: THREE.Group, damaged: boolean) {
  const imported = root.getObjectByName('ArenaCrateImportedModel');
  const shell = imported ?? root.getObjectByName('WoodenBoxProceduralFallback');
  if (!shell || root.userData.destroying) return;
  const old = root.getObjectByName('DamagedCrateBoards');
  const reward = root.userData.boxReward;
  if (Boolean(old) === damaged && (!old || (old.userData.imported === Boolean(imported) && old.userData.reward === reward))) return;
  if (old) {
    old.removeFromParent();
    disposeBrokenBoards(old);
  }
  let map: THREE.Texture | null = null;
  if (imported) {
    shell.traverse(part => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      const original = healthyShells.get(part) ?? part.geometry;
      healthyShells.set(part, original);
      part.geometry = damaged ? dentedShell(original) : original;
      map = part.material.map;
      part.material.vertexColors = damaged;
      part.material.needsUpdate = true;
    });
  } else shell.scale.setScalar(damaged ? .88 : 1);
  if (damaged) {
    const boards = brokenBoards(map);
    boards.userData.imported = Boolean(imported);
    boards.userData.reward = reward;
    if (reward === 'draw' || reward === 'special' || reward === 'trap') {
      const card = rewardCard(reward);
      card.rotation.set(-Math.PI / 2, 0, .23);
      card.position.set(0, 1.115, .01);
      card.scale.setScalar(.68);
      boards.add(card);
    }
    boards.traverse(child => { child.userData.objectId = root.userData.objectId; });
    root.add(boards);
  }
}

export function disposeBrokenBoards(boards: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  boards.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    part.geometry.dispose();
    materials.add(part.material);
  });
  for (const material of materials) material.dispose();
}
