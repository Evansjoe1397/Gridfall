import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, distance, pinnedCount, type CardInstance, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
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

let noTarget = duel('force-throw');
noTarget.objects = [{ id: 'distant', name: 'Box', kind: 'wooden-box', hp: 1, maxHp: 1, position: { x: 8, y: 7 } }];
noTarget = step(noTarget, { type: 'play-perk', playerId: 'P2', destination: 'direct', cardInstanceId: 'force-throw' });
assert.equal(noTarget.phase, 'choosing-force-throw-target');
const forceView = observeMerylinMatch(noTarget);
assert.equal(forceView.canCancelForceTargeting, true);
assert.equal(forceView.state.forceThrow?.undo, undefined);
noTarget = step(noTarget, choose(noTarget, 'cancel-targeting'));
assert.equal(noTarget.phase, 'active');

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

console.log('Shinobi bot checks passed: Force collisions and recovery, Pull attacks, Pinned conversion, Dance Through, Double Jump, Mind Tricks and Flurry privacy.');
