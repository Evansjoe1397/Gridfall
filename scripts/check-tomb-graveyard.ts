import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { registerModelTemplate, disposeModelResources } from '../src/model-resources.ts';
import { addTombCoffin, primeTombModel, setTombDamage, startTombEmergence, tombDamage, tombDamageVariant, tombPose, tombRising, TOMB_DAMAGE_VARIANTS, updateTombCoffin } from '../src/wreckna-tomb.ts';
import { DECORATIONS, decorationLayout, fenceLayout, graveyardWarmupRoots, hash, MAX_DECORATIONS, SQUARE, TombGraveyards, tombGroups, type TombPlace } from '../src/tomb-graveyard.ts';

/** `#` is a Tomb. Ids follow the order in which they would have been raised. */
const yard = (...rows: string[]): TombPlace[] => rows.flatMap((row, y) => [...row].flatMap((mark, x) => mark === '#' ? [{ id: `P1-tomb-${10 + y * 10 + x}`, x: x + 1, y }] : []));

// Only orthogonal neighbors count.
assert.deepEqual(tombGroups(yard('#..', '...', '..#')), []);
assert.deepEqual(tombGroups(yard('#.', '.#')), [], 'Diagonal Tombs do not share a fence.');
assert.deepEqual(tombGroups(yard('##.#', '...#', '#...')).map(group => group.length), [2, 2], 'Separate groups get separate fences.');
assert.deepEqual(tombGroups(yard('###', '#..', '#.#')).map(group => group.length), [5]);
const mixed: TombPlace[] = [{ id: 'P2-tomb-3', x: 2, y: 2 }, { id: 'P1-tomb-12', x: 2, y: 3 }];
assert.deepEqual(tombGroups(mixed).map(group => group.map(tomb => tomb.id)), [['P2-tomb-3', 'P1-tomb-12']], 'Tombs of either owner count, oldest first.');

for (const [name, rows, edges, corners] of [['pair', ['##'], 6, 4], ['row', ['####'], 10, 4], ['corner', ['##', '#.'], 8, 6], ['block', ['##', '##'], 8, 4],
  ['cross', ['.#.', '###', '.#.'], 12, 12], ['ring', ['###', '#.#', '###'], 16, 8]] as const) {
  const [group] = tombGroups(yard(...rows)), fence = fenceLayout(group), panels = fence.filter(piece => piece.length), posts = fence.filter(piece => !piece.length);
  assert.equal(panels.length, edges, `${name}: one panel on every outer edge`);
  assert.equal(panels.filter(piece => piece.kind === 'YardGate').length, 1, `${name}: exactly one gate`);
  assert.equal(new Set(fence.map(piece => piece.key)).size, fence.length);
  const world = (piece: typeof fence[number], along = 0) => [piece.tomb.x * SQUARE + piece.x + Math.cos(piece.yaw) * along, piece.tomb.y * SQUARE + piece.z - Math.sin(piece.yaw) * along];
  // Every panel ends in a post on both sides, so the outline is closed.
  const touched = new Map(posts.map(post => [post, 0]));
  for (const panel of panels) for (const side of [-.5, .5]) {
    const [x, z] = world(panel, side * panel.length!);
    const post = posts.find(entry => Math.hypot(world(entry)[0] - x, world(entry)[1] - z) < .02);
    assert.ok(post, `${name}: panel end without a post`);
    touched.set(post, touched.get(post)! + 1);
  }
  assert.ok([...touched.values()].every(count => count === 2), `${name}: each post joins two panels`);
  const turns = posts.filter(post => { const [a, b] = panels.filter(panel => [-.5, .5].some(side => { const [x, z] = world(panel, side * panel.length!); return Math.hypot(world(post)[0] - x, world(post)[1] - z) < .02; })); return Math.abs(Math.sin(a.yaw - b.yaw)) > .5; });
  assert.equal(turns.length, corners, `${name}: corners`);
  for (const panel of panels) { // Nothing crosses into a Square where a character can stand, except the tip of an inner corner.
    const [x, z] = world(panel), nearest = Math.min(...group.map(tomb => Math.max(Math.abs(x - tomb.x * SQUARE), Math.abs(z - tomb.y * SQUARE))));
    assert.ok(nearest <= .91 && panel.length! > 1.75 && panel.length! < 2.05);
  }
}
const [edgeGroup] = tombGroups(yard('##'));
assert.notEqual(fenceLayout(edgeGroup, (_, y) => y < 1).find(piece => piece.kind === 'YardGate')!.key, fenceLayout(edgeGroup).find(piece => piece.kind === 'YardGate')!.key, 'The gate avoids the edge of the arena.');

