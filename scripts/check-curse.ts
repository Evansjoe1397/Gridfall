import assert from 'node:assert/strict';
import { NAGRAND_ARENA } from '../shared/arenas.ts';
import { applyCommand, cardDefinition, createHotseatTestState, distance, type GameCommand, type GameState } from '../shared/game.ts';

const curse = cardDefinition({ instanceId: 'curse-definition', cardId: 'decay' });
assert.equal(curse.levelEffects?.[1], "Add Grave Chill to target's Discard");
assert.equal(curse.levelEffects?.[2], "Block the target's Trait until the end of their turn. Create a Tomb on a random Square.");

function setup(level: 2 | 3) {
  const state = createHotseatTestState(true, 'wreckna', 2, 'shinobi');
  state.objects = [];
  state.elevations = {};
  state.players.P1.position = { x: 2, y: 2 };
  state.players.P2.position = { x: 3, y: 2 };
  state.players.P1.hand = [];
  state.players.P1.spellEcho = [null, null, null];
  state.players.P1.spellEcho[level - 1] = { instanceId: 'curse', cardId: 'decay' };
  state.players.P2.hand = [{ instanceId: 'existing-card', cardId: 'attack-2' }];
  state.players.P2.discard = [];
  return state;
}

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

function cast(state: GameState, level: 2 | 3) {
  const activated = step(state, { type: 'use-echo-perk', playerId: 'P1', position: level });
  return step(activated, { type: 'decay-target', playerId: 'P1', targetId: 'P2' });
}

for (const level of [2, 3] as const) {
  const state = cast(setup(level), level);
  const target = state.players.P2;
  assert.equal(state.players.P1.decayMovementBonus, 1);
  assert.equal(target.hexMovementPenalty, 1);
  assert.deepEqual(target.discard.map((card) => [card.cardId, card.sourcePlayerId]), [['grave-chill', 'P1']]);
  assert.deepEqual(target.hand.map((card) => card.cardId), ['attack-2']);
  assert.equal(Boolean(target.traitBlocked), level === 3);
  assert.equal(state.objects.filter((object) => object.kind === 'tomb').length, level === 3 ? 1 : 0);
}

const blockedCorner = { id: 'corner-box', name: 'Box', kind: 'wooden-box' as const, hp: 2, maxHp: 2, position: { x: 1, y: 0 } };
const originalRandom = Math.random;
try {
  for (const [roll, position] of [[0, { x: 1, y: 1 }], [0.9999, { x: 8, y: 7 }]] as const) {
    const state = setup(3);
    state.objects.push(blockedCorner);
    Math.random = () => roll;
    const resolved = cast(state, 3);
    assert.deepEqual(resolved.objects.map((object) => object.position), [blockedCorner.position, position]);
    const tomb = resolved.objects.find((object) => object.kind === 'tomb');
    assert.equal(tomb?.ownerId, 'P1');
    assert.equal(tomb?.hp, tomb?.maxHp);
    assert.equal(resolved.perkUndo, null, 'The player cannot undo a revealed random placement.');
  }
} finally {
  Math.random = originalRandom;
}

const full = setup(3);
for (let x = 1; x <= NAGRAND_ARENA.width; x++) for (let y = 0; y < full.boardSize; y++) {
  const position = { x, y };
  if (Object.values(full.players).some((player) => distance(player.position, position) === 0)) continue;
  full.objects.push({ ...blockedCorner, id: `box-${x}-${y}`, position });
}
const noRoom = cast(full, 3);
assert.deepEqual(noRoom.objects, full.objects);
assert.equal(noRoom.players.P2.traitBlocked, true);
assert.equal(noRoom.phase, 'active');

const protectedTarget = setup(3);
protectedTarget.players.P2.shinobiTurnProtection = { rewarded: false };
const protectedResult = cast(protectedTarget, 3);
assert.ok(!protectedResult.players.P2.traitBlocked);
assert.equal(protectedResult.players.P2.discard.length, 0);
assert.equal(protectedResult.objects.filter((object) => object.kind === 'tomb').length, 1);

let state = cast(setup(3), 3);
state = step(state, { type: 'end-turn', playerId: 'P1' });
assert.equal(state.activePlayerId, 'P2');
assert.equal(state.players.P2.traitBlocked, true);
state = step(state, { type: 'end-turn', playerId: 'P2' });
assert.equal(state.players.P2.traitBlocked, false);

console.log('Curse checks passed: cumulative effects, Trait block expiry, random Tomb placement, full board, and target protection.');
