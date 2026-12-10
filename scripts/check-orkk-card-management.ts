import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulateGameCommand, cardDefinition, createHotseatTestState, isBonusDrawSquare, type GameState, type GameCommand } from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseOrkkCommand } from '../src/orkk-bot.ts';

const fixtures = JSON.parse(readFileSync(new URL('./orkk-two-games-2026-11-21.fixture.json', import.meta.url), 'utf8')) as {
  game: string; event: number; observation: MerylinObservation;
}[];
const snapshot = (event: number) => structuredClone(fixtures.find(f => f.event === event)!.observation.state);
function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state), originalRandom = Math.random;
  Math.random = () => { throw Error('Planning must use isolated RNG, never live draw order'); };
  try {
    const decision = chooseOrkkCommand(observeMerylinMatch(state)); assert.ok(decision);
    assert.equal(JSON.stringify(state), before, 'Training fixtures and live states remain immutable');
    assert.ok(simulateGameCommand(state, decision.command).ok, 'Learned decisions remain legal');
    return decision.command;
  } finally { Math.random = originalRandom; }
}
function step(state: GameState, command: GameCommand): GameState {
  const result = simulateGameCommand(state, command); assert.ok(result.ok); return result.state;
}

// Newest game, event 54: three defenders but only one Attack. Keep Knee Blast.
let state = snapshot(54), command = choose(state);
assert.equal(command.type, 'discard-card');
if (command.type === 'discard-card') assert.notEqual(state.players.P2.hand.find(c => c.instanceId === command.cardInstanceId)?.cardId, 'knee-blast');
state = step(state, command);
assert.ok(state.players.P2.hand.some(c => c.cardId === 'knee-blast'));
assert.ok(state.players.P2.hand.some(c => cardDefinition(c).kind === 'defend'));

// Older game, event 59: Double! was the only defender, not a redundant copy.
state = snapshot(59); command = choose(state); assert.equal(command.type, 'discard-card');
state = step(state, command);
assert.ok(state.players.P2.hand.some(c => c.cardId === 'double'), 'Keep a defensive reserve when paying Guard');

// Newest game, event 1036: spare MOV and a 21–15 Rabbit Run lead do not justify
// discarding the last Arcane Shield, then running another lap with an empty Hand.
state = snapshot(1036); assert.notEqual(choose(state).type, 'dash');
for (let n = 0; n < 10 && state.activePlayerId === 'P2'; n++) state = step(state, choose(state));
assert.equal(state.activePlayerId, 'P1');
assert.ok(state.players.P2.hand.some(c => c.cardId === 'arcane-shield'), 'Keep defense through actual turn completion');

// Older game, event 641: the canonical Deck ended in Pinned, but its next draw
// was unknown. Average its composition and retain the option to finish afterward.
state = snapshot(641); assert.equal(choose(state).type, 'free-move');
const altered = structuredClone(state); altered.players.P2.deck.reverse();
for (const card of altered.players.P1.hand) if (card.instanceId.startsWith('unknown-')) card.cardId = 'arcane-missle';
assert.deepEqual(choose(altered), choose(state), 'Unknown enemy Cards and own shuffled order cannot influence training decisions');

// The later loaded-Hand policy supersedes waiting here: Free Move provides a
// useful approach option, not just another Card. Its unknown draw can still
// reveal a debuff, so subsequent decisions must replan from the actual Hand.
state = snapshot(595); assert.equal(choose(state).type, 'free-move');
// Guard can still trade Exhaust for a useful Card instead of a poor exchange.
state = snapshot(130); command = choose(state);
if (command.type === 'move') {
  state = step(state, command);
  assert.ok(isBonusDrawSquare(state, state.players.P2.position), 'Spend leftover MOV on the Yellow draw before Guard.');
  command = choose(state);
}
assert.equal(command.type, 'guard');
state = step(state, choose(state)); command = choose(state);
assert.equal(command.type, 'discard-card');
if (command.type === 'discard-card') assert.equal(state.players.P2.hand.find(c => c.instanceId === command.cardInstanceId)?.cardId, 'exhaust');

// Reserve value is a preference, not a prohibition on spending Cards to win.
state = createHotseatTestState(true, 'shinobi', 2, 'orkk');
Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {} });
state.players.P2.position = { x: 3, y: 3 }; state.players.P1.position = { x: 4, y: 3 };
state.players.P1.hp = 1; state.players.P2.hand = [{ instanceId: 'win', cardId: 'fistbolt' }, { instanceId: 'reserve', cardId: 'da-blokk' }];
state.players.P2.freeMoveUsed = true; state.players.P2.movementRemaining = 0;
assert.equal(choose(state).type, 'attack');
console.log('Orkk card management passed: six decisions from the requested two games, balanced Attack/Defend reserves, bounded Quest pursuit, useful Free Move versus full-Hand waiting, Guard cleanup, urgent wins and hidden-information/RNG isolation.');
