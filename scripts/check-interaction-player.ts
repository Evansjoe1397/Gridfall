import assert from 'node:assert/strict';
import { applyCommand, createInitialState, createLordaeronMultiplayerState, type GameCommand, type GameState } from '../shared/game.ts';
import { interactionPlayer } from '../src/interaction-player.ts';

const initial = createInitialState();
initial.objects = [];
initial.players.P1.position = { x: 2, y: 2 };
initial.players.P2.position = { x: 3, y: 2 };
initial.players.P1.hand = [{ instanceId: 'attack', cardId: 'attack-3' }];
initial.players.P2.hand = [{ instanceId: 'defend', cardId: 'defend-2' }];
assert.equal(interactionPlayer(initial), 'P1');
const attack = applyCommand(initial, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
assert.ok(attack.ok);
if (!attack.ok) throw new Error(attack.error);
assert.equal(attack.state.activePlayerId, 'P1');
assert.equal(attack.state.phase, 'defending');
assert.equal(interactionPlayer(attack.state), 'P2', 'The defender must retain control during the attacker’s turn.');

const state = structuredClone(initial);
state.phase = 'choosing-force-disarm-discard';
state.forceDisarm = { targetId: 'P2' };
assert.equal(interactionPlayer(state), 'P2', 'Only the target receives the forced discard instruction.');
state.phase = 'choosing-mind-tricks-enemy-discard';
state.mindTricks = { casterId: 'P1', enemyId: 'P2', level: 3, maxDiscards: 1, discarded: 1, revealedInstanceIds: [], enemyDiscardsRemaining: 1, undo: null };
assert.equal(interactionPlayer(state), 'P2');
state.phase = 'choosing-mind-tricks-discard';
assert.equal(interactionPlayer(state), 'P1', 'Mind Tricks switches control between caster and target.');
state.phase = 'choosing-grimoire-discard';
state.pendingAttack = attack.state.pendingAttack;
assert.equal(interactionPlayer(state), 'P2');
state.phase = 'choosing-end-discard';
assert.equal(interactionPlayer(state), 'P1');
state.phase = 'choosing-focus-card';
(state as GameState & { openingSetup: { pendingPlayerIds: string[] } }).openingSetup = { pendingPlayerIds: ['P2'] };
assert.equal(interactionPlayer(state), 'P2');
state.phase = 'active';
state.activePlayerId = 'P2';
assert.equal(interactionPlayer(state), 'P2', 'Turn ownership updates when the turn passes.');

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.error}`);
  return result.state;
}

function mindTricksMatch(): GameState {
  const state = createLordaeronMultiplayerState({ P1: 'orkk', P2: 'spectre', P3: 'shinobi' });
  state.phase = 'active';
  state.activePlayerId = 'P3';
  state.players.P3.spellEcho = [null, null, { instanceId: 'mind-tricks', cardId: 'mind-tricks' }];
  state.players.P3.hand = [{ instanceId: 'reveal-attack', cardId: 'attack-2' }, { instanceId: 'reveal-defend', cardId: 'defend-1' }];
  state.players.P1.hand = [{ instanceId: 'p1-first', cardId: 'attack-2' }, { instanceId: 'p1-second', cardId: 'defend-1' }];
  state.players.P2.hand = [{ instanceId: 'p2-first', cardId: 'attack-3' }, { instanceId: 'p2-status', cardId: 'headache' }];
  for (const id of ['P1', 'P2'] as const) {
    state.players[id].deck = [{ instanceId: `${id}-known`, cardId: 'defend-2' }];
    state.players[id].knownTopCardId = 'defend-2';
    state.players[id].knownTopCardIds = ['defend-2'];
  }
  return state;
}

function revealMindTricks(state: GameState): GameState {
  state = step(state, { type: 'use-echo-perk', playerId: 'P3', position: 3 });
  assert.equal(interactionPlayer(state), 'P3');
  state = step(state, { type: 'mind-tricks-discard', playerId: 'P3', cardInstanceId: 'reveal-attack' });
  return step(state, { type: 'mind-tricks-discard', playerId: 'P3', cardInstanceId: 'reveal-defend' });
}

let ffa = revealMindTricks(mindTricksMatch());
assert.equal(ffa.phase, 'choosing-mind-tricks-enemy-discard');
assert.equal(interactionPlayer(ffa), 'P1');
assert.equal(ffa.mindTricks?.enemyDiscardsRemaining, 2);
for (const id of ['P1', 'P2'] as const) {
  const headaches = ffa.players[id].deck.filter((card) => card.cardId === 'headache');
  assert.equal(headaches.length, 1, 'Each eligible enemy receives one Headache.');
  assert.equal(headaches[0].sourcePlayerId, 'P3');
  assert.equal(ffa.players[id].knownTopCardId, null);
  assert.deepEqual(ffa.players[id].knownTopCardIds, []);
}
assert.ok(!applyCommand(ffa, { type: 'mind-tricks-enemy-discard', playerId: 'P2', cardInstanceId: 'p2-first' }).ok);
ffa = step(ffa, { type: 'mind-tricks-enemy-discard', playerId: 'P1', cardInstanceId: 'p1-first' });
assert.equal(interactionPlayer(ffa), 'P1');
ffa = step(ffa, { type: 'mind-tricks-enemy-discard', playerId: 'P1', cardInstanceId: 'p1-second' });
assert.equal(interactionPlayer(ffa), 'P2');
assert.equal(ffa.mindTricks?.enemyDiscardsRemaining, 1, 'The next enemy owes at most the number of eligible Cards in Hand.');
assert.ok(!applyCommand(ffa, { type: 'mind-tricks-enemy-discard', playerId: 'P2', cardInstanceId: 'p2-status' }).ok);
ffa = step(ffa, { type: 'mind-tricks-enemy-discard', playerId: 'P2', cardInstanceId: 'p2-first' });
assert.equal(ffa.phase, 'active');
assert.equal(interactionPlayer(ffa), 'P3');
assert.equal(ffa.mindTricks, null);
assert.ok(ffa.players.P3.hand.every((card) => card.revealedToOpponent));

for (const reason of ['defeated', 'cloaked', 'no eligible hand cards'] as const) {
  const ffa = mindTricksMatch();
  if (reason === 'defeated') ffa.players.P1.hp = 0;
  else if (reason === 'cloaked') ffa.players.P2.spectreShadowCloakActive = true;
  else ffa.players.P1.hand = [{ instanceId: 'p1-status', cardId: 'headache' }];
  const result = revealMindTricks(ffa);
  const skippedId = reason === 'cloaked' ? 'P2' : 'P1';
  const nextId = skippedId === 'P2' ? 'P1' : 'P2';
  assert.equal(interactionPlayer(result), nextId, `Mind Tricks skips discards for a ${reason} enemy.`);
  assert.deepEqual(result.players[skippedId].hand, ffa.players[skippedId].hand);
  assert.equal(result.players[skippedId].deck.some((card) => card.cardId === 'headache'), reason === 'no eligible hand cards');
}

for (const cardId of ['split', 'anguish'] as const) for (const hp of [1, 2]) {
  let state = createLordaeronMultiplayerState({ P1: 'magician', P2: 'spectre', P3: 'shinobi' });
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {} });
  state.players.P1.position = { x: 3, y: 3 };
  state.players.P2.position = { x: 4, y: 3 };
  state.players.P2.hp = hp;
  state.players.P1.hand = [{ instanceId: 'hit', cardId: 'attack-3' }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId }];
  state.players.P2.deck = [{ instanceId: 'status', cardId: 'headache' }];
  state = step(state, { type: 'attack', playerId: 'P1', targetId: 'P2', cardInstanceId: 'hit' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  for (const playerId of ['P1', 'P2'] as const) state = step(state, { type: 'ack-combat', playerId });
  assert.equal(state.players.P2.hp, hp - 1);
  assert.equal(state.players.P2.deck.length, hp === 2 && cardId === 'anguish' ? 0 : 1);
  assert.equal(interactionPlayer(state), hp === 1 ? 'P1' : 'P2');
  if (hp === 1) {
    assert.equal(state.phase, 'active');
    assert.equal(state.pendingAttack, null);
  }
}

console.log('Interaction ownership checks passed: turn changes, defense, forced discards, Mind Tricks and opening selection.');
