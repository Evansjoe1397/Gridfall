import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, defenseCardValueBonus, handCardValueBonus, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';

function setup(attack: CardTypeId = 'arch-beam', stack = true): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks');
  Object.assign(state, { activePlayerId: 'P1', phase: 'active', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null]; }
  state.players.P1.position = { x: 2, y: 1 }; state.players.P2.position = { x: 3, y: 1 };
  state.players.P2.hp = 10;
  state.players.P1.hand = [{ instanceId: 'attack', cardId: attack }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId: 'block-with-flames' }];
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function fight(state: GameState, heated = false): GameState {
  if (heated) state.players.P1.hand.push({ instanceId: 'heated', cardId: 'heated-debate' });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  while (state.phase === 'choosing-combat-stack') {
    const submitted = (state as any).combatStackSelections ?? {};
    const playerId = submitted.P1 === undefined ? 'P1' : 'P2';
    state = step(state, { type: 'combat-stack-choice', playerId, cardInstanceId: heated && playerId === 'P1' ? 'heated' : null });
  }
  return state;
}
const acknowledge = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const burn = (state: GameState, id: 'P1' | 'P2' = 'P1') => state.players[id].hand.push({ instanceId: `burn-${id}`, cardId: 'burning' });
const burning = (state: GameState, id: 'P1' | 'P2' = 'P1') => state.players[id].hand.filter((card) => card.cardId === 'burning').length;

