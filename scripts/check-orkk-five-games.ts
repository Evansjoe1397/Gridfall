import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attackCardTargetInRange, cardDefinition, cellLabel, simulateGameCommand, type GameCommand, type GameState } from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseOrkkCommand, orkkCandidates } from '../src/orkk-bot.ts';

const fixtures = JSON.parse(readFileSync(new URL('./orkk-five-games-2026-11-28.fixture.json', import.meta.url), 'utf8')) as { game: string; event: number; observation: MerylinObservation }[];
const snapshot = (event: number) => structuredClone(fixtures.find(f => f.event === event)!.observation.state);
function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state), random = Math.random;
  Math.random = () => { throw Error('Forecast must not consume live randomness'); };
  try {
    const decision = chooseOrkkCommand(observeMerylinMatch(state)); assert.ok(decision);
    assert.equal(JSON.stringify(state), before); assert.ok(simulateGameCommand(state, decision.command).ok);
    return decision.command;
  } finally { Math.random = random; }
}
function step(state: GameState, command: GameCommand): GameState {
  const result = simulateGameCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function finish(state: GameState) {
  const commands: GameCommand[] = [], endpoints = new Set([cellLabel(state.players.P2.position)]);
  for (let n = 0; n < 10 && state.activePlayerId === 'P2' && state.phase !== 'finished'; n++) {
    const command = choose(state); commands.push(command); state = step(state, command);
    assert.ok(!state.pendingAttack && !state.combatReveal, 'Pursuit fixtures require no invented opponent response');
    if (command.type === 'move') {
      const square = cellLabel(state.players.P2.position);
      assert.ok(!endpoints.has(square), 'Do not spend pursuit MOV returning to an endpoint'); endpoints.add(square);
    }
  }
  assert.equal(state.activePlayerId, 'P1'); return { state, commands };
}
function reachesAttack(state: GameState) {
  for (let n = 0; n < 6 && state.activePlayerId === 'P2'; n++) {
    const command = choose(state);
    assert.ok(!['guard', 'dash', 'end-turn'].includes(command.type), 'Use a real attack opportunity before finishing');
    if (command.type === 'attack' && command.targetId === 'P1') return;
    state = step(state, command);
  }
  assert.fail('Expected a legal player Attack');
}

assert.equal(new Set(fixtures.map(f => f.game)).size, 5, 'Use exactly the requested five-game window');
// Three different games: stop camping a remote hill with a loaded Hand.
// At 725 the High Ground edge blocks the diagonal ascent, so no adjacent Square
// is affordable and closing to two Squares is the best pursuit.
for (const [event, gap] of [[248, 1], [725, 2], [611, 1]]) {
  const original = snapshot(event);
  assert.ok(original.players.P2.hand.length >= 5);
  const result = finish(original);
  assert.ok(result.commands.some(c => c.type === 'dash'), `Event ${event}: buy actual pursuit instead of another Guard cycle`);
  assert.ok(!result.commands.some(c => c.type === 'guard'));
  assert.equal(result.state.players.P2.hp, original.players.P2.hp);
  assert.ok(result.state.players.P2.hand.some(c => cardDefinition(c).kind === 'defend'), 'Retain a defensive reserve while spending a spare Card');
  assert.ok(result.state.players.P2.hand.some(c => cardDefinition(c).kind === 'attack'));
  assert.equal(Math.max(Math.abs(result.state.players.P2.position.x - result.state.players.P1.position.x), Math.abs(result.state.players.P2.position.y - result.state.players.P1.position.y)), gap, `Event ${event}: close as far as MOV allows`);
}

// Third John game: a full Hand can make one last approach after throwing.
let result = finish(snapshot(193));
assert.deepEqual(result.state.players.P2.position, { x: 5, y: 6 });
assert.ok(result.state.players.P2.hand.some(c => c.cardId === 'double'));
assert.ok(result.state.players.P2.hand.some(c => c.cardId === 'da-blokk'));

// The 1-HP John position: leave D4 High Ground and close to a legal attack lane.
result = finish(snapshot(972));
assert.equal(result.commands[0].type, 'dash');
assert.deepEqual(result.state.players.P2.position, { x: 6, y: 0 });
assert.equal(result.state.elevations[cellLabel(result.state.players.P2.position)] ?? 0, 0);
assert.ok(result.state.players.P2.hand.some(c => cardDefinition(c).kind === 'attack' && attackCardTargetInRange(result.state, result.state.players.P2, c.cardId, result.state.players.P1.position)));

// Fourth game: develop Rage/draw into a real Attack rather than throwing the
// Shield and losing the follow-up target. Oldest game's useful finish remains.
reachesAttack(snapshot(608)); reachesAttack(snapshot(687));

// Hand cleanliness is distinct from remaining MOV. A lingering movement
// penalty makes an immediate Attack impossible at recorded 725, even though
// a finishing Dash can still buy next-turn pressure.
let state = snapshot(725);
for (const candidate of [null, ...orkkCandidates(state, 'P2').filter(c => c.type === 'move')]) {
  const moved = candidate ? simulateGameCommand(state, candidate) : null;
  if (candidate && !moved?.ok) continue;
  const position = moved?.ok ? moved.state : state;
  assert.ok(!orkkCandidates(position, 'P2').some(c => c.type === 'attack' && c.targetId === 'P1' && simulateGameCommand(position, c).ok));
}

// Existing exceptions remain: Exhaust is a debuff, critical HP still permits
// recovery, and a full Hand of defenders does not manufacture an Attack.
assert.deepEqual(choose(snapshot(309)), { type: 'move', playerId: 'P2', to: { x: 4, y: 3 } });
state = snapshot(611); state.players.P2.hp = 4;
assert.notEqual(choose(state).type, 'dash');
state = snapshot(611); state.players.P2.hand = Array.from({ length: 5 }, (_, i) => ({ instanceId: `defense-${i}`, cardId: 'da-blokk' }));
assert.notEqual(choose(state).type, 'dash');

// Reusing the same planner across modes cannot leak readiness into a later
// turn, or read enemy identities and shuffled order to choose a pursuit.
state = snapshot(611); const reference = choose(state); const changed = structuredClone(state);
changed.players.P1.hand = changed.players.P1.hand.map(c => c.instanceId.startsWith('unknown-') ? { ...c, cardId: 'immolate-improved' } : c);
changed.players.P1.deck.reverse(); changed.players.P2.deck.reverse();
assert.deepEqual(choose(changed), reference);
choose(snapshot(309)); assert.deepEqual(choose(state), reference);
console.log('Five-game Orkk checks passed: loaded-Hand pursuit, useful attack lanes over remote High Ground, direct Dash routes, retained reserves, legal attacks, MOV restrictions, debuffs/critical HP exceptions and privacy/RNG isolation.');
