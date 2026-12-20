import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseSquareAt, canDrawSquareBonus, cardDefinition, cellLabel, directAttackReaches, isBonusDrawSquare, simulateGameCommand, type GameCommand, type GameState, type PlayerId } from '../shared/game.ts';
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
assert.equal(escaping.players.P1.hp, arrowThreat.observation.state.players.P1.hp - 2);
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

const ladderFixtures = JSON.parse(readFileSync(new URL('./bot-matches-2026-12-15.fixture.json', import.meta.url), 'utf8')) as typeof fixtures;
function ladderPosition(event: number) {
  const fixture = ladderFixtures.find(entry => entry.event === event);
  assert.ok(fixture, `Missing Mortal Kombat client event ${event}`);
  return structuredClone(fixture);
}

// The recorded detour used the level 3 return on a Box and ended back on D5.
const mirror = ladderPosition(998).observation.state;
assert.ok(mirror.players.P2.highgroundAdvantageBuff);
assert.equal(choose(mirror).type, 'guard', 'Stay on D5 with the return effect available for a character Attack.');
const alreadyAtBox = ladderPosition(1004).observation.state;
assert.notEqual(choose(alreadyAtBox).type, 'attack', 'Keep the level 3 return effect instead of spending it on the Box.');

const mindTricks = ladderPosition(2181).observation.state;
const revealCard = choose(mindTricks, 'P1');
assert.equal(revealCard.type, 'mind-tricks-discard', 'Mind Tricks sets up a follow-up by forcing the opponent to pay.');
const reducedHand = step(mindTricks, revealCard);
assert.equal(reducedHand.mindTricks?.enemyDiscardsRemaining, 1);
const disarm = ladderPosition(2190).observation.state;
assert.equal(disarm.players.P2.hand.filter(card => card.instanceId.startsWith('unknown-')).length, 1);
const disarmCommand = choose(disarm, 'P1');
assert.ok(disarmCommand.type === 'attack' && disarmCommand.targetId === 'P2');
assert.equal(disarm.players.P1.hand.find(card => card.instanceId === disarmCommand.cardInstanceId)?.cardId, 'force-disarm');

