import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
import { interactionPlayer } from '../src/interaction-player.ts';

function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function setup(stack: boolean, attack: CardTypeId = 'attack-3', players: 2 | 3 = 2) {
  const state = createHotseatTestState(true, 'orkk', players, 'wreckna');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  state.players.P1.position = { x: 2, y: 2 }; state.players.P2.position = { x: 3, y: 2 };
  state.players.P2.character = 'wreckna';
  state.players.P1.rageStacks = 0; state.players.P1.hp = 20; state.players.P2.hp = 10;
  state.players.P1.hand = [{ instanceId: 'attack', cardId: attack }];
  state.players.P2.hand = [{ instanceId: 'sacrifice', cardId: 'sacrifice' }];
  if (players === 3) state.players.P3!.position = { x: 8, y: 7 };
  return state;
}
function fight(state: GameState) {
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'sacrifice' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const ack = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const definition = cardDefinition({ instanceId: '', cardId: 'sacrifice' });
assert.equal(definition.value, 1);
assert.equal(definition.effectText, "If you lose combat, make the enemy lose 1 HP and get Grave Chill to their Hand, then create a Tomb within your Attack Range.");
for (const stack of [false, true]) {
  let state = fight(setup(stack));
  assert.equal(state.players.P1.hp, 20); assert.ok(!state.players.P1.hand.some(c => c.cardId === 'grave-chill'));
  state = step(state, { type: 'ack-combat', playerId: 'P1' }); assert.equal(state.players.P1.hp, 20);
  state = step(state, { type: 'ack-combat', playerId: 'P2' });
  assert.equal(state.players.P1.hp, 19); assert.equal(state.players.P1.rageStacks, 0, 'HP loss never generates Rage');
  assert.equal(state.players.P2.matchStats?.defensiveRetaliationDamage ?? 0, 0, 'HP loss is not Damage credit');
  assert.ok(!state.objectPushAnimations.some(event => event.damage?.playerId === 'P1'), 'No Damage counter for HP loss');
  assert.equal(state.players.P1.hand.filter(c => c.cardId === 'grave-chill').length, 1);
  assert.equal(state.players.P1.hand.find(c => c.cardId === 'grave-chill')?.sourcePlayerId, 'P2');
  assert.equal(state.phase, 'choosing-sacrifice-tomb-square'); assert.equal(interactionPlayer(state), 'P2');
  assert.ok(!applyCommand(state, { type: 'sacrifice-tomb-square', playerId: 'P1', to: { x: 4, y: 3 } }).ok);
  assert.ok(!applyCommand(state, { type: 'sacrifice-tomb-square', playerId: 'P2', to: { x: 2, y: 2 } }).ok);
  assert.ok(!applyCommand(state, { type: 'sacrifice-tomb-square', playerId: 'P2', to: { x: 8, y: 7 } }).ok);
  assert.ok(!applyCommand(state, { type: 'cancel-targeting', playerId: 'P2' }).ok);
  state = step(state, { type: 'sacrifice-tomb-square', playerId: 'P2', to: { x: 4, y: 3 } });
  assert.equal(state.phase, 'active'); assert.equal(state.pendingAttack, null);
  assert.ok(state.objects.some(o => o.kind === 'tomb' && o.ownerId === 'P2' && o.position.x === 4 && o.position.y === 3));
  assert.ok(!state.objects.some(o => o.phylacteryType));

  state = setup(stack); state.players.P1.hand.push({ instanceId: 'old-chill', cardId: 'grave-chill' });
  state = ack(fight(state));
  assert.equal(state.players.P1.hand.filter(c => c.cardId === 'grave-chill').length, 1);
  assert.ok(state.players.P1.discard.some(c => c.instanceId === 'old-chill'));
  state = setup(stack, 'hello-there'); state.players.P1.character = 'shinobi';
  state = ack(fight(state)); assert.equal(state.players.P1.hp, 20); assert.equal(state.phase, 'active');
  assert.ok(!state.players.P1.hand.some(c => c.cardId === 'grave-chill'), 'Tie does not trigger Sacrifice');
  state = setup(stack, 'blessed-might'); state.players.P1.character = 'john-christ';
  state = ack(fight(state)); assert.equal(state.players.P1.hp, 20); assert.equal(state.phase, 'active');
  assert.ok(!state.players.P1.hand.some(c => c.cardId === 'grave-chill'), 'Cancellation prevents all three effects');
  state = setup(stack); state.players.P1.hp = 1;
  state = ack(fight(state)); assert.equal(state.players.P1.hp, 0); assert.equal(state.phase, 'finished'); assert.equal(state.winner, 'P2');
  assert.ok(!state.players.P1.hand.some(c => c.cardId === 'grave-chill'), 'No Status is added to a defeated attacker');
  state = setup(stack, 'attack-3', 3); state.players.P1.hp = 1;
  state = ack(fight(state)); assert.equal(state.players.P1.hp, 0); assert.equal(state.phase, 'choosing-sacrifice-tomb-square', 'In FFA Wreckna still creates the Tomb after defeating the attacker');
}
console.log('Sacrifice checks passed: exact text/DEF 1, loss-only HP loss and Grave Chill before selected Tomb creation, source/replacement, no Rage or Damage credit, ownership/range/occupied/cancel guards, ties/cancellation, lethal and FFA in both combat modes.');
