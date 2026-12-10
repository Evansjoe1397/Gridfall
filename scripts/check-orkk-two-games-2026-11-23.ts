import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardDefinition, isBonusDrawSquare, simulateGameCommand, type GameCommand, type GameState } from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseOrkkCommand, orkkCandidates } from '../src/orkk-bot.ts';

const fixtures = JSON.parse(readFileSync(new URL('./orkk-two-games-2026-11-23.fixture.json', import.meta.url), 'utf8')) as { game: string; event: number; observation: MerylinObservation }[];
const snapshot = (event: number) => structuredClone(fixtures.find(f => f.event === event)!.observation.state);
function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state), random = Math.random;
  Math.random = () => { throw Error('Forecast must not use live randomness'); };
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
  const commands: GameCommand[] = [];
  for (let n = 0; n < 9 && state.activePlayerId === 'P2' && state.phase !== 'finished'; n++) {
    const command = choose(state); commands.push(command); state = step(state, command);
    assert.ok(!state.pendingAttack && !state.combatReveal, 'These recorded continuations finish without inventing opponent decisions');
  }
  assert.equal(state.activePlayerId, 'P1', 'Finish the turn within the bounded continuation');
  return { state, commands };
}

// Round 5: useful A3 -> A2 retreat, then Guard. The recorded A2 -> A3 -> A2
// loop bought transient Rage/Hand value without improving the completed turn.
let result = finish(snapshot(430));
assert.equal(result.commands.filter(c => c.type === 'move').length, 1);
assert.deepEqual(result.state.players.P2.position, { x: 1, y: 1 });
assert.equal(choose(snapshot(437)).type, 'guard');
assert.ok(result.state.players.P2.hand.some(c => c.cardId === 'da-blokk'), 'Retain the defender through Guard payment');
assert.equal(result.state.players.P2.hp, 22);

// Round 16 after the recorded Kyk: retreat once and finish; no D4 -> D5 -> D4.
// From C4 the same retreat can reach D1 and secure the next-turn Yellow draw.
result = finish(snapshot(1468));
assert.equal(result.commands.filter(c => c.type === 'move').length, 1);
assert.ok(isBonusDrawSquare(result.state, result.state.players.P2.position));
assert.equal(result.state.players.P2.hp, 2);
const fromD4 = finish(snapshot(1475));
assert.equal(fromD4.commands.filter(c => c.type === 'move').length, 1);
assert.ok(fromD4.state.players.P2.position.y <= 2, 'Reach the low-risk side of the ridge from D4.');
assert.ok(result.state.players.P2.hand.some(c => c.cardId === 'da-blokk'));

// Public 8-HP target, 3 Rage: do not impose the old flat 6-HP pressure cutoff.
// Preserve Kyk in Hand and use the existing Lv3 Arrow for 3 Damage instead of
// inserting Lv1 Kyk for the recorded 1 Damage.
result = finish(snapshot(1446));
assert.ok(result.commands.some(c => c.type === 'use-echo-perk' && c.position === 3));
assert.equal(result.state.players.P1.hp, 5);
assert.equal(result.state.players.P2.hp, 2);
assert.ok(result.state.players.P2.hand.some(c => c.cardId === 'kyk'));
assert.equal(result.state.players.P2.matchStats.perkDamage - snapshot(1446).players.P2.matchStats.perkDamage, 3);

// Older Fyrebanks Round 7: 6 Rage alone does not create a legal player Attack.
// No movement from E4 with the remaining 1 MOV permits a player Attack; keeping
// Guard was legal; the later loaded-Hand policy instead buys a next-turn lane
// with Dash. Neither policy may invent an immediate player Attack here.
let state = snapshot(652);
for (const candidate of [{ type: 'end-turn' }, ...orkkCandidates(state, 'P2').filter(c => c.type === 'move')]) {
  const position = candidate.type === 'move' ? step(state, candidate as GameCommand) : state;
  assert.ok(!orkkCandidates(position, 'P2').filter(c => c.type === 'attack' && c.targetId === 'P1').some(c => simulateGameCommand(position, c).ok));
}
assert.equal(choose(state).type, 'dash');
const pursuit = finish(state);
assert.ok(pursuit.state.players.P2.hand.some(c => cardDefinition(c).kind === 'defend'));
assert.equal(Math.max(Math.abs(pursuit.state.players.P2.position.x - pursuit.state.players.P1.position.x), Math.abs(pursuit.state.players.P2.position.y - pursuit.state.players.P1.position.y)), 1);

// The older Box attack was followed by a real approach and player Attack;
// do not prohibit all Box attacks or discard the last defender indiscriminately.
state = snapshot(734); let playerAttack = false;
for (let n = 0; n < 7; n++) {
  const command = choose(state);
  if (command.type === 'attack' && command.targetId === 'P1') { playerAttack = true; break; }
  state = step(state, command);
}
assert.ok(playerAttack);

// Decisions are independent of unseen enemy Cards and shuffled own draw order.
state = snapshot(1453); const reference = choose(state);
const changed = structuredClone(state);
changed.players.P1.hand = changed.players.P1.hand.map((c, index) => c.instanceId.startsWith('unknown-') ? { ...c, cardId: index % 2 ? 'yamato' : 'frostmourne' } : c);
changed.players.P1.deck.reverse(); changed.players.P2.deck.reverse();
assert.deepEqual(choose(changed), reference);
console.log('Last-two-games Orkk checks passed: completed-turn movement, no oscillation, Rage-aware pressure, 3-Damage public alternative, card reserves, legal Guard/Box cases, privacy and RNG isolation.');
