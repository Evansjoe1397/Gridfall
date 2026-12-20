import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyCommand, createHotseatTestState, createPipeTestState, createTrenchTestState, cellLabel, distance, forcedStatusCount, type CardInstance, type CardTypeId, type GameCommand, type GameState,
  type GameStateWithQuestPhases, type PlayerId,
} from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseNagrandCommand, nagrandDecisionPending } from '../src/nagrand-bot.ts';

const card = (cardId: CardTypeId): CardInstance => ({ instanceId: cardId, cardId });

function setup(...hand: CardTypeId[]): GameState {
  const state = createHotseatTestState(true, 'orkk', 2, 'magician');
  state.phase = 'active';
  state.activePlayerId = 'P2';
  state.objects = [];
  state.elevations = {};
  Object.assign(state.players.P1, { position: { x: 5, y: 3 }, hand: [], deck: [] });
  Object.assign(state.players.P2, { position: { x: 3, y: 3 }, hand: hand.map(card), deck: [], freeMoveUsed: true });
  return state;
}

function choose(state: GameState, type: GameCommand['type'], id: PlayerId = 'P2') {
  const before = structuredClone(state);
  assert.ok(nagrandDecisionPending(state, id), state.phase);
  const decision = chooseNagrandCommand(observeMerylinMatch(state, id));
  assert.ok(decision, state.phase);
  assert.equal(decision.command.type, type, decision.explanation);
  assert.equal(decision.command.playerId, id);
  assert.deepEqual(state, before);
  return decision.command;
}

function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

const pins = (count: number) => Array.from({ length: count }, (_, index) => ({ ...card('pinned'), instanceId: `pin-${index}` }));
function pinnedTurn(count: number, fresh = 0) {
  const state = createHotseatTestState(false, 'shinobi', 2, 'magician');
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {} });
  Object.assign(state.players.P1, { position: { x: 8, y: 6 }, hand: [card('cut-them-legs')], deck: [],
    spellEcho: [null, null, null], discard: [] });
  Object.assign(state.players.P2, { hp: 14, freeMoveUsed: true, actionsRemaining: 0, movementRemaining: 0, position: { x: 4, y: 3 },
    hand: pins(count), pinnedStacks: count, pinnedGainedThisTurn: fresh, deck: [], discard: [], spellEcho: [null, null, null] });
  return state;
}

const wait = pinnedTurn(1);
const waited = step(wait, choose(wait, 'end-turn'));
assert.equal(forcedStatusCount(waited.players.P2, 'pinned'), 0);
assert.equal(waited.players.P2.removedDeck?.[0]?.instanceId, 'pin-0');

const alreadyRemoved = pinnedTurn(1);
alreadyRemoved.players.P2.turnEndPinnedRemoved = true;
for (const scenario of [pinnedTurn(1, 1), alreadyRemoved, pinnedTurn(2)]) {
  const player = scenario.players.P2;
  player.deck = [card('magic-hand')];
  const guard = step(scenario, choose(scenario, 'guard'));
  const paid = step(guard, choose(guard, 'discard-card'));
  assert.equal(paid.players.P2.discard[0].cardId, 'pinned');
  assert.equal(paid.players.P2.removedDeck?.length, player.pinnedStacks === 2 ? 1 : 0);
  assert.equal(paid.players.P2.hand[0].cardId, 'magic-hand');
}

const retreatPin = pinnedTurn(1);
retreatPin.players.P2.hp = 3;
retreatPin.players.P2.position = { x: 2, y: 1 };
retreatPin.players.P1.position = { x: 3, y: 1 };
const escape = step(retreatPin, choose(retreatPin, 'dash'));
const fleeing = step(escape, choose(escape, 'discard-card'));
const safe = step(fleeing, choose(fleeing, 'move'));
assert.ok(distance(safe.players.P2.position, safe.players.P1.position) > 3, 'Spend the last eligible Pinned to escape a melee chase.');

