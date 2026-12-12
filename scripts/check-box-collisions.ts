import assert from 'node:assert/strict';
import * as THREE from 'three';
import { applyCommand, createHotseatTestState, createMultiplayerState, createPipeTestState, createTrenchTestState, forecastAbility,
  type BoardObject, type GameCommand, type GameState, type GameStateWithQuestPhases } from '../shared/game.ts';
import { MatchReplayRecorder, ReplayCursor } from '../shared/match-replay.ts';
import { syncCrateDamage } from '../src/crate-damage.ts';
import { fractureCrate } from '../src/crate-fracture.ts';
import { intersectBoardTargets } from '../src/board-picking.ts';

const step = (state: GameState, command: GameCommand): GameStateWithQuestPhases => {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return JSON.parse(JSON.stringify(result.state));
};
const box = (x: number, hp = 2): BoardObject => ({
  id: 'box', name: 'Wooden Box', kind: 'wooden-box', hp, maxHp: 2, position: { x, y: 1 }, respawnEligible: true,
});
const lineup = { P1: 'shinobi', P2: 'orkk', P3: 'magician' } as const;
for (const arena of [createHotseatTestState(true, 'shinobi', 2), createHotseatTestState(true, 'shinobi', 3),
  createTrenchTestState(true), createPipeTestState(true), createMultiplayerState(lineup),
  createMultiplayerState(lineup, 'trench'), createMultiplayerState(lineup, 'pipe')]) {
  const boxes = arena.objects.filter(object => object.kind === 'wooden-box');
  assert.ok(boxes.length && boxes.every(object => object.hp === 2 && object.maxHp === 2));
}

function setup(character: 'shinobi' | 'orkk' = 'shinobi') {
  const state = createHotseatTestState(true, character, 3);
  state.elevations = {};
  state.objects = [box(3)];
  state.players.P1.position = { x: 2, y: 1 };
  state.players.P2.position = { x: 5, y: 1 };
  state.players.P3.position = { x: 8, y: 8 };
  return state;
}

function throwBox(state: GameState) {
  state.phase = 'choosing-force-throw-direction';
  state.forceThrow = { casterId: 'P1', level: 1, distance: 3, targetRange: 4, targetKind: 'object', targetId: 'box', undo: null };
  return step(state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 5, y: 1 } });
}
const initial = setup();
const recorder = new MatchReplayRecorder('hotseat', () => 'box');
recorder.capture(initial);
const hit = throwBox(initial);
assert.deepEqual(hit.objects, [box(4, 1)]);
assert.equal(hit.players.P2.hp, initial.players.P2.hp - 1);
assert.equal(hit.players.P1.matchStats?.objectsDestroyed, 0);
assert.equal(hit.appleObjects?.length ?? 0, 0);
assert.equal(hit.questPhases?.objectRespawns?.length ?? 0, 0);
assert.equal(hit.objectPushAnimations.filter(event => event.boxDamaged).length, 1);
assert.ok(!hit.objectPushAnimations.some(event => event.removeOnComplete));
assert.equal(hit.objectPushAnimations.find(event => event.boxDamaged)?.waitForAnimationId,
  hit.objectPushAnimations.find(event => event.objectId === 'box' && event.path)?.id);
recorder.capture(hit);
hit.turn++;
const broken = throwBox(hit);
assert.equal(broken.objects.length, 0);
assert.equal(broken.players.P2.hp, initial.players.P2.hp - 2);
assert.equal(broken.players.P1.matchStats?.objectsDestroyed, 1);
assert.equal(broken.questPhases?.objectRespawns?.length, 1);
assert.deepEqual(broken.appleObjects?.map(apple => apple.position), [box(4).position]);
assert.equal(broken.objectPushAnimations.filter(event => event.destroy).length, 1);
assert.equal(broken.objectPushAnimations.find(event => event.destroy)?.waitForAnimationId,
  broken.objectPushAnimations.find(event => event.objectId === 'box' && event.path)?.id);
const replay = recorder.capture({ ...broken, phase: 'finished', winner: 'P1' });
assert.ok(replay);
const cursor = new ReplayCursor(JSON.parse(JSON.stringify(replay)));
assert.equal(cursor.state.objects[0].hp, 2);
assert.equal(cursor.next()?.state.objects[0].hp, 1);
assert.equal(cursor.next()?.state.objects.length, 0);

const due = createHotseatTestState(true, 'shinobi', 2) as GameStateWithQuestPhases;
due.questPhases = structuredClone(broken.questPhases);
due.questPhases!.objectRespawns = [{ dueRound: 2 }];
due.turn = 1;
due.activePlayerId = 'P2';
due.roundFirstPlayerId = 'P1';
due.players.P2.hand = [];
const replacement = step(due, { type: 'end-turn', playerId: 'P2' }).objects.find(object => object.id.startsWith('respawn-box-'));
assert.equal(replacement?.hp, 2);
assert.equal(replacement?.maxHp, 2);