// As many decorations as Tombs, up to seven, all different and on the Squares of the group.
assert.equal(MAX_DECORATIONS, 7);
assert.ok(DECORATIONS.length >= 7);
const line = (n: number, from = 1): TombPlace[] => Array.from({ length: n }, (_, i) => ({ id: `P1-tomb-${from + i}`, x: 1 + i % 3, y: Math.floor(i / 3) }));
const seen = new Set<string>();
for (let from = 1; from < 60; from++) for (let n = 2; n <= 10; n++) {
  const [group] = tombGroups(line(n, from)), decorations = decorationLayout(group);
  assert.equal(group.length, n);
  assert.equal(decorations.length, Math.min(n, 7));
  assert.equal(new Set(decorations.map(item => item.kind)).size, decorations.length, 'No kind repeats within a yard.');
  for (const item of decorations) { seen.add(item.kind); assert.ok(group.includes(item.tomb) && Math.abs(item.x) < .9 && Math.abs(item.z) < .9); }
  assert.deepEqual(decorationLayout(group), decorations, 'Every player sees the same yard.');
  // A web needs an outer corner, so it alone moves when a new Tomb closes that corner.
  const kept = (items: typeof decorations) => items.slice(0, Math.min(n - 1, 7)).map(item => item.kind === 'web' ? 'web' : item);
  if (n > 2) assert.deepEqual(kept(decorationLayout(tombGroups(line(n - 1, from))[0])), kept(decorations), 'A growing yard keeps its decorations.');
}
assert.equal(seen.size, DECORATIONS.length, 'Every kind turns up.');
assert.ok(hash('a') !== hash('b'));

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new THREE.Texture()) }) as never);
const asset = loader.parseAsync(Uint8Array.from(readFileSync(new URL('../public/models/wreckna-tomb.glb', import.meta.url))).buffer, ''), gltf = await asset;
registerModelTemplate(gltf.scene);
await primeTombModel(asset);
const templates = new Set<THREE.BufferGeometry>();
gltf.scene.traverse(part => { if (part instanceof THREE.Mesh) templates.add(part.geometry); });
const templateDisposals: string[] = [];
templates.forEach(geometry => geometry.addEventListener('dispose', () => templateDisposals.push(geometry.uuid)));
const meshes = (root: THREE.Object3D) => { const found: THREE.Mesh[] = []; root.traverse(part => { if (part instanceof THREE.Mesh) found.push(part); }); return found; };

// Damaged Tombs: three different models that swap in place, also while the coffin is still rising.
assert.ok(TOMB_DAMAGE_VARIANTS >= 3);
assert.equal(new Set([1, 2, 3].map(i => tombDamageVariant(`P1-tomb-${i}`))).size, 3);
const outlines = new Set<string>();
for (const n of [1, 2, 3]) {
  const id = `P1-tomb-${n}`, tomb = new THREE.Group();
  tomb.userData.objectId = id;
  addTombCoffin(tomb, .3, asset);
  const healthy = meshes(tomb).map(mesh => mesh.geometry), paint = new Set(meshes(tomb).map(mesh => mesh.material));
  setTombDamage(tomb, false, id);
  assert.equal(tombDamage(tomb), 0);
  setTombDamage(tomb, true, id, 1000);
  assert.equal(tombDamage(tomb), tombDamageVariant(id));
  assert.ok(tomb.getObjectByName('TombRubble') && tomb.getObjectByName('TombHit'));
  assert.ok(meshes(tomb.getObjectByName('TombLean')!).every(mesh => mesh.userData.objectId === id), 'The new timber can still be clicked.');
  assert.ok(meshes(tomb).filter(mesh => templates.has(mesh.geometry)).filter(mesh => !paint.has(mesh.material)).length < 4, 'Materials are reused.');
  for (let age = 0; age < 800; age += 16) {
    updateTombCoffin(tomb, 1000 + age);
    for (const mesh of meshes(tomb.getObjectByName('TombHit') ?? new THREE.Group())) assert.ok(((mesh as THREE.InstancedMesh).instanceMatrix.array as Float32Array).every(Number.isFinite));
  }
  assert.equal(tomb.getObjectByName('TombHit'), undefined);
  assert.equal(tomb.getObjectByName('TombCoffin')!.rotation.y, .3);
  tomb.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tomb, true);
  assert.ok(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) < .99, `variant ${n} stays on its Square: ${JSON.stringify(box)}`);
  assert.ok(box.max.y < 2.68 && box.min.y > -.05);
  outlines.add(meshes(tomb).map(mesh => mesh.geometry.uuid).sort().join());
  setTombDamage(tomb, false, id);
  assert.deepEqual(new Set(meshes(tomb).map(mesh => mesh.geometry)), new Set(healthy), 'Undo brings the healthy coffin back.');
  startTombEmergence(tomb, 0);
  setTombDamage(tomb, true, id);
  assert.equal(tombRising(tomb, 100), true);
  updateTombCoffin(tomb, 5000);
  assert.equal(tombRising(tomb, 5000), false);
  assert.equal(tomb.getObjectByName('TombHit'), undefined, 'A Tomb that was already damaged does not jolt.');
  disposeModelResources(tomb);
}
assert.equal(outlines.size, 3);

