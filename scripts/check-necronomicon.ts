import assert from 'node:assert/strict';
import { applyCommand, availableNecronomiconTombSquares, canDefendInsideTomb, cardDefinition, createHotseatTestState, createWrecknaTomb, type GameCommand, type GameState } from '../shared/game.ts';
import { interactionPlayer } from '../src/interaction-player.ts';

assert.equal(cardDefinition({ instanceId: '', cardId: 'necronomicon' }).levelEffects?.[1], 'Teleport into the infused Tomb. You may create another Tomb adjacent to it.');
function step(state: GameState, command: GameCommand): GameState {
  const before = JSON.stringify(state), result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  assert.equal(JSON.stringify(state), before); return result.state;
}
function setup(level: 1 | 2 | 3, players: 2 | 3, blocked = false) {
  let state = createHotseatTestState(true, 'wreckna', players);
  state.objects = []; state.elevations = {};
  state.players.P1.position = { x: 2, y: 1 }; state.players.P2.position = { x: 8, y: 7 };
  if (state.players.P3) state.players.P3.position = { x: 7, y: 7 };
  state.players.P1.hp = 13; state.players.P1.hand = [];
  state.players.P1.deck = [{ instanceId: 'draw', cardId: 'attack-2' }];
  state.players.P1.spellEcho = [null, null, null];
  state.players.P1.spellEcho[level - 1] = { instanceId: 'necro', cardId: 'necronomicon' };
  const tomb = createWrecknaTomb(state, 'P1', { x: 3, y: 2 })!;
  if (blocked) for (let x = 2; x <= 4; x++) for (let y = 1; y <= 3; y++) {
    if (x === 3 && y === 2) continue;
    state.objects.push({ id: `block-${x}-${y}`, kind: 'box', name: 'Box', hp: 3, maxHp: 3, position: { x, y } });
  }
  state = step(state, { type: 'use-echo-perk', playerId: 'P1', position: level });
  state = step(state, { type: 'necronomicon-tomb-target', playerId: 'P1', objectId: tomb.id });
  state = step(state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' });
  return { state, tomb };
}
for (const players of [2, 3] as const) for (const level of [1, 2, 3] as const) {
  let { state, tomb } = setup(level, players);
  assert.equal(state.objects.find(o => o.id === tomb.id)?.phylacteryType, 'might');
  assert.equal(state.players.P1.hp, level === 3 ? 14 : 13);
  assert.equal(state.players.P1.hand.some(c => c.instanceId === 'draw'), level === 3);
  assert.ok(!state.players.P1.necronomiconTombDefenseActive);
  assert.equal(canDefendInsideTomb(state.players.P1, { instanceId: '', cardId: 'brain-freeze' }), false);
  assert.equal(canDefendInsideTomb(state.players.P1, { instanceId: '', cardId: 'tomb-block' }), true);
  if (level === 1) { assert.equal(state.phase, 'active'); assert.deepEqual(state.players.P1.position, { x: 2, y: 1 }); continue; }
  assert.equal(state.phase, 'choosing-necronomicon-extra-tomb'); assert.equal(interactionPlayer(state), 'P1');
  assert.deepEqual(state.players.P1.position, tomb.position); assert.equal(state.players.P1.wrecknaInsideTombId, tomb.id);
  assert.deepEqual(state.players.P1.visualMovement, { from: { x: 2, y: 1 }, path: [tomb.position], sourceCardId: 'necronomicon' });
  assert.equal(availableNecronomiconTombSquares(state).length, 8);
  const placement = { type: 'necronomicon-extra-tomb-square' as const, playerId: 'P1' as const, to: { x: 4, y: 3 } };
  assert.ok(!applyCommand(state, { ...placement, playerId: 'P2' }).ok);
  assert.ok(!applyCommand(state, { ...placement, to: { x: 3, y: 2 } }).ok);
  assert.ok(!applyCommand(state, { ...placement, to: { x: 6, y: 3 } }).ok);
  const skipped = step(state, { ...placement, to: null });
  assert.equal(skipped.phase, 'active'); assert.equal(skipped.objects.filter(o => o.kind === 'tomb').length, 1);
  assert.equal(skipped.players.P1.wrecknaInsideTombId, tomb.id);
  if (level === 2) {
    assert.ok(!applyCommand(skipped, { type: 'undo-last-action', playerId: 'P1' }).ok, 'Phylactery choice retains its existing Undo commitment');
  }
  state = step(state, placement);
  const extra = state.objects.find(o => o.id !== tomb.id && o.kind === 'tomb')!;
  assert.ok(extra); assert.equal(extra.ownerId, 'P1'); assert.ok(!extra.phylacteryType);
  assert.deepEqual(extra.position, placement.to); assert.equal(state.phase, 'active');
  assert.ok(!applyCommand(state, placement).ok, 'Only one extra Tomb can be created');
}
assert.equal(setup(2, 2, true).state.phase, 'active', 'No available adjacent Square skips the optional placement');
console.log('Necronomicon checks passed: levels 1–3, duel/FFA teleport, optional adjacent placement/skip, ownership/occupancy/range/repeat guards, blocked adjacency, no universal defense permission and Level 3 rewards.');
