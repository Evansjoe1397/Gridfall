import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, effectiveMoveRange, type GameCommand, type GameState } from '../shared/game.ts';

function setup(stack: boolean, movement = 0) {
  const state = createHotseatTestState(true, 'wreckna', 2, 'shinobi');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  Object.assign(state.players.P1, { position: { x: 2, y: 1 }, hand: [{ instanceId: 'hex', cardId: 'hex' }], movementRemaining: movement, movementSpentThisTurn: Math.max(0, 2 - movement) });
  state.players.P2.position = { x: 3, y: 1 };
  return state;
}
function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function fight(state: GameState, block = false) {
  if (block) state.players.P2.hand.push({ instanceId: 'block', cardId: 'block' });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'hex', targetId: 'P2' });
  state = step(state, block ? { type: 'defend', playerId: 'P2', cardInstanceId: 'block' } : { type: 'pass-defense', playerId: 'P2' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const acknowledge = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
assert.equal(cardDefinition({ instanceId: '', cardId: 'hex' }).effectText, "Before combat: Restore 1 MOV, then after combat: add Grave Chill to target's Hand.");
assert.equal(cardDefinition({ instanceId: '', cardId: 'hex' }).value, 2);
for (const stack of [false, true]) {
  for (const movement of [0, 1, 2, 4]) {
    let state = setup(stack, movement);
    const max = effectiveMoveRange(state.players.P1), enemyMax = effectiveMoveRange(state.players.P2), enemyRemaining = state.players.P2.movementRemaining;
    state = fight(state);
    assert.equal(state.players.P1.movementRemaining, movement < max ? movement + 1 : movement);
    assert.equal(effectiveMoveRange(state.players.P1), max);
    assert.equal(effectiveMoveRange(state.players.P2), enemyMax);
    assert.equal(state.players.P2.movementRemaining, enemyRemaining);
    assert.equal(state.players.P1.hexMovementBonus ?? 0, 0);
    assert.equal(state.players.P2.hexMovementPenalty ?? 0, 0);
    assert.ok(!state.players.P2.hand.some(c => c.cardId === 'grave-chill'));
    state = step(state, { type: 'ack-combat', playerId: 'P1' });
    assert.ok(!state.players.P2.hand.some(c => c.cardId === 'grave-chill'));
    state = step(state, { type: 'ack-combat', playerId: 'P2' });
    assert.equal(state.players.P2.hand.filter(c => c.cardId === 'grave-chill').length, 1);
    assert.equal(state.players.P2.hand.find(c => c.cardId === 'grave-chill')?.sourcePlayerId, 'P1');
  }
  let state = setup(stack);
  state.players.P2.hand = [{ instanceId: 'previous-chill', cardId: 'grave-chill' }];
  state = acknowledge(fight(state));
  assert.equal(state.players.P2.hand.filter(c => c.cardId === 'grave-chill').length, 1);
  assert.ok(state.players.P2.discard.some(c => c.instanceId === 'previous-chill'));
  state = acknowledge(fight(setup(stack), true));
  assert.equal(state.players.P1.movementRemaining, 0, 'Block cancels restoration');
  assert.ok(!state.players.P2.hand.some(c => c.cardId === 'grave-chill'), 'Block cancels Grave Chill');
  state = setup(stack); state.players.P1.traitBlocked = true;
  state = acknowledge(fight(state)); assert.equal(state.players.P1.movementRemaining, 1, 'Hex is not a Trait');
  assert.ok(state.players.P2.hand.some(c => c.cardId === 'grave-chill'));
  state = setup(stack);
  state.objects.push({ id: 'box', kind: 'wooden-box', name: 'Wooden Box', hp: 3, maxHp: 3, position: { x: 2, y: 2 } });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'hex', targetId: 'box', targetKind: 'object' });
  assert.equal(state.players.P1.movementRemaining, 1, 'Self restoration also works against Objects');
  assert.ok(!Object.values(state.players).some(p => p.hand.some(c => c.cardId === 'grave-chill')), 'Objects cannot receive a Hand Card');
}
let might = setup(true);
might.objects.push({ id: 'might', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' });
might = step(might, { type: 'attack', playerId: 'P1', cardInstanceId: 'hex', targetId: 'P2' });
might = step(might, { type: 'pass-defense', playerId: 'P2' });
assert.equal(might.players.P1.movementRemaining, 1);
might = step(might, { type: 'wreckna-might-choice', playerId: 'P1', use: true });
assert.equal(might.players.P1.movementRemaining, 0, 'Restored MOV can pay Might immediately and is not restored twice');
assert.equal(might.combatReveal?.attackTotal, 3);
console.log('Hex checks passed: exact description, base ATT 2, before-combat capped restoration, no maximum MOV gain/theft, after-combat Grave Chill/replacement, blocking, Trait independence and Objects in both combat modes.');
