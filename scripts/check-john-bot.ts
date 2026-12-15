import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cellLabel, createHotseatTestState, distance, effectiveMoveRange, simulateGameCommand,
  spiritGuardianDefenseBonus, spiritGuardianEnemyPenalty,
  type CardTypeId, type GameCommand, type GameState, type PlayerId,
} from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseNagrandCommand, nagrandDecisionPending } from '../src/nagrand-bot.ts';

const card = (cardId: CardTypeId) => ({ cardId, instanceId: cardId });

function setup(...hand: CardTypeId[]) {
  const state = createHotseatTestState(true, 'shinobi', 2, 'john-christ');
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {} });
  Object.assign(state.players.P1, { position: { x: 2, y: 3 }, deck: [], hand: [], discard: [] });
  Object.assign(state.players.P2, { position: { x: 5, y: 3 }, deck: [], hand: hand.map(card), discard: [],
    freeMoveUsed: true, actionsRemaining: 2, spellEcho: [null, null, null] });
  return state;
}

function choose(state: GameState, type: GameCommand['type'], actor: PlayerId = 'P2') {
  assert.ok(nagrandDecisionPending(state, actor), state.phase);
  const snapshot = JSON.stringify(state);
  const random = Math.random;
  Math.random = () => { throw new Error('The planner must use isolated randomness.'); };
  try {
    const decision = chooseNagrandCommand(observeMerylinMatch(state, actor));
    assert.ok(decision, state.phase);
    assert.equal(decision.command.type, type, decision.explanation);
    assert.equal(decision.command.playerId, actor);
    assert.equal(JSON.stringify(state), snapshot);
    return decision.command;
  } finally { Math.random = random; }
}

