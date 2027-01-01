import assert from 'node:assert/strict';
import { applicableCombatCardInstanceIds, applyCommand, cardDefinition, createHotseatTestState, isBurningCard, isBurningSquare, modifySquare, summonLens, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';

function setup(stack = true, attack: CardTypeId = 'attack-3'): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null]; }
  state.players.P1.position = { x: 2, y: 1 }; state.players.P2.position = { x: 3, y: 1 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId: attack }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId: 'counterflame' }];
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function choices(state: GameState, attackerCombat: string | null = null, defenderCombat: string | null = null): GameState {
  while (state.phase === 'choosing-combat-stack' || state.phase === 'choosing-exhaust') {
    if (state.phase === 'choosing-exhaust') {
      const choice = state.combatReveal!.exhaust!;
      state = step(state, { type: 'exhaust-decision', playerId: choice.eligible.find((id) => !choice.decided.includes(id))!, use: false });
    } else {
      const selected = (state as any).combatStackSelections ?? {};
      const playerId = selected.P1 === undefined ? 'P1' : 'P2';
      state = step(state, { type: 'combat-stack-choice', playerId, cardInstanceId: playerId === 'P1' ? attackerCombat : defenderCombat });
    }
  }
  return state;
}
function fight(state: GameState, value?: number, attackerCombat: string | null = null, defenderCombat: string | null = null): GameState {
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  if (value !== undefined) state.pendingAttack!.attackValue = value;
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  return choices(state, attackerCombat, defenderCombat);
}
const acknowledge = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const burning = (state: GameState, id: 'P1' | 'P2' = 'P1') => state.players[id].hand.filter(isBurningCard).length;
const burn = (state: GameState, id: 'P1' | 'P2' = 'P2') => state.players[id].hand.push({ instanceId: `old-burning-${id}`, cardId: 'burning' });
const card = cardDefinition({ instanceId: '', cardId: 'counterflame' });
assert.equal(card.name, 'Counterflame'); assert.equal(card.kind, 'defend'); assert.equal(card.value, 2);
assert.equal(card.effectText, "Create Patch of Flames on Attacker's Square after combat.");
for (const player of Object.values(createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks').players)) assert.equal([...player.hand, ...player.deck].some((card) => card.cardId === 'counterflame'), true, 'counterflame belongs to the base starting pool.');

const patch = (state: GameState) => isBurningSquare(state, state.players.P1.position);

for (const stack of [false, true]) {
  for (const value of [1, 2, 3]) {
    let state = fight(setup(stack), value);
    assert.equal(state.combatReveal?.defendBase, 2);
    assert.equal(patch(state), false, 'No terrain fire before acknowledgement.');
    state = acknowledge(state); assert.ok(patch(state), 'The Patch appears on a win, tie or loss.');
    assert.equal(state.flameSquareCreators?.C2 ?? state.flameSquareCreators?.B2, 'P2', 'The defender owns the Patch.');
    assert.equal(burning(state), 0, 'The Card applies no Burning itself, even on a loss.');
    state = step(state, { type: 'ack-combat', playerId: 'P1' }); assert.equal(burning(state), 0);
    assert.equal(state.players.P2.discard.filter((card) => card.cardId === 'counterflame').length, 1);
  }
  // Negative effects on the defender no longer cause retaliation.
  let state = setup(stack, 'arch-beam'); state = acknowledge(fight(state));
  assert.equal(burning(state, 'P2'), 1); assert.equal(burning(state), 0); assert.ok(patch(state));
  state = setup(stack, 'cut-them-legs'); state = acknowledge(fight(state, 1)); assert.equal(burning(state), 0); assert.ok(patch(state));
  state = setup(stack, 'dragon-claws'); burn(state); state = acknowledge(fight(state));
  assert.equal(burning(state), 1, 'Only the Burning absorbed by Dragon Claws.'); assert.ok(patch(state));
  state = setup(stack, 'displace'); state.players.P1.character = 'spectre'; state = acknowledge(fight(state));
  assert.deepEqual(state.players.P2.position, { x: 4, y: 1 }); assert.equal(burning(state), 0); assert.ok(patch(state));
  state = setup(stack, 'drain-strength'); state.players.P1.character = 'wreckna';
  state.players.P2.hand.push({ instanceId: 'spare-defense', cardId: 'defend-1' });
  state = fight(state, 1); assert.equal(state.phase, 'choosing-force-disarm-discard');
  state = step(state, { type: 'force-disarm-discard', playerId: 'P2', cardInstanceId: 'spare-defense' });
  state = acknowledge(choices(state)); assert.equal(burning(state), 0); assert.ok(patch(state));

  // The Patch burns the attacker through the normal terrain rules.
  state = setup(stack); state.players.P1.movementRemaining = 2; state = acknowledge(fight(state, 1));
  state = step(state, { type: 'move', playerId: 'P1', to: { x: 2, y: 2 } });
  assert.equal(burning(state), 1, 'Leaving the Patch grants Burning.');

  state = setup(stack, 'feint'); state = acknowledge(fight(state, 3));
  assert.equal(patch(state), false, 'Feint cancels Patch creation.');
  state = setup(stack); state.players.P2.hp = 1; state = acknowledge(fight(state, 3));
  assert.equal(patch(state), false, 'A defeated defender creates no Patch.');
  state = setup(stack); state.players.P2.traitBlocked = true; state = acknowledge(fight(state, 3));
  assert.ok(patch(state), 'Card effects do not require an active Trait.');
  state = setup(stack, 'pyrodash'); state = acknowledge(fight(state));
  assert.ok(state.players.P1.visualMovement?.path.length); assert.equal(burning(state, 'P2'), 1); assert.equal(burning(state), 0);
  assert.ok(patch(state), 'Patch follows the attacker to their final Pyrodash landing Square.');
  assert.equal(state.pendingCounterflame, undefined);
  state = setup(stack, 'attack-2'); state.players.P2.position = { x: 4, y: 1 }; state.players.P1.lensBurningReady = true;
  assert.ok(summonLens(state, 'P1', { x: 3, y: 1 }));
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  state = acknowledge(choices(state)); assert.equal(burning(state, 'P2'), 1); assert.equal(burning(state), 0); assert.ok(patch(state));
  for (const water of ['water', 'shallow-water'] as const) {
    state = setup(stack); assert.ok(modifySquare(state, state.players.P1.position, water));
    state = acknowledge(fight(state, 3));
    assert.equal(patch(state), false, 'Water prevents Patch of Flames normally.'); assert.equal(burning(state), 0);
  }
  state = setup(stack); state.players.P1.character = 'spectre'; state.players.P1.position = { x: 8, y: 7 };
  state.objects.push({ id: 'attacking-replica', name: 'Replica', kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 2, y: 1 } });
  state = step(state, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'attack', origin: 'replica', targetKind: 'player', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  state = acknowledge(choices(state));
  assert.ok(isBurningSquare(state, { x: 2, y: 1 }), 'Burn the attacking replica Square.');
  assert.equal(patch(state), false, 'Do not burn the distant replica owner Square.');
}

let state = setup(true, 'arch-beam'); state.players.P1.hand.push({ instanceId: 'heated', cardId: 'heated-debate' });
state = acknowledge(fight(state, undefined, 'heated')); assert.equal(burning(state), 0);
assert.equal(patch(state), false, 'Attacker Heated Debate cancels Patch creation.');
state = setup(true, 'arch-beam'); state.players.P2.hand.push({ instanceId: 'heated', cardId: 'heated-debate' });
state = acknowledge(fight(state, undefined, null, 'heated')); assert.ok(patch(state), 'The defender\'s own Heated Debate keeps the Patch.');
// With no Burning left to block, Blessing: Shield is not offered against an Attack that wins without other risk.
state = setup(true); state.players.P1.hand.push({ instanceId: 'shield', cardId: 'blessing-shield' });
state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
assert.ok(!applicableCombatCardInstanceIds(state, 'P1').includes('shield'), 'Counterflame alone gives the attacker nothing to shield.');
console.log('Counterflame checks passed: Patch on wins/ties/losses without direct Burning, negative effects, terrain Burning on departure, deferred Pyrodash, Lens, Water, replicas, cancellation, trait blocking, defeat and starting pool.');
