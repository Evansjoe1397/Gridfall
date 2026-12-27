import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, createPipeTestState, distance, pinnedCount, type CardInstance, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { chooseNagrandCommand, nagrandDecisionPending } from '../src/nagrand-bot.ts';

const card = (cardId: CardTypeId): CardInstance => ({ instanceId: cardId, cardId });
function duel(...hand: CardTypeId[]) {
  const state = createHotseatTestState(true, 'shinobi', 2, 'shinobi');
  state.phase = 'active';
  state.activePlayerId = 'P2';
  state.objects = [];
  state.elevations = {};
  Object.assign(state.players.P1, { position: { x: 5, y: 3 }, hand: [], deck: [], discard: [] });
  Object.assign(state.players.P2, { position: { x: 2, y: 3 }, hand: hand.map(card), deck: [], discard: [],
    spellEcho: [null, null, null], freeMoveUsed: true, actionsRemaining: 2, movementRemaining: 0 });
  return state;
}

function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : `${state.phase}: ${result.error}`);
  return result.state;
}

function choose(state: GameState, type?: GameCommand['type']) {
  assert.ok(nagrandDecisionPending(state, 'P2'), `Shinobi owns ${state.phase}`);
  const before = structuredClone(state);
  const choice = chooseNagrandCommand(observeMerylinMatch(state));
  assert.ok(choice, `${state.phase}: Shinobi must produce a legal decision.`);
  if (type) assert.equal(choice.command.type, type, choice.explanation);
  assert.equal(choice.command.playerId, 'P2');
  assert.deepEqual(state, before, 'Planning leaves the live state intact.');
  return choice.command;
}

function settleCombat(state: GameState) {
  if (state.combatReveal) {
    state = step(state, { type: 'ack-combat', playerId: 'P1' });
    state = step(state, choose(state, 'ack-combat'));
  }
  return state;
}

let throwing = duel();
throwing.players.P1.hp = 1;
throwing.players.P2.spellEcho[0] = card('force-throw');
throwing.objects = [{ id: 'box', name: 'Box', kind: 'wooden-box', hp: 1, maxHp: 1, position: { x: 3, y: 3 } }];
throwing = step(throwing, choose(throwing, 'use-echo-perk'));
throwing = step(throwing, choose(throwing, 'force-throw-target'));
throwing = step(throwing, choose(throwing, 'force-throw-direction'));
assert.equal(throwing.players.P1.hp, 0, 'Force Throw routes the Box into the enemy.');

let pulling = duel('cut-them-legs');
pulling.players.P1.hp = 1;
pulling.players.P2.position = { x: 3, y: 3 };
pulling.players.P2.spellEcho[0] = card('force-pull');
pulling = step(pulling, choose(pulling, 'use-echo-perk'));
pulling = step(pulling, choose(pulling, 'force-pull-target'));
assert.equal(distance(pulling.players.P1.position, pulling.players.P2.position), 1);
const cut = choose(pulling, 'attack');
assert.ok(cut.type === 'attack' && cut.cardInstanceId === 'cut-them-legs');

// The Pipe 1539–1557. The human moved from B8 to C7 and pulled Logan off A4.
const ledge = createPipeTestState(false, 'shinobi', 'magician');
ledge.phase = 'active';
ledge.activePlayerId = 'P1';
ledge.objects = ledge.objects.filter(obj => obj.kind !== 'wooden-box');
Object.assign(ledge, { pipeTurnIndex: 28, pipeFloodUntil: { 1: 30 } });
Object.assign(ledge.players.P1, { position: { x: 2, y: 7 }, hp: 6, freeMoveUsed: true, actionsRemaining: 2, movementRemaining: 2,
  hand: [card('double-jump'), card('mythril-helmet'), card('calmness'), card('block'), card('dance-through'), card('force-pull'), card('force-disarm')],
  spellEcho: [card('force-throw'), card('mind-tricks'), card('higround-advantage')],
  deck: [card('cut-them-legs'), card('flurry-defensive-strikes'), card('light-the-saber')] });
Object.assign(ledge.players.P2, { position: { x: 1, y: 3 }, hp: 1, hand: [card('block'), card('attack-3'), card('attack-2')],
  spellEcho: [card('shizzle'), card('magic-hand'), card('preparation')] });