const pipeGuard = createPipeTestState(false, 'shinobi', 'magician');
Object.assign(pipeGuard, { phase: 'active', activePlayerId: 'P2', turn: 5 });
pipeGuard.objects = pipeGuard.objects.filter(object => object.kind !== 'wooden-box');
Object.assign(pipeGuard.players.P1, { hp: 15, position: { x: 1, y: 7 }, hand: [card('block')] });
Object.assign(pipeGuard.players.P2, { hp: 11, position: { x: 2, y: 5 }, freeMoveUsed: true, perkUsed: true,
  actionsRemaining: 0, movementRemaining: 0, pinnedStacks: 1, manaPoints: 3,
  hand: [card('mana-blast'), card('snowball-effect'), card('mana-shield'), card('pinned'), card('spellblock')],
  deck: [card('magic-hand'), card('arcane-bolt')], discard: pins(3),
  spellEcho: [card('shizzle'), card('preparation'), null] });
const guardPlan = choose(pipeGuard, 'guard');
const privateVariant = structuredClone(pipeGuard);
privateVariant.players.P1.hand = [card('hello-there')];
privateVariant.players.P2.deck.reverse();
assert.deepEqual(choose(privateVariant, 'guard'), guardPlan, 'Guard cannot depend on a hidden defense or shuffled order.');
const guardDraw = step(pipeGuard, guardPlan);
const afterGuard = step(guardDraw, choose(guardDraw, 'discard-card'));
assert.equal(forcedStatusCount(afterGuard.players.P2, 'pinned'), 3, 'Pipe 523–532: preserve the automatic Removal through Guard.');
assert.ok(afterGuard.players.P2.hand.some(entry => entry.cardId === 'arcane-bolt'));
assert.equal(afterGuard.players.P2.removedDeck?.[0]?.instanceId, 'pinned');

// Pipe replay, client events 939–951. Logan has already spent his Action and MOV.
const portalTurn = createPipeTestState(false, 'fyrebanks', 'magician');
Object.assign(portalTurn, { phase: 'active', activePlayerId: 'P2', turn: 6 });
Object.assign(portalTurn.players.P1, { hp: 11, position: { x: 8, y: 0 },
  hand: [card('counterflame'), card('headache')], deck: [], discard: [card('pyrodash'), card('arch-beam')] });
Object.assign(portalTurn.players.P2, { hp: 9, position: { x: 5, y: 0 }, freeMoveUsed: true, perkUsed: true,
  actionsRemaining: 0, movementRemaining: 0, manaPoints: 0, manaMode: 'consume',
  hand: [card('portal'), card('magic-hand'), card('arcane-barrier'), card('snowball-effect'), card('grimoire-cleanse')],
  deck: [card('mana-blast'), card('mana-shield'), card('shizzle')], spellEcho: [card('preparation'), null, null] });
const portalGuard = step(portalTurn, choose(portalTurn, 'guard'));
const savedPortal = step(portalGuard, choose(portalGuard, 'discard-card'));
assert.ok(savedPortal.players.P2.hand.some(entry => entry.cardId === 'portal'), 'Keep the one-use teleport through Guard.');

const portalAttack = setup('portal', 'arcane-bolt');
Object.assign(portalAttack.players.P1, { hp: 1, position: { x: 7, y: 3 } });
Object.assign(portalAttack.players.P2, { actionsRemaining: 1, movementRemaining: 0, perkUsed: true });
const portalTarget = step(portalAttack, choose(portalAttack, 'play-free-action'));
const firingSquare = step(portalTarget, choose(portalTarget, 'portal-teleport'));
const closingBolt = choose(firingSquare, 'attack');
assert.ok(closingBolt.type === 'attack' && closingBolt.targetId === 'P1', 'Spend Portal when it opens an immediate winning attack.');

const mixedPins = pinnedTurn(2, 1);
mixedPins.players.P2.hand.push(card('arcane-bolt'), card('mana-shield'), card('mana-blast'));
mixedPins.players.P2.discard = [{ ...card('pinned'), instanceId: 'recycled' }];
mixedPins.players.P2.deck = [card('spellblock')];
const mixedGuard = step(mixedPins, { type: 'guard', playerId: 'P2' });
const afterMixed = step(mixedGuard, choose(mixedGuard, 'discard-card'));
assert.equal(afterMixed.players.P2.pinnedStacks, 1);
assert.equal(afterMixed.players.P2.removedDeck?.length, 1, 'One new and one old stack leave only one eligible for Removal.');
assert.equal(forcedStatusCount(afterMixed.players.P2, 'pinned'), 2);

