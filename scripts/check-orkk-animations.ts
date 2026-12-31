import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { mergeAnimation } from './orkk/merge-animation.ts';
import { createOrkkActions, ORKK_ANIMATIONS, ORKK_BASE_ATTACK_IMPACT_MS, orkkMovementDuration } from '../src/orkkAnimations.ts';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);
const read = (name: string) => readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
const load = (file: Buffer) => loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');

const classicFile = read('da-orkh-optimized-skill03');
const classic = await load(classicFile);
const looks = await Promise.all(['professor', 'stargazer', 'runebinder'].map(look => load(read(`da-orkh-${look}`))));

// The table works on every look and keeps the timing the board relies on.
for (const { scene } of [classic, ...looks]) {
  const mixer = new THREE.AnimationMixer(scene), actions = createOrkkActions(mixer, classic.animations);
  assert.deepEqual(Object.keys(actions), Object.keys(ORKK_ANIMATIONS));
  for (const [name, row] of Object.entries(ORKK_ANIMATIONS)) {
    const action = actions[name as keyof typeof actions];
    assert.equal(action.loop, 'once' in row ? THREE.LoopOnce : THREE.LoopRepeat, name);
    assert.equal(action.clampWhenFinished, 'once' in row, name);
    assert.equal(action.timeScale, 'speed' in row ? row.speed : 1, name);
  }
  assert.equal(new Set(Object.values(actions)).size, Object.keys(actions).length, 'Every row has its own action.');
  assert.ok(Math.abs(actions.BoxAttack.getClip().duration - 44 / 24) < .05);
  mixer.stopAllAction();
}
assert.ok(Math.abs(orkkMovementDuration(1) - 33 / 24 / 1.2 * 1000) < 1e-9);
assert.ok(Math.abs(orkkMovementDuration(2) - 24.8 / 24 / 1.1 * 1000) < 1e-9);
assert.ok(Math.abs(orkkMovementDuration(4) - 4 * 8 / 24 / 1.1 * 1000) < 1e-9);
assert.ok(Math.abs(orkkMovementDuration(1, true) - 8 / 24 / 1.1 * 1000) < 1e-9);
assert.ok(Math.abs(ORKK_BASE_ATTACK_IMPACT_MS - 23 / 24 * 1000 / 1.4) < 1e-9);
assert.throws(() => createOrkkActions(new THREE.AnimationMixer(classic.scene), classic.animations.filter(clip => clip.name !== 'Leap')), /missing: Leap/);

// Adding a clip exported from Blender: his old source file has one the game never used.
const sourceFile = read('da-orkh'), source = await load(sourceFile);
const merged = await mergeAnimation(classicFile, sourceFile, { clip: 'DaOrkh_Attack', name: 'Added' });
const updated = await load(merged.file);
assert.deepEqual(updated.animations.map(clip => clip.name), [...classic.animations.map(clip => clip.name), 'Added']);
classic.animations.forEach((clip, i) => clip.tracks.forEach((track, k) => {
  assert.deepEqual(updated.animations[i].tracks[k].times, track.times);
  assert.deepEqual(updated.animations[i].tracks[k].values, track.values, `${clip.name} is untouched`);
}));
const bones = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'LeftToeBase', 'RightFoot'];
function assertSamePose(scene: THREE.Object3D, clip: THREE.AnimationClip, original: THREE.AnimationClip, label: string) {
  const here = new THREE.AnimationMixer(scene), there = new THREE.AnimationMixer(source.scene);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  here.clipAction(clip).play(); there.clipAction(original).play();
  for (let time = 0; time < clip.duration; time += clip.duration / 15) {
    here.setTime(time); there.setTime(time);
    scene.updateMatrixWorld(true); source.scene.updateMatrixWorld(true);
    for (const name of bones) {
      const x = scene.getObjectByName(name)!, y = source.scene.getObjectByName(name)!;
      assert.ok(x.getWorldPosition(a).distanceTo(y.getWorldPosition(b)) < 1e-3, `${label}: ${name} position at ${time.toFixed(2)}`);
      assert.ok(x.getWorldQuaternion(qa).angleTo(y.getWorldQuaternion(qb)) < 2e-3, `${label}: ${name} rotation at ${time.toFixed(2)}`);
    }
  }
  here.stopAllAction(); there.stopAllAction();
}
const added = updated.animations.at(-1)!, original = source.animations.find(clip => clip.name === 'DaOrkh_Attack')!;
assert.ok(Math.abs(added.duration - original.duration) < 1e-4);
[updated, ...looks].forEach(({ scene }, i) => assertSamePose(scene, added, original, `figure ${i}`));