for (const fromEcho of [false, true]) {
  let position = structuredClone(ledge);
  if (fromEcho) {
    position.players.P1.hand = position.players.P1.hand.filter(c => c.cardId !== 'force-pull');
    position.players.P1.spellEcho[0] = card('force-pull');
  }
  for (const type of ['move', fromEcho ? 'use-echo-perk' : 'play-perk', 'force-pull-target']) {
    const decision = chooseNagrandCommand(observeMerylinMatch(position, 'P1'));
    assert.ok(decision);
    assert.equal(decision.command.type, type, 'Recognize the winning Pull even when Guard looks better than movement alone.');
    position = step(position, decision.command);
  }
  assert.equal(position.winner, 'P1');
}
const flat = structuredClone(ledge);
flat.elevations = {};
const flatDecision = chooseNagrandCommand(observeMerylinMatch(flat, 'P1'));
assert.ok(flatDecision?.command.type === 'guard' || flatDecision?.command.type === 'use-echo-perk'
  && flat.players.P1.spellEcho[flatDecision.command.position - 1]?.cardId === 'mind-tricks',
  'Without the drop, Guard or Mind Tricks is preferable to a nonlethal Pull.');

let noTarget = duel('force-throw');
noTarget.objects = [{ id: 'distant', name: 'Box', kind: 'wooden-box', hp: 1, maxHp: 1, position: { x: 8, y: 7 } }];
noTarget = step(noTarget, { type: 'play-perk', playerId: 'P2', destination: 'direct', cardInstanceId: 'force-throw' });
assert.equal(noTarget.phase, 'choosing-force-throw-target');
const forceView = observeMerylinMatch(noTarget);
assert.equal(forceView.canCancelForceTargeting, true);
assert.equal(forceView.state.forceThrow?.undo, undefined);
noTarget = step(noTarget, choose(noTarget, 'cancel-targeting'));
assert.equal(noTarget.phase, 'active');

let wounded = duel('hello-there', 'sweet-potato', 'force-disarm', 'swiftform', 'block');
wounded.players.P2.hp = 9;
wounded.players.P1.position = { x: 8, y: 7 };
const healReward = choose(wounded, 'play-perk');
assert.ok(healReward.type === 'play-perk' && healReward.cardInstanceId === 'sweet-potato');
wounded = step(wounded, healReward);
wounded = step(wounded, choose(wounded, 'sweet-potato-choice'));
assert.equal(wounded.players.P2.hp, 11, 'Trench 1188–1204: resolve the heal before pricing a Dash.');
assert.equal(wounded.players.P2.actionsRemaining, 1);

const duplicates = duel('hello-there', 'cut-them-legs', 'flurry-defensive-strikes', 'calmness', 'dance-through');
duplicates.players.P2.hand.push({ ...card('hello-there'), instanceId: 'second-hello' });
duplicates.players.P2.actionsRemaining = 0;
duplicates.players.P2.hp = 2;
const limit = step(duplicates, { type: 'end-turn', playerId: 'P2' });
const cycled = step(limit, choose(limit, 'discard-card'));
assert.equal(cycled.players.P2.hand.filter(entry => entry.cardId === 'hello-there').length, 1);
assert.ok(cycled.players.P2.hand.some(entry => entry.cardId === 'dance-through'), 'Trench 2129–2134: keep a way to apply Pinned.');

let pinnedEnemy = duel('hello-there', 'cut-them-legs');
pinnedEnemy.players.P1.position = { x: 3, y: 3 };
pinnedEnemy.players.P1.hp = 4;
pinnedEnemy.players.P1.pinnedStacks = 2;
const hello = choose(pinnedEnemy, 'attack');
assert.ok(hello.type === 'attack' && hello.cardInstanceId === 'hello-there', 'Cash in Pinned for lethal Hello There.');
pinnedEnemy = step(pinnedEnemy, hello);
pinnedEnemy = step(pinnedEnemy, { type: 'pass-defense', playerId: 'P1' });
pinnedEnemy = settleCombat(pinnedEnemy);
assert.equal(pinnedEnemy.winner, 'P2');

let opener = duel('attack-3', 'light-the-saber');
Object.assign(opener.players.P1, { position: { x: 3, y: 3 }, hp: 6, hand: [card('headache')] });
const lightFirst = choose(opener, 'attack');
assert.ok(lightFirst.type === 'attack' && lightFirst.cardInstanceId === 'light-the-saber', 'Light the Saber first turns the second hit into a finish.');
opener = step(opener, lightFirst);
opener = settleCombat(step(opener, { type: 'pass-defense', playerId: 'P1' }));
assert.equal(opener.players.P2.lightsaberStacks, 1);
opener = step(opener, choose(opener, 'attack'));
assert.equal(opener.pendingAttack?.attackValue, 4);
assert.equal(settleCombat(step(opener, { type: 'pass-defense', playerId: 'P1' })).winner, 'P2');

