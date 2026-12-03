import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHotseatTestState, simulateGameCommand, type GameState, type GameCommand } from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseOrkkCommand } from '../src/orkk-bot.ts';

const fixtures = JSON.parse(readFileSync(new URL('./orkk-pressure-2026-11-22.fixture.json', import.meta.url), 'utf8')) as { event: number; observation: MerylinObservation }[];
const snapshot = (event: number) => structuredClone(fixtures.find(f => f.event === event)!.observation.state);
function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state), rng = Math.random;
  Math.random = () => { throw Error('Forecast must not consume live randomness'); };
  try {
    const decision = chooseOrkkCommand(observeMerylinMatch(state)); assert.ok(decision);
    assert.equal(JSON.stringify(state), before); assert.ok(simulateGameCommand(state, decision.command).ok);
    return decision.command;
  } finally { Math.random = rng; }
}
function step(state: GameState, command: GameCommand): GameState {
  const result = simulateGameCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function closeReveal(state: GameState): GameState {
  for (const playerId of ['P2', 'P1'] as const) if (state.combatReveal) state = step(state, { type: 'ack-combat', playerId });
  return state;
}

// Real Round 18: retain both Actions instead of using EncouRAGE at 5 Rage.
let state = snapshot(1816);
assert.equal(choose(state).type, 'free-move');
for (let n = 0; n < 8 && state.phase !== 'finished'; n++) {
  const command = choose(state);
  assert.ok(!['guard', 'dash', 'end-turn'].includes(command.type), 'Finish the recorded fight instead of farming draws or movement');
  state = step(state, command);
}
assert.equal(state.winner, 'P2', 'Free Move -> legal approach -> Kyk collision finishes the recorded position');

// Even after the recorded player has spent an Action on EncouRAGE, a useful
// approach must survive beam pruning and produce a player Attack.
for (const event of [1460, 1596, 1828]) {
  state = snapshot(event); let attacked = false;
  for (let n = 0; n < 7 && state.phase === 'active' && state.activePlayerId === 'P2'; n++) {
    const command = choose(state);
    assert.ok(!['guard', 'dash', 'end-turn'].includes(command.type), `Recorded ${event}: keep pressure while a legal approach/Attack remains`);
    if (command.type === 'attack') { assert.equal(command.targetId, 'P1'); attacked = true; }
    state = step(state, command);
  }
  assert.ok(attacked, `Recorded ${event}: use the held Attack and Rage instead of retreat/Portal/Guard`);
}

function baitSetup(returnYamato = false): GameState {
  const state = createHotseatTestState(true, 'merylin', 2, 'orkk');
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {}, simultaneousCombatStack: true });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; p.freeMoveUsed = true; }
  Object.assign(state.players.P2, { position: { x: 3, y: 3 }, hp: 8, actionsRemaining: 2, movementRemaining: 3, rageStacks: 5, shieldEquipped: false });
  Object.assign(state.players.P1, { position: { x: 4, y: 3 }, hp: 1, carianReturnNextDefend: returnYamato });
  state.players.P2.hand = [{ instanceId: 'first', cardId: 'fistbolt' }, { instanceId: 'second', cardId: 'knee-blast' }, { instanceId: 'guard', cardId: 'da-blokk' }];
  state.players.P1.hand = [{ instanceId: 'known-yamato', cardId: 'yamato', revealedToOpponent: true }];
  return state;
}
// Bait consumes the actual defender, uses spare MOV to pursue the sidestep,
// then spends the remaining Action on a finishing Attack without recreating Yamato.
state = baitSetup(); let command = choose(state); assert.equal(command.type, 'attack');
state = step(state, command); state = step(state, { type: 'defend', playerId: 'P1', cardInstanceId: 'known-yamato' });
state = step(state, { type: 'yamato-move', playerId: 'P1', to: { x: 5, y: 4 } }); state = closeReveal(state);
assert.equal(state.players.P2.rageStacks, 5, 'An out-of-range Yamato forfeiture retains Rage under the existing rules');
assert.ok(!state.players.P1.hand.some(c => c.cardId === 'yamato'));
assert.ok(state.players.P1.discard.some(c => c.cardId === 'yamato'));
let attacks = 1;
for (let n = 0; n < 5 && state.phase === 'active'; n++) {
  command = choose(state); assert.ok(['move', 'attack'].includes(command.type));
  if (command.type === 'attack') attacks++;
  state = step(state, command);
}
assert.equal(attacks, 2); assert.equal(state.phase, 'defending');
state = step(state, { type: 'pass-defense', playerId: 'P1' }); assert.equal(state.winner, 'P2');

// Carian's public return is real: a dodge can leave Yamato available again.
state = baitSetup(true);
state = step(state, { type: 'attack', playerId: 'P2', cardInstanceId: 'first', targetId: 'P1', targetKind: 'player' });
state = step(state, { type: 'defend', playerId: 'P1', cardInstanceId: 'known-yamato' });
state = step(state, { type: 'yamato-move', playerId: 'P1', to: { x: 5, y: 4 } }); state = closeReveal(state);
assert.ok(state.players.P1.hand.some(c => c.cardId === 'yamato')); assert.equal(state.players.P1.carianReturnNextDefend, false);
const returned = chooseOrkkCommand(observeMerylinMatch(state)); assert.ok(returned);
assert.ok(!/score 10000/.test(returned.explanation), 'Returning Yamato cannot be counted as exhausted for a guaranteed finish');

// A visible Yamato that can survive and retaliate must not be treated as an
// imaginary pass-defense win when Orkk cannot survive the exchange.
state = baitSetup(); state.players.P2.hp = 1; state.players.P2.actionsRemaining = 1; state.players.P2.movementRemaining = 0;
state.players.P2.rageStacks = 0; state.players.P1.hp = 6;
assert.notEqual(choose(state).type, 'attack');

state = snapshot(1816); const other = structuredClone(state);
other.players.P2.deck.reverse();
for (const card of other.players.P1.hand) if (!card.revealedToOpponent && card.cardId !== 'hot-potato') card.cardId = 'moonlight';
assert.deepEqual(choose(other), choose(state), 'Pressure cannot inspect hidden defense identity or actual draw order');
console.log('Orkk pressure checks passed: four real decisions, immediate Kyk finish, two-Action Yamato bait/pursuit, actual defense consumption, Carian return, retaliation safety and hidden-information/RNG isolation.');
