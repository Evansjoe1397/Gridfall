import assert from 'node:assert/strict';
import { THE_SWAMP_ARENA, THE_TRENCH_ARENA } from '../shared/arenas.ts';
import { applyCommand, type GameStateWithQuestPhases, type GameCommand, arenaForState, baseSquareAt, cellLabel, createMultiplayerState, createSwampTestState, createTrenchTestState } from '../shared/game.ts';
import { arenaSelectMarkup } from '../src/arena-select.ts';
import { assetsForScene } from '../src/game-asset-catalog.ts';
import { createSwampEnvironment } from '../src/swamp-environment.ts';
import { Mesh } from 'three';

for (const flow of ['hotseat', 'online'] as const) {
  assert.ok(arenaSelectMarkup(flow).includes(`data-${flow}-arena="swamp"`));
}
const characters = { P1: 'magician', P2: 'shinobi' } as const;
for (const state of [createSwampTestState(), createMultiplayerState(characters, 'swamp')]) {
  const arena = arenaForState(state);
  assert.equal(arena, THE_SWAMP_ARENA);
  assert.deepEqual([arena.width, arena.height, state.boardSize], [8, 8, 8]);
  assert.deepEqual(state.elevations, {});
  assert.deepEqual(arena.drawSquares, []);
  assert.equal(arena.slideSquares?.length ?? 0, 0);
  assert.equal(arena.trenchSquares?.length ?? 0, 0);
  for (const id of ['P1', 'P2'] as const) {
    assert.equal(cellLabel(state.players[id].position), THE_TRENCH_ARENA.startingSquares[id]);
    for (const label of THE_TRENCH_ARENA.bases[id]) assert.equal(baseSquareAt(state, label)?.ownerId, id);
  }
  assert.equal(state.objects.length, 14);
  assert.ok(state.objects.every(obj => obj.kind === 'wooden-box' && obj.respawnEligible));
  const labels = state.objects.map(obj => cellLabel(obj.position));
  assert.equal(new Set(labels).size, 14);
  assert.ok(labels.every(label => !baseSquareAt(state, label)));
  assert.ok(state.objects.every(obj => obj.boxReward === undefined));
}
const seenBoxSquares = new Set<string>();
const originalRandom = Math.random;
let layoutSeed = 42;
try {
  Math.random = () => {
    layoutSeed = (Math.imul(layoutSeed, 1664525) + 1013904223) >>> 0;
    return layoutSeed / 2 ** 32;
  };
  for (let layout = 0; layout < 128; layout++) {
    const positions = createSwampTestState().objects.map(object => object.position);
    const quarterCounts = [0, 0, 0, 0];
    for (const cell of positions) {
      seenBoxSquares.add(cellLabel(cell));
      quarterCounts[Number(cell.x > 4) + 2 * Number(cell.y >= 4)]++;
      assert.ok(positions.every(other => Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) !== 1));
    }
    assert.deepEqual(quarterCounts.sort(), [3, 3, 4, 4]);
  }
} finally {
  Math.random = originalRandom;
}
assert.equal(seenBoxSquares.size, 60, 'Every square outside the bases can start with a box.');

for (const state of [createTrenchTestState(), createMultiplayerState(characters, 'trench')]) {
  assert.equal(arenaForState(state), THE_TRENCH_ARENA);
  assert.equal(state.objects.filter(obj => obj.kind === 'wall-pillar').length, 4);
  assert.equal(Object.keys(state.elevations).length, 8);
}
const assets = assetsForScene('swamp', []);
assert.deepEqual(assets.filter(path => path.endsWith('.glb')), ['models/arena-crate-square.glb']);
assert.equal(assets.filter(path => path.startsWith('textures/lordaeron/')).length, 6);
const half = THE_SWAMP_ARENA.width * 1.92 / 2;
const environment = createSwampEnvironment(half, { value: 0 });
const bank = environment.getObjectByName('MarshBanks');
assert.ok(bank instanceof Mesh);
const p = bank.geometry.attributes.position;
for (let i = 0; i < p.count; i++) {
  if (Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) <= half) assert.ok(Math.abs(p.getY(i) + .12) < .001);
}
console.log('Swamp and Trench duel setup, assets and level ground checked.');

function setup(): GameStateWithQuestPhases {
  const state = createSwampTestState(true, 'shinobi', 'magician');
  state.phase = 'active';
  state.activePlayerId = 'P1';
  state.objects = [];
  for (const player of Object.values(state.players)) {
    player.hand = [];
    player.freeMoveUsed = true;
    player.movementRemaining = 3;
    player.deck = [{ instanceId: player.id + '-test', cardId: 'attack-2' }];
  }
  state.players.P1.position = {x: 2, y: 1};
  state.players.P2.position = {x: 5, y: 1};
  return state;
}
function step(state: GameStateWithQuestPhases, command: GameCommand, roll: number) {
  const previous = Math.random;
  try {
    Math.random = () => roll;
    const result = applyCommand(state, command);
    assert.ok(result.ok, result.ok ? '' : result.error);
    return JSON.parse(JSON.stringify(result.state)) as GameStateWithQuestPhases;
  } finally { Math.random = previous; }
}

const cell = { x: 3, y: 1 };
for (const [roll, delay] of [[0, 2], [.4, 3], [.6, 4], [.99, 5]] as const) {
  const state = setup();
  state.objects.push({
    id: 'crate', name: 'Box', kind: 'wooden-box', position: cell, hp: 2, maxHp: 2, respawnEligible: true,
  });
  state.players.P1.hand.push({ instanceId: 'strike', cardId: 'attack-2' });
  const broken = step(state, {
    type: 'attack', playerId: 'P1', targetKind: 'object', targetId: 'crate', cardInstanceId: 'strike',
  }, roll);
  assert.equal(broken.objects.length, 0);
  assert.equal(broken.questPhases?.objectRespawns?.[0]?.dueRound, state.turn + delay);
  assert.equal(broken.swampPickups, undefined);
  assert.equal(broken.players.P1.deck.length, 1);
}

const due = setup();
due.questPhases ??= {} as NonNullable<GameStateWithQuestPhases['questPhases']>;
due.questPhases.objectRespawns = [{ dueRound: 2 }, { dueRound: null }];
due.turn = 1;
due.activePlayerId = 'P2';
due.roundFirstPlayerId = 'P1';
const landed = step(due, { type: 'end-turn', playerId: 'P2' }, .4);
assert.deepEqual(landed.questPhases?.objectRespawns, [{ dueRound: 5 }]);
const crate = landed.objects.find(obj => obj.id.startsWith('respawn-box-'))!;
assert.ok(crate && landed.objectPushAnimations.some(a => a.parachute && a.objectId === crate.id));

const fresh = setup();
fresh.objects = [{ ...crate, position: cell }];
fresh.phase = 'choosing-force-throw-direction';
fresh.forceThrow = { casterId: 'P1', level: 1, distance: 3, targetRange: 4, targetKind: 'object', targetId: crate.id, undo: null };
const damaged = step(fresh, { type: 'force-throw-direction', playerId: 'P1', to: { x: 5, y: 1 } }, .02);
assert.equal(damaged.objects[0].hp, 1);
assert.equal(damaged.objects[0].boxReward, undefined);
assert.equal(damaged.swampPickups, undefined);
console.log('Swamp box damage, no card drops and normal parachute timing checked.');
