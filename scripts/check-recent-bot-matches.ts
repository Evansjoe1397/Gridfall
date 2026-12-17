import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardDefinition, cellLabel, isBonusDrawSquare, simulateGameCommand, type GameCommand, type GameState, type PlayerId } from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseNagrandCommand } from '../src/nagrand-bot.ts';

const fixtures = JSON.parse(readFileSync(new URL('./bot-matches-2026-12-10.fixture.json', import.meta.url), 'utf8')) as
  { game: string; event: number; recorded: GameCommand; observation: MerylinObservation }[];

function snapshot(event: number) {
  const fixture = fixtures.find(entry => entry.event === event);
  assert.ok(fixture, `Missing client event ${event}`);
  return structuredClone(fixture);
}

function choose(state: GameState, id: PlayerId = 'P2'): GameCommand {
  const before = JSON.stringify(state);
  const random = Math.random;
  Math.random = () => { throw new Error('The bot must use isolated planning randomness.'); };
  try {
    const decision = chooseNagrandCommand(observeMerylinMatch(state, id));
    assert.ok(decision, state.phase);
    assert.equal(JSON.stringify(state), before);
    return decision.command;
  } finally { Math.random = random; }
}

function step(state: GameState, command: GameCommand): GameState {
  const result = simulateGameCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

for (const [event, entry, landing] of [[400, 'D6', 'C7'], [1081, 'E2', 'F2']] as const) {
  const { observation: { state }, recorded } = snapshot(event);
  assert.equal(recorded.type, 'press-pipe-button');
  const flooded = step(state, recorded);
  assert.equal(flooded.players.P2.actionsRemaining, 0, 'The recorded press gives up the last Action.');

  const move = choose(state);
  assert.ok(move.type === 'move');
  assert.equal(cellLabel(move.to), entry);
  const approached = step(state, move);
  assert.equal(cellLabel(approached.players.P2.position), landing, 'Lookahead uses the real Slide landing.');
  const attack = choose(approached);
  assert.ok(attack.type === 'attack' && attack.targetId === 'P1');
  assert.equal(approached.players.P2.hand.find(card => card.instanceId === attack.cardInstanceId)?.cardId, 'frostmourne');
  assert.equal(step(approached, attack).phase, 'defending');

  const changedHand = structuredClone(state);
  changedHand.players.P1.hand = changedHand.players.P1.hand.map(card => card.instanceId.startsWith('unknown-') ? { ...card, cardId: 'defend-1' } : card);
  assert.deepEqual(choose(changedHand), move, 'A hypothetical route uses no hidden enemy Hand information.');
}

const control = snapshot(802).observation.state;
const press = choose(control);
assert.equal(press.type, 'press-pipe-button', 'Flooding remains an option when no attack route is available.');
step(control, press);

for (const event of [1692, 268, 1099, 1225]) {
  const { observation: { state }, recorded } = snapshot(event);
  const hand = state.players.P2.hand;
  const defenders = hand.filter(card => cardDefinition(card).kind === 'defend');
  assert.equal(defenders.length, 1);
  assert.ok('cardInstanceId' in recorded && recorded.cardInstanceId === defenders[0].instanceId);
  const revised = choose(state);
  assert.equal(revised.type, recorded.type);
  const next = step(state, revised);
  assert.ok(next.players.P2.hand.some(card => card.instanceId === defenders[0].instanceId), `Keep the last Defend Card at event ${event}.`);
}

const exhausted = snapshot(714).observation.state;
const dash = choose(exhausted);
assert.equal(dash.type, 'dash', 'A paid Dash can still clear Exhaust.');
const payment = step(exhausted, dash);
const paid = step(payment, choose(payment));
assert.ok(!paid.players.P2.hand.some(card => card.cardId === 'exhaust'));

const exposedYellow = snapshot(723).observation.state;
assert.ok(isBonusDrawSquare(exposedYellow, exposedYellow.players.P2.position));
const safer = step(exposedYellow, choose(exposedYellow));
assert.equal(cellLabel(safer.players.P2.position), 'B5');
assert.ok(!isBonusDrawSquare(safer, safer.players.P2.position));
for (const state of [safer, snapshot(729).observation.state]) {
  const finish = choose(state);
  assert.equal(finish.type, 'end-turn', 'At low HP, stay off the more exposed Yellow after choosing the safer square.');
  assert.equal(step(state, finish).activePlayerId, 'P1');
}

const safeYellow = snapshot(968).observation.state;
const finish = choose(safeYellow);
assert.equal(finish.type, 'guard', 'Guard on the safe Yellow without paying an Attack Card for a loop.');
const guarding = step(safeYellow, finish);
const finished = step(guarding, choose(guarding));
assert.ok(isBonusDrawSquare(finished, finished.players.P2.position));
assert.equal(finished.players.P2.hand.length, safeYellow.players.P2.hand.length, 'Guard replaces the discarded Card.');

const alreadyDashing = snapshot(978).observation.state;
const stop = choose(alreadyDashing);
assert.equal(stop.type, 'end-turn', 'An already-paid Dash can finish immediately on the safe Yellow.');
assert.ok(isBonusDrawSquare(step(alreadyDashing, stop), alreadyDashing.players.P2.position));

const pressureFixtures = JSON.parse(readFileSync(new URL('./bot-matches-2026-12-13.fixture.json', import.meta.url), 'utf8')) as typeof fixtures;

for (const [event, perk] of [[263, 'arkane-arow'], [1444, 'kyk']] as const) {
  const fixture = pressureFixtures.find(entry => entry.event === event);
  assert.ok(fixture);
  let state = structuredClone(fixture.observation.state);
  const hp = state.players.P2.hp;
  const opening = choose(state, 'P1');
  assert.equal(opening.type, 'play-perk', 'Use the guaranteed damage instead of Guard or spending Knee Blast on a Box.');
  assert.ok(opening.type === 'play-perk');
  assert.equal(state.players.P1.hand.find(card => card.instanceId === opening.cardInstanceId)?.cardId, perk);
  state = step(state, opening);
  for (let n = 0; n < 2 && state.players.P2.hp === hp; n++) state = step(state, choose(state, 'P1'));
  assert.equal(state.players.P2.hp, hp - 1);
  assert.equal(state.players.P1.actionsRemaining, event === 1444 ? 1 : 0);
}

const arrowThreat = pressureFixtures.find(entry => entry.event === 1492);
assert.ok(arrowThreat);
let escaping = structuredClone(arrowThreat.observation.state);
const escapeLine: GameCommand[] = [];
for (let n = 0; n < 11 && escaping.activePlayerId === 'P2'; n++) {
  const cmd = choose(escaping);
  escapeLine.push(cmd);
  escaping = step(escaping, cmd);
}
assert.ok(escapeLine.some(cmd => cmd.type === 'arcane-missle-target' && cmd.targetId === 'P1'),
  'Even at 1 HP, hit Orkk before leaving the lethal lane.');
assert.equal(escaping.players.P1.hp, 8);
assert.equal(escaping.players.P2.hp, 1);
assert.equal(escaping.activePlayerId, 'P1');
assert.ok(escapeLine.some(cmd => cmd.type === 'dash'), 'Use the cleared route before handing off the turn.');
assert.equal(escaping.players.P1.shieldEquipped, false, 'The revised line avoids giving Orkk a combat reply that re-equips the Shield.');
// Reproduce the recorded threat with the Shield equipped before comparing
// the two Squares. The revised line also keeps the Shield on the ground.
const retaliation = structuredClone(escaping);
retaliation.players.P1.shieldEquipped = true;
retaliation.objects = retaliation.objects.filter(object => object.kind !== 'orkk-shield' || object.ownerId !== 'P1');
const readyOrkk = step(retaliation, { type: 'free-move', playerId: 'P1' });
const arrowSlot = readyOrkk.players.P1.spellEcho.findIndex(card => card?.cardId === 'arkane-arow') + 1;
assert.ok(arrowSlot > 0);
const armedInPlace = step(readyOrkk, { type: 'use-echo-perk', playerId: 'P1', position: arrowSlot });
const recordedSquare = arrowThreat.observation.state.players.P2.position;
const stayed = structuredClone(armedInPlace);
stayed.players.P2.position = recordedSquare;
assert.equal(step(stayed, { type: 'arkane-arow-target', playerId: 'P1', to: recordedSquare }).players.P2.hp, 0);
const immediateShot = simulateGameCommand(armedInPlace, { type: 'arkane-arow-target', playerId: 'P1', to: escaping.players.P2.position });
assert.ok(!immediateShot.ok, 'The new landing is outside immediate throw range.');

console.log('Recent bot matches passed: attack approaches, useful flooding, defense retention, Yellow finishes, Orkk perk pressure, and Logan hitting before leaving a lethal Shield lane.');