for (const hp of [1, 2]) {
  const slide = createTrenchTestState(false, 'magician', 'dummy') as GameStateWithQuestPhases;
  slide.phase = 'active';
  slide.activePlayerId = 'P1';
  slide.players.P1.position = { x: 3, y: 2 };
  slide.players.P1.movementRemaining = 2;
  slide.players.P2.position = { x: 8, y: 7 };
  slide.objects = [
    { ...box(3, hp), position: { x: 3, y: 4 } },
    { id: 'wall', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 5 } },
  ];
  const move = { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } } as const;
  if (hp === 1) {
    assert.equal(step(slide, move).movementUndo, null, 'Revealing a random respawn timer commits the move.');
    // With a Box already queued no new random timer is revealed, so undo remains available.
    slide.questPhases = structuredClone(due.questPhases);
  }
  const impact = step(slide, move);
  assert.equal(impact.objects.find(obj => obj.id === 'box')?.hp, hp === 1 ? undefined : 1);
  const restored = step(impact, { type: 'cancel-movement', playerId: 'P1' });
  assert.deepEqual(restored.objects, slide.objects);
  assert.deepEqual(restored.questPhases?.objectRespawns, slide.questPhases?.objectRespawns);
  assert.deepEqual(restored.objectPushAnimations, slide.objectPushAnimations);
  assert.equal(restored.players.P1.matchStats?.objectsDestroyed, 0);
}

const twoBoxes = setup();
twoBoxes.players.P2.position = { x: 8, y: 1 };
twoBoxes.objects.push({ ...box(5, 1), id: 'stationary' });
const impact = throwBox(twoBoxes);
assert.deepEqual(impact.objects, [box(4, 1)]);
assert.equal(impact.objectPushAnimations.find(event => event.destroy)?.waitForAnimationId,
  impact.objectPushAnimations.find(event => event.objectId === 'box' && event.path)?.id);

let pulls = setup();
pulls.objects = [box(6)];
pulls.players.P2.position = { x: 8, y: 7 };
for (let i = 0; i < 2; i++) {
  pulls.phase = 'choosing-force-pull-target';
  pulls.forcePull = { casterId: 'P1', level: 1, distance: 1, targetRange: 4, undo: null };
  pulls = step(pulls, { type: 'force-pull-target', playerId: 'P1', targetKind: 'object', targetId: 'box' });
}
assert.equal(pulls.objects[0].hp, 2, 'Repeated movement by itself costs no durability.');

for (const level of [1, 2, 3]) for (const hp of [1, 2]) {
  const orkk = setup('orkk');
  orkk.objects = [box(3, hp), { ...box(5), id: 'other' }];
  orkk.players.P2.position = { x: 8, y: 1 };
  orkk.phase = 'choosing-kyk-direction';
  orkk.forceThrow = { casterId: 'P1', level, distance: 3, targetRange: 1, targetKind: 'object', targetId: 'box', undo: null };
  const result = step(orkk, { type: 'kyk-direction', playerId: 'P1', to: { x: 4, y: 1 } });
  assert.equal(result.objects.find(obj => obj.id === 'box')?.hp, level === 3 || hp === 1 ? undefined : 1);
  assert.equal(result.objects.find(obj => obj.id === 'other')?.hp, 1, 'Kyk 3 only destroys the pushed Object outright.');
}
for (const hp of [1, 2]) {
  const orkk = setup('orkk');
  orkk.objects = [box(4, hp)];
  orkk.phase = 'choosing-arkane-arow-target';
  orkk.arkaneArow = { casterId: 'P1', level: 1, range: 3, undo: null };
  const command = { type: 'arkane-arow-target', playerId: 'P1', to: box(4).position } as const;
  assert.equal(forecastAbility(orkk, command)?.effects[0].label, hp === 1 ? 'Destroyed' : 'Damaged');
  assert.equal(orkk.objects[0].hp, hp);
  const result = step(orkk, command);
  const impact = result.objectPushAnimations.find(event => event.objectId === 'box')!;
  assert.equal(impact.triggerAnimationId, result.objectPushAnimations.find(event => event.collisionTargetId === 'box')!.id);
  assert.equal(hp === 1 ? impact.destroy : impact.boxDamaged, true);
}

// Model state can arrive before the GLB, persist through replay updates, then revert on undo.
const root = new THREE.Group();
root.userData.objectId = 'box';
const fallback = new THREE.Group();
fallback.name = 'WoodenBoxProceduralFallback';
root.add(fallback);
syncCrateDamage(root, true);
const oldBoards = root.getObjectByName('DamagedCrateBoards')!;
assert.ok(oldBoards);
fallback.removeFromParent();
const model = new THREE.Group();
model.name = 'ArenaCrateImportedModel';
const original = new THREE.BoxGeometry(1.38, 1.38, 1.38, 6, 6, 6).translate(0, .69, 0);
const mesh = new THREE.Mesh(original, new THREE.MeshStandardMaterial());
model.add(mesh);
root.add(model);
syncCrateDamage(root, true);
assert.notEqual(mesh.geometry, original);
assert.equal(oldBoards.parent, null);
const boards = root.getObjectByName('DamagedCrateBoards')!;
syncCrateDamage(root, true);
assert.equal(root.getObjectByName(boards.name), boards);
const ray = new THREE.Raycaster(new THREE.Vector3(-.28, 3, -.14), new THREE.Vector3(0, -1, 0));
assert.equal(intersectBoardTargets(ray, [root])[0].object.userData.objectId, 'box');
const debris = [...fractureCrate(root, model), ...fractureCrate(root, boards)];
assert.ok(debris.length > 6);
for (const piece of debris) {
  assert.ok(piece.geometry.attributes.position.array.every(Number.isFinite));
  assert.ok(!piece.material.vertexColors || piece.geometry.attributes.color);
}
syncCrateDamage(root, false);
assert.equal(mesh.geometry, original);
assert.equal(root.getObjectByName(boards.name), undefined);
console.log('Box durability, collision timing, rewards, replays, damage model, picking, undo and fracture checks passed.');