function step(state: GameState, command: GameCommand) {
  const result = simulateGameCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

const ranged = setup('blessed-might', 'enforce');
ranged.players.P1.hp = 2;
const shot = step(ranged, choose(ranged, 'attack'));
assert.equal(shot.pendingAttack?.defenderId, 'P1', 'John attacks at his full Range 3.');
assert.equal(distance(shot.players.P2.position, shot.players.P1.position), 3);
assert.equal(shot.players.P2.movementRemaining, ranged.players.P2.movementRemaining);

let mind = setup();
Object.assign(mind.players.P1, { hp: 1, position: { x: 1, y: 3 }, hand: [card('block')] });
Object.assign(mind.players.P2, { movementRemaining: 1, actionsRemaining: 1, spellEcho: [null, card('mind-blast'), null] });
mind = step(mind, choose(mind, 'move'));
mind = step(mind, choose(mind, 'use-echo-perk'));
mind = step(mind, choose(mind, 'arcane-missle-target'));
assert.equal(nagrandDecisionPending(mind, 'P2'), false, 'The opponent owns the Mind Blast discard.');
mind = step(mind, { type: 'force-disarm-discard', playerId: 'P1', cardInstanceId: 'block' });
assert.equal(mind.winner, 'P2');

let guardian = setup('enforce', 'thorns');
guardian.players.P1.position = { x: 3, y: 3 };
guardian.players.P2.spellEcho[2] = card('spirit-guardian');
guardian = step(guardian, { type: 'use-echo-perk', playerId: 'P2', position: 3 });
guardian = step(guardian, choose(guardian, 'spirit-guardian-square'));
assert.equal(spiritGuardianDefenseBonus(guardian, guardian.players.P2), 1);
assert.equal(spiritGuardianEnemyPenalty(guardian, guardian.players.P1), 1);

let peace = setup('headache', 'burning', 'enforce');
Object.assign(peace.players.P2, { spiritForm: true, attackRange: 1, spellEcho: [null, null, card('inner-peace')] });
peace = step(peace, { type: 'use-echo-perk', playerId: 'P2', position: 3 });
peace = step(peace, choose(peace, 'inner-peace-status-choice'));
assert.equal(peace.players.P2.spiritForm, false);
assert.equal(peace.players.P2.attackRange, 3);
assert.ok(peace.players.P2.stoicShell);
assert.ok(peace.players.P2.hand.some(c => c.cardId === 'blessing-faith'));
assert.ok(!peace.players.P2.hand.some(c => ['headache', 'burning'].includes(c.cardId)));

let prayer = setup('thorns');
Object.assign(prayer.players.P2, { spellEcho: [null, null, card('blessed-prayer')], discard: [card('enforce')] });
prayer = step(prayer, { type: 'use-echo-perk', playerId: 'P2', position: 3 });
prayer = step(prayer, choose(prayer, 'blessed-prayer-discard'));
assert.ok(prayer.players.P2.hand.some(c => c.cardId === 'enforce'));
assert.ok(prayer.players.P2.hand.some(c => c.cardId === 'blessing-prayer'));

let phase = setup('judgement', 'enforce');
Object.assign(phase.players.P1, { position: { x: 5, y: 2 } });
Object.assign(phase.players.P2, { position: { x: 6, y: 1 }, spiritForm: true, attackRange: 1,
  movementRemaining: 1, johnCumulativeMovementRemaining: 1 });
phase.objects = [{ id: 'spirit-transit-box', name: 'Wooden Box', kind: 'wooden-box', hp: 2, maxHp: 2, position: { x: 5, y: 3 } }];
phase = step(phase, { type: 'move', playerId: 'P2', to: { x: 5, y: 2 } });
assert.equal(phase.players.P2.spiritEnemyUnderfoot, 'P1');
assert.equal(phase.players.P1.spiritSiphonedMovement, 1);
phase = step(phase, choose(phase, 'move'));
assert.equal(phase.players.P2.spiritEnemyUnderfoot, null);
assert.equal(phase.players.P2.spiritObjectUnderfoot, null, 'A neighboring Box cannot start a movement loop.');
assert.equal(phase.players.P2.movementRemaining, 0);

function spareSpiritMove(mov = 1) {
  const state = setup('thorns');
  Object.assign(state.players.P1, { position: { x: 4, y: 3 }, hp: 12 });
  Object.assign(state.players.P2, { hp: 10, spiritForm: true, attackRange: 1, movementRemaining: mov,
    johnCumulativeMovementRemaining: mov, actionsRemaining: 0 });
  return state;
}

for (const mov of [1, 2]) {
  let state = spareSpiritMove(mov);
  const rivalRange = effectiveMoveRange(state.players.P1);
  const through = choose(state, 'move');
  assert.ok(through.type === 'move' && distance(through.to, state.players.P1.position) === 0,
    'Spend spare Spirit MOV to pass through the rival.');
  state = step(state, through);
  assert.equal(effectiveMoveRange(state.players.P1), rivalRange - 1);
  assert.equal(state.players.P2.movementRemaining, mov, 'Entering the occupied Square refunds MOV.');
  state = step(state, choose(state, 'move'));
  assert.equal(state.players.P2.spiritEnemyUnderfoot, null);
  assert.equal(state.players.P2.spiritObjectUnderfoot, null);
  assert.equal(state.players.P2.hp, 10);
  state = step(state, choose(state, 'end-turn'));
  assert.equal(state.activePlayerId, 'P1');
  assert.equal(effectiveMoveRange(state.players.P1), rivalRange - 1, 'The rival starts their turn with less MOV.');
}

const retreat = spareSpiritMove();
retreat.players.P2.hp = 3;
const retreatMove = choose(retreat, 'move');
assert.ok(retreatMove.type === 'move' && distance(retreatMove.to, retreat.players.P1.position) > 1,
  'Keep a safer landing at critical HP.');

const protectedRival = spareSpiritMove();
protectedRival.players.P1.shinobiTurnProtection = { rewarded: true };
const alreadySiphoned = spareSpiritMove();
alreadySiphoned.players.P2.spiritSiphonedEnemyIds = ['P1'];
alreadySiphoned.players.P1.spiritSiphonedMovement = 1;
const noRivalMovement = spareSpiritMove();
noRivalMovement.players.P1.moveRange = 0;
for (const state of [protectedRival, alreadySiphoned, noRivalMovement]) {
  const move = choose(state, 'move');
  assert.ok(move.type === 'move' && distance(move.to, state.players.P1.position) > 0,
    'Skip the crossing when there is no movement left to steal.');
}

const spareAttack = spareSpiritMove();
Object.assign(spareAttack.players.P2, { actionsRemaining: 1, hand: [card('enforce'), card('thorns')] });
spareAttack.players.P1.hp = 1;
const finish = choose(spareAttack, 'attack');
assert.ok(finish.type === 'attack' && finish.targetId === 'P1', 'Finish a winning attack without using MOV for theft.');

for (const stack of [false, true]) {
  let feed = setup('feed-the-spirit', 'blessing-light');
  Object.assign(feed, { simultaneousCombatStack: stack, activePlayerId: 'P1' });
  Object.assign(feed.players.P1, { position: { x: 4, y: 3 }, hand: [card('attack-3')] });
  feed.players.P2.hp = 8;
  feed = step(feed, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-3', targetId: 'P2' });
  feed = step(feed, { type: 'defend', playerId: 'P2', cardInstanceId: 'feed-the-spirit' });
  feed = step(feed, { type: 'ack-combat', playerId: 'P1' });
  feed = step(feed, choose(feed, 'ack-combat'));
  const damaged = feed.players.P2.hp;
  feed = step(feed, choose(feed, 'feed-spirit-decision'));
  assert.ok(feed.players.P2.hp > damaged);
  assert.ok(!feed.players.P2.hand.some(c => c.cardId === 'blessing-light'));
}

const fireball = setup('fireball');
fireball.players.P1.hp = 2;
const aimed = step(fireball, choose(fireball, 'play-perk'));
assert.equal(step(aimed, choose(aimed, 'fireball-target')).winner, 'P2');
const outOfRange = structuredClone(fireball);
outOfRange.players.P1.position = { x: 1, y: 3 };
assert.notEqual(chooseNagrandCommand(observeMerylinMatch(outOfRange))?.command.type, 'play-perk');
const opened = step(outOfRange, { type: 'play-perk', playerId: 'P2', cardInstanceId: 'fireball', destination: 'direct' });
const cancelled = step(opened, choose(opened, 'cancel-targeting'));
assert.ok(cancelled.players.P2.hand.some(c => c.cardId === 'fireball'));

const selfDamage = setup('repent');
selfDamage.players.P2.hp = 1;
assert.notEqual(chooseNagrandCommand(observeMerylinMatch(selfDamage))?.command.type, 'attack',
  'Repent would defeat John before its after-combat damage.');

let might = setup('enforce', 'blessing-might');
Object.assign(might.players.P1, { hp: 2, hand: [card('defend-1')] });
might = step(might, { type: 'attack', playerId: 'P2', cardInstanceId: 'enforce', targetId: 'P1' });
might = step(might, { type: 'defend', playerId: 'P1', cardInstanceId: 'defend-1' });
const boost = choose(might, 'blessing-might-decision');
assert.ok(boost.type === 'blessing-might-decision' && boost.use);
assert.equal(step(might, boost).players.P1.hp, 0);

type RecordedDecision = { event: number; recorded: GameCommand; observation: MerylinObservation };

const fixtures = JSON.parse(readFileSync(new URL('./john-pipe-2026-12-12.fixture.json', import.meta.url), 'utf8')) as RecordedDecision[];
for (const { event, recorded, observation } of fixtures) {
  const state = observation.state;
  if (event === 2196) {
    const defense = choose(state, 'defend', 'P1');
    assert.deepEqual(defense, recorded);
    let fled = step(state, defense);
    fled = step(fled, { type: 'ack-combat', playerId: 'P2' });
    fled = step(fled, choose(fled, 'ack-combat', 'P1'));
    assert.equal(cellLabel(fled.players.P1.position), 'A1');
    assert.equal(fled.players.P1.hp, state.players.P1.hp);
  } else {
    assert.equal(distance(state.players.P1.position, state.players.P2.position), 3);
    const decision = chooseNagrandCommand(observation)?.command;
    assert.ok(decision?.type === 'attack' || decision?.type === 'use-echo-perk');
    let next = step(state, decision);
    if (decision.type === 'use-echo-perk') {
      assert.equal(state.players.P1.spellEcho[decision.position - 1]?.cardId, 'mind-blast');
      next = step(next, choose(next, 'arcane-missle-target', 'P1'));
      assert.equal(next.forceDisarm?.targetId, 'P2');
    } else {
      assert.equal(next.pendingAttack?.defenderId, 'P2');
    }
    assert.equal(cellLabel(next.players.P1.position), 'F2', 'Use the safe ranged lane from the recorded match.');
  }
}

const [opening, crossing, cornered] = JSON.parse(readFileSync(
  new URL('./john-orkk-pipe-2026-12-13.fixture.json', import.meta.url), 'utf8')) as RecordedDecision[];
assert.deepEqual([opening.event, crossing.event, cornered.event], [62, 506, 522]);

const advance = step(opening.observation.state, choose(opening.observation.state, 'move'));
assert.equal(cellLabel(advance.players.P2.position), 'E8', 'Keep room to develop a hand before facing Orkk without a defense.');
const prayerSet = choose(advance, 'play-perk');
assert.ok(prayerSet.type === 'play-perk' && advance.players.P2.hand.some(held =>
  held.instanceId === prayerSet.cardInstanceId && held.cardId === 'blessed-prayer'));

let siphon = step(crossing.observation.state, choose(crossing.observation.state, 'move'));
assert.equal(siphon.players.P1.spiritSiphonedMovement, 1);
siphon = step(siphon, choose(siphon, 'move'));
assert.equal(cellLabel(siphon.players.P2.position), 'E2', 'Exit the crossing away from the lethal D1 shield-throw lane.');

const stranded = cornered.observation.state;
const forcedOrkkTurn = structuredClone(stranded);
forcedOrkkTurn.activePlayerId = 'P1';
Object.assign(forcedOrkkTurn.players.P1, { perkUsed: false, actionsRemaining: 2 });
const stationaryThrow = step(forcedOrkkTurn, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
const fatal = step(stationaryThrow, { type: 'arkane-arow-target', playerId: 'P1', to: stranded.players.P2.position });
assert.equal(fatal.players.P2.hp, 0, 'Orkk can defeat a John who stays in the recorded position.');

const counter = choose(stranded, 'attack');
assert.ok(counter.type === 'attack' && counter.targetId === 'P1' && stranded.players.P2.hand.some(held =>
  held.cardId === 'judgement' && held.instanceId === counter.cardInstanceId));
let escaped = step(stranded, counter);
escaped = step(escaped, { type: 'pass-defense', playerId: 'P1' });
escaped = step(escaped, { type: 'ack-combat', playerId: 'P1' });
escaped = step(escaped, choose(escaped, 'ack-combat'));
assert.equal(escaped.players.P2.spiritForm, false);
assert.equal(escaped.players.P2.movementRemaining, 2, 'Acknowledging the Attack restores the remaining regular MOV.');
escaped = step(escaped, choose(escaped, 'dash'));
escaped = step(escaped, choose(escaped, 'discard-card'));
escaped = step(escaped, choose(escaped, 'move'));
assert.equal(cellLabel(escaped.players.P2.position), 'B6');
assert.equal(escaped.players.P2.hp, 3);
const distantThrow = step(escaped, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(simulateGameCommand(distantThrow, { type: 'arkane-arow-target', playerId: 'P1', to: escaped.players.P2.position }).ok, false);

console.log('John Christ bot checks passed: ranged pressure, Mind Blast, Guardian, Inner Peace, Prayer, Spirit transit and MOV theft, Feed the Spirit, Resurrection, and the recorded Orkk approach and escape.');
