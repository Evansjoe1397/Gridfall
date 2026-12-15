import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
import { interactionPlayer } from '../src/interaction-player.ts';

function step(state: GameState, command: GameCommand): GameState {
  const before = JSON.stringify(state), result = applyCommand(state, command);
  assert.equal(JSON.stringify(state), before, 'Commands preserve their input');
  assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`); return result.state;
}
function setup(stack: boolean, owned = true, attack: CardTypeId = 'attack-3') {
  const state = createHotseatTestState(true, 'shinobi', 2, 'wreckna');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  state.players.P1.position = { x: 2, y: 2 }; state.players.P2.position = { x: 3, y: 2 }; state.players.P2.hp = 10;
  state.players.P1.hand = [{ instanceId: 'attack', cardId: attack }];
  state.players.P2.hand = [{ instanceId: 'immortality', cardId: 'immortality' }];
  state.objects.push({ id: 'target', name: 'Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 2 } });
  if (owned) state.objects.push({ id: 'protecting', name: 'Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 6, y: 5 }, phylacteryType: 'might', phylacteryOwnerId: 'P2' });
  return state;
}
const declare = (state: GameState) => step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
function defend(state: GameState) {
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'immortality' });
  while (state.phase === 'choosing-combat-stack' || state.phase === 'choosing-exhaust') {
    if (state.phase === 'choosing-exhaust') {
      const choice = state.combatReveal!.exhaust!;
      state = step(state, { type: 'exhaust-decision', playerId: choice.eligible.find((id) => !choice.decided.includes(id))!, use: false });
      continue;
    }
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const fight = (state: GameState) => defend(declare(state));
const ack = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
function reject(state: GameState, command: GameCommand) {
  const before = JSON.stringify(state); assert.ok(!applyCommand(state, command).ok); assert.equal(JSON.stringify(state), before);
}
const card = cardDefinition({ instanceId: '', cardId: 'immortality' });
assert.equal(card.value, 2);
assert.equal(card.effectText, 'Prevent all combat and effect Damage if you have an active Phylactery, but you have to sacrifice it. Otherwise, if you lose this combat - create a Phylactery within Range.');
assert.match(card.specialEffectText ?? '', /both conditions.*before this combat started.*lost this combat/);
for (const stack of [false, true]) {
  let state = setup(stack);
  state.objects.push({ id: 'other-owned', name: 'Ritual Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 5 }, phylacteryType: 'ritual', phylacteryOwnerId: 'P2' });
  state = fight(state);
  assert.equal(state.players.P2.hp, 10); assert.ok(state.objects.some(o => o.id === 'protecting'));
  reject(state, { type: 'immortality-phylactery-choice', playerId: 'P2', objectId: 'protecting' });
  state = ack(state); assert.equal(state.phase, 'choosing-immortality-phylactery'); assert.equal(interactionPlayer(state), 'P2');
  reject(state, { type: 'immortality-phylactery-choice', playerId: 'P1', objectId: 'protecting' });
  reject(state, { type: 'immortality-phylactery-choice', playerId: 'P2', objectId: 'target' });
  reject(state, { type: 'cancel-targeting', playerId: 'P2' });
  const position = structuredClone(state.players.P2.position), mov = state.players.P2.movementRemaining;
  state = step(state, { type: 'immortality-phylactery-choice', playerId: 'P2', objectId: 'protecting' });
  assert.ok(!state.objects.some(o => o.id === 'protecting')); assert.equal(state.phase, 'active'); assert.equal(state.pendingAttack, null);
  assert.ok(state.objects.some(o => o.id === 'other-owned'), 'Unchosen Phylacteries remain');
  assert.deepEqual(state.players.P2.position, position); assert.equal(state.players.P2.movementRemaining, mov); assert.equal(state.players.P2.hp, 10);
  reject(state, { type: 'immortality-phylactery-choice', playerId: 'P2', objectId: 'protecting' });

  state = ack(fight(setup(stack, false))); assert.equal(state.players.P2.hp, 9);
  assert.equal(state.phase, 'choosing-test-phylactery-target'); assert.equal(interactionPlayer(state), 'P2');
  reject(state, { type: 'cancel-targeting', playerId: 'P2' });
  reject(state, { type: 'test-phylactery-target', playerId: 'P1', objectId: 'target' });
  state.objects.push({ id: 'far', name: 'Far Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 8, y: 7 } });
  reject(state, { type: 'test-phylactery-target', playerId: 'P2', objectId: 'far' });
  state = step(state, { type: 'test-phylactery-target', playerId: 'P2', objectId: 'target' });
  assert.equal(state.players.P2.hp, 9, 'No HP creation cost'); assert.equal(state.phase, 'choosing-wreckna-phylactery'); assert.equal(interactionPlayer(state), 'P2');
  reject(state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'wisdom' });
  state = step(state, { type: 'wreckna-phylactery-choice', playerId: 'P2', phylacteryType: 'wisdom' });
  assert.equal(state.objects.find(o => o.id === 'target')?.phylacteryOwnerId, 'P2');
  assert.equal(state.objects.find(o => o.id === 'target')?.phylacteryType, 'wisdom');
  assert.equal(state.players.P2.hp, 9); assert.equal(state.pendingAttack, null); assert.equal(state.phase, 'active'); assert.equal(state.activePlayerId, 'P1');

  state = setup(stack, false, 'grimoire-cleanse');
  state.players.P1.character = 'magician';
  state.players.P2.hand.push({ instanceId: 'discard-a', cardId: 'attack-2' }, { instanceId: 'discard-b', cardId: 'bone-chill' });
  state = ack(fight(state));
  assert.equal(state.phase, 'choosing-test-phylactery-target');
  state = step(state, { type: 'test-phylactery-target', playerId: 'P2', objectId: 'target' });
  state = step(state, { type: 'wreckna-phylactery-choice', playerId: 'P2', phylacteryType: 'wisdom' });
  assert.equal(state.phase, 'choosing-grimoire-discard');
  assert.equal(state.players.P2.hp, 9);
  assert.equal(state.pendingAttack?.grimoireDiscardsRemaining, 1, 'One combat Damage requires one removal after Phylactery creation.');
  state = step(state, { type: 'grimoire-discard', playerId: 'P2', cardInstanceId: 'discard-a' });
  assert.equal(state.phase, 'active');
  assert.equal(state.pendingAttack, null);
  assert.ok(state.players.P2.hand.some(card => card.instanceId === 'discard-b'));
  assert.ok(!state.players.P2.discard.some(card => card.instanceId === 'discard-a'));

  state = setup(stack, true, 'mana-blast');
  state.players.P1.character = 'magician';
  state.players.P2.hand.push({ instanceId: 'mana-payment', cardId: 'attack-2' });
  state = ack(fight(state));
  assert.equal(state.phase, 'choosing-immortality-phylactery');
  state = step(state, { type: 'immortality-phylactery-choice', playerId: 'P2', objectId: 'protecting' });
  assert.equal(state.phase, 'mana-blast-offer');
  state = step(state, { type: 'mana-blast-refuse', playerId: 'P2' });
  assert.equal(state.phase, 'active');
  assert.equal(state.pendingAttack, null);
  assert.equal(state.players.P2.hp, 10);

  state = ack(fight(setup(stack, false, 'attack-2'))); assert.equal(state.phase, 'active', 'Tie does not create a Phylactery');
  state = setup(stack, false, 'attack-2'); state.players.P2.hand.push({ instanceId: 'exhaust', cardId: 'exhaust' });
  state = ack(fight(state)); assert.equal(state.phase, 'choosing-test-phylactery-target', 'Loss uses final combat values, including Exhaust');
  state.objects.find(o => o.id === 'target')!.position = { x: 5, y: 2 };
  state.objects.push({ id: 'wall', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 4, y: 2 } });
  reject(state, { type: 'test-phylactery-target', playerId: 'P2', objectId: 'target' });
  reject(state, { type: 'test-phylactery-target', playerId: 'P2', objectId: 'wall' });
  state = setup(stack, false); state.objects = [];
  state = ack(fight(state)); assert.equal(state.phase, 'active', 'No eligible Object cannot strand a mandatory choice');
  state = setup(stack, false); state.players.P2.hp = 1;
  state = ack(fight(state)); assert.equal(state.phase, 'finished', 'Defeated Wreckna cannot create a Phylactery');

  // Phylactery history is captured at declaration, before effects can remove it.
  state = declare(setup(stack)); state.objects = state.objects.filter(o => o.id !== 'protecting');
  state = ack(defend(state)); assert.equal(state.players.P2.hp, 9); assert.equal(state.phase, 'active', 'Having one before combat forbids fallback after it disappears');
  state = declare(setup(stack, false));
  state.objects.push({ id: 'late', name: 'Late Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 6, y: 5 }, phylacteryOwnerId: 'P2', phylacteryType: 'ritual' });
  state = ack(defend(state)); assert.equal(state.players.P2.hp, 9, 'A late Phylactery does not retroactively protect'); assert.equal(state.phase, 'choosing-test-phylactery-target');

  state = setup(stack); state.objects.find(o => o.id === 'protecting')!.phylacteryOwnerId = 'P1';
  state = ack(fight(state)); assert.equal(state.phase, 'choosing-test-phylactery-target', 'Enemy ownership does not count');
  state = setup(stack, true, 'blessed-might'); state.players.P1.character = 'john-christ';
  state = ack(fight(state)); assert.equal(state.players.P2.hp, 10); assert.equal(state.phase, 'choosing-immortality-phylactery', 'Protection already received still requires sacrifice despite after-combat cancellation');
  state = setup(stack, false, 'blessed-might'); state.players.P1.character = 'john-christ';
  state = ack(fight(state)); assert.equal(state.phase, 'active', 'Cancelled fallback does not create');

  // Before-combat Card effect damage and incidental discharge damage are covered.
  state = setup(stack, true, 'dragon-claws'); state.players.P1.character = 'fyrebanks';
  state.players.P2.hand.push({ instanceId: 'burning', cardId: 'burning', sourcePlayerId: 'P1' });
  state = ack(fight(state)); assert.equal(state.players.P2.hp, 10); assert.equal(state.phase, 'choosing-immortality-phylactery');
  state = setup(stack, true, 'immolate-improved'); state.players.P1.character = 'fyrebanks'; state.players.P1.pyroCharges = 2;
  state.players.P2.hand.push({ instanceId: 'absorb', cardId: 'burning', sourcePlayerId: 'P1' });
  state = ack(fight(state)); assert.equal(state.players.P2.hp, 10, 'Immortality prevents a pre-combat Pyro discharge too'); assert.equal(state.phase, 'choosing-immortality-phylactery');
}
console.log('Immortality checks passed: exact text/DEF 2, prevention and mandatory no-teleport sacrifice, initial ownership snapshot, no-prior-plus-loss fallback, free range-checked infusion, defender ownership, no-target/death/tie/cancellation, before-combat Card/discharge damage and acknowledgement timing in both modes.');