const saturated = pinnedTurn(1);
saturated.phase = 'choosing-snowball-discard';
saturated.players.P2.manaMode = 'consume';
saturated.players.P2.hand.push(card('magic-hand'), card('snowball-effect'), card('spellblock'));
saturated.players.P2.deck = pins(5).slice(1);
const snowballPaid = step(saturated, choose(saturated, 'snowball-discard'));
assert.ok(snowballPaid.players.P2.hand.some(entry => entry.cardId === 'spellblock'));
const cleaned = step(snowballPaid, choose(snowballPaid, 'end-turn'));
assert.equal(forcedStatusCount(cleaned.players.P2, 'pinned'), 4, 'Save room for another Pinned after paying Snowball at the cap.');

const cleanse = pinnedTurn(0);
Object.assign(cleanse.players.P2, { hp: cleanse.players.P2.maxHp, actionsRemaining: 1,
  hand: [card('sweet-potato'), card('mana-shield')], discard: pins(3) });
const usingReward = step(cleanse, choose(cleanse, 'play-perk'));
const purified = step(usingReward, choose(usingReward, 'sweet-potato-choice'));
assert.equal(forcedStatusCount(purified.players.P2, 'pinned'), 0, 'Sweet Potato can clear Pinned outside the Hand.');

let manaChoice = setup();
manaChoice.phase = 'choosing-mana-mode';
manaChoice.pendingManaChoice = 'P2';
manaChoice.players.P2.manaPoints = 3;
manaChoice.players.P2.freeMoveUsed = false;
const generate = choose(manaChoice, 'mana-choice');
assert.ok(generate.type === 'mana-choice' && !generate.consume, 'Keep Mana without a payoff.');
manaChoice.players.P2.spellEcho = [card('arcane-missle'), null, null];
manaChoice.players.P1.hp = 2;
manaChoice.players.P1.position = { x: 6, y: 3 };
const consume = choose(manaChoice, 'mana-choice');
assert.ok(consume.type === 'mana-choice' && consume.consume, 'Consume for a lethal Missile.');
manaChoice = step(manaChoice, consume);
manaChoice = step(manaChoice, choose(manaChoice, 'use-echo-perk'));
manaChoice = step(manaChoice, choose(manaChoice, 'arcane-missle-target'));
assert.equal(manaChoice.winner, 'P2');

// The Trench versus Da Orkk, Round 17, client events 1742–1776. Shizzle
// spends the same Perk use that could finish the fight after Free Move.
let trenchFinish = createTrenchTestState(false, 'orkk', 'magician');
trenchFinish.phase = 'active';
trenchFinish.activePlayerId = 'P2';
trenchFinish.turn = 17;
trenchFinish.objects = trenchFinish.objects.filter(object => object.kind === 'wall-pillar');
trenchFinish.objects.push({ id: 'shield', name: 'Iron Shield', kind: 'orkk-shield', ownerId: 'P1', hp: 3, maxHp: 3,
  position: { x: 5, y: 2 }, heavy: true });
Object.assign(trenchFinish.players.P1, { position: { x: 1, y: 3 }, hp: 1, hand: [card('countaspell')], shieldEquipped: false });
Object.assign(trenchFinish.players.P2, { position: { x: 6, y: 2 }, hp: 1, freeMoveUsed: false, movementRemaining: 0,
  hand: ['counterspell', 'spellblock', 'magic-hand'].map(card), deck: [card('headache'), card('mana-shield')],
  spellEcho: [card('arcane-missle'), card('shizzle'), card('preparation')] });
const freeMoveToFinish = choose(trenchFinish, 'free-move');
const hiddenOrder = structuredClone(trenchFinish);
hiddenOrder.players.P2.deck.reverse();
assert.deepEqual(choose(hiddenOrder, 'free-move'), freeMoveToFinish, 'The finishing route works without seeing the next draw.');
trenchFinish = step(trenchFinish, freeMoveToFinish);
trenchFinish = step(trenchFinish, choose(trenchFinish, 'move'));
const finishPerk = choose(trenchFinish, 'use-echo-perk');
assert.ok(finishPerk.type === 'use-echo-perk' && finishPerk.position === 1);
trenchFinish = step(trenchFinish, finishPerk);
trenchFinish = step(trenchFinish, choose(trenchFinish, 'arcane-missle-target'));
assert.equal(trenchFinish.winner, 'P2');
assert.equal(trenchFinish.players.P2.hp, 1);

