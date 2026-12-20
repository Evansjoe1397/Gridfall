import assert from 'node:assert/strict';
import {
  applyCommand, canRevealWithOracle, cardBaseValue, createHotseatTestState, drawCards, requiredOracleDefenses,
  type GameCommand, type GameState, type GameStateWithKamelot, type PlayerId,
} from '../shared/game.ts';
import { merylinCandidates, chooseMerylinCommand } from '../src/merylin-bot.ts';
import { chooseNagrandCommand, DUEL_BOT_CHARACTERS } from '../src/nagrand-bot.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';

function setup(value?: number, paintOwner?: PlayerId): GameStateWithKamelot {
  const state: GameStateWithKamelot = createHotseatTestState(false, 'shinobi', 2, 'merylin');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {} });
  const { P1, P2 } = state.players;
  P1.position = { x: 3, y: 3 };
  P2.position = { x: 4, y: 3 };
  P1.actionsRemaining = 3;
  P1.hand = [
    { instanceId: 'first', cardId: 'attack-2' },
    { instanceId: 'second', cardId: 'attack-3' },
    { instanceId: 'third', cardId: 'attack-2' },
  ];
  P2.hand = [{ instanceId: 'oracle', cardId: 'oracle', oracleValue: value }, { instanceId: 'other', cardId: 'defend-1' }];
  if (paintOwner) state.kamelotChanges = [{ label: 'D4', ownerId: paintOwner, value: 1, ready: true }];
  return state;
}
function act(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.error}`);
  return result.state;
}
function attack(state: GameState, cardInstanceId = 'first'): GameState {
  return act(state, { type: 'attack', playerId: 'P1', cardInstanceId, targetId: 'P2' });
}
function settle(state: GameState): GameState {
  assert.ok(state.combatReveal?.deferredAfterCombatState);
  return act(act(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
}
const reveal: GameCommand = { type: 'oracle-reveal', playerId: 'P2' };
const defend: GameCommand = { type: 'defend', playerId: 'P2', cardInstanceId: 'oracle' };
const otherDefense: GameCommand = { type: 'defend', playerId: 'P2', cardInstanceId: 'other' };
const pass: GameCommand = { type: 'pass-defense', playerId: 'P2' };

let state = attack(setup());
assert.equal(cardBaseValue(state.players.P2.hand[0]), 1);
assert.ok(observeMerylinMatch(state).hiddenAttack);
assert.ok(merylinCandidates(observeMerylinMatch(state).state, 'P2').some((card) => card.type === 'oracle-reveal'));
state = act(state, reveal);
assert.equal(cardBaseValue(state.players.P2.hand[0]), 2);
assert.equal(state.players.P2.hand[0].revealedToOpponent, true);
assert.equal(observeMerylinMatch(state).hiddenAttack, false);
assert.equal(observeMerylinMatch(state).state.pendingAttack?.cardId, 'attack-2');
assert.equal(applyCommand(state, reveal).ok, false);
assert.equal(applyCommand(state, defend).ok, false);
state = attack(settle(act(state, otherDefense)), 'second');
state = act(state, reveal);
assert.equal(cardBaseValue(state.players.P2.hand[0]), 3);
assert.deepEqual(requiredOracleDefenses(state), [], 'Revealing Oracle cannot force it mid-combat');
state = attack(settle(act(state, pass)), 'third');
assert.deepEqual(requiredOracleDefenses(state), ['oracle']);
assert.equal(applyCommand(state, reveal).ok, false);
assert.equal(applyCommand(state, otherDefense).ok, false);
assert.equal(applyCommand(state, pass).ok, false);
const observed = observeMerylinMatch(state).state;
assert.deepEqual(merylinCandidates(observed, 'P2'), [defend]);
assert.deepEqual(chooseMerylinCommand(observeMerylinMatch(state)).command, defend);
state = settle(act(state, defend));
const discarded = state.players.P2.discard.find((card) => card.instanceId === 'oracle')!;
assert.equal(cardBaseValue(discarded), 1);
assert.equal(discarded.revealedToOpponent, false);
state.players.P2.deck = [];
state.players.P2.discard = [discarded];
assert.equal(drawCards(state.players.P2, 1), 1);
assert.equal(cardBaseValue(state.players.P2.hand.find(card => card.instanceId === 'oracle')!), 1);

state = attack(setup(undefined, 'P2'));
assert.deepEqual(requiredOracleDefenses(state), ['oracle'], 'Paint and own Base each add +1 DEF');
state = act(state, defend);
assert.equal(state.combatReveal?.defendBase, 1);
assert.equal(state.combatReveal?.defendTotal, 3);
assert.ok(state.combatReveal?.defendModifiers?.some((bonus) => bonus.source.includes('painted Square')));

state = attack(setup(undefined, 'P1'));
assert.equal(canRevealWithOracle(state, 'P2'), true, 'Enemy paint gives Oracle +1 without the own Base bonus');
assert.equal(act(state, defend).combatReveal?.defendTotal, 2);
assert.equal(canRevealWithOracle(act(state, reveal), 'P2'), false);

const summon = setup(2);
summon.players.P2.merylinSummonActive = true;
summon.players.P2.merylinSummonedDefenseBonus = 1;
assert.deepEqual(requiredOracleDefenses(attack(summon)), ['oracle']);

const twins = setup(3);
twins.players.P2.hand.push({ instanceId: 'duplicate', cardId: 'oracle', oracleValue: 3 });
state = attack(twins);
assert.deepEqual(requiredOracleDefenses(state), ['oracle', 'duplicate']);
assert.equal(act(state, { ...defend, cardInstanceId: 'duplicate' }).combatReveal?.defendBase, 3);

const stack = setup(2, 'P1');
Object.assign(stack, { simultaneousCombatStack: true });
stack.players.P1.hand.push({ instanceId: 'banner', cardId: 'banner' });
state = act(attack(stack), defend);
assert.equal(state.phase, 'choosing-combat-stack');
assert.equal(state.combatReveal?.defendBase, 2);
assert.equal(state.combatReveal?.defendTotal, 3);
state = act(state, { type: 'combat-stack-choice', playerId: 'P1', cardInstanceId: null });
assert.equal(state.combatReveal?.defendTotal, 3);
settle(state);

const originalRandom = Math.random;
try {
  for (const [sample, expectedId] of [[0, 'second'], [0.99, 'last']] as const) {
    const source = setup();
    source.players.P1.hand[2].revealedToOpponent = true;
    source.players.P1.hand.push({ instanceId: 'last', cardId: 'defend-1' });
    state = attack(source);
    Math.random = () => sample;
    state = act(state, defend);
    assert.deepEqual(state.players.P1.hand.filter((card) => card.revealedToOpponent).map((card) => card.instanceId), ['third']);
    state = settle(state);
    assert.deepEqual(state.players.P1.hand.filter((card) => card.revealedToOpponent && card.instanceId !== 'third').map((card) => card.instanceId), [expectedId]);
  }
} finally {
  Math.random = originalRandom;
}

const manual = setup(2);
manual.phase = 'choosing-end-discard';
manual.activePlayerId = 'P2';
state = act(manual, { type: 'discard-card', playerId: 'P2', cardInstanceId: 'oracle' });
assert.equal(cardBaseValue(state.players.P2.discard.find((card) => card.instanceId === 'oracle')!), 1);

const returnedToDeck = setup(2);
returnedToDeck.players.P2.deck = [returnedToDeck.players.P2.hand.shift()!];
assert.equal(drawCards(returnedToDeck.players.P2, 1), 1);
assert.equal(cardBaseValue(returnedToDeck.players.P2.hand.at(-1)!), 1, 'A charged Oracle returned directly to the Deck also resets on draw');

const backedUp = attack(setup());
assert.deepEqual(chooseMerylinCommand(observeMerylinMatch(backedUp)).command, reveal,
  'Merylin charges Oracle when she can defend with the other Card.');
state = act(backedUp, reveal);
assert.deepEqual(chooseMerylinCommand(observeMerylinMatch(state)).command, otherDefense);
const exposed = setup();
exposed.players.P2.hp = 2;
exposed.players.P2.hand.pop();
assert.deepEqual(chooseMerylinCommand(observeMerylinMatch(attack(exposed))).command, defend,
  'Merylin uses her only block when giving it up risks a lethal hit.');

for (const bot of DUEL_BOT_CHARACTERS) {
  const fight = createHotseatTestState(true, 'merylin', 2, bot);
  Object.assign(fight, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {} });
  const { P1, P2 } = fight.players;
  Object.assign(P1, { position: { x: 4, y: 3 }, hand: [{ instanceId: 'rival-oracle', cardId: 'oracle', oracleValue: 3, revealedToOpponent: true }],
    deck: [], discard: [], hp: 3, spellEcho: [null, null, null] });
  Object.assign(P2, { position: { x: 5, y: 3 }, hp: 14, hand: [{ instanceId: 'bait', cardId: bot === 'merylin' ? 'sting' : 'attack-2' },
    { instanceId: 'finisher', cardId: 'attack-3' }], deck: [], discard: [], spellEcho: [null, null, null], freeMoveUsed: true,
    perkUsed: true, merylinSummonActive: bot === 'merylin', movementRemaining: 0, actionsRemaining: 2, manaMode: 'generate', rageStacks: 0,
    lightsaberBuff: false });
  const decide = (source: GameState) => chooseNagrandCommand(observeMerylinMatch(source))?.command;
  const weakAttack = { type: 'attack', playerId: 'P2', cardInstanceId: 'bait', targetId: 'P1', targetKind: 'player' } as const;
  const strongAttack = { ...weakAttack, cardInstanceId: 'finisher' };
  assert.deepEqual(decide(fight), weakAttack, bot + ' draws out a forced Oracle with the weaker hit');
  state = act(fight, weakAttack);
  state = settle(act(state, { type: 'defend', playerId: 'P1', cardInstanceId: 'rival-oracle' }));
  assert.deepEqual(decide(state), strongAttack, bot + ' follows with the finishing Attack');

  P1.hand[0].oracleValue = 2;
  assert.deepEqual(decide(fight), strongAttack, bot + ' leads with the stronger hit when Oracle can decline to defend');
  P1.hand[0].revealedToOpponent = false;
  const hiddenCharge = observeMerylinMatch(fight);
  P1.hand[0].oracleValue = 3;
  assert.deepEqual(observeMerylinMatch(fight), hiddenCharge, bot + ' cannot see private Oracle DEF');
}
console.log('Oracle checks passed: charge, visibility, forced defense, painted Squares, simultaneous preview, random post-combat reveal, redraw reset, and counterplay across the duel bot roster.');