// The yard itself follows the board.
const coffins = new Map<string, THREE.Group>(), position = (cell: { x: number; y: number }) => new THREE.Vector3(cell.x * SQUARE, cell.x > 3 ? 1 : 0, cell.y * SQUARE);
const stand = (tombs: TombPlace[]) => { for (const tomb of tombs) if (!coffins.has(tomb.id)) { const root = new THREE.Group(); addTombCoffin(root, hash(tomb.id) % 4 * Math.PI / 2, asset); root.position.copy(position(tomb)); coffins.set(tomb.id, root); } };
let requested = 0;
const yards = new TombGraveyards({ model: () => { requested++; return gltf; }, position, pose: (id, out) => { const root = coffins.get(id); if (root) tombPose(root, out); return Boolean(root); } });
yards.update([], 0, true);
assert.equal(requested, 0, 'A match without Tombs never asks for the model.');
const counts = () => {
  const pieces = yards.root.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
  return { panels: Math.max(0, ...['YardPanel', 'YardPanelBroken', 'YardGate'].map(kind => pieces.find(mesh => mesh.name === kind)?.count ?? 0).reduce((sum, n) => [sum[0] + n], [0])),
    props: yards.root.children.filter(child => child.name.startsWith('Yard:')).length };
};
const show = (tombs: TombPlace[], from: number, instant = false, frames = 90) => { stand(tombs); for (let i = 0; i <= frames; i++) yards.update(tombs, from + i * 16, instant); return counts(); };
const pair = yard('##');
assert.deepEqual(show(yard('#'), 0), { panels: 0, props: 0 }, 'A lone Tomb has no fence.');
assert.deepEqual(show(pair, 2000, true, 0), { panels: 6, props: 2 }, 'A restored board is complete at once.');
assert.deepEqual(show(yard('##', '#.'), 4000), { panels: 8, props: 3 });
assert.deepEqual(show(pair, 8000), { panels: 6, props: 2 }, 'Undo or a broken Tomb shrinks the yard.');
assert.deepEqual(show(yard('#.', '.#'), 12000), { panels: 0, props: 0 });
assert.deepEqual(show(yard('#####', '#####'), 16000), { panels: 14, props: 7 }, 'Ten Tombs still show seven decorations.');
for (const mesh of meshes(yards.root)) {
  const hits: THREE.Intersection[] = [];
  mesh.raycast(new THREE.Raycaster(new THREE.Vector3(0, 9, 0), new THREE.Vector3(0, -1, 0)), hits);
  assert.equal(hits.length, 0, 'Clicks go through to the Tombs and Squares.');
}

