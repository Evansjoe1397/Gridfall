import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, type CardInstance, type GameCommand, type GameState } from '../shared/game.ts';

function setup(stack: boolean, hand: CardInstance[]) {
  const state = createHotseatTestState(true, 'wreckna', 2, 'shinobi');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  state.players.P1.position = { x: 2, y: 1 }; state.players.P2.position = { x: 3, y: 1 };
  state.players.P1.hand = [{ instanceId: 'enfeeble', cardId: 'enfeeble' }]; state.players.P2.hand = hand;
  return state;
}
function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function fight(state: GameState, block = false) {
  if (block) state.players.P2.hand.push({ instanceId: 'block', cardId: 'block' });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'enfeeble', targetId: 'P2' });
  state = step(state, block ? { type: 'defend', playerId: 'P2', cardInstanceId: 'block' } : { type: 'pass-defense', playerId: 'P2' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const ack = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const description = cardDefinition({ instanceId: '', cardId: 'enfeeble' });
assert.equal(description.effectText, "After combat, add Exhaust to the target's Hand and they Discard 1 random Attack Card. If they have none, add Grave Chill to their Hand.");
assert.match(description.specialEffectText ?? '', /whether or not.*Attack Card/);
assert.equal(description.value, 2);
for (const stack of [false, true]) {
  let state = fight(setup(stack, []));
  assert.equal(state.players.P2.hand.length, 0, 'Wait for combat acknowledgement');
  state = step(state, { type: 'ack-combat', playerId: 'P1' }); assert.equal(state.players.P2.hand.length, 0);
  state = step(state, { type: 'ack-combat', playerId: 'P2' });
  assert.deepEqual(state.players.P2.hand.map(c => c.cardId), ['exhaust', 'grave-chill']);
  assert.ok(state.players.P2.hand.every(c => c.sourcePlayerId === 'P1'));
  state = ack(fight(setup(stack, [{ instanceId: 'previous', cardId: 'grave-chill' }])));
  assert.equal(state.players.P2.hand.filter(c => c.cardId === 'grave-chill').length, 1);
  assert.ok(state.players.P2.discard.some(c => c.instanceId === 'previous'));
  assert.equal(state.players.P2.hand.filter(c => c.cardId === 'exhaust').length, 1);
  for (const attackCount of [1, 2]) {
    const attacks: CardInstance[] = Array.from({ length: attackCount }, (_, i) => ({ instanceId: `attack-${i}`, cardId: i === 0 ? 'attack-2' : 'attack-3' }));
    state = ack(fight(setup(stack, [...attacks, { instanceId: 'defense', cardId: 'defend-1' }, { instanceId: 'existing', cardId: 'grave-chill' }])));
    assert.equal(state.players.P2.hand.filter(c => cardDefinition(c).kind === 'attack').length, attackCount - 1);
    assert.equal(state.players.P2.discard.filter(c => cardDefinition(c).kind === 'attack').length, 1);
    assert.ok(state.players.P2.hand.some(c => c.instanceId === 'defense'));
    assert.equal(state.players.P2.hand.find(c => c.cardId === 'grave-chill')?.instanceId, 'existing', 'Discard branch never also applies Grave Chill');
    assert.equal(state.players.P2.hand.filter(c => c.cardId === 'exhaust').length, 1, 'Exhaust is also applied when an Attack is discarded');
  }
  state = ack(fight(setup(stack, []), true)); assert.ok(!state.players.P2.hand.some(c => c.cardId === 'grave-chill'));
  assert.ok(!state.players.P2.hand.some(c => c.cardId === 'exhaust'), 'Block cancels Exhaust too');
  state = ack(fight(setup(stack, [{ instanceId: 'attack', cardId: 'attack-2' }]), true));
  assert.ok(state.players.P2.hand.some(c => c.instanceId === 'attack'), 'Block cancels forced discard');
  // The added Card is persistent, not a temporary combat modifier.
  state = ack(fight(setup(stack, [])));
  state = step(state, { type: 'end-turn', playerId: 'P1' });
  state = step(state, { type: 'end-turn', playerId: 'P2' });
  assert.equal(state.players.P2.hand.filter(c => c.cardId === 'exhaust').length, 1, 'Exhaust persists beyond the affected turn');
  state = setup(stack, []); state.players.P2.hp = 3;
  state.players.P2.discard = Array.from({ length: 5 }, (_, i) => ({ instanceId: `exhaust-${i}`, cardId: 'exhaust' }));
  state = ack(fight(state));
  assert.equal(state.phase, 'finished'); assert.equal(state.players.P2.hp, 0);
  assert.ok(!state.players.P2.hand.some(c => c.cardId === 'grave-chill'), 'Lethal excess-copy Damage ends the remaining effects');
}
console.log('Enfeeble checks passed: exact text/ATT 2, persistent Exhaust in both branches, acknowledgement timing, random Attack-only discard, Grave Chill fallback/replacement, source attribution, cancellation and lethal excess-copy cleanup in both combat modes.');
