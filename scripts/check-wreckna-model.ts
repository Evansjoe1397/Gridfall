import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createWrecknaFigure, disposeWrecknaFigure, WRECKNA_RELEASE_SECONDS, wrecknaAttack, wrecknaDefence, wrecknaFigure, wrecknaPerk, type WrecknaCast } from '../src/wrecknaModel.ts';
import { assetsForScene } from '../src/game-asset-catalog.ts';
import { applySlidePose } from '../src/slideAnimation.ts';
import { CARDS } from '../shared/game.ts';

assert.deepEqual(assetsForScene(undefined, ['wreckna']), ['models/wreckna.glb', 'models/wreckna-tomb.glb']);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Geometry, skinning and clips need no image decoding.
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new THREE.Texture()) }) as never);
const bytes = readFileSync(new URL('../public/models/wreckna.glb', import.meta.url));
assert.ok(bytes.byteLength < 4.5 * 1024 * 1024, 'the model stays within its download budget');
const asset = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
const casts = Object.keys(WRECKNA_RELEASE_SECONDS) as WrecknaCast[];
assert.deepEqual(asset.animations.map(clip => clip.name).sort(), ['Emerge', 'Entomb', 'Fall', 'Glide', 'Hover', ...casts].sort());

const cards = ['hex', 'shadow-barter', 'enfeeble', 'finger-of-death', 'bone-chill', 'tomb-block', 'brain-freeze', 'sacrifice', 'immortality', 'graveyard',
  'sap', 'dakkoth', 'lichdom', 'necronomicon', 'decay'];
const cardDefinition = (id: string) => CARDS.find(card => card.id === id)!;
// Every card he owns has a gesture of its own.
const gestures = new Map<string, string>();
for (const id of cards) {
  const { kind } = cardDefinition(id);
  const cast = kind === 'attack' ? wrecknaAttack(id) : kind === 'defend' ? wrecknaDefence(id) : wrecknaPerk(id);
  assert.ok(cast && cast !== 'Attack' && cast !== 'Ward', `${id} has its own animation`);
  gestures.set(cast, id);
}
assert.equal(gestures.size, cards.length);
assert.equal(wrecknaAttack('attack-2'), 'Attack');
assert.equal(wrecknaDefence('defend-1'), 'Ward');

const pending: Promise<void>[] = [];
const create = () => createWrecknaFigure(0xaa66ff, Promise.resolve(asset), promise => pending.push(promise));
const first = create(), second = create(), retired = create();
const a = wrecknaFigure(first)!, b = wrecknaFigure(second)!;
a.setPhylacteries(true, false, false); // Restored before the model has loaded.
disposeWrecknaFigure(retired);
await Promise.all(pending);
assert.equal(retired.children[0].children.filter(child => !(child instanceof THREE.Light)).length, 0);
assert.ok(first.userData.deathAnimationAvailable);

const parts = (root: THREE.Object3D, prefix: string) => {
  const found: THREE.SkinnedMesh[] = [];
  root.traverse(child => { if (child instanceof THREE.SkinnedMesh && (child.material as THREE.Material).name.startsWith(prefix)) found.push(child); });
  assert.ok(found.length, prefix);
  return found;
};
const worn = (root: THREE.Object3D, prefix: string) => {
  const states = new Set(parts(root, prefix).map(mesh => mesh.visible));
  assert.equal(states.size, 1, `${prefix} appears as one piece`);
  return states.has(true);
};
const outfit = (root: THREE.Object3D) => ['Might ', 'Wisdom ', 'Ritual '].map(prefix => worn(root, prefix));
const step = (figure: typeof a, seconds: number, from: number) => { for (let t = 0; t < seconds; t += .05) figure.update(.05, from + t * 1000); };
assert.deepEqual(outfit(first), [true, false, false], 'saved regalia is there at once');
assert.deepEqual(outfit(second), [false, false, false], 'he starts without regalia');
assert.equal(worn(first, 'Wreckna bare shoulder'), false);
assert.equal(worn(second, 'Wreckna bare shoulder'), true, 'bronze covers the shoulder until the Gauntlet replaces it');
b.setPhylacteries(false, false, false);
b.setPhylacteries(false, true, true);
b.update(.1, 100);
assert.deepEqual(outfit(second), [false, true, true], 'new regalia begins to materialize');
assert.ok(parts(second, 'Wisdom ').every(mesh => !mesh.castShadow), 'half-formed regalia casts no solid shadow');
step(b, 1.1, 100);
assert.ok(parts(second, 'Ritual ').every(mesh => mesh.castShadow));
b.setPhylacteries(false, true, false);
step(b, 1.1, 1300);
assert.deepEqual(outfit(second), [false, true, false], 'a lost Phylactery takes its regalia away');
assert.deepEqual(outfit(first), [true, false, false], 'figures dress independently');
let lights = 0;
first.traverse(child => { if (child instanceof THREE.PointLight) { lights++; assert.ok(child.visible); } });
assert.equal(lights, 1, 'regalia never changes the light count, which would recompile shaders');