// Nagrand versus John Christ, Round 15, client events 1652–1671. Once the
// Missile is spent and only SpellBlock remains, move to finish the turn once.
let retreat = createHotseatTestState(false, 'john-christ', 2, 'magician');
retreat.phase = 'active';
retreat.activePlayerId = 'P2';
retreat.turn = 15;
retreat.objects = retreat.objects.filter(object => object.kind === 'wall-pillar');
Object.assign(retreat.players.P1, { position: { x: 5, y: 3 }, hp: 6, spiritForm: true, actionsRemaining: 0,
  hand: [card('judgement'), card('enforce')], deck: [card('blessed-prayer'), card('repent')],
  spellEcho: [card('inner-peace'), card('fear-the-justice'), card('mind-blast')] });
Object.assign(retreat.players.P2, { position: { x: 2, y: 1 }, hp: 1, actionsRemaining: 1, perkUsed: true,
  freeMoveUsed: true, movementRemaining: 3, manaMode: 'consume', hand: [card('spellblock')],
  deck: [card('mana-shield'), card('snowball-effect')], spellEcho: [card('arcane-missle'), card('shizzle'), card('preparation')] });
retreat = step(retreat, choose(retreat, 'move'));
assert.deepEqual(retreat.players.P2.position, { x: 4, y: 0 });
assert.ok(retreat.players.P2.movementRemaining > 0);
retreat = step(retreat, choose(retreat, 'guard'));
retreat = step(retreat, choose(retreat, 'discard-card'));
assert.equal(retreat.activePlayerId, 'P1');

// The Pipe versus Merylin, events 1270–1293. At the cap, post-combat Mana
// generation can mask a pointless payment into Decisive Block's cancellation.
for (const defend of [true, false]) {
  let barrage = setup('mana-barrage', 'blink');
  Object.assign(barrage.players.P1, { character: 'merylin', hand: [card('decisive-block')] });
  barrage.players.P2.manaPoints = 3;
  barrage = step(barrage, { type: 'attack', playerId: 'P2', cardInstanceId: 'mana-barrage', targetId: 'P1' });
  barrage = step(barrage, defend ? { type: 'defend', playerId: 'P1', cardInstanceId: 'decisive-block' }
    : { type: 'pass-defense', playerId: 'P1' });
  const decision = choose(barrage, 'mana-barrage-decision');
  assert.ok(decision.type === 'mana-barrage-decision');
  assert.equal(decision.use, !defend, 'Keep Mana against cancellation and spend it when the extra damage will land.');
  barrage = step(barrage, decision);
  barrage = step(barrage, { type: 'ack-combat', playerId: 'P1' });
  barrage = step(barrage, choose(barrage, 'ack-combat'));
  assert.equal(barrage.players.P2.manaPoints, 3);
}

// Test the two replies to Consume Mana Blast before checking the Round 15
// sequence from The Pipe versus Merylin, events 1511–1545.
function blastSetup(enemyCard?: CardTypeId) {
  const blast = setup('mana-blast', 'attack-3', 'blink');
  Object.assign(blast.players.P1, { character: 'shinobi', hp: 6, hand: enemyCard ? [card(enemyCard)] : [] });
  Object.assign(blast.players.P2, { manaMode: 'consume', manaPoints: 0, actionsRemaining: 1 });
  return blast;
}
let blast = blastSetup('attack-2');
const drain = choose(blast, 'attack');
assert.ok(drain.type === 'attack' && drain.cardInstanceId === 'mana-blast',
  'With the same Attack Value, Mana Blast threatens a refill or takes a card out of the rival’s hand.');
assert.deepEqual(choose(blastSetup('block'), 'attack'), drain, 'Mana Blast planning uses hidden hand size without reading its contents.');
blast = step(blast, drain);
blast = step(blast, { type: 'pass-defense', playerId: 'P1' });
blast = step(blast, { type: 'ack-combat', playerId: 'P1' });
blast = step(blast, choose(blast, 'ack-combat'));
assert.equal(blast.phase, 'mana-blast-offer');
const paid = step(blast, { type: 'mana-blast-discard', playerId: 'P1', cardInstanceId: 'attack-2' });
assert.equal(paid.players.P2.manaPoints, 0);
assert.equal(paid.players.P1.hand.length, 0);
const refused = step(blast, { type: 'mana-blast-refuse', playerId: 'P1' });
assert.equal(refused.players.P2.manaPoints, 3);
assert.ok(refused.players.P2.hand.some(card => card.cardId === 'blink'));