// Each kind stays on its Squares for a whole minute, whatever it is doing.
for (const kind of DECORATIONS) {
  let start = 1;
  while (!decorationLayout(tombGroups(line(2, start))[0]).some(item => item.kind === kind)) start++;
  const tombs = line(2, start);
  yards.clear();
  assert.equal(yards.root.children.length, 0);
  coffins.clear();
  show(tombs, 0, true, 0);
  const prop = yards.root.children.find(child => child.name === `Yard:${kind}`)!, box = new THREE.Box3(), roam = kind === 'bats' ? 1.75 : kind === 'rats' || kind === 'claw' ? 1.06 : 1; // A tail or a grasping hand may slip between the bars.
  for (let time = 0; time < 60000; time += kind === 'rats' || kind === 'bats' ? 330 : 2900) {
    yards.update(tombs, time);
    prop.updateMatrixWorld(true);
    box.setFromObject(prop, true);
    assert.ok([...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite), kind);
    assert.ok(box.min.x > SQUARE - roam && box.max.x < SQUARE * 2 + roam && box.min.z > -roam && box.max.z < roam, `${kind} leaves the yard at ${time}: ${JSON.stringify(box)}`);
    if (kind === 'bats') assert.ok(box.min.y > 2.2, 'Bats clear the coffins.');
  }
}
yards.clear();
assert.deepEqual(templateDisposals, [], 'The shared model survives everything.');

const programs = (root: THREE.Object3D) => meshes(root).map(mesh => { const material = mesh.material as THREE.ShaderMaterial; return `${material.type}:${material.fragmentShader?.length ?? 0}:${Boolean((material as unknown as THREE.MeshStandardMaterial).map)}:${mesh instanceof THREE.InstancedMesh}`; });
const warmed = new Set(graveyardWarmupRoots(gltf).flatMap(programs));
show(yard('#####', '#####'), 0, true, 0);
assert.deepEqual(programs(yards.root).filter(program => !warmed.has(program)), [], 'Everything is prepared before play.');

// Optional: positions for scripts/wreckna/preview-graveyard.py.
if (process.argv[2]) {
  const layout: { name: string; matrix: number[]; ghost?: boolean }[] = [];
  yards.clear();
  coffins.clear();
  const flat = (cell: { x: number; y: number }) => new THREE.Vector3(cell.x * SQUARE, 0, cell.y * SQUARE);
  const scene = new TombGraveyards({ model: () => gltf, position: flat, pose: (id, out) => { const root = coffins.get(id); if (root) tombPose(root, out); return Boolean(root); } });
  const tombs = process.argv[3].split(';').map(entry => { const [id, x, y, damaged] = entry.split(','); return { id: `P1-tomb-${id}`, x: Number(x), y: Number(y), damaged: damaged === 'x' }; });
  const time = Number(process.argv[4] ?? 5000);
  for (const tomb of tombs) {
    const root = new THREE.Group(), damage = tomb.damaged ? String(tombDamageVariant(tomb.id)) : '';
    addTombCoffin(root, hash(tomb.id) % 4 * Math.PI / 2 + .1, asset);
    root.position.copy(flat(tomb));
    setTombDamage(root, tomb.damaged, tomb.id);
    root.updateMatrixWorld(true);
    coffins.set(tomb.id, root);
    const lean = root.getObjectByName('TombLean')!.matrixWorld, ground = root.getObjectByName('TombEarth')!.matrixWorld;
    layout.push({ name: `TombCoffin${damage}`, matrix: lean.toArray() }, { name: `TombLid${damage}`, matrix: lean.toArray() }, { name: 'TombEarth', matrix: ground.toArray() });
    if (damage) layout.push({ name: `TombRubble${damage}`, matrix: ground.toArray() });
  }
  scene.update(tombs, time, true);
  scene.root.updateMatrixWorld(true);
  const done = new Set<string>();
  scene.root.traverse(part => {
    if (part instanceof THREE.InstancedMesh) {
      if (done.has(part.name)) return;
      done.add(part.name);
      const undo = gltf.scene.getObjectByName(part.name)!, first = meshes(undo).find(mesh => mesh.geometry === part.geometry)!.matrixWorld.clone().invert(), matrix = new THREE.Matrix4();
      for (let i = 0; i < part.count; i++) { part.getMatrixAt(i, matrix); layout.push({ name: part.name, matrix: matrix.multiply(first).toArray() }); }
    } else if (/^Yard[A-Z]/.test(part.name)) layout.push({ name: part.name, matrix: part.matrixWorld.toArray(), ghost: part.name.startsWith('YardArms') });
  });
  writeFileSync(process.argv[2], JSON.stringify(layout));
}
console.log('Tomb groups, fences, decorations and damaged models checked.');
