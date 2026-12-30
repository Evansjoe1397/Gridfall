import assert from 'node:assert/strict';
import * as THREE from 'three';
import { disposeModelResources } from '../src/model-resources.ts';
import { addTombCoffin, finishTombEmergence, startTombEmergence, tombFacing, TOMB_EMERGENCE_MS, updateTombCoffin } from '../src/wreckna-tomb.ts';

const meshes = (root: THREE.Object3D) => {
  const found: THREE.Mesh[] = [];
  root.traverse(part => { if (part instanceof THREE.Mesh) found.push(part); });
  return found;
};
const bounds = (root: THREE.Object3D) => { root.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(root, true); };

const tomb = new THREE.Group();
addTombCoffin(tomb, .4);
const coffin = tomb.getObjectByName('TombCoffin')!, lid = tomb.getObjectByName('TombLid')!;
const rest = bounds(coffin), shared = meshes(coffin).map(mesh => mesh.geometry);
console.log({ meshes: shared.length, triangles: shared.reduce((n, g) => n + (g.index ?? g.getAttribute('position')).count / 3, 0), min: rest.min, max: rest.max });
for (const geometry of shared) for (const value of geometry.getAttribute('position').array) assert.ok(Number.isFinite(value));
assert.ok(rest.min.y >= -.001 && rest.max.y < 2.68, 'The coffin stands on the tile, below the Lich icon');
assert.ok(Math.max(-rest.min.x, rest.max.x, -rest.min.z, rest.max.z) < .96, 'The coffin stays inside its Square');

startTombEmergence(tomb, 1000);
const copies = meshes(coffin).map(mesh => mesh.geometry);
let copiesDisposed = 0;
copies.forEach((geometry, i) => { assert.notEqual(geometry, shared[i]); geometry.addEventListener('dispose', () => copiesDisposed++); });
assert.ok(bounds(coffin).max.y < 0, 'It starts completely underground');
let opened = 0, previous = -Infinity;
for (let age = 0; age < TOMB_EMERGENCE_MS; age += 16) {
  updateTombCoffin(tomb, 1000 + age);
  const box = bounds(coffin);
  assert.ok(box.min.y > -.1, `Nothing hangs under the tile at ${age} ms`);
  assert.ok(box.max.y > previous - .08, `The coffin does not sink back at ${age} ms`);
  previous = box.max.y;
  opened = Math.min(opened, lid.rotation.y);
}
assert.ok(opened < -.9, 'The lid opens');
updateTombCoffin(tomb, 1000 + TOMB_EMERGENCE_MS);
const settled = () => {
  assert.deepEqual(meshes(coffin).map(mesh => mesh.geometry), shared, 'Shared geometry is restored');
  assert.equal(tomb.getObjectByName('TombEmergence'), undefined);
  assert.equal(lid.rotation.y, 0);
  assert.ok(bounds(coffin).equals(rest));
};
settled();
assert.equal(copiesDisposed, copies.length);

// A hit during the ascent snaps to the finished coffin.
startTombEmergence(tomb, 5000);
updateTombCoffin(tomb, 5400);
finishTombEmergence(tomb);
settled();

// Undo can delete the Tomb halfway through, without touching other Tombs.
startTombEmergence(tomb, 9000);
let privateDisposed = 0, sharedDisposed = 0;
const pending = meshes(coffin).map(mesh => mesh.geometry);
pending.forEach(geometry => geometry.addEventListener('dispose', () => privateDisposed++));
shared.forEach(geometry => geometry.addEventListener('dispose', () => sharedDisposed++));
disposeModelResources(tomb);
assert.deepEqual([privateDisposed, sharedDisposed], [pending.length, 0]);
// The lid looks away from a wall. Open Squares get varied, repeatable directions.
const ids = Array.from({ length: 80 }, (_, i) => `P1-tomb-${i}`);
const front = (yaw: number) => [Math.round(Math.sin(yaw)), Math.round(Math.cos(yaw))].map(value => value + 0);
for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const id of ids) {
  assert.deepEqual(front(tombFacing(id, (dx, dy) => dx === x && dy === y)), [-x + 0, -y + 0]);
}
const corner = new Set(ids.map(id => front(tombFacing(id, (dx, dy) => dx === -1 || dy === -1)).join()));
assert.deepEqual([...corner].sort(), ['0,1', '1,0'], 'A corner uses either wall and never faces one');
const open = ids.map(id => tombFacing(id, () => false));
assert.equal(new Set(open.map(yaw => front(yaw).join())).size, 4);
assert.deepEqual(open, ids.map(id => tombFacing(id, () => false)));

console.log('Wreckna Tomb model and emergence checks passed.');