let refillAndMissile = blastSetup();
Object.assign(refillAndMissile.players.P1, { character: 'merylin', hp: 7, hand: [card('tactician'), card('frostmourne')] });
Object.assign(refillAndMissile.players.P2, { actionsRemaining: 2, spellEcho: [null, null, card('arcane-missle')] });
const opener = choose(refillAndMissile, 'attack');
assert.ok(opener.type === 'attack' && opener.cardInstanceId === 'mana-blast');
refillAndMissile = step(refillAndMissile, opener);
refillAndMissile = step(refillAndMissile, { type: 'defend', playerId: 'P1', cardInstanceId: 'tactician' });
refillAndMissile = step(refillAndMissile, { type: 'ack-combat', playerId: 'P1' });
refillAndMissile = step(refillAndMissile, choose(refillAndMissile, 'ack-combat'));
refillAndMissile = step(refillAndMissile, { type: 'mana-blast-refuse', playerId: 'P1' });
const hpBeforeMissile = refillAndMissile.players.P1.hp;
refillAndMissile = step(refillAndMissile, choose(refillAndMissile, 'use-echo-perk'));
refillAndMissile = step(refillAndMissile, choose(refillAndMissile, 'arcane-missle-target'));
assert.equal(refillAndMissile.players.P1.hp, hpBeforeMissile - 2);
assert.equal(refillAndMissile.players.P2.manaPoints, 3);

// Nagrand, round 2, client event 88. Both Boxes are reachable, and Shinobi
// is out of attack range. Snowball returns to Hand after each attack.
let charging = createHotseatTestState(true, 'magician', 2, 'shinobi');
charging.turn = 2;
charging.objects = [
  ...charging.objects.filter(object => object.kind !== 'wooden-box'),
  ...([['D8', 4, 7], ['E4', 5, 3], ['C4', 3, 3], ['B7', 2, 6], ['G7', 7, 6]] as const).map(([label, x, y]) => ({
    id: `mana-box-${label}`, kind: 'wooden-box' as const, name: 'Wooden Box', hp: 3, maxHp: 3,
    position: { x, y }, respawnEligible: true,
  })),
];
const loganHand: CardTypeId[] = ['arcane-barrier', 'snowball-effect', 'grimoire-cleanse', 'shizzle', 'mana-blast', 'spellblock'];
Object.assign(charging.players.P1, { position: { x: 4, y: 1 }, hp: 16, freeMoveUsed: true, movementRemaining: 2, manaPoints: 1,
  hand: loganHand.map(card), spellEcho: [card('preparation'), null, null], deck: [card('magic-hand'), card('arcane-bolt'), card('mana-shield')] });
Object.assign(charging.players.P2, { position: { x: 8, y: 4 }, hand: [card('block'), card('dance-through'), card('light-the-saber'), card('calmness')] });
const chargingStart = structuredClone(charging);
let inCleanseRange = step(charging, choose(charging, 'play-perk', 'P1'));
inCleanseRange = step(inCleanseRange, choose(inCleanseRange, 'shizzle-destination', 'P1'));
const grimoireAttack = choose(inCleanseRange, 'attack', 'P1');
assert.ok(grimoireAttack.type === 'attack' && grimoireAttack.cardInstanceId === 'grimoire-cleanse' && grimoireAttack.targetKind === 'player',
  'Shizzle can reach a worthwhile Grimoire Cleanse attack even when Logan starts out of range.');
charging.players.P2.position = { x: 8, y: 7 };
for (const mana of [2, 3]) {
  const charge = choose(charging, 'attack', 'P1');
  assert.ok(charge.type === 'attack' && charge.targetKind === 'object' && charge.cardInstanceId === 'snowball-effect');
  charging = step(charging, charge);
  assert.equal(charging.players.P1.manaPoints, mana);
  assert.ok(charging.players.P1.hand.some(entry => entry.instanceId === 'snowball-effect'));
}
assert.equal(charging.players.P1.actionsRemaining, 0);

chargingStart.players.P2.position = { x: 5, y: 1 };
chargingStart.players.P2.hp = 1;
chargingStart.players.P2.hand = [];
const finishRival = choose(chargingStart, 'attack', 'P1');
assert.ok(finishRival.type === 'attack' && finishRival.targetKind === 'player' && finishRival.targetId === 'P2',
  'Take a clear finishing shot when there is also a Box to charge Mana.');