function pulledAfterHandoff(logan: GameState) {
  let next = step(logan, { type: 'end-turn', playerId: 'P2' });
  assert.equal(next.activePlayerId, 'P1');
  if (next.phase === 'choosing-phase-card') {
    next = step(next, { type: 'phase-card-choice', playerId: 'P2', cardId: 'arcane-missle' });
    next = step(next, { type: 'phase-card-choice', playerId: 'P1', cardId: 'swiftform' });
  }
  const position = next.players.P1.spellEcho.findIndex(card => card?.cardId === 'force-pull') + 1;
  assert.ok(position > 0);
  next = step(next, { type: 'use-echo-perk', playerId: 'P1', position });
  return step(next, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
}

for (const event of [948, 1022, 1096]) {
  const { observation: { state }, recorded } = ladderPosition(event);
  const recordedSquare = recorded.type === 'move' ? step(state, recorded) : state;
  assert.equal(cellLabel(recordedSquare.players.P2.position), 'C3');
  assert.equal(pulledAfterHandoff(recordedSquare).players.P2.hp, state.players.P2.hp - 1);
  const revised = choose(state);
  assert.equal(revised.type, 'move');
  const moved = step(state, revised);
  assert.equal(pulledAfterHandoff(moved).players.P2.hp, moved.players.P2.hp, `Avoid the visible Force Pull drop at event ${event}.`);
}
const earlyPressure = ladderPosition(488).observation.state;
const approach = choose(earlyPressure);
assert.ok(approach.type === 'move' && cellLabel(approach.to) === 'C3', 'Keep the early C3 attack setup with two Actions and a stronger hand.');
const openingSpell = choose(step(earlyPressure, approach));
assert.equal(openingSpell.type, 'attack');

const lastAttack = ladderPosition(1419).observation.state;
const spell = choose(lastAttack);
assert.ok(spell.type === 'attack' && spell.targetId === 'P1', 'Cast before stepping onto the Slide.');
assert.equal(lastAttack.players.P2.hand.find(card => card.instanceId === spell.cardInstanceId)?.cardId, 'grimoire-cleanse');
let blocked = step(lastAttack, spell);
assert.equal(blocked.players.P2.movementRemaining, 1);
// Sample the block observed in play after making the decision from the hidden Hand.
blocked.players.P1.hand = [{ instanceId: 'sampled-defense', cardId: 'not-a-shinobi' }];
blocked = step(blocked, { type: 'defend', playerId: 'P1', cardInstanceId: 'sampled-defense' });
blocked = step(blocked, { type: 'ack-combat', playerId: 'P1' });
blocked = step(blocked, { type: 'ack-combat', playerId: 'P2' });
const retreat = choose(blocked);
assert.equal(retreat.type, 'move');
assert.equal(cellLabel(step(blocked, retreat).players.P2.position), 'F5');

console.log('Mortal Kombat positions passed: Shinobi preserves his return effect and follows Mind Tricks with Force Disarm. Logan avoids repeated Force Pull drops and attacks before taking the retreat Slide.');

const december18 = JSON.parse(readFileSync(new URL('./bot-matches-2026-12-18.fixture.json', import.meta.url), 'utf8')) as typeof fixtures;

const decemberDash = december18.find(fixture => fixture.event === 1513);
assert.ok(decemberDash);
const covered = choose(decemberDash.observation.state);
assert.deepEqual(covered, decemberDash.recorded, 'Prefer the covered G8 landing to a direct Shield throw lane when all landings are threatened.');
assert.equal(cellLabel(step(decemberDash.observation.state, covered).players.P2.position), 'G8');

// Isolate a two-Action Shield lane at the same critical HP as the recorded Dash.
const oneBox = structuredClone(decemberDash.observation.state);
oneBox.objects = [{ id: 'one-box', kind: 'wooden-box', name: 'Wooden Box', hp: 2, maxHp: 2, position: { x: 3, y: 2 } }];
oneBox.elevations = { C5: 1 };
delete (oneBox as GameState & { questPhases?: unknown }).questPhases;
Object.assign(oneBox.players.P2, { position: { x: 3, y: 4 }, movementRemaining: 1, actionsRemaining: 0 });
Object.assign(oneBox.players.P1, { position: { x: 3, y: 1 }, moveRange: 0, deck: [], discard: [],
  hand: [{ instanceId: 'unseen', cardId: 'fistbolt' }] });
const leaveBoxLane = choose(oneBox);
assert.ok(leaveBoxLane.type === 'move' && leaveBoxLane.to.y === 5, 'Retreat beyond Range 3 when an unknown Attack might clear the Box.');
oneBox.players.P1.hand[0].cardId = 'double';
assert.deepEqual(choose(oneBox), leaveBoxLane, 'The actual hidden Card cannot influence the forecast.');
oneBox.players.P1.hand[0].revealedToOpponent = true;
assert.equal(choose(oneBox).type, 'end-turn', 'Stay on High Ground when Orkk has no way to clear the Box.');

const boxFinish = december18.find(fixture => fixture.event === 1540);
assert.ok(boxFinish);
let boxLine = boxFinish.observation.state;
const clear = choose(boxLine, 'P1');
assert.ok(clear.type === 'attack' && clear.targetKind === 'object' && clear.targetId === 'trench-box-4',
  'Use an Attack to open the blocked Shield lane instead of spending the Perk first.');
boxLine = step(boxLine, clear);
assert.equal(boxLine.objects.some(object => object.id === clear.targetId), false);
assert.equal(boxLine.players.P1.actionsRemaining, 1);
const arm = choose(boxLine, 'P1');
assert.deepEqual(arm, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
boxLine = step(boxLine, arm);
const aim = choose(boxLine, 'P1');
assert.ok(aim.type === 'arkane-arow-target' && cellLabel(aim.to) === 'G8');
assert.equal(step(boxLine, aim).winner, 'P1', 'The Box clear leaves a legal, lethal Shield throw.');

console.log('December 18 Mortal Kombat positions passed: covered Dash landing and Box clear into a finishing Shield throw.');

const fyrebanksFixtures = JSON.parse(readFileSync(new URL('./bot-matches-2026-12-20-fyrebanks.fixture.json', import.meta.url), 'utf8')) as typeof fixtures;

function fyrebanksSnapshot(event: number) {
  const fixture = fyrebanksFixtures.find(entry => entry.event === event);
  assert.ok(fixture, `Missing Fyrebanks match event ${event}`);
  return structuredClone(fixture);
}

const { observation: { state: pipeRetaliation }, recorded: grimoire } = fyrebanksSnapshot(530);
const threatened = step(pipeRetaliation, grimoire);
const hiddenSlot = threatened.players.P1.hand.findIndex(card => card.instanceId.startsWith('unknown-'));
assert.ok(hiddenSlot >= 0);
threatened.players.P1.hand[hiddenSlot] = { cardId: 'fire-shield', instanceId: 'test-fire-shield' };
const retaliated = step(threatened, { type: 'defend', playerId: 'P1', cardInstanceId: 'test-fire-shield' });
assert.equal(retaliated.players.P1.hp, pipeRetaliation.players.P1.hp + 1, 'The recorded Fire Shield reply heals Fyrebanks.');
assert.equal(retaliated.players.P2.hp, pipeRetaliation.players.P2.hp - 2, 'The reply discharges the third Charge at Logan.');
const leaveFireLane = choose(pipeRetaliation);
assert.ok(leaveFireLane.type === 'move');
assert.equal(cellLabel(step(pipeRetaliation, leaveFireLane).players.P2.position), 'E5');
const lowerCharge = structuredClone(pipeRetaliation);
lowerCharge.players.P1.pyroCharges = 1;
assert.deepEqual(choose(lowerCharge), grimoire, 'Logan still attacks when the reply cannot discharge.');

const lastLoganTurn = fyrebanksSnapshot(1406).observation.state;
assert.equal(choose(lastLoganTurn).type, 'dash', 'Clearing Burning remains an option at critical HP.');

const { observation: { state: lensCrossfire }, recorded: burningDash } = fyrebanksSnapshot(1127);
assert.equal(burningDash.type, 'dash');
const guard = choose(lensCrossfire);
assert.equal(guard.type, 'guard');
const guarded = step(lensCrossfire, guard);
assert.equal(cellLabel(guarded.players.P2.position), 'E3', 'Keep a controlled landing outside the visible Lens relay.');
assert.equal(guarded.activePlayerId, 'P1');
assert.equal(guarded.players.P2.hp, 2);
assert.ok(guarded.players.P2.hand.some(card => card.cardId === 'decisive-block'));
const clearBoard = structuredClone(lensCrossfire);
clearBoard.objects = clearBoard.objects.filter(object => object.kind !== 'lens');
assert.equal(choose(clearBoard).type, 'move', 'Visible Lenses change the risk of the finishing position.');

const { observation: { state: recall }, recorded: shieldBash } = fyrebanksSnapshot(1333);
assert.deepEqual(choose(recall), shieldBash, 'Orkk still takes the winning Shield recall.');
let counterattack = step(recall, shieldBash);
assert.equal(counterattack.players.P1.hp, 1);
for (const type of ['free-move', 'play-perk', 'kyk-target', 'kyk-direction']) {
  const next = choose(counterattack);
  assert.equal(next.type, type);
  if (next.type === 'kyk-target') assert.equal(counterattack.objects.find(object => object.id === next.objectId)?.kind, 'lens');
  counterattack = step(counterattack, next);
}
assert.equal(counterattack.winner, 'P2', 'The opponent Lens can finish the match as a Kyk projectile.');

console.log('Fyrebanks ladder positions passed: charge retaliation, Burning Dash and Lens exposure, and the Shield Bash and Kyk finish.');

const merylinLadder = JSON.parse(readFileSync(new URL('./bot-matches-2026-12-20-merylin.fixture.json', import.meta.url), 'utf8')) as typeof fixtures;

function merylinLadderPosition(event: number) {
  const fixture = merylinLadder.find(entry => entry.event === event);
  assert.ok(fixture, `Missing Merylin ladder event ${event}`);
  return structuredClone(fixture);
}

const { observation: { state: drawnToYellow }, recorded: guardInReach } = merylinLadderPosition(397);
assert.equal(guardInReach.type, 'guard');
assert.ok(isBonusDrawSquare(drawnToYellow, drawnToYellow.players.P2.position));
assert.equal(baseSquareAt(drawnToYellow, 'H5')?.value, 2);
const steppedBack = step(drawnToYellow, choose(drawnToYellow));
assert.equal(cellLabel(steppedBack.players.P2.position), 'G3');
assert.equal(choose(steppedBack).type, 'guard', 'Guard from cover instead of turning back for the Yellow draw.');

const { observation: { state: humanHold }, recorded: strengthen } = merylinLadderPosition(551);
assert.deepEqual(choose(humanHold, 'P1'), strengthen, 'An owned Yellow can be fortified and still fund a Summoned Attack.');
const reinforced = step(humanHold, strengthen);
assert.deepEqual(baseSquareAt(reinforced, 'H5'), { label: 'H5', ownerId: 'P1', value: 3, ready: true });
assert.ok(canDrawSquareBonus(reinforced, reinforced.players.P1));
assert.ok(reinforced.players.P1.merylinSummonActive);
assert.equal(choose(reinforced, 'P1').type, 'attack');

const { observation: { state: fortifiedMirror }, recorded: walkIntoRange } = merylinLadderPosition(731);
const inRange = step(fortifiedMirror, walkIntoRange);
assert.equal(cellLabel(inRange.players.P2.position), 'F5');
const excalibur = inRange.players.P2.hand.find(card => card.cardId === 'excalibur');
assert.ok(excalibur);
const directAttack = step(inRange, { type: 'attack', playerId: 'P2', cardInstanceId: excalibur.instanceId, targetId: 'P1', targetKind: 'player' });
const blockSlot = directAttack.players.P1.hand.findIndex(card => card.instanceId.startsWith('unknown-'));
assert.ok(blockSlot >= 0);
directAttack.players.P1.hand[blockSlot] = { cardId: 'decisive-block', instanceId: 'mirror-block' };
const blockedExcalibur = step(directAttack, { type: 'defend', playerId: 'P1', cardInstanceId: 'mirror-block' });
assert.equal(blockedExcalibur.players.P1.hp, inRange.players.P1.hp);
assert.equal(blockedExcalibur.combatReveal?.defendTotal, 6);

let regroup = step(fortifiedMirror, choose(fortifiedMirror));
assert.equal(cellLabel(regroup.players.P2.position), 'E7');
const clearHeadache = choose(regroup);
assert.equal(clearHeadache.type, 'remove-status');
regroup = step(regroup, clearHeadache);
const handoff = choose(regroup);
assert.equal(handoff.type, 'end-turn');
regroup = step(regroup, handoff);
assert.equal(regroup.activePlayerId, 'P1');
assert.ok(regroup.players.P2.hand.some(card => card.instanceId === excalibur.instanceId));
assert.ok(!directAttackReaches(regroup, regroup.players.P1, 'excalibur', regroup.players.P2.position),
  'The opponent has to give up H5 to attack from closer range.');
assert.equal(choose(inRange).type, 'move', 'Reposition even if the bot has already moved into range.');
const exposedMirror = structuredClone(inRange);
exposedMirror.players.P1.position = { x: 7, y: 4 };
assert.equal(choose(exposedMirror).type, 'attack', 'Resume pressure once the opponent steps off Kamelot.');

const { observation: { state: levee }, recorded: flood } = merylinLadderPosition(1468);
const floodRoute: GameCommand = { type: 'move', playerId: 'P2', to: { x: 4, y: 5 } };
assert.equal(step(levee, floodRoute).winner, null, 'D6 does not deliver the final hit before flooding.');
assert.deepEqual(choose(levee), flood, 'Keep the lethal board effect against the fortified defender.');
const floodedRoute = step(levee, flood);
assert.deepEqual(choose(floodedRoute), floodRoute);
assert.equal(step(floodedRoute, floodRoute).winner, 'P2');

console.log('Merylin ladder positions passed: hold a fortified Yellow, leave its attack range, resume pressure off base, and finish with the Pipe flood.');
