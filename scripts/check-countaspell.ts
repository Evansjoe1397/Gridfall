import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';

function setup(stack = true, attack: CardTypeId = 'attack-3'): GameState {
  const state = createHotseatTestState(true, 'shinobi', 2, 'orkk');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; p.hp = p.maxHp = 30; }
  state.players.P1.position = { x: 2, y: 2 }; state.players.P2.position = { x: 3, y: 2 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId: attack }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId: 'countaspell' }];
  state.players.P2.rageStacks = 3;
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command); assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function fight(state: GameState, extra: CardTypeId | null = null): GameState {
  if (extra) state.players.P1.hand.push({ instanceId: 'extra', cardId: extra });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  while (state.phase === 'choosing-combat-stack') {
    const selections = (state as GameState & { combatStackSelections?: Partial<Record<'P1' | 'P2', unknown>> }).combatStackSelections ?? {};
    const playerId = selections.P1 === undefined ? 'P1' : 'P2';
    state = step(state, { type: 'combat-stack-choice', playerId, cardInstanceId: extra && playerId === 'P1' ? 'extra' : null });
  }
  if (extra === 'blessing-shield' && state.phase === 'choosing-mythril-helmet') state = step(state, { type: 'blessing-shield-decision', playerId: 'P1', use: true });
  return state;
}
const ack = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const headaches = (state: GameState) => state.players.P1.discard.filter((card) => card.cardId === 'headache');

assert.equal(cardDefinition({ instanceId: '', cardId: 'countaspell' }).value, 3);
assert.match(cardDefinition({ instanceId: '', cardId: 'countaspell' }).effectText!, /automatically spend up to 3 Rage/);
for (const stack of [false, true]) {
  for (const rage of [0, 1, 2, 3, 5]) {
    const initial = setup(stack);
    initial.players.P2.rageStacks = rage;
    let state = fight(initial);
    assert.equal(headaches(state).length, 0);
    assert.equal(state.players.P2.rageStacks, rage);
    state = step(state, { type: 'ack-combat', playerId: 'P1' });
    assert.equal(headaches(state).length, 0, 'Both participants must acknowledge.');
    assert.equal(state.players.P2.rageStacks, rage);
    state = step(state, { type: 'ack-combat', playerId: 'P2' });
    const spent = Math.min(3, rage);
    assert.equal(state.players.P2.rageStacks, rage - spent);
    assert.equal(headaches(state).length, spent);
    assert.ok(headaches(state).every((card) => card.sourcePlayerId === 'P2' && card.revealedToOpponent));
    assert.equal(state.players.P1.hand.some((card) => card.cardId === 'headache'), false);
    assert.equal(state.players.P1.deck.some((card) => card.cardId === 'headache'), false);
    assert.equal(state.phase, 'active');
    assert.equal(state.activePlayerId, 'P1');
    assert.equal(state.countaSpell, undefined);
  }

  let state = ack(fight(setup(stack, 'blessed-might')));
  assert.equal(state.countaSpell, undefined); assert.equal(headaches(state).length, 0); assert.equal(state.players.P2.rageStacks, 3);
  if (stack) {
    state = ack(fight(setup(stack), 'heated-debate'));
    assert.equal(state.countaSpell, undefined); assert.equal(headaches(state).length, 0); assert.equal(state.players.P2.rageStacks, 3);
  }
  state = setup(stack);
  state.players.P2.rageStacks = 2;
  state.players.P1.character = 'orkk';
  state.players.P1.rageStacks = 2;
  state = ack(fight(state));
  assert.equal(headaches(state).length, 3, 'Rage gained from damage in this combat counts toward the spend.');
  assert.equal(state.players.P2.rageStacks, 0);
  state = setup(stack); state.players.P2.hp = 1;
  // A strong intrinsic Attack defeats the defender without an extra Combat Card choice.
  state.players.P1.hand = [{ instanceId: 'attack', cardId: 'fistbolt' }]; state.players.P1.rageStacks = 10;
  state.players.P1.character = 'orkk';
  state = ack(fight(state)); assert.equal(state.countaSpell, undefined);

  state = ack(fight(setup(stack), 'blessing-shield'));
  assert.equal(headaches(state).length, 2, 'Shield still blocks one paid Headache.');
  assert.equal(state.players.P2.rageStacks, 0);

  state = setup(stack);
  state.players.P1.discard = Array.from({ length: 5 }, (_, i) => ({ instanceId: 'old-' + i, cardId: 'headache' }));
  const hp = state.players.P1.hp;
  state = ack(fight(state));
  assert.equal(headaches(state).length, 5);
  assert.equal(state.players.P1.hp, hp - 3, 'Normal excess-copy Damage remains.');

  state = setup(stack, 'pyrodash'); state.players.P1.character = 'fyrebanks'; state.players.P1.hand.push({ instanceId: 'fuel', cardId: 'burning' });
  state.players.P1.attackRange = 2;
  state.players.P2.position = { x: 4, y: 3 };
  state = ack(fight(state));
  assert.equal(state.phase, 'choosing-pyrodash-direction', 'Attack movement choices finish first.');
  assert.equal(headaches(state).length, 0);
  const rageBeforeMovement = state.players.P2.rageStacks;
  state = step(state, { type: 'pyrodash-direction', playerId: 'P1', dx: 1, dy: 0 });
  assert.equal(state.phase, 'active');
  assert.equal(headaches(state).length, 3);
  assert.equal(state.players.P2.rageStacks, rageBeforeMovement - 3);
  assert.equal(state.countaSpell, undefined);
}

console.log('CountaSpell: automatic capped spending, acknowledgement, damage Rage, cancellation, defeat, Shield, copy limits and deferred Pyrodash passed.');
