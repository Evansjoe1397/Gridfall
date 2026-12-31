import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { disposeModelResources, registerModelTemplate } from '../src/model-resources.ts';
import { addTombCoffin, finishTombEmergence, primeTombModel, startTombEmergence, tombFacing, TOMB_EMERGENCE_MS, updateTombCoffin } from '../src/wreckna-tomb.ts';

const meshes = (root: THREE.Object3D) => {
  const found: THREE.Mesh[] = [];
  root.traverse(part => { if (part instanceof THREE.Mesh) found.push(part); });
  return found;
};
const bounds = (root: THREE.Object3D) => { root.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(root, true); };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new THREE.Texture()) }) as never);
const asset = loader.parseAsync(Uint8Array.from(readFileSync(new URL('../public/models/wreckna-tomb.glb', import.meta.url))).buffer, '');
registerModelTemplate((await asset).scene);

// A Tomb raised while its model is still loading gets its coffin as soon as it arrives.
const early = new THREE.Group(), gone = new THREE.Group(), waits: Promise<void>[] = [];
addTombCoffin(early, 0, asset, pending => waits.push(pending));
addTombCoffin(gone, 0, asset, pending => waits.push(pending));
startTombEmergence(early, 0);
updateTombCoffin(early, 500);
gone.clear();
await Promise.all(waits);
assert.ok(early.getObjectByName('TombLid'));
assert.equal(gone.children.length, 0, 'a removed Tomb stays empty');
await primeTombModel(asset);

const tomb = new THREE.Group();
tomb.position.y = .5; // On higher ground.
addTombCoffin(tomb, .4, asset);
const coffin = tomb.getObjectByName('TombCoffin')!, lid = tomb.getObjectByName('TombLid')!, earth = tomb.getObjectByName('TombEarth')!;
const rest = bounds(coffin), shared = meshes(tomb).map(mesh => mesh.geometry);
console.log({ meshes: shared.length, triangles: shared.reduce((n, g) => n + (g.index ?? g.getAttribute('position')).count / 3, 0), min: rest.min, max: rest.max });
assert.ok(rest.min.y >= .5 && rest.max.y < .5 + 2.68, 'The coffin stands on the tile, below the Lich icon');
const whole = bounds(tomb);
assert.ok(Math.max(-whole.min.x, whole.max.x, -whole.min.z, whole.max.z) < .96, 'Coffin, soil and slabs stay inside their Square');
assert.ok(whole.min.y > .5 - .05);

startTombEmergence(tomb, 1000);
assert.ok(bounds(coffin).max.y < .5, 'It starts completely underground');
const buried = meshes(coffin)[0].material as THREE.MeshStandardMaterial;
const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
buried.onBeforeCompile(shader as never, undefined as never);
assert.match(shader.fragmentShader, /vTombHeight < tombFloor\) discard/);
assert.match(shader.vertexShader, /vTombHeight = \(modelMatrix/);
assert.ok(Math.abs(shader.uniforms.tombFloor.value - .52) < .001, 'nothing is drawn below its own tile, at any height');
const effects = tomb.getObjectByName('TombEmergence')!;
const flying = effects.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
let opened = 0, peak = -Infinity, highestClod = 0;
const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), scale = new THREE.Vector3(), turn = new THREE.Quaternion();
for (let age = 0; age < TOMB_EMERGENCE_MS; age += 16) {
  updateTombCoffin(tomb, 1000 + age);
  peak = Math.max(peak, coffin.position.y);
  opened = Math.min(opened, lid.rotation.y);
  for (const mesh of flying) {
    assert.ok((mesh.instanceMatrix.array as Float32Array).every(Number.isFinite));
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix); matrix.decompose(place, turn, scale);
      assert.ok(place.y >= 0 || scale.x < 1e-6, 'dirt never falls through the tile');
      if (mesh === flying[0] && scale.x > .01) highestClod = Math.max(highestClod, place.y);
    }
  }
}
assert.ok(peak > .5, 'The coffin bursts clear of the ground');
assert.ok(highestClod > 1, 'Clods are thrown high');
assert.ok(opened < -.9, 'The lid opens');
updateTombCoffin(tomb, 1000 + TOMB_EMERGENCE_MS);
const settled = () => {
  assert.deepEqual(meshes(tomb).map(mesh => mesh.geometry), shared, 'Only the shared model remains');
  assert.equal(tomb.getObjectByName('TombEmergence'), undefined);
  assert.equal(lid.rotation.y, 0);
  assert.deepEqual(earth.scale.toArray(), [1, 1, 1]);
  assert.ok(bounds(coffin).equals(rest));
};
settled();

// A hit during the ascent snaps to the finished coffin.
startTombEmergence(tomb, 5000);
updateTombCoffin(tomb, 5700);
finishTombEmergence(tomb);
settled();

// Undo can delete the Tomb halfway through, without touching other Tombs.
startTombEmergence(tomb, 9000);
let privateDisposed = 0, sharedDisposed = 0;
const pending = meshes(tomb.getObjectByName('TombEmergence')!).map(mesh => mesh.geometry);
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
