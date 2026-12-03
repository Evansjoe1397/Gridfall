import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHotseatTestState, simulateGameCommand, type GameCommand, type GameState } from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseOrkkCommand } from '../src/orkk-bot.ts';
import { chooseMerylinCommand } from '../src/merylin-bot.ts';

const fixtures = JSON.parse(readFileSync(new URL('./boomerang-stall-2026-11-22.fixture.json', import.meta.url), 'utf8')) as { event: number; observation: MerylinObservation }[];
function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state);
  const decision = (state.players.P2.character === 'orkk' ? chooseOrkkCommand : chooseMerylinCommand)(observeMerylinMatch(state));
  assert.ok(decision, `Bot must not stall in ${state.phase}`);
  assert.equal(JSON.stringify(state), before, 'Forecast and recovery must not mutate the live state');
  return decision.command;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = simulateGameCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}

let state = structuredClone(fixtures.find(f => f.event === 604)!.observation.state);
assert.equal(state.players.P2.actionsRemaining, 0);
assert.notEqual(choose(state).type, 'play-free-action', 'Recorded event 604: do not open an uncompletable melee Boomerang');
state = structuredClone(fixtures.find(f => f.event === 610)!.observation.state);
assert.equal(choose(state).type, 'cancel-targeting', 'Recorded event 610: recover an already-stuck prompt');
state = step(state, choose(state)); assert.equal(state.phase, 'active');
assert.ok(state.players.P2.hand.some(c => c.cardId === 'boomerang'), 'Cancellation preserves the Card');
for (let i = 0; i < 20 && state.activePlayerId === 'P2' && state.phase !== 'finished'; i++) state = step(state, choose(state));
assert.ok(state.activePlayerId === 'P1' || state.phase === 'finished', 'Recovered bot completes its turn instead of looping play/cancel');

for (const character of ['orkk', 'merylin'] as const) for (const cardId of ['boomerang', 'boomerang-draw'] as const) {
  for (const range of [1, 2, 3, 4]) for (const actions of [0, 1]) {
    state = createHotseatTestState(true, 'fyrebanks', 2, character);
    Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {} });
    for (const p of Object.values(state.players)) {
      p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null];
      p.freeMoveUsed = true; p.movementRemaining = 0;
    }
    state.players.P2.position = { x: 2, y: 3 }; state.players.P1.position = { x: 2 + range, y: 3 };
    state.players.P2.actionsRemaining = actions; state.players.P2.hand = [{ instanceId: 'reward', cardId }];
    const playable = range <= 3 && (range !== 1 || actions > 0);
    const command = choose(state);
    if (!playable) assert.notEqual(command.type, 'play-free-action');
    else assert.equal(command.type, 'play-free-action', `${character} can still use ${cardId} at Range ${range} with ${actions} Actions`);
    state = step(state, { type: 'play-free-action', playerId: 'P2', cardInstanceId: 'reward' });
    const target = choose(state);
    assert.equal(target.type, playable ? 'boomerang-target' : 'cancel-targeting');
    const hp = state.players.P1.hp;
    state = step(state, target); assert.equal(state.phase, 'active');
    assert.equal(state.players.P1.hp, hp - (playable ? range === 1 ? 2 : 1 : 0));
    assert.equal(state.players.P2.actionsRemaining, actions - (playable && range === 1 ? 1 : 0));
    if (playable && range === 1) assert.ok(![...state.players.P2.hand, ...state.players.P2.deck, ...state.players.P2.discard].some(c => c.instanceId === 'reward'));
    if (playable && range > 1) assert.ok(state.players.P2.deck.some(c => c.instanceId === 'reward'));
  }
}
console.log('Bot Boomerang checks passed: recorded stall/recovery/turn completion, both bots and rewards, Range 1 Action requirement, Range 2–3 free use, out-of-range rejection, payment/removal/recycling and immutability.');