// Nagrand versus Shinobi, client event 520. The Elephant makes the boxes
// attractive, but from D4 Logan can spend both Actions on ranged pressure.
let pressure = createHotseatTestState(true, 'shinobi', 2, 'magician') as GameStateWithQuestPhases & { simultaneousCombatStack: boolean };
pressure.activePlayerId = 'P2';
pressure.turn = 6;
pressure.simultaneousCombatStack = true;
pressure.objects = [
  ...pressure.objects.filter(object => object.kind !== 'wooden-box'),
  ...([['E4', 5, 3], ['D8', 4, 7], ['D5', 4, 4], ['E6', 5, 5], ['B2', 2, 1], ['G2', 7, 1]] as const)
    .map(([label, x, y]) => ({ id: `pressure-box-${label}`, kind: 'wooden-box' as const, name: 'Wooden Box', hp: 3, maxHp: 3, position: { x, y }, respawnEligible: true })),
];
pressure.questPhases = {
  actionDamageByPlayer: {}, usedQuestIds: ['provocateur', 'the-elephant'], lastQuestWinners: [],
  progression: {}, phaseReward: null, turnStartedOnHighGround: {},
  currentQuest: { id: 'the-elephant', announcedRound: 6, endsAfterRound: 9, progress: {}, winners: [] },
};
const pressureHand: CardTypeId[] = ['arcane-bolt', 'shizzle', 'vicious-mockery', 'counterspell', 'mana-blast'];
const pressureDeck: CardTypeId[] = ['snowball-effect', 'arcane-barrier', 'spellblock', 'mana-shield', 'grimoire-cleanse', 'pinned'];
Object.assign(pressure.players.P2, { position: { x: 4, y: 3 }, hp: 16, movementRemaining: 1, manaPoints: 3, freeMoveUsed: true,
  hand: pressureHand.map(card), deck: pressureDeck.map(card), spellEcho: [card('magic-hand'), card('preparation'), null] });
Object.assign(pressure.players.P1, { position: { x: 3, y: 1 }, hp: 19,
  hand: [card('block'), card('calmness'), card('flurry-defensive-strikes')], discard: [card('force-disarm'), card('dance-through')],
  deck: [card('double-jump'), card('light-the-saber'), card('cut-them-legs')],
  spellEcho: [card('force-pull'), card('force-throw'), card('higround-advantage')] });
const rangeWindow = structuredClone(pressure);
const openingBolt = choose(pressure, 'attack');
assert.ok(openingBolt.type === 'attack' && openingBolt.targetId === 'P1' && openingBolt.cardInstanceId === 'arcane-bolt');
const alternate = structuredClone(pressure);
alternate.players.P1.hand = [card('hello-there'), card('block'), card('light-the-saber')];
assert.deepEqual(choose(alternate, 'attack'), openingBolt, 'The attack plan does not depend on hidden defenses.');
pressure = step(pressure, openingBolt);
pressure = step(pressure, { type: 'defend', playerId: 'P1', cardInstanceId: 'block' });
const mockery = choose(pressure, 'combat-stack-choice');
assert.ok(mockery.type === 'combat-stack-choice' && mockery.cardInstanceId === 'vicious-mockery');
pressure = step(pressure, mockery);
pressure = step(pressure, { type: 'ack-combat', playerId: 'P1' });
pressure = step(pressure, choose(pressure, 'ack-combat'));
assert.equal(pressure.players.P2.matchStats?.attackDamage, 3, 'The boosted Arcane Bolt deals damage through Block.');
assert.equal(pressure.players.P2.actionsRemaining, 1);

// Client event 321. D1 is in reach from D4 only with the Consume range bonus.
rangeWindow.turn = 4;
rangeWindow.phase = 'choosing-mana-mode';
rangeWindow.pendingManaChoice = 'P2';
rangeWindow.questPhases!.currentQuest = { id: 'provocateur', announcedRound: 1, endsAfterRound: 5, progress: {}, winners: [] };
Object.assign(rangeWindow.players.P2, { movementRemaining: 0, freeMoveUsed: false, pinnedStacks: 1,
  hand: [card('arcane-bolt'), card('snowball-effect'), card('spellblock'), card('arcane-barrier'), card('pinned')],
  deck: [card('mana-blast'), card('magic-hand'), card('mana-shield'), card('shizzle')],
  discard: [card('grimoire-cleanse')], spellEcho: [card('preparation'), null, null] });