// He has no legs, and never touches the ground while alive.
const names: string[] = [];
first.traverse(child => { if (child instanceof THREE.Bone) names.push(child.name); });
assert.ok(!names.some(name => /Leg|Foot|Toe/.test(name)));
const vertex = new THREE.Vector3();
const lowest = (root: THREE.Object3D) => {
  root.updateMatrixWorld(true);
  let y = Infinity;
  for (const mesh of parts(root, 'Wreckna ')) for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += 9) y = Math.min(y, mesh.localToWorld(mesh.getVertexPosition(i, vertex)).y);
  return y;
};
for (const time of [0, 1.5, 3, 4.5]) { a.update(1.5, time * 1000); assert.ok(lowest(first) > .04, `he floats at ${time} s`); }

const position = (root: THREE.Object3D, name: string) => { root.updateMatrixWorld(true); return root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()); };
const anchor = (name: Parameters<typeof a.anchor>[0]) => a.anchor(name, new THREE.Vector3());
for (const cast of casts) {
  a.perform(cast);
  assert.equal(a.castTime(cast), 0);
  const release = WRECKNA_RELEASE_SECONDS[cast];
  assert.ok(a.activeAction!.getClip().duration > release, `${cast} recovers after its release`);
  a.update(release, 10000);
  assert.ok(a.inCombat);
  for (const name of ['right', 'left', 'finger', 'mouth', 'heart', 'book'] as const) {
    const at = anchor(name);
    assert.ok(at.y > .3 && at.y < 3.2 && Math.hypot(at.x, at.z) < 1.4, `${cast} keeps ${name} on the figure`);
  }
  a.update(3, 13000);
  a.update(.3, 13300);
  assert.equal(a.inCombat, false);
}
assert.ok(anchor('finger').distanceTo(anchor('right')) < .4);

// Inside a coffin he burns away completely, regalia included, and comes back as he was.
a.setPresence(0);
assert.ok(parts(first, 'Might ').every(mesh => !mesh.visible));
a.setPresence(1);
assert.deepEqual(outfit(first), [true, false, false]);

const rest = position(first, 'Cape2C');
a.update(.6, 14000, true);
a.update(.4, 14400, true);
assert.ok(position(first, 'Cape2C').distanceTo(rest) > .15, 'the cloak streams behind him when gliding');
const beforeSlide = position(first, 'RightHand');
const restore = applySlidePose(first, 'wreckna', 1, 0, .5, false);
assert.ok(restore);
assert.ok(position(first, 'RightHand').distanceTo(beforeSlide) > .1);
restore();
assert.ok(position(first, 'RightHand').distanceTo(beforeSlide) < .001);
const end = a.die(20000)!;
assert.ok(end > 21000 && end < 22500);
a.update(1.95, end, false, false, true);
assert.ok(position(first, 'Head').y < 1.1);
assert.equal(a.die(end), end);
a.update(.3, end + 300);
assert.ok(position(first, 'Head').y > 1.5, 'recovered player can hover again');
disposeWrecknaFigure(first);
disposeWrecknaFigure(second);
console.log('Wreckna model, regalia, gestures, levitation, Slide and recovery checks passed.');
