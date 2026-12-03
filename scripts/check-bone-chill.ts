import assert from 'node:assert/strict';
import { CARDS, STARTING_DECKS, applyCommand, createHotseatTestState, effectiveMoveRange, type GameCommand, type GameState } from '../shared/game.ts';

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function setup(stack: boolean, range = 1, chilled = false, defense?: 'block' | 'devour') {
  const state = createHotseatTestState(true, 'wreckna', 2, defense === 'devour' ? 'spectre' : 'shinobi');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  Object.assign(state.players.P1, { position: { x: 2, y: 2 }, movementRemaining: 0, movementSpentThisTurn: 2, hp: 10 });
  state.players.P2.position = { x: 2 + range, y: 2 };
  state.players.P1.hand = [{ instanceId: 'bone', cardId: 'bone-chill' }];
  if (range > 2) state.players.P1.dakkothRangeBonus = range - 2;
  if (chilled) state.players.P2.hand.push({ instanceId: 'chilled', cardId: 'grave-chill' });
  if (defense) state.players.P2.hand.push({ instanceId: 'defense', cardId: defense });
  if (defense === 'devour') state.objects.push({ id: 'replica', name: 'Replica', kind: 'spectre-replica', ownerId: 'P2', position: { x: 8, y: 7 }, hp: 999, maxHp: 999 });
  return state;
}
function fight(state: GameState, defense?: 'block' | 'devour', replica = false) {
  state = step(state, replica
    ? { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'bone', origin: 'spectre', targetId: 'target-replica', targetKind: 'replica' }
    : { type: 'attack', playerId: 'P1', cardInstanceId: 'bone', targetId: 'P2', targetKind: 'player' });
  state = step(state, defense ? { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' } : { type: 'pass-defense', playerId: 'P2' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const ack = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const definition = CARDS.find(c => c.id === 'bone-chill');
assert.equal(definition?.value, 3);
assert.equal(definition?.effectText, "Value is 4 at melee Range. Before combat: restore 1 HP and MOV if this target is Chilled. Otherwise: add Grave Chill to target's Discard.");
assert.match(definition?.specialEffectText ?? '', /Hand.*Discard does not/);
assert.deepEqual(STARTING_DECKS.wreckna.attackFocus, ['finger-of-death', 'bone-chill']);
for (const stack of [false, true]) {
  for (const range of [1, 2, 3]) for (const chilled of [false, true]) {
    let state = setup(stack, range, chilled);
    const max = effectiveMoveRange(state.players.P1), enemyMax = effectiveMoveRange(state.players.P2), enemyMov = state.players.P2.movementRemaining;
    state = fight(state);
    assert.equal(state.combatReveal?.attackTotal, range === 1 ? 4 : 3);
    assert.equal(state.players.P1.hp, chilled ? 11 : 10, 'Healing resolves before acknowledgement');
    assert.equal(state.players.P1.movementRemaining, chilled ? 1 : 0);
    assert.equal(state.players.P2.discard.filter(c => c.cardId === 'grave-chill').length, chilled ? 0 : 1, 'Unchilled status is added before combat');
    assert.equal(effectiveMoveRange(state.players.P1), max); assert.equal(effectiveMoveRange(state.players.P2), enemyMax);
    assert.equal(state.players.P2.movementRemaining, enemyMov);
    state = ack(state);
    assert.equal(state.players.P1.hp, chilled ? 11 : 10); assert.equal(state.players.P1.movementRemaining, chilled ? 1 : 0);
    assert.equal(state.players.P2.discard.filter(c => c.cardId === 'grave-chill').length, chilled ? 0 : 1);
    assert.equal(state.players.P1.hexMovementBonus ?? 0, 0); assert.equal(state.players.P2.hexMovementPenalty ?? 0, 0);
  }
  let state = setup(stack);
  state.players.P2.discard = [{ instanceId: 'discard-only', cardId: 'grave-chill' }];
  state = fight(state); assert.equal(state.players.P1.hp, 10); assert.equal(state.players.P1.movementRemaining, 0);
  assert.equal(state.players.P2.discard.filter(c => c.cardId === 'grave-chill').length, 2, 'Discard-only target is not Chilled');
  state = setup(stack, 1, true); state.players.P1.hp = state.players.P1.maxHp; state.players.P1.movementRemaining = effectiveMoveRange(state.players.P1);
  state = fight(state); assert.equal(state.players.P1.hp, state.players.P1.maxHp); assert.equal(state.players.P1.movementRemaining, effectiveMoveRange(state.players.P1));
  state = setup(stack, 1, true); state.players.P1.hp = state.players.P1.maxHp;
  state = fight(state); assert.equal(state.players.P1.hp, state.players.P1.maxHp); assert.equal(state.players.P1.movementRemaining, 1);
  state = setup(stack, 1, true); state.players.P1.movementRemaining = effectiveMoveRange(state.players.P1);
  state = fight(state); assert.equal(state.players.P1.hp, 11); assert.equal(state.players.P1.movementRemaining, effectiveMoveRange(state.players.P1));
  for (const chilled of [false, true]) {
    state = fight(setup(stack, 1, chilled, 'block'), 'block');
    assert.equal(state.combatReveal?.attackTotal, 3, 'Existing cancellation also cancels melee bonus');
    assert.equal(state.players.P1.hp, 10); assert.equal(state.players.P1.movementRemaining, 0);
    assert.ok(!state.players.P2.discard.some(c => c.cardId === 'grave-chill'));
  }
  state = fight(setup(stack, 1, false, 'devour'), 'devour');
  assert.ok(!state.players.P2.discard.some(c => c.cardId === 'grave-chill'), 'Devour prevents status application');
  state = fight(setup(stack, 1, true, 'devour'), 'devour');
  assert.equal(state.players.P1.hp, 11, 'Devour does not prevent self healing against a Chilled target');
  assert.equal(state.players.P1.movementRemaining, 1);
  for (const chilled of [false, true]) {
    state = setup(stack, 2, chilled);
    state.objects.push({ id: 'target-replica', name: 'Replica', kind: 'spectre-replica', ownerId: 'P2', position: { x: 3, y: 2 }, hp: 999, maxHp: 999 });
    state = fight(state, undefined, true);
    assert.equal(state.combatReveal?.attackTotal, 4); assert.equal(state.players.P1.hp, chilled ? 11 : 10);
    assert.equal(state.players.P2.discard.filter(c => c.cardId === 'grave-chill').length, chilled ? 0 : 1);
  }
  state = setup(stack); state.players.P2.position = { x: 8, y: 7 };
  state.objects.push({ id: 'box', name: 'Box', kind: 'wooden-box', position: { x: 3, y: 2 }, hp: 4, maxHp: 4 });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'bone', targetId: 'box', targetKind: 'object' });
  assert.ok(!state.objects.some(o => o.id === 'box')); assert.equal(state.players.P1.hp, 10); assert.equal(state.players.P1.movementRemaining, 0);
  state = setup(stack); state.players.P2.hp = 1;
  state.players.P2.discard = Array.from({ length: 5 }, (_, i) => ({ instanceId: `copy-${i}`, cardId: 'grave-chill' }));
  state = fight(state); assert.equal(state.phase, 'finished'); assert.equal(state.pendingAttack, null);
}
let might = setup(true, 1, true);
might.objects.push({ id: 'might', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' });
might = step(might, { type: 'attack', playerId: 'P1', cardInstanceId: 'bone', targetId: 'P2' });
might = step(might, { type: 'pass-defense', playerId: 'P2' });
assert.equal(might.players.P1.movementRemaining, 1); assert.equal(might.players.P1.hp, 11);
might = step(might, { type: 'wreckna-might-choice', playerId: 'P1', use: true });
assert.equal(might.players.P1.movementRemaining, 0); assert.equal(might.players.P1.hp, 11, 'Resuming Might never repeats healing');
assert.equal(might.combatReveal?.attackTotal, 5);
console.log('Bone Chill checks passed: Hand-only Chilled, before-combat heal/MOV or Discard status, range 1/2/3 values, caps, no theft/repetition, blockers, Devour, replicas, Objects and lethal excess-copy cleanup in both combat modes.');