Object.assign(rangeWindow.players.P1, { position: { x: 4, y: 0 }, lightsaberBuff: true,
  discard: [card('force-pull'), card('light-the-saber'), card('dance-through'), card('double-jump')],
  deck: [card('cut-them-legs')], spellEcho: [card('force-throw'), card('higround-advantage'), null] });
const useRange = choose(rangeWindow, 'mana-choice');
assert.ok(useRange.type === 'mana-choice' && useRange.consume, 'Spend three Mana to open the two-attack lane at Range 3.');
const rangedShot = choose(step(rangeWindow, useRange), 'attack');
assert.ok(rangedShot.type === 'attack' && rangedShot.targetId === 'P1');

let shizzle = setup();
shizzle.players.P1.position = { x: 4, y: 3 };
shizzle.players.P1.hp = 1;
shizzle.players.P2.manaMode = 'consume';
shizzle.players.P2.spellEcho = [null, card('shizzle'), null];
shizzle = step(shizzle, choose(shizzle, 'use-echo-perk'));
for (let i = 0; i < 2; i++) {
  const move = choose(shizzle, 'move');
  assert.ok(move.type === 'move' && distance(shizzle.players.P2.position, move.to) === 1);
  shizzle = step(shizzle, move);
}
assert.equal(shizzle.players.P1.hp, 0, 'Shizzle routes through the enemy and finishes on an empty square.');

let blink = setup('blink', 'weak-feint');
blink.activePlayerId = 'P1';
blink.players.P1.position = { x: 4, y: 3 };
blink.players.P1.rageStacks = 5;
blink.players.P1.hand = [card('fistbolt')];
blink.players.P2.hp = 2;
blink = step(blink, { type: 'attack', playerId: 'P1', cardInstanceId: 'fistbolt', targetId: 'P2' });
blink = step(blink, choose(blink, 'defend'));
assert.equal(blink.phase, 'choosing-blink-discard');
assert.ok(!JSON.stringify(observeMerylinMatch(blink)).includes('fistbolt'), 'Blink payment must keep the incoming Attack hidden.');
blink = step(blink, choose(blink, 'blink-discard'));
assert.ok(!JSON.stringify(observeMerylinMatch(blink)).includes('fistbolt'), 'Blink aiming must keep the incoming Attack hidden.');
blink = step(blink, choose(blink, 'blink-teleport'));
blink = step(blink, { type: 'ack-combat', playerId: 'P1' });
blink = step(blink, choose(blink, 'ack-combat'));
assert.equal(blink.players.P2.hp, 2);

let lordaeron = createHotseatTestState(true, 'shinobi', 3, 'magician');
lordaeron.phase = 'active';
lordaeron.activePlayerId = 'P3';
lordaeron.objects = [];
lordaeron.elevations = {};
Object.assign(lordaeron.players.P1, { position: { x: 7, y: 1 }, hand: [] });
Object.assign(lordaeron.players.P2, { position: { x: 4, y: 9 }, hp: 2, hand: [] });
Object.assign(lordaeron.players.P3, { position: { x: 4, y: 10 }, freeMoveUsed: true, hand: [card('arcane-bolt')] });
const attack = choose(lordaeron, 'attack', 'P3');
assert.ok(attack.type === 'attack' && attack.targetId === 'P2');
lordaeron = step(lordaeron, attack);
lordaeron = step(lordaeron, { type: 'pass-defense', playerId: 'P2' });
assert.equal(nagrandDecisionPending(lordaeron, 'P1'), false, 'A spectator is not a combat participant.');
lordaeron = step(lordaeron, choose(lordaeron, 'ack-combat', 'P2'));
lordaeron = step(lordaeron, choose(lordaeron, 'ack-combat', 'P3'));
assert.equal(lordaeron.players.P2.hp, 0);
assert.equal(lordaeron.winner, null, 'Eliminating one rival leaves a live match.');
assert.ok(nagrandDecisionPending(lordaeron, 'P3'));

Object.assign(lordaeron.players.P1, { position: { x: 7, y: 10 }, hp: 2, hand: [] });
Object.assign(lordaeron.players.P3, { position: { x: 3, y: 10 }, actionsRemaining: 1, movementRemaining: 1,
  hand: [card('arcane-bolt')], deck: [], discard: [] });