// The same rig exported in metres instead of centimetres still lands on the same pose.
function inMetres(file: Buffer) {
  const copy = Buffer.from(file), length = copy.readUInt32LE(12), json = JSON.parse(copy.toString('utf8', 20, 20 + length)), start = 28 + length;
  const scaled = new Set<number>(), scale = (accessor: number, change: (value: number, index: number) => number) => {
    if (scaled.has(accessor)) return;
    scaled.add(accessor);
    const { bufferView, byteOffset = 0, count, type } = json.accessors[accessor], view = json.bufferViews[bufferView], size = type === 'MAT4' ? 16 : 3;
    for (let i = 0; i < count * size; i++) {
      const at = start + (view.byteOffset ?? 0) + byteOffset + i * 4;
      copy.writeFloatLE(change(copy.readFloatLE(at), i), at);
    }
  };
  const joints = new Set<number>(json.skins[0].joints);
  joints.forEach(joint => { const node = json.nodes[joint]; if (node.translation) node.translation = node.translation.map((v: number) => v * .01); });
  json.nodes.find((node: { name: string }) => node.name === 'Da_Orkh_Rig').scale = [1, 1, 1];
  scale(json.skins[0].inverseBindMatrices, (value, i) => i % 4 < 3 ? value * .01 : value);
  for (const clip of json.animations) for (const { sampler, target } of clip.channels) if (target.path === 'translation' && joints.has(target.node)) scale(clip.samplers[sampler].output, value => value * .01);
  const text = Buffer.from(JSON.stringify(json)), chunk = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), header = Buffer.from(copy.subarray(0, 20));
  header.writeUInt32LE(chunk.length, 12);
  const out = Buffer.concat([header, chunk, copy.subarray(20 + length)]);
  out.writeUInt32LE(out.length, 8);
  return out;
}
const metres = await mergeAnimation(classicFile, inMetres(sourceFile), { clip: 'DaOrkh_Attack', name: 'Metres' });
assert.ok(metres.notes.some(note => note.includes('Converted from other units')));
assertSamePose(updated.scene, (await load(metres.file)).animations.at(-1)!, original, 'metres');

// Replacing never piles up data, and mistakes are refused with a reason.
const again = await mergeAnimation(merged.file, sourceFile, { clip: 'DaOrkh_Attack', name: 'Added', replace: true });
assert.ok(Math.abs(again.file.length - merged.file.length) < 64 * 1024 && again.file.length <= merged.file.length + 4096, `${merged.file.length} -> ${again.file.length}`);
const replaced = await load(again.file);
assert.equal(replaced.animations.length, updated.animations.length);
assertSamePose(replaced.scene, replaced.animations.at(-1)!, original, 'replaced');
await assert.rejects(mergeAnimation(classicFile, sourceFile), /Choose one with --clip/);
await assert.rejects(mergeAnimation(classicFile, sourceFile, { clip: 'Nope' }), /There is no "Nope"/);
await assert.rejects(mergeAnimation(classicFile, sourceFile, { clip: 'DaOrkh_Dead' }), /already has a clip/);
await assert.rejects(mergeAnimation(classicFile, read('kazka'), { clip: 'Idle' }), /different skeleton/);
await assert.rejects(mergeAnimation(classicFile, read('spectre-optimized'), { clip: 'Alert' }), /different skeleton/);
await assert.rejects(mergeAnimation(classicFile, Buffer.from('not a model at all, sorry')), /Not a GLB/);
console.log(`Da Orkk animations: ${Object.keys(ORKK_ANIMATIONS).length} rows play on all looks; adding (${(merged.addedBytes / 1024).toFixed(0)} KB), unit conversion, replacing and refusals passed.`);
