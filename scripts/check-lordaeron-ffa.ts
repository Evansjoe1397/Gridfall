import assert from 'node:assert/strict';
import { applyCommand, createLordaeronMultiplayerState, resolveMultiplayerCombatStack, type CardTypeId, type CharacterId, type GameCommand, type GameState } from '../shared/game.ts';

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return result.state;
}

function setup(attacker: CharacterId = 'magician', defender: CharacterId = 'shinobi'): GameState {
  const state = createLordaeronMultiplayerState({ P1: attacker, P2: defender, P3: 'fyrebanks' });
  Object.assign(state, { activePlayerId: 'P1', phase: 'active', objects: [], elevations: {} });
  state.players.P1.position = { x: 7, y: 2 };
  state.players.P2.position = { x: 8, y: 2 };
  state.players.P3.position = { x: 2, y: 2 };
  for (const player of Object.values(state.players)) {
    player.hand = []; player.deck = []; player.discard = [];
  }
  return state;
}

function fight(state: GameState, attack: CardTypeId, defense?: CardTypeId): GameState {
  state.players.P1.hand.push({ instanceId: 'attack', cardId: attack });
  if (defense) state.players.P2.hand.push({ instanceId: 'defense', cardId: defense });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, defense
    ? { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' }
    : { type: 'pass-defense', playerId: 'P2' });
  if (state.phase === 'choosing-combat-stack') {
    const result = resolveMultiplayerCombatStack(state, { P1: [], P2: [] });
    assert.ok(result.ok);
    state = result.state;
  }
  assert.ok(state.combatReveal?.deferredAfterCombatState);
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  return step(state, { type: 'ack-combat', playerId: 'P2' });
}

function assertContinuesAfterDefenderDefeat(state: GameState): void {
  assert.equal(state.players.P2.hp, 0);
  assert.equal(state.players.P2.defeatedAnnounced, true);
  assert.equal(state.winner, null);
  assert.equal(state.phase, 'active');
  assert.equal(state.pendingAttack, null);
  assert.equal(step(state, { type: 'end-turn', playerId: 'P1' }).activePlayerId, 'P3');
}

let john = setup('magician', 'john-christ');
john.players.P2.hp = 1;
john.players.P2.hand = [{ instanceId: 'blessing', cardId: 'blessing-might' }];
john = fight(john, 'attack-3', 'feed-the-spirit');
assertContinuesAfterDefenderDefeat(john);
assert.equal(john.players.P2.hand.some((card) => card.instanceId === 'blessing'), true);
assert.equal(applyCommand(john, { type: 'feed-spirit-decision', playerId: 'P2', cardInstanceId: 'blessing' }).ok, false);

let shinobi = setup();
shinobi.players.P2.hp = 1;
shinobi = fight(shinobi, 'attack-3', 'double-jump');
assertContinuesAfterDefenderDefeat(shinobi);
assert.equal(shinobi.doubleJump, null);
assert.equal(applyCommand(shinobi, { type: 'move', playerId: 'P2', to: { x: 8, y: 3 } }).ok, false);

for (const attack of ['mana-blast', 'grimoire-cleanse'] as const) {
  let state = setup();
  state.players.P2.hp = 1;
  state.players.P2.hand = [{ instanceId: 'spare', cardId: 'attack-2' }];
  state = fight(state, attack);
  assertContinuesAfterDefenderDefeat(state);
  assert.deepEqual(state.players.P2.hand.map((card) => card.instanceId), ['spare']);
  assert.equal(state.players.P1.manaPoints, 1, 'The resolved spell still generates normal Mana.');
}

let dance = setup('shinobi', 'orkk');
dance.players.P1.position = { x: 8, y: 2 };
dance.players.P2.position = { x: 7, y: 2 };
dance = fight(dance, 'dance-through');
assert.equal(dance.phase, 'dance-through');
assert.equal(applyCommand(dance, { type: 'move', playerId: 'P1', to: { x: 9, y: 2 } }).ok, false);
dance = step(dance, { type: 'move', playerId: 'P1', to: { x: 8, y: 3 } });
assert.equal(dance.danceThrough?.stepsRemaining, 2);