for (const stacks of [0, 1, 2]) {
  let spacing = duel('block', 'cut-them-legs');
  Object.assign(spacing.players.P1, { position: { x: 7, y: 3 }, hand: [card('attack-3')] });
  Object.assign(spacing.players.P2, { position: { x: 3, y: 3 }, lightsaberBuff: stacks > 0, lightsaberStacks: stacks,
    actionsRemaining: 1, movementRemaining: 1 });
  if (stacks === 2) {
    spacing = step(spacing, choose(spacing, 'move'));
  }
  spacing = step(spacing, choose(spacing, 'end-turn'));
  assert.equal(spacing.players.P2.lightsaberStacks, stacks === 1 ? 2 : 1,
    'Hold position to gain or keep Lightsaber, or advance using the spare stack.');

  const box = duel('light-the-saber', 'block');
  box.players.P1.position = { x: 7, y: 3 };
  Object.assign(box.players.P2, { position: { x: 3, y: 3 }, actionsRemaining: 1, movedThisTurn: true,
    lightsaberBuff: stacks > 0, lightsaberStacks: stacks });
  box.objects = [{ id: 'crate', name: 'Wooden Box', kind: 'wooden-box', hp: 2, maxHp: 2, position: { x: 4, y: 3 } }];
  if (stacks < 2) {
    const hit = choose(box, 'attack');
    assert.ok(hit.type === 'attack' && hit.targetKind === 'object');
    const renewed = step(box, hit);
    assert.equal(renewed.players.P2.lightsaberStacks, stacks + 1);
    assert.equal(step(renewed, { type: 'end-turn', playerId: 'P2' }).players.P2.lightsaberStacks, 1,
      'Light the Saber can supply a stack that survives movement already made.');
  } else choose(box, 'end-turn');
}

let advanceThenLight = duel('cut-them-legs', 'block');
advanceThenLight.players.P1.hand = [card('attack-3')];
advanceThenLight.elevations.D4 = 1;
Object.assign(advanceThenLight.players.P2, { position: { x: 3, y: 3 }, movementRemaining: 1,
  spellEcho: [null, card('higround-advantage'), null] });
const approach = choose(advanceThenLight, 'move');
assert.ok(approach.type === 'move');
assert.deepEqual(approach.to, { x: 4, y: 3 }, 'Advance to high ground before lighting the saber.');
advanceThenLight = step(advanceThenLight, approach);
advanceThenLight = step(advanceThenLight, choose(advanceThenLight, 'use-echo-perk'));
advanceThenLight = step(advanceThenLight, choose(advanceThenLight, 'attack'));
advanceThenLight = settleCombat(step(advanceThenLight, { type: 'pass-defense', playerId: 'P1' }));
advanceThenLight = step(advanceThenLight, choose(advanceThenLight, 'end-turn'));
assert.equal(advanceThenLight.players.P2.lightsaberStacks, 1, 'Move, gain Lightsaber, and attack without forfeiting the stack.');

let lastStack = duel('cut-them-legs', 'block');
Object.assign(lastStack.players.P1, { position: { x: 5, y: 3 }, hp: 3 });
Object.assign(lastStack.players.P2, { position: { x: 3, y: 3 }, actionsRemaining: 1, movementRemaining: 1,
  lightsaberBuff: true, lightsaberStacks: 1 });
lastStack = step(lastStack, choose(lastStack, 'move'));
lastStack = step(lastStack, choose(lastStack, 'attack'));
assert.equal(settleCombat(step(lastStack, { type: 'pass-defense', playerId: 'P1' })).winner, 'P2',
  'Spend the final stack when movement opens a winning attack.');

let swift = duel('cut-them-legs', 'block');
Object.assign(swift.players.P1, { position: { x: 6, y: 3 }, hp: 8 });
Object.assign(swift.players.P2, { position: { x: 3, y: 3 }, movementRemaining: 1,
  lightsaberBuff: true, lightsaberStacks: 1, spellEcho: [null, null, card('swiftform')] });
swift = step(swift, choose(swift, 'use-echo-perk'));
swift = step(swift, choose(swift, 'move'));
swift = step(swift, choose(swift, 'attack'));
swift = settleCombat(step(swift, { type: 'pass-defense', playerId: 'P1' }));
assert.equal(swift.players.P1.hp, 4);
assert.equal(step(swift, { type: 'end-turn', playerId: 'P2' }).players.P2.lightsaberStacks, 1,
  'Level 3 Swiftform opens the attack and preserves Lightsaber after movement.');