lordaeron.appleObjects = [{ id: 'lordaeron-apple', kind: 'apple', position: { x: 4, y: 10 } }];
lordaeron = step(lordaeron, choose(lordaeron, 'move', 'P3'));
assert.equal(lordaeron.appleObjects.length, 0, 'Pick up the Apple on the way to a ranged attack.');
assert.equal(lordaeron.players.P3.movementRemaining, 1);
lordaeron = step(lordaeron, choose(lordaeron, 'move', 'P3'));
assert.ok(distance(lordaeron.players.P3.position, lordaeron.players.P1.position) <= 2);
step(lordaeron, choose(lordaeron, 'attack', 'P3'));

// The Pipe against Merylin, client events 596, 607, 977 and 1196.
const boxDecisions = JSON.parse(readFileSync(new URL('./logan-box-decisions-2026-12-12.fixture.json', import.meta.url), 'utf8')) as
  { event: number; recorded: GameCommand; observation: MerylinObservation }[];
for (const { event, recorded, observation } of boxDecisions) {
  const position = observation.state;
  const mana = position.players.P2.manaPoints;
  const boxAttack = step(position, recorded);
  const decision = chooseNagrandCommand(observation)?.command;
  assert.ok(decision);
  if (event === 1196) {
    assert.equal(boxAttack.players.P2.manaPoints, mana + 1);
    const playerAttack = decision.type === 'move' ? choose(step(position, decision), 'attack') : decision;
    assert.ok(playerAttack.type === 'attack' && playerAttack.targetKind === 'player', 'Use the action to attack a reachable opponent.');

    const outOfReach = structuredClone(position);
    outOfReach.players.P1.position = { x: 1, y: 7 };
    assert.deepEqual(choose(outOfReach, 'attack'), recorded, 'Charge Mana from the Box when the rival is out of reach.');
    continue;
  }

  assert.equal(mana, 3);
  assert.equal(boxAttack.players.P2.manaPoints, mana);
  assert.equal(boxAttack.players.P2.actionsRemaining, position.players.P2.actionsRemaining - 1);
  assert.ok(decision.type !== 'attack' || decision.targetKind !== 'object', 'Keep the Action when Snowball would only break a Box.');

  if (event === 596) {
    assert.ok(decision.type === 'attack' && decision.targetKind === 'player');
    assert.equal(step(position, decision).phase, 'defending');

    const magicHand = position.players.P2.hand.find(held => held.cardId === 'magic-hand');
    assert.ok(magicHand);
    let continued = step(position, { type: 'play-perk', playerId: 'P2', cardInstanceId: magicHand.instanceId, destination: 'direct' });
    continued = step(continued, choose(continued, 'magic-hand-target'));
    continued = step(continued, choose(continued, 'magic-hand-direction'));
    const followup = choose(continued, 'attack');
    assert.ok(followup.type === 'attack' && followup.targetKind === 'player');
    assert.equal(step(continued, followup).phase, 'defending');

    const elephant = structuredClone(position) as GameStateWithQuestPhases;
    elephant.questPhases!.currentQuest = { id: 'the-elephant', announcedRound: 6, endsAfterRound: 9, progress: {}, winners: [] };
    const questAttack = choose(elephant, 'attack');
    assert.ok(questAttack.type === 'attack' && questAttack.targetKind === 'object');
    assert.equal((step(elephant, questAttack) as GameStateWithQuestPhases).questPhases?.currentQuest?.progress.P2, 1);
  }

  if (event === 977) {
    let continued = step(position, choose(position, 'free-move'));
    assert.equal(continued.players.P2.actionsRemaining, 1);
    continued = step(continued, choose(continued, 'move'));
    assert.equal(cellLabel(continued.players.P2.position), 'H1');
    continued = step(continued, choose(continued, 'use-echo-perk'));
    continued = step(continued, choose(continued, 'shizzle-destination'));
    assert.equal(continued.players.P1.hp, position.players.P1.hp - 1);
  }
}

console.log('Logan bot checks passed: Pinned cleanup, Guard and Dash payments, Sweet Potato, Mana economy, Box decisions, ranged pressure, combat boosts, Consume range, finishing shots, Missile, Shizzle, private Blink and Lordaeron.');