let jump = fight(setup(), 'attack-2', 'double-jump');
assert.equal(jump.phase, 'double-jump');
assert.equal(applyCommand(jump, { type: 'move', playerId: 'P2', to: { x: 9, y: 2 } }).ok, false);
jump = step(jump, { type: 'move', playerId: 'P2', to: { x: 8, y: 3 } });
assert.equal(jump.doubleJump?.stepsRemaining, 1);
jump = step(jump, { type: 'move', playerId: 'P2', to: { x: 8, y: 4 } });
assert.equal(jump.phase, 'active');

let interrupted = setup();
interrupted.players.P2.hp = 1;
interrupted.players.P3.position = { x: 7, y: 3 };
interrupted.players.P3.flameWard = { level: 2, triggered: false };
interrupted = fight(interrupted, 'attack-2', 'double-jump');
assert.equal(interrupted.phase, 'double-jump');
interrupted = step(interrupted, { type: 'move', playerId: 'P2', to: { x: 8, y: 3 } });
assertContinuesAfterDefenderDefeat(interrupted);
assert.equal(interrupted.doubleJump, null, 'A defeat during the first step ends Double Jump.');

for (const forfeit of ['guard', 'end-turn'] as const) for (const lastOpponent of [false, true]) {
  let state = setup('john-christ');
  state.players.P1.freeMoveUsed = true;
  if (lastOpponent) {
    state.players.P2.hp = 0;
    state.players.P2.defeatedAnnounced = true;
  }
  const hand: CardTypeId[] = forfeit === 'guard'
    ? ['judgement']
    : ['panic', 'headache', 'exhaust', 'grave-chill', 'burning', 'burning', 'burning'];
  state.players.P1.hand = hand.map((cardId, index) => ({ instanceId: `held-${index}`, cardId }));
  state = step(state, { type: forfeit, playerId: 'P1' });
  assert.equal(state.players.P1.hp, 0);
  assert.equal(state.players.P1.defeatedAnnounced, true);
  assert.equal(state.winner, lastOpponent ? 'P3' : null);
  assert.equal(state.phase, lastOpponent ? 'finished' : 'active');
  assert.equal(state.log.some((entry) => entry.includes('wins the match')), lastOpponent);
  if (!lastOpponent) assert.equal(state.activePlayerId, 'P2');
}

let mindTricks = setup('shinobi');
mindTricks.players.P1.spellEcho = [null, { instanceId: 'mind-tricks', cardId: 'mind-tricks' }, null];
mindTricks.players.P1.hand = [{ instanceId: 'reveal', cardId: 'attack-2' }];
mindTricks.players.P2.shinobiTurnProtection = { rewarded: false };
mindTricks.players.P2.hand = [{ instanceId: 'protected-discard', cardId: 'defend-1' }];
mindTricks.players.P3.hand = [{ instanceId: 'next-discard', cardId: 'attack-2' }];
mindTricks = step(mindTricks, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
mindTricks = step(mindTricks, { type: 'mind-tricks-discard', playerId: 'P1', cardInstanceId: 'reveal' });
assert.equal(mindTricks.phase, 'choosing-mind-tricks-enemy-discard');
assert.equal(mindTricks.players.P2.deck.some(card => card.cardId === 'headache'), false, 'Shinobi protection blocks Headache.');
assert.equal(mindTricks.players.P3.deck.some(card => card.cardId === 'headache'), true);
assert.equal(mindTricks.mindTricks?.enemyId, 'P2', 'The protected player still has to discard.');
mindTricks = step(mindTricks, { type: 'mind-tricks-enemy-discard', playerId: 'P2', cardInstanceId: 'protected-discard' });
assert.equal(mindTricks.mindTricks?.enemyId, 'P3', 'Mind Tricks advances to the next opponent.');
mindTricks = step(mindTricks, { type: 'mind-tricks-enemy-discard', playerId: 'P3', cardInstanceId: 'next-discard' });
assert.equal(mindTricks.phase, 'active');
assert.equal(mindTricks.mindTricks, null);

console.log('Lordaeron FFA combat, movement boundaries, and discard forfeits passed.');