let dancing = duel('dance-through', 'hello-there');
dancing.players.P1.position = { x: 3, y: 3 };
dancing = step(dancing, { type: 'attack', playerId: 'P2', cardInstanceId: 'dance-through', targetId: 'P1' });
dancing = settleCombat(step(dancing, { type: 'pass-defense', playerId: 'P1' }));
assert.equal(dancing.phase, 'dance-through');
for (let count = 0; count < 4 && dancing.phase === 'dance-through'; count++) dancing = step(dancing, choose(dancing));
assert.equal(dancing.phase, 'active');
assert.ok(pinnedCount(dancing.players.P1) > 0, 'Dance Through crosses and pins the enemy.');
assert.ok(distance(dancing.players.P1.position, dancing.players.P2.position) > 0, 'Dance Through exits all occupied Squares.');

let jumping = duel('double-jump');
jumping.activePlayerId = 'P1';
jumping.players.P1.position = { x: 3, y: 3 };
jumping.players.P1.hand = [card('attack-3')];
jumping.players.P1.pinnedStacks = 1;
jumping = step(jumping, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-3', targetId: 'P2' });
jumping = settleCombat(step(jumping, choose(jumping, 'defend')));
assert.equal(jumping.phase, 'double-jump');
jumping = step(jumping, choose(jumping, 'move'));
jumping = step(jumping, choose(jumping, 'move'));
assert.equal(jumping.phase, 'active');
assert.ok(distance(jumping.players.P1.position, jumping.players.P2.position) > 0);

let trick = duel('mind-tricks', 'hello-there', 'defend-1');
trick.players.P1.hand = [card('attack-3')];
trick = step(trick, { type: 'play-perk', playerId: 'P2', destination: 'direct', cardInstanceId: 'mind-tricks' });
const reveal = choose(trick, 'mind-tricks-discard');
assert.ok(reveal.type === 'mind-tricks-discard' && reveal.cardInstanceId === 'defend-1', 'Mind Tricks reveals a low-value Card rather than Hello There.');
trick = step(trick, reveal);
assert.equal(trick.phase, 'choosing-mind-tricks-enemy-discard');
assert.equal(nagrandDecisionPending(trick, 'P2'), false, 'Mind Tricks hands the required discard to the human.');

let flurry = duel('flurry-defensive-strikes');
flurry.activePlayerId = 'P1';
flurry.players.P1.position = { x: 3, y: 3 };
flurry.players.P1.hand = [card('attack-3'), card('attack-2')];
flurry.players.P2.hp = 1;
flurry = step(flurry, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-3', targetId: 'P2' });
flurry = step(flurry, { type: 'defend', playerId: 'P2', cardInstanceId: 'flurry-defensive-strikes' });
assert.equal(flurry.phase, 'flurry-offer');
const observation = observeMerylinMatch(flurry);
assert.equal(observation.state.pendingAttack?.cardId, 'attack-2', 'Flurry cannot inspect the unrevealed attacking Card.');
assert.ok(!JSON.stringify(observation).includes('attack-3'));
step(flurry, choose(flurry, 'flurry-decline'));

// Pipe history, round 4: spend the last defense on Fyrebanks' second swing.
let fireFight = createPipeTestState(true, 'fyrebanks', 'shinobi');
fireFight.phase = 'active';
fireFight.activePlayerId = 'P1';
Object.assign(fireFight.players.P1, { position: { x: 5, y: 4 }, hp: 13, actionsRemaining: 1,
  hand: [card('dragon-claws'), card('flame-ward'), card('burning'), card('pinned')] });
Object.assign(fireFight.players.P2, { position: { x: 5, y: 3 }, hp: 11,
  hand: [card('dance-through'), card('flurry-defensive-strikes'), card('cut-them-legs'), card('burning')] });
fireFight = step(fireFight, { type: 'attack', playerId: 'P1', cardInstanceId: 'dragon-claws', targetId: 'P2' });
const hiddenFire = structuredClone(fireFight);
Object.assign(hiddenFire.pendingAttack!, { cardId: 'arch-beam', attackValue: 99, fyrePoints: 99 });
assert.deepEqual(observeMerylinMatch(fireFight), observeMerylinMatch(hiddenFire), 'Fire forecasts must use public FP estimates.');
const fireDefense = choose(fireFight, 'defend');
assert.deepEqual(fireDefense, choose(hiddenFire));
fireFight = step(fireFight, fireDefense);
step(fireFight, choose(fireFight, 'flurry-decline'));

console.log('Shinobi bot checks passed: Force collisions and recovery, Pull attacks, Pinned conversion, Dance Through, Double Jump, Mind Tricks, Flurry privacy and spending the last defense against Fyrebanks.');
