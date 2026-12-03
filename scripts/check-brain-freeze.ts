import assert from 'node:assert/strict';
import { applicableCombatCardInstanceIds, applyCommand, cardDefinition, createHotseatTestState, type GameCommand, type GameState } from '../shared/game.ts';

function setup(stack: boolean, previousChill = false) {
  const state = createHotseatTestState(true, 'wreckna', 2, 'wreckna');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  state.players.P1.position = { x: 2, y: 2 }; state.players.P2.position = { x: 3, y: 2 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId: 'attack-2' }, { instanceId: 'next', cardId: 'attack-2' }, { instanceId: 'boost', cardId: 'vicious-mockery' }];
  state.players.P2.hand = [{ instanceId: 'brain', cardId: 'brain-freeze' }, { instanceId: 'normal', cardId: 'defend-1' }];
  if (previousChill) state.players.P1.hand.push({ instanceId: 'previous', cardId: 'grave-chill' });
  state.objects.push({ id: 'might', name: 'Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' });
  return state;
}
function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function finishStack(state: GameState) {
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const ack = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const description = cardDefinition({ instanceId: '', cardId: 'brain-freeze' });
assert.equal(description.value, 2);
assert.equal(description.effectText, "The Attacker can't use Combat Cards or Combat Effects in this combat or until the end of this turn. Add Grave Chill to Attacker's Hand after combat.");
for (const stack of [false, true]) for (const previous of [false, true]) {
  let state = setup(stack, previous);
  const attackerMov = state.players.P1.movementRemaining, defenderMov = state.players.P2.movementRemaining;
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'brain' });
  assert.equal(state.players.P1.brainFreezeCombatBlocked, true);
  assert.deepEqual(applicableCombatCardInstanceIds(state, 'P1'), []);
  assert.ok(!applyCommand(state, { type: 'wreckna-might-choice', playerId: 'P1', use: true }).ok);
  state = finishStack(state);
  assert.equal(state.combatReveal?.attackTotal, 2, 'Combat Cards and Might cannot boost the triggering combat');
  assert.equal(state.players.P1.hand.filter(c => c.cardId === 'grave-chill').length, previous ? 1 : 0);
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  assert.equal(state.players.P1.hand.filter(c => c.cardId === 'grave-chill').length, previous ? 1 : 0);
  state = step(state, { type: 'ack-combat', playerId: 'P2' });
  const chill = state.players.P1.hand.find(c => c.cardId === 'grave-chill');
  assert.ok(chill); assert.equal(chill.sourcePlayerId, 'P2'); assert.notEqual(chill.instanceId, 'previous');
  assert.equal(state.players.P1.hand.filter(c => c.cardId === 'grave-chill').length, 1);
  if (previous) assert.ok(state.players.P1.discard.some(c => c.instanceId === 'previous'));
  assert.equal(state.players.P1.movementRemaining, attackerMov); assert.equal(state.players.P2.movementRemaining, defenderMov);
  assert.equal(state.players.P1.hexMovementPenalty ?? 0, 0); assert.equal(state.players.P2.brainFreezeMovementBonus ?? 0, 0);
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'next', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'normal' });
  assert.equal(state.players.P1.brainFreezeCombatBlocked, true, 'Restriction lasts through later combat this turn');
  assert.deepEqual(applicableCombatCardInstanceIds(state, 'P1'), []);
  assert.ok(!applyCommand(state, { type: 'wreckna-might-choice', playerId: 'P1', use: true }).ok);
  state = ack(finishStack(state));
  assert.ok(state.players.P1.hand.some(c => c.instanceId === 'boost'), 'Blocked Combat Cards remain in Hand');
  state = step(state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(state.players.P1.brainFreezeCombatBlocked, false, 'Restriction expires at the affected turn end');
}
for (const stack of [false, true]) {
  let state = setup(stack); state.players.P1.character = 'john-christ';
  state.players.P1.hand = [{ instanceId: 'attack', cardId: 'blessed-might' }];
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = finishStack(step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'brain' }));
  assert.equal(state.players.P1.brainFreezeCombatBlocked, true, 'Defend pre-combat restriction resolves before Blessed Might cancellation');
  state = ack(state); assert.ok(!state.players.P1.hand.some(c => c.cardId === 'grave-chill'), 'Blessed Might cancels the after-combat status');
}
console.log('Brain Freeze checks passed: exact text/DEF 2, triggering and subsequent combat restrictions, Might/Combat Card blocking, acknowledgement timing, Grave Chill/source/replacement, no MOV theft, expiry and cancellation in both combat modes.');
