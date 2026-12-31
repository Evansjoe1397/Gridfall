import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createWrecknaFigure, wrecknaFigure } from '../src/wrecknaModel.ts';
import { addTombCoffin, primeTombModel, startTombEmergence, updateTombCoffin } from '../src/wreckna-tomb.ts';
import { TombPassages, tombPassageWarmupRoots } from '../src/tombPassages.ts';

const load = (name: string) => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new THREE.Texture()) }) as never);
  return loader.parseAsync(Uint8Array.from(readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url))).buffer, '');
};
const lichAsset = load('wreckna'), tombAsset = load('wreckna-tomb');
await primeTombModel(tombAsset);

async function stage() {
  const scene = new THREE.Scene(), settled: string[] = [], waits: Promise<void>[] = [];
  const character = createWrecknaFigure(0xffffff, lichAsset, pending => waits.push(pending));
  await Promise.all(waits);
  const tomb = (x: number, facing: number) => { const root = new THREE.Group(); root.position.set(x, .3, 0); addTombCoffin(root, facing, tombAsset); scene.add(root); return root; };
  scene.add(character);
  const figure = wrecknaFigure(character)!, near = tomb(0, .4), far = tomb(1.92, 2.6);
  const passages = new TombPassages(scene, id => settled.push(id));
  const lid = (root: THREE.Group) => root.getObjectByName('TombLid')!.rotation.y;
  return { scene, character, figure, near, far, passages, settled, lid, props: scene.children.length };
}
type Stage = Awaited<ReturnType<typeof stage>>;
const request = (s: Stage, extra: object) => ({ playerId: 'P1', character: s.character, figure: s.figure, target: new THREE.Vector3(), startedAt: 1000, ...extra });
function play(s: Stage, frame: number, each: (ms: number) => void = () => {}) {
  let ms = 0;
  for (; s.passages.size && ms < 9000; ms += frame) {
    s.passages.update(1000 + ms); s.figure.update(frame / 1000, 1000 + ms);
    for (const tomb of [s.near, s.far]) updateTombCoffin(tomb, 1000 + ms);
    s.scene.traverse(child => assert.ok([...child.position, ...child.scale, ...child.quaternion].every(Number.isFinite), child.name));
    each(ms);
  }
  assert.equal(s.passages.size, 0);
  return ms;
}
function restored(s: Stage, target: THREE.Vector3) {
  assert.ok(s.character.position.equals(target), 'he ends exactly where the rules put him');
  assert.deepEqual(s.character.scale.toArray(), [1, 1, 1]);
  assert.equal(s.scene.children.length, s.props, 'effects are removed');
  assert.deepEqual([s.lid(s.near), s.lid(s.far)].map(Math.abs), [0, 0], 'both lids are shut');
  assert.deepEqual(s.settled, ['P1']);
}

for (const frame of [16, 120, 2500]) {
  const smooth = frame === 16;
  { // Walking in: the lid opens, he passes in front of the coffin and burns away inside it.
    const s = await stage(), target = s.near.position.clone();
    s.character.position.set(1.92, .3, 0);
    s.passages.start(request(s, { to: s.near, target }), true);
    assert.ok(s.passages.showsBody('P1'));
    let widest = 0, last = 1;
    const took = play(s, frame, () => { widest = Math.min(widest, s.lid(s.near)); if (s.passages.size) last = s.character.scale.x; });
    if (smooth) { assert.ok(widest < -1.8 && last < .6); assert.ok(took < 1900); }
    restored(s, target);
  }
  { // Coffin to coffin: only the soul is seen. Both lids open and shut.
    const s = await stage(), target = s.far.position.clone();
    s.character.visible = false;
    s.passages.start(request(s, { from: s.near, to: s.far, target }), false);
    assert.equal(s.passages.showsBody('P1'), false);
    const widest = [0, 0];
    const took = play(s, frame, () => { widest[0] = Math.min(widest[0], s.lid(s.near)); widest[1] = Math.min(widest[1], s.lid(s.far)); });
    if (smooth) { assert.ok(widest[0] < -1.8 && widest[1] < -1.8); assert.ok(took < 2600, 'it never holds the game up for long'); }
    restored(s, target);
  }
  { // Stepping out, along a route.
    const s = await stage(), target = new THREE.Vector3(-1.92, .3, 1.92);
    s.passages.start(request(s, { from: s.near, target, route: [new THREE.Vector3(-1.92, .3, 0), target] }), false);
    play(s, frame);
    restored(s, target);
  }
  { // The Necronomicon carries his soul from across the board, after its own gesture.
    const s = await stage(), target = s.near.position.clone();
    s.character.position.set(7, 0, 3);
    s.figure.perform('Necronomicon');
    s.passages.start(request(s, { to: s.near, target }), false);
    if (smooth) { s.passages.update(1400); assert.equal(s.character.position.x, 7); assert.equal(s.character.scale.x, 1); }
    play(s, frame);
    restored(s, target);
  }
}

// A second move, a lost Tomb, a removed character or a reset ends the scene at once.
for (const interrupt of ['finish', 'tomb', 'character', 'clear'] as const) {
  const s = await stage(), target = s.far.position.clone();
  startTombEmergence(s.near, 900); // Still rising when he leaves it.
  s.passages.start(request(s, { from: s.near, to: s.far, target }), false);
  assert.equal(s.near.getObjectByName('TombEmergence'), undefined);
  s.passages.update(1700);
  if (interrupt === 'finish') s.passages.finish('P1');
  if (interrupt === 'clear') s.passages.clear();
  if (interrupt === 'tomb') { s.far.removeFromParent(); s.props--; s.passages.update(1716); }
  if (interrupt === 'character') { s.character.removeFromParent(); s.props--; s.passages.update(1716); }
  assert.equal(s.passages.size, 0);
  restored(s, target);
}
assert.equal(tombPassageWarmupRoots(new THREE.Group(), new THREE.Group()).length, 1);
console.log('Tomb entry, exit and travel checks passed.');
