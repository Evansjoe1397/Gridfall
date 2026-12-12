import assert from 'node:assert/strict';
import { closeSync, openSync, readSync } from 'node:fs';
import { Bone, Group, Object3D, Quaternion, Vector3 } from 'three';
import { applyCommand, createHotseatTestState, type GameState } from '../shared/game.ts';
import { merylinGait, merylinMovementDuration } from '../src/merylinAnimation.ts';
import { johnMovementClip, johnMovementDuration } from '../src/johnChristLocomotion.ts';
import { applySlidePose, slideRouteSample, slideTimeline } from '../src/slideAnimation.ts';
import { createKazka } from '../src/kazkaModel.ts';

function step(state: GameState, command: Parameters<typeof applyCommand>[1]) {
  const result = applyCommand(state, command);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
  return result.state;
}
function setup() {
  const state = createHotseatTestState(false, 'merylin', 2);
  state.phase = 'active'; state.activePlayerId = 'P1'; state.objects = []; state.elevations = {};
  state.players.P1.position = { x: 3, y: 3 }; state.players.P2.position = { x: 6, y: 3 };
  state.players.P1.freeMoveUsed = true; state.players.P1.movementRemaining = 1;
  state.players.P1.hand = [];
  return state;
}
for (const level of [1, 2, 3] as const) {
  let state = setup();
  state.players.P1.spellEcho[level - 1] = { instanceId: 'windwalker', cardId: 'windwalker-stance' };
  state = step(state, { type: 'use-echo-perk', playerId: 'P1', position: level });
  state = step(state, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
  assert.equal(state.players.P1.visualMovement?.fastRun, true, `Windwalker level ${level} runs one square`);
  state = step(state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(state.players.P1.windwalkerActive, false);
}
for (const character of ['merylin', 'shinobi', 'orkk', 'spectre', 'john-christ', 'magician', 'wreckna'] as const) {
  let state = setup(); state.players.P1.character = character; state.phase = 'dashing';
  state = step(state, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
  assert.notEqual(state.phase, 'dashing', 'Last Dash step ends Dash');
  assert.equal(state.players.P1.visualMovement?.fastRun, true, `${character} retains Dash gait after turn end`);
}
let state = setup(); state.players.P1.character = 'shinobi';
state.players.P2.position = { x: 4, y: 3 }; state.players.P2.character = 'merylin';
state.players.P1.hand = [{ instanceId: 'attack', cardId: 'attack-3' }];
state.players.P2.hand = [{ instanceId: 'yamato', cardId: 'yamato' }];
state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2', targetKind: 'player' });
state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'yamato' });
state = step(state, { type: 'yamato-move', playerId: 'P2', to: { x: 5, y: 3 } });
assert.equal(state.players.P2.visualMovement?.fastRun, true);
assert.equal(state.players.P2.visualMovement?.sourceCardId, 'yamato');
assert.equal(merylinGait(1), 'Casual_Walk'); assert.equal(merylinGait(1, true), 'Running');
assert.equal(johnMovementClip(1), 'Walk'); assert.equal(johnMovementClip(1, true), 'Run');
assert.ok(merylinMovementDuration(1, true) < merylinMovementDuration(1));
assert.ok(johnMovementDuration(1, true) < johnMovementDuration(1));

const route = slideTimeline([{ entryIndex: 2, exitIndex: 3, collided: false }, { entryIndex: 5, exitIndex: 5, collided: true }], 6, 1500)!;
assert.deepEqual(route.segments.map(({ from, to, slide }) => [from, to, slide?.collided]), [
  [0, 2, undefined], [2, 3, false], [3, 4.65, undefined], [4.65, 5, true], [5, 6, undefined],
]);
assert.equal(slideRouteSample(route, route.segments[3].start).segment.slide?.collided, true);
assert.equal(slideRouteSample(route, route.duration).progress, 1);
assert.equal(slideTimeline([{ entryIndex: 1, exitIndex: 3, collided: false }], 3, 900, undefined, 750)?.duration, 750);

const assets = [
  ['shinobi', 'obi-wan-optimized'], ['orkk', 'da-orkh-optimized-skill03'], ['magician', 'celestial-archmage'],
  ['john-christ', 'john-christ'], ['john-christ', 'john-christ-spirit'], ['spectre', 'spectre-optimized'],
  ['merylin', 'merylin-pendragon'], ['fyrebanks', 'crimson-archmage'],
] as const;
for (const [character, asset] of assets) {
  const fd = openSync(new URL(`../public/models/${asset}.glb`, import.meta.url), 'r');
  const header = Buffer.alloc(20);
  readSync(fd, header);
  const json = Buffer.alloc(header.readUInt32LE(12));
  readSync(fd, json);
  closeSync(fd);
  const gltf = JSON.parse(json.toString());
  const joints = new Set<number>(gltf.skins.flatMap((skin: { joints: number[] }) => skin.joints));
  const nodes: Object3D[] = gltf.nodes.map((node: { name: string; translation?: number[]; rotation?: number[]; scale?: number[] }, i: number) => {
    const object = joints.has(i) ? new Bone() : new Group();
    object.name = node.name ?? '';
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    return object;
  });
  gltf.nodes.forEach((node: { children?: number[] }, i: number) => node.children?.forEach((child) => nodes[i].add(nodes[child])));
  const root = new Group(), body = new Group(), model = new Group();
  root.add(body); body.add(model);
  model.add(...gltf.scenes[gltf.scene ?? 0].nodes.map((i: number) => nodes[i]));
  const initial = nodes.map((node) => node.quaternion.clone());
  const restore = applySlidePose(root, character, 1, -1, .52, true);
  assert.ok(restore && !body.quaternion.equals(new Quaternion()), `${asset} turns into a surf stance`);
  for (const side of ['Left', 'Right']) {
    const arm = nodes.find((node) => node.name.endsWith(`${side}Arm`))!;
    const elbow = nodes.find((node) => node.name.endsWith(`${side}ForeArm`))!;
    const reach = body.worldToLocal(elbow.getWorldPosition(new Vector3())).sub(body.worldToLocal(arm.getWorldPosition(new Vector3()))).normalize();
    assert.ok(Math.abs(reach.x) > .7, `${asset}: ${side} arm extends sideways to balance`);
  }
  restore();
  assert.ok(nodes.every((node, i) => node.quaternion.equals(initial[i])), `${asset} restores the original pose`);
  assert.equal(body.position.y, 0);
}
const kazka = createKazka();
const kazkaArm = kazka.getObjectByName('SlideLeftArm')!;
const restoreKazka = applySlidePose(kazka, 'kazka', -1, 0, .5, false)!;
assert.ok(!kazkaArm.quaternion.equals(new Quaternion()));
restoreKazka();
assert.ok(kazkaArm.quaternion.equals(new Quaternion()));
console.log('Movement animation checks passed, including Slide timing and character rigs.');