const card = cardDefinition({ instanceId: '', cardId: 'block-with-flames' });
assert.equal(card.name, 'Block with Flames'); assert.equal(card.kind, 'defend'); assert.equal(card.value, 1);
assert.equal(card.effectText, 'Gain +1 DEF if you have not stored Pyro Charges. Before combat: cancel the Attack card effect. After combat: gain 1 Pyro Charge if the Attacker is Burning.');
for (const player of Object.values(createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks').players)) assert.equal([...player.hand, ...player.deck].some((card) => card.cardId === 'block-with-flames'), true, 'block-with-flames belongs to the base starting pool.');
for (const stack of [false, true]) {
  let state = fight(setup('arch-beam', stack));
  assert.equal(state.combatReveal?.attackTotal, 0, 'The Block cancels Arch Beam FP before combat.');
  assert.equal(burning(state), 0); assert.equal(burning(state, 'P2'), 0);
  assert.equal(state.players.P2.pyroCharges, 0);
  state = step(state, { type: 'ack-combat', playerId: 'P1' }); assert.equal(burning(state), 0);
  state = step(state, { type: 'ack-combat', playerId: 'P2' });
  assert.equal(burning(state), 0, 'The Card no longer applies Burning to the attacker.'); assert.equal(burning(state, 'P2'), 0, 'Arch Beam cannot apply its own after-combat Burning.');
  assert.equal(state.players.P2.hp, 10); assert.equal(state.players.P2.pyroCharges, 0, 'An attacker without Burning grants no Charge or healing.');
  assert.equal(state.players.P1.pyroCharges, 0, 'The attacker gains no Charge.');

  state = setup('arch-beam', stack); burn(state);
  state.players.P2.deck = [{ instanceId: 'pyro-reward-draw', cardId: 'arch-beam' }];
  state = fight(state); assert.equal(state.players.P2.pyroCharges, 0); assert.equal(state.players.P2.hp, 10);
  state = acknowledge(state); assert.equal(state.players.P2.pyroCharges, 1); assert.equal(state.players.P2.hp, 11);
  assert.ok(state.players.P2.hand.some((entry) => entry.instanceId === 'pyro-reward-draw'), 'Block with Flames Charge draws a Card');
  assert.equal(burning(state), 1); assert.equal(burning(state, 'P2'), 0, 'This is a Charge reward, not Absorb Flames.');
  assert.ok(state.players.P1.hand.some((entry) => entry.instanceId === 'burn-P1'));
  assert.equal(state.players.P2.discard.filter((entry) => entry.cardId === 'block-with-flames').length, 1);
  state = acknowledge(state); assert.equal(state.players.P2.pyroCharges, 1, 'Repeated acknowledgements cannot repeat the reward.');

  for (const charges of [0, 1, 2]) for (const heated of [false, true]) {
    state = setup('attack-3', stack); state.players.P2.pyroCharges = charges;
    const bonus = charges === 0 ? 1 : 0;
    assert.equal(defenseCardValueBonus(state.players.P2, 'block-with-flames', false, state), bonus);
    assert.equal(handCardValueBonus(state, state.players.P2, state.players.P2.hand[0]), bonus, 'The Hand shows the same bonus.');
    state = fight(state, heated);
    assert.equal(state.combatReveal?.defendTotal, 1 + bonus, `${charges} stored Charges give DEF ${1 + bonus}.`);
    assert.equal(Boolean(state.combatReveal?.defendModifiers?.some((entry) => entry.value === 1 && entry.source === 'Block with Flames · no Pyro Charges')), charges === 0);
    state = acknowledge(state);
    assert.equal(state.players.P2.pyroCharges, charges); assert.equal(burning(state), 0);
  }

  state = setup('dragon-claws', stack); burn(state, 'P2');
  state = acknowledge(fight(state));
  assert.equal(state.players.P2.hp, 10, 'Base 2 ATT meets 2 DEF; Dragon Claws pre-combat Damage is cancelled.');
  assert.equal(burning(state, 'P2'), 1, 'The Attack cannot absorb the defender Burning.');
  assert.equal(burning(state), 0); assert.equal(state.players.P1.pyroCharges, 0);
  assert.ok(!state.log.some((line) => line.startsWith('Dragon Claws dealt')));
  state = acknowledge(fight(setup('pyrodash', stack)));
  assert.deepEqual(state.players.P1.position, { x: 2, y: 1 }); assert.equal(state.pyrodash, undefined);

  for (const attack of ['feint', 'blessed-might'] as CardTypeId[]) {
    state = setup(attack, stack); burn(state); state = acknowledge(fight(state));
    assert.equal(state.players.P2.pyroCharges, 1, `${attack} cannot cancel the reward after its own effect is blocked.`);
  }
  for (const alreadyBurning of [false, true]) {
    state = setup('arch-beam', stack); if (alreadyBurning) burn(state);
    state = acknowledge(fight(state, true));
    assert.equal(burning(state), Number(alreadyBurning)); assert.equal(state.players.P2.pyroCharges, 0);
    assert.equal(state.players.P2.hp, 10, 'Heated Debate cancels the reward but does not restore Arch Beam FP.');
  }

  state = setup('arch-beam', stack); state.players.P2.pyroCharges = 2; burn(state);
  state = acknowledge(fight(state));
  assert.equal(state.players.P2.pyroCharges, 0); assert.equal(state.players.P2.hp, 11);
  assert.equal(state.players.P1.hp, state.players.P1.maxHp - 2); assert.equal(burning(state), 2);
  assert.equal(state.spellProjectiles.at(-1)?.style, 'pyro-discharge'); assert.equal(state.spellProjectiles.at(-1)?.casterId, 'P2');
}

let state = setup('attack-3'); state.players.P1.position = { x: 7, y: 1 }; state.players.P1.attackRange = 4;
state.players.P2.pyroCharges = 2; burn(state);
state = acknowledge(fight(state)); assert.equal(state.players.P2.pyroCharges, 0); assert.equal(state.spellProjectiles.length, 0, 'Three Charges are spent with no discharge target in Range.');
state = setup(); state.players.P2.traitBlocked = true; burn(state);
state = acknowledge(fight(state)); assert.equal(state.players.P2.pyroCharges, 0); assert.equal(state.players.P2.hp, 10);
state = setup(); state.players.P2.traitBlocked = true;
state = fight(state); assert.equal(state.combatReveal?.defendTotal, 2, 'Blocking the Trait does not remove the DEF bonus.');
state = acknowledge(state); assert.equal(burning(state), 0);
state = setup('attack-3'); state.players.P2.hp = 1; burn(state);
state = acknowledge(fight(state)); assert.equal(state.players.P2.hp, 0); assert.equal(state.players.P2.pyroCharges, 0); assert.equal(state.phase, 'finished');
state = setup('hex'); state.players.P1.character = 'wreckna'; state.players.P1.movementRemaining = 0; state.players.P2.movementRemaining = 2;
state = acknowledge(fight(state)); assert.equal(state.players.P2.movementRemaining, 2, 'Hex never steals MOV.');
assert.equal(state.players.P1.movementRemaining, 0, 'Block with Flames cancels Hex restoration.');
assert.ok(!state.players.P2.hand.some(c => c.cardId === 'grave-chill'), 'Block with Flames cancels Hex Grave Chill.');
console.log('Block with Flames checks passed: setup, conditional DEF, before-combat cancellation, Burning Charge without retaliation, delayed one-shot reward, healing/discharge/no-target, Heated Debate, blocking cancellers, Trait blocking, lethal cleanup and Hex.');
