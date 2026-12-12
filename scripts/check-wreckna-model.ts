import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createWrecknaFigure, disposeWrecknaFigure, wrecknaFigure } from '../src/wrecknaModel.ts';
import { assetsForScene } from '../src/game-asset-catalog.ts';
import { applySlidePose } from '../src/slideAnimation.ts';

assert.deepEqual(assetsForScene(undefined, ['wreckna']), ['models/wreckna.glb']);
const bytes = readFileSync(new URL('../public/models/wreckna.glb', import.meta.url));
const asset = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
assert.deepEqual(asset.animations.map(clip => clip.name).sort(), ['Cast', 'Fall', 'Glide', 'Hover', 'Ward']);
const pending: Promise<void>[] = [];
const create = () => createWrecknaFigure(0xaa66ff, Promise.resolve(asset), promise => pending.push(promise));
const first = create(), second = create(), retired = create();
const a = wrecknaFigure(first)!, b = wrecknaFigure(second)!;
a.setPhylacteries(true, false, false);
disposeWrecknaFigure(retired);
await Promise.all(pending);
assert.equal(retired.children[0].children.length, 0);
assert.ok(first.userData.deathAnimationAvailable);
function materials(root: THREE.Object3D) {
  const result = new Map<string, THREE.MeshStandardMaterial>();
  root.traverse(child => {
    if (!(child instanceof THREE.SkinnedMesh)) return;
    for (const material of [child.material].flat()) result.set(material.name, material);
    assert.ok(child.skeleton.bones.includes(root.getObjectByName('RightForeArm') as THREE.Bone));
    assert.ok(child.geometry.getAttribute('skinWeight'));
  });
  return result;
}
const m1 = materials(first), m2 = materials(second);
const arm = 'Might oxblood enamel', cloak = 'Ritual brocade', eyes = 'Wisdom witchfire';
const emitted = (mat: THREE.MeshStandardMaterial) => mat.emissive.clone().multiplyScalar(mat.emissiveIntensity);
const baseline = new Map([...m2].map(([name, mat]) => [name, emitted(mat)]));
const lit = (materials: typeof m1, key: string) => !emitted(materials.get(key)!).equals(baseline.get(key)!);
assert.ok(lit(m1, arm) && !lit(m2, arm) && !lit(m1, cloak));
b.setPhylacteries(false, true, true);
assert.ok(lit(m2, eyes) && lit(m2, cloak) && !lit(m1, eyes) && !lit(m1, cloak));
a.setPhylacteries(true, false, true);
assert.ok(lit(m1, arm) && lit(m1, cloak));
a.setPhylacteries(false, false, false);
for (const [name, mat] of m1) assert.ok(emitted(mat).equals(baseline.get(name)!), name);
assert.ok(lit(m2, cloak));

const leftHand = first.getObjectByName('LeftHand')!;
const bookMeshes: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>[] = [];
first.traverse(child => {
  if (child instanceof THREE.SkinnedMesh && !Array.isArray(child.material) && child.material.name.startsWith('Book of Spells ')) bookMeshes.push(child);
});
assert.deepEqual(bookMeshes.map(mesh => mesh.material.name).sort(),
  ['Book of Spells binding', 'Book of Spells ink', 'Book of Spells parchment']);
for (const mesh of bookMeshes) {
  const indices = mesh.geometry.getAttribute('skinIndex');
  const weights = mesh.geometry.getAttribute('skinWeight');
  for (let i = 0; i < indices.count; i++) {
    assert.equal(mesh.skeleton.bones[indices.getX(i)], leftHand);
    assert.equal(weights.getX(i), 1, 'every book vertex follows the skeletal left hand');
  }
}
// Sample an actual skinned page vertex in hand space, including the temporary Slide overlay.
const page = bookMeshes.find(mesh => mesh.material.name === 'Book of Spells parchment')!;
function pageInGrip() {
  first.updateMatrixWorld(true);
  return leftHand.worldToLocal(page.localToWorld(page.getVertexPosition(0, new THREE.Vector3())));
}
const grip = pageInGrip();
function checkGrip() {
  assert.ok(pageInGrip().distanceTo(grip) < .00001, 'book stays in the same grip');
}

const rightHand = first.getObjectByName('RightHand')!;
const position = (joint: THREE.Object3D) => joint.getWorldPosition(new THREE.Vector3());
const idle = position(rightHand);
a.combat('Cast');
a.update(10/24, 420);
checkGrip();
assert.ok(position(rightHand).distanceTo(idle) > .27, 'the red arm casts at the combat impact');
assert.ok(position(second.getObjectByName('RightHand')!).distanceTo(idle) < .001, 'independent armatures');
a.update(1, 1420);
a.update(.12, 1540);
assert.ok(!a.inCombat);
a.combat('Ward');
a.update(.29, 1830);
checkGrip();
assert.ok(position(rightHand).distanceTo(idle) > .16, 'the ward raises the forearm');
a.update(1, 2830);
a.update(.12, 2950, true);
const hem = first.getObjectByName('Hem')!;
const glideHem = position(hem);
a.update(.6, 3550);
a.update(.2, 3750);
assert.ok(position(hem).distanceTo(glideHem) > .04, 'the cloak moves on its own joints when gliding');
const beforeSlide = position(rightHand);
const restore = applySlidePose(first, 'wreckna', 1, 0, .5, false);
assert.ok(restore);
checkGrip();
assert.ok(position(rightHand).distanceTo(beforeSlide) > .1);
restore();
assert.ok(position(rightHand).distanceTo(beforeSlide) < .001);
const end = a.die(4000)!;
assert.ok(end > 4000 && end < 5500);
a.update(1.5, end, false, false, true);
checkGrip();
const fallen = position(first.getObjectByName('Head')!);
assert.ok(fallen.y < 1);
assert.equal(a.die(end), end);
a.update(.3, end + 300);
assert.ok(position(first.getObjectByName('Head')!).y > 1.5, 'recovered player can hover again');
disposeWrecknaFigure(first);
disposeWrecknaFigure(second);
console.log('Wreckna model, Phylacteries, animation, Slide and recovery checks passed.');
