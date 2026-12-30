import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ORKK_LEAP_SETTLE_SECONDS, planOrkkLeap, removeLeapForwardMotion, sampleOrkkLeap } from '../src/orkk-leap.ts';
import { stabilizeOrkkHeldProps } from '../src/orkkHeldProps.ts';

class NodeProgressEvent {
  type: string;
  loaded: number;
  total: number;
  lengthComputable: boolean;

  constructor(type: string, init: { loaded?: number; total?: number } = {}) {
    this.type = type;
    this.loaded = init.loaded ?? 0;
    this.total = init.total ?? 0;
    this.lengthComputable = this.total > 0;
  }
}

(globalThis as typeof globalThis & { ProgressEvent?: typeof NodeProgressEvent }).ProgressEvent ??= NodeProgressEvent;

function stripGlbMaterials(data: Buffer) {
  let offset = 12;
  let json: any;
  let binary = Buffer.alloc(0);
  while (offset < data.length) {
    const length = data.readUInt32LE(offset);
    const type = data.toString('ascii', offset + 4, offset + 8);
    const chunk = data.subarray(offset + 8, offset + 8 + length);
    if (type === 'JSON') json = JSON.parse(chunk.toString('utf8').trimEnd());
    if (type === 'BIN\0') binary = Buffer.from(chunk);
    offset += 8 + length;
  }
  for (const mesh of json.meshes ?? []) for (const primitive of mesh.primitives ?? []) delete primitive.material;
  delete json.materials;
  delete json.textures;
  delete json.images;
  delete json.samplers;
  const jsonBody = Buffer.from(JSON.stringify(json));
  const jsonPadding = (4 - jsonBody.length % 4) % 4;
  const jsonChunk = Buffer.concat([jsonBody, Buffer.alloc(jsonPadding, 0x20)]);
  const binaryPadding = (4 - binary.length % 4) % 4;
  const binaryChunk = Buffer.concat([binary, Buffer.alloc(binaryPadding)]);
  const output = Buffer.alloc(12 + 8 + jsonChunk.length + 8 + binaryChunk.length);
  output.write('glTF', 0, 'ascii');
  output.writeUInt32LE(2, 4);
  output.writeUInt32LE(output.length, 8);
  output.writeUInt32LE(jsonChunk.length, 12);
  output.write('JSON', 16, 'ascii');
  jsonChunk.copy(output, 20);
  const binaryHeader = 20 + jsonChunk.length;
  output.writeUInt32LE(binaryChunk.length, binaryHeader);
  output.write('BIN\0', binaryHeader + 4, 'ascii');
  binaryChunk.copy(output, binaryHeader + 8);
  return output;
}

const filepath = path.resolve('public/models/da-orkh-optimized-skill03.glb');
const stripped = stripGlbMaterials(fs.readFileSync(filepath));
const arrayBuffer = stripped.buffer.slice(stripped.byteOffset, stripped.byteOffset + stripped.byteLength) as ArrayBuffer;
const asset = await new Promise<Awaited<ReturnType<GLTFLoader['parseAsync']>>>((resolve, reject) => {
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(arrayBuffer, '', resolve, reject);
});
const model = asset.scene as THREE.Group;
stabilizeOrkkHeldProps(model);
const mixer = new THREE.AnimationMixer(model);

function assertHeldProps(label: string) {
  model.updateWorldMatrix(true, true);
  for (const [propName, handName] of [['Ironbound_Obelisk', 'LeftHand'], ['Bloodcore_Scepter', 'RightHand']] as const) {
    const prop = model.getObjectByName(propName);
    const hand = model.getObjectByName(handName);
    assert.ok(prop && hand, `${propName} and ${handName} exist`);
    const center = new THREE.Box3().setFromObject(prop).getCenter(new THREE.Vector3());
    const handPosition = hand.getWorldPosition(new THREE.Vector3());
    assert.ok(center.distanceTo(handPosition) < 2, `${propName} remains attached during ${label}`);
  }
}

const skill03 = asset.animations.find((animation) => animation.name === 'DaOrkh_Skill_03');
assert.ok(skill03, 'Runtime GLB contains Skill 03');
mixer.clipAction(skill03).play();
mixer.setTime(28 / 24);
assertHeldProps('Skill 03 frame 28');
mixer.stopAllAction();

const leap = asset.animations.find((animation) => animation.name === 'Leap');
assert.ok(leap, 'Runtime GLB contains Leap');
const lastLeapFrame = 61;
assert.ok(Math.abs(leap.duration - lastLeapFrame / 30) < 0.0001, 'Leap ends at frame 61');
const hips = model.getObjectByName('Hips');
assert.ok(hips);
const rawLeap = mixer.clipAction(leap).setLoop(THREE.LoopOnce, 1).play();
rawLeap.clampWhenFinished = true;
mixer.setTime(0);
const start = hips.position.clone();
let peak = start.y;
for (let frame = 1; frame <= lastLeapFrame; frame++) {
  mixer.setTime(frame === lastLeapFrame ? leap.duration : frame / 30);
  peak = Math.max(peak, hips.position.y);
  assertHeldProps(`Leap frame ${frame}`);
}
assert.ok(peak > start.y + 80 && hips.position.z > start.z + 340, 'Leap retains vertical and forward root motion');

// Charge moves the board position, so the pose itself must stay over it.
const idle = asset.animations.find((animation) => animation.name === 'DaOrkh_Idle_No_Shield')!;
const inPlace = removeLeapForwardMotion(leap, idle);
mixer.stopAllAction();
model.scale.setScalar(1.6);
const action = mixer.clipAction(inPlace).setLoop(THREE.LoopOnce, 1).play();
action.timeScale = 0;
const from = new THREE.Vector3(), to = new THREE.Vector3(0, 0, 4 * 1.92), body = new THREE.Vector3();
const plan = planOrkkLeap(from, to);
const toe = model.getObjectByName('LeftToeBase')!;
let touchdownZ: number | undefined;
let airborne = 0;
for (let i = 0; i <= 120; i++) {
  const elapsed = plan.durationMs * i / 120;
  const pose = sampleOrkkLeap(plan, elapsed, from, to, body);
  action.time = pose.clipTime;
  mixer.update(1 / 60);
  assert.ok(Math.abs(action.time - pose.clipTime) < 1e-6, 'The movement clock drives the Leap pose');
  model.updateWorldMatrix(true, true);
  const foot = toe.getWorldPosition(new THREE.Vector3());
  assert.ok(Math.abs(hips.getWorldPosition(new THREE.Vector3()).z) < 0.35, 'Leap has no second forward displacement');
  airborne = Math.max(airborne, foot.y);
  if (elapsed > plan.touchdownMs + 40) {
    assert.ok(foot.y < 0.2, 'The leading foot is on the ground after touchdown');
    touchdownZ ??= foot.z + body.z;
    assert.ok(Math.abs(foot.z + body.z - touchdownZ) < 0.2, 'The planted foot does not slide');
  }
}
assert.ok(airborne > 1.4, 'The leap clears a Wooden Box');
assert.equal(action.time, ORKK_LEAP_SETTLE_SECONDS);

console.log('Da Orkk held-prop checks passed.');
