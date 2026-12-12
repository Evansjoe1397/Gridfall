import assert from 'node:assert/strict';
import fc from 'fast-check';
import { arenaForPlayerCount, LORDAERON_ARENA, nagrandQuarter, NAGRAND_ARENA, randomNagrandBoxSpawns, randomTrenchBoxSpawns, THE_TRENCH_ARENA } from '../shared/arenas.ts';
import { ACTION_QUEST_POOL, STARTING_DECKS, activeWrecknaPhylactery, applicableCombatCardInstanceIds, applyCommand as applyGameCommand, applyPinned, armDaWizPath, beginWrecknaPhylacteryChoice, canAttackTargetSquare, cardBaseValue, cardDefinition, cellLabel, createHotseatTestState, createInitialState as createGameInitialState, createLordaeronMultiplayerState, createMultiplayerState, createTrenchTestState, createWrecknaTomb, dealDamage, determineTimedMatchWinner, distance, drawCards, effectiveMoveRange, hasLineOfSight, hasReplicaPlacementLineOfSight, isCardRevealedToOpponents, isForbiddenSlideAscent, kykDirectionAllowed, markCharacterMoved, movementCost, movementPath, orkkActionEventForCommand, perkUseEventForCommand, perkUseEventForTransition, phaseCardCandidates, removeCard, resolveMultiplayerCombatStack, revealCardToOpponent, shieldRecallEnemyCount, spectreReplica, spectreReplicas, wizardActionEventForCommand, type CardTypeId, type LordaeronGameState } from '../shared/game.ts';
import { grantMerylinSummon } from '../shared/game.ts';
import { addForcedStatusCard, forcedStatusCount } from '../shared/game.ts';

// Most historical rule checks focus on the final resolved card state. Preserve
// their concise form while production now holds after-combat effects until both
// acknowledgements. Timing-specific checks below use applyGameCommand directly.
const applyCommand = (source: any, command: any): any => {
  const result = applyGameCommand(source, command);
  const reveal = result.ok && (command.type === 'defend' || command.type === 'pass-defense') ? result.state.combatReveal : null;
  if (!reveal?.deferredAfterCombatState) return result;
  const resolved = JSON.parse(reveal.deferredAfterCombatState);
  resolved.combatReveal = reveal;
  return { ok: true, state: resolved };
};

const perkLabelState = createGameInitialState();
perkLabelState.players.P1.hand = [
  { instanceId: 'label-leveled', cardId: 'echo-pulse' },
  { instanceId: 'label-portal', cardId: 'portal' },
];
perkLabelState.players.P1.spellEcho = [null, { instanceId: 'label-echo', cardId: 'echo-pulse' }, null];
assert.deepEqual(perkUseEventForCommand(perkLabelState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'label-leveled', destination: 'direct' }), { playerId: 'P1', cardId: 'echo-pulse', name: 'Echo Pulse', level: 1 }, 'A directly used leveled Perk announces level 1.');
assert.deepEqual(perkUseEventForCommand(perkLabelState, { type: 'use-echo-perk', playerId: 'P1', position: 2 }), { playerId: 'P1', cardId: 'echo-pulse', name: 'Echo Pulse', level: 2 }, 'A Spell Echo Perk announces its occupied level.');
assert.deepEqual(perkUseEventForCommand(perkLabelState, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'label-portal' }), { playerId: 'P1', cardId: 'portal', name: 'Portal' }, 'Portal announces without a level suffix.');
assert.deepEqual(perkUseEventForCommand(perkLabelState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'label-leveled', destination: 'echo' }), { playerId: 'P1', cardId: 'echo-pulse', name: 'Echo Pulse', level: 1 }, 'Placing a Perk into Spell Echo announces the level 1 effects that are used immediately.');

const delayedPerkLabelState = structuredClone(perkLabelState);
delayedPerkLabelState.objects = [];
delayedPerkLabelState.players.P1.position = { x: 2, y: 2 };
delayedPerkLabelState.players.P2.position = { x: 3, y: 2 };
delayedPerkLabelState.players.P1.spellEcho = [{ instanceId: 'label-firebolt', cardId: 'firebolt' }, null, null];
const beginDelayedPerk = { type: 'use-echo-perk', playerId: 'P1', position: 1 } as const;
const delayedPerkStarted = applyGameCommand(delayedPerkLabelState, beginDelayedPerk);
assert.equal(delayedPerkStarted.ok, true);
if (delayedPerkStarted.ok) {
  assert.equal(perkUseEventForTransition(delayedPerkLabelState, beginDelayedPerk, delayedPerkStarted.state), null, 'Selecting a targeted Spell Echo Perk does not announce it yet.');
  const cancelDelayedPerk = { type: 'cancel-targeting', playerId: 'P1' } as const;
  const delayedPerkCancelled = applyGameCommand(delayedPerkStarted.state, cancelDelayedPerk);
  assert.equal(delayedPerkCancelled.ok, true);
  if (delayedPerkCancelled.ok) {
    assert.equal(perkUseEventForTransition(delayedPerkStarted.state, cancelDelayedPerk, delayedPerkCancelled.state), null, 'Cancelling a selected Perk with Escape never announces it.');
  }
}

const resolvedPerkLabelState = structuredClone(delayedPerkLabelState);
const resolvedPerkStarted = applyGameCommand(resolvedPerkLabelState, beginDelayedPerk);
assert.equal(resolvedPerkStarted.ok, true);
if (resolvedPerkStarted.ok) {
  assert.equal(perkUseEventForTransition(resolvedPerkLabelState, beginDelayedPerk, resolvedPerkStarted.state), null);
  const resolveDelayedPerk = { type: 'fireball-target', playerId: 'P1', targetId: 'P2', targetKind: 'player' } as const;
  const delayedPerkResolved = applyGameCommand(resolvedPerkStarted.state, resolveDelayedPerk);
  assert.equal(delayedPerkResolved.ok, true);
  if (delayedPerkResolved.ok) {
    assert.deepEqual(perkUseEventForTransition(resolvedPerkStarted.state, resolveDelayedPerk, delayedPerkResolved.state), { playerId: 'P1', cardId: 'firebolt', name: 'Firebolt' }, 'A targeted Spell Echo Perk announces when its target is confirmed and the Perk resolves.');
  }
}

const noCombatAcknowledgement = createGameInitialState();
assert.equal(applyGameCommand(noCombatAcknowledgement, { type: 'ack-combat', playerId: 'P1', combatExpiresAt: 123 }).ok, true, 'A delayed acknowledgement is idempotent after its combat result has already closed.');

const nonStackingExhaustState = createGameInitialState();
nonStackingExhaustState.phase = 'active'; nonStackingExhaustState.activePlayerId = 'P1'; nonStackingExhaustState.objects = []; nonStackingExhaustState.elevations = {};
nonStackingExhaustState.players.P1.position = { x: 2, y: 2 }; nonStackingExhaustState.players.P2.position = { x: 3, y: 2 };
nonStackingExhaustState.players.P1.hand = [{ instanceId: 'non-stacking-exhaust-attack', cardId: 'attack-3' }, { instanceId: 'non-stacking-exhaust-1', cardId: 'exhaust' }, { instanceId: 'non-stacking-exhaust-2', cardId: 'exhaust' }, { instanceId: 'non-stacking-exhaust-3', cardId: 'exhaust' }];
const nonStackingExhaustAttack = applyGameCommand(nonStackingExhaustState, { type: 'attack', playerId: 'P1', cardInstanceId: 'non-stacking-exhaust-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(nonStackingExhaustAttack.ok, true);
if (nonStackingExhaustAttack.ok) {
  assert.equal(nonStackingExhaustAttack.state.pendingAttack?.attackValue, 2, 'Multiple Exhaust Cards in Hand apply only one passive -1 Attack Value penalty.');
  assert.deepEqual(nonStackingExhaustAttack.state.pendingAttack?.attackModifiers?.filter((modifier) => modifier.source.includes('Exhaust')), [{ value: -1, source: 'one or more Exhaust Cards in Hand' }]);
}

const nonStackingExhaustDefenseState = createGameInitialState() as any;
nonStackingExhaustDefenseState.phase = 'active'; nonStackingExhaustDefenseState.activePlayerId = 'P1'; nonStackingExhaustDefenseState.objects = []; nonStackingExhaustDefenseState.elevations = {}; nonStackingExhaustDefenseState.simultaneousCombatStack = true;
nonStackingExhaustDefenseState.players.P1.position = { x: 2, y: 2 }; nonStackingExhaustDefenseState.players.P2.position = { x: 3, y: 2 };
nonStackingExhaustDefenseState.players.P1.hand = [{ instanceId: 'non-stacking-defense-attack', cardId: 'attack-2' }];
nonStackingExhaustDefenseState.players.P2.hand = [{ instanceId: 'non-stacking-defense-block', cardId: 'block' }, { instanceId: 'non-stacking-defense-exhaust-1', cardId: 'exhaust' }, { instanceId: 'non-stacking-defense-exhaust-2', cardId: 'exhaust' }];
const nonStackingDefenseAttack = applyGameCommand(nonStackingExhaustDefenseState, { type: 'attack', playerId: 'P1', cardInstanceId: 'non-stacking-defense-attack', targetId: 'P2', targetKind: 'player' });
const nonStackingDefense = nonStackingDefenseAttack.ok ? applyGameCommand(nonStackingDefenseAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'non-stacking-defense-block' }) : nonStackingDefenseAttack;
assert.equal(nonStackingDefense.ok, true);
if (nonStackingDefense.ok) {
  assert.equal(nonStackingDefense.state.combatReveal?.defendTotal, 1, 'Multiple Exhaust Cards in Hand apply only one passive -1 Defend Value penalty.');
  assert.deepEqual(applicableCombatCardInstanceIds(nonStackingDefense.state, 'P2'), ['non-stacking-defense-exhaust-1', 'non-stacking-defense-exhaust-2'], 'Either Exhaust remains available to attach while the resolved Defend Value is positive.');
}

const arcaneBarrierPushState = createGameInitialState('shinobi-vs-magician');
arcaneBarrierPushState.objects = [];
arcaneBarrierPushState.players.P1.position = { x: 2, y: 2 };
arcaneBarrierPushState.players.P2.position = { x: 3, y: 2 };
arcaneBarrierPushState.players.P1.hand = [{ instanceId: 'barrier-attack', cardId: 'attack-2' }];
arcaneBarrierPushState.players.P2.hand = [{ instanceId: 'barrier-defense', cardId: 'arcane-barrier' }];
const arcaneBarrierAttack = applyGameCommand(arcaneBarrierPushState, { type: 'attack', playerId: 'P1', cardInstanceId: 'barrier-attack', targetId: 'P2' });
assert.equal(arcaneBarrierAttack.ok, true);
if (arcaneBarrierAttack.ok) {
  const arcaneBarrierDefense = applyGameCommand(arcaneBarrierAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'barrier-defense' });
  assert.equal(arcaneBarrierDefense.ok, true);
  if (arcaneBarrierDefense.ok) {
    assert.deepEqual(arcaneBarrierDefense.state.players.P1.position, { x: 2, y: 2 }, 'Arcane Barrier waits for combat acknowledgement before moving the attacker.');
    const staleCombatAck = applyGameCommand(arcaneBarrierDefense.state, { type: 'ack-combat', playerId: 'P1', combatExpiresAt: arcaneBarrierDefense.state.combatReveal!.expiresAt - 1 });
    assert.equal(staleCombatAck.ok, true);
    if (staleCombatAck.ok) assert.deepEqual(staleCombatAck.state.combatReveal?.acknowledged, [], 'An acknowledgement token from an older combat cannot acknowledge the current result.');
    const firstAck = applyGameCommand(arcaneBarrierDefense.state, { type: 'ack-combat', playerId: 'P1' });
    assert.equal(firstAck.ok, true);
    if (firstAck.ok) {
      assert.deepEqual(firstAck.state.combatReveal?.acknowledged, ['P1'], 'Each player records an independent combat acknowledgement.');
      assert.deepEqual(firstAck.state.players.P1.position, { x: 2, y: 2 }, 'One acknowledgement does not apply deferred after-combat effects.');
      const duplicateAck = applyGameCommand(firstAck.state, { type: 'ack-combat', playerId: 'P1' });
      assert.equal(duplicateAck.ok, true);
      if (duplicateAck.ok) assert.deepEqual(duplicateAck.state.combatReveal?.acknowledged, ['P1'], 'One player cannot confirm combat twice for both players.');
      const secondAck = applyGameCommand(firstAck.state, { type: 'ack-combat', playerId: 'P2' });
      assert.equal(secondAck.ok, true);
      if (secondAck.ok) {
        assert.deepEqual(secondAck.state.players.P1.position, { x: 1, y: 2 }, 'Arcane Barrier pushes the adjacent attacker directly away from Logan after both acknowledgements.');
        assert.equal(secondAck.state.players.P1.visualMovementCause, 'enemy-ability', 'Arcane Barrier marks its forced movement so imported characters do not play walking animations.');
        assert.deepEqual(secondAck.state.objectPushAnimations.find((event) => event.arcaneBarrier)?.arcaneBarrier?.defenderPosition, { x: 3, y: 2 }, 'Arcane Barrier carries its ward effect through combat acknowledgement.');
      }
    }
  }
}

const blockedBarrierState = createGameInitialState('shinobi-vs-magician');
blockedBarrierState.objects = [];
blockedBarrierState.players.P1.position = { x: 1, y: 2 };
blockedBarrierState.players.P2.position = { x: 2, y: 2 };
blockedBarrierState.players.P1.hand = [{ instanceId: 'blocked-barrier-attack', cardId: 'attack-2' }];
blockedBarrierState.players.P2.hand = [{ instanceId: 'blocked-barrier-defense', cardId: 'arcane-barrier' }];
const blockedBarrierAttackerHp = blockedBarrierState.players.P1.hp;
const blockedBarrierAttack = applyGameCommand(blockedBarrierState, { type: 'attack', playerId: 'P1', cardInstanceId: 'blocked-barrier-attack', targetId: 'P2' });
assert.equal(blockedBarrierAttack.ok, true);
if (blockedBarrierAttack.ok) {
  const blockedBarrierDefense = applyGameCommand(blockedBarrierAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'blocked-barrier-defense' });
  assert.equal(blockedBarrierDefense.ok, true);
  if (blockedBarrierDefense.ok) {
    const firstAck = applyGameCommand(blockedBarrierDefense.state, { type: 'ack-combat', playerId: 'P1' });
    const secondAck = firstAck.ok ? applyGameCommand(firstAck.state, { type: 'ack-combat', playerId: 'P2' }) : firstAck;
    assert.equal(secondAck.ok, true);
    if (secondAck.ok) {
      assert.deepEqual(secondAck.state.players.P1.position, { x: 1, y: 2 }, 'A board edge blocks Arcane Barrier movement.');
      assert.equal(secondAck.state.players.P1.hp, blockedBarrierAttackerHp - 1, 'Arcane Barrier deals 1 Damage when the attacker cannot be pushed.');
      assert.equal(secondAck.state.objectPushAnimations.find((event) => event.arcaneBarrier)?.collided, true, 'A blocked Arcane Barrier still emits its impact effect.');
    }
  }
}

const createInitialState = () => {
  const state = createGameInitialState('shinobi-vs-orkk');
  state.objects = state.objects.filter((object) => object.kind !== 'wooden-box');
  return state;
};
const assertRandomNagrandBoxLayout = (labels: string[]) => {
  const locations = NAGRAND_ARENA.boxSpawnLocations!;
  assert.equal(labels.length, 4, 'Nagrand spawns exactly four randomized Wooden Boxes.');
  assert.equal(new Set(labels).size, 4, 'Nagrand Box spawn Squares are unique.');
  assert.deepEqual(labels.map(nagrandQuarter).sort(), [1, 2, 3, 4], 'Nagrand spawns exactly one Box in each arena quarter.');
  assert.equal(labels.filter((label) => locations.highground.includes(label)).length, 1, 'Nagrand spawns one Box on regular High Ground.');
  assert.equal(labels.filter((label) => locations.highgroundProtected.includes(label)).length, 1, 'Nagrand spawns one Box on Protected High Ground.');
  assert.equal(labels.filter((label) => locations.lowground.includes(label)).length, 2, 'Nagrand spawns two Boxes on the selected Low Ground Squares.');
};
const assertNagrandBoxLayout = (labels: string[]) => {
  assert.equal(labels.length, 6, 'Nagrand spawns two fixed and four randomized Wooden Boxes.');
  assert.equal(labels.filter((label) => label === 'E1').length, 1, 'Nagrand keeps its fixed E1 Box.');
  assert.equal(labels.filter((label) => label === 'D8').length, 1, 'Nagrand keeps its fixed D8 Box.');
  assertRandomNagrandBoxLayout(labels.filter((label) => !NAGRAND_ARENA.boxes.includes(label)));
};
for (let sample = 0; sample < 100; sample++) assertRandomNagrandBoxLayout(randomNagrandBoxSpawns());
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'rabbit-run')?.durationRounds, 5);
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'rabbit-run')?.reward, 'Portal Card');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'provocateur')?.durationRounds, 5);
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'provocateur')?.reward, 'Vicious Mockery +2');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'capture-the-flag')?.reward, 'The Banner');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'capture-the-flag')?.name, 'The Conqueror');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'capture-the-flag')?.durationRounds, 5);
assert.equal(ACTION_QUEST_POOL.every((quest) => quest.durationRounds <= 5), true, 'Every Action Quest lasts no longer than 5 Rounds so the next Quest can begin at the Round 6 phase boundary.');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'tank-junior')?.durationRounds, 4);
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'tank-junior')?.reward, 'Mythril Helmet');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'the-elephant')?.durationRounds, 4);
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'the-elephant')?.reward, 'Boomerang');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'the-gambler')?.durationRounds, 3);
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'the-gambler')?.reward, 'Monarch Flush');
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'the-spy')?.durationRounds, 4);
assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'the-spy')?.reward, 'Feint');

const occupiedBaseOnQuestStart = createGameInitialState() as any;
occupiedBaseOnQuestStart.objects = [];
occupiedBaseOnQuestStart.turn = 5;
occupiedBaseOnQuestStart.players.P1.position = { x: 8, y: 3 };
occupiedBaseOnQuestStart.players.P1.hand = [];
occupiedBaseOnQuestStart.players.P2.hand = [];
occupiedBaseOnQuestStart.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['damage-contest'], currentQuest: { id: 'damage-contest', announcedRound: 1, endsAfterRound: 5, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null };
const availableQuestIds = ACTION_QUEST_POOL.filter((quest) => quest.id !== 'damage-contest').map((quest) => quest.id);
const captureQuestIndex = availableQuestIds.indexOf('capture-the-flag');
const originalRandom = Math.random;
let announcedConqueror: any;
try {
  Math.random = () => (captureQuestIndex + 0.5) / availableQuestIds.length;
  const firstEnd = applyCommand(occupiedBaseOnQuestStart, { type: 'end-turn', playerId: 'P1' });
  assert.equal(firstEnd.ok, true);
  if (!firstEnd.ok) throw new Error(firstEnd.error);
  announcedConqueror = applyCommand(firstEnd.state, { type: 'end-turn', playerId: 'P2' });
} finally {
  Math.random = originalRandom;
}
assert.equal(announcedConqueror.ok, true);
if (announcedConqueror.ok) {
  const flags = announcedConqueror.state.questPhases.captureTheFlag.flags;
  assert.equal(announcedConqueror.state.questPhases.currentQuest.id, 'capture-the-flag', 'The Conqueror starts at the phase boundary.');
  assert.equal(flags.find((flag: any) => flag.ownerId === 'P2').carrierId, 'P1', 'A player already occupying an enemy Base square grabs its Flag when The Conqueror starts.');
}

const captureFlagState = createGameInitialState() as any;
captureFlagState.activePlayerId = 'P1';
captureFlagState.players.P1.position = { x: 7, y: 3 };
captureFlagState.players.P1.movementRemaining = 1;
captureFlagState.objects = [];
captureFlagState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['capture-the-flag'], currentQuest: { id: 'capture-the-flag', announcedRound: 1, endsAfterRound: 5, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: { flags: [
  { id: 'capture-flag-P1', ownerId: 'P1', homeSquares: [{ x: 1, y: 3 }, { x: 1, y: 4 }], homeAnchor: { x: 1, y: 3.5 }, status: 'home', carrierId: null, droppedAt: null, grabbedFromHome: false },
  { id: 'capture-flag-P2', ownerId: 'P2', homeSquares: [{ x: 8, y: 3 }, { x: 8, y: 4 }], homeAnchor: { x: 8, y: 3.5 }, status: 'home', carrierId: null, droppedAt: null, grabbedFromHome: false },
] } };
const capturedFlag = applyCommand(captureFlagState, { type: 'move', playerId: 'P1', to: { x: 8, y: 3 } });
assert.equal(capturedFlag.ok, true);
if (capturedFlag.ok) {
  const flags = (capturedFlag.state as any).questPhases.captureTheFlag.flags;
  assert.equal(flags.find((flag: any) => flag.ownerId === 'P2').carrierId, 'P1', 'Occupying either enemy Base Square grabs that Base Flag.');
  assert.equal(flags.find((flag: any) => flag.ownerId === 'P2').grabbedFromHome, true, 'A Base Flag records that its one home pickup was spent.');
  assert.equal(flags.find((flag: any) => flag.ownerId === 'P1').status, 'home', 'The other Base Flag remains independently available.');
  capturedFlag.state.players.P1.position = { x: 1, y: 3 };
  capturedFlag.state.players.P1.hand = [];
  const endedCarrierTurn = applyCommand(capturedFlag.state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(endedCarrierTurn.ok, true);
  if (endedCarrierTurn.ok) {
    assert.equal(endedCarrierTurn.state.players.P1.hand.some((card) => card.cardId === 'banner'), false, 'The Conqueror does not resolve when the carrier merely ends a turn on their Base.');
    endedCarrierTurn.state.players.P2.hand = [];
    const deliveredFlag = applyCommand(endedCarrierTurn.state, { type: 'end-turn', playerId: 'P2' });
    assert.equal(deliveredFlag.ok, true);
    if (!deliveredFlag.ok) throw new Error(deliveredFlag.error);
    const banner = deliveredFlag.state.players.P1.hand.find((card) => card.cardId === 'banner');
    assert.equal(banner?.revealedToOpponent, true, 'The Banner reward is public information.');
    assert.equal(effectiveMoveRange(deliveredFlag.state.players.P1), deliveredFlag.state.players.P1.moveRange + 1, 'The Banner grants +1 MOV while in Hand.');
  }
}

const reciprocalCaptureState = createGameInitialState() as any;
reciprocalCaptureState.activePlayerId = 'P1'; reciprocalCaptureState.roundFirstPlayerId = 'P1'; reciprocalCaptureState.objects = [];
reciprocalCaptureState.players.P1.position = { x: 1, y: 3 }; reciprocalCaptureState.players.P1.hand = [];
reciprocalCaptureState.players.P2.position = { x: 8, y: 3 }; reciprocalCaptureState.players.P2.hand = [];
reciprocalCaptureState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['capture-the-flag'], currentQuest: { id: 'capture-the-flag', announcedRound: 1, endsAfterRound: 5, winners: [], progress: { P1: 1, P2: 1 } }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: { flags: [
  { id: 'capture-flag-P1', ownerId: 'P1', homeSquares: [{ x: 1, y: 3 }, { x: 1, y: 4 }], homeAnchor: { x: 1, y: 3.5 }, status: 'carried', carrierId: 'P2', droppedAt: null, grabbedFromHome: true },
  { id: 'capture-flag-P2', ownerId: 'P2', homeSquares: [{ x: 8, y: 3 }, { x: 8, y: 4 }], homeAnchor: { x: 8, y: 3.5 }, status: 'carried', carrierId: 'P1', droppedAt: null, grabbedFromHome: true },
] } };
const reciprocalCapture = applyCommand(reciprocalCaptureState, { type: 'end-turn', playerId: 'P1' });
assert.equal(reciprocalCapture.ok, true);
if (reciprocalCapture.ok) {
  assert.deepEqual((reciprocalCapture.state as any).questPhases.lastQuestWinners.sort(), ['P1', 'P2'], 'Reciprocal enemy Flag carriers on their own Bases draw The Conqueror at the turn-start check.');
  for (const player of Object.values(reciprocalCapture.state.players)) {
    const drawBanner = player.hand.find((card) => card.cardId === 'banner-draw');
    assert.equal(drawBanner?.revealedToOpponent, true, 'Each tied Player receives a revealed Draw version of The Banner.');
    assert.equal(effectiveMoveRange(player), player.moveRange + 1, 'The Draw Banner grants +1 MOV while held.');
  }
}

const automaticBannerDiscardState = createGameInitialState() as any;
automaticBannerDiscardState.players.P1.hand = [
  { instanceId: 'automatic-banner', cardId: 'banner', revealedToOpponent: true },
  { instanceId: 'kept-attack', cardId: 'attack-2' },
  { instanceId: 'kept-defend', cardId: 'defend-1' },
  { instanceId: 'kept-perk', cardId: 'light-the-saber' },
  { instanceId: 'kept-card-four', cardId: 'attack-3' },
  { instanceId: 'kept-card-five', cardId: 'block' },
];
const automaticBannerDiscard = applyCommand(automaticBannerDiscardState, { type: 'end-turn', playerId: 'P1' });
assert.equal(automaticBannerDiscard.ok, true);
if (automaticBannerDiscard.ok) {
  assert.equal(automaticBannerDiscard.state.players.P1.hand.some((card) => card.cardId === 'banner'), false, 'The winner Banner is automatically discarded when hand-limit discarding is requested.');
  assert.equal(automaticBannerDiscard.state.players.P1.discard.some((card) => card.cardId === 'banner'), false, 'An automatically discarded Banner is Removed instead of entering Discard.');
}

const droppedFlagState = createGameInitialState() as any;
droppedFlagState.objects = [];
droppedFlagState.questPhases = JSON.parse(JSON.stringify(captureFlagState.questPhases));
droppedFlagState.questPhases.captureTheFlag.flags[1].status = 'carried';
droppedFlagState.questPhases.captureTheFlag.flags[1].carrierId = 'P1';
droppedFlagState.questPhases.captureTheFlag.flags[1].grabbedFromHome = true;
droppedFlagState.players.P1.position = { x: 4, y: 2 };
dealDamage(droppedFlagState, droppedFlagState.players.P1, droppedFlagState.players.P1.hp, false, 'P2', 'attack');
assert.deepEqual(droppedFlagState.questPhases.captureTheFlag.flags[1].droppedAt, { x: 4, y: 2 }, 'A defeated carrier drops the enemy Flag on the exact death Square.');
assert.equal(droppedFlagState.questPhases.captureTheFlag.flags[1].status, 'dropped');
droppedFlagState.phase = 'active';
droppedFlagState.winner = null;
droppedFlagState.activePlayerId = 'P2';
droppedFlagState.players.P2.position = { x: 3, y: 2 };
droppedFlagState.players.P2.movementRemaining = 1;
const recoveredDroppedFlag = applyCommand(droppedFlagState, { type: 'move', playerId: 'P2', to: { x: 4, y: 2 } });
assert.equal(recoveredDroppedFlag.ok, true);
if (recoveredDroppedFlag.ok) assert.equal((recoveredDroppedFlag.state as any).questPhases.captureTheFlag.flags[1].carrierId, 'P2', 'Another character grabs a dropped Flag by occupying its exact Square.');

const bannerCombatState = createGameInitialState();
bannerCombatState.players.P1.position = { x: 2, y: 1 };
bannerCombatState.players.P2.position = { x: 3, y: 1 };
bannerCombatState.players.P1.hand = [
  { instanceId: 'banner-combat-attack', cardId: 'attack-2' },
  { instanceId: 'banner-combat-reward', cardId: 'banner', revealedToOpponent: true },
];
const bannerAttack = applyCommand(bannerCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'banner-combat-attack', targetId: 'P2' });
assert.equal(bannerAttack.ok, true);
if (bannerAttack.ok) {
  assert.equal(bannerAttack.state.pendingAttack?.attackValue, 3, 'The Banner applies +1 to Combat.');
  assert.equal(bannerAttack.state.players.P1.hand.some((card) => card.cardId === 'banner'), false, 'The Banner is Removed after applying its Combat bonus.');
  assert.equal(bannerAttack.state.players.P1.discard.some((card) => card.cardId === 'banner'), false, 'Removed Banner does not enter the Discard Deck.');
}

const highgroundQuest = createInitialState() as any;
highgroundQuest.players.P1.position = { x: 4, y: 3 };
highgroundQuest.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['provocateur'], currentQuest: { id: 'provocateur', announcedRound: 1, endsAfterRound: 5, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: { P1: true } };
highgroundQuest.players.P1.hand = [];
const highgroundEnd = applyCommand(highgroundQuest, { type: 'end-turn', playerId: 'P1' });
assert.equal(highgroundEnd.ok, true);
if (highgroundEnd.ok) assert.equal((highgroundEnd.state as any).questPhases.currentQuest.progress.P1, 1, 'Provocateur counts a turn only when it starts and ends on High Ground.');

const spyQuestState = createInitialState() as any;
spyQuestState.objects = [];
spyQuestState.players.P1.position = { x: 8, y: 3 };
spyQuestState.players.P1.hand = [];
spyQuestState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-spy'], currentQuest: { id: 'the-spy', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {} };
const spyEnemyBaseEnd = applyCommand(spyQuestState, { type: 'end-turn', playerId: 'P1' });
assert.equal(spyEnemyBaseEnd.ok, true);
if (spyEnemyBaseEnd.ok) assert.equal((spyEnemyBaseEnd.state as any).questPhases.currentQuest.progress.P1, 1, 'The Spy counts only when a Player finishes their turn on an enemy Base Square.');

const spyOwnBaseState = createInitialState() as any;
spyOwnBaseState.objects = [];
spyOwnBaseState.players.P1.position = { x: 1, y: 3 };
spyOwnBaseState.players.P1.hand = [];
spyOwnBaseState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-spy'], currentQuest: { id: 'the-spy', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {} };
const spyOwnBaseEnd = applyCommand(spyOwnBaseState, { type: 'end-turn', playerId: 'P1' });
assert.equal(spyOwnBaseEnd.ok, true);
if (spyOwnBaseEnd.ok) assert.equal((spyOwnBaseEnd.state as any).questPhases.currentQuest.progress.P1 ?? 0, 0, 'Ending on the Player\'s own Base does not count for The Spy.');

const provocateurDrawState = createInitialState() as any;
provocateurDrawState.turn = 5; provocateurDrawState.activePlayerId = 'P2'; provocateurDrawState.roundFirstPlayerId = 'P1'; provocateurDrawState.players.P2.hand = [];
provocateurDrawState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['provocateur'], currentQuest: { id: 'provocateur', announcedRound: 1, endsAfterRound: 5, winners: [], progress: { P1: 3, P2: 3 } }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {} };
const provocateurDraw = applyCommand(provocateurDrawState, { type: 'end-turn', playerId: 'P2' });
assert.equal(provocateurDraw.ok, true);
if (provocateurDraw.ok) {
  for (const player of Object.values(provocateurDraw.state.players)) {
    const reward = player.hand.find((card) => card.cardId === 'vicious-mockery-1');
    assert.equal(reward?.revealedToOpponent, true, 'Every tied Provocateur Player receives a revealed Vicious Mockery +1.');
  }
}

assert.equal(ACTION_QUEST_POOL.find((quest) => quest.id === 'hot-potato')?.durationRounds, 4, 'The Hot Potato lasts 4 Rounds.');
const potatoPickupState = createInitialState() as any;
potatoPickupState.objects = [];
potatoPickupState.players.P1.position = { x: 3, y: 3 };
potatoPickupState.players.P1.movementRemaining = 1;
potatoPickupState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['hot-potato'], currentQuest: { id: 'hot-potato', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null, hotPotato: { anchor: { x: 4.5, y: 3.5 }, carrierId: null }, objectEffectsThisTurn: {}, objectRespawns: [] };
const potatoPickup = applyCommand(potatoPickupState, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
assert.equal(potatoPickup.ok, true);
if (potatoPickup.ok) {
  assert.equal((potatoPickup.state as any).questPhases.hotPotato.carrierId, 'P1', 'Walking onto a Square around the central grid line collects the Potato.');
  assert.equal(potatoPickup.state.players.P1.hand.some((card) => card.cardId === 'hot-potato'), true);
}

const potatoCombatState = createInitialState() as any;
potatoCombatState.objects = [];
potatoCombatState.players.P1.position = { x: 2, y: 2 };
potatoCombatState.players.P2.position = { x: 3, y: 2 };
potatoCombatState.players.P1.hand = [{ instanceId: 'potato-attack', cardId: 'attack-3' }];
potatoCombatState.players.P2.hand = [{ instanceId: 'held-potato', cardId: 'hot-potato', revealedToOpponent: true }];
potatoCombatState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['hot-potato'], currentQuest: { id: 'hot-potato', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null, hotPotato: { anchor: { x: 4.5, y: 3.5 }, carrierId: 'P2' }, objectEffectsThisTurn: {}, objectRespawns: [] };
const potatoAttack = applyCommand(potatoCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'potato-attack', targetId: 'P2' });
const potatoWin = potatoAttack.ok ? applyCommand(potatoAttack.state, { type: 'pass-defense', playerId: 'P2' }) : potatoAttack;
assert.equal(potatoWin.ok, true);
if (potatoWin.ok) {
  assert.equal((potatoWin.state as any).questPhases.hotPotato.carrierId, 'P1', 'A successful Attack steals the Hot Potato.');
  assert.equal(potatoWin.state.players.P1.hand.some((card) => card.cardId === 'hot-potato'), true);
  assert.equal(potatoWin.state.players.P2.hand.some((card) => card.cardId === 'hot-potato'), false);
}

const potatoEndState = createInitialState() as any;
potatoEndState.players.P1.hand = [{ instanceId: 'end-potato', cardId: 'hot-potato' }, { instanceId: 'potato-payment', cardId: 'attack-2' }];
potatoEndState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['hot-potato'], currentQuest: { id: 'hot-potato', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null, hotPotato: { anchor: { x: 4.5, y: 3.5 }, carrierId: 'P1' }, objectEffectsThisTurn: {}, objectRespawns: [] };
const potatoEnd = applyCommand(potatoEndState, { type: 'end-turn', playerId: 'P1' });
assert.equal(potatoEnd.ok, true);
if (potatoEnd.ok) {
  assert.equal(potatoEnd.state.phase as string, 'choosing-hot-potato-discard');
  const paidPotato = applyCommand(potatoEnd.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'potato-payment' });
  assert.equal(paidPotato.ok, true);
  if (paidPotato.ok) assert.equal(paidPotato.state.players.P1.hand.some((card) => card.cardId === 'hot-potato'), true, 'The mandatory discard does not remove Hot Potato.');
}

const potatoRespawnState = structuredClone(potatoEndState);
potatoRespawnState.players.P1.hand = [{ instanceId: 'lonely-potato', cardId: 'hot-potato' }];
const potatoRespawn = applyCommand(potatoRespawnState, { type: 'end-turn', playerId: 'P1' });
assert.equal(potatoRespawn.ok, true);
if (potatoRespawn.ok) {
  assert.equal(potatoRespawn.state.players.P1.hand.some((card) => card.cardId === 'hot-potato'), false);
  assert.equal((potatoRespawn.state as any).questPhases.hotPotato.carrierId, null, 'An unpayable Potato returns to the central grid.');
}

const potatoRewardState = createHotseatTestState(true, 'shinobi', 2, 'orkk') as any;
potatoRewardState.turn = 4; potatoRewardState.activePlayerId = 'P2'; potatoRewardState.roundFirstPlayerId = 'P1'; potatoRewardState.players.P2.hand = [];
potatoRewardState.players.P1.hand.push({ instanceId: 'winning-potato', cardId: 'hot-potato', revealedToOpponent: true });
potatoRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['hot-potato'], currentQuest: { id: 'hot-potato', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null, hotPotato: { anchor: { x: 4.5, y: 3.5 }, carrierId: 'P1' }, objectEffectsThisTurn: {}, objectRespawns: [] };
const potatoReward = applyCommand(potatoRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(potatoReward.ok, true);
if (potatoReward.ok) {
  assert.deepEqual((potatoReward.state as any).questPhases.lastQuestWinners, ['P1']);
  assert.equal(potatoReward.state.players.P1.hand.some((card) => card.cardId === 'hot-potato'), false, 'The Quest Winner loses Hot Potato immediately.');
  assert.equal(potatoReward.state.players.P1.hand.some((card) => card.cardId === 'sweet-potato'), true, 'The Quest Winner receives Sweet Potato in Hand.');
}

const sweetPotatoState = createInitialState();
sweetPotatoState.players.P1.hp = 15;
sweetPotatoState.players.P1.perkUsed = true;
sweetPotatoState.players.P1.hand = [{ instanceId: 'sweet-reward', cardId: 'sweet-potato' }];
sweetPotatoState.players.P1.deck = [{ instanceId: 'sweet-headache', cardId: 'headache' }, { instanceId: 'sweet-exhaust', cardId: 'exhaust' }, { instanceId: 'sweet-safe', cardId: 'attack-2' }];
const sweetPlayed = applyCommand(sweetPotatoState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'sweet-reward', destination: 'direct' });
assert.equal(sweetPlayed.ok, true);
if (sweetPlayed.ok) {
  assert.equal(sweetPlayed.state.players.P1.perkUsed, true, 'Sweet Potato is an Action Card and does not consume or require the Perk use.');
  assert.equal(sweetPlayed.state.players.P1.actionsRemaining, 1);
  assert.equal(sweetPlayed.state.phase as string, 'choosing-sweet-potato');
  const sweetCancelled = applyCommand(sweetPlayed.state, { type: 'sweet-potato-choice', playerId: 'P1', choice: 'cancel' });
  assert.equal(sweetCancelled.ok, true);
  if (sweetCancelled.ok) {
    assert.equal(sweetCancelled.state.phase as string, 'active', 'Cancelling the Sweet Potato choice returns to the active phase.');
    assert.equal(sweetCancelled.state.players.P1.actionsRemaining, 2, 'Cancelling Sweet Potato refunds its Action.');
    assert.equal(sweetCancelled.state.players.P1.hand.some((card) => card.instanceId === 'sweet-reward'), true, 'Cancelling Sweet Potato returns the same Card to Hand.');
  }
  const sweetCleanse = applyCommand(sweetPlayed.state, { type: 'sweet-potato-choice', playerId: 'P1', choice: 'cleanse' });
  assert.equal(sweetCleanse.ok, true);
  if (sweetCleanse.ok) assert.deepEqual(sweetCleanse.state.players.P1.deck.map((card) => card.cardId), ['attack-2'], 'Sweet Potato Removes every negative Status Card from Deck.');
}

const mockeryCombat = createInitialState();
mockeryCombat.players.P1.position = { x: 2, y: 3 }; mockeryCombat.players.P2.position = { x: 3, y: 3 };
mockeryCombat.players.P1.hand = [{ instanceId: 'mockery-attack', cardId: 'attack-2' }, { instanceId: 'combat-mockery', cardId: 'vicious-mockery' }];
mockeryCombat.players.P2.hand = [{ instanceId: 'mockery-defense', cardId: 'defend-1' }];
const mockeryAttack = applyCommand(mockeryCombat, { type: 'attack', playerId: 'P1', cardInstanceId: 'mockery-attack', targetId: 'P2' });
assert.equal(mockeryAttack.ok, true);
const mockeryDefend = mockeryAttack.ok ? applyCommand(mockeryAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'mockery-defense' }) : mockeryAttack;
assert.equal(mockeryDefend.ok, true);
if (mockeryDefend.ok) {
  assert.equal(mockeryDefend.state.phase, 'choosing-vicious-mockery');
  const useMockery = applyCommand(mockeryDefend.state, { type: 'vicious-mockery-decision', playerId: 'P1', use: true });
  assert.equal(useMockery.ok, true);
  if (useMockery.ok) {
    assert.equal(useMockery.state.players.P2.hp, 22, 'Vicious Mockery adds +2 ATT before combat damage is resolved.');
    assert.equal([...useMockery.state.players.P1.hand, ...useMockery.state.players.P1.deck, ...useMockery.state.players.P1.discard].some((card) => card.cardId === 'vicious-mockery'), false, 'Used Vicious Mockery is Removed from the game.');
  }
}

const drawMockeryCombat = createInitialState();
drawMockeryCombat.players.P1.position = { x: 2, y: 3 }; drawMockeryCombat.players.P2.position = { x: 3, y: 3 };
drawMockeryCombat.players.P1.hand = [{ instanceId: 'draw-mockery-attack', cardId: 'attack-2' }, { instanceId: 'draw-combat-mockery', cardId: 'vicious-mockery-1' }];
drawMockeryCombat.players.P2.hand = [{ instanceId: 'draw-mockery-defense', cardId: 'defend-1' }];
const drawMockeryAttack = applyCommand(drawMockeryCombat, { type: 'attack', playerId: 'P1', cardInstanceId: 'draw-mockery-attack', targetId: 'P2' });
const drawMockeryDefend = drawMockeryAttack.ok ? applyCommand(drawMockeryAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'draw-mockery-defense' }) : drawMockeryAttack;
assert.equal(drawMockeryDefend.ok, true);
if (drawMockeryDefend.ok) {
  const useDrawMockery = applyCommand(drawMockeryDefend.state, { type: 'vicious-mockery-decision', playerId: 'P1', use: true });
  assert.equal(useDrawMockery.ok, true);
  if (useDrawMockery.ok) assert.equal(useDrawMockery.state.players.P2.hp, 23, 'Vicious Mockery +1 adds exactly +1 ATT before combat damage resolves.');
}

const portalReward = createInitialState();
portalReward.players.P1.hand = [{ instanceId: 'reward-portal', cardId: 'portal' }];
const playPortal = applyCommand(portalReward, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'reward-portal' });
assert.equal(playPortal.ok, true);
if (playPortal.ok) {
  assert.equal(playPortal.state.players.P1.actionsRemaining, 2, 'Portal consumes no Action.');
  assert.equal(playPortal.state.players.P1.perkUsed, false, 'Portal does not consume the once-per-turn Perk use.');
  const usePortal = applyCommand(playPortal.state, { type: 'portal-teleport', playerId: 'P1', to: { x: 3, y: 3 } });
  assert.equal(usePortal.ok, true);
  if (usePortal.ok) {
    assert.deepEqual(usePortal.state.players.P1.position, { x: 3, y: 3 });
    assert.equal([...usePortal.state.players.P1.hand, ...usePortal.state.players.P1.deck, ...usePortal.state.players.P1.discard].some((card) => card.cardId === 'portal'), false, 'Portal is Removed from the game after use.');
  }
}

const portalPerkReward = createInitialState();
portalPerkReward.players.P1.hand = [{ instanceId: 'reward-portal-perk', cardId: 'portal-perk' }];
const playPortalPerk = applyCommand(portalPerkReward, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'reward-portal-perk', destination: 'direct' });
assert.equal(playPortalPerk.ok, true, 'The Draw Reward version of Portal is used as a Perk.');
if (playPortalPerk.ok) {
  assert.equal(playPortalPerk.state.players.P1.actionsRemaining, 1, 'Perk Portal spends 1 Action.');
  assert.equal(playPortalPerk.state.players.P1.perkUsed, true, 'Perk Portal consumes the once-per-turn Perk use.');
  const usePortalPerk = applyCommand(playPortalPerk.state, { type: 'portal-teleport', playerId: 'P1', to: { x: 3, y: 3 } });
  assert.equal(usePortalPerk.ok, true);
  if (usePortalPerk.ok) assert.equal(usePortalPerk.state.players.P1.discard.some((card) => card.cardId === 'portal-perk'), true, 'Directly used Perk Portal remains in Discard like a normal Perk.');
}

const discardedPortalState = createInitialState();
discardedPortalState.players.P1.freeMoveUsed = true;
discardedPortalState.players.P1.hand = [{ instanceId: 'discarded-portal', cardId: 'portal' }];
discardedPortalState.players.P1.deck = [{ instanceId: 'guard-draw-after-portal', cardId: 'attack-2' }];
const portalGuard = applyGameCommand(discardedPortalState, { type: 'guard', playerId: 'P1' });
assert.equal(portalGuard.ok, true);
if (portalGuard.ok) {
  const portalDiscarded = applyGameCommand(portalGuard.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'discarded-portal' });
  assert.equal(portalDiscarded.ok, true);
  if (portalDiscarded.ok) assert.equal([...portalDiscarded.state.players.P1.hand, ...portalDiscarded.state.players.P1.deck, ...portalDiscarded.state.players.P1.discard].some((card) => card.cardId === 'portal'), false, 'Portal is Removed from the game when Discarded.');
}

const impossibleGuardDiscardState = createInitialState();
impossibleGuardDiscardState.players.P1.freeMoveUsed = true;
impossibleGuardDiscardState.players.P1.hand = [{ instanceId: 'guard-headache-held', cardId: 'headache' }];
impossibleGuardDiscardState.players.P1.deck = [{ instanceId: 'guard-headache-drawn', cardId: 'headache' }];
const impossibleGuard = applyGameCommand(impossibleGuardDiscardState, { type: 'guard', playerId: 'P1' });
assert.equal(impossibleGuard.ok, true);
if (impossibleGuard.ok) {
  assert.equal(impossibleGuard.state.players.P1.hand.filter((card) => card.cardId === 'headache').length, 2, 'Guard completes its draw before checking whether the required discard is possible.');
  assert.equal(impossibleGuard.state.players.P1.hp, 0, 'A Player who cannot satisfy Guard\'s mandatory discard loses automatically.');
  assert.equal(impossibleGuard.state.phase, 'finished');
  assert.equal(impossibleGuard.state.winner, 'P2');
}

const impossibleOverstackState = createInitialState();
impossibleOverstackState.players.P1.hand = Array.from({ length: 6 }, (_, index) => ({ instanceId: `overstack-headache-${index}`, cardId: 'headache' as const }));
const impossibleOverstack = applyGameCommand(impossibleOverstackState, { type: 'end-turn', playerId: 'P1' });
assert.equal(impossibleOverstack.ok, true);
if (impossibleOverstack.ok) {
  assert.equal(impossibleOverstack.state.players.P1.hp, 0, 'A Player who cannot satisfy mandatory overstacking discards loses automatically.');
  assert.equal(impossibleOverstack.state.phase, 'finished');
  assert.equal(impossibleOverstack.state.winner, 'P2');
}

const blockedPortalState = createInitialState() as any;
blockedPortalState.phase = 'choosing-portal-target'; blockedPortalState.portal = { casterId: 'P1', undo: null };
blockedPortalState.players.P1.position = { x: 1, y: 1 }; blockedPortalState.players.P2.position = { x: 8, y: 7 };
blockedPortalState.objects = [{ id: 'portal-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 1 } }];
assert.equal(applyCommand(blockedPortalState, { type: 'portal-teleport', playerId: 'P1', to: { x: 3, y: 1 } }).ok, false, 'Portal cannot land on a Square hidden behind a Wall Object.');

const ordinaryObjectPortalState = structuredClone(blockedPortalState);
ordinaryObjectPortalState.objects[0] = { id: 'portal-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 1 } };
assert.equal(applyCommand(ordinaryObjectPortalState, { type: 'portal-teleport', playerId: 'P1', to: { x: 3, y: 1 } }).ok, true, 'Ordinary Objects do not block visibility for Teleport abilities.');

const blockedPreparationState = createInitialState() as any;
blockedPreparationState.phase = 'choosing-preparation-teleport'; blockedPreparationState.preparation = { casterId: 'P1', consume: true, undo: null };
blockedPreparationState.players.P1.position = { x: 1, y: 1 }; blockedPreparationState.players.P2.position = { x: 8, y: 7 };
blockedPreparationState.objects = [{ id: 'preparation-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 1 } }, { id: 'hidden-preparation-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 1 } }];
assert.equal(applyCommand(blockedPreparationState, { type: 'preparation-teleport', playerId: 'P1', objectId: 'hidden-preparation-box' }).ok, false, 'Preparation cannot swap with an Object outside the caster\'s current visibility.');

const shieldPreparationState = createInitialState() as any;
shieldPreparationState.phase = 'choosing-preparation-teleport'; shieldPreparationState.preparation = { casterId: 'P1', consume: true, undo: null };
shieldPreparationState.players.P1.position = { x: 1, y: 1 }; shieldPreparationState.players.P2.position = { x: 8, y: 7 };
shieldPreparationState.objects = [{ id: 'preparation-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 3, y: 1 } }];
const swappedShield = applyCommand(shieldPreparationState, { type: 'preparation-teleport', playerId: 'P1', objectId: 'preparation-shield' });
assert.equal(swappedShield.ok, true, 'Preparation Consume can target Da Orkk\'s unequipped Shield.');
if (swappedShield.ok) {
  assert.deepEqual(swappedShield.state.players.P1.position, { x: 3, y: 1 });
  assert.deepEqual(swappedShield.state.objects.find((object) => object.id === 'preparation-shield')?.position, { x: 1, y: 1 });
  assert.equal(swappedShield.state.objectPushAnimations.some((event) => event.objectId === 'preparation-shield' && event.teleport && cellLabel(event.from) === 'C2' && cellLabel(event.to) === 'A2'), true, 'Preparation emits a dual-square teleport animation event.');
}

const arcaneBoltConsumeState = createHotseatTestState(true, 'magician', 2, 'dummy');
arcaneBoltConsumeState.objects = [];
arcaneBoltConsumeState.players.P1.position = { x: 2, y: 2 };
arcaneBoltConsumeState.players.P2.position = { x: 3, y: 2 };
arcaneBoltConsumeState.players.P1.manaMode = 'consume';
arcaneBoltConsumeState.players.P1.movementRemaining = 0;
arcaneBoltConsumeState.players.P1.hand = [{ instanceId: 'consume-arcane-bolt', cardId: 'arcane-bolt' }];
const consumedArcaneBolt = applyCommand(arcaneBoltConsumeState, { type: 'attack', playerId: 'P1', cardInstanceId: 'consume-arcane-bolt', targetId: 'P2' });
assert.equal(consumedArcaneBolt.ok, true);
if (consumedArcaneBolt.ok) {
  assert.equal(consumedArcaneBolt.state.pendingAttack?.attackerUsedManaConsume, true, 'Combat summaries retain that Logan used Consume for this Attack Card.');
  assert.equal(consumedArcaneBolt.state.players.P1.movementRemaining, 0, 'Arcane Bolt Consume no longer grants MOV.');
  const resolvedConsumedArcaneBolt = applyCommand(consumedArcaneBolt.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(resolvedConsumedArcaneBolt.ok, true);
  if (resolvedConsumedArcaneBolt.ok) assert.equal(resolvedConsumedArcaneBolt.state.players.P1.arcaneBoltAttackBonus, 2, 'Arcane Bolt Consume upgrades its end-of-turn Attack bonus to +2 ATT.');
}
const rangedArcaneBoltState = structuredClone(arcaneBoltConsumeState);
rangedArcaneBoltState.players.P2.position = { x: 6, y: 2 };
assert.equal(applyCommand(rangedArcaneBoltState, { type: 'attack', playerId: 'P1', cardInstanceId: 'consume-arcane-bolt', targetId: 'P2' }).ok, false, 'Arcane Bolt Consume no longer grants Global Range.');

const manaBarrageConsumeState = createHotseatTestState(true, 'magician', 2, 'dummy');
manaBarrageConsumeState.objects = [];
manaBarrageConsumeState.players.P1.position = { x: 2, y: 2 };
manaBarrageConsumeState.players.P2.position = { x: 3, y: 2 };
manaBarrageConsumeState.players.P1.manaMode = 'consume';
manaBarrageConsumeState.players.P1.hand = [{ instanceId: 'consume-mana-barrage', cardId: 'mana-barrage' }];
manaBarrageConsumeState.players.P2.hand = [];
const consumedManaBarrageAttack = applyCommand(manaBarrageConsumeState, { type: 'attack', playerId: 'P1', cardInstanceId: 'consume-mana-barrage', targetId: 'P2' });
assert.equal(consumedManaBarrageAttack.ok, true);
if (consumedManaBarrageAttack.ok) {
  assert.equal(consumedManaBarrageAttack.state.pendingAttack?.attackValue, 3, 'Mana Barrage Consume retains the printed Attack Value.');
  assert.deepEqual(consumedManaBarrageAttack.state.pendingAttack?.attackModifiers?.find((modifier) => modifier.kind === 'extra-damage'), {
    value: 2,
    source: 'Mana Barrage Consume',
    kind: 'extra-damage',
    timing: 'after combat',
  }, 'Mana Barrage Consume exposes its guaranteed after-combat Damage as an Attack Value source without adding it to Attack Value.');
  const consumedManaBarrage = applyCommand(consumedManaBarrageAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(consumedManaBarrage.ok, true);
  if (consumedManaBarrage.ok) {
    assert.equal(consumedManaBarrage.state.players.P2.hp, 15, 'Mana Barrage Consume deals 3 Attack Damage plus 2 guaranteed after-combat Damage.');
    assert.equal(consumedManaBarrage.state.combatReveal?.attackModifiers?.some((modifier) => modifier.kind === 'extra-damage' && modifier.value === 2 && modifier.timing === 'after combat'), true, 'The combat resolution retains the Mana Barrage Consume Damage source.');
    assert.equal(consumedManaBarrage.state.players.P2.hand.some((card) => card.cardId === 'exhaust'), false, 'Mana Barrage Consume no longer adds Exhaust.');
  }
}

const manaBarrageChoiceState = createHotseatTestState(true, 'magician', 2, 'dummy');
manaBarrageChoiceState.objects = [];
manaBarrageChoiceState.players.P1.position = { x: 2, y: 2 };
manaBarrageChoiceState.players.P2.position = { x: 3, y: 2 };
manaBarrageChoiceState.players.P1.manaPoints = 2;
manaBarrageChoiceState.players.P1.hand = [{ instanceId: 'choice-mana-barrage', cardId: 'mana-barrage' }];
manaBarrageChoiceState.players.P2.hand = [];
const manaBarrageChoiceAttack = applyCommand(manaBarrageChoiceState, { type: 'attack', playerId: 'P1', cardInstanceId: 'choice-mana-barrage', targetId: 'P2' });
assert.equal(manaBarrageChoiceAttack.ok, true);
if (manaBarrageChoiceAttack.ok) {
  const manaBarrageChoice = applyGameCommand(manaBarrageChoiceAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(manaBarrageChoice.ok, true);
  if (manaBarrageChoice.ok) {
    assert.equal(manaBarrageChoice.state.phase, 'choosing-mana-barrage');
    const spentMana = applyCommand(manaBarrageChoice.state, { type: 'mana-barrage-decision', playerId: 'P1', use: true });
    assert.equal(spentMana.ok, true);
    if (spentMana.ok) {
      assert.equal(spentMana.state.players.P1.manaPoints, 1, 'Mana Barrage immediately spends exactly 1 Mana during combat.');
      const resolvedManaBarrage = JSON.parse(spentMana.state.combatReveal!.deferredAfterCombatState!);
      assert.equal(resolvedManaBarrage.players.P1.manaPoints, 2, 'Normal spell resolution generates 1 Mana after the spent Mana Barrage resolves.');
      assert.equal(resolvedManaBarrage.players.P2.hp, 16, 'Mana Barrage deals its printed 3 combat Damage plus exactly 1 Mana-powered Damage.');
    }
  }
}

const grimoireConsumeState = createHotseatTestState(true, 'magician', 2, 'dummy');
grimoireConsumeState.objects = [];
grimoireConsumeState.players.P1.position = { x: 2, y: 2 };
grimoireConsumeState.players.P2.position = { x: 3, y: 2 };
grimoireConsumeState.players.P1.manaMode = 'consume';
grimoireConsumeState.players.P1.movementRemaining = 0;
grimoireConsumeState.players.P1.hand = [{ instanceId: 'consume-grimoire', cardId: 'grimoire-cleanse' }];
grimoireConsumeState.players.P2.hand = [{ instanceId: 'grimoire-drop-1', cardId: 'attack-2' }, { instanceId: 'grimoire-drop-2', cardId: 'defend-1' }];
const grimoireAttack = applyCommand(grimoireConsumeState, { type: 'attack', playerId: 'P1', cardInstanceId: 'consume-grimoire', targetId: 'P2' });
assert.equal(grimoireAttack.ok, true);
if (grimoireAttack.ok) {
  const grimoireWin = applyCommand(grimoireAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(grimoireWin.ok, true);
  if (grimoireWin.ok) {
    assert.equal(grimoireWin.state.phase, 'choosing-grimoire-discard', 'Winning with Grimoire Cleanse forces target discards.');
    const firstDiscard = applyCommand(grimoireWin.state, { type: 'grimoire-discard', playerId: 'P2', cardInstanceId: 'grimoire-drop-1' });
    assert.equal(firstDiscard.ok, true);
    if (firstDiscard.ok) {
      assert.equal(firstDiscard.state.players.P1.movementRemaining, 1, 'First Consume discard grants +1 MOV immediately.');
      const secondDiscard = applyCommand(firstDiscard.state, { type: 'grimoire-discard', playerId: 'P2', cardInstanceId: 'grimoire-drop-2' });
      assert.equal(secondDiscard.ok, true);
      if (secondDiscard.ok) assert.equal(secondDiscard.state.players.P1.movementRemaining, 2, 'Two discarded Cards grant +2 MOV in total.');
    }
  }
}

const losingGrimoireState = createHotseatTestState(true, 'magician', 2, 'dummy');
losingGrimoireState.objects = [];
losingGrimoireState.players.P1.position = { x: 2, y: 2 };
losingGrimoireState.players.P2.position = { x: 3, y: 2 };
losingGrimoireState.players.P1.hand = [{ instanceId: 'losing-grimoire', cardId: 'grimoire-cleanse' }];
losingGrimoireState.players.P2.hand = [{ instanceId: 'grimoire-counter', cardId: 'counterspell' }, { instanceId: 'safe-card-1', cardId: 'attack-2' }, { instanceId: 'safe-card-2', cardId: 'defend-1' }];
const losingGrimoireAttack = applyCommand(losingGrimoireState, { type: 'attack', playerId: 'P1', cardInstanceId: 'losing-grimoire', targetId: 'P2' });
assert.equal(losingGrimoireAttack.ok, true);
if (losingGrimoireAttack.ok) {
  const losingGrimoire = applyCommand(losingGrimoireAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'grimoire-counter' });
  assert.equal(losingGrimoire.ok, true);
  if (losingGrimoire.ok) {
    assert.notEqual(losingGrimoire.state.phase, 'choosing-grimoire-discard', 'Grimoire Cleanse does not force discards when it does not win combat.');
    assert.equal(losingGrimoire.state.players.P2.hand.length, 2);
  }
}

const blockedBlinkState = createInitialState() as any;
blockedBlinkState.phase = 'choosing-blink-teleport';
blockedBlinkState.players.P1.position = { x: 1, y: 1 }; blockedBlinkState.players.P2.position = { x: 8, y: 7 };
blockedBlinkState.objects = [{ id: 'blink-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 1 } }];
blockedBlinkState.pendingAttack = { attackerId: 'P2', defenderId: 'P1', cardId: 'attack-2', cardInstanceId: 'blink-test-attack', attackValue: 2, returnToHandAfterCombat: false };
assert.equal(applyCommand(blockedBlinkState, { type: 'blink-teleport', playerId: 'P1', to: { x: 3, y: 1 } }).ok, false, 'Blink cannot land outside the defender\'s current visibility.');

const fireballReward = createInitialState();
fireballReward.players.P1.perkUsed = true;
fireballReward.players.P1.hand = [{ instanceId: 'reward-fireball', cardId: 'fireball' }];
fireballReward.players.P2.position = { x: 3, y: 3 };
const playFireball = applyCommand(fireballReward, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'reward-fireball', destination: 'direct' });
assert.equal(playFireball.ok, true);
if (playFireball.ok) {
  assert.equal(playFireball.state.phase, 'choosing-fireball-target');
  assert.equal(playFireball.state.players.P1.perkUsed, true, 'Fireball is an Action Card and remains usable after a Perk.');
  assert.equal(playFireball.state.players.P1.actionsRemaining, 1, 'Fireball spends exactly 1 Action.');
  const hit = applyCommand(playFireball.state, { type: 'fireball-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(hit.ok, true);
  if (hit.ok) {
    assert.equal(hit.state.players.P2.hp, 22, 'Fireball deals 2 Damage.');
    assert.equal(hit.state.players.P2.hand.some((card) => card.cardId === 'burning' && card.sourcePlayerId === 'P1'), true, 'Fireball adds a revealed Burning Status Card to the target Hand.');
    assert.equal(hit.state.players.P1.matchStats?.perkDamage, 0, 'Fireball is an Action reward rather than Perk Damage.');
    assert.equal(hit.state.players.P1.matchStats?.totalDamage, 2, 'Total Damage includes Fireball Action damage.');
    assert.equal([...hit.state.players.P1.hand, ...hit.state.players.P1.deck, ...hit.state.players.P1.discard].some((card) => card.cardId === 'fireball'), false, 'Fireball is Removed rather than discarded after use.');
  }
}

const fireboltReward = createInitialState();
fireboltReward.players.P1.hand = [{ instanceId: 'reward-firebolt', cardId: 'firebolt' }];
fireboltReward.objects = [];
fireboltReward.players.P1.position = { x: 1, y: 1 };
fireboltReward.players.P2.position = { x: 4, y: 1 };
const playFirebolt = applyCommand(fireboltReward, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'reward-firebolt', destination: 'direct' });
assert.equal(playFirebolt.ok, true, 'Firebolt is used through the normal Perk action.');
if (playFirebolt.ok) {
  assert.equal(playFirebolt.state.players.P1.perkUsed, true, 'Firebolt consumes the once-per-turn Perk use.');
  const fireboltHit = applyCommand(playFirebolt.state, { type: 'fireball-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(fireboltHit.ok, true);
  if (fireboltHit.ok) {
    assert.equal(fireboltHit.state.players.P2.hp, 23, 'Firebolt deals 1 Damage at Range 3.');
    assert.equal(fireboltHit.state.players.P2.hand.some((card) => card.cardId === 'burning'), true, 'Firebolt applies Burning.');
    assert.equal(fireboltHit.state.players.P1.matchStats?.perkDamage, 1, 'Firebolt Damage counts as Perk Damage.');
  }
}

const lethalFireballState = createInitialState();
lethalFireballState.players.P1.hand = [{ instanceId: 'lethal-fireball', cardId: 'fireball' }];
lethalFireballState.players.P2.position = { x: 3, y: 3 };
lethalFireballState.players.P2.hp = 2;
const playLethalFireball = applyCommand(lethalFireballState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'lethal-fireball', destination: 'direct' });
assert.equal(playLethalFireball.ok, true);
if (playLethalFireball.ok) {
  const lethalHit = applyCommand(playLethalFireball.state, { type: 'fireball-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(lethalHit.ok, true);
  if (lethalHit.ok) {
    assert.equal(lethalHit.state.players.P2.hp, 0);
    assert.equal(lethalHit.state.phase, 'finished', 'Lethal Perk damage always opens the end-game state instead of returning to active play.');
    assert.equal(lethalHit.state.winner, 'P1', 'The Character dealing lethal Perk damage wins the match.');
  }
}

const freeForAllDeathState = createLordaeronMultiplayerState({ P1: 'shinobi', P2: 'orkk', P3: 'magician' });
freeForAllDeathState.phase = 'active'; freeForAllDeathState.activePlayerId = 'P1'; freeForAllDeathState.objects = []; freeForAllDeathState.elevations = {};
freeForAllDeathState.players.P1.position = { x: 2, y: 2 }; freeForAllDeathState.players.P2.position = { x: 3, y: 2 }; freeForAllDeathState.players.P3.position = { x: 8, y: 7 };
dealDamage(freeForAllDeathState, freeForAllDeathState.players.P2, freeForAllDeathState.players.P2.hp, false, 'P1', 'attack');
assert.equal(freeForAllDeathState.phase, 'active', 'A three-player Free For All continues after the first Character is defeated.');
assert.equal(freeForAllDeathState.winner, null, 'The first Free For All defeat does not select a winner.');
assert.equal(freeForAllDeathState.players.P2.defeatedAnnounced, true, 'A defeated Character enters the persistent death state.');
assert.deepEqual(movementPath(freeForAllDeathState, freeForAllDeathState.players.P1, { x: 3, y: 2 }), [{ x: 3, y: 2 }], 'A living Character can move onto the Square occupied by a defeated model.');
freeForAllDeathState.players.P1.hand = [{ instanceId: 'corpse-portal', cardId: 'portal' }];
const corpsePortal = applyGameCommand(freeForAllDeathState, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'corpse-portal' });
const corpsePortalLanding = corpsePortal.ok ? applyGameCommand(corpsePortal.state, { type: 'portal-teleport', playerId: 'P1', to: { x: 3, y: 2 } }) : corpsePortal;
assert.equal(corpsePortalLanding.ok, true, 'Teleport movement may end on a defeated Character model.');
if (corpsePortalLanding.ok) {
  dealDamage(corpsePortalLanding.state, corpsePortalLanding.state.players.P3, corpsePortalLanding.state.players.P3.hp, false, 'P1', 'attack');
  assert.equal(corpsePortalLanding.state.phase, 'finished', 'The Free For All ends when only one living Character remains.');
  assert.equal(corpsePortalLanding.state.winner, 'P1');
}

const burningTurnEnd = createInitialState();
burningTurnEnd.players.P1.hand = [];
burningTurnEnd.players.P2.hand = [{ instanceId: 'burning-turn-end', cardId: 'burning', revealedToOpponent: true, sourcePlayerId: 'P1' }];
const beginBurningHolderTurn = applyCommand(burningTurnEnd, { type: 'end-turn', playerId: 'P1' });
assert.equal(beginBurningHolderTurn.ok, true);
if (beginBurningHolderTurn.ok) {
  assert.equal(beginBurningHolderTurn.state.players.P2.hp, 24, 'Burning no longer deals Damage at the beginning of its holder\'s turn.');
  const finishBurningHolderTurn = applyCommand(beginBurningHolderTurn.state, { type: 'end-turn', playerId: 'P2' });
  assert.equal(finishBurningHolderTurn.ok, true);
  if (finishBurningHolderTurn.ok) {
    assert.equal(finishBurningHolderTurn.state.players.P2.hp, 23, 'Burning deals 1 Damage at the end of its holder\'s turn.');
    assert.equal(finishBurningHolderTurn.state.players.P2.hand.some((card) => card.cardId === 'burning'), true, 'End-turn Burning Damage does not Remove the Status.');
  }
}

const burningDashState = createInitialState();
burningDashState.objects = [];
burningDashState.players.P1.position = { x: 2, y: 2 };
burningDashState.players.P2.position = { x: 8, y: 7 };
burningDashState.players.P1.freeMoveUsed = true;
burningDashState.players.P1.movementRemaining = 0;
burningDashState.players.P1.hand = [
  { instanceId: 'burning-dash-status', cardId: 'burning', revealedToOpponent: true, sourcePlayerId: 'P2' },
  { instanceId: 'burning-dash-cost', cardId: 'attack-2' },
];
const burningDashHpBefore = burningDashState.players.P1.hp;
const chooseBurningDash = applyCommand(burningDashState, { type: 'dash', playerId: 'P1' });
assert.equal(chooseBurningDash.ok, true);
if (chooseBurningDash.ok) {
  assert.equal(chooseBurningDash.state.players.P1.hp, burningDashHpBefore - 1, 'Burning Dash deals its 1 Damage before Burning is Removed and random movement begins.');
  assert.equal(chooseBurningDash.state.players.P1.hand.some((card) => card.cardId === 'burning'), false, 'Clicking Dash immediately Removes Burning without an additional discard.');
  assert.equal(chooseBurningDash.state.players.P1.hand.some((card) => card.instanceId === 'burning-dash-cost'), true, 'Burning replaces the normal additional Card discard cost.');
  assert.equal(chooseBurningDash.state.players.P1.visualMovement?.path.length, 2, 'Burning spends the complete Dash movement as random legal adjacent steps.');
  assert.equal(chooseBurningDash.state.activePlayerId, 'P2', 'The automatically resolved Burning Dash remains a Finishing Move and ends the turn.');
}

const tiedDamageQuest = createInitialState() as any;
tiedDamageQuest.turn = 3; tiedDamageQuest.activePlayerId = 'P2'; tiedDamageQuest.roundFirstPlayerId = 'P1'; tiedDamageQuest.players.P2.hand = [];
tiedDamageQuest.questPhases = { actionDamageByPlayer: { P1: 5, P2: 5 }, usedQuestIds: ['damage-contest'], currentQuest: { id: 'damage-contest', announcedRound: 1, endsAfterRound: 3, winners: [], progress: { P1: 5, P2: 5 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveTie = applyCommand(tiedDamageQuest, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveTie.ok, true);
if (resolveTie.ok) {
  assert.deepEqual((resolveTie.state as any).questPhases.lastQuestWinners.sort(), ['P1', 'P2']);
  assert.equal(resolveTie.state.players.P1.hand.some((card) => card.cardId === 'firebolt'), true);
  assert.equal(resolveTie.state.players.P2.hand.some((card) => card.cardId === 'firebolt'), true, 'Every tied Damage Contest leader receives Firebolt.');
  assert.equal(resolveTie.state.players.P1.hand.some((card) => card.cardId === 'fireball'), false, 'A tied leader does not receive the clear-winner Fireball.');
}

const tiedRabbitQuest = createInitialState() as any;
tiedRabbitQuest.turn = 5; tiedRabbitQuest.activePlayerId = 'P2'; tiedRabbitQuest.roundFirstPlayerId = 'P1'; tiedRabbitQuest.players.P2.hand = [];
tiedRabbitQuest.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['rabbit-run'], currentQuest: { id: 'rabbit-run', announcedRound: 1, endsAfterRound: 5, winners: [], progress: { P1: 4, P2: 4 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveRabbitTie = applyCommand(tiedRabbitQuest, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveRabbitTie.ok, true);
if (resolveRabbitTie.ok) {
  assert.equal(resolveRabbitTie.state.players.P1.hand.some((card) => card.cardId === 'portal-perk'), true);
  assert.equal(resolveRabbitTie.state.players.P2.hand.some((card) => card.cardId === 'portal-perk'), true, 'Every tied Rabbit Run leader receives the Perk version of Portal.');
  assert.equal(resolveRabbitTie.state.players.P1.hand.some((card) => card.cardId === 'portal'), false, 'A tied leader does not receive the clear-winner Free Action Portal.');
}

const tankJuniorRewardState = createInitialState() as any;
tankJuniorRewardState.turn = 4; tankJuniorRewardState.activePlayerId = 'P2'; tankJuniorRewardState.roundFirstPlayerId = 'P1'; tankJuniorRewardState.players.P2.hand = [];
tankJuniorRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['tank-junior'], currentQuest: { id: 'tank-junior', announcedRound: 1, endsAfterRound: 4, winners: [], progress: { P1: 7, P2: 3 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveTankJunior = applyCommand(tankJuniorRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveTankJunior.ok, true);
if (resolveTankJunior.ok) {
  const helmet = resolveTankJunior.state.players.P1.hand.find((card) => card.cardId === 'mythril-helmet');
  assert.equal(Boolean(helmet), true, 'Tank Junior awards Mythril Helmet to the Player who blocked the most Damage.');
  assert.equal(helmet?.revealedToOpponent, true, 'Mythril Helmet is a revealed Status Card.');
}

const tiedTankJuniorRewardState = createInitialState() as any;
tiedTankJuniorRewardState.turn = 4; tiedTankJuniorRewardState.activePlayerId = 'P2'; tiedTankJuniorRewardState.roundFirstPlayerId = 'P1'; tiedTankJuniorRewardState.players.P2.hand = [];
tiedTankJuniorRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['tank-junior'], currentQuest: { id: 'tank-junior', announcedRound: 1, endsAfterRound: 4, winners: [], progress: { P1: 5, P2: 5 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveTankJuniorTie = applyCommand(tiedTankJuniorRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveTankJuniorTie.ok, true);
if (resolveTankJuniorTie.ok) {
  assert.equal(resolveTankJuniorTie.state.players.P1.hand.some((card) => card.cardId === 'helmet'), true, 'Each tied Tank Junior leader receives Helmet.');
  assert.equal(resolveTankJuniorTie.state.players.P2.hand.some((card) => card.cardId === 'helmet'), true, 'Helmet is the Tank Junior Draw Reward.');
  assert.equal(resolveTankJuniorTie.state.players.P1.hand.some((card) => card.cardId === 'mythril-helmet'), false, 'A tied leader does not receive Mythril Helmet.');
}

const tiedElephantRewardState = createInitialState() as any;
tiedElephantRewardState.turn = 4; tiedElephantRewardState.activePlayerId = 'P2'; tiedElephantRewardState.roundFirstPlayerId = 'P1'; tiedElephantRewardState.players.P2.hand = [];
tiedElephantRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-elephant'], currentQuest: { id: 'the-elephant', announcedRound: 1, endsAfterRound: 4, winners: [], progress: { P1: 3, P2: 3 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveElephantTie = applyCommand(tiedElephantRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveElephantTie.ok, true);
if (resolveElephantTie.ok) {
  assert.equal(resolveElephantTie.state.players.P1.hand.some((card) => card.cardId === 'boomerang-draw'), true, 'Each tied Elephant leader receives the reusable Boomerang Draw Reward.');
  assert.equal(resolveElephantTie.state.players.P2.hand.some((card) => card.cardId === 'boomerang-draw'), true);
  assert.equal(resolveElephantTie.state.players.P1.hand.some((card) => card.cardId === 'boomerang'), false, 'A tied leader does not receive the main Boomerang Reward.');
}

const spyRewardState = createInitialState() as any;
spyRewardState.turn = 4; spyRewardState.activePlayerId = 'P2'; spyRewardState.roundFirstPlayerId = 'P1'; spyRewardState.players.P2.hand = [];
spyRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-spy'], currentQuest: { id: 'the-spy', announcedRound: 1, endsAfterRound: 4, winners: [], progress: { P1: 3, P2: 1 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveSpyReward = applyCommand(spyRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveSpyReward.ok, true);
if (resolveSpyReward.ok) {
  const feint = resolveSpyReward.state.players.P1.hand.find((card) => card.cardId === 'feint');
  assert.equal(Boolean(feint), true, 'The Spy winner receives Feint.');
  assert.equal(feint?.revealedToOpponent, false, 'Feint is hidden from opponents when awarded.');
}

const spyDrawRewardState = createInitialState() as any;
spyDrawRewardState.turn = 4; spyDrawRewardState.activePlayerId = 'P2'; spyDrawRewardState.roundFirstPlayerId = 'P1'; spyDrawRewardState.players.P2.hand = [];
spyDrawRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-spy'], currentQuest: { id: 'the-spy', announcedRound: 1, endsAfterRound: 4, winners: [], progress: { P1: 2, P2: 2 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveSpyDraw = applyCommand(spyDrawRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveSpyDraw.ok, true);
if (resolveSpyDraw.ok) for (const player of Object.values(resolveSpyDraw.state.players)) {
  const weakFeint = player.hand.find((card) => card.cardId === 'weak-feint');
  assert.equal(Boolean(weakFeint), true, 'Each tied Spy leader receives Weak Feint.');
  assert.equal(weakFeint?.revealedToOpponent, false, 'Weak Feint is hidden from opponents when awarded.');
}

const gamblerRewardState = createInitialState() as any;
gamblerRewardState.turn = 3; gamblerRewardState.activePlayerId = 'P2'; gamblerRewardState.roundFirstPlayerId = 'P1'; gamblerRewardState.players.P2.hand = [];
gamblerRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-gambler'], currentQuest: { id: 'the-gambler', announcedRound: 1, endsAfterRound: 3, winners: [], progress: { P1: 6, P2: 2 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveGamblerReward = applyCommand(gamblerRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveGamblerReward.ok, true);
if (resolveGamblerReward.ok) assert.equal(resolveGamblerReward.state.players.P1.hand.some((card) => card.cardId === 'monarch-flush'), true, 'The Gambler awards Monarch Flush to its winner.');

const gamblerDrawRewardState = createInitialState() as any;
gamblerDrawRewardState.turn = 3; gamblerDrawRewardState.activePlayerId = 'P2'; gamblerDrawRewardState.roundFirstPlayerId = 'P1'; gamblerDrawRewardState.players.P2.hand = [];
gamblerDrawRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-gambler'], currentQuest: { id: 'the-gambler', announcedRound: 1, endsAfterRound: 3, winners: [], progress: { P1: 6, P2: 6 } }, lastQuestWinners: [], progression: {}, phaseReward: null };
const resolveGamblerDraw = applyCommand(gamblerDrawRewardState, { type: 'end-turn', playerId: 'P2' });
assert.equal(resolveGamblerDraw.ok, true);
if (resolveGamblerDraw.ok) {
  for (const playerId of ['P1', 'P2'] as PlayerId[]) {
    const reward = resolveGamblerDraw.state.players[playerId].hand.find((card) => card.cardId === 'monarch-flush-perk');
    assert.equal(Boolean(reward), true, 'Every Player tied in The Gambler receives the Perk version of Monarch\'s Flush.');
    assert.equal(reward?.revealedToOpponent, true, 'The Gambler Draw Reward remains revealed to opponents.');
  }
}

const monarchPerkState = createInitialState() as any;
monarchPerkState.players.P1.hand = [{ instanceId: 'draw-monarch', cardId: 'monarch-flush-perk', revealedToOpponent: true, oneTimeCopy: true }];
monarchPerkState.players.P2.hand = [{ instanceId: 'hidden-from-monarch', cardId: 'attack-2' }];
const playedMonarchPerk = applyCommand(monarchPerkState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'draw-monarch', destination: 'direct' });
assert.equal(playedMonarchPerk.ok, true);
if (playedMonarchPerk.ok) {
  assert.equal(playedMonarchPerk.state.players.P1.actionsRemaining, 1, 'The Draw Reward version of Monarch\'s Flush consumes one Action.');
  assert.equal(playedMonarchPerk.state.players.P1.perkUsed, true, 'The Draw Reward version consumes the normal once-per-turn Perk use.');
  assert.equal(playedMonarchPerk.state.players.P2.hand[0].revealedToOpponent, true, 'The Perk version reveals every opponent Hand.');
  assert.equal([...playedMonarchPerk.state.players.P1.hand, ...playedMonarchPerk.state.players.P1.deck, ...playedMonarchPerk.state.players.P1.discard].some((card) => card.cardId === 'monarch-flush-perk'), false, 'The Perk version is Removed after use.');
}

const rabbitProgress = createInitialState() as any;
rabbitProgress.objects = [];
rabbitProgress.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['rabbit-run'], currentQuest: { id: 'rabbit-run', announcedRound: 1, endsAfterRound: 10, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null };
rabbitProgress.players.P1.movementRemaining = 2;
const rabbitMove = applyCommand(rabbitProgress, { type: 'move', playerId: 'P1', to: { x: 2, y: 3 } });
assert.equal(rabbitMove.ok, true);
if (rabbitMove.ok) {
  rabbitMove.state.phase = 'choosing-preparation-teleport';
  rabbitMove.state.preparation = { casterId: 'P1', consume: true, undo: null };
  rabbitMove.state.objects.push({ id: 'rabbit-swap-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 3 } });
  const rabbitTeleport = applyCommand(rabbitMove.state, { type: 'preparation-teleport', playerId: 'P1', objectId: 'rabbit-swap-box' });
  assert.equal(rabbitTeleport.ok, true);
  if (rabbitTeleport.ok) assert.equal((rabbitTeleport.state as any).questPhases.currentQuest.progress.P1, 2, 'Rabbit Run counts normal movement by distance and any teleport as exactly 1.');
}

const phaseBoundary = createHotseatTestState(true, 'shinobi') as any;
phaseBoundary.turn = 5;
phaseBoundary.activePlayerId = 'P3';
phaseBoundary.roundFirstPlayerId = 'P1';
phaseBoundary.players.P3.hand = [];
phaseBoundary.questPhases = {
  actionDamageByPlayer: {},
  usedQuestIds: ['damage-contest'],
  currentQuest: { id: 'damage-contest', announcedRound: 4, endsAfterRound: 99, winners: [], progress: { P1: 5, P2: 2, P3: 1 } },
  lastQuestWinners: [],
  progression: { P1: { initialFocus: 'attack', chosenFocusCard: 'cut-them-legs' } },
  phaseReward: null,
  turnStartedOnHighGround: {},
  captureTheFlag: null,
};
const phaseBoundaryResult = applyCommand(phaseBoundary, { type: 'end-turn', playerId: 'P3' });
assert.equal(phaseBoundaryResult.ok, true);
if (phaseBoundaryResult.ok) {
  assert.equal(phaseBoundaryResult.state.turn, 6, 'A new Round starts when play returns to the designated first Player.');
  assert.equal(phaseBoundaryResult.state.phase, 'choosing-phase-card', 'The Phase One reward begins as move 6 starts.');
  assert.equal((phaseBoundaryResult.state as any).questPhases.currentQuest.announcedRound, 6, 'A replacement Action Quest is announced precisely at the new Phase boundary.');
  assert.notEqual((phaseBoundaryResult.state as any).questPhases.currentQuest.id, 'damage-contest', 'The previous Action Quest resolves at the Phase boundary even if its stored end Round is later.');
  assert.deepEqual((phaseBoundaryResult.state as any).questPhases.lastQuestWinners, ['P1']);
  assert.equal(phaseBoundaryResult.state.players.P1.hand.some((card) => card.cardId === 'fireball'), true, 'The outgoing Quest awards its winner before the next Phase reward choice.');
  assert.equal((phaseBoundaryResult.state as any).questPhases.phaseReward.pendingPlayerIds.length, 1, 'Test Dummies do not receive player-only Phase choices.');
  const phaseCard = applyCommand(phaseBoundaryResult.state, { type: 'phase-card-choice', playerId: 'P1', cardId: 'not-a-shinobi' });
  assert.equal(phaseCard.ok, true, 'An Attack-focused Shinobi may select an available Defend Card at Phase One.');
  if (phaseCard.ok) {
    assert.equal(phaseCard.state.phase, 'choosing-phase-card', 'A winner chooses their destination without blocking other simultaneous Phase reward choices.');
    const phaseCardDestination = applyCommand(phaseCard.state, { type: 'phase-card-destination', playerId: 'P1', destination: 'shuffle' });
    assert.equal(phaseCardDestination.ok, true);
    if (!phaseCardDestination.ok) throw new Error('Phase One destination choice unexpectedly failed.');
    assert.equal(phaseCardDestination.state.phase, 'active');
    assert.equal(phaseCardDestination.state.players.P1.deck.some((card) => card.cardId === 'not-a-shinobi'), true, 'The selected Phase Card can be shuffled into the Deck.');
    const phaseTwoState = phaseCardDestination.state as any;
    phaseTwoState.turn = 10;
    phaseTwoState.activePlayerId = 'P3';
    phaseTwoState.players.P3.hand = [];
    phaseTwoState.questPhases.currentQuest = null;
    phaseTwoState.questPhases.captureTheFlag = null;
    phaseTwoState.questPhases.lastQuestWinners = ['P1'];
    const phaseTwoBoundary = applyCommand(phaseTwoState, { type: 'end-turn', playerId: 'P3' });
    assert.equal(phaseTwoBoundary.ok, true);
    if (phaseTwoBoundary.ok) {
      const perkChoice = applyCommand(phaseTwoBoundary.state, { type: 'phase-card-choice', playerId: 'P1', cardId: 'swiftform' });
      assert.equal(perkChoice.ok, true);
      if (perkChoice.ok) {
        assert.equal(perkChoice.state.phase, 'choosing-phase-card', 'The previous Quest winner chooses where to add a Phase Card within the simultaneous reward stage.');
        const addToHand = applyCommand(perkChoice.state, { type: 'phase-card-destination', playerId: 'P1', destination: 'hand' });
        assert.equal(addToHand.ok, true);
        if (addToHand.ok) assert.equal(addToHand.state.players.P1.hand.some((card) => card.cardId === 'swiftform'), true, 'Winner may add the Phase reward directly to Hand.');
      }
    }
  }
}

const simultaneousPhaseRewardState = createHotseatTestState(true, 'shinobi', 2, 'orkk') as any;
simultaneousPhaseRewardState.phase = 'choosing-phase-card';
simultaneousPhaseRewardState.questPhases = {
  actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: null, lastQuestWinners: ['P1'],
  progression: { P1: { initialFocus: 'attack', chosenFocusCard: 'cut-them-legs' }, P2: { initialFocus: 'attack', chosenFocusCard: 'fistbolt' } },
  phaseReward: { phase: 1, pendingPlayerIds: ['P1', 'P2'], completedPlayerIds: [], playerProgress: {} }, turnStartedOnHighGround: {},
};
const simultaneousWinnerChoice = applyCommand(simultaneousPhaseRewardState, { type: 'phase-card-choice', playerId: 'P1', cardId: 'not-a-shinobi' });
assert.equal(simultaneousWinnerChoice.ok, true);
if (simultaneousWinnerChoice.ok) {
  const simultaneousOtherChoice = applyCommand(simultaneousWinnerChoice.state, { type: 'phase-card-choice', playerId: 'P2', cardId: 'countaspell' });
  assert.equal(simultaneousOtherChoice.ok, true, 'Another Player may complete a Phase reward while the Quest winner is still choosing a destination.');
  if (simultaneousOtherChoice.ok) {
    assert.deepEqual((simultaneousOtherChoice.state as any).questPhases.phaseReward.pendingPlayerIds, ['P1']);
    const simultaneousWinnerDestination = applyCommand(simultaneousOtherChoice.state, { type: 'phase-card-destination', playerId: 'P1', destination: 'hand' });
    assert.equal(simultaneousWinnerDestination.ok, true);
    if (simultaneousWinnerDestination.ok) assert.equal(simultaneousWinnerDestination.state.phase, 'active', 'Play resumes only after every simultaneous Phase reward choice is complete.');
  }
}

const fifthQuestBoundary = createHotseatTestState(true, 'shinobi', 2, 'orkk') as any;
fifthQuestBoundary.turn = 25;
fifthQuestBoundary.activePlayerId = 'P2';
fifthQuestBoundary.roundFirstPlayerId = 'P1';
fifthQuestBoundary.players.P2.hand = [];
fifthQuestBoundary.players.P1.matchStats.totalDamage = 9;
fifthQuestBoundary.players.P2.matchStats.totalDamage = 8;
fifthQuestBoundary.questPhases = {
  actionDamageByPlayer: {},
  usedQuestIds: ['damage-contest', 'rabbit-run', 'provocateur', 'tank-junior', 'the-elephant'],
  currentQuest: { id: 'the-elephant', announcedRound: 21, endsAfterRound: 25, winners: [], progress: { P1: 2, P2: 1 } },
  lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null, objectEffectsThisTurn: {}, objectRespawns: [],
};
const fifthQuestResult = applyCommand(fifthQuestBoundary, { type: 'end-turn', playerId: 'P2' });
assert.equal(fifthQuestResult.ok, true);
if (fifthQuestResult.ok) {
  assert.equal(fifthQuestResult.state.turn, 26);
  assert.equal(fifthQuestResult.state.phase, 'finished', 'The match ends after the fifth Action Quest instead of announcing a sixth.');
  assert.equal(fifthQuestResult.state.winner, 'P1', 'The five-Quest match winner is selected by Total Damage first.');
  assert.equal((fifthQuestResult.state as any).questPhases.currentQuest, null, 'The fifth Action Quest resolves before timed victory is determined.');
}

const phaseThreeHandRemoval = createInitialState() as any;
phaseThreeHandRemoval.phase = 'choosing-phase-three-card';
phaseThreeHandRemoval.players.P1.hand = [{ instanceId: 'phase-three-hand', cardId: 'attack-2' }];
phaseThreeHandRemoval.players.P1.deck = [];
phaseThreeHandRemoval.players.P1.discard = [];
phaseThreeHandRemoval.questPhases = { actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: null, lastQuestWinners: [], progression: {}, phaseReward: { phase: 3, pendingPlayerIds: ['P1'] } };
const removedPhaseThreeHand = applyCommand(phaseThreeHandRemoval, { type: 'phase-three-operation', playerId: 'P1', cardInstanceId: 'phase-three-hand', operation: 'remove' });
assert.equal(removedPhaseThreeHand.ok, true);
if (removedPhaseThreeHand.ok) {
  assert.equal(removedPhaseThreeHand.state.players.P1.hand.length, 0, 'Phase 3 may Remove a Card from Hand.');
  assert.equal(removedPhaseThreeHand.state.phase, 'choosing-phase-three-card', 'After Remove, the independent Duplicate action remains available.');
  assert.equal(removedPhaseThreeHand.state.questPhases.phaseReward.playerProgress.P1.phaseThreeRemoved, true);
  const declineDuplicate = applyCommand(removedPhaseThreeHand.state, { type: 'phase-three-finish', playerId: 'P1' });
  assert.equal(declineDuplicate.ok, true, 'Cancel may decline the remaining Phase 3 action.');
  if (declineDuplicate.ok) assert.equal(declineDuplicate.state.phase, 'active');
}

const phaseThreeDiscardDuplicate = createInitialState() as any;
phaseThreeDiscardDuplicate.phase = 'choosing-phase-three-card';
phaseThreeDiscardDuplicate.players.P1.hand = [];
phaseThreeDiscardDuplicate.players.P1.deck = [];
phaseThreeDiscardDuplicate.players.P1.discard = [{ instanceId: 'phase-three-discard', cardId: 'defend-1' }];
phaseThreeDiscardDuplicate.questPhases = { actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: null, lastQuestWinners: [], progression: {}, phaseReward: { phase: 3, pendingPlayerIds: ['P1'] } };
const duplicatedPhaseThreeDiscard = applyCommand(phaseThreeDiscardDuplicate, { type: 'phase-three-operation', playerId: 'P1', cardInstanceId: 'phase-three-discard', operation: 'duplicate' });
assert.equal(duplicatedPhaseThreeDiscard.ok, true);
if (duplicatedPhaseThreeDiscard.ok) {
  assert.equal(duplicatedPhaseThreeDiscard.state.players.P1.discard.some((card) => card.instanceId === 'phase-three-discard'), true, 'Duplicating preserves the selected original in Discard.');
  assert.equal(duplicatedPhaseThreeDiscard.state.players.P1.deck.some((card) => card.cardId === 'defend-1'), true, 'A non-winner Phase 3 duplicate from Discard is shuffled into Deck.');
  assert.equal(duplicatedPhaseThreeDiscard.state.phase, 'choosing-phase-three-card', 'After Duplicate, the independent Remove action remains available.');
  assert.equal(applyCommand(duplicatedPhaseThreeDiscard.state, { type: 'phase-three-operation', playerId: 'P1', cardInstanceId: 'phase-three-discard', operation: 'duplicate' }).ok, false, 'Duplicate can only be used once during Phase 3.');
  const removeAfterDuplicate = applyCommand(duplicatedPhaseThreeDiscard.state, { type: 'phase-three-operation', playerId: 'P1', cardInstanceId: 'phase-three-discard', operation: 'remove' });
  assert.equal(removeAfterDuplicate.ok, true);
  if (removeAfterDuplicate.ok) {
    assert.equal(removeAfterDuplicate.state.players.P1.discard.some((card) => card.instanceId === 'phase-three-discard'), false);
    assert.equal(removeAfterDuplicate.state.phase, 'active', 'Phase 3 finishes automatically after both actions are used.');
  }
}

const declinedPhaseThree = createInitialState() as any;
declinedPhaseThree.phase = 'choosing-phase-three-card';
declinedPhaseThree.questPhases = { actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: null, lastQuestWinners: [], progression: {}, phaseReward: { phase: 3, pendingPlayerIds: ['P1'] } };
const declinedBothPhaseThreeActions = applyCommand(declinedPhaseThree, { type: 'phase-three-finish', playerId: 'P1' });
assert.equal(declinedBothPhaseThreeActions.ok, true, 'Cancel may decline both optional Phase 3 actions before either is used.');
if (declinedBothPhaseThreeActions.ok) assert.equal(declinedBothPhaseThreeActions.state.phase, 'active');
assert.equal(arenaForPlayerCount(3).id, 'lordaeron');
assert.equal(LORDAERON_ARENA.width, 8);
assert.equal(LORDAERON_ARENA.height, 11);
assert.deepEqual(LORDAERON_ARENA.pillars, ['B2', 'G10']);
assert.deepEqual(LORDAERON_ARENA.boxes, ['B3', 'D10', 'F5']);
assert.equal(LORDAERON_ARENA.highground.length, 8);
assert.equal(LORDAERON_ARENA.highgroundProtected.length, 16);
assert.deepEqual(LORDAERON_ARENA.bases.P1, ['B7', 'B8']);
assert.deepEqual(LORDAERON_ARENA.bases.P2, ['F2', 'G2']);
assert.deepEqual(LORDAERON_ARENA.bases.P3, ['G7', 'G8']);
const lordMultiplayer = createLordaeronMultiplayerState({ P1: 'magician', P2: 'orkk', P3: 'shinobi' }) as LordaeronGameState;
assert.equal(lordMultiplayer.phase, 'choosing-focus');
assert.equal(Object.keys(lordMultiplayer.players).length, 3);
const independentFfaFocus = applyCommand(lordMultiplayer, { type: 'choose-focus-card', playerId: 'P2', cardId: 'shield-bash' });
assert.equal(independentFfaFocus.ok, true, 'An FFA Player may choose their opening Focus without waiting for another Player.');
if (independentFfaFocus.ok) {
  assert.equal((independentFfaFocus.state as any).openingSetup.pendingPlayerIds.includes('P2'), false, 'The independently completed Player leaves the pending Focus list.');
  assert.equal((independentFfaFocus.state as any).openingSetup.pendingPlayerIds.includes('P1'), true, 'Other FFA Players remain free to complete their own Focus choices.');
}
const lordOpeningOrder = lordMultiplayer.lordaeronPlacement!.order;
const lordOpeningBoxes = lordMultiplayer.objects.filter((object) => object.kind === 'wooden-box').map((object) => cellLabel(object.position));
assert.deepEqual(['B3', 'D10', 'F5'].filter((square) => lordOpeningBoxes.includes(square)), ['B3', 'D10', 'F5'], 'Three-player multiplayer loads every fixed Lordaeron box.');
assert.equal(lordOpeningBoxes.length, 4, 'Three-player multiplayer also starts with one Highground Box.');
let lordReady = lordMultiplayer as any;
for (const [playerId, cardId] of [['P1', 'mana-barrage'], ['P2', 'shield-bash'], ['P3', 'cut-them-legs']] as const) {
  const focusResult = applyCommand(lordReady, { type: 'choose-focus', playerId, focus: 'attack' });
  assert.equal(focusResult.ok, true);
  const cardResult = focusResult.ok ? applyCommand(focusResult.state, { type: 'choose-focus-card', playerId, cardId }) : focusResult;
  assert.equal(cardResult.ok, true);
  if (cardResult.ok) lordReady = cardResult.state;
}
assert.equal(lordReady.phase, 'choosing-base-placement');
assert.equal(lordReady.players.P1.hand.length, lordOpeningOrder[0] === 'P1' ? 3 : 4);
assert.equal(lordReady.players.P1.deck.length, lordOpeningOrder[0] === 'P1' ? 7 : 6);
assert.equal(lordReady.players.P1.hand.some((card: any) => card.cardId === 'preparation'), true);
assert.equal(
  lordReady.players.P1.deck.at(-1)?.cardId === 'mana-barrage',
  true,
  'The selected Focus Card stays on top of P1\'s Deck regardless of opening turn order.',
);
const deploymentOrder = lordReady.lordaeronPlacement!.order;
const firstPlacement = applyCommand(lordReady, { type: 'place-character', playerId: deploymentOrder[0], to: { x: 2, y: 6 } });
assert.equal(firstPlacement.ok, true);
if (firstPlacement.ok) {
  const firstState = firstPlacement.state as LordaeronGameState;
  assert.equal(firstState.lordaeronPlacement!.availableBaseIds.length, 2);
  const secondPlacement = applyCommand(firstState, { type: 'place-character', playerId: deploymentOrder[1], to: { x: 6, y: 1 } });
  assert.equal(secondPlacement.ok, true);
  if (secondPlacement.ok) {
    const secondState = secondPlacement.state as LordaeronGameState;
    assert.equal(secondState.lordaeronPlacement!.availableBaseIds.length, 1);
    const thirdPlacement = applyCommand(secondState, { type: 'place-character', playerId: deploymentOrder[2], to: { x: 7, y: 6 } });
    assert.equal(thirdPlacement.ok, true);
    if (thirdPlacement.ok) {
      assert.equal(thirdPlacement.state.phase, 'active');
      assert.equal(thirdPlacement.state.activePlayerId, deploymentOrder[0]);
      assert.equal(Boolean((thirdPlacement.state as any).questPhases.currentQuest), true, 'The first Action Quest is announced when multiplayer deployment completes.');
      for (const player of Object.values(thirdPlacement.state.players)) {
        const goesFirst = player.id === lordOpeningOrder[0];
        assert.equal(player.hand.length, goesFirst ? 3 : 4, 'The first Player starts with three Cards and every later Player starts with four.');
        assert.equal(player.deck.length, goesFirst ? 7 : 6, 'Every Player after the first draws one additional opening Card from beneath their Focus Card.');
        assert.equal(player.deck.at(-1)?.cardId, (thirdPlacement.state as any).questPhases.progression[player.id].chosenFocusCard, 'Each selected Focus Card remains on top of its owner\'s Deck.');
      }
    }
  }
}
const multiplayerLogan = createMultiplayerState({ P1: 'magician', P2: 'magician' });
assert.equal(multiplayerLogan.players.P1.name, 'Long Hat Logan');
assert.equal(multiplayerLogan.players.P2.name, 'Long Hat Logan');
assert.equal(multiplayerLogan.phase, 'choosing-focus');
assert.equal(multiplayerLogan.players.P1.hand.length, 0);
assert.equal(multiplayerLogan.boardSize, NAGRAND_ARENA.height, 'A 1v1 multiplayer duel uses the 8x8 Nagrand Arena.');
const initialAttackFocus = applyCommand(multiplayerLogan, { type: 'choose-focus', playerId: 'P1', focus: 'attack' });
assert.equal(initialAttackFocus.ok, true);
if (initialAttackFocus.ok) {
  const backToFocus = applyCommand(initialAttackFocus.state, { type: 'back-focus-choice', playerId: 'P1' });
  assert.equal(backToFocus.ok, true);
  if (backToFocus.ok) {
    assert.equal(backToFocus.state.phase, 'choosing-focus', 'Back from the tenth-Card screen returns to Focus choice.');
    assert.equal((backToFocus.state as any).openingSetup.focusByPlayer.P1, undefined, 'Back clears the tentative Focus without advancing setup.');
    assert.deepEqual((backToFocus.state as any).openingSetup.pendingPlayerIds, ['P1', 'P2']);
    assert.equal(backToFocus.state.players.P1.deck.length, 0);
    assert.equal(backToFocus.state.players.P1.hand.length, 0);
  }
}
assert.equal(Object.keys(multiplayerLogan.players).length, 2, 'A Nagrand duel contains exactly two players.');
let completedDuelSetup: any = multiplayerLogan;
for (const playerId of ['P1', 'P2'] as PlayerId[]) {
  const focus = applyCommand(completedDuelSetup, { type: 'choose-focus', playerId, focus: 'attack' });
  assert.equal(focus.ok, true);
  const card = focus.ok ? applyCommand(focus.state, { type: 'choose-focus-card', playerId, cardId: 'mana-barrage' }) : focus;
  assert.equal(card.ok, true);
  if (card.ok) completedDuelSetup = card.state;
}
const duelFirstPlayerId = (completedDuelSetup as any).roundFirstPlayerId as PlayerId;
const duelSecondPlayerId = duelFirstPlayerId === 'P1' ? 'P2' : 'P1';
assert.equal(completedDuelSetup.players[duelFirstPlayerId].hand.length, 3, 'The first Player keeps the standard three-Card opening Hand.');
assert.equal(completedDuelSetup.players[duelSecondPlayerId].hand.length, 4, 'The Player going second in Round 1 draws one additional opening Card.');
assert.equal(completedDuelSetup.players[duelFirstPlayerId].deck.at(-1)?.cardId, 'mana-barrage', 'The first Player keeps the selected Focus Card on top of the Deck.');
assert.equal(completedDuelSetup.players[duelSecondPlayerId].deck.at(-1)?.cardId, 'mana-barrage', 'The second Player draws beneath the selected Focus Card, leaving it on top of the Deck.');
assert.deepEqual(
  multiplayerLogan.objects.filter((object) => object.kind === 'wall-pillar').map((object) => cellLabel(object.position)).sort(),
  [...NAGRAND_ARENA.pillars].sort(),
  'Nagrand uses the shared pillar layout.'
);
assertNagrandBoxLayout(multiplayerLogan.objects.filter((object) => object.kind === 'wooden-box').map((object) => cellLabel(object.position)));
const multiplayerCombatStackState = createGameInitialState() as any;
multiplayerCombatStackState.simultaneousCombatStack = true;
multiplayerCombatStackState.objects = [];
multiplayerCombatStackState.players.P1.position = { x: 2, y: 2 };
multiplayerCombatStackState.players.P2.position = { x: 3, y: 2 };
multiplayerCombatStackState.players.P1.hand = [
  { instanceId: 'stack-attack', cardId: 'attack-3' },
  { instanceId: 'stack-attacker-banner', cardId: 'banner' },
  { instanceId: 'stack-attacker-mockery', cardId: 'vicious-mockery' },
];
multiplayerCombatStackState.players.P2.hand = [
  { instanceId: 'stack-defense', cardId: 'defend-1' },
  { instanceId: 'stack-defender-banner', cardId: 'banner' },
];
const multiplayerStackAttack = applyGameCommand(multiplayerCombatStackState, { type: 'attack', playerId: 'P1', cardInstanceId: 'stack-attack', targetId: 'P2' });
assert.equal(multiplayerStackAttack.ok, true);
if (multiplayerStackAttack.ok) {
  assert.equal(multiplayerStackAttack.state.players.P1.hand.some((card) => card.cardId === 'banner'), true, 'Multiplayer no longer auto-applies Banner before Defence is selected.');
  const multiplayerStackDefense = applyGameCommand(multiplayerStackAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'stack-defense' });
  assert.equal(multiplayerStackDefense.ok, true);
  if (multiplayerStackDefense.ok) {
    assert.equal(multiplayerStackDefense.state.phase, 'choosing-combat-stack', 'Multiplayer enters simultaneous private Combat Card selection after Attack and Defence reveal.');
    assert.equal(multiplayerStackDefense.state.combatReveal?.defendTotal, 1, 'Stage 2 reveals the current Defend Value before any optional Combat Card is selected.');
    const hotseatFirstChoice = applyGameCommand(multiplayerStackDefense.state, { type: 'combat-stack-choice', playerId: 'P1', cardInstanceId: 'stack-attacker-mockery' });
    assert.equal(hotseatFirstChoice.ok, true, 'Hotseat accepts one direct choice from the full list of the first Player\'s applicable Combat Cards.');
    if (hotseatFirstChoice.ok) {
      assert.equal(hotseatFirstChoice.state.phase, 'choosing-combat-stack');
      const hotseatSecondChoice = applyGameCommand(hotseatFirstChoice.state, { type: 'combat-stack-choice', playerId: 'P2', cardInstanceId: null });
      assert.equal(hotseatSecondChoice.ok, true, 'Hotseat provides the second Player with the same choose-one-or-none Combat Card stage.');
      if (hotseatSecondChoice.ok) assert.equal(hotseatSecondChoice.state.combatReveal?.attackTotal, 5, 'Both Hotseat choices resolve together after each Player locks one option.');
    }
    const tooManyCombatCards = resolveMultiplayerCombatStack(multiplayerStackDefense.state, {
      P1: ['stack-attacker-banner', 'stack-attacker-mockery'],
      P2: [],
    });
    assert.equal(tooManyCombatCards.ok, false, 'A Player cannot apply more than one Combat Card in an individual combat.');
    const multiplayerStackResolved = resolveMultiplayerCombatStack(multiplayerStackDefense.state, {
      P1: ['stack-attacker-mockery'],
      P2: ['stack-defender-banner'],
    });
    assert.equal(multiplayerStackResolved.ok, true);
    if (multiplayerStackResolved.ok) {
      assert.equal(multiplayerStackResolved.state.combatReveal?.attackTotal, 5, 'Joint reveal applies the attacker’s single selected Vicious Mockery.');
      assert.equal(multiplayerStackResolved.state.combatReveal?.defendTotal, 2, 'Joint reveal applies defender Banner to the final Defend Value.');
      assert.deepEqual(multiplayerStackResolved.state.combatReveal?.combatStackApplied?.P1, ['vicious-mockery']);
      assert.deepEqual(multiplayerStackResolved.state.combatReveal?.combatStackApplied?.P2, ['banner']);
      assert.equal(multiplayerStackResolved.state.players.P1.hand.some((card) => card.cardId === 'vicious-mockery'), false, 'The applied attacker Combat Card is Removed.');
      assert.equal(multiplayerStackResolved.state.players.P1.hand.some((card) => card.cardId === 'banner'), true, 'Unselected Combat Cards remain in Hand.');
      assert.equal(multiplayerStackResolved.state.players.P2.hand.some((card) => card.cardId === 'banner'), false, 'Applied defender Combat Cards are Removed together.');
    }
  }
}
const noCombatCardsState = createGameInitialState() as any;
noCombatCardsState.simultaneousCombatStack = true;
noCombatCardsState.objects = [];
noCombatCardsState.players.P1.position = { x: 2, y: 2 };
noCombatCardsState.players.P2.position = { x: 3, y: 2 };
noCombatCardsState.players.P1.hand = [{ instanceId: 'no-stack-attack', cardId: 'attack-2' }];
noCombatCardsState.players.P2.hand = [];
const noStackAttack = applyGameCommand(noCombatCardsState, { type: 'attack', playerId: 'P1', cardInstanceId: 'no-stack-attack', targetId: 'P2' });
const noStackDefense = noStackAttack.ok ? applyGameCommand(noStackAttack.state, { type: 'pass-defense', playerId: 'P2' }) : noStackAttack;
assert.equal(noStackDefense.ok, true);
if (noStackDefense.ok) {
  assert.notEqual(noStackDefense.state.phase, 'choosing-combat-stack', 'Combat Stack questions are skipped when neither Player has an applicable Combat Card.');
  assert.equal(noStackDefense.state.log.some((line) => line.startsWith('Extra Combat Cards:')), true, 'The joint reveal log identifies none as the optional extra Combat Card choice.');
  const hpAfterFirstResolution = noStackDefense.state.players.P2.hp;
  const damageEventsAfterFirstResolution = noStackDefense.state.damageLog.length;
  const repeatedTakeHit = applyGameCommand(noStackDefense.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(repeatedTakeHit.ok, true, 'A repeated Take the Hit command is handled idempotently after combat resolution was committed.');
  if (repeatedTakeHit.ok) {
    assert.equal(repeatedTakeHit.state.players.P2.hp, hpAfterFirstResolution, 'A repeated Take the Hit command cannot deal combat Damage twice.');
    assert.equal(repeatedTakeHit.state.damageLog.length, damageEventsAfterFirstResolution, 'A repeated Take the Hit command cannot append a duplicate Damage Log entry.');
    assert.equal(repeatedTakeHit.state.log.filter((line) => line.includes('declined to defend and received 2 damage.')).length, 1, 'A repeated Take the Hit command cannot append a duplicate combat log line.');
  }
}

const oneSidedCombatCardsState = createGameInitialState() as any;
oneSidedCombatCardsState.simultaneousCombatStack = true;
oneSidedCombatCardsState.objects = [];
oneSidedCombatCardsState.players.P1.position = { x: 2, y: 2 };
oneSidedCombatCardsState.players.P2.position = { x: 3, y: 2 };
oneSidedCombatCardsState.players.P1.hand = [{ instanceId: 'one-stack-attack', cardId: 'attack-2' }, { instanceId: 'one-stack-mockery', cardId: 'vicious-mockery' }];
oneSidedCombatCardsState.players.P2.hand = [];
const oneStackAttack = applyGameCommand(oneSidedCombatCardsState, { type: 'attack', playerId: 'P1', cardInstanceId: 'one-stack-attack', targetId: 'P2' });
const oneStackDefense = oneStackAttack.ok ? applyGameCommand(oneStackAttack.state, { type: 'pass-defense', playerId: 'P2' }) : oneStackAttack;
assert.equal(oneStackDefense.ok, true);
if (oneStackDefense.ok) {
  assert.equal(oneStackDefense.state.phase, 'choosing-combat-stack');
  assert.deepEqual((oneStackDefense.state as any).combatStackSelections.P2, [], 'A Player without applicable Combat Cards automatically submits no Card and is not prompted.');
}

const takeHitCombatCardState = createGameInitialState() as any;
takeHitCombatCardState.simultaneousCombatStack = true;
takeHitCombatCardState.objects = [];
takeHitCombatCardState.players.P1.position = { x: 2, y: 2 };
takeHitCombatCardState.players.P2.position = { x: 3, y: 2 };
takeHitCombatCardState.players.P1.hand = [{ instanceId: 'take-hit-attack', cardId: 'attack-2' }, { instanceId: 'take-hit-attacker-banner', cardId: 'banner' }];
takeHitCombatCardState.players.P2.hand = [{ instanceId: 'take-hit-defender-banner', cardId: 'banner' }];
const takeHitAttack = applyGameCommand(takeHitCombatCardState, { type: 'attack', playerId: 'P1', cardInstanceId: 'take-hit-attack', targetId: 'P2' });
const takeHitStack = takeHitAttack.ok ? applyGameCommand(takeHitAttack.state, { type: 'pass-defense', playerId: 'P2' }) : takeHitAttack;
assert.equal(takeHitStack.ok, true);
if (takeHitStack.ok) {
  assert.equal(takeHitStack.state.phase, 'choosing-combat-stack', 'The Attacker may still choose a Combat Card when the Defender takes the Hit.');
  assert.deepEqual(applicableCombatCardInstanceIds(takeHitStack.state, 'P1'), ['take-hit-attacker-banner']);
  assert.deepEqual(applicableCombatCardInstanceIds(takeHitStack.state, 'P2'), [], 'A Defender who takes the Hit cannot play a Combat Card.');
  assert.deepEqual((takeHitStack.state as any).combatStackSelections.P2, [], 'The Defender is automatically submitted with no Combat Card after taking the Hit.');
}

const zeroValueExhaustState = createGameInitialState() as any;
zeroValueExhaustState.simultaneousCombatStack = true;
zeroValueExhaustState.objects = [];
zeroValueExhaustState.players.P1.position = { x: 2, y: 2 };
zeroValueExhaustState.players.P2.position = { x: 3, y: 2 };
zeroValueExhaustState.players.P1.hand = [{ instanceId: 'zero-exhaust-attack', cardId: 'attack-2' }];
zeroValueExhaustState.players.P2.hand = [{ instanceId: 'zero-exhaust-defense', cardId: 'feed-the-spirit' }, { instanceId: 'zero-exhaust-status', cardId: 'exhaust' }];
const zeroExhaustAttack = applyGameCommand(zeroValueExhaustState, { type: 'attack', playerId: 'P1', cardInstanceId: 'zero-exhaust-attack', targetId: 'P2' });
const zeroExhaustDefense = zeroExhaustAttack.ok ? applyGameCommand(zeroExhaustAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'zero-exhaust-defense' }) : zeroExhaustAttack;
assert.equal(zeroExhaustDefense.ok, true);
if (zeroExhaustDefense.ok) assert.notEqual(zeroExhaustDefense.state.phase, 'choosing-combat-stack', 'Exhaust cannot be attached when the played Card already has a current Value of 0 or less.');

const blessingShieldVsBlockState = createGameInitialState() as any;
blessingShieldVsBlockState.simultaneousCombatStack = true;
blessingShieldVsBlockState.objects = [];
blessingShieldVsBlockState.players.P1.character = 'john-christ';
blessingShieldVsBlockState.players.P1.position = { x: 2, y: 2 };
blessingShieldVsBlockState.players.P2.position = { x: 3, y: 2 };
blessingShieldVsBlockState.players.P1.hand = [{ instanceId: 'shield-block-attack', cardId: 'attack-2' }, { instanceId: 'shield-block-blessing', cardId: 'blessing-shield' }];
blessingShieldVsBlockState.players.P2.hand = [{ instanceId: 'shield-block-defense', cardId: 'block' }];
const shieldBlockAttack = applyGameCommand(blessingShieldVsBlockState, { type: 'attack', playerId: 'P1', cardInstanceId: 'shield-block-attack', targetId: 'P2' });
const shieldBlockDefense = shieldBlockAttack.ok ? applyGameCommand(shieldBlockAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'shield-block-defense' }) : shieldBlockAttack;
assert.equal(shieldBlockDefense.ok, true);
if (shieldBlockDefense.ok) {
  const appliedShield = applyGameCommand(shieldBlockDefense.state, { type: 'combat-stack-choice', playerId: 'P1', cardInstanceId: 'shield-block-blessing' });
  assert.equal(appliedShield.ok, true);
  if (appliedShield.ok) {
    assert.equal(appliedShield.state.players.P1.pinnedStacks, 0, 'Blessing: Shield blocks Block’s post-reveal Pinned Status effect.');
    assert.equal(appliedShield.state.players.P1.hand.some((card) => card.instanceId === 'shield-block-blessing'), false, 'Block does not cancel the separately applied Blessing: Shield Combat Card.');
  }
}

const clampedDefenseState = createGameInitialState() as any;
clampedDefenseState.simultaneousCombatStack = true;
clampedDefenseState.objects = [];
clampedDefenseState.players.P1.position = { x: 2, y: 2 };
clampedDefenseState.players.P2.position = { x: 3, y: 2 };
clampedDefenseState.players.P1.hand = [{ instanceId: 'clamp-defense-attack', cardId: 'attack-2' }, { instanceId: 'clamp-defense-light', cardId: 'blessing-light' }];
clampedDefenseState.players.P2.hand = [{ instanceId: 'clamp-defense-zero', cardId: 'feed-the-spirit' }];
const clampDefenseAttack = applyGameCommand(clampedDefenseState, { type: 'attack', playerId: 'P1', cardInstanceId: 'clamp-defense-attack', targetId: 'P2' });
const clampDefenseChoice = clampDefenseAttack.ok ? applyGameCommand(clampDefenseAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'clamp-defense-zero' }) : clampDefenseAttack;
assert.equal(clampDefenseChoice.ok, true);
if (clampDefenseChoice.ok) {
  const clampDefenseResolved = applyGameCommand(clampDefenseChoice.state, { type: 'combat-stack-choice', playerId: 'P1', cardInstanceId: 'clamp-defense-light' });
  assert.equal(clampDefenseResolved.ok, true);
  if (clampDefenseResolved.ok) assert.equal(clampDefenseResolved.state.combatReveal?.defendTotal, 0, 'Final Defend Value is clamped to 0 after Combat Card penalties.');
}

const multiplayerTrenchJohn = createMultiplayerState({ P1: 'john-christ', P2: 'magician' }, 'trench');
assert.equal(multiplayerTrenchJohn.players.P1.character, 'john-christ', 'John Christ is available in multiplayer duels.');
assert.equal(multiplayerTrenchJohn.players.P1.name, 'John Christ');
assert.equal(multiplayerTrenchJohn.players.P1.maxHp, 14);
assert.equal((multiplayerTrenchJohn as any).arenaId, 'trench', 'The selected multiplayer arena is stored in shared state.');
assert.deepEqual(multiplayerTrenchJohn.players.P1.position, { x: 4, y: 0 }, 'The Trench multiplayer P1 starts at D1.');
assert.deepEqual(multiplayerTrenchJohn.players.P2.position, { x: 5, y: 7 }, 'The Trench multiplayer P2 starts at E8.');
assert.deepEqual(
  multiplayerTrenchJohn.objects.filter((object) => object.kind === 'wall-pillar').map((object) => cellLabel(object.position)).sort(),
  [...THE_TRENCH_ARENA.pillars].sort(),
  'The Trench multiplayer duel uses its four Columns.',
);
assert.equal(multiplayerTrenchJohn.objects.filter((object) => object.kind === 'wooden-box').length, 4, 'The Trench multiplayer duel spawns four Boxes.');
const multiplayerWreckna = createMultiplayerState({ P1: 'wreckna', P2: 'magician' });
assert.equal(multiplayerWreckna.players.P1.character, 'wreckna', 'Wreckna is available in multiplayer duels.');
assert.equal(multiplayerWreckna.phase, 'choosing-focus', 'Wreckna completes the standard opening Focus flow in multiplayer.');
assert.deepEqual((multiplayerWreckna as any).openingSetup?.pendingPlayerIds, ['P1', 'P2'], 'All multiplayer Players complete opening deck setup.');
const multiplayerWrecknaFfa = createLordaeronMultiplayerState({ P1: 'wreckna', P2: 'wreckna', P3: 'wreckna' });
assert.equal(multiplayerWrecknaFfa.phase, 'choosing-focus', 'An all-Wreckna multiplayer FFA begins with character deck setup.');
const multiplayerMerylin = createMultiplayerState({ P1: 'merylin', P2: 'magician' });
assert.equal(multiplayerMerylin.players.P1.character, 'merylin', 'Merylin Pendragon is available in multiplayer duels.');
assert.equal(multiplayerMerylin.phase, 'choosing-focus', 'Merylin completes the standard opening Focus flow in multiplayer.');
assert.deepEqual(STARTING_DECKS.merylin.defaults, ['excalibur', 'sting', 'moonlight', 'tactician', 'decisive-block', 'redirect', 'kamelot-stance', 'windwalker-stance', 'carian-stance']);
assert.equal(STARTING_DECKS.merylin.reserve, 'carian-stance', 'Carian Stance is Merylin\'s reserved Card.');
assert.deepEqual(STARTING_DECKS.merylin.attackFocus, ['lightbringer', 'frostmourne']);
assert.deepEqual(STARTING_DECKS.merylin.defendFocus, ['yamato', 'oracle']);
assert.deepEqual(STARTING_DECKS.merylin.perkPhase, ['barbarian-stance', 'spellsinger-stance']);
const merylinFocus = applyGameCommand(multiplayerMerylin, { type: 'choose-focus', playerId: 'P1', focus: 'attack' });
const merylinOpening = merylinFocus.ok ? applyGameCommand(merylinFocus.state, { type: 'choose-focus-card', playerId: 'P1', cardId: 'lightbringer' }) : merylinFocus;
assert.equal(merylinOpening.ok, true, 'Merylin can complete an online opening Focus selection with her exclusive Cards.');
const duelHotseat = createHotseatTestState(false, 'magician', 2);
assert.equal(duelHotseat.boardSize, NAGRAND_ARENA.height, 'The 1v1 Test Room uses Nagrand Arena.');
assert.deepEqual(Object.keys(duelHotseat.players).sort(), ['P1', 'P2'], 'The 1v1 Test Room has one selected Character and one Test Dummy.');
assert.equal(duelHotseat.players.P2.character, 'dummy');
const wrecknaHotseat = createHotseatTestState(false, 'wreckna', 2);
assert.equal(wrecknaHotseat.players.P1.character, 'wreckna', 'Wreckna is available in Hotseat character selection state.');
assert.equal(wrecknaHotseat.players.P1.name, 'Wreckna');
assert.equal(wrecknaHotseat.players.P1.maxHp, 15);
assert.equal(wrecknaHotseat.players.P1.hp, 15);
assert.equal(wrecknaHotseat.players.P1.moveRange, 2);
assert.equal(wrecknaHotseat.players.P1.attackRange, 2);
assert.equal(wrecknaHotseat.phase, 'choosing-focus', 'Wreckna uses the standard opening Focus flow.');
assert.equal(wrecknaHotseat.players.P1.hand.length, 0);
assert.equal(wrecknaHotseat.players.P1.deck.length, 0);
assert.deepEqual(STARTING_DECKS.wreckna.defaults, ['hex', 'shadow-barter', 'enfeeble', 'tomb-block', 'brain-freeze', 'sacrifice', 'sap', 'dakkoth', 'lichdom']);
assert.equal(STARTING_DECKS.wreckna.reserve, 'lichdom', 'Lichdom is Wreckna\'s reserved Card.');
assert.deepEqual(STARTING_DECKS.wreckna.attackFocus, ['finger-of-death', 'bone-chill']);
assert.deepEqual(STARTING_DECKS.wreckna.defendFocus, ['immortality', 'graveyard']);
assert.deepEqual(STARTING_DECKS.wreckna.perkPhase, ['necronomicon', 'decay']);
const wrecknaFocus = applyGameCommand(wrecknaHotseat, { type: 'choose-focus', playerId: 'P1', focus: 'attack' });
assert.equal(wrecknaFocus.ok, true);
const wrecknaOpening = wrecknaFocus.ok ? applyGameCommand(wrecknaFocus.state, { type: 'choose-focus-card', playerId: 'P1', cardId: 'finger-of-death' }) : wrecknaFocus;
assert.equal(wrecknaOpening.ok, true);
if (wrecknaOpening.ok) {
  const openingIds = [...wrecknaOpening.state.players.P1.hand, ...wrecknaOpening.state.players.P1.deck].map((card) => card.cardId);
  assert.equal(openingIds.length, 10);
  assert.equal(openingIds.includes('lichdom'), true);
  assert.equal(openingIds.includes('finger-of-death'), true);
  assert.equal(openingIds.includes('test-phylactery'), false, 'Test Phylactery is absent from Wreckna\'s Deck.');
  assert.equal(openingIds.every((cardId) => [...STARTING_DECKS.wreckna.defaults, ...STARTING_DECKS.wreckna.attackFocus].includes(cardId)), true, 'Wreckna receives no generic filler Cards.');
}

const merylinHotseat = createHotseatTestState(false, 'merylin', 2);
assert.equal(merylinHotseat.players.P1.character, 'merylin', 'Merylin Pendragon is available in Hotseat test mode.');
assert.equal(merylinHotseat.players.P1.name, 'Merylin Pendragon');
assert.equal(merylinHotseat.players.P1.maxHp, 20);
assert.equal(merylinHotseat.players.P1.hp, 20);
assert.equal(merylinHotseat.players.P1.moveRange, 2);
assert.equal(merylinHotseat.players.P1.attackRange, 1, 'Merylin has melee Attack Range.');
assert.equal(merylinHotseat.phase, 'choosing-focus', 'Merylin uses the same opening Focus selection in test mode as in multiplayer.');
assert.equal(merylinHotseat.players.P1.hand.length, 0, 'Merylin starts test-mode deck setup with an empty Hand.');
assert.equal(merylinHotseat.players.P1.deck.length, 0, 'Merylin starts test-mode deck setup with an empty Deck.');
const merylinHotseatFocus = applyGameCommand(merylinHotseat, { type: 'choose-focus', playerId: 'P1', focus: 'attack' });
const merylinHotseatOpening = merylinHotseatFocus.ok ? applyGameCommand(merylinHotseatFocus.state, { type: 'choose-focus-card', playerId: 'P1', cardId: 'lightbringer' }) : merylinHotseatFocus;
assert.equal(merylinHotseatOpening.ok, true, 'Merylin can complete the same opening deck setup in test mode.');
if (merylinHotseatOpening.ok) {
  const openingCards = [...merylinHotseatOpening.state.players.P1.hand, ...merylinHotseatOpening.state.players.P1.deck].map((card) => card.cardId);
  assert.equal(openingCards.length, 10);
  assert.equal(openingCards.includes('carian-stance'), true, 'Carian Stance remains Merylin\'s reserved opening Card.');
  assert.equal(openingCards.includes('lightbringer'), true, 'The selected Focus Card is placed on top of Merylin\'s Deck.');
}
const merylinSwordcraftState = createHotseatTestState(true, 'merylin', 2);
merylinSwordcraftState.players.P1.position = { x: 2, y: 2 };
merylinSwordcraftState.players.P2.position = { x: 3, y: 2 };
merylinSwordcraftState.players.P1.hand = [{ instanceId: 'merylin-test-attack', cardId: 'attack-2' }];
assert.equal(applyGameCommand(merylinSwordcraftState, { type: 'attack', playerId: 'P1', cardInstanceId: 'merylin-test-attack', targetId: 'P2', targetKind: 'player' }).ok, false, 'Swordcraft prevents Merylin from using an Attack without Summon.');
assert.equal(grantMerylinSummon(merylinSwordcraftState, 'P1', 'test preparation'), true, 'A Merylin Card effect can grant Summon.');
assert.equal(merylinSwordcraftState.players.P1.merylinSummonActive, true);
const merylinSummonedAttack = applyGameCommand(merylinSwordcraftState, { type: 'attack', playerId: 'P1', cardInstanceId: 'merylin-test-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(merylinSummonedAttack.ok, true, 'An active Summon enables Merylin to use one Attack Card.');
if (merylinSummonedAttack.ok) assert.equal(merylinSummonedAttack.state.players.P1.merylinSummonActive, false, 'Using Merylin\'s Attack consumes the active Summon before any new Summon effect can be applied.');

const excaliburRangeState = createHotseatTestState(true, 'merylin', 2);
excaliburRangeState.phase = 'active'; excaliburRangeState.activePlayerId = 'P1'; excaliburRangeState.objects = []; excaliburRangeState.elevations = {};
excaliburRangeState.players.P1.position = { x: 2, y: 2 }; excaliburRangeState.players.P2.position = { x: 4, y: 2 };
excaliburRangeState.players.P1.hand = [{ instanceId: 'excalibur-direct-two', cardId: 'excalibur' }]; excaliburRangeState.players.P2.hand = [];
excaliburRangeState.players.P1.merylinSummonActive = true;
const excaliburAttack = applyGameCommand(excaliburRangeState, { type: 'attack', playerId: 'P1', cardInstanceId: 'excalibur-direct-two', targetId: 'P2', targetKind: 'player' });
assert.equal(excaliburAttack.ok, true, 'Excalibur can attack a target exactly two Squares away in a direct line.');
if (excaliburAttack.ok) {
  assert.equal(excaliburAttack.state.pendingAttack?.attackValue, 4, 'Excalibur increases from Attack Value 3 to 4 at Range 2.');
  const excaliburResolved = applyCommand(excaliburAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(excaliburResolved.ok, true);
  if (excaliburResolved.ok) assert.equal(excaliburResolved.state.players.P2.hand.some((card: any) => card.cardId === 'headache'), true, 'Excalibur adds Headache after combat.');
}

const excaliburTurnedPathState = createHotseatTestState(true, 'merylin', 2);
excaliburTurnedPathState.phase = 'active'; excaliburTurnedPathState.activePlayerId = 'P1'; excaliburTurnedPathState.objects = []; excaliburTurnedPathState.elevations = {};
excaliburTurnedPathState.players.P1.position = { x: 2, y: 2 }; excaliburTurnedPathState.players.P2.position = { x: 4, y: 3 };
excaliburTurnedPathState.players.P1.hand = [{ instanceId: 'excalibur-turned-two', cardId: 'excalibur' }]; excaliburTurnedPathState.players.P1.merylinSummonActive = true;
const excaliburTurnedPath = applyGameCommand(excaliburTurnedPathState, { type: 'attack', playerId: 'P1', cardInstanceId: 'excalibur-turned-two', targetId: 'P2', targetKind: 'player' });
assert.equal(excaliburTurnedPath.ok, false, 'Excalibur rejects a Range 2 target that would require changing direction.');
assert.equal(excaliburTurnedPath.state.players.P1.merylinSummonActive, true, 'An invalid Excalibur target does not consume Summon.');

const moonlightWaveState = createHotseatTestState(true, 'merylin', 3);
moonlightWaveState.phase = 'active'; moonlightWaveState.activePlayerId = 'P1'; moonlightWaveState.objects = [{ id: 'moonlight-first-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 2 } }]; moonlightWaveState.elevations = {};
moonlightWaveState.players.P1.position = { x: 2, y: 2 }; moonlightWaveState.players.P2.position = { x: 3, y: 2 }; moonlightWaveState.players.P3.position = { x: 5, y: 2 };
moonlightWaveState.players.P1.hand = [{ instanceId: 'moonlight-player-target', cardId: 'moonlight' }]; moonlightWaveState.players.P2.hand = [];
moonlightWaveState.players.P1.merylinSummonActive = true;
const moonlightAttack = applyGameCommand(moonlightWaveState, { type: 'attack', playerId: 'P1', cardInstanceId: 'moonlight-player-target', targetId: 'P2', targetKind: 'player' });
assert.equal(moonlightAttack.ok, true);
if (moonlightAttack.ok) {
  const secondSquareHp = moonlightAttack.state.players.P3.hp;
  const moonlightResolved = applyCommand(moonlightAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(moonlightResolved.ok, true);
  if (moonlightResolved.ok) {
    assert.equal(moonlightResolved.state.objects.some((object: any) => object.id === 'moonlight-first-box'), false, 'Moonlight destroys an Object crossed on its first wave Square.');
    assert.equal(moonlightResolved.state.players.P3.hp, secondSquareHp - 2, 'Moonlight deals 2 Damage on its second wave Square.');
    assert.equal(moonlightResolved.state.spellProjectiles.some((projectile: any) => projectile.style === 'moonwave' && projectile.path.length === 2), true, 'Moonlight emits a two-Square moonwave animation event.');
  }
}

const moonlightFirstSquareState = createHotseatTestState(true, 'merylin', 3);
moonlightFirstSquareState.phase = 'active'; moonlightFirstSquareState.activePlayerId = 'P1'; moonlightFirstSquareState.objects = []; moonlightFirstSquareState.elevations = {};
moonlightFirstSquareState.players.P1.position = { x: 2, y: 2 }; moonlightFirstSquareState.players.P2.position = { x: 3, y: 2 }; moonlightFirstSquareState.players.P3.position = { x: 4, y: 2 };
moonlightFirstSquareState.players.P1.hand = [{ instanceId: 'moonlight-first-square', cardId: 'moonlight' }]; moonlightFirstSquareState.players.P2.hand = []; moonlightFirstSquareState.players.P1.merylinSummonActive = true;
const moonlightFirstSquareAttack = applyGameCommand(moonlightFirstSquareState, { type: 'attack', playerId: 'P1', cardInstanceId: 'moonlight-first-square', targetId: 'P2', targetKind: 'player' });
assert.equal(moonlightFirstSquareAttack.ok, true);
if (moonlightFirstSquareAttack.ok) {
  const firstSquareHp = moonlightFirstSquareAttack.state.players.P3.hp;
  const moonlightFirstSquareResolved = applyCommand(moonlightFirstSquareAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(moonlightFirstSquareResolved.ok, true);
  if (moonlightFirstSquareResolved.ok) assert.equal(moonlightFirstSquareResolved.state.players.P3.hp, firstSquareHp - 1, 'Moonlight deals 1 Damage on its first wave Square.');
}

const moonlightWallState = createHotseatTestState(true, 'merylin', 2);
moonlightWallState.phase = 'active'; moonlightWallState.activePlayerId = 'P1'; moonlightWallState.elevations = {};
moonlightWallState.players.P1.position = { x: 2, y: 2 }; moonlightWallState.players.P2.position = { x: 5, y: 2 };
moonlightWallState.players.P1.hand = [{ instanceId: 'moonlight-wall-target', cardId: 'moonlight' }]; moonlightWallState.players.P1.merylinSummonActive = true;
moonlightWallState.objects = [
  { id: 'moonlight-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 2 } },
  { id: 'moonlight-behind-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 2 } },
];
const wallTargetHp = moonlightWallState.players.P2.hp;
const moonlightWallAttack = applyGameCommand(moonlightWallState, { type: 'attack', playerId: 'P1', cardInstanceId: 'moonlight-wall-target', targetId: 'moonlight-column', targetKind: 'object' });
assert.equal(moonlightWallAttack.ok, true, 'Moonlight can directly target a Wall Object.');
if (moonlightWallAttack.ok) {
  assert.equal(moonlightWallAttack.state.objects.some((object) => object.id === 'moonlight-column'), true, 'Moonlight does not destroy the directly struck Column.');
  assert.equal(moonlightWallAttack.state.objects.some((object) => object.id === 'moonlight-behind-box'), false, 'The moonwave destroys an Object behind the struck Wall.');
  assert.equal(moonlightWallAttack.state.players.P2.hp, wallTargetHp - 2, 'The second wave Square deals 2 Damage after a Wall Object target.');
}

const stingNearbyState = createHotseatTestState(true, 'merylin', 3);
stingNearbyState.phase = 'active'; stingNearbyState.activePlayerId = 'P1'; stingNearbyState.elevations = {};
stingNearbyState.players.P1.position = { x: 2, y: 2 }; stingNearbyState.players.P2.position = { x: 4, y: 2 }; stingNearbyState.players.P3.position = { x: 7, y: 7 };
stingNearbyState.objects = [{ id: 'sting-nearby-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 2 } }];
stingNearbyState.players.P1.hand = [{ instanceId: 'sting-nearby', cardId: 'sting' }];
stingNearbyState.players.P1.deck = [{ instanceId: 'sting-drawn-card', cardId: 'carian-stance' }]; stingNearbyState.players.P1.discard = []; stingNearbyState.players.P1.merylinSummonActive = true;
const stingNearbyAttack = applyGameCommand(stingNearbyState, { type: 'attack', playerId: 'P1', cardInstanceId: 'sting-nearby', targetId: 'sting-nearby-box', targetKind: 'object' });
assert.equal(stingNearbyAttack.ok, true, 'Sting can attack an adjacent Object while Summoned.');
if (stingNearbyAttack.ok) {
  assert.equal(stingNearbyAttack.state.players.P1.merylinSummonActive, true, 'Sting grants a fresh Summon when an enemy Character is within 2 Squares of Merylin.');
  assert.equal(stingNearbyAttack.state.players.P1.hand.some((card) => card.instanceId === 'sting-drawn-card'), true, 'Sting draws 1 Card when an enemy Character is within 2 Squares, even when Sting attacked an Object.');
  assert.equal(stingNearbyAttack.state.players.P1.discard.some((card) => card.instanceId === 'sting-nearby'), true, 'The nearby-enemy branch leaves the used Sting in Discard.');
}

const stingReturnState = createHotseatTestState(true, 'merylin', 2);
stingReturnState.phase = 'active'; stingReturnState.activePlayerId = 'P1'; stingReturnState.elevations = {};
stingReturnState.players.P1.position = { x: 2, y: 2 }; stingReturnState.players.P2.position = { x: 7, y: 7 };
stingReturnState.objects = [{ id: 'sting-return-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 2 } }];
stingReturnState.players.P1.hand = [{ instanceId: 'sting-return', cardId: 'sting' }]; stingReturnState.players.P1.deck = []; stingReturnState.players.P1.discard = []; stingReturnState.players.P1.merylinSummonActive = true;
const stingReturnAttack = applyGameCommand(stingReturnState, { type: 'attack', playerId: 'P1', cardInstanceId: 'sting-return', targetId: 'sting-return-box', targetKind: 'object' });
assert.equal(stingReturnAttack.ok, true);
if (stingReturnAttack.ok) {
  assert.equal(stingReturnAttack.state.players.P1.hand.some((card) => card.instanceId === 'sting-return'), true, 'Sting returns to its user\'s Hand when no living enemy Character is within 2 Squares.');
  assert.equal(stingReturnAttack.state.players.P1.merylinSummonActive, false, 'Returning Sting does not grant a new Summon.');
}

const lightbringerState = createHotseatTestState(true, 'merylin', 2);
lightbringerState.phase = 'active'; lightbringerState.activePlayerId = 'P1'; lightbringerState.objects = [];
lightbringerState.players.P1.position = { x: 2, y: 2 }; lightbringerState.players.P2.position = { x: 3, y: 2 };
lightbringerState.elevations = { C3: 1 };
lightbringerState.players.P1.hand = [{ instanceId: 'lightbringer-swap', cardId: 'lightbringer' }]; lightbringerState.players.P1.merylinSummonActive = true;
lightbringerState.players.P2.hand = [{ instanceId: 'lightbringer-defense', cardId: 'defend-1' }];
const lightbringerAttack = applyGameCommand(lightbringerState, { type: 'attack', playerId: 'P1', cardInstanceId: 'lightbringer-swap', targetId: 'P2', targetKind: 'player' });
assert.equal(lightbringerAttack.ok, true);
const lightbringerDefense = lightbringerAttack.ok ? applyGameCommand(lightbringerAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'lightbringer-defense' }) : lightbringerAttack;
assert.equal(lightbringerDefense.ok, true, 'The Defender can lock a Defend Card before Lightbringer offers its swap.');
if (lightbringerDefense.ok) {
  assert.equal(lightbringerDefense.state.phase as string, 'choosing-lightbringer-swap');
  assert.equal(lightbringerDefense.state.combatReveal, null, 'The chosen Defend Card is not revealed before the Lightbringer decision.');
}
const lightbringerSwap = lightbringerDefense.ok ? applyGameCommand(lightbringerDefense.state, { type: 'lightbringer-swap-decision', playerId: 'P1', swap: true }) : lightbringerDefense;
assert.equal(lightbringerSwap.ok, true, 'Lightbringer can choose to swap places after the target locks their defense.');
if (lightbringerSwap.ok) {
  assert.deepEqual(lightbringerSwap.state.players.P1.position, { x: 3, y: 2 }, 'Lightbringer moves Merylin onto the target\'s original Square.');
  assert.deepEqual(lightbringerSwap.state.players.P2.position, { x: 2, y: 2 }, 'Lightbringer moves the target onto Merylin\'s original Square.');
  assert.equal(lightbringerSwap.state.players.P1.visualMovement?.kind, 'lightbringer-swap', 'Merylin uses the fast swap presentation.');
  assert.equal(lightbringerSwap.state.players.P2.visualMovement?.kind, 'lightbringer-swap', 'The Defender uses the fast swap presentation.');
  assert.equal(lightbringerSwap.state.pendingAttack?.attackValue, 6, 'Lightbringer adds a doubled base High Ground bonus of 2 to its Attack Value 4 after swapping onto High Ground.');
  assert.equal(lightbringerSwap.state.pendingAttack?.attackModifiers?.some((modifier) => modifier.value === 2 && modifier.source.includes('High Ground')), true, 'Lightbringer records its High Ground x2 as one additive +2 modifier.');
}

const frostmourneState = createHotseatTestState(true, 'merylin', 2);
frostmourneState.phase = 'active'; frostmourneState.activePlayerId = 'P1'; frostmourneState.objects = []; frostmourneState.elevations = {};
frostmourneState.players.P1.position = { x: 2, y: 2 }; frostmourneState.players.P2.position = { x: 3, y: 2 };
frostmourneState.players.P1.hand = [{ instanceId: 'frostmourne-use', cardId: 'frostmourne' }]; frostmourneState.players.P1.deck = []; frostmourneState.players.P1.discard = []; frostmourneState.players.P1.merylinSummonActive = true;
frostmourneState.players.P2.hand = []; frostmourneState.players.P2.deck = [{ instanceId: 'frostmourne-target-deck', cardId: 'attack-2' }]; frostmourneState.players.P2.discard = [];
const frostmourneAttack = applyGameCommand(frostmourneState, { type: 'attack', playerId: 'P1', cardInstanceId: 'frostmourne-use', targetId: 'P2', targetKind: 'player' });
assert.equal(frostmourneAttack.ok, true);
if (frostmourneAttack.ok) {
  const frostmourneCombat = applyCommand(frostmourneAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(frostmourneCombat.ok, true);
  if (frostmourneCombat.ok) {
    assert.equal(frostmourneCombat.state.players.P2.deck.at(-1)?.cardId, 'exhaust', 'Frostmourne adds Exhaust to the top of its character target\'s Deck after combat.');
    assert.equal(frostmourneCombat.state.players.P2.knownTopCardId, 'exhaust', 'Frostmourne reveals the known Exhaust on top of the target Deck.');
    assert.equal(frostmourneCombat.state.phase, 'choosing-frostmourne', 'Frostmourne offers its optional Hit Point sacrifice after combat.');
    const frostmournePaid = applyCommand(frostmourneCombat.state, { type: 'frostmourne-decision', playerId: 'P1', use: true });
    assert.equal(frostmournePaid.ok, true);
    if (frostmournePaid.ok) {
      assert.equal(frostmournePaid.state.players.P1.hp, 19, 'Frostmourne sacrifices 1 Hit Point from Merylin.');
      assert.equal(frostmournePaid.state.players.P1.actionsRemaining, 2, 'Frostmourne restores 1 Action after the Attack spent one.');
      assert.equal(frostmournePaid.state.players.P1.merylinSummonActive, true, 'Paying Frostmourne\'s sacrifice grants Summon for Merylin\'s next Attack.');
      assert.equal(frostmournePaid.state.players.P1.deck.at(-1)?.instanceId, 'frostmourne-use', 'The exact used Frostmourne is placed on top of Merylin\'s Deck.');
      assert.equal(frostmournePaid.state.players.P1.knownTopCardId, 'frostmourne');
    }
  }
}

const decisiveBlockState = createHotseatTestState(true, 'merylin', 2);
decisiveBlockState.phase = 'active'; decisiveBlockState.activePlayerId = 'P1'; decisiveBlockState.objects = []; decisiveBlockState.elevations = {};
decisiveBlockState.players.P1.position = { x: 2, y: 2 }; decisiveBlockState.players.P2.position = { x: 3, y: 2 };
decisiveBlockState.players.P1.hand = [{ instanceId: 'decisive-frostmourne', cardId: 'frostmourne' }]; decisiveBlockState.players.P1.merylinSummonActive = true;
decisiveBlockState.players.P2.hand = [{ instanceId: 'decisive-block-defense', cardId: 'decisive-block' }]; decisiveBlockState.players.P2.deck = [];
const decisiveTargetHp = decisiveBlockState.players.P2.hp;
const decisiveAttack = applyGameCommand(decisiveBlockState, { type: 'attack', playerId: 'P1', cardInstanceId: 'decisive-frostmourne', targetId: 'P2', targetKind: 'player' });
assert.equal(decisiveAttack.ok, true);
if (decisiveAttack.ok) {
  const decisiveDefense = applyCommand(decisiveAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'decisive-block-defense' });
  assert.equal(decisiveDefense.ok, true);
  if (decisiveDefense.ok) {
    assert.equal(decisiveDefense.state.players.P2.hp, decisiveTargetHp - 2, 'Decisive Block applies Defend Value 3 against Frostmourne Attack Value 5.');
    assert.equal(decisiveDefense.state.players.P2.deck.some((card) => card.cardId === 'exhaust'), false, 'Decisive Block cancels Frostmourne\'s Attack card effect.');
    assert.notEqual(decisiveDefense.state.phase, 'choosing-frostmourne', 'Decisive Block also cancels Frostmourne\'s optional recovery effect.');
  }
}

const redirectPriorityState = createHotseatTestState(false, 'shinobi', 2);
redirectPriorityState.phase = 'active'; redirectPriorityState.activePlayerId = 'P1'; redirectPriorityState.elevations = { B3: 1 };
redirectPriorityState.players.P1.position = { x: 2, y: 2 }; redirectPriorityState.players.P2.position = { x: 3, y: 2 }; redirectPriorityState.players.P2.character = 'merylin';
redirectPriorityState.players.P1.lightsaberBuff = true;
redirectPriorityState.players.P1.hand = [{ instanceId: 'redirect-hello-there', cardId: 'hello-there' }];
redirectPriorityState.players.P2.hand = [{ instanceId: 'redirect-defense', cardId: 'redirect' }]; redirectPriorityState.players.P2.pinnedStacks = 1;
redirectPriorityState.objects = [
  { id: 'redirect-combat-object', name: 'Combat Object', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 1 } },
  { id: 'redirect-effect-object', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 4, y: 2 } },
  { id: 'redirect-status-object', name: "Da Orkk's Shield", kind: 'orkk-shield', hp: 3, maxHp: 3, position: { x: 3, y: 3 }, ownerId: 'P1' },
];
const redirectTargetHp = redirectPriorityState.players.P2.hp;
const redirectAttack = applyGameCommand(redirectPriorityState, { type: 'attack', playerId: 'P1', cardInstanceId: 'redirect-hello-there', targetId: 'P2', targetKind: 'player' });
assert.equal(redirectAttack.ok, true);
if (redirectAttack.ok) {
  const redirectDefense = applyCommand(redirectAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'redirect-defense' });
  assert.equal(redirectDefense.ok, true);
  if (redirectDefense.ok) {
    assert.equal(redirectDefense.state.combatReveal?.defendBase, 2, 'Redirect has base Defend Value 2.');
    assert.equal(redirectDefense.state.players.P2.hp, redirectTargetHp - 1, 'Redirect blocks 1 combat Damage first and 1 post-combat effect Damage second.');
    assert.equal(redirectDefense.state.objects.some((object) => object.id === 'redirect-combat-object'), false, 'The first adjacent Object is destroyed after absorbing the redirected combat Damage.');
    assert.equal(redirectDefense.state.objects.some((object) => object.id === 'redirect-effect-object'), true, 'An adjacent Column absorbs redirected post-combat effect Damage without being destroyed.');
    assert.equal(redirectDefense.state.objects.some((object) => object.id === 'redirect-status-object'), false, 'The third adjacent Object is destroyed to block the first Attack-card Status effect.');
    assert.equal(redirectDefense.state.players.P2.hand.some((card) => card.cardId === 'headache'), false, 'Redirect prevents Hello There from adding Headache after using its third adjacent Object.');
    assert.equal(redirectDefense.state.objectPushAnimations.filter((event) => event.objectCallout?.text === 'Redirect (box)').length, 1, 'A Box consumed by Redirect carries a synchronized object callout on its destruction event.');
    assert.equal(redirectDefense.state.objectPushAnimations.filter((event) => event.objectCallout?.text === 'Redirect (column)').length, 1, 'A Column consumed by Redirect carries a synchronized Column callout on its destruction event.');
    assert.equal(redirectDefense.state.objectPushAnimations.filter((event) => event.objectCallout?.text === 'Redirect (Shield)').length, 1, "Da Orkk's Shield carries a synchronized Shield callout when consumed by Redirect.");
  }
}

const redirectCarryState = createHotseatTestState(false, 'john-christ', 2);
redirectCarryState.phase = 'active'; redirectCarryState.activePlayerId = 'P1'; redirectCarryState.elevations = {}; redirectCarryState.objects = [{ id: 'redirect-only-object', name: 'Only Object', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 1 } }];
redirectCarryState.players.P1.position = { x: 2, y: 2 }; redirectCarryState.players.P1.character = 'spectre'; redirectCarryState.players.P1.spectreAttackBonus = -1; redirectCarryState.players.P2.position = { x: 3, y: 2 }; redirectCarryState.players.P2.character = 'merylin';
redirectCarryState.players.P2.merylinSummonActive = true; redirectCarryState.players.P2.merylinSummonedDefenseBonus = 1;
redirectCarryState.players.P1.hand = [{ instanceId: 'redirect-enforce', cardId: 'enforce' }];
redirectCarryState.players.P2.hand = [{ instanceId: 'redirect-carry-defense', cardId: 'redirect' }];
const redirectCarryAttack = applyGameCommand(redirectCarryState, { type: 'attack', playerId: 'P1', cardInstanceId: 'redirect-enforce', targetId: 'P2', targetKind: 'player' });
assert.equal(redirectCarryAttack.ok, true);
if (redirectCarryAttack.ok) {
  const redirectCarryDefense = applyCommand(redirectCarryAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'redirect-carry-defense' });
  assert.equal(redirectCarryDefense.ok, true);
  if (redirectCarryDefense.ok) {
    assert.equal(redirectCarryDefense.state.objects.some((object) => object.id === 'redirect-only-object'), false, 'When no combat or effect Damage occurs, the first adjacent Object carries forward to the Status stage and is destroyed.');
    assert.equal(redirectCarryDefense.state.players.P2.hand.some((card) => card.cardId === 'panic'), false, 'The carried-forward Redirect Object blocks the first Status effect.');
    assert.equal(redirectCarryDefense.state.players.P2.hand.some((card) => card.cardId === 'headache'), true, 'Redirect blocks exactly one Status effect; later Status effects still apply.');
  }
}

const tacticianHighgroundState = createHotseatTestState(false, 'shinobi', 2);
tacticianHighgroundState.phase = 'active'; tacticianHighgroundState.activePlayerId = 'P1'; tacticianHighgroundState.objects = []; tacticianHighgroundState.elevations = { E5: 1 };
tacticianHighgroundState.players.P1.position = { x: 3, y: 4 }; tacticianHighgroundState.players.P2.position = { x: 4, y: 4 }; tacticianHighgroundState.players.P2.character = 'merylin';
tacticianHighgroundState.players.P1.hand = [{ instanceId: 'tactician-highground-attack', cardId: 'attack-3' }]; tacticianHighgroundState.players.P1.deck = [];
tacticianHighgroundState.players.P2.hand = [{ instanceId: 'tactician-highground-defense', cardId: 'tactician' }];
const tacticianHighgroundAttack = applyGameCommand(tacticianHighgroundState, { type: 'attack', playerId: 'P1', cardInstanceId: 'tactician-highground-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(tacticianHighgroundAttack.ok, true);
if (tacticianHighgroundAttack.ok) {
  const tacticianHighgroundDefense = applyCommand(tacticianHighgroundAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'tactician-highground-defense' });
  assert.equal(tacticianHighgroundDefense.ok, true);
  if (tacticianHighgroundDefense.ok) {
    assert.equal(tacticianHighgroundDefense.state.combatReveal?.defendTotal, 3, 'Tactician has Value 3 when Merylin is orthogonally adjacent to a High Ground Square.');
    assert.equal(tacticianHighgroundDefense.state.players.P1.deck.some((card) => card.cardId === 'exhaust'), false, 'Empowered Tactician does not add Exhaust.');
  }
}

const tacticianColumnState = createHotseatTestState(false, 'shinobi', 2);
tacticianColumnState.phase = 'active'; tacticianColumnState.activePlayerId = 'P1'; tacticianColumnState.elevations = {};
tacticianColumnState.players.P1.position = { x: 3, y: 4 }; tacticianColumnState.players.P2.position = { x: 4, y: 4 }; tacticianColumnState.players.P2.character = 'merylin';
tacticianColumnState.objects = [{ id: 'tactician-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 4, y: 3 } }];
tacticianColumnState.players.P1.hand = [{ instanceId: 'tactician-column-attack', cardId: 'attack-3' }]; tacticianColumnState.players.P2.hand = [{ instanceId: 'tactician-column-defense', cardId: 'tactician' }];
const tacticianColumnAttack = applyGameCommand(tacticianColumnState, { type: 'attack', playerId: 'P1', cardInstanceId: 'tactician-column-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(tacticianColumnAttack.ok, true);
if (tacticianColumnAttack.ok) {
  const tacticianColumnDefense = applyCommand(tacticianColumnAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'tactician-column-defense' });
  assert.equal(tacticianColumnDefense.ok, true);
  if (tacticianColumnDefense.ok) assert.equal(tacticianColumnDefense.state.combatReveal?.defendTotal, 3, 'An orthogonally adjacent Column empowers Tactician.');
}

const tacticianStandingHighState = createHotseatTestState(false, 'shinobi', 2);
tacticianStandingHighState.phase = 'active'; tacticianStandingHighState.activePlayerId = 'P1'; tacticianStandingHighState.objects = []; tacticianStandingHighState.elevations = { D5: 1, E5: 1 };
tacticianStandingHighState.players.P1.position = { x: 3, y: 4 }; tacticianStandingHighState.players.P2.position = { x: 4, y: 4 }; tacticianStandingHighState.players.P2.character = 'merylin';
tacticianStandingHighState.players.P1.hand = [{ instanceId: 'tactician-standing-high-attack', cardId: 'attack-3' }]; tacticianStandingHighState.players.P2.hand = [{ instanceId: 'tactician-standing-high-defense', cardId: 'tactician' }];
const tacticianStandingHighAttack = applyGameCommand(tacticianStandingHighState, { type: 'attack', playerId: 'P1', cardInstanceId: 'tactician-standing-high-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(tacticianStandingHighAttack.ok, true);
if (tacticianStandingHighAttack.ok) {
  const tacticianStandingHighDefense = applyCommand(tacticianStandingHighAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'tactician-standing-high-defense' });
  assert.equal(tacticianStandingHighDefense.ok, true);
  if (tacticianStandingHighDefense.ok) assert.equal(tacticianStandingHighDefense.state.combatReveal?.defendTotal, 1, 'Tactician remains at its base Value 1 when Merylin herself is standing on High Ground.');
}

const tacticianExhaustState = createHotseatTestState(false, 'shinobi', 2);
tacticianExhaustState.phase = 'active'; tacticianExhaustState.activePlayerId = 'P1'; tacticianExhaustState.objects = []; tacticianExhaustState.elevations = { E6: 1 };
tacticianExhaustState.players.P1.position = { x: 3, y: 4 }; tacticianExhaustState.players.P2.position = { x: 4, y: 4 }; tacticianExhaustState.players.P2.character = 'merylin';
tacticianExhaustState.players.P1.hand = [{ instanceId: 'tactician-exhaust-attack', cardId: 'attack-3' }]; tacticianExhaustState.players.P1.deck = [];
tacticianExhaustState.players.P2.hand = [{ instanceId: 'tactician-exhaust-defense', cardId: 'tactician' }];
const tacticianExhaustAttack = applyGameCommand(tacticianExhaustState, { type: 'attack', playerId: 'P1', cardInstanceId: 'tactician-exhaust-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(tacticianExhaustAttack.ok, true);
if (tacticianExhaustAttack.ok) {
  const tacticianExhaustDefense = applyCommand(tacticianExhaustAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'tactician-exhaust-defense' });
  assert.equal(tacticianExhaustDefense.ok, true);
  if (tacticianExhaustDefense.ok) {
    assert.equal(tacticianExhaustDefense.state.combatReveal?.defendTotal, 1, 'A diagonally adjacent High Ground Square does not empower Tactician above its base Value 1.');
    assert.equal(tacticianExhaustDefense.state.players.P1.deck.at(-1)?.cardId, 'exhaust', 'Unempowered Tactician adds Exhaust on top of the attacker\'s Deck.');
    assert.equal(tacticianExhaustDefense.state.players.P1.knownTopCardId, 'exhaust');
  }
}

const yamatoRetaliationState = createHotseatTestState(false, 'shinobi', 2);
yamatoRetaliationState.phase = 'active'; yamatoRetaliationState.activePlayerId = 'P1'; yamatoRetaliationState.objects = []; yamatoRetaliationState.elevations = {};
yamatoRetaliationState.players.P1.position = { x: 3, y: 3 }; yamatoRetaliationState.players.P2.position = { x: 4, y: 3 }; yamatoRetaliationState.players.P2.character = 'merylin';
yamatoRetaliationState.players.P1.hand = [{ instanceId: 'yamato-retaliation-attack', cardId: 'attack-3' }]; yamatoRetaliationState.players.P2.hand = [{ instanceId: 'yamato-retaliation-defense', cardId: 'yamato' }];
const yamatoRetaliationAttack = applyGameCommand(yamatoRetaliationState, { type: 'attack', playerId: 'P1', cardInstanceId: 'yamato-retaliation-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(yamatoRetaliationAttack.ok, true);
if (yamatoRetaliationAttack.ok) {
  const yamatoChoice = applyGameCommand(yamatoRetaliationAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'yamato-retaliation-defense' });
  assert.equal(yamatoChoice.ok, true);
  if (yamatoChoice.ok) {
    assert.equal(yamatoChoice.state.phase as string, 'choosing-yamato-move', 'Yamato pauses combat for its optional before-combat move.');
    const attackerHp = yamatoChoice.state.players.P1.hp;
    const yamatoStayed = applyGameCommand(yamatoChoice.state, { type: 'yamato-move', playerId: 'P2', to: null });
    assert.equal(yamatoStayed.ok, true);
    if (yamatoStayed.ok) {
      const resolved = JSON.parse(yamatoStayed.state.combatReveal!.deferredAfterCombatState!);
      assert.equal(resolved.players.P1.hp, attackerHp - 2, 'After losing combat, Yamato deals 2 Damage to each adjacent enemy.');
      assert.equal(resolved.players.P2.merylinSummonActive, true, 'Yamato grants Summon after a normally resolved combat.');
      assert.equal(yamatoStayed.state.combatReveal?.combatWinnerId, 'P1', 'Yamato uses final amplified combat values to determine whether combat was lost.');
    }
  }
}

const yamatoForfeitState = createHotseatTestState(false, 'magician', 2);
yamatoForfeitState.phase = 'active'; yamatoForfeitState.activePlayerId = 'P1'; yamatoForfeitState.objects = []; yamatoForfeitState.elevations = {};
yamatoForfeitState.players.P1.position = { x: 2, y: 2 }; yamatoForfeitState.players.P2.position = { x: 4, y: 2 }; yamatoForfeitState.players.P2.character = 'merylin';
yamatoForfeitState.players.P1.hand = [{ instanceId: 'yamato-forfeit-attack', cardId: 'attack-3' }]; yamatoForfeitState.players.P2.hand = [{ instanceId: 'yamato-forfeit-defense', cardId: 'yamato' }];
const yamatoForfeitAttack = applyGameCommand(yamatoForfeitState, { type: 'attack', playerId: 'P1', cardInstanceId: 'yamato-forfeit-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(yamatoForfeitAttack.ok, true);
if (yamatoForfeitAttack.ok) {
  const yamatoChoice = applyGameCommand(yamatoForfeitAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'yamato-forfeit-defense' });
  assert.equal(yamatoChoice.ok, true);
  if (yamatoChoice.ok) {
    const hpBefore = yamatoChoice.state.players.P2.hp;
    const yamatoMoved = applyGameCommand(yamatoChoice.state, { type: 'yamato-move', playerId: 'P2', to: { x: 5, y: 2 } });
    assert.equal(yamatoMoved.ok, true);
    if (yamatoMoved.ok) {
      assert.equal((yamatoMoved.state.combatReveal as any)?.forfeitReason, 'Combat forfeited: out of range');
      const resolved = JSON.parse(yamatoMoved.state.combatReveal!.deferredAfterCombatState!);
      assert.equal(resolved.players.P2.hp, hpBefore, 'Out-of-range Yamato forfeiture deals no combat Damage.');
      assert.equal(resolved.players.P2.merylinSummonActive, true, 'Yamato still grants Summon when movement forfeits combat.');
      assert.equal(resolved.players.P2.discard.some((card: any) => card.cardId === 'yamato'), true, 'Yamato is discarded after the forfeiture.');
      assert.equal(resolved.players.P1.discard.some((card: any) => card.cardId === 'attack-3'), true, 'The revealed Attack Card remains discarded after the forfeiture.');
    }
  }
}

const oracleRevealState = createHotseatTestState(false, 'shinobi', 2);
oracleRevealState.phase = 'active'; oracleRevealState.activePlayerId = 'P1'; oracleRevealState.objects = []; oracleRevealState.elevations = {};
oracleRevealState.players.P1.position = { x: 3, y: 3 }; oracleRevealState.players.P2.position = { x: 4, y: 3 }; oracleRevealState.players.P2.character = 'merylin';
oracleRevealState.players.P1.hand = [{ instanceId: 'oracle-reveal-attack', cardId: 'attack-2' }];
oracleRevealState.players.P2.hand = [{ instanceId: 'oracle-reveal-defense', cardId: 'oracle' }, { instanceId: 'oracle-other-defense', cardId: 'defend-1' }];
const oracleRevealAttack = applyGameCommand(oracleRevealState, { type: 'attack', playerId: 'P1', cardInstanceId: 'oracle-reveal-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(oracleRevealAttack.ok, true);
if (oracleRevealAttack.ok) {
  const oracleReveal = applyGameCommand(oracleRevealAttack.state, { type: 'oracle-reveal', playerId: 'P2' });
  assert.equal(oracleReveal.ok, true);
  if (oracleReveal.ok) {
    assert.equal(oracleReveal.state.players.P2.hand.find((card) => card.cardId === 'oracle')?.oracleValue, 2, 'Oracle permanently loses 1 base Defend Value when it reveals an Attack Card.');
    assert.equal((oracleReveal.state.pendingAttack as any).oracleAttackRevealed, true, 'The current Attack Card becomes revealed to Oracle.');
    const blockedOracle = applyGameCommand(oracleReveal.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'oracle-reveal-defense' });
    assert.equal(blockedOracle.ok, false, 'Oracle cannot Defend against the Attack Card it revealed.');
    const otherDefense = applyGameCommand(oracleReveal.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'oracle-other-defense' });
    assert.equal(otherDefense.ok, true, 'Merylin may use another Defend Card after Oracle reveals the Attack.');
  }
}

const oracleDefenseState = createHotseatTestState(false, 'shinobi', 2);
oracleDefenseState.phase = 'active'; oracleDefenseState.activePlayerId = 'P1'; oracleDefenseState.objects = []; oracleDefenseState.elevations = {};
oracleDefenseState.players.P1.position = { x: 3, y: 3 }; oracleDefenseState.players.P2.position = { x: 4, y: 3 }; oracleDefenseState.players.P2.character = 'merylin';
oracleDefenseState.players.P1.hand = [{ instanceId: 'oracle-defense-attack', cardId: 'attack-2' }, { instanceId: 'oracle-hidden-1', cardId: 'attack-2' }, { instanceId: 'oracle-hidden-2', cardId: 'defend-1' }, { instanceId: 'oracle-hidden-3', cardId: 'headache' }, { instanceId: 'oracle-hidden-4', cardId: 'attack-3' }];
oracleDefenseState.players.P2.hand = [{ instanceId: 'oracle-defense', cardId: 'oracle' }];
const oracleDefenseAttack = applyGameCommand(oracleDefenseState, { type: 'attack', playerId: 'P1', cardInstanceId: 'oracle-defense-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(oracleDefenseAttack.ok, true);
if (oracleDefenseAttack.ok) {
  const oracleDefense = applyCommand(oracleDefenseAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'oracle-defense' });
  assert.equal(oracleDefense.ok, true);
  if (oracleDefense.ok) {
    assert.equal(oracleDefense.state.combatReveal?.defendBase, 3, 'Oracle begins with base Defend Value 3.');
    assert.equal(oracleDefense.state.players.P1.hand.filter((card) => card.revealedToOpponent).length, 3, 'Oracle reveals X attacker Hand Cards using its current base Defend Value for X.');
  }
}

const oracleForcedState = createHotseatTestState(false, 'shinobi', 2);
oracleForcedState.phase = 'active'; oracleForcedState.activePlayerId = 'P1'; oracleForcedState.objects = []; oracleForcedState.elevations = {};
oracleForcedState.players.P1.position = { x: 3, y: 3 }; oracleForcedState.players.P2.position = { x: 4, y: 3 }; oracleForcedState.players.P2.character = 'merylin';
oracleForcedState.players.P1.hand = [{ instanceId: 'oracle-forced-attack', cardId: 'attack-2' }];
oracleForcedState.players.P2.hand = [{ instanceId: 'oracle-forced-defense', cardId: 'oracle', oracleValue: 1 }, { instanceId: 'oracle-forced-other', cardId: 'defend-1' }];
const oracleForcedAttack = applyGameCommand(oracleForcedState, { type: 'attack', playerId: 'P1', cardInstanceId: 'oracle-forced-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(oracleForcedAttack.ok, true);
if (oracleForcedAttack.ok) {
  assert.equal(applyGameCommand(oracleForcedAttack.state, { type: 'pass-defense', playerId: 'P2' }).ok, false, 'Take the hit is unavailable when Oracle began combat at Value 1.');
  assert.equal(applyGameCommand(oracleForcedAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'oracle-forced-other' }).ok, false, 'Other Defend Cards are unavailable when Oracle began combat at Value 1.');
  const forcedOracle = applyCommand(oracleForcedAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'oracle-forced-defense' });
  assert.equal(forcedOracle.ok, true);
  if (forcedOracle.ok) {
    assert.equal(forcedOracle.state.combatReveal?.defendBase, 1, 'Forced Oracle Defends with its current base Value of 1.');
    const discardedOracle = forcedOracle.state.players.P2.discard.find((card) => card.instanceId === 'oracle-forced-defense');
    assert.equal(discardedOracle?.oracleValue, undefined, 'Oracle clears its reduced base Value when discarded after defending.');
    assert.equal(discardedOracle ? cardBaseValue(discardedOracle) : 0, 3, 'A discarded Oracle resets to its default base Defend Value.');
  }
}

const oracleManualDiscardState = createHotseatTestState(false, 'merylin', 2);
oracleManualDiscardState.phase = 'choosing-end-discard'; oracleManualDiscardState.activePlayerId = 'P1';
oracleManualDiscardState.players.P1.hand = [{ instanceId: 'oracle-manual-discard', cardId: 'oracle', oracleValue: 1 }];
const oracleManualDiscard = applyGameCommand(oracleManualDiscardState, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'oracle-manual-discard' });
assert.equal(oracleManualDiscard.ok, true, 'Oracle can be discarded through a non-combat discard route.');
if (oracleManualDiscard.ok) {
  const discardedOracle = oracleManualDiscard.state.players.P1.discard.find((card) => card.instanceId === 'oracle-manual-discard');
  assert.equal(discardedOracle?.oracleValue, undefined, 'Oracle also resets when discarded for a reason other than defending.');
  assert.equal(discardedOracle ? cardBaseValue(discardedOracle) : 0, 3);
}

const carianLevelOneState = createHotseatTestState(true, 'merylin', 2);
carianLevelOneState.phase = 'active'; carianLevelOneState.activePlayerId = 'P1';
carianLevelOneState.players.P1.deck = [{ instanceId: 'carian-draw', cardId: 'defend-1' }];
const carianLevelOneCard = ensureCardInHand(carianLevelOneState, 'P1', 'carian-stance');
const carianLevelOne = applyGameCommand(carianLevelOneState, { type: 'play-perk', playerId: 'P1', cardInstanceId: carianLevelOneCard.instanceId, destination: 'direct' });
assert.equal(carianLevelOne.ok, true);
if (carianLevelOne.ok) {
  assert.equal(carianLevelOne.state.players.P1.hand.some((card) => card.instanceId === 'carian-draw'), true, 'Carian Stance level 1 draws 1 Card.');
  assert.equal(carianLevelOne.state.players.P1.merylinSummonActive, true, 'Carian Stance level 1 grants Summon.');
  assert.equal(carianLevelOne.state.players.P1.merylinSummonedDefenseBonus ?? 0, 0, 'Level 1 does not grant the level 2 DEF bonus.');
}

const windwalkerLevelOneState = createHotseatTestState(true, 'merylin', 2);
windwalkerLevelOneState.phase = 'active'; windwalkerLevelOneState.activePlayerId = 'P1';
const windwalkerInHand = ensureCardInHand(windwalkerLevelOneState, 'P1', 'windwalker-stance');
const windwalkerLevelOne = applyGameCommand(windwalkerLevelOneState, { type: 'play-perk', playerId: 'P1', cardInstanceId: windwalkerInHand.instanceId, destination: 'direct' });
assert.equal(windwalkerLevelOne.ok, true);
if (windwalkerLevelOne.ok) {
  assert.equal(windwalkerLevelOne.state.players.P1.windwalkerMoveBonus, 1, 'Windwalker Stance level 1 grants +1 MOV until turn end.');
  assert.equal(windwalkerLevelOne.state.players.P1.freeMoveUsed, true, 'A movement-granting Perk automatically uses Free Move + Draw first.');
  assert.equal(windwalkerLevelOne.state.players.P1.movementRemaining, 3, 'Windwalker Stance adds its movement after automatic Free Move movement.');
  assert.equal(windwalkerLevelOne.state.players.P1.merylinSummonActive, true, 'Windwalker Stance level 1 grants Summon.');
  assert.equal(windwalkerLevelOne.state.players.P1.windwalkerUnrestrictedMovement, undefined, 'Level 1 does not grant unrestricted movement.');
}

const windwalkerLevelThreeState = createHotseatTestState(true, 'merylin', 2);
windwalkerLevelThreeState.phase = 'active'; windwalkerLevelThreeState.activePlayerId = 'P1'; windwalkerLevelThreeState.elevations = { B1: 1, C1: -1, D1: 1 };
windwalkerLevelThreeState.players.P1.position = { x: 1, y: 0 }; windwalkerLevelThreeState.players.P1.movementRemaining = 4; windwalkerLevelThreeState.players.P1.freeMoveUsed = true;
windwalkerLevelThreeState.players.P2.position = { x: 3, y: 0 };
windwalkerLevelThreeState.objects = [{ id: 'windwalker-wall', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 0 } }, { id: 'windwalker-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 0 } }];
windwalkerLevelThreeState.players.P1.spellEcho = [null, null, { instanceId: 'windwalker-level-three', cardId: 'windwalker-stance' }];
const windwalkerLevelThree = applyGameCommand(windwalkerLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(windwalkerLevelThree.ok, true);
if (windwalkerLevelThree.ok) {
  assert.equal(windwalkerLevelThree.state.players.P1.windwalkerMoveBonus, 2, 'Windwalker Stance Level 3 inherits the +2 MOV bonus.');
  assert.equal(windwalkerLevelThree.state.players.P1.windwalkerUnrestrictedMovement, true, 'Windwalker Stance Level 3 enables adjacent traversal for 1 MOV per step.');
  assert.equal(applyGameCommand(windwalkerLevelThree.state, { type: 'move', playerId: 'P1', to: { x: 4, y: 0 } }).ok, false, 'Windwalker cannot end movement on an occupied Square.');
  const crossedEverything = applyGameCommand(windwalkerLevelThree.state, { type: 'move', playerId: 'P1', to: { x: 5, y: 0 } });
  assert.equal(crossedEverything.ok, true);
  if (crossedEverything.ok) {
    assert.deepEqual(crossedEverything.state.players.P1.position, { x: 5, y: 0 }, 'Windwalker follows a route to an empty destination.');
    assert.equal(crossedEverything.state.players.P1.movementRemaining, 2, 'Windwalker spends 4 MOV for the four adjacent steps.');
    assert.equal(crossedEverything.state.players.P1.visualMovement?.path.some((cell) => cell.x === 2 && cell.y === 0), false, 'Windwalker routes around the Column instead of crossing it.');
  }
}

const carianLevelThreeState = createHotseatTestState(true, 'merylin', 2);
carianLevelThreeState.phase = 'active'; carianLevelThreeState.activePlayerId = 'P1';
carianLevelThreeState.players.P1.hand = [];
carianLevelThreeState.players.P1.spellEcho = [null, null, { instanceId: 'carian-level-three', cardId: 'carian-stance' }];
carianLevelThreeState.players.P1.movementRemaining = 0; carianLevelThreeState.players.P1.movementSpentThisTurn = 1;
const carianLevelThree = applyGameCommand(carianLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(carianLevelThree.ok, true);
if (carianLevelThree.ok) {
  assert.equal(carianLevelThree.state.players.P1.movementRemaining, 0, 'Carian Stance level 3 no longer restores Movement.');
  assert.equal(carianLevelThree.state.players.P1.movementSpentThisTurn, 1);
  assert.equal(carianLevelThree.state.players.P1.merylinSummonedDefenseBonus, 1, 'Level 3 includes the level 2 while-Summoned DEF bonus.');
  assert.equal(carianLevelThree.state.players.P1.carianReturnNextDefend, true, 'Level 3 marks Merylin\'s next Defend Card to return to Hand.');
}

const carianNoSpentMovementState = createHotseatTestState(true, 'merylin', 2);
carianNoSpentMovementState.phase = 'active'; carianNoSpentMovementState.activePlayerId = 'P1';
carianNoSpentMovementState.players.P1.hand = []; carianNoSpentMovementState.players.P1.movementRemaining = 2;
carianNoSpentMovementState.players.P1.spellEcho = [null, null, { instanceId: 'carian-no-spent-movement', cardId: 'carian-stance' }];
const carianNoSpentMovement = applyGameCommand(carianNoSpentMovementState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(carianNoSpentMovement.ok, true);
if (carianNoSpentMovement.ok) assert.equal(carianNoSpentMovement.state.players.P1.carianReturnNextDefend, true, 'Carian Stance level 3 grants its return effect regardless of prior Movement spending.');

const carianReturnDefenseState = createHotseatTestState(false, 'shinobi', 2);
carianReturnDefenseState.phase = 'active'; carianReturnDefenseState.activePlayerId = 'P1'; carianReturnDefenseState.objects = []; carianReturnDefenseState.elevations = {};
carianReturnDefenseState.players.P1.position = { x: 2, y: 2 }; carianReturnDefenseState.players.P2.position = { x: 3, y: 2 }; carianReturnDefenseState.players.P2.character = 'merylin';
carianReturnDefenseState.players.P1.hand = [{ instanceId: 'carian-return-feint', cardId: 'feint' }];
carianReturnDefenseState.players.P2.hand = [{ instanceId: 'carian-return-defense', cardId: 'defend-1' }]; carianReturnDefenseState.players.P2.carianReturnNextDefend = true;
const carianReturnAttack = applyGameCommand(carianReturnDefenseState, { type: 'attack', playerId: 'P1', cardInstanceId: 'carian-return-feint', targetId: 'P2', targetKind: 'player' });
assert.equal(carianReturnAttack.ok, true);
if (carianReturnAttack.ok) {
  const carianReturnedDefense = applyCommand(carianReturnAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'carian-return-defense' });
  assert.equal(carianReturnedDefense.ok, true);
  if (carianReturnedDefense.ok) {
    assert.equal(carianReturnedDefense.state.players.P2.hand.some((card) => card.instanceId === 'carian-return-defense'), true, 'Carian Stance returns the next Defend Card even when the Attack cancels Defend Card effects.');
    assert.equal(carianReturnedDefense.state.players.P2.carianReturnNextDefend, false, 'The return status is consumed by the next Defend Card played.');
  }
}

const carianConsumeState = createHotseatTestState(true, 'merylin', 2);
carianConsumeState.phase = 'active'; carianConsumeState.activePlayerId = 'P1'; carianConsumeState.objects = [];
carianConsumeState.players.P1.position = { x: 2, y: 2 }; carianConsumeState.players.P2.position = { x: 3, y: 2 };
carianConsumeState.players.P1.hand = [{ instanceId: 'carian-enabled-attack', cardId: 'attack-2' }];
carianConsumeState.players.P1.spellEcho = [null, { instanceId: 'carian-level-two', cardId: 'carian-stance' }, null];
const carianLevelTwo = applyGameCommand(carianConsumeState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(carianLevelTwo.ok, true);
if (carianLevelTwo.ok) {
  assert.equal(carianLevelTwo.state.players.P1.merylinSummonedDefenseBonus, 1);
  const carianAttack = applyGameCommand(carianLevelTwo.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'carian-enabled-attack', targetId: 'P2', targetKind: 'player' });
  assert.equal(carianAttack.ok, true);
  if (carianAttack.ok) {
    assert.equal(carianAttack.state.players.P1.merylinSummonActive, false, 'Using an Attack consumes Carian Stance\'s Summon.');
    assert.equal(carianAttack.state.players.P1.merylinSummonedDefenseBonus, 0, 'While-Summoned DEF expires with Summon.');
  }
}

const barbarianState = createHotseatTestState(true, 'merylin', 2);
barbarianState.phase = 'active'; barbarianState.activePlayerId = 'P1'; barbarianState.objects = [];
barbarianState.players.P1.position = { x: 2, y: 2 }; barbarianState.players.P2.position = { x: 3, y: 2 };
barbarianState.players.P1.freeMoveUsed = true; barbarianState.players.P1.movementRemaining = 2;
barbarianState.players.P1.hand = [{ instanceId: 'barbarian-one', cardId: 'barbarian-stance' }, { instanceId: 'barbarian-attack', cardId: 'attack-2' }];
const barbarianOne = applyGameCommand(barbarianState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'barbarian-one', destination: 'direct' });
assert.equal(barbarianOne.ok, true);
if (barbarianOne.ok) {
  assert.equal(barbarianOne.state.players.P1.movementRemaining, 1, 'Barbarian Stance Level 1 loses 1 MOV.');
  assert.equal(barbarianOne.state.players.P1.barbarianNextAttackBonus, 1, 'Level 1 stores +1 ATT until an Attack is used.');
}

const barbarianTwoState = createHotseatTestState(true, 'merylin', 2);
barbarianTwoState.phase = 'active'; barbarianTwoState.activePlayerId = 'P1'; barbarianTwoState.objects = [];
barbarianTwoState.players.P1.position = { x: 2, y: 2 }; barbarianTwoState.players.P2.position = { x: 3, y: 2 };
barbarianTwoState.players.P1.freeMoveUsed = true; barbarianTwoState.players.P1.movementRemaining = 2; barbarianTwoState.players.P1.barbarianNextAttackBonus = 1;
barbarianTwoState.players.P1.hand = [{ instanceId: 'barbarian-attack-two', cardId: 'attack-2' }];
barbarianTwoState.players.P1.spellEcho = [null, { instanceId: 'barbarian-two', cardId: 'barbarian-stance' }, null];
const barbarianTwo = applyGameCommand(barbarianTwoState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(barbarianTwo.ok, true);
if (barbarianTwo.ok) {
  assert.equal(barbarianTwo.state.players.P1.barbarianNextAttackBonus, 2, 'Repeated Barbarian Stance uses keep the higher bonus instead of stacking separate bonuses.');
  assert.equal(barbarianTwo.state.players.P1.merylinSummonActive, true, 'Barbarian Stance Level 2 grants Summon.');
  const barbarianAttack = applyGameCommand(barbarianTwo.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'barbarian-attack-two', targetId: 'P2', targetKind: 'player' });
  assert.equal(barbarianAttack.ok, true);
  if (barbarianAttack.ok) {
    assert.equal(barbarianAttack.state.pendingAttack?.attackValue, 4, 'The next Attack receives Barbarian Stance Level 2 +2 ATT.');
    assert.equal(barbarianAttack.state.players.P1.barbarianNextAttackBonus, 0, 'Starting an Attack consumes the stored Barbarian Stance bonus.');
  }
}

const barbarianThreeSpent = createHotseatTestState(true, 'merylin', 2);
barbarianThreeSpent.phase = 'active'; barbarianThreeSpent.activePlayerId = 'P1'; barbarianThreeSpent.players.P1.freeMoveUsed = true; barbarianThreeSpent.players.P1.movementRemaining = 0;
barbarianThreeSpent.players.P1.spellEcho = [null, null, { instanceId: 'barbarian-three-spent', cardId: 'barbarian-stance' }];
const barbarianThreeRestored = applyGameCommand(barbarianThreeSpent, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(barbarianThreeRestored.ok, true, 'Barbarian Stance Level 3 restores MOV even after all MOV was spent.');
if (barbarianThreeRestored.ok) {
  assert.equal(barbarianThreeRestored.state.players.P1.movementRemaining, effectiveMoveRange(barbarianThreeRestored.state.players.P1));
  assert.equal(barbarianThreeRestored.state.players.P1.barbarianNextAttackHeadache, true);
}

const barbarianThreeState = createHotseatTestState(true, 'merylin', 2);
barbarianThreeState.phase = 'active'; barbarianThreeState.activePlayerId = 'P1'; barbarianThreeState.players.P1.freeMoveUsed = true; barbarianThreeState.players.P1.movementRemaining = 1;
barbarianThreeState.players.P1.hand.push({ instanceId: 'barbarian-pinned', cardId: 'pinned' }); barbarianThreeState.players.P1.hexMovementPenalty = 1;
barbarianThreeState.players.P1.spellEcho = [null, null, { instanceId: 'barbarian-three', cardId: 'barbarian-stance' }];
const barbarianThree = applyGameCommand(barbarianThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(barbarianThree.ok, true);
if (barbarianThree.ok) {
  assert.equal(barbarianThree.state.players.P1.barbarianNextAttackHeadache, true);
  assert.equal(effectiveMoveRange(barbarianThree.state.players.P1), 0, 'Level 3 no longer ignores Pinned and stolen-MOV penalties.');
  assert.equal(barbarianThree.state.players.P1.movementRemaining, 0, 'Level 3 restores MOV up to the current effective range.');
}

// Kamelot's board repainting, defense timing, queue, and extra Perk use are covered by check:kamelot.

const spellsingerOneState = createHotseatTestState(true, 'merylin', 2);
spellsingerOneState.phase = 'active'; spellsingerOneState.activePlayerId = 'P1';
spellsingerOneState.players.P1.hand = [{ instanceId: 'spellsinger-one', cardId: 'spellsinger-stance' }, { instanceId: 'spellsinger-followup', cardId: 'carian-stance' }];
spellsingerOneState.players.P1.deck = [{ instanceId: 'spellsinger-known', cardId: 'excalibur' }];
const spellsingerOne = applyGameCommand(spellsingerOneState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'spellsinger-one', destination: 'direct' });
assert.equal(spellsingerOne.ok, true);
if (spellsingerOne.ok) {
  assert.equal(spellsingerOne.state.players.P1.spellsingerSmartPush, true, 'Spellsinger Level 1 empowers the next successful hit with Smart Push.');
  assert.equal(spellsingerOne.state.players.P1.spellsingerExtraPerkUses, 1, 'Spellsinger grants one additional Perk use this turn.');
  const followupPerk = applyGameCommand(spellsingerOne.state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'spellsinger-followup', destination: 'direct' });
  assert.equal(followupPerk.ok, true, 'The extra Perk allowance permits a second Perk in the same turn.');
  if (followupPerk.ok) assert.equal(followupPerk.state.players.P1.spellsingerExtraPerkUses, 0, 'The second Perk consumes the allowance.');
}

const spellsingerTwoState = createHotseatTestState(true, 'merylin', 2);
spellsingerTwoState.phase = 'active'; spellsingerTwoState.activePlayerId = 'P1';
spellsingerTwoState.players.P1.deck = [{ instanceId: 'spell-deep', cardId: 'moonlight' }, { instanceId: 'spell-top', cardId: 'excalibur' }];
spellsingerTwoState.players.P1.spellEcho = [null, { instanceId: 'spellsinger-two', cardId: 'spellsinger-stance' }, null];
const spellsingerTwo = applyGameCommand(spellsingerTwoState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(spellsingerTwo.ok, true);
if (spellsingerTwo.ok) {
  assert.equal(spellsingerTwo.state.players.P1.spellsingerExtraAttacks, 1, 'Spellsinger Level 2 grants an extra Attack.');
  assert.equal(spellsingerTwo.state.players.P1.merylinSummonActive, false, 'Summon is now a Level 3 effect.');
}

const spellsingerThreeState = createHotseatTestState(true, 'merylin', 2);
spellsingerThreeState.phase = 'active'; spellsingerThreeState.activePlayerId = 'P1'; spellsingerThreeState.objects = [];
spellsingerThreeState.players.P1.position = { x: 2, y: 2 }; spellsingerThreeState.players.P2.position = { x: 3, y: 2 };
spellsingerThreeState.players.P1.actionsRemaining = 1;
spellsingerThreeState.players.P1.hand = [{ instanceId: 'spellsinger-extra-attack', cardId: 'attack-2' }];
spellsingerThreeState.players.P1.spellEcho = [null, null, { instanceId: 'spellsinger-three', cardId: 'spellsinger-stance' }];
const spellsingerThree = applyGameCommand(spellsingerThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(spellsingerThree.ok, true);
if (spellsingerThree.ok) {
  assert.equal(spellsingerThree.state.players.P1.actionsRemaining, 0);
  assert.equal(spellsingerThree.state.players.P1.spellsingerExtraAttacks, 1, 'Level 3 retains the extra Attack from Level 2.');
  assert.equal(spellsingerThree.state.players.P1.merylinSummonActive, true, 'Level 3 grants Summon when Discard is empty.');
  const extraAttack = applyGameCommand(spellsingerThree.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'spellsinger-extra-attack', targetId: 'P2', targetKind: 'player' });
  assert.equal(extraAttack.ok, true, 'The extra Attack remains usable with zero normal Actions.');
  if (extraAttack.ok) assert.equal(extraAttack.state.players.P1.spellsingerExtraAttacks, 0, 'Using the extra Attack consumes it.');
}

const carianDefenseState = createHotseatTestState(true, 'merylin', 2);
carianDefenseState.phase = 'active'; carianDefenseState.activePlayerId = 'P2'; carianDefenseState.objects = [];
carianDefenseState.players.P1.position = { x: 2, y: 2 }; carianDefenseState.players.P2.position = { x: 3, y: 2 };
carianDefenseState.players.P1.hand = [{ instanceId: 'carian-defense', cardId: 'defend-1' }];
carianDefenseState.players.P1.merylinSummonActive = true; carianDefenseState.players.P1.merylinSummonedDefenseBonus = 1;
carianDefenseState.players.P2.hand = [{ instanceId: 'attack-carian-defense', cardId: 'attack-2' }];
const attackCarianDefense = applyGameCommand(carianDefenseState, { type: 'attack', playerId: 'P2', cardInstanceId: 'attack-carian-defense', targetId: 'P1', targetKind: 'player' });
assert.equal(attackCarianDefense.ok, true);
if (attackCarianDefense.ok) {
  const hpBeforeDefense = attackCarianDefense.state.players.P1.hp;
  const defendedWithCarian = applyCommand(attackCarianDefense.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'carian-defense' });
  assert.equal(defendedWithCarian.ok, true);
  if (defendedWithCarian.ok) {
    assert.equal(defendedWithCarian.state.players.P1.hp, hpBeforeDefense, 'Carian Stance adds +1 to a Defend Card while Merylin is Summoned.');
    assert.equal(defendedWithCarian.state.combatReveal?.defendModifiers?.some((modifier) => modifier.source === 'Carian Stance while Summoned'), true);
  }
}

const dakkothLevelOneState = createHotseatTestState(true, 'wreckna', 2);
dakkothLevelOneState.objects = [];
dakkothLevelOneState.players.P1.position = { x: 2, y: 2 };
dakkothLevelOneState.players.P2.position = { x: 8, y: 7 };
dakkothLevelOneState.players.P1.hand = [{ instanceId: 'dakkoth-one', cardId: 'dakkoth' }];
const dakkothLevelOne = applyGameCommand(dakkothLevelOneState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'dakkoth-one', destination: 'direct' });
assert.equal(dakkothLevelOne.ok, true);
if (dakkothLevelOne.ok) {
  assert.equal(dakkothLevelOne.state.players.P1.dakkothRangeBonus, 1, 'Dakkoth immediately grants +1 Attack Range.');
  assert.equal(dakkothLevelOne.state.players.P1.attackRange + (dakkothLevelOne.state.players.P1.dakkothRangeBonus ?? 0), 3);
  assert.equal(dakkothLevelOne.state.phase as string, 'choosing-dakkoth-tomb-square');
  const placedDakkothTomb = applyGameCommand(dakkothLevelOne.state, { type: 'dakkoth-tomb-square', playerId: 'P1', to: { x: 5, y: 2 } });
  assert.equal(placedDakkothTomb.ok, true, 'Dakkoth creates its Tomb using the newly increased Range.');
  if (placedDakkothTomb.ok) {
    assert.equal(placedDakkothTomb.state.objects.some((object) => object.kind === 'tomb' && object.position.x === 5 && object.position.y === 2), true);
    const endedDakkothTurn = applyGameCommand(placedDakkothTomb.state, { type: 'end-turn', playerId: 'P1' });
    assert.equal(endedDakkothTurn.ok, true);
    if (endedDakkothTurn.ok) {
      assert.equal(endedDakkothTurn.state.players.P1.dakkothRangeBonus, 1, 'Dakkoth Range remains active through the enemy turn.');
      const endedEnemyTurn = applyGameCommand(endedDakkothTurn.state, { type: 'end-turn', playerId: 'P2' });
      assert.equal(endedEnemyTurn.ok, true);
      if (endedEnemyTurn.ok) assert.equal(endedEnemyTurn.state.players.P1.dakkothRangeBonus, 0, 'Dakkoth Range expires at the start of Wreckna\'s next turn.');
    }
  }
}

const dakkothLevelThreeState = createHotseatTestState(true, 'wreckna', 2);
dakkothLevelThreeState.objects = [{ id: 'dakkoth-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 5, y: 2 } }];
dakkothLevelThreeState.players.P1.position = { x: 2, y: 2 };
dakkothLevelThreeState.players.P2.position = { x: 8, y: 7 };
dakkothLevelThreeState.players.P1.hand = [];
dakkothLevelThreeState.players.P1.spellEcho = [null, null, { instanceId: 'dakkoth-three', cardId: 'dakkoth' }];
const dakkothLevelThree = applyGameCommand(dakkothLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
const dakkothThreeTomb = dakkothLevelThree.ok ? applyGameCommand(dakkothLevelThree.state, { type: 'dakkoth-tomb-square', playerId: 'P1', to: { x: 3, y: 2 } }) : dakkothLevelThree;
const createdDakkothTombId = dakkothThreeTomb.ok ? dakkothThreeTomb.state.objects.find((object) => object.kind === 'tomb')?.id : undefined;
const dakkothThreeSacrifice = dakkothThreeTomb.ok && createdDakkothTombId ? applyGameCommand(dakkothThreeTomb.state, { type: 'dakkoth-tomb-sacrifice', playerId: 'P1', objectId: createdDakkothTombId }) : dakkothThreeTomb;
const dakkothThreeTarget = dakkothThreeSacrifice.ok ? applyGameCommand(dakkothThreeSacrifice.state, { type: 'dakkoth-phylactery-target', playerId: 'P1', objectId: 'dakkoth-box' }) : dakkothThreeSacrifice;
const dakkothThreeChoice = dakkothThreeTarget.ok ? applyGameCommand(dakkothThreeTarget.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' }) : dakkothThreeTarget;
assert.equal(dakkothThreeChoice.ok, true, 'Dakkoth Level 3 completes Tomb creation, manual sacrifice, Object selection, and Phylactery choice.');
if (dakkothThreeChoice.ok) {
  assert.equal(dakkothThreeChoice.state.objects.some((object) => object.id === createdDakkothTombId), false, 'Dakkoth can sacrifice the Tomb it just created.');
  assert.equal(dakkothThreeChoice.state.objects.find((object) => object.id === 'dakkoth-box')?.phylacteryType, 'might');
  assert.equal(dakkothThreeChoice.state.players.P1.actionsRemaining, 2, 'Dakkoth Level 3 refunds 1 Action after the Perk spent one.');
  assert.equal(dakkothThreeChoice.state.players.P1.dakkothRangeBonus, 2, 'Dakkoth Level 3 adds another +1 Attack Range to the Level 1 bonus.');
  assert.equal(dakkothThreeChoice.state.players.P1.movementRemaining, 3, 'Dakkoth Level 3 grants 1 MOV after automatically resolving Wreckna\'s Free Move + Draw.');
}

const sapLevelThreeState = createHotseatTestState(true, 'wreckna', 2);
sapLevelThreeState.objects = [];
sapLevelThreeState.players.P1.position = { x: 2, y: 2 };
sapLevelThreeState.players.P2.position = { x: 4, y: 2 };
sapLevelThreeState.players.P1.hand = [];
sapLevelThreeState.players.P1.spellEcho = [null, null, { instanceId: 'sap-three', cardId: 'sap' }];
sapLevelThreeState.players.P2.hand = [];
sapLevelThreeState.players.P2.discard = [];
sapLevelThreeState.players.P2.spellEcho = [
  { instanceId: 'sap-target-level-one', cardId: 'echo-pulse' },
  { instanceId: 'sap-target-level-two', cardId: 'magic-hand' },
  null,
];
const sapLevelThree = applyGameCommand(sapLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(sapLevelThree.ok, true);
if (sapLevelThree.ok) {
  assert.equal(sapLevelThree.state.phase as string, 'choosing-sap-target');
  const resolvedSap = applyGameCommand(sapLevelThree.state, { type: 'sap-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(resolvedSap.ok, true, 'Sap level 3 resolves against an enemy within its improved Range.');
  if (resolvedSap.ok) {
    assert.equal(resolvedSap.state.players.P2.hand.some((card) => card.cardId === 'headache'), false, 'Sap no longer adds Headache.');
    assert.equal(resolvedSap.state.players.P2.discard.some((card) => card.cardId === 'exhaust'), false, 'Sap no longer adds Exhaust.');
    assert.equal(resolvedSap.state.players.P2.spellEcho[1], null, 'Sap Level 3 falls back to Spell Echo level 2 when level 3 is empty.');
    assert.equal(resolvedSap.state.players.P2.spellEcho[0]?.instanceId, 'sap-target-level-one', 'Sap preserves lower occupied slots after discarding the highest occupied Spell Echo Perk.');
    assert.equal(resolvedSap.state.players.P2.discard.some((card) => card.instanceId === 'sap-target-level-two'), true, 'The forced Spell Echo Perk enters the target\'s Discard pile.');
  }
}

const necronomiconState = createHotseatTestState(true, 'wreckna', 2);
necronomiconState.objects = [];
necronomiconState.players.P1.position = { x: 2, y: 1 };
necronomiconState.players.P2.position = { x: 4, y: 2 };
const necronomiconTombOne = createWrecknaTomb(necronomiconState, 'P1', { x: 3, y: 2 })!;
necronomiconState.players.P1.hand = [];
necronomiconState.players.P1.hp = 13;
necronomiconState.players.P1.deck = [{ instanceId: 'necronomicon-drawn-card', cardId: 'attack-2' }];
necronomiconState.players.P1.spellEcho = [null, null, { instanceId: 'necronomicon-three', cardId: 'necronomicon' }];
necronomiconState.players.P2.hand = [{ instanceId: 'necronomicon-enemy-card', cardId: 'defend-1' }];
const necronomiconThree = applyGameCommand(necronomiconState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
const necronomiconTarget = necronomiconThree.ok ? applyGameCommand(necronomiconThree.state, { type: 'necronomicon-tomb-target', playerId: 'P1', objectId: necronomiconTombOne.id }) : necronomiconThree;
const necronomiconChoice = necronomiconTarget.ok ? applyGameCommand(necronomiconTarget.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' }) : necronomiconTarget;
assert.equal(necronomiconChoice.ok, true);
if (necronomiconChoice.ok) {
  assert.equal(necronomiconChoice.state.phase, 'choosing-necronomicon-extra-tomb', 'Necronomicon offers an optional adjacent Tomb after infusion.');
  assert.equal(necronomiconChoice.state.objects.find((object) => object.id === necronomiconTombOne.id)?.phylacteryType, 'might', 'Necronomicon infuses the selected Tomb.');
  assert.deepEqual(necronomiconChoice.state.players.P1.position, necronomiconTombOne.position, 'Necronomicon Level 2 teleports Wreckna into the infused Tomb.');
  assert.equal(necronomiconChoice.state.players.P1.wrecknaInsideTombId, necronomiconTombOne.id, 'Wreckna is marked as inside the infused Tomb after teleporting.');
  assert.equal(necronomiconChoice.state.players.P1.hp, 14, 'Necronomicon Level 3 restores 1 HP.');
  assert.equal(necronomiconChoice.state.players.P1.hand.some((card) => card.instanceId === 'necronomicon-drawn-card'), true, 'Necronomicon Level 3 draws 1 Card.');
  assert.equal(necronomiconChoice.state.players.P2.hand.length, 1, 'Necronomicon no longer forces enemies to discard.');
}

const decayState = createHotseatTestState(true, 'wreckna', 2);
decayState.objects = [];
decayState.elevations = {};
decayState.players.P1.position = { x: 2, y: 2 };
decayState.players.P2.position = { x: 4, y: 2 };
decayState.players.P1.hand = [];
decayState.players.P1.spellEcho = [null, null, { instanceId: 'decay-three', cardId: 'decay' }];
decayState.players.P2.hand = [{ instanceId: 'curse-existing-card', cardId: 'attack-2' }];
const decayThree = applyGameCommand(decayState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
const decayTargeted = decayThree.ok ? applyGameCommand(decayThree.state, { type: 'decay-target', playerId: 'P1', targetId: 'P2' }) : decayThree;
assert.equal(decayTargeted.ok, true);
if (decayTargeted.ok) {
  assert.equal(decayTargeted.state.players.P1.decayMovementBonus, 1, 'Curse grants Wreckna 1 stolen MOV until Wreckna\'s turn ends.');
  assert.equal(decayTargeted.state.players.P1.movementRemaining, 3, 'Curse applies its stolen MOV after automatically resolving Free Move + Draw.');
  assert.equal(decayTargeted.state.players.P2.hexMovementPenalty, 1, 'Curse applies -1 MOV through the target\'s next turn.');
  assert.equal(decayTargeted.state.players.P2.discard.some((card) => card.cardId === 'grave-chill'), true, 'Curse Level 2 adds Grave Chill to the target\'s Discard.');
  assert.equal(decayTargeted.state.players.P2.hand.some((card) => card.cardId === 'headache'), false, 'Curse Level 2 no longer adds Headache to the target\'s Hand.');
  assert.equal(decayTargeted.state.players.P2.traitBlocked, true, 'Curse Level 3 blocks the target\'s Trait.');
  const decayCasterTurnEnded = applyGameCommand(decayTargeted.state, { type: 'end-turn', playerId: 'P1' });
    assert.equal(decayCasterTurnEnded.ok, true);
    if (decayCasterTurnEnded.ok) {
      assert.equal(decayCasterTurnEnded.state.players.P1.decayMovementBonus, 0, 'Curse\'s positive MOV expires at Wreckna\'s turn end.');
      assert.equal(decayCasterTurnEnded.state.players.P2.hexMovementPenalty, 1, 'Curse\'s target penalty remains during the target\'s next turn.');
      assert.equal(decayCasterTurnEnded.state.players.P2.traitBlocked, true, 'Curse remains active throughout the target\'s turn.');
      const decayTargetTurnEnded = applyGameCommand(decayCasterTurnEnded.state, { type: 'end-turn', playerId: 'P2' });
      assert.equal(decayTargetTurnEnded.ok, true);
      if (decayTargetTurnEnded.ok) {
        assert.equal(decayTargetTurnEnded.state.players.P2.hexMovementPenalty, 0, 'Curse\'s target penalty expires at the end of the target\'s next turn.');
        assert.equal(decayTargetTurnEnded.state.players.P2.traitBlocked, false, 'Curse restores the target\'s Trait at the end of their turn.');
      }
    }
}
const wrecknaTombState = createHotseatTestState(true, 'wreckna', 2);
wrecknaTombState.objects = [];
wrecknaTombState.players.P1.position = { x: 2, y: 2 };
wrecknaTombState.players.P2.position = { x: 8, y: 7 };
wrecknaTombState.players.P1.hp = 14;
wrecknaTombState.players.P1.deck = [];
const wrecknaTomb = createWrecknaTomb(wrecknaTombState, 'P1', { x: 3, y: 2 });
assert.ok(wrecknaTomb, 'Wreckna can create a Tomb Object on an empty Square.');
assert.equal(hasLineOfSight(wrecknaTombState, { x: 2, y: 2 }, { x: 4, y: 2 }), false, 'A Tomb blocks direct line of sight like a Wall Object.');
const wrecknaFreeMove = applyGameCommand(wrecknaTombState, { type: 'free-move', playerId: 'P1' });
const wrecknaEnteredTomb = wrecknaFreeMove.ok ? applyGameCommand(wrecknaFreeMove.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 2 } }) : wrecknaFreeMove;
assert.equal(wrecknaEnteredTomb.ok, true);
if (wrecknaEnteredTomb.ok) {
  assert.equal(wrecknaEnteredTomb.state.players.P1.movementRemaining, 0, 'Entering a Tomb spends exactly 2 MOV.');
  assert.equal(wrecknaEnteredTomb.state.players.P1.wrecknaInsideTombId, wrecknaTomb!.id);
  const adjacentTomb = createWrecknaTomb(wrecknaEnteredTomb.state, 'P1', { x: 4, y: 2 });
  assert.ok(adjacentTomb);
  const freeTombTransfer = applyGameCommand(wrecknaEnteredTomb.state, { type: 'move', playerId: 'P1', to: { x: 4, y: 2 } });
  assert.equal(freeTombTransfer.ok, true, 'Entombed Wreckna can move to an adjacent Tomb with no MOV remaining.');
  if (freeTombTransfer.ok) {
    assert.equal(freeTombTransfer.state.players.P1.movementRemaining, 0, 'Adjacent Tomb transfer costs 0 MOV.');
    assert.equal(freeTombTransfer.state.players.P1.wrecknaInsideTombId, adjacentTomb!.id);
  }
  const endWrecknaTurn = applyGameCommand(wrecknaEnteredTomb.state, { type: 'end-turn', playerId: 'P1' });
  const endDummyTurn = endWrecknaTurn.ok ? applyGameCommand(endWrecknaTurn.state, { type: 'end-turn', playerId: 'P2' }) : endWrecknaTurn;
  assert.equal(endDummyTurn.ok, true);
  if (endDummyTurn.ok) assert.equal(endDummyTurn.state.players.P1.hp, 15, 'Entombed restores 1 HP when Wreckna begins his turn inside a Tomb.');
}

const wrecknaDestroyedTomb = createHotseatTestState(true, 'wreckna', 2);
wrecknaDestroyedTomb.objects = [];
wrecknaDestroyedTomb.players.P1.position = { x: 3, y: 2 };
wrecknaDestroyedTomb.players.P2.position = { x: 4, y: 2 };
const occupiedTomb = createWrecknaTomb(wrecknaDestroyedTomb, 'P1', { x: 3, y: 2 });
// Creation normally requires an empty Square; seed the overlap produced by Entombed for destruction coverage.
if (!occupiedTomb) wrecknaDestroyedTomb.objects.push({ id: 'occupied-wreckna-tomb', name: "Wreckna's Tomb", kind: 'tomb', ownerId: 'P1', hp: 3, maxHp: 3, position: { x: 3, y: 2 }, heavy: true });
const occupiedTombId = occupiedTomb?.id ?? 'occupied-wreckna-tomb';
wrecknaDestroyedTomb.players.P1.wrecknaInsideTombId = occupiedTombId;
wrecknaDestroyedTomb.activePlayerId = 'P2';
wrecknaDestroyedTomb.players.P2.attackRange = 2;
wrecknaDestroyedTomb.players.P2.hand = [{ instanceId: 'blocked-entombed-attack', cardId: 'attack-2' }, { instanceId: 'destroy-tomb-attack', cardId: 'attack-2' }];
const blockedEntombedAttack = applyGameCommand(wrecknaDestroyedTomb, { type: 'attack', playerId: 'P2', cardInstanceId: 'blocked-entombed-attack', targetId: 'P1', targetKind: 'player' });
assert.equal(blockedEntombedAttack.ok, true, 'Targeting an Entombed Wreckna redirects the Attack to his occupied Tomb.');
if (blockedEntombedAttack.ok) {
  assert.equal(blockedEntombedAttack.state.objects.some((object) => object.id === occupiedTombId), false, 'The occupied Tomb is destroyed immediately without character combat.');
  assert.equal(blockedEntombedAttack.state.pendingAttack, null, 'Attacking an occupied Tomb does not begin combat with Wreckna.');
  assert.equal(blockedEntombedAttack.state.players.P1.wrecknaInsideTombId, null, 'Destroying an occupied Tomb exposes Wreckna.');
  assert.deepEqual(blockedEntombedAttack.state.players.P1.position, { x: 3, y: 2 }, 'Wreckna reappears on the destroyed Tomb Square.');
}

const entombedWrecknaActionState = createHotseatTestState(true, 'wreckna', 2);
entombedWrecknaActionState.objects = [{ id: 'action-tomb', name: "Wreckna's Tomb", kind: 'tomb', ownerId: 'P1', hp: 3, maxHp: 3, position: { ...entombedWrecknaActionState.players.P1.position }, heavy: true }];
entombedWrecknaActionState.players.P1.wrecknaInsideTombId = 'action-tomb';
entombedWrecknaActionState.players.P1.hand = [{ instanceId: 'entombed-hex', cardId: 'hex' }, { instanceId: 'entombed-sap', cardId: 'sap' }];
assert.equal(applyGameCommand(entombedWrecknaActionState, { type: 'attack', playerId: 'P1', cardInstanceId: 'entombed-hex', targetId: 'P2', targetKind: 'player' }).ok, false, 'Wreckna cannot use Attack Cards while inside a Tomb.');
assert.equal(applyGameCommand(entombedWrecknaActionState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'entombed-sap', destination: 'direct' }).ok, true, 'Wreckna can use Perk Cards while inside a Tomb.');

const wrecknaPhylacteryState = createHotseatTestState(true, 'wreckna', 2);
wrecknaPhylacteryState.objects = [{ id: 'phylactery-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 4 } }];
const beginMightInfusion = beginWrecknaPhylacteryChoice(wrecknaPhylacteryState, 'P1', 'phylactery-box');
assert.equal(beginMightInfusion.ok, true);
const chooseMightInfusion = beginMightInfusion.ok ? applyGameCommand(beginMightInfusion.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' }) : beginMightInfusion;
assert.equal(chooseMightInfusion.ok, true);
if (chooseMightInfusion.ok) {
  assert.ok(activeWrecknaPhylactery(chooseMightInfusion.state, 'P1', 'might'));
  chooseMightInfusion.state.players.P1.hp = 5;
  dealDamage(chooseMightInfusion.state, chooseMightInfusion.state.players.P1, 20, false, 'P2', 'attack');
  assert.equal(chooseMightInfusion.state.players.P1.hp, 1, 'Wreckna cannot be defeated while any Phylactery exists.');
  assert.equal(chooseMightInfusion.state.players.P2.matchStats?.attackDamage, 20, 'The attacker receives post-match credit for full overkill Damage prevented by Wreckna\'s immortality.');
  dealDamage(chooseMightInfusion.state, chooseMightInfusion.state.players.P1, 3, false, 'P2', 'perk');
  assert.equal(chooseMightInfusion.state.players.P1.hp, 1, 'Further Damage cannot reduce an immortal Wreckna below 1 HP.');
  assert.equal(chooseMightInfusion.state.players.P2.matchStats?.perkDamage, 3, 'Damage against Wreckna at 1 HP is still credited to the attacker\'s post-match statistics.');
  assert.equal(chooseMightInfusion.state.players.P2.matchStats?.totalDamage, 23, 'Total post-match Damage includes all Damage absorbed by immortality.');
}

const ritualState = createHotseatTestState(true, 'wreckna', 2);
ritualState.objects = [
  { id: 'ritual-active', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 4 }, phylacteryType: 'ritual', phylacteryOwnerId: 'P1' },
  { id: 'ritual-target', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 5, y: 4 } },
];
const ritualHpBefore = ritualState.players.P1.hp;
const ritualInfusion = beginWrecknaPhylacteryChoice(ritualState, 'P1', 'ritual-target', { hp: 3 });
assert.equal(ritualInfusion.ok, true);
if (ritualInfusion.ok) assert.equal(ritualInfusion.state.players.P1.hp, ritualHpBefore, 'Of Ritual ignores the HP sacrifice of Phylactery creation.');

const phylacteryCapState = createHotseatTestState(true, 'wreckna', 2);
phylacteryCapState.objects = [
  { id: 'cap-might', name: 'Might Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 4 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' },
  { id: 'cap-wisdom', name: 'Wisdom Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 5, y: 4 }, phylacteryType: 'wisdom', phylacteryOwnerId: 'P1' },
  { id: 'cap-target', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 6, y: 4 } },
];
const cappedHp = phylacteryCapState.players.P1.hp;
const cappedInfusion = beginWrecknaPhylacteryChoice(phylacteryCapState, 'P1', 'cap-target', { hp: 1 });
assert.equal(cappedInfusion.ok, true);
if (cappedInfusion.ok) {
  assert.deepEqual((cappedInfusion.state as any).wrecknaPhylacteryChoice.availableTypes, ['ritual'], 'A third type is offered as a replacement.');
  assert.equal(cappedInfusion.state.players.P1.hp, cappedHp, 'The original cost waits until the old Phylactery is destroyed.');
  const chooseReplacement = applyGameCommand(cappedInfusion.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'ritual' });
  assert.equal(chooseReplacement.ok, true);
  if (chooseReplacement.ok) {
    assert.equal(chooseReplacement.state.phase, 'choosing-wreckna-phylactery-replace');
    assert.equal(applyGameCommand(chooseReplacement.state, { type: 'wreckna-phylactery-replace', playerId: 'P1', objectId: 'cap-target' }).ok, false, 'The new target cannot pay the replacement cost.');
    const cancelReplacement = applyGameCommand(chooseReplacement.state, { type: 'wreckna-phylactery-decline', playerId: 'P1' });
    assert.equal(cancelReplacement.ok, true);
    if (cancelReplacement.ok) assert.equal(cancelReplacement.state.objects.filter((object) => object.phylacteryOwnerId === 'P1').length, 2, 'Cancelling keeps both existing Phylacteries.');
    const replaced = applyGameCommand(chooseReplacement.state, { type: 'wreckna-phylactery-replace', playerId: 'P1', objectId: 'cap-might' });
    assert.equal(replaced.ok, true);
    if (replaced.ok) {
      assert.equal(replaced.state.objects.some((object) => object.id === 'cap-might'), false, 'The selected old Object is destroyed.');
      assert.equal(replaced.state.objects.find((object) => object.id === 'cap-target')?.phylacteryType, 'ritual');
      assert.equal(replaced.state.objects.filter((object) => object.phylacteryOwnerId === 'P1' && object.phylacteryType).length, 2);
      assert.equal(replaced.state.players.P1.hp, cappedHp - 1, 'The original HP cost is paid after replacement.');
    }
  }
}

const testPhylacteryState = createHotseatTestState(true, 'wreckna', 2);
testPhylacteryState.players.P1.position = { x: 2, y: 4 };
testPhylacteryState.objects = [
  { id: 'test-phylactery-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 4 } },
  { id: 'test-phylactery-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 5, y: 4 } },
];
testPhylacteryState.players.P1.hand = [{ instanceId: 'test-phylactery-card', cardId: 'test-phylactery' }];
const hpBeforeTestPhylactery = testPhylacteryState.players.P1.hp;
const testPhylacteryPlayed = applyGameCommand(testPhylacteryState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'test-phylactery-card', destination: 'direct' });
assert.equal(testPhylacteryPlayed.ok, true);
if (testPhylacteryPlayed.ok) {
  assert.equal(testPhylacteryPlayed.state.phase, 'choosing-test-phylactery-target', 'Test Phylactery asks Wreckna to select an Object.');
  assert.equal(applyGameCommand(testPhylacteryPlayed.state, { type: 'test-phylactery-target', playerId: 'P1', objectId: 'test-phylactery-column' }).ok, false, 'Test Phylactery cannot target a Column.');
  const selectedPhylacteryObject = applyGameCommand(testPhylacteryPlayed.state, { type: 'test-phylactery-target', playerId: 'P1', objectId: 'test-phylactery-box' });
  assert.equal(selectedPhylacteryObject.ok, true);
  if (selectedPhylacteryObject.ok) {
    assert.equal(selectedPhylacteryObject.state.phase, 'choosing-wreckna-phylactery');
    assert.equal(selectedPhylacteryObject.state.players.P1.hp, hpBeforeTestPhylactery - 1, 'Test Phylactery sacrifices exactly 1 HP.');
    const createdTestPhylactery = applyGameCommand(selectedPhylacteryObject.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' });
    assert.equal(createdTestPhylactery.ok, true);
    if (createdTestPhylactery.ok) {
      assert.equal(createdTestPhylactery.state.players.P1.hp, hpBeforeTestPhylactery - 1, 'Choosing the Phylactery type does not charge the sacrifice twice.');
      assert.equal(createdTestPhylactery.state.objects.find((object) => object.id === 'test-phylactery-box')?.phylacteryType, 'might');
    }
  }
}

const wrecknaWisdomState = createHotseatTestState(true, 'magician', 2, 'wreckna');
wrecknaWisdomState.objects = [{ id: 'wisdom-phylactery', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'wisdom', phylacteryOwnerId: 'P2' }];
wrecknaWisdomState.players.P1.position = { x: 2, y: 2 };
wrecknaWisdomState.players.P2.position = { x: 3, y: 2 };
wrecknaWisdomState.players.P1.hand = [{ instanceId: 'wisdom-attack', cardId: 'attack-2' }];
wrecknaWisdomState.players.P2.hand = [{ instanceId: 'wisdom-defense', cardId: 'defend-1' }];
wrecknaWisdomState.players.P2.deck = [{ instanceId: 'wisdom-draw', cardId: 'attack-3' }];
const attackWisdom = applyGameCommand(wrecknaWisdomState, { type: 'attack', playerId: 'P1', cardInstanceId: 'wisdom-attack', targetId: 'P2' });
assert.equal(attackWisdom.ok, true);
if (attackWisdom.ok) {
  assert.equal(attackWisdom.state.phase, 'wreckna-wisdom-offer', 'Of Wisdom is offered before Wreckna chooses a Defend Card.');
  const useWisdom = applyGameCommand(attackWisdom.state, { type: 'wreckna-wisdom-choice', playerId: 'P2', use: true });
  assert.equal(useWisdom.ok, true);
  if (useWisdom.ok) {
    assert.equal(useWisdom.state.phase, 'wreckna-wisdom-discard');
    assert.equal(useWisdom.state.players.P2.hand.some((card) => card.instanceId === 'wisdom-draw'), true, 'Of Wisdom draws 1 Card.');
    const discardWisdom = applyGameCommand(useWisdom.state, { type: 'wreckna-wisdom-discard', playerId: 'P2', cardInstanceId: 'wisdom-draw' });
    assert.equal(discardWisdom.ok, true);
    if (discardWisdom.ok) assert.equal(discardWisdom.state.phase, 'defending', 'Wreckna chooses a Defend Card only after the required discard.');
  }
}

const wrecknaPhaseRewardState = createHotseatTestState(true, 'wreckna', 2);
(wrecknaPhaseRewardState as any).questPhases = { actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: null, lastQuestWinners: [], progression: { P1: { initialFocus: 'attack', chosenFocusCard: 'finger-of-death' } }, phaseReward: { phase: 1, pendingPlayerIds: ['P1'] }, turnStartedOnHighGround: {}, captureTheFlag: null, objectEffectsThisTurn: {}, objectRespawns: [] };
assert.deepEqual(phaseCardCandidates(wrecknaPhaseRewardState, 'P1'), ['immortality', 'graveyard', 'bone-chill'], 'Phase 2 offers both opposite-Focus Cards and the unselected Card from Wreckna\'s original Focus.');
(wrecknaPhaseRewardState as any).questPhases.phaseReward = { phase: 2, pendingPlayerIds: ['P1'] };
assert.deepEqual(phaseCardCandidates(wrecknaPhaseRewardState, 'P1'), ['necronomicon', 'decay'], 'Wreckna receives only exclusive Perk Focus rewards in Phase 2.');

const directOpeningFocusState = createHotseatTestState(false, 'wreckna', 2);
const directOpeningFocus = applyGameCommand(directOpeningFocusState, { type: 'choose-focus-card', playerId: 'P1', cardId: 'graveyard' });
assert.equal(directOpeningFocus.ok, true, 'The opening screen can select any of all four Focus Cards directly.');
if (directOpeningFocus.ok) {
  assert.equal((directOpeningFocus.state as any).questPhases.progression.P1.initialFocus, 'defend');
  assert.equal((directOpeningFocus.state as any).questPhases.progression.P1.chosenFocusCard, 'graveyard');
}

const timedWinnerState = createHotseatTestState(true, 'shinobi', 2, 'orkk');
const timedP1 = timedWinnerState.players.P1.matchStats!;
const timedP2 = timedWinnerState.players.P2.matchStats!;
Object.assign(timedP1, { totalDamage: 12, attackDamage: 7, perkDamage: 3, defensiveRetaliationDamage: 2, objectsDestroyed: 2, squaresMoved: 9 });
Object.assign(timedP2, { totalDamage: 12, attackDamage: 7, perkDamage: 3, defensiveRetaliationDamage: 2, objectsDestroyed: 2, squaresMoved: 8 });
timedWinnerState.players.P1.hp = timedWinnerState.players.P2.hp = 10;
assert.equal(determineTimedMatchWinner(timedWinnerState), 'P1', 'Distance walked is the final five-Quest tiebreaker.');
timedP2.objectsDestroyed = 3;
assert.equal(determineTimedMatchWinner(timedWinnerState), 'P2', 'Objects destroyed takes priority over distance walked.');
timedWinnerState.players.P1.hp = 11;
assert.equal(determineTimedMatchWinner(timedWinnerState), 'P1', 'Remaining Hit Points takes priority over Objects destroyed.');
timedP2.perkDamage = 4;
assert.equal(determineTimedMatchWinner(timedWinnerState), 'P2', 'Perk Damage takes priority over remaining Hit Points.');
timedP1.attackDamage = 8;
assert.equal(determineTimedMatchWinner(timedWinnerState), 'P1', 'Attack Damage takes priority over Perk Damage.');
timedP2.totalDamage = 13;
assert.equal(determineTimedMatchWinner(timedWinnerState), 'P2', 'Total Damage is the primary five-Quest victory condition.');

const immortalityState = createHotseatTestState(true, 'shinobi', 2, 'wreckna');
immortalityState.objects = [
  { id: 'immortality-might', name: 'Might Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 6, y: 5 }, phylacteryType: 'might', phylacteryOwnerId: 'P2' },
  { id: 'immortality-ritual', name: 'Ritual Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 5 }, phylacteryType: 'ritual', phylacteryOwnerId: 'P2' },
];
immortalityState.players.P1.position = { x: 2, y: 2 };
immortalityState.players.P2.position = { x: 3, y: 2 };
immortalityState.players.P2.hp = 10;
immortalityState.players.P1.hand = [{ instanceId: 'immortality-attack', cardId: 'attack-3' }];
immortalityState.players.P2.hand = [{ instanceId: 'immortality-defense', cardId: 'immortality' }];
const immortalityAttack = applyGameCommand(immortalityState, { type: 'attack', playerId: 'P1', cardInstanceId: 'immortality-attack', targetId: 'P2' });
const immortalityDefense = immortalityAttack.ok ? applyCommand(immortalityAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'immortality-defense' }) : immortalityAttack;
assert.equal(immortalityDefense.ok, true, immortalityDefense.ok ? undefined : immortalityDefense.error);
if (immortalityDefense.ok) {
  assert.equal(immortalityDefense.state.combatReveal?.defendBase, 2, 'Immortality has base Defend Value 2.');
  assert.equal(immortalityDefense.state.players.P2.hp, 10, 'Immortality prevents all combat Damage while Wreckna has an active Phylactery.');
  assert.equal(immortalityDefense.state.phase, 'choosing-immortality-phylactery', 'Immortality requires a Phylactery sacrifice after combat.');
  const immortalityChoice = applyGameCommand(immortalityDefense.state, { type: 'immortality-phylactery-choice', playerId: 'P2', objectId: 'immortality-might' });
  assert.equal(immortalityChoice.ok, true);
  if (immortalityChoice.ok) {
    assert.deepEqual(immortalityChoice.state.players.P2.position, { x: 3, y: 2 }, 'Immortality sacrifices without teleporting Wreckna.');
    assert.equal(immortalityChoice.state.objects.some((object) => object.id === 'immortality-might'), false, 'Immortality destroys the chosen Phylactery.');
    assert.equal(immortalityChoice.state.objects.some((object) => object.id === 'immortality-ritual'), true, 'Immortality leaves unchosen Phylacteries active.');
    assert.equal(immortalityChoice.state.phase, 'active');
  }
}

const powerlessImmortalityState = createHotseatTestState(true, 'shinobi', 2, 'wreckna');
powerlessImmortalityState.objects = [];
powerlessImmortalityState.players.P1.position = { x: 2, y: 2 };
powerlessImmortalityState.players.P2.position = { x: 3, y: 2 };
powerlessImmortalityState.players.P2.hp = 10;
powerlessImmortalityState.players.P1.hand = [{ instanceId: 'powerless-immortality-attack', cardId: 'attack-3' }];
powerlessImmortalityState.players.P2.hand = [{ instanceId: 'powerless-immortality-defense', cardId: 'immortality' }];
const powerlessImmortalityAttack = applyGameCommand(powerlessImmortalityState, { type: 'attack', playerId: 'P1', cardInstanceId: 'powerless-immortality-attack', targetId: 'P2' });
const powerlessImmortalityDefense = powerlessImmortalityAttack.ok ? applyCommand(powerlessImmortalityAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'powerless-immortality-defense' }) : powerlessImmortalityAttack;
assert.equal(powerlessImmortalityDefense.ok, true);
if (powerlessImmortalityDefense.ok) {
  assert.equal(powerlessImmortalityDefense.state.players.P2.hp, 9, 'Without an active Phylactery, Immortality blocks 2 of the 3 combat Damage but prevents no further Damage.');
  assert.equal(powerlessImmortalityDefense.state.phase, 'active', 'Immortality requests no sacrifice without an active Phylactery.');
}

const graveyardReductionState = createHotseatTestState(true, 'shinobi', 2, 'wreckna');
graveyardReductionState.players.P1.position = { x: 2, y: 2 };
graveyardReductionState.players.P2.position = { x: 3, y: 2 };
graveyardReductionState.objects = [{ id: 'graveyard-adjacent-tomb', name: 'Tomb', kind: 'tomb', ownerId: 'P2', hp: 3, maxHp: 3, position: { x: 4, y: 2 }, heavy: true }];
graveyardReductionState.players.P1.hand = [{ instanceId: 'graveyard-reduction-attack', cardId: 'attack-3' }];
graveyardReductionState.players.P2.hand = [{ instanceId: 'graveyard-reduction-defense', cardId: 'graveyard' }];
const graveyardReductionAttack = applyGameCommand(graveyardReductionState, { type: 'attack', playerId: 'P1', cardInstanceId: 'graveyard-reduction-attack', targetId: 'P2' });
const graveyardReductionDefense = graveyardReductionAttack.ok ? applyGameCommand(graveyardReductionAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'graveyard-reduction-defense' }) : graveyardReductionAttack;
assert.equal(graveyardReductionDefense.ok, true);
if (graveyardReductionDefense.ok) {
  assert.equal(graveyardReductionDefense.state.combatReveal?.attackTotal, 3, 'Graveyard no longer decreases the played Attack Value.');
  assert.equal(graveyardReductionDefense.state.combatReveal?.defendTotal, 4, 'Graveyard has Value 4 when Wreckna is adjacent to a Tomb.');
  assert.equal(graveyardReductionDefense.state.objects.some((object) => object.id === 'graveyard-adjacent-tomb'), true, 'Graveyard no longer sacrifices a Tomb.');
}

const lichdomDirectState = createHotseatTestState(true, 'wreckna', 2);
lichdomDirectState.players.P1.hand = [{ instanceId: 'lichdom-direct', cardId: 'lichdom' }];
lichdomDirectState.players.P1.deck = [{ instanceId: 'lichdom-direct-draw', cardId: 'attack-2' }];
const lichdomDirect = applyGameCommand(lichdomDirectState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'lichdom-direct', destination: 'direct' });
assert.equal(lichdomDirect.ok, true);
if (lichdomDirect.ok) {
  assert.equal(lichdomDirect.state.phase, 'active', 'Lichdom can be played directly at Level 1 without target selection.');
  assert.equal(lichdomDirect.state.players.P1.hand.some((card) => card.instanceId === 'lichdom-direct-draw'), true, 'Lichdom Level 1 draws 1 Card.');
}

const lichdomLevelTwoState = createHotseatTestState(true, 'wreckna', 2);
lichdomLevelTwoState.players.P1.position = { x: 2, y: 4 };
lichdomLevelTwoState.objects = [
  { id: 'lichdom-level-two-object', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 4 } },
  { id: 'lichdom-out-of-range-object', name: 'Distant Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 } },
];
lichdomLevelTwoState.players.P1.hand = [];
lichdomLevelTwoState.players.P1.deck = [{ instanceId: 'lichdom-level-two-draw', cardId: 'defend-1' }];
lichdomLevelTwoState.players.P1.spellEcho = [null, { instanceId: 'lichdom-level-two', cardId: 'lichdom' }, null];
const lichdomLevelTwo = applyGameCommand(lichdomLevelTwoState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(lichdomLevelTwo.ok, true);
if (lichdomLevelTwo.ok) {
  assert.equal(lichdomLevelTwo.state.phase, 'choosing-lichdom-target', 'Lichdom Level 2 selects an Object before drawing or paying HP.');
  assert.equal(lichdomLevelTwo.state.players.P1.hand.length, 0, 'Lichdom does not draw before Object selection.');
  assert.equal(lichdomLevelTwo.state.players.P1.hp, 15, 'Lichdom does not sacrifice HP before Object selection.');
  assert.equal(applyGameCommand(lichdomLevelTwo.state, { type: 'lichdom-target', playerId: 'P1', objectId: 'lichdom-out-of-range-object' }).ok, false, 'A Wreckna Perk cannot select an Object beyond Wreckna\'s current Attack Range.');
  const cancelledLichdom = applyGameCommand(lichdomLevelTwo.state, { type: 'cancel-targeting', playerId: 'P1' });
  assert.equal(cancelledLichdom.ok, true);
  if (cancelledLichdom.ok) {
    assert.equal(cancelledLichdom.state.players.P1.actionsRemaining, 2, 'Cancelling Lichdom target selection restores the spent Action.');
    assert.equal(cancelledLichdom.state.players.P1.perkUsed, false, 'Cancelling Lichdom target selection restores Perk availability.');
    const restartedLichdom = applyGameCommand(cancelledLichdom.state, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
    const targetedLichdom = restartedLichdom.ok ? applyGameCommand(restartedLichdom.state, { type: 'lichdom-target', playerId: 'P1', objectId: 'lichdom-level-two-object' }) : restartedLichdom;
    assert.equal(targetedLichdom.ok, true);
    if (targetedLichdom.ok) {
      assert.equal(targetedLichdom.state.players.P1.hp, 14, 'Lichdom Level 2 sacrifices 1 HP after Object selection.');
      const completedLichdom = applyGameCommand(targetedLichdom.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' });
      assert.equal(completedLichdom.ok, true);
      if (completedLichdom.ok) {
        assert.equal(completedLichdom.state.phase, 'active');
        assert.equal(completedLichdom.state.players.P1.hand.some((card) => card.instanceId === 'lichdom-level-two-draw'), true, 'Lichdom draws only after its Level 2 Phylactery effect resolves.');
      }
    }
  }
}

const lichdomLevelThreeState = createHotseatTestState(true, 'wreckna', 2);
lichdomLevelThreeState.objects = [{ id: 'lichdom-level-three-object', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 2 } }];
lichdomLevelThreeState.players.P1.position = { x: 2, y: 2 };
lichdomLevelThreeState.players.P2.position = { x: 3, y: 2 };
lichdomLevelThreeState.players.P1.hand = [{ instanceId: 'lichdom-copy-source', cardId: 'attack-2' }];
lichdomLevelThreeState.players.P1.deck = [{ instanceId: 'lichdom-level-three-draw', cardId: 'defend-1' }];
lichdomLevelThreeState.players.P1.spellEcho = [null, null, { instanceId: 'lichdom-level-three', cardId: 'lichdom' }];
const lichdomLevelThree = applyGameCommand(lichdomLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
const lichdomThreeTarget = lichdomLevelThree.ok ? applyGameCommand(lichdomLevelThree.state, { type: 'lichdom-target', playerId: 'P1', objectId: 'lichdom-level-three-object' }) : lichdomLevelThree;
const lichdomThreePhylactery = lichdomThreeTarget.ok ? applyGameCommand(lichdomThreeTarget.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' }) : lichdomThreeTarget;
assert.equal(lichdomThreePhylactery.ok, true);
if (lichdomThreePhylactery.ok) {
  assert.equal(lichdomThreePhylactery.state.phase, 'choosing-lichdom-copy', 'Lichdom Level 3 creates its Phylactery, then draws, then requests a Hand Card.');
  assert.equal(lichdomThreePhylactery.state.players.P1.hand.some((card) => card.instanceId === 'lichdom-level-three-draw'), true);
  const copiedLichdomCard = applyGameCommand(lichdomThreePhylactery.state, { type: 'lichdom-copy-choice', playerId: 'P1', cardInstanceId: 'lichdom-copy-source' });
  assert.equal(copiedLichdomCard.ok, true);
  if (copiedLichdomCard.ok) {
    const copy = copiedLichdomCard.state.players.P1.hand.find((card) => card.cardId === 'attack-2' && card.instanceId !== 'lichdom-copy-source');
    assert.equal(copy?.oneTimeCopy, true, 'Lichdom marks the created Card as a one-time copy.');
    const usedCopy = copy ? applyGameCommand(copiedLichdomCard.state, { type: 'attack', playerId: 'P1', cardInstanceId: copy.instanceId, targetId: 'P2' }) : copiedLichdomCard;
    assert.equal(usedCopy.ok, true);
    if (usedCopy.ok && copy) assert.equal(usedCopy.state.players.P1.discard.some((card) => card.instanceId === copy.instanceId), false, 'A used Lichdom copy is Removed instead of entering Discard.');
    if (copy) {
      const discardCopyState = structuredClone(copiedLichdomCard.state);
      discardCopyState.players.P1.hand.push(
        { instanceId: 'lichdom-overflow-1', cardId: 'attack-2' },
        { instanceId: 'lichdom-overflow-2', cardId: 'attack-2' },
        { instanceId: 'lichdom-overflow-3', cardId: 'attack-2' },
      );
      discardCopyState.phase = 'choosing-end-discard';
      const discardedCopy = applyGameCommand(discardCopyState, { type: 'discard-card', playerId: 'P1', cardInstanceId: copy.instanceId });
      assert.equal(discardedCopy.ok, true);
      if (discardedCopy.ok) assert.equal(discardedCopy.state.players.P1.discard.some((card) => card.instanceId === copy.instanceId), false, 'A discarded Lichdom copy is Removed instead of entering Discard.');
    }
  }
}

const wrecknaMightState = createHotseatTestState(true, 'wreckna', 2);
(wrecknaMightState as any).simultaneousCombatStack = true;
wrecknaMightState.objects = [{ id: 'might-phylactery', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' }];
wrecknaMightState.players.P1.position = { x: 2, y: 2 };
wrecknaMightState.players.P2.position = { x: 3, y: 2 };
wrecknaMightState.players.P1.movementRemaining = 1;
wrecknaMightState.players.P1.hand = [{ instanceId: 'might-attack', cardId: 'attack-2' }];
wrecknaMightState.players.P2.hand = [{ instanceId: 'might-defense', cardId: 'defend-1' }];
const attackMight = applyGameCommand(wrecknaMightState, { type: 'attack', playerId: 'P1', cardInstanceId: 'might-attack', targetId: 'P2' });
const defendMight = attackMight.ok ? applyGameCommand(attackMight.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'might-defense' }) : attackMight;
assert.equal(defendMight.ok, true);
if (defendMight.ok) {
  assert.equal(defendMight.state.phase, 'choosing-combat-stack');
  const useMight = applyGameCommand(defendMight.state, { type: 'wreckna-might-choice', playerId: 'P1', use: true });
  assert.equal(useMight.ok, true);
  if (useMight.ok) {
    assert.equal(useMight.state.players.P1.movementRemaining, 0, 'Of Might spends 1 unspent MOV.');
    assert.equal(useMight.state.combatReveal?.attackTotal, 3, 'Of Might increases the played Attack Card Value by 1.');
  }
}

const hexState = createHotseatTestState(true, 'wreckna', 2);
(hexState as any).simultaneousCombatStack = true;
hexState.objects = [{ id: 'hex-might-phylactery', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' }];
hexState.players.P1.position = { x: 2, y: 2 };
hexState.players.P2.position = { x: 3, y: 2 };
hexState.players.P1.movementRemaining = 0;
hexState.players.P1.hand = [{ instanceId: 'hex-attack', cardId: 'hex' }];
hexState.players.P2.hand = [];
const hexAttack = applyGameCommand(hexState, { type: 'attack', playerId: 'P1', cardInstanceId: 'hex-attack', targetId: 'P2' });
const hexDefense = hexAttack.ok ? applyGameCommand(hexAttack.state, { type: 'pass-defense', playerId: 'P2' }) : hexAttack;
assert.equal(hexDefense.ok, true);
if (hexDefense.ok) {
  assert.equal(hexDefense.state.phase, 'choosing-combat-stack');
  assert.equal(effectiveMoveRange(hexDefense.state.players.P1), 2, 'Hex preserves Wreckna\'s maximum MOV.');
  assert.equal(hexDefense.state.players.P1.movementRemaining, 1, 'Hex immediately restores 1 MOV to Wreckna.');
  assert.equal(effectiveMoveRange(hexDefense.state.players.P2), hexDefense.state.players.P2.moveRange, 'Hex preserves the target\'s maximum MOV.');
  const hexMight = applyGameCommand(hexDefense.state, { type: 'wreckna-might-choice', playerId: 'P1', use: true });
  assert.equal(hexMight.ok, true, 'Hex movement can immediately pay for Phylactery of Might.');
  if (hexMight.ok) assert.equal(hexMight.state.combatReveal?.attackTotal, 3);
}

const blockedHexState = createHotseatTestState(true, 'wreckna', 2);
(blockedHexState as any).simultaneousCombatStack = true;
blockedHexState.players.P1.position = { x: 2, y: 2 };
blockedHexState.players.P2.position = { x: 3, y: 2 };
blockedHexState.players.P1.hand = [{ instanceId: 'blocked-hex', cardId: 'hex' }];
blockedHexState.players.P2.hand = [{ instanceId: 'hex-block', cardId: 'block' }];
const blockedHexAttack = applyGameCommand(blockedHexState, { type: 'attack', playerId: 'P1', cardInstanceId: 'blocked-hex', targetId: 'P2' });
const blockedHexDefense = blockedHexAttack.ok ? applyGameCommand(blockedHexAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'hex-block' }) : blockedHexAttack;
assert.equal(blockedHexDefense.ok, true);
if (blockedHexDefense.ok) {
  assert.equal(blockedHexDefense.state.players.P1.hexMovementBonus ?? 0, 0, 'A blocking Defend Card cancels Hex movement gain.');
  assert.equal(blockedHexDefense.state.players.P2.hexMovementPenalty ?? 0, 0, 'A blocking Defend Card cancels Hex movement loss.');
}

const hexExpiryState = createHotseatTestState(true, 'wreckna', 2);
hexExpiryState.activePlayerId = 'P2';
hexExpiryState.players.P1.hexMovementBonus = 1;
hexExpiryState.players.P2.hexMovementPenalty = 1;
hexExpiryState.players.P2.hexMovementStolenBy = { P1: 1 };
const expiredHex = applyGameCommand(hexExpiryState, { type: 'end-turn', playerId: 'P2' });
assert.equal(expiredHex.ok, true);
if (expiredHex.ok) {
  assert.equal(expiredHex.state.players.P1.hexMovementBonus, 0, 'Wreckna\'s stolen maximum MOV expires with the target penalty.');
  assert.equal(expiredHex.state.players.P2.hexMovementPenalty, 0, 'Hex expires at the end of the target\'s next turn.');
}

const tombBlockState = createHotseatTestState(true, 'shinobi', 2, 'wreckna');
tombBlockState.objects = [{ id: 'tomb-block-phylactery', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'ritual', phylacteryOwnerId: 'P2' }];
tombBlockState.players.P1.position = { x: 2, y: 2 };
tombBlockState.players.P2.position = { x: 3, y: 2 };
tombBlockState.players.P2.hp = 14;
tombBlockState.players.P1.hand = [{ instanceId: 'tomb-block-attack', cardId: 'light-the-saber' }];
tombBlockState.players.P2.hand = [{ instanceId: 'tomb-block-defense', cardId: 'tomb-block' }];
const tombBlockAttack = applyGameCommand(tombBlockState, { type: 'attack', playerId: 'P1', cardInstanceId: 'tomb-block-attack', targetId: 'P2' });
const tombBlockDefense = tombBlockAttack.ok ? applyCommand(tombBlockAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'tomb-block-defense' }) : tombBlockAttack;
assert.equal(tombBlockDefense.ok, true);
if (tombBlockDefense.ok) {
  assert.equal(tombBlockDefense.state.players.P2.hp, 14, 'Tomb Block does not restore HP when Wreckna has an active Phylactery.');
  assert.equal(tombBlockDefense.state.objects.filter((object) => object.kind === 'tomb' && object.ownerId === 'P2').length, 1, 'Tomb Block creates one Tomb on an empty adjacent Square.');
  const createdTomb = tombBlockDefense.state.objects.find((object) => object.kind === 'tomb' && object.ownerId === 'P2')!;
  assert.equal(distance(createdTomb.position, tombBlockDefense.state.players.P2.position), 1, 'Tomb Block creates its Tomb adjacent to Wreckna.');
  assert.equal(tombBlockDefense.state.players.P2.pinnedStacks, 0, 'Tomb Block cancels the Attack Card effect.');
}

const tombBlockObjectState = createHotseatTestState(true, 'shinobi', 2, 'wreckna');
tombBlockObjectState.players.P1.position = { x: 2, y: 2 };
tombBlockObjectState.players.P2.position = { x: 3, y: 2 };
tombBlockObjectState.objects = [
  { id: 'replace-with-tomb', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 2 } },
  ...[{ x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }, { x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 }].map((position, index) => ({ id: `tomb-column-${index}`, name: 'Column', kind: 'wall-pillar' as const, hp: 999, maxHp: 999, position })),
];
(tombBlockObjectState as any).questPhases = { actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: { id: 'the-elephant', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null, objectEffectsThisTurn: {}, objectRespawns: [] };
tombBlockObjectState.players.P1.hand = [{ instanceId: 'object-tomb-attack', cardId: 'attack-2' }];
tombBlockObjectState.players.P2.hand = [{ instanceId: 'object-tomb-defense', cardId: 'tomb-block' }];
const objectTombAttack = applyGameCommand(tombBlockObjectState, { type: 'attack', playerId: 'P1', cardInstanceId: 'object-tomb-attack', targetId: 'P2' });
const objectTombDefense = objectTombAttack.ok ? applyCommand(objectTombAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'object-tomb-defense' }) : objectTombAttack;
assert.equal(objectTombDefense.ok, true);
if (objectTombDefense.ok) {
  assert.equal(objectTombDefense.state.objects.some((object) => object.id === 'replace-with-tomb'), false, 'Tomb Block destroys a non-Column Object selected on its random adjacent Square.');
  assert.equal(objectTombDefense.state.objects.some((object) => object.kind === 'tomb' && object.position.x === 4 && object.position.y === 2), true, 'Tomb Block creates its Tomb on the destroyed Object\'s Square.');
  assert.equal((objectTombDefense.state as any).questPhases.currentQuest.progress.P2, 1, 'The Object destroyed by Tomb Block counts toward The Elephant Action Quest.');
}

const sacrificeState = createHotseatTestState(true, 'shinobi', 2, 'wreckna');
sacrificeState.objects = [{ id: 'sacrifice-object', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 2 } }];
sacrificeState.players.P1.position = { x: 2, y: 2 };
sacrificeState.players.P2.position = { x: 3, y: 2 };
sacrificeState.players.P1.hand = [{ instanceId: 'sacrifice-attack', cardId: 'attack-3' }];
sacrificeState.players.P2.hand = [{ instanceId: 'sacrifice-defense', cardId: 'sacrifice' }];
const sacrificeAttack = applyGameCommand(sacrificeState, { type: 'attack', playerId: 'P1', cardInstanceId: 'sacrifice-attack', targetId: 'P2' });
const sacrificeDefense = sacrificeAttack.ok ? applyCommand(sacrificeAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'sacrifice-defense' }) : sacrificeAttack;
assert.equal(sacrificeDefense.ok, true);
if (sacrificeDefense.ok) {
  assert.equal(sacrificeDefense.state.players.P1.hp, 19, 'Sacrifice immediately forces the attacking enemy to sacrifice 1 HP.');
  assert.ok(sacrificeDefense.state.players.P1.hand.some((card) => card.cardId === 'grave-chill'), 'Sacrifice adds Grave Chill before creating the Tomb.');
  assert.equal(sacrificeDefense.state.phase, 'choosing-sacrifice-tomb-square', 'Losing with Sacrifice requires Wreckna to choose an empty Square within attacking range.');
  const sacrificeTarget = applyGameCommand(sacrificeDefense.state, { type: 'sacrifice-tomb-square', playerId: 'P2', to: { x: 4, y: 3 } });
  assert.equal(sacrificeTarget.ok, true);
  if (sacrificeTarget.ok) {
    assert.equal(sacrificeTarget.state.phase, 'active');
    assert.equal(sacrificeTarget.state.objects.some((object) => object.kind === 'tomb' && object.ownerId === 'P2' && object.position.x === 4 && object.position.y === 3), true, 'Sacrifice creates a Tomb on the selected empty Square.');
    assert.equal(sacrificeTarget.state.objects.some((object) => Boolean(object.phylacteryType)), false, 'Sacrifice no longer creates a Phylactery.');
  }
}

const brainFreezeState = createHotseatTestState(true, 'wreckna', 2, 'wreckna');
(brainFreezeState as any).simultaneousCombatStack = true;
brainFreezeState.objects = [{ id: 'brain-freeze-might', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' }];
brainFreezeState.players.P1.position = { x: 2, y: 2 };
brainFreezeState.players.P2.position = { x: 3, y: 2 };
brainFreezeState.players.P1.movementRemaining = 1;
brainFreezeState.players.P1.hand = [{ instanceId: 'brain-attack', cardId: 'attack-2' }, { instanceId: 'brain-banner', cardId: 'banner' }];
brainFreezeState.players.P2.hand = [{ instanceId: 'brain-defense', cardId: 'brain-freeze' }];
const brainFreezeAttack = applyGameCommand(brainFreezeState, { type: 'attack', playerId: 'P1', cardInstanceId: 'brain-attack', targetId: 'P2' });
const brainFreezeDefense = brainFreezeAttack.ok ? applyGameCommand(brainFreezeAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'brain-defense' }) : brainFreezeAttack;
assert.equal(brainFreezeDefense.ok, true);
if (brainFreezeDefense.ok) {
  assert.equal(brainFreezeDefense.state.players.P1.movementRemaining, 1, 'Brain Freeze preserves unspent MOV.');
  assert.equal(brainFreezeDefense.state.players.P2.brainFreezeMovementBonus ?? 0, 0, 'Brain Freeze grants no movement bonus.');
  assert.equal(brainFreezeDefense.state.players.P1.brainFreezeCombatBlocked, true, 'Brain Freeze blocks the attacker\'s Combat Cards and Combat Effects.');
  assert.equal(brainFreezeDefense.state.players.P1.hand.some((card) => card.instanceId === 'brain-banner'), true, 'Brain Freeze leaves the blocked Combat Card in Hand.');
  assert.equal(applicableCombatCardInstanceIds(brainFreezeDefense.state, 'P1').length, 0, 'The affected attacker has no applicable Combat Cards.');
  const blockedMight = applyGameCommand(brainFreezeDefense.state, { type: 'wreckna-might-choice', playerId: 'P1', use: true });
  assert.equal(blockedMight.ok, false, 'Brain Freeze prevents Phylactery of Might as a Combat Effect.');
}
const brainFreezeExpiry = createHotseatTestState(true, 'wreckna', 2);
brainFreezeExpiry.players.P1.brainFreezeCombatBlocked = true;
const expiredBrainFreeze = applyGameCommand(brainFreezeExpiry, { type: 'end-turn', playerId: 'P1' });
assert.equal(expiredBrainFreeze.ok, true);
if (expiredBrainFreeze.ok) assert.equal(expiredBrainFreeze.state.players.P1.brainFreezeCombatBlocked, false, 'Brain Freeze expires at the end of the affected attacker\'s turn.');

const fingerOfDeathState = createHotseatTestState(true, 'wreckna', 2);
fingerOfDeathState.objects = [];
fingerOfDeathState.players.P1.position = { x: 2, y: 2 };
fingerOfDeathState.players.P2.position = { x: 3, y: 2 };
fingerOfDeathState.players.P1.hand = [{ instanceId: 'finger-normal', cardId: 'finger-of-death' }];
fingerOfDeathState.players.P2.hand = [];
const fingerNormalAttack = applyGameCommand(fingerOfDeathState, { type: 'attack', playerId: 'P1', cardInstanceId: 'finger-normal', targetId: 'P2' });
assert.equal(fingerNormalAttack.ok, true);
if (fingerNormalAttack.ok) {
  assert.equal(fingerNormalAttack.state.pendingAttack?.attackValue, 2, 'Finger of Death has Attack Value 2 without Phylactery of Might.');
  const fingerResolved = applyCommand(fingerNormalAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(fingerResolved.ok, true);
  if (fingerResolved.ok) {
    assert.equal(fingerResolved.state.players.P2.deck.at(-1)?.cardId, 'headache', "Finger of Death adds Headache on top of the target's Deck after combat.");
    assert.equal(fingerResolved.state.players.P2.hand.some((card: any) => card.cardId === 'exhaust'), false, "Finger of Death no longer adds Exhaust to the target's Hand.");
  }
}

const empoweredFingerState = createHotseatTestState(true, 'wreckna', 2);
empoweredFingerState.objects = [{ id: 'finger-might-phylactery', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 7, y: 7 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' }];
empoweredFingerState.players.P1.position = { x: 2, y: 2 };
empoweredFingerState.players.P2.position = { x: 3, y: 2 };
empoweredFingerState.players.P1.hand = [{ instanceId: 'finger-empowered', cardId: 'finger-of-death' }];
const empoweredFingerAttack = applyGameCommand(empoweredFingerState, { type: 'attack', playerId: 'P1', cardInstanceId: 'finger-empowered', targetId: 'P2' });
assert.equal(empoweredFingerAttack.ok, true);
if (empoweredFingerAttack.ok) assert.equal(empoweredFingerAttack.state.pendingAttack?.attackValue, 4, 'Finger of Death has Attack Value 4 while Phylactery of Might is active.');

const drainStrengthChoiceState = createHotseatTestState(true, 'wreckna', 2);
drainStrengthChoiceState.objects = [];
drainStrengthChoiceState.players.P1.position = { x: 2, y: 2 };
drainStrengthChoiceState.players.P2.position = { x: 3, y: 2 };
drainStrengthChoiceState.players.P1.hand = [{ instanceId: 'drain-choice', cardId: 'drain-strength' }];
drainStrengthChoiceState.players.P2.hand = [{ instanceId: 'drain-defend-one', cardId: 'defend-1' }, { instanceId: 'drain-defend-two', cardId: 'block' }];
const drainChoiceAttack = applyGameCommand(drainStrengthChoiceState, { type: 'attack', playerId: 'P1', cardInstanceId: 'drain-choice', targetId: 'P2' });
assert.equal(drainChoiceAttack.ok, true);
if (drainChoiceAttack.ok) {
  assert.equal(drainChoiceAttack.state.phase, 'defending', 'The target commits its defense before Drain Strength resolves.');
  const drainLockedDefense = applyGameCommand(drainChoiceAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'drain-defend-one' });
  assert.equal(drainLockedDefense.ok, true);
  assert.equal(drainLockedDefense.state.phase, 'choosing-force-disarm-discard');
  const drainChosenDiscard = applyGameCommand(drainLockedDefense.state, { type: 'force-disarm-discard', playerId: 'P2', cardInstanceId: 'drain-defend-two' });
  assert.equal(drainChosenDiscard.ok, true);
  if (drainChosenDiscard.ok) {
    assert.ok(drainChosenDiscard.state.combatReveal, 'The locked defense resumes automatically after the discard.');
    assert.equal(drainChosenDiscard.state.pendingAttack?.attackValue, 3, 'Drain Strength retains Value 3 when a Defend Card is discarded.');
    assert.equal(drainChosenDiscard.state.players.P2.discard.some((card) => card.instanceId === 'drain-defend-one'), true);
  }
}

const drainStrengthHealState = createHotseatTestState(true, 'wreckna', 2);
drainStrengthHealState.objects = [];
drainStrengthHealState.players.P1.position = { x: 2, y: 2 };
drainStrengthHealState.players.P2.position = { x: 3, y: 2 };
drainStrengthHealState.players.P1.hp = 12;
drainStrengthHealState.players.P1.movementRemaining = 0;
drainStrengthHealState.players.P2.movementRemaining = 2;
drainStrengthHealState.players.P2.freeMoveUsed = true;
drainStrengthHealState.players.P1.hand = [{ instanceId: 'drain-heal', cardId: 'drain-strength' }];
drainStrengthHealState.players.P2.hand = [{ instanceId: 'not-a-defense', cardId: 'attack-2' }];
const drainHealDeclaration = applyGameCommand(drainStrengthHealState, { type: 'attack', playerId: 'P1', cardInstanceId: 'drain-heal', targetId: 'P2' });
assert.equal(drainHealDeclaration.ok, true);
const drainHealAttack = applyGameCommand(drainHealDeclaration.state, { type: 'pass-defense', playerId: 'P2' });
assert.equal(drainHealAttack.ok, true);
if (drainHealAttack.ok) {
  assert.ok(drainHealAttack.state.combatReveal);
  assert.equal(drainHealAttack.state.pendingAttack?.attackValue, 1, 'Drain Strength becomes Value 1 when the target cannot discard a Defend Card.');
  assert.equal(drainHealAttack.state.players.P1.hp, 12, 'Drain Strength no longer restores HP when no Defend Card can be discarded.');
  assert.equal(drainHealAttack.state.players.P1.movementRemaining, 2, 'Drain Strength immediately applies the 2 stolen MOV to Wreckna.');
  assert.equal(effectiveMoveRange(drainHealAttack.state.players.P1), 4, 'Drain Strength increases Wreckna\'s maximum MOV by 2.');
  assert.equal(drainHealAttack.state.players.P2.movementRemaining, 0, 'Drain Strength removes up to 2 currently unspent MOV from the target.');
  assert.equal(effectiveMoveRange(drainHealAttack.state.players.P2), 0, 'Drain Strength reduces the target\'s maximum MOV by 2 until turn end.');
}

const shadowBarterState = createHotseatTestState(true, 'wreckna', 2);
shadowBarterState.objects = [];
shadowBarterState.players.P1.position = { x: 2, y: 2 };
shadowBarterState.players.P2.position = { x: 4, y: 2 };
shadowBarterState.players.P1.hand = [{ instanceId: 'shadow-barter-attack', cardId: 'shadow-barter' }];
shadowBarterState.players.P1.deck = [{ instanceId: 'shadow-barter-draw', cardId: 'attack-3' }];
shadowBarterState.players.P2.hand = [{ instanceId: 'shadow-barter-enemy-card', cardId: 'attack-2' }];
const shadowBarterAttack = applyCommand(shadowBarterState, { type: 'attack', playerId: 'P1', cardInstanceId: 'shadow-barter-attack', targetId: 'P2' });
const shadowBarterCombat = shadowBarterAttack.ok ? applyCommand(shadowBarterAttack.state, { type: 'pass-defense', playerId: 'P2' }) : shadowBarterAttack;
assert.equal(shadowBarterCombat.ok, true);
if (shadowBarterCombat.ok) {
  assert.equal(shadowBarterCombat.state.phase, 'choosing-shadow-barter-discard');
  assert.equal(shadowBarterCombat.state.players.P1.hand.some((card: any) => card.instanceId === 'shadow-barter-draw'), true, 'Shadow Barter draws 1 Card after combat.');
  const shadowBarterDiscard = applyGameCommand(shadowBarterCombat.state, { type: 'shadow-barter-discard', playerId: 'P2', cardInstanceId: 'shadow-barter-enemy-card' });
  assert.equal(shadowBarterDiscard.ok, true);
  if (shadowBarterDiscard.ok) {
    assert.equal(shadowBarterDiscard.state.players.P2.discard.some((card) => card.instanceId === 'shadow-barter-enemy-card'), true, 'The enemy discards 1 chosen Card after Shadow Barter.');
    assert.equal(shadowBarterDiscard.state.phase, 'choosing-shadow-barter-tomb-square');
    const shadowBarterTomb = applyGameCommand(shadowBarterDiscard.state, { type: 'shadow-barter-tomb-square', playerId: 'P1', to: { x: 3, y: 2 } });
    assert.equal(shadowBarterTomb.ok, true);
    if (shadowBarterTomb.ok) {
      assert.equal(shadowBarterTomb.state.objects.some((object) => object.kind === 'tomb' && object.ownerId === 'P1' && object.position.x === 3 && object.position.y === 2), true, 'Shadow Barter creates a Tomb within Range.');
      assert.equal(shadowBarterTomb.state.phase, 'active');
    }
  }
}

const enfeebleState = createHotseatTestState(true, 'wreckna', 2);
enfeebleState.objects = [];
enfeebleState.players.P1.position = { x: 2, y: 2 };
enfeebleState.players.P2.position = { x: 3, y: 2 };
enfeebleState.players.P1.hand = [{ instanceId: 'enfeeble-attack', cardId: 'enfeeble' }];
enfeebleState.players.P2.hand = [
  { instanceId: 'enfeeble-target-attack-1', cardId: 'attack-2' },
  { instanceId: 'enfeeble-target-attack-2', cardId: 'attack-3' },
  { instanceId: 'enfeeble-target-defend', cardId: 'defend-1' },
];
const enfeebleAttack = applyCommand(enfeebleState, { type: 'attack', playerId: 'P1', cardInstanceId: 'enfeeble-attack', targetId: 'P2' });
const enfeebleCombat = enfeebleAttack.ok ? applyCommand(enfeebleAttack.state, { type: 'pass-defense', playerId: 'P2' }) : enfeebleAttack;
assert.equal(enfeebleCombat.ok, true);
if (enfeebleCombat.ok) {
  assert.equal(enfeebleCombat.state.players.P2.hand.filter((card: any) => cardDefinition(card).kind === 'attack').length, 1, 'Enfeeble forces exactly 1 random Attack Card from the target\'s Hand into Discard.');
  assert.equal(enfeebleCombat.state.players.P2.discard.filter((card: any) => ['attack-2', 'attack-3'].includes(card.cardId)).length, 1);
  assert.equal(enfeebleCombat.state.players.P2.hand.some((card: any) => card.cardId === 'grave-chill'), false, 'Enfeeble does not add Grave Chill when it successfully discards an Attack Card.');
  assert.equal(enfeebleCombat.state.players.P2.hand.some((card: any) => card.cardId === 'exhaust'), true, 'Enfeeble adds Exhaust even when an Attack Card is discarded.');
  assert.equal(enfeebleCombat.state.players.P2.discard.some((card: any) => card.cardId === 'exhaust'), false);
}

const enfeebleFallbackState = createHotseatTestState(true, 'wreckna', 2);
enfeebleFallbackState.objects = [];
enfeebleFallbackState.players.P1.position = { x: 2, y: 2 };
enfeebleFallbackState.players.P2.position = { x: 3, y: 2 };
enfeebleFallbackState.players.P1.hand = [{ instanceId: 'enfeeble-fallback-attack', cardId: 'enfeeble' }];
enfeebleFallbackState.players.P2.hand = [{ instanceId: 'enfeeble-fallback-defend', cardId: 'defend-1' }];
const enfeebleFallbackAttack = applyCommand(enfeebleFallbackState, { type: 'attack', playerId: 'P1', cardInstanceId: 'enfeeble-fallback-attack', targetId: 'P2' });
const enfeebleFallbackCombat = enfeebleFallbackAttack.ok ? applyCommand(enfeebleFallbackAttack.state, { type: 'pass-defense', playerId: 'P2' }) : enfeebleFallbackAttack;
assert.equal(enfeebleFallbackCombat.ok, true);
if (enfeebleFallbackCombat.ok) {
  assert.equal(enfeebleFallbackCombat.state.players.P2.hand.some((card: any) => card.cardId === 'grave-chill'), true, 'Enfeeble adds Grave Chill to the target\'s Hand only when no Attack Card can be discarded.');
  assert.equal(enfeebleFallbackCombat.state.players.P2.hand.some((card: any) => card.cardId === 'exhaust'), true, 'Enfeeble also adds Exhaust in the no-Attack fallback.');
  assert.equal(enfeebleFallbackCombat.state.players.P2.discard.some((card: any) => card.cardId === 'exhaust'), false);
}

const blockedEnfeebleState = createHotseatTestState(true, 'wreckna', 2, 'shinobi');
blockedEnfeebleState.objects = [];
blockedEnfeebleState.players.P1.position = { x: 2, y: 2 };
blockedEnfeebleState.players.P2.position = { x: 3, y: 2 };
blockedEnfeebleState.players.P1.hand = [{ instanceId: 'blocked-enfeeble-attack', cardId: 'enfeeble' }];
blockedEnfeebleState.players.P2.hand = [{ instanceId: 'blocked-enfeeble-block', cardId: 'block' }, { instanceId: 'blocked-enfeeble-target-attack', cardId: 'attack-2' }];
const blockedEnfeebleAttack = applyCommand(blockedEnfeebleState, { type: 'attack', playerId: 'P1', cardInstanceId: 'blocked-enfeeble-attack', targetId: 'P2' });
const blockedEnfeebleCombat = blockedEnfeebleAttack.ok ? applyCommand(blockedEnfeebleAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'blocked-enfeeble-block' }) : blockedEnfeebleAttack;
assert.equal(blockedEnfeebleCombat.ok, true);
if (blockedEnfeebleCombat.ok) {
  assert.equal(blockedEnfeebleCombat.state.players.P2.hand.some((card: any) => card.instanceId === 'blocked-enfeeble-target-attack'), true, 'Effect-blocking Defend Cards cancel Enfeeble\'s random discard.');
  assert.equal(blockedEnfeebleCombat.state.players.P2.hand.some((card: any) => card.cardId === 'grave-chill'), false, 'Effect-blocking Defend Cards cancel Enfeeble\'s Grave Chill.');
}
const characterDuelHotseat = createHotseatTestState(false, 'magician', 2, 'orkk') as any;
assert.equal(characterDuelHotseat.players.P1.character, 'magician', 'Hotseat Duel keeps the selected Player 1 Character.');
assert.equal(characterDuelHotseat.players.P2.character, 'orkk', 'Hotseat Duel supports a selected Character for Player 2.');
assert.equal(characterDuelHotseat.players.P2.name, 'Da Orkk');
assert.deepEqual(characterDuelHotseat.openingSetup?.pendingPlayerIds, ['P1', 'P2'], 'Both selected Characters complete the opening setup.');
const loganTestState = createHotseatTestState();
assert.equal(loganTestState.boardSize, 11);
assert.deepEqual(Object.keys(loganTestState.players).sort(), ['P1', 'P2', 'P3'], 'The FFA Test Room has one selected Character and two Test Dummies.');
assert.equal(loganTestState.objects.length, 5);
assert.deepEqual(loganTestState.objects.map((object) => cellLabel(object.position)).sort(), ['B2', 'B3', 'D10', 'F5', 'G10']);
assert.equal(loganTestState.players.P1.character, 'magician');
assert.equal(loganTestState.players.P1.name, 'Long Hat Logan');
assert.equal(loganTestState.players.P1.moveRange, 3, 'Long Hat Logan should have a base Movement Range of 3.');
assert.equal(loganTestState.players.P1.attackRange, 2, 'Long Hat Logan should have an Attack Range of 2.');
assert.equal(loganTestState.players.P1.maxHp, 18);
assert.equal(loganTestState.phase, 'choosing-focus');
assert.equal(loganTestState.players.P1.hand.length, 0);
assert.equal(loganTestState.players.P2.character, 'dummy');
assert.equal(loganTestState.players.P2.hand.length, 5);
assert.equal(loganTestState.players.P3.character, 'dummy');
assert.equal(loganTestState.players.P3.name, 'Test Dummy 2');
assert.equal(loganTestState.players.P3.hand.length, 5);
assert.equal(cellLabel(loganTestState.players.P3.position), 'G7');
assert.equal(loganTestState.players.P2.hand.every((instance) => ['attack-2', 'attack-3', 'light-the-saber', 'dance-through', 'force-disarm', 'cut-them-legs', 'hello-there', 'arcane-bolt', 'snowball-effect', 'mana-blast', 'mana-barrage', 'grimoire-cleanse', 'feint', 'weak-feint', 'judgement'].includes(instance.cardId)), true);
const chainTest = createHotseatTestState(true);
chainTest.players.P1.position = { x: 1, y: 3 };
chainTest.players.P2.position = { x: 3, y: 3 };
chainTest.objects = [{ id: 'chain-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 3 } }];
const chainCard = chainTest.players.P1.hand.find((card) => card.cardId === 'chain-lightning')!;
const startChain = applyCommand(chainTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: chainCard.instanceId, destination: 'direct' });
assert.equal(startChain.ok, true);
if (startChain.ok) {
  assert.equal(startChain.state.phase, 'choosing-chain-lightning-target');
  assert.equal(startChain.state.chainLightning?.bounces, 1, 'Chain Lightning Level 1 has one bounce without Consume.');
  const resolveChain = applyCommand(startChain.state, { type: 'chain-lightning-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(resolveChain.ok, true);
  if (resolveChain.ok) {
    assert.equal(resolveChain.state.players.P2.hp, 19);
    assert.equal(resolveChain.state.objects.some((object) => object.id === 'chain-box'), false);
  }
}
const chainConsumeLevelOne = createHotseatTestState(true);
chainConsumeLevelOne.players.P1.manaMode = 'consume';
const chainConsumeLevelOneCard = chainConsumeLevelOne.players.P1.hand.find((card) => card.cardId === 'chain-lightning')!;
const startChainConsumeLevelOne = applyCommand(chainConsumeLevelOne, { type: 'play-perk', playerId: 'P1', cardInstanceId: chainConsumeLevelOneCard.instanceId, destination: 'direct' });
assert.equal(startChainConsumeLevelOne.ok, true);
if (startChainConsumeLevelOne.ok) assert.equal(startChainConsumeLevelOne.state.chainLightning?.bounces, 2, 'Chain Lightning Consume adds one bounce at Level 1.');
const chainConsumeLevelThree = createHotseatTestState(true);
chainConsumeLevelThree.players.P1.manaMode = 'consume';
const chainConsumeLevelThreeCard = chainConsumeLevelThree.players.P1.hand.find((card) => card.cardId === 'chain-lightning')!;
chainConsumeLevelThree.players.P1.hand = chainConsumeLevelThree.players.P1.hand.filter((card) => card.instanceId !== chainConsumeLevelThreeCard.instanceId);
chainConsumeLevelThree.players.P1.spellEcho[2] = chainConsumeLevelThreeCard;
const startChainConsumeLevelThree = applyCommand(chainConsumeLevelThree, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(startChainConsumeLevelThree.ok, true);
if (startChainConsumeLevelThree.ok) assert.equal(startChainConsumeLevelThree.state.chainLightning?.bounces, 4, 'Chain Lightning Consume adds one bounce to the three Level 3 bounces.');
const magicHandTest = createHotseatTestState(true);
magicHandTest.players.P1.position = { x: 1, y: 0 };
magicHandTest.objects.push({ id: 'magic-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 0 } });
magicHandTest.players.P1.manaMode = 'consume';
const magicCard = magicHandTest.players.P1.hand.find((card) => card.cardId === 'magic-hand')!;
const startMagic = applyCommand(magicHandTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: magicCard.instanceId, destination: 'direct' });
assert.equal(startMagic.ok, true);
if (startMagic.ok) {
  assert.deepEqual(
    wizardActionEventForCommand(startMagic.state, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'object', targetId: 'magic-box' }),
    { playerId: 'P1', action: 'spell-targeted', spell: 'magic-hand', target: { x: 2, y: 0 }, hold: true, targetKind: 'object', targetId: 'magic-box' },
    'An accepted online Magic Hand target produces a semantic Wizard action event for every client.',
  );
  const targetMagic = applyCommand(startMagic.state, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'object', targetId: 'magic-box' });
  assert.equal(targetMagic.ok, true);
  if (targetMagic.ok) {
    assert.deepEqual(
      wizardActionEventForCommand(targetMagic.state, { type: 'magic-hand-direction', playerId: 'P1', to: { x: 5, y: 0 } }),
      { playerId: 'P1', action: 'spell-resolved', spell: 'magic-hand' },
      'Resolving Magic Hand produces a semantic completion event so every client releases the held Power pose.',
    );
    const resolveMagic = applyCommand(targetMagic.state, { type: 'magic-hand-direction', playerId: 'P1', to: { x: 3, y: 0 } });
    assert.equal(resolveMagic.ok, true);
    if (resolveMagic.ok) {
      assert.deepEqual(resolveMagic.state.objects.find((object) => object.id === 'magic-box')?.position, { x: 3, y: 0 }, 'Level 1 Magic Hand moves an Object to the clicked Square within 3 Squares.');
      assert.equal(resolveMagic.state.players.P1.actionsRemaining, 2, 'Magic Hand Consume refunds the Action spent to use it.');
    }
  }
}
const globalMagicHandTest = createHotseatTestState(true);
globalMagicHandTest.players.P1.position = { x: 1, y: 0 };
globalMagicHandTest.players.P2.position = { x: 4, y: 1 };
globalMagicHandTest.objects = [{ id: 'global-magic-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 6, y: 0 } }];
const globalMagicCard = globalMagicHandTest.players.P1.hand.find((card) => card.cardId === 'magic-hand')!;
const startGlobalMagic = applyCommand(globalMagicHandTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: globalMagicCard.instanceId, destination: 'direct' });
assert.equal(startGlobalMagic.ok, true);
if (startGlobalMagic.ok) {
  startGlobalMagic.state.magicHand!.level = 2;
  const targetGlobalMagic = applyCommand(startGlobalMagic.state, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'object', targetId: 'global-magic-box' });
  assert.equal(targetGlobalMagic.ok, true, 'Magic Hand should target any visible Object at global Range.');
  if (targetGlobalMagic.ok) {
    const resolveGlobalMagic = applyCommand(targetGlobalMagic.state, { type: 'magic-hand-direction', playerId: 'P1', to: { x: 7, y: 0 } });
    assert.equal(resolveGlobalMagic.ok, true);
    if (resolveGlobalMagic.ok) assert.deepEqual(resolveGlobalMagic.state.objects.find((object) => object.id === 'global-magic-box')?.position, { x: 7, y: 0 }, 'Level 2 Magic Hand has global targeting Range and stops on the clicked Square.');
  }
}
const collisionMagicHandTest = createHotseatTestState(true);
collisionMagicHandTest.players.P1.position = { x: 1, y: 0 };
collisionMagicHandTest.players.P2.position = { x: 4, y: 0 };
collisionMagicHandTest.objects = [{ id: 'collision-magic-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 0 } }];
const collisionMagicCard = collisionMagicHandTest.players.P1.hand.find((card) => card.cardId === 'magic-hand')!;
const startCollisionMagic = applyCommand(collisionMagicHandTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: collisionMagicCard.instanceId, destination: 'direct' });
assert.equal(startCollisionMagic.ok, true);
if (startCollisionMagic.ok && startCollisionMagic.state.magicHand) {
  startCollisionMagic.state.magicHand.level = 3;
  startCollisionMagic.state.magicHand.distance = 16;
  const targetCollisionMagic = applyCommand(startCollisionMagic.state, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'object', targetId: 'collision-magic-box' });
  assert.equal(targetCollisionMagic.ok, true);
  if (targetCollisionMagic.ok) {
    const resolveCollisionMagic = applyCommand(targetCollisionMagic.state, { type: 'magic-hand-direction', playerId: 'P1', to: { x: 8, y: 0 } });
    assert.equal(resolveCollisionMagic.ok, true);
    if (resolveCollisionMagic.ok) {
      assert.deepEqual(resolveCollisionMagic.state.objects.find((object) => object.id === 'collision-magic-box')?.position, { x: 3, y: 0 });
      assert.deepEqual(resolveCollisionMagic.state.players.P2.position, { x: 8, y: 0 }, 'Level 3 global push distance transfers the remaining momentum through a collision.');
      assert.equal(resolveCollisionMagic.state.players.P2.hp, 20, 'Magic Hand collisions deal no Damage to either the thrown entity or the struck entity.');
      assert.deepEqual(resolveCollisionMagic.state.players.P2.visualMovement?.path, [{ x: 5, y: 0 }, { x: 6, y: 0 }, { x: 7, y: 0 }, { x: 8, y: 0 }], 'A kinetically pushed character receives a smooth multi-Square animation path.');
    }
  }
}

const kineticMagicHandTest = createHotseatTestState(true);
kineticMagicHandTest.players.P1.position = { x: 1, y: 1 };
kineticMagicHandTest.players.P2.position = { x: 8, y: 7 };
kineticMagicHandTest.objects = [
  { id: 'kinetic-source-box', name: 'Source Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 1 } },
  { id: 'kinetic-target-box', name: 'Target Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 1 } },
];
const kineticMagicCard = kineticMagicHandTest.players.P1.hand.find((card) => card.cardId === 'magic-hand')!;
const startKineticMagic = applyCommand(kineticMagicHandTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: kineticMagicCard.instanceId, destination: 'direct' });
assert.equal(startKineticMagic.ok, true);
if (startKineticMagic.ok) {
  const targetKineticMagic = applyCommand(startKineticMagic.state, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'object', targetId: 'kinetic-source-box' });
  assert.equal(targetKineticMagic.ok, true);
  if (targetKineticMagic.ok) {
    const resolveKineticMagic = applyCommand(targetKineticMagic.state, { type: 'magic-hand-direction', playerId: 'P1', to: { x: 5, y: 1 } });
    assert.equal(resolveKineticMagic.ok, true);
    if (resolveKineticMagic.ok) {
      assert.deepEqual(resolveKineticMagic.state.objects.find((object) => object.id === 'kinetic-source-box')?.position, { x: 3, y: 1 });
      assert.deepEqual(resolveKineticMagic.state.objects.find((object) => object.id === 'kinetic-target-box')?.position, { x: 5, y: 1 }, 'A thrown Object transfers its remaining push distance to the Object it hits.');
      assert.equal(resolveKineticMagic.state.objectPushAnimations.filter((event) => ['kinetic-source-box', 'kinetic-target-box'].includes(event.objectId)).every((event) => (event.path?.length ?? 0) > 0), true, 'Every Object in a kinetic collision chain receives a smooth path animation.');
    }
  }
}

const enemyMagicHandTest = createHotseatTestState(true);
enemyMagicHandTest.players.P1.position = { x: 1, y: 2 };
enemyMagicHandTest.players.P2.position = { x: 4, y: 2 };
enemyMagicHandTest.objects = [];
const enemyMagicCard = enemyMagicHandTest.players.P1.hand.find((card) => card.cardId === 'magic-hand')!;
const startEnemyMagic = applyCommand(enemyMagicHandTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: enemyMagicCard.instanceId, destination: 'direct' });
assert.equal(startEnemyMagic.ok, true);
if (startEnemyMagic.ok && startEnemyMagic.state.magicHand) {
  assert.equal(applyCommand(startEnemyMagic.state, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' }).ok, false, 'Magic Hand cannot target enemies below Level 3.');
  startEnemyMagic.state.magicHand.level = 3;
  startEnemyMagic.state.magicHand.distance = 16;
  const targetEnemyMagic = applyCommand(startEnemyMagic.state, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
  assert.equal(targetEnemyMagic.ok, true, 'Magic Hand Level 3 can target an enemy.');
  if (targetEnemyMagic.ok) {
    const resolveEnemyMagic = applyCommand(targetEnemyMagic.state, { type: 'magic-hand-direction', playerId: 'P1', to: { x: 5, y: 2 } });
    assert.equal(resolveEnemyMagic.ok, true);
    if (resolveEnemyMagic.ok) {
      assert.deepEqual(resolveEnemyMagic.state.players.P2.position, { x: 5, y: 2 }, 'A Level 3 enemy target stops at the selected Square.');
      assert.equal(resolveEnemyMagic.state.players.P2.hp, 20, 'Direct Magic Hand pushes deal no Damage.');
    }
  }
}
const shizzleTest = createHotseatTestState(true);
shizzleTest.players.P1.position = { x: 1, y: 0 };
shizzleTest.players.P2.position = { x: 5, y: 0 };
shizzleTest.objects = [{ id: 'shizzle-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 0 } }];
const shizzleCard = shizzleTest.players.P1.hand.find((card) => card.cardId === 'shizzle')!;
const startShizzle = applyCommand(shizzleTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: shizzleCard.instanceId, destination: 'direct' });
assert.equal(startShizzle.ok, true);
if (startShizzle.ok) {
  assert.equal(startShizzle.state.shizzle?.stepsRemaining, 2, 'Shizzle Level 1 has a maximum Dash distance of 2 Squares.');
  assert.equal(applyCommand(startShizzle.state, { type: 'shizzle-destination', playerId: 'P1', to: { x: 4, y: 0 } }).ok, false, 'Shizzle Level 1 cannot Dash 3 Squares.');
  const resolveShizzle = applyCommand(startShizzle.state, { type: 'shizzle-destination', playerId: 'P1', to: { x: 3, y: 0 } });
  assert.equal(resolveShizzle.ok, true);
  if (resolveShizzle.ok) {
    assert.deepEqual(resolveShizzle.state.players.P1.position, { x: 3, y: 0 });
    assert.deepEqual(resolveShizzle.state.players.P1.visualMovement?.path, [{ x: 2, y: 0 }, { x: 3, y: 0 }], 'Shizzle animation follows its true two-Square route through occupied Squares.');
    assert.equal(resolveShizzle.state.players.P2.hp, 20);
  }
}
const shizzleLevelThreeState = createHotseatTestState(true);
const shizzleLevelThreeCard = shizzleLevelThreeState.players.P1.hand.find((card) => card.cardId === 'shizzle')!;
shizzleLevelThreeState.players.P1.hand = shizzleLevelThreeState.players.P1.hand.filter((card) => card.instanceId !== shizzleLevelThreeCard.instanceId);
shizzleLevelThreeState.players.P1.spellEcho[2] = shizzleLevelThreeCard;
const startShizzleLevelThree = applyCommand(shizzleLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(startShizzleLevelThree.ok, true);
if (startShizzleLevelThree.ok) assert.equal(startShizzleLevelThree.state.shizzle?.stepsRemaining, 3, 'Shizzle Level 3 increases the maximum Dash distance by 1 Square, up to 3.');
const shizzleWallTest = createHotseatTestState(true);
shizzleWallTest.players.P1.position = { x: 1, y: 0 };
shizzleWallTest.players.P2.position = { x: 5, y: 0 };
shizzleWallTest.objects = [{ id: 'shizzle-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 2, y: 0 } }];
const shizzleWallCard = shizzleWallTest.players.P1.hand.find((card) => card.cardId === 'shizzle')!;
const startWallShizzle = applyCommand(shizzleWallTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: shizzleWallCard.instanceId, destination: 'direct' });
assert.equal(startWallShizzle.ok, true);
if (startWallShizzle.ok) assert.equal(applyCommand(startWallShizzle.state, { type: 'shizzle-destination', playerId: 'P1', to: { x: 3, y: 0 } }).ok, true, 'Shizzle may pass through Da Orkk Shield Wall Objects.');
const shizzleColumnState = createHotseatTestState(true);
shizzleColumnState.players.P1.position = { x: 1, y: 0 };
shizzleColumnState.players.P2.position = { x: 5, y: 0 };
shizzleColumnState.objects = [{ id: 'shizzle-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 0 } }];
const shizzleColumnCard = shizzleColumnState.players.P1.hand.find((card) => card.cardId === 'shizzle')!;
const startColumnShizzle = applyCommand(shizzleColumnState, { type: 'play-perk', playerId: 'P1', cardInstanceId: shizzleColumnCard.instanceId, destination: 'direct' });
assert.equal(startColumnShizzle.ok, true);
if (startColumnShizzle.ok) {
  const crossedColumn = applyCommand(startColumnShizzle.state, { type: 'shizzle-destination', playerId: 'P1', to: { x: 3, y: 0 } });
  assert.equal(crossedColumn.ok, true, 'Shizzle may select an empty destination behind a Column and move through it.');
  if (crossedColumn.ok) assert.deepEqual(crossedColumn.state.players.P1.visualMovement?.path, [{ x: 2, y: 0 }, { x: 3, y: 0 }]);
}
const shizzleConsumeTest = createHotseatTestState(true);
shizzleConsumeTest.players.P1.position = { x: 1, y: 0 };
shizzleConsumeTest.players.P2.position = { x: 5, y: 0 };
shizzleConsumeTest.players.P1.manaMode = 'consume';
shizzleConsumeTest.objects = [{ id: 'consume-shizzle-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 0 } }];
const shizzleConsumeCard = shizzleConsumeTest.players.P1.hand.find((card) => card.cardId === 'shizzle')!;
const startConsumeShizzle = applyCommand(shizzleConsumeTest, { type: 'play-perk', playerId: 'P1', cardInstanceId: shizzleConsumeCard.instanceId, destination: 'direct' });
assert.equal(startConsumeShizzle.ok, true);
if (startConsumeShizzle.ok) {
  const throughBox = applyCommand(startConsumeShizzle.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 0 } });
  assert.equal(throughBox.ok, true, 'Shizzle Consume should pass through a wooden box.');
  if (throughBox.ok) assert.equal(applyCommand(throughBox.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 0 } }).ok, true);
}
const shizzleConsumeColumnState = createHotseatTestState(true);
shizzleConsumeColumnState.players.P1.position = { x: 1, y: 0 };
shizzleConsumeColumnState.players.P2.position = { x: 5, y: 0 };
shizzleConsumeColumnState.players.P1.manaMode = 'consume';
shizzleConsumeColumnState.objects = [{ id: 'consume-shizzle-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 0 } }];
const shizzleConsumeColumnCard = shizzleConsumeColumnState.players.P1.hand.find((card) => card.cardId === 'shizzle')!;
const startConsumeColumnShizzle = applyCommand(shizzleConsumeColumnState, { type: 'play-perk', playerId: 'P1', cardInstanceId: shizzleConsumeColumnCard.instanceId, destination: 'direct' });
assert.equal(startConsumeColumnShizzle.ok, true);
if (startConsumeColumnShizzle.ok) {
  const throughColumn = applyCommand(startConsumeColumnShizzle.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 0 } });
  assert.equal(throughColumn.ok, true, 'Shizzle Consume may move through a Column on an intermediate step.');
  if (throughColumn.ok) {
    const finishBeyondColumn = applyCommand(throughColumn.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 0 } });
    assert.equal(finishBeyondColumn.ok, true);
    if (finishBeyondColumn.ok) assert.deepEqual(finishBeyondColumn.state.players.P1.position, { x: 3, y: 0 });
  }
}
const loganManaState = createHotseatTestState(true);
loganManaState.activePlayerId = 'P3';
loganManaState.players.P1.manaPoints = 3;
const loganManaPrompt = applyCommand(loganManaState, { type: 'end-turn', playerId: 'P3' });
assert.equal(loganManaPrompt.ok, true);
if (loganManaPrompt.ok) {
  assert.equal(loganManaPrompt.state.turn, 2, 'A new Round begins when play returns to the first Player.');
  assert.equal(loganManaPrompt.state.phase, 'choosing-mana-mode');
  assert.equal(loganManaPrompt.state.pendingManaChoice, 'P1');
  const minimizedMana = applyCommand(loganManaPrompt.state, { type: 'minimize-mana-choice', playerId: 'P1' });
  assert.equal(minimizedMana.ok, true);
  if (minimizedMana.ok) {
    assert.equal(minimizedMana.state.phase, 'active', 'Minimizing Classic Wizardry exposes the Hand and battlefield.');
    assert.equal(minimizedMana.state.pendingManaChoice, 'P1', 'The Consume decision remains available before Logan acts.');
    const restoredConsume = applyCommand(minimizedMana.state, { type: 'mana-choice', playerId: 'P1', consume: true });
    assert.equal(restoredConsume.ok, true, 'Logan can restore and activate Consume before acting.');
    const usedFreeMovement = applyCommand(minimizedMana.state, { type: 'free-move', playerId: 'P1' });
    assert.equal(usedFreeMovement.ok, true);
    if (usedFreeMovement.ok) assert.equal(applyCommand(usedFreeMovement.state, { type: 'mana-choice', playerId: 'P1', consume: true }).ok, false, 'Free Movement + Draw closes the Consume opportunity.');
    const actionBeforeConsume = structuredClone(minimizedMana.state);
    actionBeforeConsume.players.P1.hand.push({ instanceId: 'consume-window-status', cardId: 'headache' });
    const spentAction = applyCommand(actionBeforeConsume, { type: 'remove-status', playerId: 'P1', cardInstanceId: 'consume-window-status' });
    assert.equal(spentAction.ok, true);
    if (spentAction.ok) assert.equal(applyCommand(spentAction.state, { type: 'mana-choice', playerId: 'P1', consume: true }).ok, false, 'Spending an Action closes the Consume opportunity.');
  }
  const consumeMana = applyCommand(loganManaPrompt.state, { type: 'mana-choice', playerId: 'P1', consume: true });
  assert.equal(consumeMana.ok, true);
  if (consumeMana.ok) {
    assert.equal(consumeMana.state.players.P1.manaPoints, 0);
    assert.equal(consumeMana.state.players.P1.manaMode, 'consume');
    assert.match(consumeMana.state.players.P1.manaConsumeEventId ?? '', /^mana-consume-/, 'Choosing Consume emits an authoritative Arcane beam animation event.');
    assert.equal(consumeMana.state.phase, 'active');
  }
}

const consumeVisualExpiry = createHotseatTestState(false, 'magician', 2, 'dummy');
consumeVisualExpiry.phase = 'active';
consumeVisualExpiry.players.P1.hand = [];
consumeVisualExpiry.players.P1.manaMode = 'consume';
consumeVisualExpiry.players.P1.manaPoints = 0;
consumeVisualExpiry.players.P1.manaConsumeEventId = 'consume-visual-expiry';
const consumeTurnEnd = applyCommand(consumeVisualExpiry, { type: 'end-turn', playerId: 'P1' });
assert.equal(consumeTurnEnd.ok, true);
if (consumeTurnEnd.ok) assert.equal(consumeTurnEnd.state.players.P1.manaMode, 'generate', 'Purple Consume orbs expire when Logan ends his turn.');

const roundCounterState = createHotseatTestState(true);
for (const player of Object.values(roundCounterState.players)) player.hand = [];
const afterFirstMove = applyCommand(roundCounterState, { type: 'end-turn', playerId: 'P1' });
assert.equal(afterFirstMove.ok, true);
if (afterFirstMove.ok) {
  assert.equal(afterFirstMove.state.turn, 1);
  const afterSecondMove = applyCommand(afterFirstMove.state, { type: 'end-turn', playerId: 'P2' });
  assert.equal(afterSecondMove.ok, true);
  if (afterSecondMove.ok) {
    assert.equal(afterSecondMove.state.turn, 1);
    const afterThirdMove = applyCommand(afterSecondMove.state, { type: 'end-turn', playerId: 'P3' });
    assert.equal(afterThirdMove.ok, true);
    if (afterThirdMove.ok) assert.equal(afterThirdMove.state.turn, 2);
  }
}

const blinkDeckSearch = createHotseatTestState(true);
blinkDeckSearch.activePlayerId = 'P2';
blinkDeckSearch.players.P1.position = { x: 1, y: 0 };
blinkDeckSearch.players.P2.position = { x: 2, y: 0 };
blinkDeckSearch.players.P1.manaPoints = 0;
blinkDeckSearch.players.P1.hand = [{ instanceId: 'blink-defense', cardId: 'blink' }];
blinkDeckSearch.players.P1.deck = [
  { instanceId: 'blink-non-status-below', cardId: 'arcane-bolt' },
  { instanceId: 'blink-status-on-top', cardId: 'headache' },
];
blinkDeckSearch.players.P1.discard = [];
blinkDeckSearch.players.P2.hand = [{ instanceId: 'blink-test-attack', cardId: 'attack-2' }];
const blinkAttack = applyCommand(blinkDeckSearch, { type: 'attack', playerId: 'P2', cardInstanceId: 'blink-test-attack', targetId: 'P1' });
assert.equal(blinkAttack.ok, true);
if (blinkAttack.ok) {
  const blinkDefense = applyCommand(blinkAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'blink-defense' });
  assert.equal(blinkDefense.ok, true, 'Blink resolves as a normal 0 Defend Card when no extra cost is available.');
  if (blinkDefense.ok) {
    assert.equal(blinkDefense.state.combatReveal?.defendBase, 0);
    assert.equal(blinkDefense.state.combatReveal?.combatDamage, 2);
    assert.equal((blinkDefense.state.combatReveal as typeof blinkDefense.state.combatReveal & { blinkTeleport?: unknown }).blinkTeleport, undefined);
  }
  assert.deepEqual(blinkAttack.state.players.P1.deck.map((card) => card.cardId), ['arcane-bolt', 'headache'], 'Blink never draws its extra cost from the Deck.');
}

const blinkHandChoice = createHotseatTestState(true);
blinkHandChoice.activePlayerId = 'P2';
blinkHandChoice.players.P1.position = { x: 1, y: 0 };
blinkHandChoice.players.P2.position = { x: 2, y: 0 };
blinkHandChoice.players.P1.manaPoints = 0;
blinkHandChoice.players.P1.hand = [
  { instanceId: 'blink-choice-defense', cardId: 'blink' },
  { instanceId: 'blink-choice-one', cardId: 'spellblock' },
  { instanceId: 'blink-choice-two', cardId: 'counterspell' },
];
blinkHandChoice.players.P2.hand = [{ instanceId: 'blink-choice-attack', cardId: 'attack-2' }];
const blinkChoiceAttack = applyCommand(blinkHandChoice, { type: 'attack', playerId: 'P2', cardInstanceId: 'blink-choice-attack', targetId: 'P1' });
assert.equal(blinkChoiceAttack.ok, true);
if (blinkChoiceAttack.ok) {
  const blinkChoiceDefense = applyCommand(blinkChoiceAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'blink-choice-defense' });
  assert.equal(blinkChoiceDefense.ok, true);
  if (blinkChoiceDefense.ok) {
    assert.equal(blinkChoiceDefense.state.phase, 'choosing-blink-discard');
    assert.equal(blinkChoiceDefense.state.players.P1.hand.some((card) => card.instanceId === 'blink-choice-one'), true);
    const chosenBlinkDiscard = applyCommand(blinkChoiceDefense.state, { type: 'blink-discard', playerId: 'P1', cardInstanceId: 'blink-choice-two' });
    assert.equal(chosenBlinkDiscard.ok, true);
    if (chosenBlinkDiscard.ok) {
      assert.equal(chosenBlinkDiscard.state.phase, 'choosing-blink-teleport', 'The Hand discard is paid before combat.');
      assert.equal(chosenBlinkDiscard.state.players.P1.hand.some((card) => card.instanceId === 'blink-choice-one'), true);
      assert.equal(chosenBlinkDiscard.state.players.P1.discard.some((card) => card.instanceId === 'blink-choice-two'), true);
      const chosenBlinkTeleport = applyCommand(chosenBlinkDiscard.state, { type: 'blink-teleport', playerId: 'P1', to: { x: 1, y: 1 } });
      assert.equal(chosenBlinkTeleport.ok, true);
      if (chosenBlinkTeleport.ok) assert.equal(chosenBlinkTeleport.state.combatReveal?.combatDamage, 0);
    }
  }
}

const defaultLineup = createGameInitialState();
assert.equal(defaultLineup.players.P1.name, 'Da Orkk');
assert.equal(defaultLineup.players.P1.character, 'orkk');
assert.equal(defaultLineup.players.P1.maxHp, 24, 'Da Orkk has 24 maximum Hit Points.');
assert.equal(defaultLineup.players.P1.shieldEquipped, true);
assert.equal(defaultLineup.players.P2.name, 'Obi Wan Shinobi');
assert.equal(defaultLineup.players.P2.character, 'shinobi');
assert.equal(defaultLineup.players.P2.hand.length, 15, 'Obi Wan Shinobi starts Nagrand Arena with all 15 unique Cards.');
assert.equal(defaultLineup.players.P2.deck.length, 0);
assert.deepEqual(defaultLineup.players.P1.position, { x: 1, y: 3 });
assert.deepEqual(defaultLineup.players.P2.position, { x: 8, y: 4 });
assert.equal(defaultLineup.objects.filter((object) => object.kind === 'wall-pillar').length, 8, 'Nagrand Arena starts with eight Wall Object pillars.');
assertNagrandBoxLayout(defaultLineup.objects.filter((object) => object.kind === 'wooden-box').map((object) => cellLabel(object.position)));
assert.deepEqual(Object.keys(defaultLineup.elevations).sort(), ['D4', 'D5', 'E4', 'E5']);
assert.equal(hasLineOfSight(defaultLineup, { x: 1, y: 2 }, { x: 5, y: 2 }), false, 'The C3 pillar blocks direct line of sight.');

const occupiedMovementState = createGameInitialState();
occupiedMovementState.activePlayerId = 'P1';
occupiedMovementState.players.P1.position = { x: 1, y: 1 };
occupiedMovementState.players.P1.movementRemaining = 6;
occupiedMovementState.players.P2.position = { x: 2, y: 1 };
occupiedMovementState.objects = [
  { id: 'movement-column', name: 'Wooden Pillar', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 0 } },
  { id: 'movement-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 2 } },
];
const movementAroundOccupiedSquares = applyCommand(occupiedMovementState, { type: 'move', playerId: 'P1', to: { x: 3, y: 1 } });
const occupiedRoute = movementPath(occupiedMovementState, occupiedMovementState.players.P1, { x: 3, y: 1 });
assert.equal(occupiedRoute.some((cell) => cell.x === 2 && cell.y === 0), false, 'The walking route never enters a Column-occupied Square.');
assert.equal(occupiedRoute.some((cell) => cell.x === 2 && cell.y === 1), false, 'The walking route never enters another character occupied Square.');
assert.equal(occupiedRoute.some((cell) => cell.x === 2 && cell.y === 2), false, 'The walking route never enters an ordinary Object occupied Square.');
assert.equal(movementAroundOccupiedSquares.ok, true, 'Normal movement can route around occupied Squares when enough movement remains.');
if (movementAroundOccupiedSquares.ok) {
  assert.equal(movementAroundOccupiedSquares.state.players.P1.movementRemaining, 2, 'Open diagonal corners shorten the valid route without entering occupied Squares.');
}

const shortestMovementState = createGameInitialState();
shortestMovementState.players.P1.position = { x: 2, y: 2 };
shortestMovementState.players.P2.position = { x: 8, y: 7 };
shortestMovementState.objects = [];
const diagonalStepCount = (origin: { x: number; y: number }, path: { x: number; y: number }[]) => path.reduce(
  (count, cell, index) => count + Number(cell.x !== (index === 0 ? origin.x : path[index - 1].x) && cell.y !== (index === 0 ? origin.y : path[index - 1].y)),
  0,
);
const straightShortestRoute = movementPath(shortestMovementState, shortestMovementState.players.P1, { x: 2, y: 0 });
assert.deepEqual(straightShortestRoute, [{ x: 2, y: 1 }, { x: 2, y: 0 }], 'Among equal two-step routes, movement chooses the straight route with no diagonal steps.');
const offsetShortestRoute = movementPath(shortestMovementState, shortestMovementState.players.P1, { x: 3, y: 0 });
assert.equal(offsetShortestRoute.length, 2, 'An offset destination still uses the minimum number of movement steps.');
assert.equal(diagonalStepCount(shortestMovementState.players.P1.position, offsetShortestRoute), 1, 'Equivalent shortest offset routes may differ, but use the same minimum diagonal count.');
const diagonalShortestRoute = movementPath(shortestMovementState, shortestMovementState.players.P1, { x: 4, y: 0 });
assert.equal(diagonalShortestRoute.length, 2, 'A fully diagonal destination remains reachable in two movement steps.');
assert.equal(diagonalStepCount(shortestMovementState.players.P1.position, diagonalShortestRoute), 2, 'Diagonal steps remain valid when every minimum-length route requires them.');

const shortestShieldRecallState = createGameInitialState();
shortestShieldRecallState.players.P1.position = { x: 4, y: 5 };
shortestShieldRecallState.players.P2.position = { x: 8, y: 7 };
shortestShieldRecallState.objects = [
  { id: 'shortest-route-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 1 } },
  { id: 'shortest-route-blocker', name: 'Wall', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 4, y: 2 } },
];
const shortestRouteShield = shortestShieldRecallState.objects[0];
const shortestShieldRoute = armDaWizPath(shortestShieldRecallState, shortestRouteShield, shortestShieldRecallState.players.P1.position, 16);
assert.equal(shortestShieldRoute.length, 4, 'Shield Recall minimizes movement steps before considering any tie-breaker.');
assert.equal(diagonalStepCount(shortestRouteShield.position, shortestShieldRoute), 2, 'Among equal-length Shield Recall routes, the route with fewer diagonal steps wins.');

const blockedMovementState = createGameInitialState();
blockedMovementState.activePlayerId = 'P1';
blockedMovementState.players.P1.position = { x: 1, y: 1 };
blockedMovementState.players.P1.movementRemaining = 3;
blockedMovementState.players.P2.position = { x: 2, y: 1 };
blockedMovementState.objects = [
  { id: 'blocking-column', name: 'Wooden Pillar', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 0 } },
  { id: 'blocking-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 2 } },
];
assert.equal(applyCommand(blockedMovementState, { type: 'move', playerId: 'P1', to: { x: 3, y: 1 } }).ok, false, 'Characters cannot move through Columns, Objects, or other characters without an explicit effect.');

const diagonalObjectMovementState = createGameInitialState();
diagonalObjectMovementState.players.P1.position = { x: 1, y: 1 };
diagonalObjectMovementState.players.P1.movementRemaining = 1;
diagonalObjectMovementState.players.P2.position = { x: 8, y: 7 };
diagonalObjectMovementState.objects = [{ id: 'diagonal-blocking-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 1 } }];
const diagonalRouteAroundObject = movementPath(diagonalObjectMovementState, diagonalObjectMovementState.players.P1, { x: 2, y: 2 });
assert.equal(diagonalRouteAroundObject.length, 1, 'A lone Object beside a diagonal does not close the corner.');
assert.equal(applyCommand(diagonalObjectMovementState, { type: 'move', playerId: 'P1', to: { x: 2, y: 2 } }).ok, true, 'One MOV may pass diagonally when the Object has nothing attached across that corner.');

const diagonalColumnMovementState = structuredClone(diagonalObjectMovementState);
diagonalColumnMovementState.objects[0] = { id: 'diagonal-blocking-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 1 } };
diagonalColumnMovementState.players.P2.position = { x: 1, y: 2 };
assert.equal(applyCommand(diagonalColumnMovementState, { type: 'move', playerId: 'P1', to: { x: 2, y: 2 } }).ok, false, 'An Object and another entity on both sides of a diagonal close that corner in every Arena.');

const spiritStepwiseRefundState = createGameInitialState();
spiritStepwiseRefundState.objects = [{ id: 'spirit-diagonal-object', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 3 } }];
spiritStepwiseRefundState.players.P1.character = 'john-christ';
spiritStepwiseRefundState.players.P1.spiritForm = true;
spiritStepwiseRefundState.players.P1.position = { x: 2, y: 2 };
spiritStepwiseRefundState.players.P1.movementRemaining = 1;
spiritStepwiseRefundState.players.P2.position = { x: 8, y: 7 };
assert.equal(applyCommand(spiritStepwiseRefundState, { type: 'move', playerId: 'P1', to: { x: 4, y: 4 } }).ok, false, 'Spirit Form cannot borrow an intermediate occupied-Square refund to move beyond its current 1-Square radius.');
const spiritEnteredObject = applyCommand(spiritStepwiseRefundState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } });
assert.equal(spiritEnteredObject.ok, true);
if (spiritEnteredObject.ok) {
  assert.equal(spiritEnteredObject.state.players.P1.movementRemaining, 1, 'Entering the adjacent occupied Square spends 1 MOV and then refunds it.');
  const spiritContinuedAfterRefund = applyCommand(spiritEnteredObject.state, { type: 'move', playerId: 'P1', to: { x: 4, y: 4 } });
  assert.equal(spiritContinuedAfterRefund.ok, true, 'The earned refund becomes available for a separate subsequent diagonal step.');
  if (spiritContinuedAfterRefund.ok) assert.equal(spiritContinuedAfterRefund.state.players.P1.movementRemaining, 0);
}

const wallLineOfSightState = createGameInitialState();
wallLineOfSightState.objects = [{ id: 'los-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 2 } }];
assert.equal(hasLineOfSight(wallLineOfSightState, { x: 1, y: 2 }, { x: 5, y: 2 }), false, 'A Shield Wall Object blocks line of sight like a Column.');
wallLineOfSightState.objects = [{ id: 'los-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 2 } }];
assert.equal(hasLineOfSight(wallLineOfSightState, { x: 1, y: 2 }, { x: 5, y: 2 }), true, 'An ordinary Object does not block line of sight.');

const homeDefenseState = createGameInitialState();
homeDefenseState.activePlayerId = 'P2';
homeDefenseState.players.P1.position = { x: 1, y: 3 };
homeDefenseState.players.P2.position = { x: 2, y: 3 };
homeDefenseState.players.P1.hand = [{ instanceId: 'home-defense', cardId: 'da-blokk' }];
homeDefenseState.players.P2.hand = [{ instanceId: 'home-attack', cardId: 'attack-3' }];
const homeAttack = applyCommand(homeDefenseState, { type: 'attack', playerId: 'P2', cardInstanceId: 'home-attack', targetId: 'P1' });
assert.equal(homeAttack.ok, true);
if (homeAttack.ok) {
  const homeDefense = applyCommand(homeAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'home-defense' });
  assert.equal(homeDefense.ok, true);
  if (homeDefense.ok) {
    assert.equal(homeDefense.state.combatReveal?.defendTotal, 3, 'A4 grants its owner +1 Defend Value in addition to Da Orkk\'s equipped Shield.');
    assert.deepEqual(homeDefense.state.combatReveal?.defendModifiers, [{ value: 1, source: 'equipped Shield' }, { value: 1, source: 'own Base' }], 'The after-combat screen receives a separate source line for each Defend modifier.');
    assert.equal(homeDefense.state.combatReveal?.combatWinnerId, 'P1', 'A tied combat is won by the defending Player.');
    assert.equal(homeDefense.state.combatReveal?.combatDamage, 0, 'The after-combat result reports actual resulting combat Damage.');
  }
}

const highGroundAttackState = createGameInitialState();
highGroundAttackState.activePlayerId = 'P2';
highGroundAttackState.players.P2.position = { x: 4, y: 3 };
highGroundAttackState.players.P1.position = { x: 3, y: 3 };
highGroundAttackState.players.P2.hand = [{ instanceId: 'high-attack', cardId: 'attack-2' }];
const highGroundAttack = applyCommand(highGroundAttackState, { type: 'attack', playerId: 'P2', cardInstanceId: 'high-attack', targetId: 'P1' });
assert.equal(highGroundAttack.ok, true);
if (highGroundAttack.ok) {
  assert.equal(highGroundAttack.state.pendingAttack?.attackValue, 3, 'High Ground attacking Low Ground grants +1 Attack Value.');
  assert.deepEqual(highGroundAttack.state.pendingAttack?.attackModifiers, [{ value: 1, source: 'High Ground advantage' }], 'Attack modifier sources are retained for the after-combat explanation.');
}

const protectedState = createGameInitialState();
protectedState.activePlayerId = 'P2';
protectedState.players.P2.position = { x: 5, y: 3 };
protectedState.players.P1.position = { x: 3, y: 3 };
protectedState.players.P2.attackRange = 2;
protectedState.players.P2.hand = [{ instanceId: 'protected-attack', cardId: 'attack-2' }];
const protectedAttack = applyCommand(protectedState, { type: 'attack', playerId: 'P2', cardInstanceId: 'protected-attack', targetId: 'P1' });
assert.equal(protectedAttack.ok, false, 'A non-adjacent High Ground attacker cannot attack a Highground Protection Square.');

const rangedHighGroundState = createGameInitialState();
rangedHighGroundState.activePlayerId = 'P2';
rangedHighGroundState.players.P2.position = { x: 4, y: 3 };
rangedHighGroundState.players.P2.attackRange = 2;
rangedHighGroundState.players.P1.position = { x: 1, y: 3 };
rangedHighGroundState.players.P2.hand = [{ instanceId: 'ranged-high-attack', cardId: 'attack-2' }];
const rangedHighGroundAttack = applyCommand(rangedHighGroundState, { type: 'attack', playerId: 'P2', cardInstanceId: 'ranged-high-attack', targetId: 'P1' });
assert.equal(rangedHighGroundAttack.ok, false, 'A ranged character on High Ground receives no Attack Range bonus.');

const rangedHighGroundValueState = createGameInitialState();
rangedHighGroundValueState.activePlayerId = 'P2';
rangedHighGroundValueState.players.P2.position = { x: 4, y: 3 };
rangedHighGroundValueState.players.P2.attackRange = 2;
rangedHighGroundValueState.players.P1.position = { x: 3, y: 3 };
rangedHighGroundValueState.players.P2.hand = [{ instanceId: 'ranged-high-value', cardId: 'attack-2' }];
const rangedHighGroundValueAttack = applyCommand(rangedHighGroundValueState, { type: 'attack', playerId: 'P2', cardInstanceId: 'ranged-high-value', targetId: 'P1' });
assert.equal(rangedHighGroundValueAttack.ok, true);
if (rangedHighGroundValueAttack.ok) {
  assert.equal(rangedHighGroundValueAttack.state.pendingAttack?.attackValue, 3, 'A ranged character receives the same +1 High Ground Attack Value bonus.');
  assert.deepEqual(rangedHighGroundValueAttack.state.pendingAttack?.attackModifiers, [{ value: 1, source: 'High Ground advantage' }]);
}

const meleeHighGroundRangeState = createGameInitialState();
meleeHighGroundRangeState.activePlayerId = 'P2';
meleeHighGroundRangeState.players.P2.position = { x: 4, y: 3 };
meleeHighGroundRangeState.players.P2.attackRange = 1;
meleeHighGroundRangeState.players.P1.position = { x: 2, y: 3 };
meleeHighGroundRangeState.players.P2.hand = [{ instanceId: 'melee-high-range', cardId: 'attack-2' }];
const meleeHighGroundRangeAttack = applyCommand(meleeHighGroundRangeState, { type: 'attack', playerId: 'P2', cardInstanceId: 'melee-high-range', targetId: 'P1' });
assert.equal(meleeHighGroundRangeAttack.ok, false, 'A melee character on High Ground does not gain Attack Range.');

const bonusDrawState = createGameInitialState();
bonusDrawState.players.P1.hand = [];
bonusDrawState.players.P2.position = { x: 4, y: 0 };
bonusDrawState.players.P2.hand = [];
bonusDrawState.players.P2.deck = [{ instanceId: 'nagrand-bonus-draw', cardId: 'light-the-saber' }];
const bonusDrawTurn = applyCommand(bonusDrawState, { type: 'end-turn', playerId: 'P1' });
assert.equal(bonusDrawTurn.ok, true);
if (bonusDrawTurn.ok) assert.equal(bonusDrawTurn.state.players.P2.hand.some((card) => card.instanceId === 'nagrand-bonus-draw'), true, 'Starting a turn on D1 draws one additional Card.');
assert.equal(defaultLineup.players.P1.hand.length, 15, 'Da Orkk starts the test game with all currently created unique Cards.');
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'encourage'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'kyk'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'arkane-arow'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'arm-da-wiz'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'consume-rage'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'fistbolt'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'chain-punchin'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'teef-strike'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'shield-bash'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'chip-cast'), false, 'Chip-cast is temporarily disabled in Da Orkk card pools.');
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'knee-blast'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'da-blokk'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'double'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'arcane-shield'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'countaspell'), true);
assert.equal(defaultLineup.players.P1.hand.some((card) => card.cardId === 'mana-baryer'), true);
assert.deepEqual(
  defaultLineup.players.P1.hand.filter((card) => ['da-blokk', 'double', 'arcane-shield', 'countaspell', 'mana-baryer'].includes(card.cardId)).map((card) => card.cardId),
  ['da-blokk', 'double', 'arcane-shield', 'countaspell', 'mana-baryer'],
  'Da Orkk starts the test game with all five created Defend Cards.',
);
assert.equal(defaultLineup.players.P1.deck.length, 0);

const boxTeleportState = createGameInitialState();
boxTeleportState.objects = [{ id: 'wooden-box-a4', name: 'Wooden Box', hp: 3, maxHp: 3, position: { x: 4, y: 0 } }];
const teleportedBox = applyCommand(boxTeleportState, { type: 'debug-teleport-object', playerId: 'P1', objectId: 'wooden-box-a4', to: { x: 2, y: 1 } });
assert.equal(teleportedBox.ok, true);
if (teleportedBox.ok) {
  assert.deepEqual(teleportedBox.state.objects.find((object) => object.id === 'wooden-box-a4')?.position, { x: 2, y: 1 });
  assert.equal(teleportedBox.state.objectPushAnimations.some((event) => event.objectId === 'wooden-box-a4' && event.teleport), true);
}
const occupiedBoxTeleport = applyCommand(boxTeleportState, { type: 'debug-teleport-object', playerId: 'P1', objectId: 'wooden-box-a4', to: boxTeleportState.players.P2.position });
assert.equal(occupiedBoxTeleport.ok, false, 'The test Box cannot teleport onto a character.');

const encourageOne = createGameInitialState();
encourageOne.players.P1.deck = [{ instanceId: 'encourage-deck-draw', cardId: 'attack-2' }];
const encourageCard = encourageOne.players.P1.hand.find((card) => card.cardId === 'encourage')!;
assert.deepEqual(
  orkkActionEventForCommand(encourageOne, { type: 'play-perk', playerId: 'P1', cardInstanceId: encourageCard.instanceId, destination: 'direct' }),
  { playerId: 'P1', action: 'perk-used', cardId: 'encourage' },
  'An accepted online Encourage command produces a semantic Orkk action event without exposing an animation name.',
);
assert.deepEqual(
  orkkActionEventForCommand(encourageOne, { type: 'arkane-arow-target', playerId: 'P1', to: { x: 4, y: 3 } }),
  { playerId: 'P1', action: 'shield-thrown', target: { x: 4, y: 3 } },
  'An accepted online Arcane Throw command produces a semantic Shield action event for every client.',
);
const playedEncourage = applyCommand(encourageOne, { type: 'play-perk', playerId: 'P1', cardInstanceId: encourageCard.instanceId, destination: 'direct' });
assert.equal(playedEncourage.ok, true);
if (playedEncourage.ok) assert.equal(playedEncourage.state.players.P1.hand.some((card) => card.instanceId === 'encourage-deck-draw'), true, 'EncouRAGE level 1 draws from Deck.');

const encourageThree = createGameInitialState();
encourageThree.players.P1.hand = [];
encourageThree.players.P1.deck = [{ instanceId: 'encourage-three-deck', cardId: 'attack-2' }];
encourageThree.players.P1.discard = [{ instanceId: 'encourage-three-discard', cardId: 'defend-1' }];
encourageThree.players.P1.spellEcho[2] = { instanceId: 'encourage-three', cardId: 'encourage' };
const resolvedEncourageThree = applyCommand(encourageThree, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(resolvedEncourageThree.ok, true);
if (resolvedEncourageThree.ok) {
  assert.equal(resolvedEncourageThree.state.players.P1.rageStacks, 3, 'EncouRAGE Level 3 raises Rage to 3 when below.');
  assert.equal(resolvedEncourageThree.state.players.P1.hand.some((card) => card.instanceId === 'encourage-three-deck'), true);
  assert.equal(resolvedEncourageThree.state.players.P1.hand.some((card) => card.instanceId === 'encourage-three-discard'), true);
  assert.equal(resolvedEncourageThree.state.players.P1.discard.length, 0);
}

const consumeOne = createGameInitialState();
consumeOne.players.P1.hp = 23;
consumeOne.players.P1.rageStacks = 3;
const consumeCard = consumeOne.players.P1.hand.find((card) => card.cardId === 'consume-rage')!;
const consumedOne = applyCommand(consumeOne, { type: 'play-perk', playerId: 'P1', cardInstanceId: consumeCard.instanceId, destination: 'direct' });
assert.equal(consumedOne.ok, true);
if (consumedOne.ok) {
  assert.equal(consumedOne.state.players.P1.hp, 24, 'Consume Rage level 1 heals 1 HP.');
  assert.equal(consumedOne.state.players.P1.rageStacks, 2, 'Consume Rage level 1 consumes 1 Rage.');
  assert.deepEqual((consumedOne.state as any).damageLog?.at(-1), { eventType: 'healing', turn: 1, targetId: 'P1', sourceId: 'P1', sourceKind: 'perk', amount: 1, hpAfter: 24, collision: false }, 'Restored HP is recorded as a distinct healing entry in the Damage Log.');
  assert.equal(consumedOne.state.objectPushAnimations.some((event) => event.healing?.playerId === 'P1' && event.healing.amount === 1), true, 'Consume Rage emits a +1 healing visual event.');
}

const consumeTwo = createGameInitialState();
consumeTwo.players.P1.hp = 22;
consumeTwo.players.P1.rageStacks = 2;
consumeTwo.players.P1.hand = [];
consumeTwo.players.P1.spellEcho[1] = { instanceId: 'consume-two', cardId: 'consume-rage' };
const consumedTwo = applyCommand(consumeTwo, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(consumedTwo.ok, true);
if (consumedTwo.ok) {
  assert.equal(consumedTwo.state.players.P1.hp, 24, 'Consume Rage level 2 heals 2 HP total.');
  assert.equal(consumedTwo.state.players.P1.rageStacks, 0, 'Consume Rage level 2 consumes 2 Rage to heal 2 HP.');
  assert.equal(consumedTwo.state.objectPushAnimations.some((event) => event.healing?.playerId === 'P1' && event.healing.amount === 2), true, 'Consume Rage emits a +2 healing visual event.');
}

const consumeTwoPartial = createGameInitialState();
consumeTwoPartial.players.P1.hp = 22;
consumeTwoPartial.players.P1.rageStacks = 1;
consumeTwoPartial.players.P1.hand = [];
consumeTwoPartial.players.P1.spellEcho[1] = { instanceId: 'consume-two-partial', cardId: 'consume-rage' };
const consumedTwoPartial = applyCommand(consumeTwoPartial, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(consumedTwoPartial.ok, true);
if (consumedTwoPartial.ok) {
  assert.equal(consumedTwoPartial.state.players.P1.hp, 23, 'Consume Rage level 2 heals 1 HP when only 1 Rage is available.');
  assert.equal(consumedTwoPartial.state.players.P1.rageStacks, 0, 'Consume Rage level 2 consumes the single available Rage.');
  assert.equal(consumedTwoPartial.state.objectPushAnimations.some((event) => event.healing?.playerId === 'P1' && event.healing.amount === 1), true, 'Partial Consume Rage emits a +1 healing visual event.');
}

const consumeInsufficient = createGameInitialState();
consumeInsufficient.players.P1.hp = 22;
consumeInsufficient.players.P1.rageStacks = 0;
const insufficientCard = consumeInsufficient.players.P1.hand.find((card) => card.cardId === 'consume-rage')!;
const consumedInsufficient = applyCommand(consumeInsufficient, { type: 'play-perk', playerId: 'P1', cardInstanceId: insufficientCard.instanceId, destination: 'direct' });
assert.equal(consumedInsufficient.ok, true, 'Consume Rage may still be cast without enough Rage.');
if (consumedInsufficient.ok) {
  assert.equal(consumedInsufficient.state.players.P1.hp, 22, 'Insufficient Rage provides no healing.');
  assert.equal(consumedInsufficient.state.players.P1.rageStacks, 0, 'Insufficient Rage is not consumed.');
  assert.equal(consumedInsufficient.state.objectPushAnimations.some((event) => event.healing), false, 'Failed Consume Rage emits no healing visual.');
  assert.equal(consumedInsufficient.state.players.P1.discard.some((card) => card.cardId === 'consume-rage'), true, 'The cast Perk is still discarded normally.');
}

const consumeThree = createGameInitialState();
consumeThree.players.P1.hp = 22;
consumeThree.players.P1.rageStacks = 2;
consumeThree.players.P1.position = { x: 2, y: 1 };
consumeThree.players.P2.position = { x: 3, y: 2 };
consumeThree.players.P1.hand = [
  { instanceId: 'consume-three-pinned', cardId: 'pinned', revealedToOpponent: true },
  { instanceId: 'consume-three-headache', cardId: 'headache', revealedToOpponent: true },
  { instanceId: 'consume-three-exhaust', cardId: 'exhaust', revealedToOpponent: true },
  { instanceId: 'consume-three-burning', cardId: 'burning', revealedToOpponent: true },
  { instanceId: 'consume-three-banner', cardId: 'banner', revealedToOpponent: true },
];
consumeThree.players.P1.pinnedStacks = 1;
consumeThree.players.P1.spellEcho[2] = { instanceId: 'consume-three', cardId: 'consume-rage' };
const consumedThree = applyCommand(consumeThree, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(consumedThree.ok, true);
if (consumedThree.ok) {
  assert.equal(consumedThree.state.players.P1.hp, 24, 'Consume Rage level 3 includes the level 2 +1 HP bonus.');
  assert.equal(consumedThree.state.players.P1.rageStacks, 0, 'Consume Rage level 3 consumes 2 Rage to heal 2 HP.');
  assert.equal(consumedThree.state.players.P2.hand.some((card) => card.cardId === 'exhaust'), true, 'Consume Rage level 3 adds Exhaust to adjacent enemies.');
  assert.equal(consumedThree.state.players.P1.hand.some((card) => ['pinned', 'headache', 'exhaust', 'burning'].includes(card.cardId)), false, 'Consume Rage level 3 removes every negative Status Card, including Burning.');
  assert.equal(consumedThree.state.players.P1.pinnedStacks, 0);
  assert.equal(consumedThree.state.players.P1.hand.some((card) => card.cardId === 'banner'), true, 'Consume Rage level 3 preserves positive Status Cards.');
}

const exhaustCombat = createGameInitialState();
exhaustCombat.players.P1.position = { x: 2, y: 1 };
exhaustCombat.players.P2.position = { x: 3, y: 1 };
exhaustCombat.players.P1.hand = [{ instanceId: 'exhaust-attack', cardId: 'attack-3' }, { instanceId: 'attacker-exhaust', cardId: 'exhaust', revealedToOpponent: true }];
exhaustCombat.players.P2.hand = [{ instanceId: 'exhaust-defend', cardId: 'defend-1' }];
const exhaustAttack = applyCommand(exhaustCombat, { type: 'attack', playerId: 'P1', cardInstanceId: 'exhaust-attack', targetId: 'P2' });
assert.equal(exhaustAttack.ok, true);
if (exhaustAttack.ok) {
  assert.equal(exhaustAttack.state.pendingAttack?.attackValue, 2, 'Exhaust in Hand passively gives an Attack Card -1 Value.');
  const chooseDefense = applyCommand(exhaustAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'exhaust-defend' });
  assert.equal(chooseDefense.ok, true);
  if (chooseDefense.ok) {
    assert.equal(chooseDefense.state.phase, 'choosing-exhaust');
    const attached = applyCommand(chooseDefense.state, { type: 'exhaust-decision', playerId: 'P1', use: true });
    assert.equal(attached.ok, true);
    if (attached.ok) {
      assert.equal(attached.state.players.P1.hand.some((card) => card.cardId === 'exhaust'), false, 'Attached Exhaust is Removed rather than discarded.');
      assert.equal(attached.state.combatReveal?.attackTotal, 1, 'Attaching Exhaust changes the played Attack from a passive -1 to an active -2 Value penalty.');
      assert.deepEqual(attached.state.combatReveal?.attackModifiers?.filter((modifier) => modifier.source.includes('Exhaust')), [{ value: -2, source: 'attached Exhaust' }]);
      assert.equal(attached.state.players.P2.hp, 20, 'The -2 Exhaust penalty leaves Attack and Defend tied.');
    }
  }
}

assert.equal(kykDirectionAllowed({ x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }), true);
assert.equal(kykDirectionAllowed({ x: 2, y: 1 }, { x: 3, y: 1 }, { x: 2, y: 1 }), false, 'A cardinally adjacent Object cannot be pushed back through Da Orkk.');
assert.equal(kykDirectionAllowed({ x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 3 }), true, 'A diagonally adjacent Object can be pushed diagonally outward.');
assert.equal(kykDirectionAllowed({ x: 2, y: 1 }, { x: 3, y: 2 }, { x: 3, y: 3 }), false, 'A diagonal Object has only its one outward direction.');

const kykOne = createGameInitialState();
kykOne.players.P1.position = { x: 1, y: 1 };
kykOne.players.P2.position = { x: 4, y: 1 };
kykOne.objects = [{ id: 'kyk-box', name: 'Wooden Box', hp: 3, maxHp: 3, position: { x: 2, y: 1 } }];
const kykCard = kykOne.players.P1.hand.find((card) => card.cardId === 'kyk')!;
const beginKyk = applyCommand(kykOne, { type: 'play-perk', playerId: 'P1', cardInstanceId: kykCard.instanceId, destination: 'direct' });
assert.equal(beginKyk.ok, true);
if (beginKyk.ok) {
  const targetKyk = applyCommand(beginKyk.state, { type: 'kyk-target', playerId: 'P1', objectId: 'kyk-box' });
  assert.equal(targetKyk.ok, true);
  if (targetKyk.ok) {
    const resolveKyk = applyCommand(targetKyk.state, { type: 'kyk-direction', playerId: 'P1', to: { x: 4, y: 1 } });
    assert.equal(resolveKyk.ok, true);
    if (resolveKyk.ok) {
      assert.equal(resolveKyk.state.players.P2.hp, 19);
      assert.deepEqual(resolveKyk.state.objects.find((object) => object.id === 'kyk-box')?.position, { x: 3, y: 1 });
    }
  }
}

const kykThree = createGameInitialState();
kykThree.players.P1.position = { x: 1, y: 1 };
kykThree.players.P2.position = { x: 4, y: 1 };
kykThree.players.P1.hand = [];
kykThree.players.P1.spellEcho[2] = { instanceId: 'kyk-three', cardId: 'kyk' };
kykThree.objects = [{ id: 'kyk-three-box', name: 'Wooden Box', hp: 3, maxHp: 3, position: { x: 2, y: 1 } }];
const beginKykThree = applyCommand(kykThree, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(beginKykThree.ok, true);
if (beginKykThree.ok) {
  const targetKykThree = applyCommand(beginKykThree.state, { type: 'kyk-target', playerId: 'P1', objectId: 'kyk-three-box' });
  assert.equal(targetKykThree.ok, true);
  if (targetKykThree.ok) {
    const resolveKykThree = applyCommand(targetKykThree.state, { type: 'kyk-direction', playerId: 'P1', to: { x: 4, y: 1 } });
    assert.equal(resolveKykThree.ok, true);
    if (resolveKykThree.ok) {
      assert.equal(resolveKykThree.state.players.P2.hp, 17);
      assert.equal(resolveKykThree.state.objects.some((object) => object.id === 'kyk-three-box'), false);
      assert.equal(resolveKykThree.state.objectPushAnimations.some((event) => event.objectId === 'kyk-three-box' && event.removeOnComplete), true);
    }
  }
}

const directShieldLine = createGameInitialState();
directShieldLine.players.P1.position = { x: 4, y: 3 };
directShieldLine.players.P2.position = { x: 4, y: 1 };
directShieldLine.objects = [];
const directShieldCard = directShieldLine.players.P1.hand.find((card) => card.cardId === 'arkane-arow')!;
const beginDirectShield = applyCommand(directShieldLine, { type: 'play-perk', playerId: 'P1', cardInstanceId: directShieldCard.instanceId, destination: 'direct' });
assert.equal(beginDirectShield.ok, true);
if (beginDirectShield.ok) {
  const resolveDirectShield = applyCommand(beginDirectShield.state, { type: 'arkane-arow-target', playerId: 'P1', to: { x: 4, y: 1 } });
  assert.equal(resolveDirectShield.ok, true);
  if (resolveDirectShield.ok) {
    const createdShield = resolveDirectShield.state.objects.find((object) => object.kind === 'orkk-shield');
    assert.deepEqual(createdShield?.position, { x: 4, y: 2 }, 'A D4-to-B4 throw collides at B4 and stops directly behind it at C4.');
    assert.equal(createdShield?.hp, 3, 'ARKANE AROW creates a destructible Shield Object.');
    assert.equal(createdShield?.heavy, true, 'ARKANE AROW creates the Shield with the Heavy Object property.');
    assert.equal(resolveDirectShield.state.objectPushAnimations.some((event) => event.damage?.playerId === 'P2' && event.damage.collision && event.damage.amount === 1), true, 'High Ground no longer increases direct Perk or Object collision Damage.');
    const collisionAnimation = resolveDirectShield.state.objectPushAnimations.find((event) => event.id.includes('-arkane-arow-'))!;
    assert.deepEqual(collisionAnimation.collisionAt, { x: 4, y: 1 }, 'The Shield animation records the actual collision Square separately from its landing Square.');
    assert.equal(collisionAnimation.collisionTargetKind, 'player');
    assert.equal(collisionAnimation.collisionTargetId, 'P2');
    assert.equal(resolveDirectShield.state.objectPushAnimations.some((event) => event.damage?.triggerAnimationId === collisionAnimation.id), true, 'Collision Damage waits for the matching Shield impact animation.');
  }
}

const shieldPassThroughPlayer = createGameInitialState();
shieldPassThroughPlayer.players.P1.position = { x: 1, y: 3 };
shieldPassThroughPlayer.players.P2.position = { x: 3, y: 3 };
shieldPassThroughPlayer.objects = [];
const passThroughShieldCard = shieldPassThroughPlayer.players.P1.hand.find((card) => card.cardId === 'arkane-arow')!;
const beginPassThroughShield = applyCommand(shieldPassThroughPlayer, { type: 'play-perk', playerId: 'P1', cardInstanceId: passThroughShieldCard.instanceId, destination: 'direct' });
assert.equal(beginPassThroughShield.ok, true);
if (beginPassThroughShield.ok) {
  const resolvePassThroughShield = applyCommand(beginPassThroughShield.state, { type: 'arkane-arow-target', playerId: 'P1', to: { x: 4, y: 3 } });
  assert.equal(resolvePassThroughShield.ok, true);
  if (resolvePassThroughShield.ok) {
    assert.equal(resolvePassThroughShield.state.players.P2.hp, 19, 'A Shield crossing a Player-occupied Square collides and deals the card\'s Level 1 damage.');
    const landedShield = resolvePassThroughShield.state.objects.find((object) => object.kind === 'orkk-shield')!;
    assert.deepEqual(landedShield.position, { x: 2, y: 3 }, 'The Shield stops adjacent to the Player it collided with instead of continuing to the selected Square.');
    assert.equal(distance(landedShield.position, resolvePassThroughShield.state.players.P2.position), 1);
  }
}

const arkaneLevelTwoDamage = createGameInitialState();
arkaneLevelTwoDamage.players.P1.position = { x: 1, y: 3 };
arkaneLevelTwoDamage.players.P2.position = { x: 3, y: 3 };
arkaneLevelTwoDamage.players.P1.hand = [];
arkaneLevelTwoDamage.players.P1.spellEcho[1] = { instanceId: 'arkane-level-two-damage', cardId: 'arkane-arow' };
arkaneLevelTwoDamage.objects = [];
const beginArkaneLevelTwoDamage = applyCommand(arkaneLevelTwoDamage, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(beginArkaneLevelTwoDamage.ok, true);
if (beginArkaneLevelTwoDamage.ok) {
  assert.equal(beginArkaneLevelTwoDamage.state.arkaneArow?.range, 3, 'ARKANE AROW keeps Range 3 at Level 2.');
  const resolveArkaneLevelTwoDamage = applyCommand(beginArkaneLevelTwoDamage.state, { type: 'arkane-arow-target', playerId: 'P1', to: { x: 4, y: 3 } });
  assert.equal(resolveArkaneLevelTwoDamage.ok, true);
  if (resolveArkaneLevelTwoDamage.ok) {
    assert.equal(resolveArkaneLevelTwoDamage.state.players.P2.hp, 18, 'ARKANE AROW Level 2 deals 2 collision Damage.');
  }
}

const directArmRecall = createGameInitialState();
directArmRecall.players.P1.position = { x: 4, y: 3 };
directArmRecall.players.P2.position = { x: 4, y: 2 };
directArmRecall.players.P1.shieldEquipped = false;
directArmRecall.players.P1.hand = [];
directArmRecall.players.P1.spellEcho[2] = { instanceId: 'direct-arm-three', cardId: 'arm-da-wiz' };
directArmRecall.objects = [{ id: 'direct-recall-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 0 } }];
const beginDirectRecall = applyCommand(directArmRecall, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(beginDirectRecall.ok, true);
if (beginDirectRecall.ok) {
  const chooseDirectRecall = applyCommand(beginDirectRecall.state, { type: 'arm-da-wiz-choice', playerId: 'P1', choice: 'recall' });
  assert.equal(chooseDirectRecall.ok, true);
  if (chooseDirectRecall.ok) {
    const resolveDirectRecall = applyCommand(chooseDirectRecall.state, { type: 'arm-da-wiz-target', playerId: 'P1', objectId: 'direct-recall-shield' });
    assert.equal(resolveDirectRecall.ok, true);
    if (resolveDirectRecall.ok) {
      assert.equal(resolveDirectRecall.state.players.P1.shieldEquipped, true, 'Arm da Wiz authoritatively equips the recalled Shield on Da Orkk.');
      assert.equal(resolveDirectRecall.state.objects.some((object) => object.kind === 'orkk-shield' && object.ownerId === 'P1'), false, 'An equipped recalled Shield no longer remains as a Board Object.');
      assert.equal(resolveDirectRecall.state.players.P2.hp, 19, 'Level 3 keeps the Level 2 collision Damage without the former adjacent Damage.');
      assert.equal(resolveDirectRecall.state.players.P1.rageStacks, 3, 'Level 3 gains 1 base Rage plus 2 Rage for the crossed enemy.');
      assert.deepEqual(resolveDirectRecall.state.players.P2.position, { x: 4, y: 2 }, 'Arm da Wiz no longer moves an enemy passed through by the Shield.');
      assert.equal(distance(resolveDirectRecall.state.players.P2.position, directArmRecall.players.P2.position), 0, 'The enemy remains on its original Square.');
      assert.equal(distance(resolveDirectRecall.state.players.P2.position, resolveDirectRecall.state.players.P1.position), 1);
    }
  }
}

function ensureCardInHand(state: ReturnType<typeof createInitialState>, playerId: 'P1' | 'P2', cardId: CardTypeId) {
  const player = state.players[playerId];
  const existing = player.hand.find((card) => card.cardId === cardId);
  if (existing) return existing;
  const index = player.deck.findIndex((card) => card.cardId === cardId);
  const [card] = player.deck.splice(index, 1);
  player.hand.push(card);
  return card;
}

const fistboltState = createGameInitialState();
fistboltState.players.P1.position = { x: 2, y: 1 };
fistboltState.players.P2.position = { x: 3, y: 1 };
fistboltState.players.P2.hand = [];
const fistboltCard = ensureCardInHand(fistboltState, 'P1', 'fistbolt');
const fistboltAttack = applyCommand(fistboltState, { type: 'attack', playerId: 'P1', cardInstanceId: fistboltCard.instanceId, targetId: 'P2' });
assert.equal(fistboltAttack.ok, true);
if (fistboltAttack.ok) {
  assert.equal(fistboltAttack.state.pendingAttack?.attackValue, 2, 'Fistbolt waits for the Defender pre-combat stage before generating Rage.');
  assert.equal(fistboltAttack.state.players.P1.rageStacks, 0, 'Declaring Fistbolt does not resolve its pre-combat effect.');
  const fistboltCombat = applyCommand(fistboltAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(fistboltCombat.ok, true);
  if (fistboltCombat.ok) assert.equal(fistboltCombat.state.players.P1.rageStacks, 1, 'Fistbolt generates 1 Rage after the combat Rage cost resolves.');
}

const chainShielded = createGameInitialState();
chainShielded.players.P1.position = { x: 2, y: 1 };
chainShielded.players.P2.position = { x: 3, y: 1 };
chainShielded.players.P2.hand = [];
const shieldedChainCard = ensureCardInHand(chainShielded, 'P1', 'chain-punchin');
const shieldedChainAttack = applyCommand(chainShielded, { type: 'attack', playerId: 'P1', cardInstanceId: shieldedChainCard.instanceId, targetId: 'P2' });
assert.equal(shieldedChainAttack.ok, true);
if (shieldedChainAttack.ok) {
  const shieldedChainResult = applyCommand(shieldedChainAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(shieldedChainResult.ok, true);
  if (shieldedChainResult.ok) {
    assert.equal(shieldedChainResult.state.players.P1.shieldEquipped, false, 'Chain Punchin drops an equipped Shield after combat.');
    assert.equal(shieldedChainResult.state.objects.some((object) => object.kind === 'orkk-shield' && object.ownerId === 'P1'), true);
    assert.equal(shieldedChainResult.state.players.P1.actionsRemaining, 1, 'Shielded Chain Punchin does not generate an extra Action.');
    assert.equal(shieldedChainResult.state.players.P1.rageStacks, 0, 'Chain Punchin no longer generates Rage after combat.');
  }
}

const chainUnshielded = createGameInitialState();
chainUnshielded.players.P1.position = { x: 2, y: 1 };
chainUnshielded.players.P2.position = { x: 3, y: 1 };
chainUnshielded.players.P1.shieldEquipped = false;
chainUnshielded.players.P2.hand = [];
const unshieldedChainCard = ensureCardInHand(chainUnshielded, 'P1', 'chain-punchin');
const unshieldedChainAttack = applyCommand(chainUnshielded, { type: 'attack', playerId: 'P1', cardInstanceId: unshieldedChainCard.instanceId, targetId: 'P2' });
assert.equal(unshieldedChainAttack.ok, true);
if (unshieldedChainAttack.ok) {
  const unshieldedChainResult = applyCommand(unshieldedChainAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(unshieldedChainResult.ok, true);
  if (unshieldedChainResult.ok) {
    assert.equal(unshieldedChainResult.state.players.P1.actionsRemaining, 2, 'Unshielded Chain Punchin refunds an extra Action after combat.');
    assert.equal(unshieldedChainResult.state.players.P1.rageStacks, 0);
  }
}

const teefStrikeState = createGameInitialState();
teefStrikeState.players.P1.position = { x: 2, y: 1 };
teefStrikeState.players.P2.position = { x: 3, y: 1 };
teefStrikeState.players.P2.hand = [];
const teefStrikeCard = ensureCardInHand(teefStrikeState, 'P1', 'teef-strike');
const teefStrikeAttack = applyCommand(teefStrikeState, { type: 'attack', playerId: 'P1', cardInstanceId: teefStrikeCard.instanceId, targetId: 'P2' });
assert.equal(teefStrikeAttack.ok, true);
if (teefStrikeAttack.ok) {
  const teefStrikeResult = applyCommand(teefStrikeAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(teefStrikeResult.ok, true);
  if (teefStrikeResult.ok) {
    const exhaust = teefStrikeResult.state.players.P2.hand.find((card) => card.cardId === 'exhaust');
    assert.ok(exhaust, 'Teef Strike adds Exhaust after combat.');
    assert.equal(exhaust.revealedToOpponent, true, 'Status Cards remain revealed to opponents.');
  }
}

const shieldBashState = createGameInitialState();
shieldBashState.players.P1.position = { x: 4, y: 3 };
shieldBashState.players.P2.position = { x: 3, y: 2 };
shieldBashState.players.P1.shieldEquipped = false;
shieldBashState.players.P1.rageStacks = 0;
shieldBashState.players.P2.hand = [];
shieldBashState.objects = [
  { id: 'shield-bash-far-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 8, y: 7 } },
  { id: 'shield-bash-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 1, y: 0 } },
];
const shieldBashCard = ensureCardInHand(shieldBashState, 'P1', 'shield-bash');
const shieldBashAttack = applyCommand(shieldBashState, { type: 'attack', playerId: 'P1', cardInstanceId: shieldBashCard.instanceId, targetId: 'P2' });
assert.equal(shieldBashAttack.ok, true);
if (shieldBashAttack.ok) {
  const shieldBashCombatDamage = shieldBashAttack.state.pendingAttack?.attackValue ?? 0;
  const shieldBashTargetHp = shieldBashAttack.state.players.P2.hp;
  const shieldBashResult = applyCommand(shieldBashAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(shieldBashResult.ok, true);
  if (shieldBashResult.ok) {
    assert.equal(shieldBashResult.state.players.P2.hp, shieldBashTargetHp - shieldBashCombatDamage - 2, 'Shield Bash deals its combat Damage and 2 more when the recalled Shield passes through the enemy.');
    assert.equal(shieldBashResult.state.players.P1.shieldEquipped, true, 'Shield Bash equips the recalled Shield after combat.');
    assert.equal(shieldBashResult.state.objects.some((object) => object.id === 'shield-bash-shield'), false);
    assert.equal(shieldBashResult.state.objects.some((object) => object.id === 'shield-bash-far-shield'), true, 'When optimal routes cross equal enemy counts, Shield Bash recalls the nearest Shield.');
    const shieldBashAnimation = shieldBashResult.state.objectPushAnimations.find((event) => event.objectId === 'shield-bash-shield');
    assert.equal(shieldBashAnimation?.path?.some((cell) => cell.x === 3 && cell.y === 2), true, 'Shield Bash animates through the occupied enemy Square.');
    assert.equal(shieldBashAnimation?.equipPlayerId, 'P1');
    assert.equal(shieldBashAnimation?.collided, false, 'Crossing an enemy during Shield Bash Recall does not turn the flight into a terminal collision bounce.');
    const shieldBashDamage = shieldBashResult.state.objectPushAnimations.find((event) => event.damage?.playerId === 'P2' && event.damage.amount === 2 && event.damage.collision);
    assert.equal(shieldBashDamage?.damage?.triggerAnimationId, shieldBashAnimation?.id, 'Shield Bash damage waits for the returning Shield to cross the enemy.');
    assert.equal(typeof shieldBashDamage?.damage?.triggerRouteProgress, 'number');
  }
}

const enemyPriorityShieldBashState = createGameInitialState();
enemyPriorityShieldBashState.players.P1.position = { x: 4, y: 3 };
enemyPriorityShieldBashState.players.P2.position = { x: 3, y: 2 };
enemyPriorityShieldBashState.players.P1.shieldEquipped = false;
enemyPriorityShieldBashState.players.P2.hand = [];
enemyPriorityShieldBashState.objects = [
  { id: 'closer-empty-route-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 1 } },
  { id: 'farther-enemy-route-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 1, y: 1 } },
];
const enemyPriorityShieldBashCard = ensureCardInHand(enemyPriorityShieldBashState, 'P1', 'shield-bash');
const enemyPriorityShieldBashAttack = applyCommand(enemyPriorityShieldBashState, { type: 'attack', playerId: 'P1', cardInstanceId: enemyPriorityShieldBashCard.instanceId, targetId: 'P2' });
assert.equal(enemyPriorityShieldBashAttack.ok, true);
if (enemyPriorityShieldBashAttack.ok) {
  const enemyPriorityShieldBashResult = applyCommand(enemyPriorityShieldBashAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(enemyPriorityShieldBashResult.ok, true);
  if (enemyPriorityShieldBashResult.ok) {
    assert.equal(enemyPriorityShieldBashResult.state.objects.some((object) => object.id === 'farther-enemy-route-shield'), false, 'Automatic Shield Recall prioritizes the Shield whose optimal route crosses more enemies.');
    assert.equal(enemyPriorityShieldBashResult.state.objects.some((object) => object.id === 'closer-empty-route-shield'), true, 'A closer Shield remains on the Board when a farther Shield crosses more enemies.');
  }
}

const equippedShieldBashState = createGameInitialState();
equippedShieldBashState.players.P1.position = { x: 4, y: 3 };
equippedShieldBashState.players.P2.position = { x: 3, y: 2 };
equippedShieldBashState.players.P1.shieldEquipped = true;
equippedShieldBashState.players.P1.rageStacks = 0;
equippedShieldBashState.players.P2.hand = [];
const equippedShieldBashCard = ensureCardInHand(equippedShieldBashState, 'P1', 'shield-bash');
const equippedShieldBashAttack = applyCommand(equippedShieldBashState, { type: 'attack', playerId: 'P1', cardInstanceId: equippedShieldBashCard.instanceId, targetId: 'P2' });
assert.equal(equippedShieldBashAttack.ok, true);
if (equippedShieldBashAttack.ok) {
  const equippedShieldBashResult = applyCommand(equippedShieldBashAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(equippedShieldBashResult.ok, true);
  if (equippedShieldBashResult.ok) {
    assert.equal(equippedShieldBashResult.state.players.P1.rageStacks, 1, 'Shield Bash generates 1 Rage after combat when the Shield was already equipped.');
    assert.equal(equippedShieldBashResult.state.players.P1.shieldEquipped, true, 'Shield Bash leaves an already equipped Shield equipped.');
  }
}

const shieldBashObjectState = createHotseatTestState(true, 'orkk', 2, 'dummy');
shieldBashObjectState.players.P1.position = { x: 1, y: 3 };
shieldBashObjectState.players.P1.shieldEquipped = false;
shieldBashObjectState.players.P1.hand = [{ instanceId: 'shield-bash-object-attack', cardId: 'shield-bash' }];
shieldBashObjectState.objects = [
  { id: 'shield-bash-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } },
  { id: 'shield-bash-object-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 3 } },
];
const shieldBashObject = applyCommand(shieldBashObjectState, { type: 'attack', playerId: 'P1', cardInstanceId: 'shield-bash-object-attack', targetId: 'shield-bash-box', targetKind: 'object' });
assert.equal(shieldBashObject.ok, true);
if (shieldBashObject.ok) {
  const recall = shieldBashObject.state.objectPushAnimations.find((event) => event.objectId === 'shield-bash-object-shield');
  const attackPresentation = shieldBashObject.state.objectPushAnimations.find((event) => event.attackAnimationPlayerId === 'P1' && event.attackCardId === 'shield-bash');
  assert.equal(attackPresentation?.waitForAnimationId, recall?.id, 'Shield Bash waits for Shield Recall to finish before presenting an attack against an Object.');
}

const kneeBlastState = createGameInitialState();
kneeBlastState.players.P1.position = { x: 5, y: 1 };
kneeBlastState.players.P2.position = { x: 6, y: 1 };
kneeBlastState.players.P1.rageStacks = 3;
kneeBlastState.players.P2.hand = [];
kneeBlastState.objects = [];
const kneeBlastCard = ensureCardInHand(kneeBlastState, 'P1', 'knee-blast');
const kneeBlastAttack = applyCommand(kneeBlastState, { type: 'attack', playerId: 'P1', cardInstanceId: kneeBlastCard.instanceId, targetId: 'P2' });
assert.equal(kneeBlastAttack.ok, true);
if (kneeBlastAttack.ok) {
  const kneeBlastResult = applyCommand(kneeBlastAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(kneeBlastResult.ok, true);
  if (kneeBlastResult.ok) {
    const kneeBlastResolved = JSON.parse(kneeBlastResult.state.combatReveal?.deferredAfterCombatState ?? JSON.stringify(kneeBlastResult.state));
    assert.deepEqual(kneeBlastResolved.players.P2.position, { x: 8, y: 1 }, 'Knee Blast pushes directly away from Da Orkk until the Board edge interrupts its Rage distance.');
    assert.equal(kneeBlastResolved.players.P2.visualMovement?.sourceCardId, 'knee-blast', 'Knee Blast marks its push so presentation waits for Da Orkk\'s hit frame.');
    assert.equal(kneeBlastResolved.players.P2.hand.some((card: { cardId: string }) => card.cardId === 'headache'), true, 'Colliding with the Board edge adds Headache.');
    assert.equal(kneeBlastResolved.players.P2.hp, 13, 'Knee Blast deals 1 additional Damage when the enemy collides with the Board edge.');
  }
}

assert.equal(distance({ x: 1, y: 0 }, { x: 2, y: 1 }), 1, 'An adjacent diagonal costs 1 square.');
assert.equal(distance({ x: 1, y: 0 }, { x: 3, y: 2 }), 2, 'Two diagonal steps cost 2 squares.');
const shinobiLoadout = createGameInitialState('shinobi-vs-orkk');
assert.equal(shinobiLoadout.players.P1.attackRange, 1, 'Shinobi has melee Attack Range.');
assert.equal(shinobiLoadout.players.P2.pinnedStacks, 0);
assert.equal(shinobiLoadout.players.P2.name, 'Da Orkk');
assert.equal(shinobiLoadout.players.P2.hp, 24);
assert.equal(shinobiLoadout.players.P2.maxHp, 24);
assert.equal(shinobiLoadout.players.P2.moveRange, 3);
assert.equal(shinobiLoadout.players.P2.attackRange, 1, 'Melee range reaches adjacent squares, including diagonals.');
assert.equal(shinobiLoadout.players.P2.hand.length, 15, 'Da Orkk receives all currently created unique Cards for testing.');
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'consume-rage'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'encourage'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'kyk'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'arkane-arow'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'arm-da-wiz'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'fistbolt'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'chain-punchin'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'teef-strike'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'shield-bash'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'chip-cast'), false, 'Chip-cast is temporarily disabled in Da Orkk card pools.');
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'knee-blast'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'da-blokk'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'double'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'arcane-shield'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'countaspell'), true);
assert.equal(shinobiLoadout.players.P2.hand.some((card) => card.cardId === 'mana-baryer'), true);
assert.equal(shinobiLoadout.players.P2.deck.length, 0);
assert.equal(shinobiLoadout.players.P2.shieldEquipped, true);
assert.equal(shinobiLoadout.objects.filter((object) => object.kind === 'wall-pillar').length, 8);
assertNagrandBoxLayout(shinobiLoadout.objects.filter((object) => object.kind === 'wooden-box').map((object) => cellLabel(object.position)));
assert.equal(shinobiLoadout.players.P1.hand.length, 3, 'Shinobi must draw the top three shuffled unique cards for the opening Hand.');
assert.equal(shinobiLoadout.players.P1.deck.length, 12);
assert.equal(new Set([...shinobiLoadout.players.P1.hand, ...shinobiLoadout.players.P1.deck].map((card) => card.cardId)).size, 15, 'Every unique Shinobi card must exist exactly once across the opening Hand and Deck.');
for (const cardId of ['light-the-saber', 'dance-through', 'force-disarm', 'cut-them-legs', 'hello-there'] as const) {
  const meleeAttackState = createGameInitialState('shinobi-vs-orkk');
  meleeAttackState.objects = [];
  meleeAttackState.players.P1.position = { x: 2, y: 1 };
  meleeAttackState.players.P2.position = { x: 4, y: 1 };
  meleeAttackState.players.P1.hand = [{ instanceId: `melee-${cardId}`, cardId }];
  const rangedAttempt = applyCommand(meleeAttackState, { type: 'attack', playerId: 'P1', cardInstanceId: `melee-${cardId}`, targetId: 'P2' });
  assert.equal(rangedAttempt.ok, false, `${cardId} cannot attack a target 2 Squares away.`);
}
const diagonalMeleeState = createGameInitialState('shinobi-vs-orkk');
diagonalMeleeState.objects = [];
diagonalMeleeState.players.P1.position = { x: 2, y: 1 };
diagonalMeleeState.players.P2.position = { x: 3, y: 2 };
diagonalMeleeState.players.P1.hand = [{ instanceId: 'diagonal-melee', cardId: 'light-the-saber' }];
assert.equal(applyCommand(diagonalMeleeState, { type: 'attack', playerId: 'P1', cardInstanceId: 'diagonal-melee', targetId: 'P2' }).ok, true, 'Melee Attack Range includes diagonally adjacent Squares.');

fc.assert(fc.property(fc.constantFrom('attack-2' as CardTypeId, 'attack-3' as CardTypeId), fc.boolean(), (cardId, defend) => {
  const initial = createInitialState();
  initial.players.P1.position = { x: 2, y: 1 };
  initial.players.P2.position = { x: 3, y: 1 };
  initial.players.P2.shieldEquipped = false;
  initial.players.P1.hand = [{ instanceId: 'test-attack', cardId }];
  initial.players.P2.hand = defend ? [{ instanceId: 'test-defense', cardId: 'defend-1' }] : [];
  const attacked = applyCommand(initial, { type: 'attack', playerId: 'P1', cardInstanceId: 'test-attack', targetId: 'P2' });
  assert.equal(attacked.ok, true);
  if (!attacked.ok) return;
  assert.equal(attacked.state.players.P1.hand.length, 0);
  assert.equal(attacked.state.players.P1.discard.at(-1)?.instanceId, 'test-attack');
  const response = defend
    ? { type: 'defend', playerId: 'P2', cardInstanceId: 'test-defense' }
    : { type: 'pass-defense', playerId: 'P2' };
  const resolved = applyCommand(attacked.state, response);
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  const attackValue = cardId === 'attack-2' ? 2 : 3;
  assert.equal(resolved.state.players.P2.hp, initial.players.P2.maxHp - attackValue + (defend ? 1 : 0));
  if (defend) assert.equal(resolved.state.players.P2.discard.at(-1)?.instanceId, 'test-defense');
}));

const recycling = createInitialState().players.P1;
recycling.deck = [];
recycling.hand = [];
recycling.discard = [
  { instanceId: 'recycle-1', cardId: 'attack-2' },
  { instanceId: 'recycle-2', cardId: 'defend-1' },
];
assert.equal(drawCards(recycling, 1), 1);
assert.equal(recycling.hand.length, 1);
assert.equal(recycling.deck.length, 1);
assert.equal(recycling.discard.length, 0);

let handLimitState = createInitialState();
handLimitState.players.P1.hand = Array.from({ length: 7 }, (_, index) => ({ instanceId: `limit-${index}`, cardId: 'attack-2' as const }));
const requestedEnd = applyCommand(handLimitState, { type: 'end-turn', playerId: 'P1' });
assert.equal(requestedEnd.ok, true);
if (requestedEnd.ok) {
  assert.equal(requestedEnd.state.phase, 'choosing-end-discard');
  assert.equal(requestedEnd.state.activePlayerId, 'P1');
  const firstDiscard = applyCommand(requestedEnd.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'limit-0' });
  assert.equal(firstDiscard.ok, true);
  if (firstDiscard.ok) {
    assert.equal(firstDiscard.state.phase, 'choosing-end-discard');
    const secondDiscard = applyCommand(firstDiscard.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'limit-1' });
    assert.equal(secondDiscard.ok, true);
    if (secondDiscard.ok) {
      assert.equal(secondDiscard.state.players.P1.hand.length, 5);
      assert.equal(secondDiscard.state.activePlayerId, 'P1', 'Reaching five cards must not force the discard phase to end.');
      assert.equal(secondDiscard.state.phase, 'choosing-end-discard');
      const optionalDiscard = applyCommand(secondDiscard.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'limit-2' });
      assert.equal(optionalDiscard.ok, true);
      if (optionalDiscard.ok) {
        assert.equal(optionalDiscard.state.players.P1.hand.length, 4, 'The player may voluntarily discard below five cards.');
        const finishDiscarding = applyCommand(optionalDiscard.state, { type: 'end-turn', playerId: 'P1' });
        assert.equal(finishDiscarding.ok, true);
        if (finishDiscarding.ok) assert.equal(finishDiscarding.state.activePlayerId, 'P2');
      }
    }
  }
}

let dashState = createInitialState();
dashState.players.P1.freeMoveUsed = true;
dashState.players.P1.movementRemaining = 1;
dashState.players.P1.hand = [{ instanceId: 'dash-cost', cardId: 'attack-2' }];
assert.equal(revealCardToOpponent(dashState, 'P1', 'dash-cost'), true);
const choseDash = applyCommand(dashState, { type: 'dash', playerId: 'P1' });
assert.equal(choseDash.ok, true);
if (choseDash.ok) {
  const paidDash = applyCommand(choseDash.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'dash-cost' });
  assert.equal(paidDash.ok, true);
  if (paidDash.ok) {
    assert.equal(paidDash.state.phase, 'dashing');
    assert.equal(paidDash.state.players.P1.movementRemaining, 3);
    const blockedAttack = applyCommand(paidDash.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'missing', targetId: 'P2' });
    assert.equal(blockedAttack.ok, false);
    const cancelled = applyCommand(paidDash.state, { type: 'cancel-dash', playerId: 'P1' });
    assert.equal(cancelled.ok, true);
    if (cancelled.ok) {
      assert.equal(cancelled.state.phase, 'active');
      assert.equal(cancelled.state.players.P1.movementRemaining, 1);
      assert.equal(cancelled.state.players.P1.hand[0]?.instanceId, 'dash-cost');
      assert.equal(cancelled.state.players.P1.hand[0]?.revealedToOpponent, true);
    }
  }
}

let perkState = createInitialState();
perkState.players.P1.hand = [{ instanceId: 'perk-hand', cardId: 'echo-pulse' }];
perkState.players.P1.deck = [{ instanceId: 'perk-draw', cardId: 'attack-2' }];
const placedPerk = applyCommand(perkState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'perk-hand', destination: 'echo' });
assert.equal(placedPerk.ok, true);
if (placedPerk.ok) {
  assert.equal(placedPerk.state.players.P1.spellEcho[0]?.instanceId, 'perk-hand');
  assert.equal(placedPerk.state.players.P1.hand[0]?.instanceId, 'perk-draw');
  assert.equal(placedPerk.state.players.P1.actionsRemaining, 1);
  const secondPerkThisTurn = applyCommand(placedPerk.state, { type: 'use-echo-perk', playerId: 'P1', position: 1 });
  assert.equal(secondPerkThisTurn.ok, false);
}

let echoLevelState = createInitialState();
echoLevelState.players.P1.hp = 15;
echoLevelState.players.P1.deck = [{ instanceId: 'level-draw', cardId: 'defend-1' }];
echoLevelState.players.P1.spellEcho = [
  { instanceId: 'echo-one', cardId: 'echo-pulse' },
  { instanceId: 'echo-two', cardId: 'echo-pulse' },
  { instanceId: 'echo-three', cardId: 'echo-pulse' },
];
const levelThree = applyCommand(echoLevelState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(levelThree.ok, true);
if (levelThree.ok) {
  assert.deepEqual(levelThree.state.players.P1.spellEcho.map((card) => card?.instanceId), ['echo-three', 'echo-one', 'echo-two']);
  assert.equal(levelThree.state.players.P1.hp, 17);
  assert.equal(levelThree.state.players.P1.actionsRemaining, 2);
  assert.equal(levelThree.state.players.P1.hand.some((card) => card.instanceId === 'level-draw'), true);
}

let traitState = createInitialState();
const stationaryEnd = applyCommand(traitState, { type: 'end-turn', playerId: 'P1' });
assert.equal(stationaryEnd.ok, true);
if (stationaryEnd.ok) {
  assert.equal(stationaryEnd.state.players.P1.lightsaberBuff, true);
  assert.equal(effectiveMoveRange(stationaryEnd.state.players.P1), 3, 'Lightsaber grants Shinobi +1 MOV while empowered.');
  stationaryEnd.state.players.P2.hand = [];
  const dummyEnd = applyCommand(stationaryEnd.state, { type: 'end-turn', playerId: 'P2' });
  assert.equal(dummyEnd.ok, true);
  if (dummyEnd.ok) {
    dummyEnd.state.players.P1.position = { x: 2, y: 1 };
    dummyEnd.state.players.P2.position = { x: 3, y: 1 };
    dummyEnd.state.players.P1.hand = [{ instanceId: 'buffed-attack', cardId: 'attack-2' }];
    const buffedAttack = applyCommand(dummyEnd.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'buffed-attack', targetId: 'P2' });
    assert.equal(buffedAttack.ok, true);
    if (buffedAttack.ok) assert.equal(buffedAttack.state.pendingAttack?.attackValue, 3);
  }
}
let nonShinobiTraitState = createInitialState();
nonShinobiTraitState.players.P1.character = 'orkk';
nonShinobiTraitState.players.P1.name = 'Da Orkk';
nonShinobiTraitState.players.P1.lightsaberBuff = true;
nonShinobiTraitState.players.P1.lightsaberStacks = 2;
assert.equal(effectiveMoveRange(nonShinobiTraitState.players.P1), 2, 'An invalid Lightsaber flag cannot grant MOV to a non-Shinobi character.');
const nonShinobiEnd = applyCommand(nonShinobiTraitState, { type: 'end-turn', playerId: 'P1' });
assert.equal(nonShinobiEnd.ok, true);
if (nonShinobiEnd.ok) {
  assert.equal(nonShinobiEnd.state.players.P1.lightsaberBuff, false, 'Lightsaber must never persist on a non-Shinobi character.');
  assert.equal(nonShinobiEnd.state.players.P1.lightsaberStacks, 0, 'Lightsaber duration stacks must be cleared from a non-Shinobi character.');
}
const movementCauseState = createInitialState();
markCharacterMoved(movementCauseState.players.P1, 'own-card');
assert.equal(movementCauseState.players.P1.movedThisTurn, false);
markCharacterMoved(movementCauseState.players.P1, 'enemy-ability');
assert.equal(movementCauseState.players.P1.movedThisTurn, true);

const pinnedState = createInitialState();
pinnedState.players.P2.hand = [];
pinnedState.players.P1.freeMoveUsed = true;
pinnedState.players.P1.movementRemaining = 2;
assert.equal(applyPinned(pinnedState.players.P1, 2), 2);
assert.equal(effectiveMoveRange(pinnedState.players.P1), 0);
assert.equal(pinnedState.players.P1.movementRemaining, 0, 'Pinned immediately cuts unspent movement when received during the affected Character\'s turn.');
const pinnedTurnEnd = applyCommand(pinnedState, { type: 'end-turn', playerId: 'P1' });
assert.equal(pinnedTurnEnd.ok, true);
if (pinnedTurnEnd.ok) {
  assert.equal(pinnedTurnEnd.state.players.P1.pinnedStacks, 2, 'Pinned gained during the holder\'s turn survives that turn end.');
  const opponentTurnEnd = applyCommand(pinnedTurnEnd.state, { type: 'end-turn', playerId: 'P2' });
  assert.equal(opponentTurnEnd.ok, true);
  if (opponentTurnEnd.ok) {
    const nextHolderTurnEnd = applyCommand(opponentTurnEnd.state, { type: 'end-turn', playerId: 'P1' });
    assert.equal(nextHolderTurnEnd.ok, true);
    if (nextHolderTurnEnd.ok) {
      assert.equal(nextHolderTurnEnd.state.players.P1.pinnedStacks, 1, 'Pinned is eligible for removal at the end of the holder\'s next turn.');
    }
  }
}

const immediateLightsaberMovement = createInitialState();
immediateLightsaberMovement.players.P1.hand = [];
immediateLightsaberMovement.players.P1.spellEcho[1] = { instanceId: 'immediate-lightsaber', cardId: 'higround-advantage' };
immediateLightsaberMovement.players.P1.freeMoveUsed = true;
immediateLightsaberMovement.players.P1.movementRemaining = 0;
const gainedImmediateLightsaber = applyCommand(immediateLightsaberMovement, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(gainedImmediateLightsaber.ok, true);
if (gainedImmediateLightsaber.ok) {
  assert.equal(gainedImmediateLightsaber.state.players.P1.lightsaberBuff, true);
  assert.equal(gainedImmediateLightsaber.state.players.P1.movementRemaining, 1, 'Lightsaber immediately adds its +1 MOV to unspent movement when gained during Shinobi\'s turn.');
}

let lightSaberLoss = createInitialState();
lightSaberLoss.players.P2.pinnedStacks = 0;
lightSaberLoss.players.P1.position = { x: 2, y: 1 };
lightSaberLoss.players.P2.position = { x: 3, y: 1 };
lightSaberLoss.players.P2.hand = [{ instanceId: 'saber-defense', cardId: 'defend-1' }];
const lightSaberCard = ensureCardInHand(lightSaberLoss, 'P1', 'light-the-saber');
const lightSaberLossHandSize = lightSaberLoss.players.P1.hand.length;
const saberAttack = applyCommand(lightSaberLoss, { type: 'attack', playerId: 'P1', cardInstanceId: lightSaberCard.instanceId, targetId: 'P2' });
assert.equal(saberAttack.ok, true);
if (saberAttack.ok && saberAttack.state.pendingAttack) {
  saberAttack.state.pendingAttack.attackValue = 1;
  const lostCombat = applyCommand(saberAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'saber-defense' });
  assert.equal(lostCombat.ok, true);
  if (lostCombat.ok) {
    assert.equal(lostCombat.state.players.P2.pinnedStacks, 1);
    assert.equal(lostCombat.state.players.P1.lightsaberBuff, true, 'Light the Saber activates Lightsaber after combat even when Shinobi loses the combat.');
    assert.equal(lostCombat.state.players.P2.hp, 24);
    assert.equal(lostCombat.state.players.P1.hand.length, lightSaberLossHandSize - 1);
    assert.equal(lostCombat.state.players.P1.discard.some((card) => card.cardId === 'light-the-saber'), true);
  }
}

let lightSaberWin = createInitialState();
lightSaberWin.players.P2.pinnedStacks = 0;
lightSaberWin.players.P1.position = { x: 2, y: 1 };
lightSaberWin.players.P2.position = { x: 3, y: 1 };
const winningCard = ensureCardInHand(lightSaberWin, 'P1', 'light-the-saber');
const winningAttack = applyCommand(lightSaberWin, { type: 'attack', playerId: 'P1', cardInstanceId: winningCard.instanceId, targetId: 'P2' });
assert.equal(winningAttack.ok, true);
if (winningAttack.ok) {
  const wonCombat = applyCommand(winningAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(wonCombat.ok, true);
  if (wonCombat.ok) {
    assert.equal(wonCombat.state.players.P2.pinnedStacks, 1);
    assert.equal(wonCombat.state.players.P1.lightsaberBuff, true, 'Light the Saber activates Lightsaber after combat when Shinobi wins the combat.');
    assert.equal(wonCombat.state.players.P2.hp, 22);
    assert.equal(wonCombat.state.players.P1.hand.some((card) => card.instanceId === winningCard.instanceId), false);
    assert.equal(wonCombat.state.players.P1.discard.some((card) => card.instanceId === winningCard.instanceId), true);
  }
}

let danceState = createInitialState();
danceState.players.P2.pinnedStacks = 0;
danceState.players.P1.position = { x: 1, y: 0 };
danceState.players.P2.position = { x: 2, y: 1 };
const danceCard = ensureCardInHand(danceState, 'P1', 'dance-through');
const danceAttack = applyCommand(danceState, { type: 'attack', playerId: 'P1', cardInstanceId: danceCard.instanceId, targetId: 'P2' });
assert.equal(danceAttack.ok, true);
if (danceAttack.ok) {
  const danceCombat = applyCommand(danceAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(danceCombat.ok, true);
  if (danceCombat.ok) {
    assert.equal(danceCombat.state.phase, 'dance-through');
    const cancelledDance = applyCommand(structuredClone(danceCombat.state), { type: 'end-dance', playerId: 'P1' });
    assert.equal(cancelledDance.ok, true, 'Dance Through should be cancellable before its movement is spent.');
    if (cancelledDance.ok) assert.equal(cancelledDance.state.phase, 'active');
    const objectDanceState = structuredClone(danceCombat.state);
    objectDanceState.players.P1.position = { x: 1, y: 3 };
    objectDanceState.players.P2.position = { x: 8, y: 7 };
    objectDanceState.elevations = {};
    objectDanceState.objects = [
      { id: 'dance-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } },
      { id: 'dance-wall', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 3 } },
    ];
    const enteredDanceObject = applyCommand(objectDanceState, { type: 'move', playerId: 'P1', to: { x: 2, y: 3 } });
    assert.equal(enteredDanceObject.ok, true, 'Dance Through can enter a destructible Object Square during transit.');
    if (enteredDanceObject.ok) {
      assert.equal(applyCommand(enteredDanceObject.state, { type: 'end-dance', playerId: 'P1' }).ok, false, 'Dance Through cannot end while Shinobi overlaps an Object.');
      const enteredDanceWall = applyCommand(enteredDanceObject.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } });
      assert.equal(enteredDanceWall.ok, true, 'Dance Through can pass directly from an Object through a Wall Object.');
      if (enteredDanceWall.ok) {
        assert.equal(applyCommand(enteredDanceWall.state, { type: 'end-dance', playerId: 'P1' }).ok, false, 'Dance Through cannot end while Shinobi overlaps a Wall Object.');
        const exitedDanceWall = applyCommand(enteredDanceWall.state, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
        assert.equal(exitedDanceWall.ok, true, 'Dance Through can leave a Wall Object and finish on an unoccupied Square.');
        if (exitedDanceWall.ok) {
          assert.equal(exitedDanceWall.state.phase, 'active');
          assert.deepEqual(exitedDanceWall.state.players.P1.position, { x: 4, y: 3 });
        }
      }
    }
    const replicaDanceState = structuredClone(danceCombat.state);
    replicaDanceState.players.P1.position = { x: 1, y: 4 };
    replicaDanceState.players.P2.position = { x: 8, y: 7 };
    replicaDanceState.elevations = {};
    replicaDanceState.objects = [{ id: 'dance-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 2, y: 4 } }];
    const enteredDanceReplica = applyCommand(replicaDanceState, { type: 'move', playerId: 'P1', to: { x: 2, y: 4 } });
    assert.equal(enteredDanceReplica.ok, true, "Dance Through can pass through Spectre's replica.");
    if (enteredDanceReplica.ok) {
      const exitedDanceReplica = applyCommand(enteredDanceReplica.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 4 } });
      assert.equal(exitedDanceReplica.ok, true, "Dance Through can leave Spectre's replica without destroying it.");
      if (exitedDanceReplica.ok) assert.equal(exitedDanceReplica.state.objects.some((object) => object.id === 'dance-replica'), true);
    }
    const enteredEnemy = applyCommand(danceCombat.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 1 } });
    assert.equal(enteredEnemy.ok, true);
    if (enteredEnemy.ok) {
      assert.equal(enteredEnemy.state.players.P2.hp, 22);
      assert.equal(enteredEnemy.state.danceThrough?.stepsRemaining, 2);
      const illegalStop = applyCommand(enteredEnemy.state, { type: 'end-dance', playerId: 'P1' });
      assert.equal(illegalStop.ok, false);
      const leftEnemy = applyCommand(enteredEnemy.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 2 } });
      assert.equal(leftEnemy.ok, true);
      if (leftEnemy.ok) {
        assert.equal(leftEnemy.state.players.P2.hp, 22);
        assert.equal(leftEnemy.state.players.P2.pinnedStacks, 1);
        assert.equal(leftEnemy.state.players.P1.movedThisTurn, false);
        const illegalFinalOverlap = applyCommand(leftEnemy.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 1 } });
        assert.equal(illegalFinalOverlap.ok, false);
        const finalStep = applyCommand(leftEnemy.state, { type: 'move', playerId: 'P1', to: { x: 1, y: 2 } });
        assert.equal(finalStep.ok, true);
        if (finalStep.ok) assert.equal(finalStep.state.phase, 'active');
      }
    }
  }
}

let disarmChoiceState = createInitialState();
disarmChoiceState.players.P2.pinnedStacks = 0;
disarmChoiceState.players.P1.position = { x: 2, y: 1 };
disarmChoiceState.players.P2.position = { x: 3, y: 1 };
disarmChoiceState.players.P2.hand = [
  { instanceId: 'forced-attack', cardId: 'attack-3' },
  { instanceId: 'kept-defense', cardId: 'defend-1' },
];
const disarmCard = ensureCardInHand(disarmChoiceState, 'P1', 'force-disarm');
const disarmAttack = applyCommand(disarmChoiceState, { type: 'attack', playerId: 'P1', cardInstanceId: disarmCard.instanceId, targetId: 'P2' });
assert.equal(disarmAttack.ok, true);
if (disarmAttack.ok) {
  const disarmCombat = applyCommand(disarmAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(disarmCombat.ok, true);
  if (disarmCombat.ok) {
    assert.equal(disarmCombat.state.phase, 'choosing-force-disarm-discard');
    assert.equal(disarmCombat.state.players.P2.pinnedStacks, 0);
    const forcedDiscard = applyCommand(disarmCombat.state, { type: 'force-disarm-discard', playerId: 'P2', cardInstanceId: 'forced-attack' });
    assert.equal(forcedDiscard.ok, true);
    if (forcedDiscard.ok) assert.equal(forcedDiscard.state.players.P2.discard[0]?.instanceId, 'forced-attack');
  }
}

let disarmLossState = createInitialState();
disarmLossState.players.P2.pinnedStacks = 0;
disarmLossState.players.P1.position = { x: 2, y: 1 };
disarmLossState.players.P2.position = { x: 3, y: 1 };
disarmLossState.players.P2.hand = [
  { instanceId: 'disarm-defense', cardId: 'defend-1' },
  { instanceId: 'revealed-perk', cardId: 'echo-pulse' },
];
const losingDisarmCard = ensureCardInHand(disarmLossState, 'P1', 'force-disarm');
const losingDisarm = applyCommand(disarmLossState, { type: 'attack', playerId: 'P1', cardInstanceId: losingDisarmCard.instanceId, targetId: 'P2' });
assert.equal(losingDisarm.ok, true);
if (losingDisarm.ok) {
  const defendedDisarm = applyCommand(losingDisarm.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'disarm-defense' });
  assert.equal(defendedDisarm.ok, true);
if (defendedDisarm.ok) {
    assert.equal(defendedDisarm.state.players.P2.hp, 24);
    assert.equal(defendedDisarm.state.players.P2.pinnedStacks, 0);
    assert.equal(defendedDisarm.state.players.P2.hand[0]?.revealedToOpponent, true);
    assert.equal(defendedDisarm.state.players.P2.hand.at(-1)?.cardId, 'exhaust');
    assert.equal(defendedDisarm.state.players.P2.hand.at(-1)?.revealedToOpponent, true);
    assert.equal(defendedDisarm.state.phase, 'active');
  }
}

let cutWinState = createInitialState();
cutWinState.players.P2.pinnedStacks = 0;
cutWinState.players.P1.position = { x: 2, y: 1 };
cutWinState.players.P2.position = { x: 3, y: 1 };
const cutCard = ensureCardInHand(cutWinState, 'P1', 'cut-them-legs');
const cutAttack = applyCommand(cutWinState, { type: 'attack', playerId: 'P1', cardInstanceId: cutCard.instanceId, targetId: 'P2' });
assert.equal(cutAttack.ok, true);
if (cutAttack.ok) {
  const cutCombat = applyCommand(cutAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(cutCombat.ok, true);
  if (cutCombat.ok) {
    assert.equal(cutCombat.state.players.P2.hp, 21);
    assert.equal(cutCombat.state.players.P2.pinnedStacks, 1);
    assert.equal(cutCombat.state.players.P1.hand.some((card) => card.instanceId === cutCard.instanceId), true);
    assert.equal(cutCombat.state.players.P1.actionsRemaining, 1);
  }
}

let cutLossState = createInitialState();
cutLossState.players.P2.pinnedStacks = 0;
cutLossState.players.P1.position = { x: 2, y: 1 };
cutLossState.players.P2.position = { x: 3, y: 1 };
cutLossState.players.P2.hand = [{ instanceId: 'cut-defense', cardId: 'defend-1' }];
const losingCutCard = ensureCardInHand(cutLossState, 'P1', 'cut-them-legs');
const losingCut = applyCommand(cutLossState, { type: 'attack', playerId: 'P1', cardInstanceId: losingCutCard.instanceId, targetId: 'P2' });
assert.equal(losingCut.ok, true);
if (losingCut.ok && losingCut.state.pendingAttack) {
  losingCut.state.pendingAttack.attackValue = 1;
  const cutDefended = applyCommand(losingCut.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'cut-defense' });
  assert.equal(cutDefended.ok, true);
  if (cutDefended.ok) {
    assert.equal(cutDefended.state.players.P2.hp, 24);
    assert.equal(cutDefended.state.players.P2.pinnedStacks, 1);
    assert.equal(cutDefended.state.players.P1.hand.some((card) => card.instanceId === losingCutCard.instanceId), false);
    assert.equal(cutDefended.state.players.P1.discard.some((card) => card.instanceId === losingCutCard.instanceId), true);
  }
}

let helloLossState = createInitialState();
helloLossState.players.P1.position = { x: 2, y: 1 };
helloLossState.players.P2.position = { x: 3, y: 1 };
helloLossState.players.P2.pinnedStacks = 2;
helloLossState.players.P2.hand = [{ instanceId: 'hello-defense', cardId: 'defend-1' }];
const helloCard = ensureCardInHand(helloLossState, 'P1', 'hello-there');
const helloAttack = applyCommand(helloLossState, { type: 'attack', playerId: 'P1', cardInstanceId: helloCard.instanceId, targetId: 'P2' });
assert.equal(helloAttack.ok, true);
if (helloAttack.ok) {
  const helloDefended = applyCommand(helloAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'hello-defense' });
  assert.equal(helloDefended.ok, true);
  if (helloDefended.ok) {
    assert.equal(helloDefended.state.players.P2.hp, 20);
    assert.equal(helloDefended.state.players.P2.pinnedStacks, 2);
    assert.equal(helloDefended.state.players.P2.hand.filter((card) => card.cardId === 'headache').length, 1);
    assert.equal(helloDefended.state.players.P2.hand.find((card) => card.cardId === 'headache')?.revealedToOpponent, true);
  }
}

let helloNoPinnedState = createInitialState();
helloNoPinnedState.players.P2.pinnedStacks = 0;
helloNoPinnedState.players.P1.position = { x: 2, y: 1 };
helloNoPinnedState.players.P2.position = { x: 3, y: 1 };
const plainHelloCard = ensureCardInHand(helloNoPinnedState, 'P1', 'hello-there');
const plainHello = applyCommand(helloNoPinnedState, { type: 'attack', playerId: 'P1', cardInstanceId: plainHelloCard.instanceId, targetId: 'P2' });
assert.equal(plainHello.ok, true);
if (plainHello.ok) {
  const plainHelloCombat = applyCommand(plainHello.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(plainHelloCombat.ok, true);
  if (plainHelloCombat.ok) {
    assert.equal(plainHelloCombat.state.players.P2.hp, 23);
    assert.equal(plainHelloCombat.state.players.P2.hand.filter((card) => card.cardId === 'headache').length, 1);
  }
}

let blockState = createInitialState();
blockState.players.P2.pinnedStacks = 0;
blockState.activePlayerId = 'P2';
blockState.players.P1.position = { x: 2, y: 1 };
blockState.players.P2.position = { x: 3, y: 1 };
const blockCard = ensureCardInHand(blockState, 'P1', 'block');
blockState.players.P1.hand = [blockCard];
blockState.players.P2.hand = [{ instanceId: 'blocked-cut', cardId: 'cut-them-legs' }];
const blockedAttack = applyCommand(blockState, { type: 'attack', playerId: 'P2', cardInstanceId: 'blocked-cut', targetId: 'P1' });
assert.equal(blockedAttack.ok, true);
if (blockedAttack.ok) {
  const blockCombat = applyCommand(blockedAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: blockCard.instanceId });
  assert.equal(blockCombat.ok, true);
if (blockCombat.ok) {
    assert.equal(blockCombat.state.players.P1.hp, 19);
    assert.equal(blockCombat.state.players.P1.pinnedStacks, 0);
    assert.equal(blockCombat.state.players.P2.hp, 24);
    assert.equal(blockCombat.state.players.P2.pinnedStacks, 1);
    assert.equal(blockCombat.state.players.P2.hand.some((card) => card.instanceId === 'blocked-cut'), false);
    assert.equal(blockCombat.state.players.P2.discard.some((card) => card.instanceId === 'blocked-cut'), true);
    assert.equal(blockCombat.state.phase, 'active');
  }
}

let lethalFlurryState = createInitialState();
lethalFlurryState.activePlayerId = 'P2';
lethalFlurryState.players.P1.position = { x: 2, y: 1 };
lethalFlurryState.players.P2.position = { x: 3, y: 1 };
lethalFlurryState.players.P2.hp = 1;
lethalFlurryState.players.P2.hand = [{ instanceId: 'lethal-flurry-attack', cardId: 'attack-3' }];
const lethalFlurryCard = ensureCardInHand(lethalFlurryState, 'P1', 'flurry-defensive-strikes');
lethalFlurryState.players.P1.hand = [lethalFlurryCard];
const lethalFlurryAttack = applyCommand(lethalFlurryState, { type: 'attack', playerId: 'P2', cardInstanceId: 'lethal-flurry-attack', targetId: 'P1' });
assert.equal(lethalFlurryAttack.ok, true);
if (lethalFlurryAttack.ok) {
  const lethalFlurry = applyCommand(lethalFlurryAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: lethalFlurryCard.instanceId });
  assert.equal(lethalFlurry.ok, true);
  if (lethalFlurry.ok) {
    assert.equal(lethalFlurry.state.players.P2.hp, 0);
    assert.equal(lethalFlurry.state.players.P1.hp, 20);
    assert.equal(lethalFlurry.state.winner, 'P1');
    assert.equal(lethalFlurry.state.players.P1.matchStats?.defensiveRetaliationDamage, 1, 'Defend-card retaliation is tracked separately.');
    assert.equal(lethalFlurry.state.players.P1.matchStats?.totalDamage, 1, 'Defensive retaliation contributes to Total Damage.');
  }
}

let rangedFlurryState = createInitialState();
rangedFlurryState.activePlayerId = 'P2';
rangedFlurryState.players.P1.position = { x: 2, y: 1 };
rangedFlurryState.players.P2.position = { x: 4, y: 1 };
rangedFlurryState.players.P2.attackRange = 2;
rangedFlurryState.players.P2.hand = [{ instanceId: 'ranged-flurry-attack', cardId: 'attack-3' }];
const rangedFlurryCard = ensureCardInHand(rangedFlurryState, 'P1', 'flurry-defensive-strikes');
rangedFlurryState.players.P1.hand = [rangedFlurryCard];
const rangedFlurryAttack = applyCommand(rangedFlurryState, { type: 'attack', playerId: 'P2', cardInstanceId: 'ranged-flurry-attack', targetId: 'P1' });
assert.equal(rangedFlurryAttack.ok, true);
if (rangedFlurryAttack.ok) {
  const rangedFlurry = applyCommand(rangedFlurryAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: rangedFlurryCard.instanceId });
  assert.equal(rangedFlurry.ok, true);
  if (rangedFlurry.ok) {
    assert.equal(rangedFlurry.state.players.P2.hp, 24, 'Flurry does not deal pre-combat damage to a non-adjacent Attacker.');
    assert.equal(rangedFlurry.state.phase, 'active', 'Flurry does not offer its optional payment when the Attacker has no Card left to discard.');
  }
}

let flurryChoiceState = createInitialState();
flurryChoiceState.activePlayerId = 'P2';
flurryChoiceState.players.P1.position = { x: 2, y: 1 };
flurryChoiceState.players.P2.position = { x: 3, y: 1 };
const flurryDefence = ensureCardInHand(flurryChoiceState, 'P1', 'flurry-defensive-strikes');
ensureCardInHand(flurryChoiceState, 'P1', 'double-jump');
flurryChoiceState.players.P2.hand = [
  { instanceId: 'flurry-attack', cardId: 'attack-3' },
  { instanceId: 'enemy-choice-1', cardId: 'attack-2' },
  { instanceId: 'enemy-choice-2', cardId: 'defend-1' },
  { instanceId: 'enemy-choice-3', cardId: 'echo-pulse' },
];
const flurryAttack = applyCommand(flurryChoiceState, { type: 'attack', playerId: 'P2', cardInstanceId: 'flurry-attack', targetId: 'P1' });
assert.equal(flurryAttack.ok, true);
if (flurryAttack.ok) {
  const flurryCombat = applyCommand(flurryAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: flurryDefence.instanceId });
  assert.equal(flurryCombat.ok, true);
  if (flurryCombat.ok) {
    assert.equal(flurryCombat.state.players.P2.hp, 24);
    assert.equal(flurryCombat.state.players.P1.hp, 20);
    assert.equal(flurryCombat.state.phase, 'flurry-offer');
    assert.equal(flurryCombat.state.combatReveal, null, 'Flurry choice precedes the combat window.');
    const declinedFlurry = applyCommand(structuredClone(flurryCombat.state), { type: 'flurry-decline', playerId: 'P1' });
    assert.equal(declinedFlurry.ok, true);
    if (declinedFlurry.ok) {
      assert.equal(declinedFlurry.state.players.P2.hp, 23);
      assert.equal(declinedFlurry.state.players.P1.hp, 18);
      assert.ok(declinedFlurry.state.combatReveal, 'Declining Flurry resumes combat and opens its summary.');
    }
    const paidFlurry = applyCommand(flurryCombat.state, { type: 'flurry-pay', playerId: 'P1', cardInstanceId: '' });
    assert.equal(paidFlurry.ok, true);
    if (paidFlurry.ok) {
      assert.equal(paidFlurry.state.players.P1.hp, 17);
      assert.ok(paidFlurry.state.combatReveal, 'Paying Flurry opens the combat window before the forced discard.');
      assert.equal(paidFlurry.state.players.P2.hand.length, 3, 'The Attacker keeps their Hand while the combat window is open.');
      const firstAck = applyCommand(paidFlurry.state, { type: 'ack-combat', playerId: 'P1' });
      assert.equal(firstAck.ok, true);
      if (firstAck.ok) {
        assert.ok(firstAck.state.combatReveal, 'The window remains open until both combatants acknowledge it.');
        const secondAck = applyCommand(firstAck.state, { type: 'ack-combat', playerId: 'P2' });
        assert.equal(secondAck.ok, true);
        if (secondAck.ok) {
          assert.equal(secondAck.state.combatReveal, null);
          assert.equal(secondAck.state.phase, 'choosing-flurry-enemy-discard', 'The forced discard begins after the combat window closes.');
          const firstEnemyDiscard = applyCommand(secondAck.state, { type: 'flurry-enemy-discard', playerId: 'P2', cardInstanceId: 'enemy-choice-1' });
          assert.equal(firstEnemyDiscard.ok, true);
          if (firstEnemyDiscard.ok) {
            assert.equal(firstEnemyDiscard.state.players.P2.hand.length, 2);
            assert.equal(firstEnemyDiscard.state.players.P2.hp, 23);
            assert.equal(firstEnemyDiscard.state.players.P1.hp, 17);
            assert.equal(firstEnemyDiscard.state.phase, 'active');
            assert.equal(firstEnemyDiscard.state.flurry, null);
            assert.equal(firstEnemyDiscard.state.pendingAttack, null);
          }
        }
      }
    }
  }
}

for (const cancelledBy of ['feint', 'blessed-might'] as const) {
  const cancelledFlurryState = createInitialState();
  cancelledFlurryState.activePlayerId = 'P2';
  cancelledFlurryState.players.P1.position = { x: 2, y: 1 };
  cancelledFlurryState.players.P2.position = { x: 3, y: 1 };
  cancelledFlurryState.players.P2.hand = [
    { instanceId: `cancel-flurry-${cancelledBy}`, cardId: cancelledBy },
    { instanceId: `remaining-flurry-${cancelledBy}`, cardId: 'attack-2' },
  ];
  const cancelledFlurryCard = ensureCardInHand(cancelledFlurryState, 'P1', 'flurry-defensive-strikes');
  const attack = applyCommand(cancelledFlurryState, { type: 'attack', playerId: 'P2', cardInstanceId: `cancel-flurry-${cancelledBy}`, targetId: 'P1' });
  assert.equal(attack.ok, true);
  if (attack.ok) {
    const defense = applyCommand(attack.state, { type: 'defend', playerId: 'P1', cardInstanceId: cancelledFlurryCard.instanceId });
    assert.equal(defense.ok, true);
    if (defense.ok) {
      assert.notEqual(defense.state.phase, 'flurry-offer', `${cancelledBy} suppresses Flurry's optional choice.`);
      assert.equal(defense.state.flurry, null);
      assert.equal(defense.state.players.P2.hp, 23, 'Flurry still deals its earlier pre-combat damage.');
    }
  }
}

let calmPinnedState = createInitialState();
calmPinnedState.activePlayerId = 'P2';
calmPinnedState.players.P1.position = { x: 2, y: 1 };
calmPinnedState.players.P2.position = { x: 3, y: 1 };
calmPinnedState.players.P1.lightsaberBuff = true;
calmPinnedState.players.P1.pinnedStacks = 2;
calmPinnedState.players.P2.pinnedStacks = 2;
calmPinnedState.players.P2.hand = [{ instanceId: 'calm-attack', cardId: 'cut-them-legs' }];
ensureCardInHand(calmPinnedState, 'P1', 'calmness');
const calmCard = calmPinnedState.players.P1.hand.find((card) => card.cardId === 'calmness')!;
const calmAttack = applyCommand(calmPinnedState, { type: 'attack', playerId: 'P2', cardInstanceId: 'calm-attack', targetId: 'P1' });
assert.equal(calmAttack.ok, true);
if (calmAttack.ok) {
  const calmCombat = applyCommand(calmAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: calmCard.instanceId });
  assert.equal(calmCombat.ok, true);
  if (calmCombat.ok) {
    const calmResolved = JSON.parse(calmCombat.state.combatReveal?.deferredAfterCombatState ?? JSON.stringify(calmCombat.state));
    assert.equal(calmResolved.players.P1.hp, 20);
    assert.equal(calmResolved.players.P1.lightsaberBuff, true, 'Calmness keeps positive effects.');
    assert.equal(calmResolved.players.P1.pinnedStacks, 3, 'Calmness keeps existing -MOV stacks and allows Cut Them Legs to add another.');
    assert.equal(calmResolved.players.P2.pinnedStacks, 2);
    calmResolved.players.P2.hand.push({ instanceId: 'next-combat-attack', cardId: 'light-the-saber' });
    const nextAttack = applyCommand(calmResolved, { type: 'attack', playerId: 'P2', cardInstanceId: 'next-combat-attack', targetId: 'P1' });
    assert.equal(nextAttack.ok, true);
    if (nextAttack.ok) {
      const nextCombat = applyCommand(nextAttack.state, { type: 'pass-defense', playerId: 'P1' });
      assert.equal(nextCombat.ok, true);
      if (nextCombat.ok) assert.equal(JSON.parse(nextCombat.state.combatReveal?.deferredAfterCombatState ?? JSON.stringify(nextCombat.state)).players.P1.pinnedStacks, 4);
    }
  }
}

let calmUnpinnedState = createInitialState();
calmUnpinnedState.players.P2.pinnedStacks = 0;
calmUnpinnedState.activePlayerId = 'P2';
calmUnpinnedState.players.P1.position = { x: 2, y: 1 };
calmUnpinnedState.players.P2.position = { x: 3, y: 1 };
calmUnpinnedState.players.P2.hand = [{ instanceId: 'uncalm-attack', cardId: 'attack-3' }];
ensureCardInHand(calmUnpinnedState, 'P1', 'calmness');
const unpinnedCalmCard = calmUnpinnedState.players.P1.hand.find((card) => card.cardId === 'calmness')!;
const unpinnedCalmAttack = applyCommand(calmUnpinnedState, { type: 'attack', playerId: 'P2', cardInstanceId: 'uncalm-attack', targetId: 'P1' });
assert.equal(unpinnedCalmAttack.ok, true);
if (unpinnedCalmAttack.ok) {
  const unpinnedCalmCombat = applyCommand(unpinnedCalmAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: unpinnedCalmCard.instanceId });
  assert.equal(unpinnedCalmCombat.ok, true);
  if (unpinnedCalmCombat.ok) {
    assert.equal(unpinnedCalmCombat.state.players.P1.hp, 18, 'Calmness has 1 DEF without its conditional effect.');
    assert.equal(unpinnedCalmCombat.state.players.P2.pinnedStacks, 0);
  }
}

let calmHelloState = createInitialState();
calmHelloState.activePlayerId = 'P2';
calmHelloState.players.P1.position = { x: 2, y: 1 };
calmHelloState.players.P2.position = { x: 3, y: 1 };
calmHelloState.players.P1.pinnedStacks = 2;
calmHelloState.players.P2.pinnedStacks = 1;
calmHelloState.players.P2.hand = [{ instanceId: 'calm-hello', cardId: 'hello-there' }];
ensureCardInHand(calmHelloState, 'P1', 'calmness');
const helloCalmCard = calmHelloState.players.P1.hand.find((card) => card.cardId === 'calmness')!;
const calmHelloAttack = applyCommand(calmHelloState, { type: 'attack', playerId: 'P2', cardInstanceId: 'calm-hello', targetId: 'P1' });
assert.equal(calmHelloAttack.ok, true);
if (calmHelloAttack.ok) {
  const calmHelloCombat = applyCommand(calmHelloAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: helloCalmCard.instanceId });
  assert.equal(calmHelloCombat.ok, true);
  if (calmHelloCombat.ok) {
    const calmHelloResolved = JSON.parse(calmHelloCombat.state.combatReveal?.deferredAfterCombatState ?? JSON.stringify(calmHelloCombat.state));
    assert.equal(calmHelloResolved.players.P1.hp, 20);
    assert.equal(calmHelloResolved.players.P1.pinnedStacks, 2);
    assert.equal(calmHelloResolved.players.P2.pinnedStacks, 1);
    assert.equal(calmHelloResolved.players.P1.hand.some((card: { cardId: string }) => card.cardId === 'headache'), true, 'Calmness negates Damage without preventing Hello There from applying Headache.');
  }
}

let notShinobiState = createInitialState();
notShinobiState.activePlayerId = 'P2';
notShinobiState.players.P1.position = { x: 2, y: 1 };
notShinobiState.players.P2.position = { x: 3, y: 1 };
notShinobiState.players.P1.pinnedStacks = 2;
notShinobiState.players.P1.lightsaberBuff = false;
notShinobiState.players.P2.hand = [{ instanceId: 'not-shinobi-attack', cardId: 'cut-them-legs' }];
ensureCardInHand(notShinobiState, 'P1', 'not-a-shinobi');
const notShinobiCard = notShinobiState.players.P1.hand.find((card) => card.cardId === 'not-a-shinobi')!;
const notShinobiAttack = applyCommand(notShinobiState, { type: 'attack', playerId: 'P2', cardInstanceId: 'not-shinobi-attack', targetId: 'P1' });
assert.equal(notShinobiAttack.ok, true);
if (notShinobiAttack.ok) {
  const notShinobiCombat = applyCommand(notShinobiAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: notShinobiCard.instanceId });
  assert.equal(notShinobiCombat.ok, true);
  if (notShinobiCombat.ok) {
    assert.equal(notShinobiCombat.state.players.P1.pinnedStacks, 0, 'The cleanse and combat immunity must leave Shinobi without debuffs.');
    assert.equal(notShinobiCombat.state.players.P1.lightsaberBuff, false, 'The simplified Defence card no longer applies Lightsaber.');
    notShinobiCombat.state.players.P2.hand.push({ instanceId: 'later-debuff-attack', cardId: 'light-the-saber' });
    const laterAttack = applyCommand(notShinobiCombat.state, { type: 'attack', playerId: 'P2', cardInstanceId: 'later-debuff-attack', targetId: 'P1' });
    assert.equal(laterAttack.ok, true);
    if (laterAttack.ok) {
      const laterCombat = applyCommand(laterAttack.state, { type: 'pass-defense', playerId: 'P1' });
      assert.equal(laterCombat.ok, true);
      if (laterCombat.ok) assert.equal(laterCombat.state.players.P1.pinnedStacks, 1, 'Debuff immunity must expire after the original combat.');
    }
  }
}

let doubleJumpState = createInitialState();
doubleJumpState.activePlayerId = 'P2';
doubleJumpState.players.P1.position = { x: 2, y: 1 };
doubleJumpState.players.P2.position = { x: 3, y: 1 };
doubleJumpState.players.P2.pinnedStacks = 2;
doubleJumpState.players.P2.hand = [{ instanceId: 'double-jump-attack', cardId: 'attack-3' }];
const doubleJumpCard = ensureCardInHand(doubleJumpState, 'P1', 'double-jump');

const pinnedCardState = createInitialState();
pinnedCardState.players.P1.hand = [];
pinnedCardState.players.P2.hand = [];
pinnedCardState.players.P1.pinnedStacks = 0;
applyPinned(pinnedCardState.players.P1, 3);
assert.equal(pinnedCardState.players.P1.hand.filter((card) => card.cardId === 'pinned').length, 3);
assert.equal(effectiveMoveRange(pinnedCardState.players.P1), 0);
const pinnedCardTurnEnd = applyCommand(pinnedCardState, { type: 'end-turn', playerId: 'P1' });
assert.equal(pinnedCardTurnEnd.ok, true);
if (pinnedCardTurnEnd.ok) {
  assert.equal(pinnedCardTurnEnd.state.players.P1.hand.filter((card) => card.cardId === 'pinned').length, 3, 'New Pinned Cards cannot be removed at the end of the turn in which they were obtained.');
  assert.equal(pinnedCardTurnEnd.state.players.P1.discard.some((card) => card.cardId === 'pinned'), false);
  const pinnedOpponentTurnEnd = applyCommand(pinnedCardTurnEnd.state, { type: 'end-turn', playerId: 'P2' });
  assert.equal(pinnedOpponentTurnEnd.ok, true);
  if (pinnedOpponentTurnEnd.ok) {
    const pinnedNextTurnEnd = applyCommand(pinnedOpponentTurnEnd.state, { type: 'end-turn', playerId: 'P1' });
    assert.equal(pinnedNextTurnEnd.ok, true);
    if (pinnedNextTurnEnd.ok) assert.equal(pinnedNextTurnEnd.state.players.P1.hand.filter((card) => card.cardId === 'pinned').length, 2, 'One eligible Pinned Card is Removed at the end of the holder\'s next turn.');
  }
}

const pinnedOverstackState = createInitialState();
pinnedOverstackState.players.P1.hand = [];
pinnedOverstackState.players.P1.pinnedStacks = 0;
const pinnedHpBeforeOverstack = pinnedOverstackState.players.P1.hp;
applyPinned(pinnedOverstackState.players.P1, 7, pinnedOverstackState, 'P2');
assert.equal(forcedStatusCount(pinnedOverstackState.players.P1, 'pinned'), 5, 'Forced Pinned copies are capped at five across the Player card collection.');
assert.equal(pinnedOverstackState.players.P1.hp, pinnedHpBeforeOverstack - 2, 'Each Pinned copy attempted above five becomes 1 Damage.');
const pinnedOverstackEnd = applyCommand(pinnedOverstackState, { type: 'end-turn', playerId: 'P1' });
assert.equal(pinnedOverstackEnd.ok, true);
if (pinnedOverstackEnd.ok) {
  assert.notEqual(pinnedOverstackEnd.state.phase, 'finished', 'The capped five-Card Status Hand satisfies the hand limit.');
}

const forcedStatusCapState = createInitialState();
const forcedStatusTarget = forcedStatusCapState.players.P2;
forcedStatusTarget.hand = [
  { instanceId: 'headache-cap-hand-1', cardId: 'headache' },
  { instanceId: 'headache-cap-hand-2', cardId: 'headache' },
];
forcedStatusTarget.deck = [{ instanceId: 'headache-cap-deck', cardId: 'headache' }];
forcedStatusTarget.discard = [{ instanceId: 'headache-cap-discard', cardId: 'headache' }];
const forcedStatusHp = forcedStatusTarget.hp;
assert.equal(addForcedStatusCard(forcedStatusCapState, forcedStatusTarget, 'headache', 'hand', 'P1', 'perk', true), true);
assert.equal(forcedStatusCount(forcedStatusTarget, 'headache'), 5, 'The fifth forced copy is added across Hand, Deck, and Discard combined.');
assert.equal(addForcedStatusCard(forcedStatusCapState, forcedStatusTarget, 'headache', 'discard', 'P1', 'perk', true), false);
assert.equal(addForcedStatusCard(forcedStatusCapState, forcedStatusTarget, 'headache', 'deck', 'P1', 'perk', false), false);
assert.equal(forcedStatusCount(forcedStatusTarget, 'headache'), 5, 'Excess forced copies never enter any card pile.');
assert.equal(forcedStatusTarget.hp, forcedStatusHp - 2, 'Every attempted copy above the fifth deals 1 Damage instead.');

const headacheState = createInitialState();
headacheState.players.P1.hand = [{ instanceId: 'headache-test', cardId: 'headache', revealedToOpponent: true }];
const discardableHeadacheState = structuredClone(headacheState);
discardableHeadacheState.players.P1.freeMoveUsed = true;
const choseHeadacheDash = applyCommand(discardableHeadacheState, { type: 'dash', playerId: 'P1' });
assert.equal(choseHeadacheDash.ok, false, 'Dash is unavailable when the Hand contains no eligible payment Card.');
const removedHeadache = applyCommand(headacheState, { type: 'remove-status', playerId: 'P1', cardInstanceId: 'headache-test' });
assert.equal(removedHeadache.ok, true);
if (removedHeadache.ok) {
  assert.equal(removedHeadache.state.players.P1.actionsRemaining, 1);
  assert.equal(removedHeadache.state.players.P1.hand.some((card) => card.cardId === 'headache'), false);
  assert.equal(removedHeadache.state.players.P1.discard.some((card) => card.cardId === 'headache'), false, 'Removed Headache must not enter the Discard pile.');
}
const doubleJumpAttack = applyCommand(doubleJumpState, { type: 'attack', playerId: 'P2', cardInstanceId: 'double-jump-attack', targetId: 'P1' });
assert.equal(doubleJumpAttack.ok, true);
if (doubleJumpAttack.ok) {
  const doubleJumpCombat = applyCommand(doubleJumpAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: doubleJumpCard.instanceId });
  assert.equal(doubleJumpCombat.ok, true);
  if (doubleJumpCombat.ok) {
    assert.equal(doubleJumpCombat.state.players.P1.hp, 20, 'Two attacker Pinned stacks must raise Double Jump to 4 Defence Value.');
    assert.equal(doubleJumpCombat.state.phase, 'double-jump');
    const objectJumpState = structuredClone(doubleJumpCombat.state);
    objectJumpState.players.P1.position = { x: 1, y: 4 };
    objectJumpState.players.P2.position = { x: 8, y: 7 };
    objectJumpState.elevations = {};
    objectJumpState.objects = [{ id: 'jump-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 4 } }];
    const jumpedThroughObject = applyCommand(objectJumpState, { type: 'move', playerId: 'P1', to: { x: 2, y: 4 } });
    assert.equal(jumpedThroughObject.ok, true, 'Double Jump can enter an Object Square during transit.');
    if (jumpedThroughObject.ok) {
      const exitedJumpObject = applyCommand(jumpedThroughObject.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 4 } });
      assert.equal(exitedJumpObject.ok, true, 'Double Jump can leave an Object and finish on an unoccupied Square.');
      if (exitedJumpObject.ok) assert.equal(exitedJumpObject.state.objects.some((object) => object.id === 'jump-box'), true, 'Double Jump transit does not destroy the Object.');
    }
    const replicaJumpState = structuredClone(doubleJumpCombat.state);
    replicaJumpState.players.P1.position = { x: 1, y: 5 };
    replicaJumpState.players.P2.position = { x: 8, y: 7 };
    replicaJumpState.elevations = {};
    replicaJumpState.objects = [{ id: 'jump-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 2, y: 5 } }];
    const jumpedThroughReplica = applyCommand(replicaJumpState, { type: 'move', playerId: 'P1', to: { x: 2, y: 5 } });
    assert.equal(jumpedThroughReplica.ok, true, "Double Jump can pass through Spectre's replica.");
    if (jumpedThroughReplica.ok) {
      const exitedJumpReplica = applyCommand(jumpedThroughReplica.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 5 } });
      assert.equal(exitedJumpReplica.ok, true, "Double Jump can leave Spectre's replica and complete movement.");
      if (exitedJumpReplica.ok) assert.equal(exitedJumpReplica.state.objects.some((object) => object.id === 'jump-replica'), true);
    }
    const jumpOntoEnemy = applyCommand(doubleJumpCombat.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 1 } });
    assert.equal(jumpOntoEnemy.ok, true);
    if (jumpOntoEnemy.ok) {
      assert.equal(jumpOntoEnemy.state.doubleJump?.stepsRemaining, 1);
      const illegalOccupiedFinish = applyCommand(jumpOntoEnemy.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 1 } });
      assert.equal(illegalOccupiedFinish.ok, false);
      const jumpAway = applyCommand(jumpOntoEnemy.state, { type: 'move', playerId: 'P1', to: { x: 4, y: 1 } });
      assert.equal(jumpAway.ok, true);
      if (jumpAway.ok) {
        assert.equal(jumpAway.state.players.P2.pinnedStacks, 3);
        assert.equal(jumpAway.state.players.P1.movedThisTurn, false);
        assert.equal(jumpAway.state.phase, 'active');
      }
    }
  }
}

let highgroundState = createInitialState();
highgroundState.players.P1.position = { x: 2, y: 1 };
highgroundState.players.P2.position = { x: 3, y: 1 };
const highgroundCard = ensureCardInHand(highgroundState, 'P1', 'higround-advantage');
highgroundState.players.P1.hand = highgroundState.players.P1.hand.filter((card) => card.instanceId !== highgroundCard.instanceId);
highgroundState.players.P1.spellEcho[2] = highgroundCard;
highgroundState.players.P1.hand.push({ instanceId: 'highground-return-attack', cardId: 'attack-2' });
const highgroundLevelThree = applyCommand(highgroundState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(highgroundLevelThree.ok, true);
if (highgroundLevelThree.ok) {
  assert.equal(highgroundLevelThree.state.players.P1.lightsaberBuff, true);
  assert.equal(highgroundLevelThree.state.players.P1.lightsaberStacks, 1);
  assert.equal(highgroundLevelThree.state.players.P1.highgroundAdvantageBuff, true);
  const highgroundAttack = applyCommand(highgroundLevelThree.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'highground-return-attack', targetId: 'P2' });
  assert.equal(highgroundAttack.ok, true);
  if (highgroundAttack.ok) {
    assert.equal(highgroundAttack.state.players.P1.highgroundAdvantageBuff, false, 'Highground status is consumed as soon as an Attack is used.');
    const highgroundCombat = applyCommand(highgroundAttack.state, { type: 'pass-defense', playerId: 'P2' });
    assert.equal(highgroundCombat.ok, true);
    if (highgroundCombat.ok) assert.equal(highgroundCombat.state.players.P1.hand.some((card) => card.instanceId === 'highground-return-attack'), true);
  }
}
const stackedLightsaberState = createInitialState();
stackedLightsaberState.players.P1.lightsaberBuff = true;
stackedLightsaberState.players.P1.lightsaberStacks = 1;
markCharacterMoved(stackedLightsaberState.players.P1, 'voluntary');
assert.equal(stackedLightsaberState.players.P1.lightsaberStacks, 0);
assert.equal(stackedLightsaberState.players.P1.lightsaberMovementProtection, true);
const protectedLightsaberEnd = applyCommand(stackedLightsaberState, { type: 'end-turn', playerId: 'P1' });
assert.equal(protectedLightsaberEnd.ok, true);
if (protectedLightsaberEnd.ok) assert.equal(protectedLightsaberEnd.state.players.P1.lightsaberBuff, true);

const echoAdvanceState = createInitialState();
echoAdvanceState.players.P1.spellEcho = [
  { instanceId: 'advance-one', cardId: 'higround-advantage' },
  { instanceId: 'advance-two', cardId: 'echo-pulse' },
  null,
];
const echoAdvanceEnd = applyCommand(echoAdvanceState, { type: 'end-turn', playerId: 'P1' });
assert.equal(echoAdvanceEnd.ok, true);
if (echoAdvanceEnd.ok) assert.deepEqual(echoAdvanceEnd.state.players.P1.spellEcho.map((card) => card?.instanceId ?? null), [null, 'advance-one', 'advance-two']);
const usedPerkEchoState = createInitialState();
usedPerkEchoState.players.P1.perkUsed = true;
usedPerkEchoState.players.P1.spellEcho = [{ instanceId: 'used-perk-one', cardId: 'higround-advantage' }, null, null];
const usedPerkEchoEnd = applyCommand(usedPerkEchoState, { type: 'end-turn', playerId: 'P1' });
assert.equal(usedPerkEchoEnd.ok, true);
if (usedPerkEchoEnd.ok) assert.deepEqual(usedPerkEchoEnd.state.players.P1.spellEcho.map((card) => card?.instanceId ?? null), ['used-perk-one', null, null]);
const fullEchoState = createInitialState();
fullEchoState.players.P1.spellEcho = [
  { instanceId: 'full-one', cardId: 'higround-advantage' },
  { instanceId: 'full-two', cardId: 'echo-pulse' },
  { instanceId: 'full-three', cardId: 'higround-advantage' },
];
const fullEchoEnd = applyCommand(fullEchoState, { type: 'end-turn', playerId: 'P1' });
assert.equal(fullEchoEnd.ok, true);
if (fullEchoEnd.ok) assert.deepEqual(fullEchoEnd.state.players.P1.spellEcho.map((card) => card?.instanceId), ['full-one', 'full-two', 'full-three']);

const forceThrowState = createInitialState();
forceThrowState.players.P1.position = { x: 2, y: 1 };
forceThrowState.players.P2.position = { x: 3, y: 1 };
forceThrowState.objects = [{ id: 'test-crate', name: 'Test Crate', hp: 3, maxHp: 3, position: { x: 4, y: 1 } }];
const forceThrowCard = ensureCardInHand(forceThrowState, 'P1', 'force-throw');
forceThrowState.players.P1.hand = forceThrowState.players.P1.hand.filter((card) => card.instanceId !== forceThrowCard.instanceId);
forceThrowState.players.P1.spellEcho[2] = forceThrowCard;
const forceThrowLevelThree = applyCommand(forceThrowState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(forceThrowLevelThree.ok, true);
if (forceThrowLevelThree.ok) {
  assert.equal(forceThrowLevelThree.state.phase, 'choosing-force-throw-target');
  const forceTarget = applyCommand(forceThrowLevelThree.state, { type: 'force-throw-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
  assert.equal(forceTarget.ok, true);
  if (forceTarget.ok) {
    const illegalPull = applyCommand(forceTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 2, y: 1 } });
    assert.equal(illegalPull.ok, false);
    const forcePush = applyCommand(forceTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 4, y: 1 } });
    assert.equal(forcePush.ok, true);
    if (forcePush.ok) {
      assert.equal(forcePush.state.players.P2.hp, 23, 'A Level 3 Force Throw target takes 1 Damage when colliding with anything.');
      assert.equal(forcePush.state.objects[0].hp, 3, 'Test Objects are indestructible.');
      assert.equal(forcePush.state.phase, 'active');
    }
  }
}
const forceEnemyCollision = createHotseatTestState(true, 'shinobi', 3);
forceEnemyCollision.objects = [];
forceEnemyCollision.players.P1.position = { x: 1, y: 1 };
forceEnemyCollision.players.P2.position = { x: 2, y: 1 };
forceEnemyCollision.players.P3.position = { x: 3, y: 1 };
forceEnemyCollision.phase = 'choosing-force-throw-target';
forceEnemyCollision.forceThrow = { casterId: 'P1', level: 3, distance: 3, targetRange: 4, targetKind: null, targetId: null, undo: null };
const forceEnemyTarget = applyCommand(forceEnemyCollision, { type: 'force-throw-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
assert.equal(forceEnemyTarget.ok, true);
if (forceEnemyTarget.ok) {
  const forceEnemyPush = applyCommand(forceEnemyTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 5, y: 1 } });
  assert.equal(forceEnemyPush.ok, true);
  if (forceEnemyPush.ok) {
    assert.equal(forceEnemyPush.state.players.P2.hp, 19, 'The pushed enemy takes 1 collision Damage.');
    assert.equal(forceEnemyPush.state.players.P3.hp, 19, 'The enemy Player struck by another enemy also takes 1 collision Damage.');
  }
}
const directForceState = createInitialState();
directForceState.players.P1.position = { x: 2, y: 0 };
directForceState.objects = [{ id: 'direct-force-object', name: 'Training Object', hp: 3, maxHp: 3, position: { x: 3, y: 0 } }];
const directForceCard = ensureCardInHand(directForceState, 'P1', 'force-throw');
const directForcePlay = applyCommand(directForceState, { type: 'play-perk', playerId: 'P1', cardInstanceId: directForceCard.instanceId, destination: 'direct' });
assert.equal(directForcePlay.ok, true);
if (directForcePlay.ok) {
  assert.equal(directForcePlay.state.players.P1.discard.some((card) => card.instanceId === directForceCard.instanceId), true);
  assert.equal(directForcePlay.state.phase, 'choosing-force-throw-target');
  assert.equal(directForcePlay.state.forceThrow?.targetRange, 4, 'Level 1 Force Throw has Range 4.');
  const cancelledForce = applyCommand(directForcePlay.state, { type: 'cancel-targeting', playerId: 'P1' });
  assert.equal(cancelledForce.ok, true);
  if (cancelledForce.ok) {
    assert.equal(cancelledForce.state.players.P1.hand.some((card) => card.instanceId === directForceCard.instanceId), true);
    assert.equal(cancelledForce.state.players.P1.actionsRemaining, 2);
    assert.equal(cancelledForce.state.players.P1.perkUsed, false);
  }
  const directTarget = applyCommand(directForcePlay.state, { type: 'force-throw-target', playerId: 'P1', targetKind: 'object', targetId: 'direct-force-object' });
  assert.equal(directTarget.ok, true);
  if (directTarget.ok) {
    const cancelledDirection = applyCommand(directTarget.state, { type: 'cancel-targeting', playerId: 'P1' });
    assert.equal(cancelledDirection.ok, true);
    if (cancelledDirection.ok) {
      assert.equal(cancelledDirection.state.phase, 'active');
      assert.equal(cancelledDirection.state.forceThrow, null);
      assert.equal(cancelledDirection.state.players.P1.hand.some((card) => card.instanceId === directForceCard.instanceId), true);
      assert.equal(cancelledDirection.state.players.P1.actionsRemaining, 2);
      assert.equal(cancelledDirection.state.players.P1.perkUsed, false);
    }
    const directPush = applyCommand(directTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 4, y: 1 } });
    assert.equal(directPush.ok, true);
    if (directPush.ok) assert.deepEqual(directPush.state.objects[0].position, { x: 6, y: 3 });
  }
}

const forceObjectPlayerCollisionState = createInitialState();
forceObjectPlayerCollisionState.phase = 'choosing-force-throw-target'; forceObjectPlayerCollisionState.activePlayerId = 'P1'; forceObjectPlayerCollisionState.objects = [{ id: 'force-player-projectile', name: 'Thrown Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 1 } }];
forceObjectPlayerCollisionState.players.P1.position = { x: 2, y: 1 }; forceObjectPlayerCollisionState.players.P2.position = { x: 5, y: 1 };
forceObjectPlayerCollisionState.forceThrow = { casterId: 'P1', level: 1, distance: 3, targetRange: 4, targetKind: null, targetId: null, undo: null };
const forceObjectPlayerTarget = applyCommand(forceObjectPlayerCollisionState, { type: 'force-throw-target', playerId: 'P1', targetKind: 'object', targetId: 'force-player-projectile' });
assert.equal(forceObjectPlayerTarget.ok, true);
if (forceObjectPlayerTarget.ok) {
  const forceObjectPlayerCollision = applyCommand(forceObjectPlayerTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 4, y: 1 } });
  assert.equal(forceObjectPlayerCollision.ok, true);
  if (forceObjectPlayerCollision.ok) {
    assert.equal(forceObjectPlayerCollision.state.objects.some((object) => object.id === 'force-player-projectile'), false, 'Force Throw instantly destroys an Object that collides with another Player.');
    assert.equal(forceObjectPlayerCollision.state.players.P1.matchStats?.objectsDestroyed, 1, 'The Force Throw collision destruction counts for the caster\'s Object statistics.');
    assert.equal(forceObjectPlayerCollision.state.objectPushAnimations.some((event) => event.objectId === 'force-player-projectile' && event.removeOnComplete), true, 'The destroyed thrown Object receives a removal animation.');
  }
}
const forcePullState = createInitialState();
forcePullState.players.P1.position = { x: 1, y: 0 };
forcePullState.players.P2.position = { x: 3, y: 2 };
const forcePullCard = ensureCardInHand(forcePullState, 'P1', 'force-pull');
const forcePullPlay = applyCommand(forcePullState, { type: 'play-perk', playerId: 'P1', cardInstanceId: forcePullCard.instanceId, destination: 'direct' });
assert.equal(forcePullPlay.ok, true);
if (forcePullPlay.ok) {
  assert.equal(forcePullPlay.state.phase, 'choosing-force-pull-target');
  assert.equal(forcePullPlay.state.forcePull?.targetRange, 3, 'Level 1 Force Pull has Range 3.');
  const pulled = applyCommand(forcePullPlay.state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
  assert.equal(pulled.ok, true);
  if (pulled.ok) {
    assert.deepEqual(pulled.state.players.P2.position, { x: 2, y: 1 });
    assert.equal(pulled.state.players.P2.hp, 24, 'Force Pull movement must not deal collision damage.');
  }
  const cancelledPull = applyCommand(forcePullPlay.state, { type: 'cancel-targeting', playerId: 'P1' });
  assert.equal(cancelledPull.ok, true);
  if (cancelledPull.ok) {
    assert.equal(cancelledPull.state.players.P1.hand.some((card) => card.instanceId === forcePullCard.instanceId), true);
    assert.equal(cancelledPull.state.players.P1.actionsRemaining, 2);
  }
}
assert.equal(cardDefinition({ instanceId: 'force-pull-description', cardId: 'force-pull' }).levelEffects?.[0].includes('Range 3'), true, 'Force Pull Level 1 description states Range 3.');
const forcePullRangeLimit = createInitialState();
forcePullRangeLimit.players.P1.position = { x: 1, y: 0 };
forcePullRangeLimit.players.P2.position = { x: 5, y: 0 };
const forcePullRangeLimitCard = ensureCardInHand(forcePullRangeLimit, 'P1', 'force-pull');
const forcePullRangeLimitPlay = applyCommand(forcePullRangeLimit, { type: 'play-perk', playerId: 'P1', cardInstanceId: forcePullRangeLimitCard.instanceId, destination: 'direct' });
assert.equal(forcePullRangeLimitPlay.ok, true);
if (forcePullRangeLimitPlay.ok) assert.equal(applyCommand(forcePullRangeLimitPlay.state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' }).ok, false, 'Level 1 Force Pull rejects targets at Range 4.');
const naturalObjectPullState = createInitialState();
naturalObjectPullState.players.P1.position = { x: 1, y: 1 };
naturalObjectPullState.players.P2.position = { x: 8, y: 7 };
naturalObjectPullState.objects = [{ id: 'natural-pull-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 2 } }];
const naturalObjectPullCard = ensureCardInHand(naturalObjectPullState, 'P1', 'force-pull');
const naturalObjectPullPlay = applyCommand(naturalObjectPullState, { type: 'play-perk', playerId: 'P1', cardInstanceId: naturalObjectPullCard.instanceId, destination: 'direct' });
assert.equal(naturalObjectPullPlay.ok, true);
if (naturalObjectPullPlay.ok) {
  const naturalObjectPull = applyCommand(naturalObjectPullPlay.state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'object', targetId: 'natural-pull-box' });
  assert.equal(naturalObjectPull.ok, true);
  if (naturalObjectPull.ok) assert.deepEqual(naturalObjectPull.state.objects[0].position, { x: 3, y: 2 }, 'Force Pull follows the natural line toward the caster instead of taking an equal-distance diagonal step.');
}
const elevatedReplicaPullState = createHotseatTestState(true, 'shinobi', 'spectre') as any;
elevatedReplicaPullState.phase = 'choosing-force-pull-target'; elevatedReplicaPullState.activePlayerId = 'P1';
elevatedReplicaPullState.players.P1.position = { x: 1, y: 1 }; elevatedReplicaPullState.players.P2.position = { x: 8, y: 7 };
elevatedReplicaPullState.objects = [
  { id: 'replica-support-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 5, y: 2 } },
  { id: 'elevated-pulled-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 5, y: 2 }, spectreOnBoxId: 'replica-support-box' },
];
elevatedReplicaPullState.forcePull = { casterId: 'P1', level: 1, distance: 1, targetRange: 4, undo: null };
const elevatedReplicaPull = applyGameCommand(elevatedReplicaPullState, { type: 'force-pull-target', playerId: 'P1', targetKind: 'object', targetId: 'elevated-pulled-replica' });
assert.equal(elevatedReplicaPull.ok, true, 'Force Pull can move a replica off its supporting Box.');
if (elevatedReplicaPull.ok) {
  const pulledReplica = elevatedReplicaPull.state.objects.find((object: any) => object.id === 'elevated-pulled-replica');
  assert.notDeepEqual(pulledReplica?.position, { x: 5, y: 2 }, 'The elevated replica changes Square when pulled.');
  assert.equal(pulledReplica?.spectreOnBoxId, null, 'A displaced replica clears its Box support and drops to floor height.');
}
const levelThreePullState = createInitialState();
levelThreePullState.players.P1.position = { x: 1, y: 0 };
levelThreePullState.players.P2.position = { x: 4, y: 3 };
levelThreePullState.objects = [];
const levelThreePullCard = ensureCardInHand(levelThreePullState, 'P1', 'force-pull');
levelThreePullState.players.P1.hand = levelThreePullState.players.P1.hand.filter((card) => card.instanceId !== levelThreePullCard.instanceId);
levelThreePullState.players.P1.spellEcho[2] = levelThreePullCard;
const levelThreePullPlay = applyCommand(levelThreePullState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(levelThreePullPlay.ok, true);
if (levelThreePullPlay.ok) {
  assert.equal(levelThreePullPlay.state.forcePull?.targetRange, 4, 'Higher-level Force Pull adds 1 Range to its Range 3 base.');
  const pulled = applyCommand(levelThreePullPlay.state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
  assert.equal(pulled.ok, true);
  if (pulled.ok) {
    assert.deepEqual(pulled.state.players.P2.position, { x: 2, y: 1 });
    assert.equal(pulled.state.players.P2.hand.filter((card) => card.cardId === 'pinned').length, 1);
  }
}
const panicHighgroundPullState = createInitialState();
panicHighgroundPullState.players.P1.position = { x: 1, y: 1 };
panicHighgroundPullState.players.P2.position = { x: 4, y: 1 };
panicHighgroundPullState.players.P2.hand.push({ instanceId: 'panic-pull-status', cardId: 'panic', revealedToOpponent: true });
panicHighgroundPullState.elevations = { D2: 1 };
panicHighgroundPullState.phase = 'choosing-force-pull-target';
panicHighgroundPullState.forcePull = { casterId: 'P1', level: 1, distance: 1, targetRange: 3, undo: null };
const panicPulledHp = panicHighgroundPullState.players.P2.hp;
const panicHighgroundPull = applyCommand(panicHighgroundPullState, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
assert.equal(panicHighgroundPull.ok, true, 'Panic does not prevent an enemy from pulling the affected character.');
if (panicHighgroundPull.ok) {
  assert.deepEqual(panicHighgroundPull.state.players.P2.position, { x: 3, y: 1 });
  assert.equal(panicHighgroundPull.state.players.P2.hp, panicPulledHp - 1, 'Pulling a character from High Ground to non-High Ground deals 1 falling Damage.');
  assert.equal(panicHighgroundPull.state.objectPushAnimations.some((event) => event.callout?.playerId === 'P2' && event.callout.text === 'Fall'), true, 'A damaging High Ground displacement emits a Fall callout for the displaced character.');
}
const panicHighgroundPushState = createInitialState();
panicHighgroundPushState.players.P1.position = { x: 1, y: 1 };
panicHighgroundPushState.players.P2.position = { x: 2, y: 1 };
panicHighgroundPushState.players.P2.hand.push({ instanceId: 'panic-push-status', cardId: 'panic', revealedToOpponent: true });
panicHighgroundPushState.objects = [];
panicHighgroundPushState.elevations = { B2: 1 };
panicHighgroundPushState.phase = 'choosing-force-throw-target';
panicHighgroundPushState.forceThrow = { casterId: 'P1', level: 3, distance: 3, targetRange: 4, targetKind: null, targetId: null, undo: null };
const panicPushedHp = panicHighgroundPushState.players.P2.hp;
const panicHighgroundPushTarget = applyCommand(panicHighgroundPushState, { type: 'force-throw-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
assert.equal(panicHighgroundPushTarget.ok, true);
if (panicHighgroundPushTarget.ok) {
  const panicHighgroundPush = applyCommand(panicHighgroundPushTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 5, y: 1 } });
  assert.equal(panicHighgroundPush.ok, true, 'Panic does not prevent an enemy from pushing the affected character.');
  if (panicHighgroundPush.ok) {
    assert.deepEqual(panicHighgroundPush.state.players.P2.position, { x: 5, y: 1 });
    assert.equal(panicHighgroundPush.state.players.P2.hp, panicPushedHp - 1, 'Pushing a character from High Ground to non-High Ground deals exactly 1 falling Damage.');
  }
}
const swiftformState = createInitialState();
swiftformState.players.P1.position = { x: 1, y: 0 };
swiftformState.players.P2.position = { x: 2, y: 1 };
const swiftformCard = ensureCardInHand(swiftformState, 'P1', 'swiftform');
swiftformState.players.P1.hand = swiftformState.players.P1.hand.filter((card) => card.instanceId !== swiftformCard.instanceId);
swiftformState.players.P1.spellEcho[2] = swiftformCard;
const swiftformPlay = applyCommand(swiftformState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(swiftformPlay.ok, true);
if (swiftformPlay.ok) {
  assert.equal(effectiveMoveRange(swiftformPlay.state.players.P1), 4);
  assert.equal(swiftformPlay.state.players.P1.swiftformCanPassEnemies, true, 'Swiftform remains active for its caster so clients can render its turn-long hologram state.');
  assert.equal(swiftformPlay.state.players.P1.freeMoveUsed, true, 'Swiftform forces Free Move + Draw before applying its movement bonus.');
  {
    const enteredEnemySquare = applyCommand(swiftformPlay.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 1 } });
    assert.equal(enteredEnemySquare.ok, true, 'Swiftform must allow Shinobi to enter an enemy-occupied square when movement remains.');
    if (!enteredEnemySquare.ok) throw new Error('Swiftform enemy-square entry failed.');
    assert.equal(enteredEnemySquare.state.players.P1.swiftformEnemyUnderfoot, 'P2');
    const illegalEndOnEnemy = applyCommand(enteredEnemySquare.state, { type: 'end-turn', playerId: 'P1' });
    assert.equal(illegalEndOnEnemy.ok, false, 'Shinobi cannot end the turn on an enemy-occupied square.');
    const passedEnemy = applyCommand(enteredEnemySquare.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 2 } });
    assert.equal(passedEnemy.ok, true);
    if (passedEnemy.ok) {
      assert.equal(passedEnemy.state.players.P2.hand.filter((card) => card.cardId === 'pinned').length, 1);
      const enteredSameEnemyAgain = applyCommand(passedEnemy.state, { type: 'move', playerId: 'P1', to: { x: 2, y: 1 } });
      assert.equal(enteredSameEnemyAgain.ok, true);
      if (!enteredSameEnemyAgain.ok) throw new Error('Second Swiftform pass entry failed.');
      const leftSameEnemyAgain = applyCommand(enteredSameEnemyAgain.state, { type: 'move', playerId: 'P1', to: { x: 1, y: 1 } });
      assert.equal(leftSameEnemyAgain.ok, true);
      if (!leftSameEnemyAgain.ok) throw new Error('Second Swiftform pass exit failed.');
      assert.equal(leftSameEnemyAgain.state.players.P2.hand.filter((card) => card.cardId === 'pinned').length, 1, 'Swiftform may apply Pinned only once per enemy per turn.');
      const swiftformEnd = applyCommand(leftSameEnemyAgain.state, { type: 'end-turn', playerId: 'P1' });
      assert.equal(swiftformEnd.ok, true);
      if (swiftformEnd.ok) {
        assert.equal(swiftformEnd.state.players.P1.lightsaberBuff, true, 'Swiftform level 3 must grant Lightsaber even after movement.');
        assert.equal(swiftformEnd.state.players.P1.swiftformCanPassEnemies, false, 'Swiftform and its hologram state expire when the caster finishes the turn.');
      }
    }
  }
}
const mindTricksState = createInitialState();
const mindTricksCard = ensureCardInHand(mindTricksState, 'P1', 'mind-tricks');
const mindTricksPlay = applyCommand(mindTricksState, { type: 'play-perk', playerId: 'P1', cardInstanceId: mindTricksCard.instanceId, destination: 'direct' });
assert.equal(mindTricksPlay.ok, true);
if (mindTricksPlay.ok) {
  const cancelledMindTricks = applyCommand(mindTricksPlay.state, { type: 'cancel-targeting', playerId: 'P1' });
  assert.equal(cancelledMindTricks.ok, true);
  if (cancelledMindTricks.ok) assert.equal(cancelledMindTricks.state.players.P1.hand.some((card) => card.instanceId === mindTricksCard.instanceId), true);
  const noDiscardMindTricks = applyCommand(mindTricksPlay.state, { type: 'mind-tricks-finish', playerId: 'P1' });
  assert.equal(noDiscardMindTricks.ok, true);
  if (noDiscardMindTricks.ok) assert.equal(noDiscardMindTricks.state.phase, 'active');
}
const mindTricksLevelTwo = createInitialState();
const mindLevelTwoCard = ensureCardInHand(mindTricksLevelTwo, 'P1', 'mind-tricks');
mindTricksLevelTwo.players.P1.hand = [];
mindTricksLevelTwo.players.P1.spellEcho[1] = mindLevelTwoCard;
const mindLevelTwoPlay = applyCommand(mindTricksLevelTwo, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(mindLevelTwoPlay.ok, true);
if (mindLevelTwoPlay.ok) {
  assert.equal(mindLevelTwoPlay.state.mindTricks?.maxDiscards, 1, 'Mind Tricks Level 2 retains the Level 1 one-Card reveal limit.');
  const finishMindLevelTwo = applyCommand(mindLevelTwoPlay.state, { type: 'mind-tricks-finish', playerId: 'P1' });
  assert.equal(finishMindLevelTwo.ok, true);
  if (finishMindLevelTwo.ok) assert.equal(finishMindLevelTwo.state.players.P2.deck.some((card) => card.cardId === 'headache'), true, 'Mind Tricks Level 2 shuffles Headache into the enemy Deck.');
}
const mindTricksLevelThree = createInitialState();
const mindLevelThreeCard = ensureCardInHand(mindTricksLevelThree, 'P1', 'mind-tricks');
mindTricksLevelThree.players.P1.hand = [{ instanceId: 'mind-payment-1', cardId: 'attack-2' }, { instanceId: 'mind-payment-2', cardId: 'attack-3' }];
mindTricksLevelThree.players.P1.spellEcho[2] = mindLevelThreeCard;
mindTricksLevelThree.players.P2.hand = [{ instanceId: 'mind-enemy-1', cardId: 'attack-2' }, { instanceId: 'mind-enemy-2', cardId: 'defend-1' }];
const mindLevelThreePlay = applyCommand(mindTricksLevelThree, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(mindLevelThreePlay.ok, true);
if (mindLevelThreePlay.ok) {
  assert.equal(mindLevelThreePlay.state.mindTricks?.maxDiscards, 2, 'Mind Tricks Level 3 may reveal up to two Cards.');
  const paidMind = applyCommand(mindLevelThreePlay.state, { type: 'mind-tricks-discard', playerId: 'P1', cardInstanceId: 'mind-payment-1' });
  assert.equal(paidMind.ok, true);
  if (paidMind.ok) {
    assert.equal(paidMind.state.players.P1.hand.some((card) => card.instanceId === 'mind-payment-1'), true, 'A card revealed for Mind Tricks must remain in Shinobi\'s Hand.');
    assert.equal(paidMind.state.players.P1.hand.find((card) => card.instanceId === 'mind-payment-1')?.revealedToOpponent, true);
    assert.equal(paidMind.state.players.P1.discard.some((card) => card.instanceId === 'mind-payment-1'), false);
    const tooLateToCancel = applyCommand(paidMind.state, { type: 'cancel-targeting', playerId: 'P1' });
    assert.equal(tooLateToCancel.ok, false);
    const finishMind = applyCommand(paidMind.state, { type: 'mind-tricks-finish', playerId: 'P1' });
    assert.equal(finishMind.ok, true);
    if (finishMind.ok) {
      assert.equal(finishMind.state.players.P2.deck.some((card) => card.cardId === 'headache'), true);
      const enemyDiscard = applyCommand(finishMind.state, { type: 'mind-tricks-enemy-discard', playerId: 'P2', cardInstanceId: 'mind-enemy-1' });
      assert.equal(enemyDiscard.ok, true);
      if (enemyDiscard.ok) assert.equal(enemyDiscard.state.phase, 'active');
    }
  }
}
const harmlessEdgeState = createInitialState();
harmlessEdgeState.players.P1.position = { x: 6, y: 1 };
harmlessEdgeState.players.P2.position = { x: 7, y: 1 };
harmlessEdgeState.objects = [];
harmlessEdgeState.phase = 'choosing-force-throw-target';
harmlessEdgeState.forceThrow = { casterId: 'P1', level: 3, distance: 3, targetRange: 2, targetKind: null, targetId: null, undo: null };
const edgeTarget = applyCommand(harmlessEdgeState, { type: 'force-throw-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
assert.equal(edgeTarget.ok, true);
if (edgeTarget.ok) {
  const edgePush = applyCommand(edgeTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 8, y: 1 } });
  assert.equal(edgePush.ok, true);
  if (edgePush.ok) { assert.equal(edgePush.state.players.P2.hp, 23, 'A pushed enemy takes 1 Damage when colliding with the board edge.'); assert.deepEqual(edgePush.state.players.P2.position, { x: 8, y: 1 }); }
}

const orkkCombat = createInitialState();
orkkCombat.players.P1.position = { x: 2, y: 1 };
orkkCombat.players.P2.position = { x: 3, y: 1 };
orkkCombat.players.P1.hand = [{ instanceId: 'orkk-test-attack', cardId: 'attack-3' }];
orkkCombat.players.P2.hand = [{ instanceId: 'orkk-test-defense', cardId: 'defend-1' }];
const attackOrkk = applyCommand(orkkCombat, { type: 'attack', playerId: 'P1', cardInstanceId: 'orkk-test-attack', targetId: 'P2' });
assert.equal(attackOrkk.ok, true);
if (attackOrkk.ok) {
  const defendOrkk = applyCommand(attackOrkk.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'orkk-test-defense' });
  assert.equal(defendOrkk.ok, true);
  if (defendOrkk.ok) {
    assert.equal(defendOrkk.state.players.P2.hp, 23, 'Equipped Shield adds +1 to Da Orkk Defend Cards.');
    assert.equal(defendOrkk.state.players.P2.rageStacks, 1, 'Damage received during an enemy turn continues to generate Rage.');
  }
}

const ragePerCombat = createInitialState();
ragePerCombat.players.P1.position = { x: 2, y: 1 };
ragePerCombat.players.P2.position = { x: 3, y: 1 };
ragePerCombat.players.P1.hand = [
  { instanceId: 'multi-damage-combat', cardId: 'hello-there' },
  { instanceId: 'second-combat', cardId: 'attack-2' },
];
ragePerCombat.players.P2.hand = [{ instanceId: 'orkk-pinned', cardId: 'pinned', revealedToOpponent: true }];
const multiDamageAttack = applyCommand(ragePerCombat, { type: 'attack', playerId: 'P1', cardInstanceId: 'multi-damage-combat', targetId: 'P2' });
assert.equal(multiDamageAttack.ok, true);
if (multiDamageAttack.ok) {
  const resolvedMultiDamage = applyCommand(multiDamageAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(resolvedMultiDamage.ok, true);
  if (resolvedMultiDamage.ok) {
    assert.equal(resolvedMultiDamage.state.players.P2.rageStacks, 1, 'Several Damage instances from one card effect generate only 1 Rage in total.');
    const secondAttack = applyCommand(resolvedMultiDamage.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'second-combat', targetId: 'P2' });
    assert.equal(secondAttack.ok, true);
    if (secondAttack.ok) {
      const resolvedSecond = applyCommand(secondAttack.state, { type: 'pass-defense', playerId: 'P2' });
      assert.equal(resolvedSecond.ok, true);
      if (resolvedSecond.ok) assert.equal(resolvedSecond.state.players.P2.rageStacks, 2, 'The next action during the same turn can generate Rage again.');
    }
  }
}

const daBlokkState = createInitialState();
daBlokkState.players.P1.position = { x: 2, y: 1 };
daBlokkState.players.P2.position = { x: 3, y: 1 };
daBlokkState.players.P1.hand = [{ instanceId: 'da-blokk-attack', cardId: 'cut-them-legs' }];
daBlokkState.players.P2.hand = [{ instanceId: 'da-blokk-defense', cardId: 'da-blokk' }];
const attackDaBlokk = applyCommand(daBlokkState, { type: 'attack', playerId: 'P1', cardInstanceId: 'da-blokk-attack', targetId: 'P2' });
assert.equal(attackDaBlokk.ok, true);
if (attackDaBlokk.ok) {
  const defendDaBlokk = applyCommand(attackDaBlokk.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'da-blokk-defense' });
  assert.equal(defendDaBlokk.ok, true);
  if (defendDaBlokk.ok) {
    assert.equal(defendDaBlokk.state.players.P2.hp, 23, 'Da Blokk has 2 total Defence while the Shield is equipped.');
    assert.equal(defendDaBlokk.state.players.P2.rageStacks, 2, 'Damage Rage plus Da Blokk additional Rage generates 2 total stacks.');
    assert.equal(defendDaBlokk.state.players.P2.hand.some((card) => card.cardId === 'pinned'), false, 'Da Blokk cancels the Attack Card effect through the universal cancellation rule.');
  }
}

const doubleRageState = createInitialState();
doubleRageState.players.P1.position = { x: 2, y: 1 };
doubleRageState.players.P2.position = { x: 3, y: 1 };
doubleRageState.players.P1.hand = [{ instanceId: 'double-first-attack', cardId: 'attack-3' }, { instanceId: 'double-second-attack', cardId: 'attack-2' }];
doubleRageState.players.P2.hand = [{ instanceId: 'double-defense', cardId: 'double' }];
const attackDouble = applyCommand(doubleRageState, { type: 'attack', playerId: 'P1', cardInstanceId: 'double-first-attack', targetId: 'P2' });
assert.equal(attackDouble.ok, true);
if (attackDouble.ok) {
  const defendDouble = applyCommand(attackDouble.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'double-defense' });
  assert.equal(defendDouble.ok, true);
  if (defendDouble.ok) {
    assert.equal(defendDouble.state.players.P2.rageStacks, 2, 'Double! doubles damage Rage during its combat.');
    assert.equal(defendDouble.state.players.P2.doubleRageUntilEnemyTurnEnd, true);
    const secondDoubleAttack = applyCommand(defendDouble.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'double-second-attack', targetId: 'P2' });
    assert.equal(secondDoubleAttack.ok, true);
    if (secondDoubleAttack.ok) {
      const secondDoubleResult = applyCommand(secondDoubleAttack.state, { type: 'pass-defense', playerId: 'P2' });
      assert.equal(secondDoubleResult.ok, true);
      if (secondDoubleResult.ok) {
        assert.equal(secondDoubleResult.state.players.P2.rageStacks, 4, 'Double! remains active for another enemy Combat in the same turn.');
        const endedDoubleTurn = applyCommand(secondDoubleResult.state, { type: 'end-turn', playerId: 'P1' });
        assert.equal(endedDoubleTurn.ok, true);
        if (endedDoubleTurn.ok) assert.equal(endedDoubleTurn.state.players.P2.doubleRageUntilEnemyTurnEnd, false, 'Double! expires at the end of the attacking Player\'s turn.');
      }
    }
  }
}

const ownTurnRageState = createInitialState();
ownTurnRageState.activePlayerId = 'P2';
ownTurnRageState.players.P2.position = { x: 3, y: 1 };
ownTurnRageState.players.P1.position = { x: 2, y: 1 };
ownTurnRageState.players.P2.rageStacks = 1;
ownTurnRageState.players.P2.hand = [{ instanceId: 'own-turn-rage-attack', cardId: 'attack-2' }];
ownTurnRageState.players.P1.hand = [{ instanceId: 'own-turn-rage-counter', cardId: 'counterspell' }];
ownTurnRageState.players.P1.manaPoints = 2;
const ownTurnRageAttack = applyCommand(ownTurnRageState, { type: 'attack', playerId: 'P2', cardInstanceId: 'own-turn-rage-attack', targetId: 'P1' });
assert.equal(ownTurnRageAttack.ok, true);
if (ownTurnRageAttack.ok) {
  const ownTurnRageCounter = applyCommand(ownTurnRageAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'own-turn-rage-counter' });
  assert.equal(ownTurnRageCounter.ok, true);
  if (ownTurnRageCounter.ok) {
    assert.equal(ownTurnRageCounter.state.players.P2.hp, ownTurnRageState.players.P2.maxHp - 1, 'Counterspell deals exactly 1 Damage when Logan has any stored Mana, regardless of the stored amount.');
    assert.equal(ownTurnRageCounter.state.players.P2.deck.at(-1)?.cardId, 'headache', 'Counterspell still places Headache on top of the attacker\'s Deck.');
    assert.equal(ownTurnRageCounter.state.players.P2.rageStacks, 1, 'Own-turn Damage adds 1 Rage before the Attack removes exactly 1 after combat.');
    const ownTurnRageEnd = applyCommand(ownTurnRageCounter.state, { type: 'end-turn', playerId: 'P2' });
    assert.equal(ownTurnRageEnd.ok, true);
    if (ownTurnRageEnd.ok) assert.equal(ownTurnRageEnd.state.players.P2.rageStacks, 0, 'Rage gained during Da Orkk\'s turn is still reduced by 1 at that turn\'s end.');
  }
}

const arcaneShieldEquipped = createInitialState();
arcaneShieldEquipped.players.P1.position = { x: 2, y: 1 };
arcaneShieldEquipped.players.P2.position = { x: 3, y: 1 };
arcaneShieldEquipped.players.P1.hand = [{ instanceId: 'arcane-shield-attack', cardId: 'attack-2' }];
arcaneShieldEquipped.players.P2.hand = [{ instanceId: 'arcane-shield-defense', cardId: 'arcane-shield' }];
const attackEquippedArcaneShield = applyCommand(arcaneShieldEquipped, { type: 'attack', playerId: 'P1', cardInstanceId: 'arcane-shield-attack', targetId: 'P2' });
assert.equal(attackEquippedArcaneShield.ok, true);
if (attackEquippedArcaneShield.ok) {
  const defendEquippedArcaneShield = applyCommand(attackEquippedArcaneShield.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'arcane-shield-defense' });
  assert.equal(defendEquippedArcaneShield.ok, true);
  if (defendEquippedArcaneShield.ok) {
    assert.equal(defendEquippedArcaneShield.state.players.P1.hp, 19, 'Arcane Shield deals 1 Damage to an adjacent enemy while the Shield is equipped.');
    assert.equal(defendEquippedArcaneShield.state.players.P2.shieldEquipped, true, 'Arcane Shield leaves a Shield equipped when combat began.');
    assert.equal(defendEquippedArcaneShield.state.objects.some((object) => object.kind === 'orkk-shield' && object.ownerId === 'P2'), false, 'Arcane Shield does not drop an equipped Shield onto the Board.');
  }
}

const arcaneShieldUnequipped = createInitialState();
arcaneShieldUnequipped.players.P1.position = { x: 3, y: 2 };
arcaneShieldUnequipped.players.P2.position = { x: 4, y: 3 };
arcaneShieldUnequipped.players.P2.shieldEquipped = false;
arcaneShieldUnequipped.players.P1.hand = [{ instanceId: 'arcane-rage-attack', cardId: 'attack-2' }];
arcaneShieldUnequipped.players.P2.hand = [{ instanceId: 'arcane-rage-defense', cardId: 'arcane-shield' }];
arcaneShieldUnequipped.objects = [
  { id: 'arcane-far-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 8, y: 7 } },
  { id: 'arcane-existing-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 0 } },
];
const attackUnequippedArcaneShield = applyCommand(arcaneShieldUnequipped, { type: 'attack', playerId: 'P1', cardInstanceId: 'arcane-rage-attack', targetId: 'P2' });
assert.equal(attackUnequippedArcaneShield.ok, true);
if (attackUnequippedArcaneShield.ok) {
  const defendUnequippedArcaneShield = applyCommand(attackUnequippedArcaneShield.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'arcane-rage-defense' });
  assert.equal(defendUnequippedArcaneShield.ok, true);
  if (defendUnequippedArcaneShield.ok) {
    assert.equal(defendUnequippedArcaneShield.state.players.P2.hp, 24);
    assert.equal(defendUnequippedArcaneShield.state.players.P1.hp, 20, 'Arcane Shield Recall does not damage an enemy crossed by the Shield.');
    assert.equal(defendUnequippedArcaneShield.state.players.P2.rageStacks, 0, 'Arcane Shield no longer generates Rage when the Shield began unequipped.');
    assert.equal(defendUnequippedArcaneShield.state.players.P2.shieldEquipped, true, 'Arcane Shield recalls and equips an unequipped Shield.');
    assert.equal(defendUnequippedArcaneShield.state.objects.some((object) => object.id === 'arcane-existing-shield'), false, 'The recalled Shield is removed from the Board.');
    assert.equal(defendUnequippedArcaneShield.state.objects.some((object) => object.id === 'arcane-far-shield'), true, 'When optimal routes cross equal enemy counts, Arcane Shield recalls the nearest Shield.');
    const arcaneAnimation = defendUnequippedArcaneShield.state.objectPushAnimations.find((event) => event.objectId === 'arcane-existing-shield');
    assert.equal(arcaneAnimation?.path?.some((cell) => cell.x === 3 && cell.y === 2), true, 'Arcane Shield animation passes through the enemy-occupied Square.');
    assert.equal(arcaneAnimation?.equipPlayerId, 'P2');
    assert.deepEqual(defendUnequippedArcaneShield.state.players.P1.position, { x: 3, y: 2 }, 'Arcane Shield Recall does not move crossed enemies.');
    assert.equal(defendUnequippedArcaneShield.state.objectPushAnimations.some((event) => event.damage?.playerId === 'P1'), false, 'Arcane Shield Recall emits no crossed-enemy Damage event.');
  }
}

const countaSpellState = createInitialState();
countaSpellState.players.P1.position = { x: 2, y: 1 };
countaSpellState.players.P2.position = { x: 3, y: 1 };
countaSpellState.players.P2.rageStacks = 2;
countaSpellState.players.P1.hand = [{ instanceId: 'countaspell-attack', cardId: 'attack-3' }];
countaSpellState.players.P1.discard = [];
countaSpellState.players.P2.hand = [{ instanceId: 'countaspell-defense', cardId: 'countaspell' }];
const attackCountaSpell = applyCommand(countaSpellState, { type: 'attack', playerId: 'P1', cardInstanceId: 'countaspell-attack', targetId: 'P2' });
assert.equal(attackCountaSpell.ok, true);
if (attackCountaSpell.ok) {
  const defendCountaSpell = applyCommand(attackCountaSpell.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'countaspell-defense' });
  assert.equal(defendCountaSpell.ok, true);
  if (defendCountaSpell.ok) {
    let countaResult = defendCountaSpell.state;
    if (countaResult.combatReveal) {
      const firstAck = applyCommand(countaResult, { type: 'ack-combat', playerId: 'P1' });
      assert.ok(firstAck.ok); countaResult = firstAck.state;
      const secondAck = applyCommand(countaResult, { type: 'ack-combat', playerId: 'P2' });
      assert.ok(secondAck.ok); countaResult = secondAck.state;
    }
    const headaches = countaResult.players.P1.discard.filter((card) => card.cardId === 'headache');
    assert.equal(headaches.length, 2, 'CountaSpell adds one Headache per Rage Stack the defender automatically spends.');
    assert.equal(countaResult.players.P2.rageStacks, 0);
    assert.equal(headaches.every((card) => card.revealedToOpponent), true, 'Generated Status Cards are public information.');
  }
}

const manaBaryerEquipped = createInitialState();
manaBaryerEquipped.players.P1.position = { x: 2, y: 1 };
manaBaryerEquipped.players.P2.position = { x: 3, y: 1 };
manaBaryerEquipped.players.P1.hand = [{ instanceId: 'mana-equipped-attack', cardId: 'attack-3' }];
manaBaryerEquipped.players.P2.hand = [{ instanceId: 'mana-equipped-defense', cardId: 'mana-baryer' }];
const attackManaEquipped = applyCommand(manaBaryerEquipped, { type: 'attack', playerId: 'P1', cardInstanceId: 'mana-equipped-attack', targetId: 'P2' });
assert.equal(attackManaEquipped.ok, true);
if (attackManaEquipped.ok) {
  const defendManaEquipped = applyCommand(attackManaEquipped.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'mana-equipped-defense' });
  assert.equal(defendManaEquipped.ok, true);
  if (defendManaEquipped.ok) {
    assert.equal(defendManaEquipped.state.players.P2.hp, 24, 'Mana Baryer has 5 Defend Value while Shield is equipped.');
    assert.equal(defendManaEquipped.state.combatReveal?.defendTotal, 5, 'Mana Baryer transforms to 5 DEF without adding the general equipped-Shield bonus again.');
  }
}

const manaBaryerRecall = createInitialState();
manaBaryerRecall.players.P1.position = { x: 3, y: 2 };
manaBaryerRecall.players.P2.position = { x: 4, y: 3 };
manaBaryerRecall.players.P2.shieldEquipped = false;
manaBaryerRecall.players.P1.hand = [{ instanceId: 'mana-recall-attack', cardId: 'attack-3' }];
manaBaryerRecall.players.P2.hand = [{ instanceId: 'mana-recall-defense', cardId: 'mana-baryer' }];
manaBaryerRecall.objects = [
  { id: 'mana-far-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 8, y: 7 } },
  { id: 'mana-recall-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 0 } },
];
const attackManaRecall = applyCommand(manaBaryerRecall, { type: 'attack', playerId: 'P1', cardInstanceId: 'mana-recall-attack', targetId: 'P2' });
assert.equal(attackManaRecall.ok, true);
if (attackManaRecall.ok) {
  const defendManaRecall = applyCommand(attackManaRecall.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'mana-recall-defense' });
  assert.equal(defendManaRecall.ok, true);
  if (defendManaRecall.ok) {
    assert.equal(defendManaRecall.state.players.P2.hp, 23, 'Unequipped Mana Baryer uses only its base 2 Defend Value.');
    assert.equal(defendManaRecall.state.players.P1.hp, 18, 'Mana Baryer deals 2 damage when its recall path crosses the attacker.');
    assert.equal(defendManaRecall.state.players.P2.shieldEquipped, true);
    assert.equal(defendManaRecall.state.objects.some((object) => object.id === 'mana-recall-shield'), false);
    assert.equal(defendManaRecall.state.objects.some((object) => object.id === 'mana-far-shield'), true, 'When optimal routes cross equal enemy counts, Mana Baryer recalls the nearest Shield.');
    const manaAnimation = defendManaRecall.state.objectPushAnimations.find((event) => event.objectId === 'mana-recall-shield');
    assert.equal(manaAnimation?.path?.some((cell) => cell.x === 3 && cell.y === 2), true, 'Mana Baryer animation retains the walkable path through the enemy Square.');
    assert.equal(manaAnimation?.equipPlayerId, 'P2');
    const manaDamageAnimation = defendManaRecall.state.objectPushAnimations.find((event) => event.damage?.playerId === 'P1');
    assert.equal(manaDamageAnimation?.damage?.triggerAnimationId, manaAnimation?.id, 'Mana Baryer damage waits until the recalled Shield reaches the crossed enemy.');
  }
}

const rageAttack = createInitialState();
rageAttack.activePlayerId = 'P2';
rageAttack.players.P2.position = { x: 3, y: 1 };
rageAttack.players.P1.position = { x: 2, y: 1 };
rageAttack.players.P2.rageStacks = 3;
rageAttack.players.P2.hand = [{ instanceId: 'rage-attack', cardId: 'attack-2' }];
const spentRage = applyCommand(rageAttack, { type: 'attack', playerId: 'P2', cardInstanceId: 'rage-attack', targetId: 'P1' });
assert.equal(spentRage.ok, true);
if (spentRage.ok) {
  assert.equal(spentRage.state.pendingAttack?.attackValue, 5);
  assert.equal(spentRage.state.players.P2.rageStacks, 3, 'All Rage augments the Attack before combat.');
  const resolvedRageAttack = applyCommand(spentRage.state, { type: 'pass-defense', playerId: 'P1' });
  assert.equal(resolvedRageAttack.ok, true);
  if (resolvedRageAttack.ok) assert.equal(resolvedRageAttack.state.players.P2.rageStacks, 0, 'Every Rage Stack applied to the Attack is consumed when combat resolves.');
}

const unshieldedStart = createInitialState();
unshieldedStart.players.P2.shieldEquipped = false;
const startedOrkkTurn = applyCommand(unshieldedStart, { type: 'end-turn', playerId: 'P1' });
assert.equal(startedOrkkTurn.ok, true);
if (startedOrkkTurn.ok) assert.equal(startedOrkkTurn.state.players.P2.rageStacks, 1, 'An unshielded Da Orkk with no Rage gains 1 at turn start.');

const arkaneDirect = createInitialState();
arkaneDirect.activePlayerId = 'P2';
arkaneDirect.players.P2.position = { x: 1, y: 3 };
arkaneDirect.objects = [];
const arkaneCard = ensureCardInHand(arkaneDirect, 'P2', 'arkane-arow');
const startArkane = applyCommand(arkaneDirect, { type: 'play-perk', playerId: 'P2', cardInstanceId: arkaneCard.instanceId, destination: 'direct' });
assert.equal(startArkane.ok, true);
if (startArkane.ok) {
  assert.equal(startArkane.state.phase, 'choosing-arkane-arow-target');
  const cancelArkane = applyCommand(startArkane.state, { type: 'cancel-targeting', playerId: 'P2' });
  assert.equal(cancelArkane.ok, true);
  if (cancelArkane.ok) assert.equal(cancelArkane.state.players.P2.hand.some((card) => card.cardId === 'arkane-arow'), true, 'Escape restores ARKANE AROW before a target is selected.');
  const landShield = applyCommand(startArkane.state, { type: 'arkane-arow-target', playerId: 'P2', to: { x: 3, y: 1 } });
  assert.equal(landShield.ok, true);
  if (landShield.ok) {
    assert.equal(landShield.state.players.P2.shieldEquipped, false);
    assert.deepEqual(landShield.state.objects.find((object) => object.kind === 'orkk-shield')?.position, { x: 3, y: 1 });
  }
}

const arkaneLevelThree = createInitialState();
arkaneLevelThree.activePlayerId = 'P2';
arkaneLevelThree.players.P2.position = { x: 7, y: 1 };
arkaneLevelThree.players.P1.position = { x: 8, y: 1 };
arkaneLevelThree.objects = [];
arkaneLevelThree.players.P2.hand = [];
arkaneLevelThree.players.P2.spellEcho[2] = { instanceId: 'arkane-level-three', cardId: 'arkane-arow' };
const useArkaneThree = applyCommand(arkaneLevelThree, { type: 'use-echo-perk', playerId: 'P2', position: 3 });
assert.equal(useArkaneThree.ok, true);
if (useArkaneThree.ok) {
  const blockedPush = applyCommand(useArkaneThree.state, { type: 'arkane-arow-target', playerId: 'P2', to: { x: 8, y: 1 } });
  assert.equal(blockedPush.ok, true);
  if (blockedPush.ok) {
    assert.equal(blockedPush.state.phase, 'active', 'An ARKANE AROW used from Spell Echo clears its targeting phase after the Shield is thrown.');
    assert.equal(blockedPush.state.arkaneArow, null, 'Resolved Spell Echo Shield targeting cannot remain active and intercept later board input.');
    assert.equal(blockedPush.state.players.P1.hp, 17, 'Level 3 includes Level 2 collision Damage plus 1 when the enemy cannot be pushed past the Board edge.');
    assert.deepEqual(blockedPush.state.players.P1.position, { x: 8, y: 1 });
    const stoppedShield = blockedPush.state.objects.find((object) => object.kind === 'orkk-shield')!;
    assert.equal(distance(stoppedShield.position, { x: 8, y: 1 }), 1, 'The Shield stops adjacent to its enemy collision Square.');
    assert.equal(Object.values(blockedPush.state.players).some((player) => player.position.x === stoppedShield.position.x && player.position.y === stoppedShield.position.y), false, 'The thrown Shield cannot finish on a character-occupied Square.');
    const shieldAnimation = blockedPush.state.objectPushAnimations.at(-1)!;
    assert.deepEqual(shieldAnimation.to, stoppedShield.position, 'The Shield animation always terminates on its authoritative landing Square.');
    assert.equal([shieldAnimation.from, shieldAnimation.to, ...(shieldAnimation.path ?? [])].every((cell) => Number.isFinite(cell.x) && Number.isFinite(cell.y)), true, 'The Shield animation contains only usable route points.');
  }
}

const arkaneLevelThreePush = createInitialState();
arkaneLevelThreePush.activePlayerId = 'P2';
arkaneLevelThreePush.players.P2.position = { x: 4, y: 3 };
arkaneLevelThreePush.players.P1.position = { x: 5, y: 3 };
arkaneLevelThreePush.objects = [];
arkaneLevelThreePush.players.P2.hand = [];
arkaneLevelThreePush.players.P2.spellEcho[2] = { instanceId: 'arkane-level-three-push', cardId: 'arkane-arow' };
const useArkaneThreePush = applyCommand(arkaneLevelThreePush, { type: 'use-echo-perk', playerId: 'P2', position: 3 });
assert.equal(useArkaneThreePush.ok, true);
if (useArkaneThreePush.ok) {
  const pushedEnemy = applyCommand(useArkaneThreePush.state, { type: 'arkane-arow-target', playerId: 'P2', to: { x: 5, y: 3 } });
  assert.equal(pushedEnemy.ok, true);
  if (pushedEnemy.ok) {
    const shieldAnimation = pushedEnemy.state.objectPushAnimations.find((event) => event.id.includes('-arkane-arow-') && event.objectId);
    assert.deepEqual(pushedEnemy.state.players.P1.position, { x: 6, y: 3 });
    assert.equal(pushedEnemy.state.players.P1.visualMovement?.triggerAnimationId, shieldAnimation?.id, 'Level 3 enemy movement waits for the Shield impact animation.');
    assert.deepEqual(pushedEnemy.state.players.P1.visualMovement?.from, { x: 5, y: 3 });
  }
}

const armCreate = createInitialState();
armCreate.activePlayerId = 'P2';
armCreate.players.P2.shieldEquipped = false;
armCreate.players.P1.position = { x: 3, y: 0 };
armCreate.objects = [
  { id: 'out-of-range-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 0 } },
  { id: 'shield-block-a2', name: 'Wall', hp: 999, maxHp: 999, position: { x: 2, y: 0 } },
  { id: 'shield-block-b1', name: 'Wall', hp: 999, maxHp: 999, position: { x: 1, y: 1 } },
  { id: 'shield-block-b2', name: 'Wall', hp: 999, maxHp: 999, position: { x: 2, y: 1 } },
];
const armCreateCard = ensureCardInHand(armCreate, 'P2', 'arm-da-wiz');
const beginCreate = applyCommand(armCreate, { type: 'play-perk', playerId: 'P2', cardInstanceId: armCreateCard.instanceId, destination: 'direct' });
assert.equal(beginCreate.ok, true);
if (beginCreate.ok) {
  assert.equal(beginCreate.state.armDaWiz?.canCreate, true);
  const chooseCreate = applyCommand(beginCreate.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'create' });
  assert.equal(chooseCreate.ok, true);
  if (chooseCreate.ok) {
    assert.equal(chooseCreate.state.phase, 'choosing-arm-da-wiz-create-payment', 'Create Shield opens a separate payment choice.');
    assert.equal(chooseCreate.state.players.P2.shieldEquipped, false, 'The Shield is not created before its cost is paid.');
    const hpBeforeCreation = chooseCreate.state.players.P2.hp;
    const createdShield = applyCommand(chooseCreate.state, { type: 'arm-da-wiz-create-payment', playerId: 'P2', payment: 'hp' });
    assert.equal(createdShield.ok, true);
    if (createdShield.ok) {
      assert.equal(createdShield.state.players.P2.hp, hpBeforeCreation - 1, 'Creating a Shield with HP spends exactly 1 HP.');
      assert.equal(createdShield.state.players.P2.shieldEquipped, true, 'Arm da Wiz creates and equips a new Shield after payment.');
      assert.equal(createdShield.state.objects.some((object) => object.id === 'out-of-range-shield'), true, 'Creating a Shield keeps every old Shield on the Board.');
    }
  }
}

const armCreateWithRage = createInitialState();
armCreateWithRage.activePlayerId = 'P2';
armCreateWithRage.players.P2.shieldEquipped = false;
armCreateWithRage.players.P2.rageStacks = 2;
armCreateWithRage.objects = [];
const armCreateWithRageCard = ensureCardInHand(armCreateWithRage, 'P2', 'arm-da-wiz');
const beginRageCreate = applyCommand(armCreateWithRage, { type: 'play-perk', playerId: 'P2', cardInstanceId: armCreateWithRageCard.instanceId, destination: 'direct' });
const chooseRageCreate = beginRageCreate.ok ? applyCommand(beginRageCreate.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'create' }) : beginRageCreate;
const rageCreatedShield = chooseRageCreate.ok ? applyCommand(chooseRageCreate.state, { type: 'arm-da-wiz-create-payment', playerId: 'P2', payment: 'rage' }) : chooseRageCreate;
assert.equal(rageCreatedShield.ok, true);
if (rageCreatedShield.ok) {
  assert.equal(rageCreatedShield.state.players.P2.rageStacks, 1, 'Creating a Shield with Rage spends exactly 1 Rage Stack.');
  assert.equal(rageCreatedShield.state.players.P2.shieldEquipped, true);
}

const armRecall = createInitialState();
armRecall.activePlayerId = 'P2';
armRecall.players.P2.shieldEquipped = false;
armRecall.players.P2.position = { x: 8, y: 7 };
armRecall.players.P1.position = { x: 2, y: 1 };
armRecall.objects = [
  { id: 'recall-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 0 } },
  { id: 'unselected-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 7, y: 0 } },
];
const armRecallCard = ensureCardInHand(armRecall, 'P2', 'arm-da-wiz');
const beginRecall = applyCommand(armRecall, { type: 'play-perk', playerId: 'P2', cardInstanceId: armRecallCard.instanceId, destination: 'direct' });
assert.equal(beginRecall.ok, true);
if (beginRecall.ok) {
  const chooseRecall = applyCommand(beginRecall.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'recall' });
  assert.equal(chooseRecall.ok, true);
  if (chooseRecall.ok) {
    const recalled = applyCommand(chooseRecall.state, { type: 'arm-da-wiz-target', playerId: 'P2', objectId: 'recall-shield' });
    assert.equal(recalled.ok, true);
    if (recalled.ok) {
      assert.equal(recalled.state.players.P1.hp, 20, 'Level 1 Shield recall passes through enemies without damage.');
      assert.equal(recalled.state.players.P2.shieldEquipped, true);
      assert.equal(recalled.state.objects.some((object) => object.id === 'recall-shield'), false);
      assert.equal(recalled.state.objects.some((object) => object.id === 'unselected-shield'), true, 'Arm da Wiz removes only the selected Shield and keeps all unselected Shields on the Board.');
      const recallAnimation = recalled.state.objectPushAnimations.find((event) => event.objectId === 'recall-shield');
      assert.equal(recallAnimation?.removeOnComplete, true);
      assert.equal(recallAnimation?.path?.length, 7, 'Level 1 recalls the Shield globally and preserves the full route for animation.');
    }
  }
}

const enemyPreferredRecall = createInitialState();
enemyPreferredRecall.activePlayerId = 'P2';
enemyPreferredRecall.players.P2.shieldEquipped = false;
enemyPreferredRecall.players.P2.position = { x: 4, y: 3 };
enemyPreferredRecall.players.P1.position = { x: 2, y: 1 };
enemyPreferredRecall.objects = [{ id: 'enemy-preferred-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 1 } }];
const enemyPreferredCard = ensureCardInHand(enemyPreferredRecall, 'P2', 'arm-da-wiz');
const beginEnemyPreferredRecall = applyCommand(enemyPreferredRecall, { type: 'play-perk', playerId: 'P2', cardInstanceId: enemyPreferredCard.instanceId, destination: 'direct' });
assert.equal(beginEnemyPreferredRecall.ok, true);
if (beginEnemyPreferredRecall.ok) {
  const chooseEnemyPreferredRecall = applyCommand(beginEnemyPreferredRecall.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'recall' });
  assert.equal(chooseEnemyPreferredRecall.ok, true);
  if (chooseEnemyPreferredRecall.ok) {
    const recalledThroughEnemy = applyCommand(chooseEnemyPreferredRecall.state, { type: 'arm-da-wiz-target', playerId: 'P2', objectId: 'enemy-preferred-shield' });
    assert.equal(recalledThroughEnemy.ok, true);
    if (recalledThroughEnemy.ok) {
      const preferredAnimation = recalledThroughEnemy.state.objectPushAnimations.find((event) => event.objectId === 'enemy-preferred-shield');
      assert.equal(preferredAnimation?.path?.length, 3, 'Shield recall keeps the minimum three-step Chebyshev route.');
      assert.deepEqual(preferredAnimation?.path?.[0], { x: 2, y: 1 }, 'Among equal shortest routes, Shield recall prefers the enemy-occupied Square.');
      assert.deepEqual(preferredAnimation?.path, [{ x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 3 }], 'After crossing an enemy, Recall keeps the straight diagonal instead of introducing an equal-length zigzag.');
      assert.deepEqual(recalledThroughEnemy.state.players.P1.position, { x: 3, y: 2 }, 'The crossed enemy follows the next Square of the straight Recall route.');
    }
  }
}

const enemyExtendedRecall = createInitialState();
enemyExtendedRecall.activePlayerId = 'P2';
enemyExtendedRecall.players.P2.shieldEquipped = false;
enemyExtendedRecall.players.P2.position = { x: 4, y: 3 };
enemyExtendedRecall.players.P1.position = { x: 1, y: 2 };
enemyExtendedRecall.objects = [{ id: 'enemy-extended-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 1 } }];
const enemyExtendedCard = ensureCardInHand(enemyExtendedRecall, 'P2', 'arm-da-wiz');
const beginEnemyExtendedRecall = applyCommand(enemyExtendedRecall, { type: 'play-perk', playerId: 'P2', cardInstanceId: enemyExtendedCard.instanceId, destination: 'direct' });
assert.equal(beginEnemyExtendedRecall.ok, true);
if (beginEnemyExtendedRecall.ok) {
  const chooseEnemyExtendedRecall = applyCommand(beginEnemyExtendedRecall.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'recall' });
  assert.equal(chooseEnemyExtendedRecall.ok, true);
  if (chooseEnemyExtendedRecall.ok) {
    const recalledWithExtension = applyCommand(chooseEnemyExtendedRecall.state, { type: 'arm-da-wiz-target', playerId: 'P2', objectId: 'enemy-extended-shield' });
    assert.equal(recalledWithExtension.ok, true);
    if (recalledWithExtension.ok) {
      const extendedAnimation = recalledWithExtension.state.objectPushAnimations.find((event) => event.objectId === 'enemy-extended-shield');
      assert.equal(extendedAnimation?.path?.length, 3, 'Shield Recall never extends the minimum route by 1 Square solely to cross an enemy.');
      assert.equal(extendedAnimation?.path?.some((cell) => cell.x === 1 && cell.y === 2), false, 'An enemy outside every shortest route does not influence Shield Recall.');
      assert.equal(shieldRecallEnemyCount(recalledWithExtension.state, 'P2', extendedAnimation?.path ?? []), 0, 'Only enemies on the chosen shortest route count as crossed.');
    }
  }
}

const turningRecallPull = createInitialState();
turningRecallPull.activePlayerId = 'P2';
turningRecallPull.players.P2.shieldEquipped = false;
turningRecallPull.players.P2.position = { x: 2, y: 3 };
turningRecallPull.players.P1.position = { x: 4, y: 3 };
turningRecallPull.objects = [
  { id: 'turning-recall-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 5, y: 3 } },
  { id: 'direct-pull-blocker', name: 'Wall', hp: 999, maxHp: 999, position: { x: 3, y: 3 } },
];
const turningRecallCard = ensureCardInHand(turningRecallPull, 'P2', 'arm-da-wiz');
const beginTurningRecall = applyCommand(turningRecallPull, { type: 'play-perk', playerId: 'P2', cardInstanceId: turningRecallCard.instanceId, destination: 'direct' });
assert.equal(beginTurningRecall.ok, true);
if (beginTurningRecall.ok) {
  const chooseTurningRecall = applyCommand(beginTurningRecall.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'recall' });
  assert.equal(chooseTurningRecall.ok, true);
  if (chooseTurningRecall.ok) {
    const resolvedTurningRecall = applyCommand(chooseTurningRecall.state, { type: 'arm-da-wiz-target', playerId: 'P2', objectId: 'turning-recall-shield' });
    assert.equal(resolvedTurningRecall.ok, true);
    if (resolvedTurningRecall.ok) {
      assert.deepEqual(resolvedTurningRecall.state.players.P1.position, { x: 4, y: 3 }, 'A crossed enemy does not follow a turning Shield route diagonally when its direct Square toward Da Orkk is blocked.');
    }
  }
}

const armLevelThree = createInitialState();
armLevelThree.activePlayerId = 'P2';
armLevelThree.players.P2.shieldEquipped = false;
armLevelThree.players.P2.position = { x: 4, y: 3 };
armLevelThree.players.P1.position = { x: 3, y: 2 };
armLevelThree.players.P2.hand = [];
armLevelThree.players.P2.spellEcho[2] = { instanceId: 'arm-level-three', cardId: 'arm-da-wiz' };
armLevelThree.objects = [
  { id: 'recall-three', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 0 } },
  { id: 'route-block-1', name: 'Wall', hp: 999, maxHp: 999, position: { x: 1, y: 1 } },
  { id: 'route-block-2', name: 'Wall', hp: 999, maxHp: 999, position: { x: 2, y: 0 } },
];
const beginArmThree = applyCommand(armLevelThree, { type: 'use-echo-perk', playerId: 'P2', position: 3 });
assert.equal(beginArmThree.ok, true);
if (beginArmThree.ok) {
  const chooseArmThree = applyCommand(beginArmThree.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'recall' });
  assert.equal(chooseArmThree.ok, true);
  if (chooseArmThree.ok) {
    const recalledThree = applyCommand(chooseArmThree.state, { type: 'arm-da-wiz-target', playerId: 'P2', objectId: 'recall-three' });
    assert.equal(recalledThree.ok, true);
    if (recalledThree.ok) {
      assert.equal(recalledThree.state.players.P1.hp, 19, 'Level 3 retains the Level 2 pass-through Damage.');
      assert.equal(recalledThree.state.players.P2.rageStacks, 3, 'Level 3 gains 1 base Rage and 2 Rage for the crossed enemy.');
      assert.deepEqual(recalledThree.state.players.P1.position, { x: 3, y: 2 }, 'Arm da Wiz does not move an enemy whose pull destination is blocked.');
    }
  }
}

const armLevelTwo = createInitialState();
armLevelTwo.activePlayerId = 'P2';
armLevelTwo.players.P2.shieldEquipped = false;
armLevelTwo.players.P2.position = { x: 4, y: 3 };
armLevelTwo.players.P1.position = { x: 2, y: 1 };
armLevelTwo.players.P2.hand = [];
armLevelTwo.players.P2.spellEcho[1] = { instanceId: 'arm-level-two', cardId: 'arm-da-wiz' };
armLevelTwo.objects = [
  { id: 'recall-two', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 1, y: 0 } },
  { id: 'route-two-block-1', name: 'Wall', hp: 999, maxHp: 999, position: { x: 1, y: 1 } },
  { id: 'route-two-block-2', name: 'Wall', hp: 999, maxHp: 999, position: { x: 2, y: 0 } },
];
const beginArmTwo = applyCommand(armLevelTwo, { type: 'use-echo-perk', playerId: 'P2', position: 2 });
assert.equal(beginArmTwo.ok, true);
if (beginArmTwo.ok) {
  const chooseArmTwo = applyCommand(beginArmTwo.state, { type: 'arm-da-wiz-choice', playerId: 'P2', choice: 'recall' });
  assert.equal(chooseArmTwo.ok, true);
  if (chooseArmTwo.ok) {
    const recalledTwo = applyCommand(chooseArmTwo.state, { type: 'arm-da-wiz-target', playerId: 'P2', objectId: 'recall-two' });
    assert.equal(recalledTwo.ok, true);
    if (recalledTwo.ok) {
      assert.equal(recalledTwo.state.players.P1.hp, 19, 'Level 2 deals exactly 1 damage when the Shield path passes through an enemy-occupied Square.');
      assert.deepEqual(recalledTwo.state.players.P1.position, { x: 3, y: 2 }, 'Every Shield recall pulls a passed enemy 1 Square along the route toward Da Orkk.');
      const recallAnimation = recalledTwo.state.objectPushAnimations.find((event) => event.objectId === 'recall-two')!;
      const recallDamageAnimation = recalledTwo.state.objectPushAnimations.find((event) => event.damage?.playerId === 'P1' && event.damage.collision && event.damage.amount === 1);
      assert.equal(recallDamageAnimation?.damage?.triggerAnimationId, recallAnimation.id, 'Arm da Wiz Damage waits for the matching Recall animation.');
      assert.equal((recallDamageAnimation?.damage?.triggerRouteProgress ?? 0) > 0 && (recallDamageAnimation?.damage?.triggerRouteProgress ?? 0) < 1, true, 'Arm da Wiz Damage is timed to the crossed enemy Square rather than either end of the Recall.');
    }
  }
}

const matchStatsMovement = createInitialState();
matchStatsMovement.objects = [];
matchStatsMovement.players.P1.position = { x: 1, y: 0 };
matchStatsMovement.players.P2.position = { x: 8, y: 7 };
matchStatsMovement.players.P1.movementRemaining = 2;
const trackedMove = applyCommand(matchStatsMovement, { type: 'move', playerId: 'P1', to: { x: 3, y: 0 } });
assert.equal(trackedMove.ok, true);
if (trackedMove.ok) assert.equal(trackedMove.state.players.P1.matchStats?.squaresMoved, 2, 'Match statistics count resolved non-teleport movement distance.');

const matchStatsCombat = createInitialState();
matchStatsCombat.objects = [];
matchStatsCombat.players.P1.position = { x: 2, y: 2 };
matchStatsCombat.players.P2.position = { x: 3, y: 2 };
matchStatsCombat.players.P1.hand = [{ instanceId: 'stats-attack', cardId: 'attack-3' }];
matchStatsCombat.players.P2.hand = [{ instanceId: 'stats-defend', cardId: 'defend-1' }];
const statsAttack = applyCommand(matchStatsCombat, { type: 'attack', playerId: 'P1', cardInstanceId: 'stats-attack', targetId: 'P2' });
assert.equal(statsAttack.ok, true);
if (statsAttack.ok) {
  const statsDefend = applyCommand(statsAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'stats-defend' });
  assert.equal(statsDefend.ok, true);
  if (statsDefend.ok) {
    assert.equal(statsDefend.state.players.P1.matchStats?.attackDamage, 1, 'Combat damage is attributed to Attack Cards.');
    assert.equal(statsDefend.state.players.P1.matchStats?.totalDamage, 1, 'Total Damage includes Attack damage.');
    assert.equal(statsDefend.state.players.P2.matchStats?.combatDamageBlocked, 2, 'Defence records combat Damage blocked, including the equipped Shield bonus.');
  }
}

const helmetCombatState = createInitialState();
helmetCombatState.objects = [];
helmetCombatState.players.P1.position = { x: 2, y: 2 };
helmetCombatState.players.P2.position = { x: 3, y: 2 };
helmetCombatState.players.P2.pinnedStacks = 1;
helmetCombatState.players.P1.hand = [{ instanceId: 'helmet-attack', cardId: 'hello-there' }];
helmetCombatState.players.P2.hand = [
  { instanceId: 'helmet-defend', cardId: 'defend-1' },
  { instanceId: 'helmet-status', cardId: 'mythril-helmet', revealedToOpponent: true },
];
const helmetAttack = applyCommand(helmetCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'helmet-attack', targetId: 'P2' });
assert.equal(helmetAttack.ok, true);
if (helmetAttack.ok) {
  const helmetDefend = applyCommand(helmetAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'helmet-defend' });
  assert.equal(helmetDefend.ok, true);
  if (helmetDefend.ok) {
    assert.equal(helmetDefend.state.phase, 'choosing-mythril-helmet');
    const helmetApplied = applyCommand(helmetDefend.state, { type: 'mythril-helmet-decision', playerId: 'P2', use: true });
    assert.equal(helmetApplied.ok, true);
    if (helmetApplied.ok) {
      assert.equal(helmetApplied.state.players.P2.hp, 24, 'Mythril Helmet negates combat Damage and post-combat Attack Card effect Damage.');
      assert.equal(helmetApplied.state.players.P2.hand.some((card) => card.cardId === 'mythril-helmet'), false, 'Applied Mythril Helmet is Removed from the Deck.');
    }
  }
}

const calmnessTankQuest = createInitialState() as any;
calmnessTankQuest.objects = [];
calmnessTankQuest.players.P1.position = { x: 2, y: 2 };
calmnessTankQuest.players.P2.position = { x: 3, y: 2 };
calmnessTankQuest.players.P1.pinnedStacks = 1;
calmnessTankQuest.players.P2.pinnedStacks = 2;
calmnessTankQuest.players.P1.hand = [{ instanceId: 'tank-hello', cardId: 'hello-there' }];
calmnessTankQuest.players.P2.hand = [{ instanceId: 'tank-calmness', cardId: 'calmness' }];
calmnessTankQuest.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['tank-junior'], currentQuest: { id: 'tank-junior', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null };
const tankHelloAttack = applyCommand(calmnessTankQuest, { type: 'attack', playerId: 'P1', cardInstanceId: 'tank-hello', targetId: 'P2' });
assert.equal(tankHelloAttack.ok, true);
if (tankHelloAttack.ok) {
  const tankCalmnessDefend = applyCommand(tankHelloAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'tank-calmness' });
  assert.equal(tankCalmnessDefend.ok, true);
  if (tankCalmnessDefend.ok) {
    assert.equal(tankCalmnessDefend.state.players.P2.hp, 24, 'Calmness prevents both Attack Value damage and Hello There effect damage.');
    assert.equal(tankCalmnessDefend.state.players.P2.matchStats?.combatDamageBlocked, 5, 'Blocked Damage includes 1 Attack Value and 4 prevented effect Damage.');
    assert.equal((tankCalmnessDefend.state as any).questPhases.currentQuest.progress.P2, 5, 'Tank Junior receives the same complete blocked-Damage score.');
  }
}

const helmetDiscardState = createInitialState();
helmetDiscardState.phase = 'choosing-end-discard';
helmetDiscardState.players.P1.hand = [{ instanceId: 'discardable-helmet', cardId: 'mythril-helmet', revealedToOpponent: true }];
const discardHelmet = applyCommand(helmetDiscardState, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'discardable-helmet' });
assert.equal(discardHelmet.ok, true, 'Mythril Helmet can be discarded during normal finishing and overstack flows.');
if (discardHelmet.ok) assert.equal(discardHelmet.state.players.P1.discard.some((card) => card.cardId === 'mythril-helmet'), true);

const matchStatsHealing = createInitialState();
matchStatsHealing.players.P1.hp = 15;
matchStatsHealing.players.P1.spellEcho[2] = { instanceId: 'stats-heal', cardId: 'echo-pulse' };
const trackedHealing = applyCommand(matchStatsHealing, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(trackedHealing.ok, true);
if (trackedHealing.ok) assert.equal(trackedHealing.state.players.P1.matchStats?.hitPointsHealed, 2, 'Only HP actually restored is tracked.');

const objectAttackState = createInitialState() as any;
objectAttackState.objects = [{ id: 'elephant-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 }, respawnEligible: true }];
objectAttackState.players.P1.position = { x: 1, y: 3 };
objectAttackState.players.P1.hand = [{ instanceId: 'object-attack', cardId: 'attack-2' }];
objectAttackState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-elephant'], currentQuest: { id: 'the-elephant', announcedRound: 1, endsAfterRound: 4, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null, objectEffectsThisTurn: {}, objectRespawns: [] };
const attackedObject = applyCommand(objectAttackState, { type: 'attack', playerId: 'P1', cardInstanceId: 'object-attack', targetId: 'elephant-box', targetKind: 'object' });
assert.equal(attackedObject.ok, true);
if (attackedObject.ok) {
  assert.equal(attackedObject.state.objects.some((object) => object.id === 'elephant-box'), false, 'A non-Wall Object is destroyed when a direct Attack resolves above 0.');
  assert.equal(attackedObject.state.players.P1.matchStats?.objectsDestroyed, 1, 'Destroyed Objects are tracked for match-end statistics and tiebreaking.');
  assert.equal((attackedObject.state as any).questPhases.currentQuest.progress.P1, 1, 'The Elephant credits the destroying Player.');
  assert.equal((attackedObject.state as any).questPhases.objectRespawns.length, 1, 'A destroyed starting Object enters the respawn queue.');
  assert.equal((attackedObject.state as any).questPhases.objectRespawns[0].dueRound >= attackedObject.state.turn + 2 && (attackedObject.state as any).questPhases.objectRespawns[0].dueRound <= attackedObject.state.turn + 5, true, 'The first queued Object receives a randomized 2-5 Round respawn delay.');
  const respawnState = attackedObject.state as any;
  respawnState.turn = 1; respawnState.activePlayerId = 'P2'; respawnState.roundFirstPlayerId = 'P1'; respawnState.players.P2.hand = [];
  respawnState.questPhases.objectRespawns = [{ dueRound: 2 }, { dueRound: null }];
  const respawnRound = applyCommand(respawnState, { type: 'end-turn', playerId: 'P2' });
  assert.equal(respawnRound.ok, true);
  if (respawnRound.ok) {
    const replacement = respawnRound.state.objects.find((object) => object.id.startsWith('respawn-box-'));
    assert.equal(Boolean(replacement), true, 'A due replacement Box spawns at the next Round boundary.');
    assert.equal(respawnRound.state.objects.filter((object) => object.id.startsWith('respawn-box-')).length, 1, 'No more than one due Box respawns at the beginning of a turn.');
    assert.equal((respawnRound.state as any).questPhases.objectRespawns.length, 1, 'Additional due Boxes remain queued for a later turn.');
    assert.equal((respawnRound.state as any).questPhases.objectRespawns[0].dueRound >= respawnRound.state.turn + 2 && (respawnRound.state as any).questPhases.objectRespawns[0].dueRound <= respawnRound.state.turn + 5, true, 'Only after the first Object respawns does the next queued Object receive its randomized 2-5 Round timer.');
    assert.equal(respawnRound.state.objectPushAnimations.some((event) => event.objectId === replacement?.id && event.parachute), true, 'Replacement Boxes spawn with a parachute descent event.');
  }
}

const zeroValueObjectAttackState = createHotseatTestState(true, 'wreckna', 2);
zeroValueObjectAttackState.players.P1.position = { x: 1, y: 3 };
zeroValueObjectAttackState.objects = [{ id: 'zero-value-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
zeroValueObjectAttackState.players.P1.hand = [
  { instanceId: 'zero-value-object-attack', cardId: 'shadow-barter' },
  { instanceId: 'zero-value-object-exhaust', cardId: 'exhaust' },
];
const zeroValueObjectAttack = applyCommand(zeroValueObjectAttackState, { type: 'attack', playerId: 'P1', cardInstanceId: 'zero-value-object-attack', targetId: 'zero-value-box', targetKind: 'object' });
assert.equal(zeroValueObjectAttack.ok, true);
if (zeroValueObjectAttack.ok) assert.equal(zeroValueObjectAttack.state.objects.some((object) => object.id === 'zero-value-box'), false, 'A printed 0-Value Attack destroys a destructible Object and ignores negative Attack Value effects.');

const orkkBoxAttackState = createHotseatTestState(true, 'orkk', 2);
orkkBoxAttackState.players.P1.position = { x: 1, y: 3 };
orkkBoxAttackState.objects = [{ id: 'orkk-animation-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
orkkBoxAttackState.players.P1.hand = [{ instanceId: 'orkk-box-attack', cardId: 'attack-2' }];
const orkkBoxAttack = applyCommand(orkkBoxAttackState, { type: 'attack', playerId: 'P1', cardInstanceId: 'orkk-box-attack', targetId: 'orkk-animation-box', targetKind: 'object' });
assert.equal(orkkBoxAttack.ok, true);
if (orkkBoxAttack.ok) assert.equal(orkkBoxAttack.state.objectPushAnimations.some((event) => event.objectId === 'orkk-animation-box' && event.destroy && event.attackAnimationPlayerId === 'P1'), true, 'An Orkk Attack delays the Box destruction visual until its Base UUID impact frame.');

const arcaneBoltBoxState = createHotseatTestState(true, 'magician', 2, 'dummy');
arcaneBoltBoxState.objects = [{ id: 'arcane-bolt-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
arcaneBoltBoxState.players.P1.position = { x: 1, y: 3 };
arcaneBoltBoxState.players.P1.hand = [{ instanceId: 'arcane-bolt-box-attack', cardId: 'arcane-bolt' }];
const arcaneBoltBox = applyCommand(arcaneBoltBoxState, { type: 'attack', playerId: 'P1', cardInstanceId: 'arcane-bolt-box-attack', targetId: 'arcane-bolt-box', targetKind: 'object' });
assert.equal(arcaneBoltBox.ok, true);
if (arcaneBoltBox.ok) {
  assert.equal(arcaneBoltBox.state.players.P1.arcaneBoltAttackBonus, 1, 'Arcane Bolt applies its +1 ATT effect after attacking a Box.');
  assert.equal(arcaneBoltBox.state.players.P1.manaPoints, 1, 'Attacking a Box still resolves Logan\'s normal post-spell Mana generation.');
}

const manaBarrageBoxState = createHotseatTestState(true, 'magician', 2, 'dummy');
manaBarrageBoxState.objects = [{ id: 'mana-barrage-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
manaBarrageBoxState.players.P1.position = { x: 1, y: 3 };
manaBarrageBoxState.players.P1.manaPoints = 1;
manaBarrageBoxState.players.P1.manaMode = 'consume';
manaBarrageBoxState.players.P1.hand = [
  { instanceId: 'mana-barrage-box-attack', cardId: 'mana-barrage' },
  { instanceId: 'mana-barrage-box-exhaust-1', cardId: 'exhaust' },
  { instanceId: 'mana-barrage-box-exhaust-2', cardId: 'exhaust' },
];
const manaBarrageBox = applyCommand(manaBarrageBoxState, { type: 'attack', playerId: 'P1', cardInstanceId: 'mana-barrage-box-attack', targetId: 'mana-barrage-box', targetKind: 'object' });
assert.equal(manaBarrageBox.ok, true);
if (manaBarrageBox.ok) assert.equal(manaBarrageBox.state.objects.some((object) => object.id === 'mana-barrage-box'), false, 'Mana Barrage Consume applies its guaranteed 2 Damage after Object combat even when Exhaust reduces the initial Attack Value to 0.');

const kneeBlastBoxState = createHotseatTestState(true, 'orkk', 2, 'dummy');
kneeBlastBoxState.objects = [{ id: 'knee-blast-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
kneeBlastBoxState.players.P1.position = { x: 1, y: 3 };
kneeBlastBoxState.players.P1.rageStacks = 2;
kneeBlastBoxState.players.P1.hand = [
  { instanceId: 'knee-blast-box-attack', cardId: 'knee-blast' },
  ...Array.from({ length: 5 }, (_, index) => ({ instanceId: `knee-blast-box-exhaust-${index}`, cardId: 'exhaust' as const })),
];
const kneeBlastBox = applyCommand(kneeBlastBoxState, { type: 'attack', playerId: 'P1', cardInstanceId: 'knee-blast-box-attack', targetId: 'knee-blast-box', targetKind: 'object' });
assert.equal(kneeBlastBox.ok, true);
if (kneeBlastBox.ok) {
  assert.equal(kneeBlastBox.state.objects.some((object) => object.id === 'knee-blast-box'), false, 'Knee Blast destroys a destructible Object despite Attack Value penalties, leaving no Object to push.');
  assert.equal(kneeBlastBox.state.players.P1.rageStacks, 2, 'Da Orkk retains every Rage Stack applied to an Attack Card used against an Object.');
}

const snowballBoxState = createHotseatTestState(true, 'magician', 2, 'dummy');
snowballBoxState.objects = [{ id: 'snowball-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
snowballBoxState.players.P1.position = { x: 1, y: 3 };
snowballBoxState.players.P1.manaMode = 'consume';
snowballBoxState.players.P1.deck = [{ instanceId: 'snowball-box-draw', cardId: 'attack-2' }];
snowballBoxState.players.P1.hand = [{ instanceId: 'snowball-box-attack', cardId: 'snowball-effect' }];
const snowballBox = applyCommand(snowballBoxState, { type: 'attack', playerId: 'P1', cardInstanceId: 'snowball-box-attack', targetId: 'snowball-box', targetKind: 'object' });
assert.equal(snowballBox.ok, true);
if (snowballBox.ok) {
  assert.equal(snowballBox.state.phase, 'choosing-snowball-discard', 'Snowball Effect begins its after-combat Consume discard after fighting a Box.');
  assert.equal(snowballBox.state.players.P1.hand.some((card) => card.instanceId === 'snowball-box-draw'), true, 'Snowball Effect draws its after-combat Card against a Box.');
}

const danceBoxState = createHotseatTestState(true, 'shinobi', 2, 'dummy');
danceBoxState.objects = [{ id: 'dance-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
danceBoxState.players.P1.position = { x: 1, y: 3 };
danceBoxState.players.P1.hand = [{ instanceId: 'dance-box-attack', cardId: 'dance-through' }];
const danceBox = applyCommand(danceBoxState, { type: 'attack', playerId: 'P1', cardInstanceId: 'dance-box-attack', targetId: 'dance-box', targetKind: 'object' });
assert.equal(danceBox.ok, true);
if (danceBox.ok) {
  assert.equal(danceBox.state.phase, 'dance-through', 'Dance Through begins its movement effect after attacking a Box.');
  assert.equal(danceBox.state.danceThrough?.stepsRemaining, 3);
}

const chainPunchBoxState = createHotseatTestState(true, 'orkk', 2, 'dummy');
chainPunchBoxState.objects = [{ id: 'chain-punch-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
chainPunchBoxState.players.P1.position = { x: 1, y: 3 };
chainPunchBoxState.players.P1.shieldEquipped = false;
chainPunchBoxState.players.P1.hand = [{ instanceId: 'chain-punch-box-attack', cardId: 'chain-punchin' }];
const chainPunchBox = applyCommand(chainPunchBoxState, { type: 'attack', playerId: 'P1', cardInstanceId: 'chain-punch-box-attack', targetId: 'chain-punch-box', targetKind: 'object' });
assert.equal(chainPunchBox.ok, true);
if (chainPunchBox.ok) assert.equal(chainPunchBox.state.players.P1.actionsRemaining, 2, 'Chain Punchin restores an Action after attacking a Box while the Shield is unequipped.');

const cutLegsBoxState = createHotseatTestState(true, 'shinobi', 2, 'dummy');
cutLegsBoxState.objects = [{ id: 'cut-legs-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
cutLegsBoxState.players.P1.position = { x: 1, y: 3 };
cutLegsBoxState.players.P1.hand = [{ instanceId: 'cut-legs-box-attack', cardId: 'cut-them-legs' }];
const cutLegsBox = applyCommand(cutLegsBoxState, { type: 'attack', playerId: 'P1', cardInstanceId: 'cut-legs-box-attack', targetId: 'cut-legs-box', targetKind: 'object' });
assert.equal(cutLegsBox.ok, true);
if (cutLegsBox.ok) assert.equal(cutLegsBox.state.players.P1.hand.some((card) => card.instanceId === 'cut-legs-box-attack'), true, 'Cut Them Legs returns to Hand after winning an Object combat.');

const repeatedObjectEffectState = createInitialState() as any;
repeatedObjectEffectState.objects = [{ id: 'twice-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 3 }, respawnEligible: true }];
repeatedObjectEffectState.players.P1.position = { x: 1, y: 3 };
repeatedObjectEffectState.players.P2.position = { x: 8, y: 7 };
repeatedObjectEffectState.phase = 'choosing-force-pull-target';
repeatedObjectEffectState.forcePull = { casterId: 'P1', level: 1, distance: 1, targetRange: 4, undo: null };
const firstObjectEffect = applyCommand(repeatedObjectEffectState, { type: 'force-pull-target', playerId: 'P1', targetKind: 'object', targetId: 'twice-box' });
assert.equal(firstObjectEffect.ok, true);
if (firstObjectEffect.ok) {
  assert.equal(firstObjectEffect.state.objects.some((object) => object.id === 'twice-box'), true, 'One push or pull effect does not destroy an Object.');
  firstObjectEffect.state.phase = 'choosing-force-pull-target';
  firstObjectEffect.state.forcePull = { casterId: 'P1', level: 1, distance: 1, targetRange: 4, undo: null };
  const secondObjectEffect = applyCommand(firstObjectEffect.state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'object', targetId: 'twice-box' });
  assert.equal(secondObjectEffect.ok, true);
  if (secondObjectEffect.ok) {
    assert.equal(secondObjectEffect.state.objects.some((object) => object.id === 'twice-box'), false, 'A second indirect Object effect destroys that Object even when The Elephant is not active.');
    assert.equal((secondObjectEffect.state as any).questPhases.objectRespawns.length, 1, 'Indirect destruction outside The Elephant still schedules a replacement Box.');
  }
}

const wallAttackState = createInitialState();
wallAttackState.players.P1.position = { x: 1, y: 1 };
wallAttackState.players.P1.hand = [{ instanceId: 'wall-attack', cardId: 'attack-3' }];
wallAttackState.objects = [{ id: 'immune-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 1 } }];
assert.equal(applyCommand(wallAttackState, { type: 'attack', playerId: 'P1', cardInstanceId: 'wall-attack', targetId: 'immune-column', targetKind: 'object' }).ok, false, 'Wall Objects remain immune to direct Attack Cards.');

const feintCombatState = createInitialState();
feintCombatState.objects = [];
feintCombatState.players.P1.position = { x: 2, y: 2 };
feintCombatState.players.P2.position = { x: 3, y: 2 };
feintCombatState.players.P1.hand = [{ instanceId: 'reward-feint', cardId: 'feint', revealedToOpponent: false }];
feintCombatState.players.P2.hand = [{ instanceId: 'feint-barrier', cardId: 'arcane-barrier' }];
const feintAttack = applyCommand(feintCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'reward-feint', targetId: 'P2' });
assert.equal(feintAttack.ok, true);
if (feintAttack.ok) {
  assert.equal(feintAttack.state.players.P1.discard.some((card) => card.cardId === 'feint'), false, 'Feint is Removed when used.');
  const feintDefense = applyCommand(feintAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'feint-barrier' });
  assert.equal(feintDefense.ok, true);
  if (feintDefense.ok) assert.deepEqual(feintDefense.state.players.P1.position, { x: 2, y: 2 }, 'Feint cancels the played Defend Card effect while preserving its printed Defend Value.');
}

const weakFeintDiscardState = createInitialState();
weakFeintDiscardState.phase = 'choosing-end-discard';
weakFeintDiscardState.players.P1.hand = [{ instanceId: 'discard-weak-feint', cardId: 'weak-feint', revealedToOpponent: false }];
const discardedWeakFeint = applyCommand(weakFeintDiscardState, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'discard-weak-feint' });
assert.equal(discardedWeakFeint.ok, true);
if (discardedWeakFeint.ok) assert.equal(discardedWeakFeint.state.players.P1.discard.some((card) => card.cardId === 'weak-feint'), false, 'Weak Feint is Removed when discarded.');

const boomerangState = createInitialState();
boomerangState.objects = [{ id: 'boomerang-wall', name: 'Wall', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 4, y: 2 } }];
boomerangState.players.P1.position = { x: 2, y: 2 };
boomerangState.players.P2.position = { x: 5, y: 2 };
boomerangState.players.P1.hand = [{ instanceId: 'reward-boomerang', cardId: 'boomerang' }];
boomerangState.players.P1.deck = [{ instanceId: 'boomerang-draw', cardId: 'attack-2' }];
const beginBoomerangPlay = applyCommand(boomerangState, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'reward-boomerang' });
assert.equal(beginBoomerangPlay.ok, true);
if (beginBoomerangPlay.ok) {
  assert.equal(beginBoomerangPlay.state.phase, 'choosing-boomerang-target');
  const cancelBoomerang = applyCommand(beginBoomerangPlay.state, { type: 'cancel-targeting', playerId: 'P1' });
  assert.equal(cancelBoomerang.ok, true);
  if (cancelBoomerang.ok) assert.equal(cancelBoomerang.state.players.P1.hand.some((card) => card.cardId === 'boomerang'), true, 'Escape cancellation leaves Boomerang in Hand.');
  const resolvedBoomerang = applyCommand(beginBoomerangPlay.state, { type: 'boomerang-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(resolvedBoomerang.ok, true);
  if (resolvedBoomerang.ok) {
    assert.equal(resolvedBoomerang.state.players.P2.hp, 23, 'Boomerang deals 1 Damage as a Free Action.');
    assert.deepEqual((resolvedBoomerang.state as any).damageLog?.at(-1), { eventType: 'damage', turn: 1, targetId: 'P2', sourceId: 'P1', sourceKind: 'other', amount: 1, hpAfter: 23, collision: false }, 'Every dealt Damage instance is recorded with its target, source, turn, amount, and resulting HP.');
    assert.equal(resolvedBoomerang.state.players.P1.actionsRemaining, 2, 'Boomerang consumes no Action.');
    assert.equal(resolvedBoomerang.state.players.P1.discard.some((card) => card.cardId === 'boomerang'), false, 'Played Boomerang never remains in Discard.');
    assert.equal(resolvedBoomerang.state.players.P1.deck.at(-1)?.cardId, 'boomerang', 'Boomerang is placed on top of the Deck.');
    assert.equal(resolvedBoomerang.state.spellProjectiles.at(-1)?.style, 'boomerang', 'Boomerang emits its wide-arc flight animation event.');
    assert.equal(resolvedBoomerang.state.players.P1.hand.length, 0, 'Playing Boomerang does not draw a replacement Card.');
  }
}

const boomerangPenaltyState = createInitialState();
boomerangPenaltyState.players.P1.hand = [];
boomerangPenaltyState.players.P1.deck = [{ instanceId: 'deck-boomerang', cardId: 'boomerang' }];
assert.equal(effectiveMoveRange(boomerangPenaltyState.players.P1), 1, 'Boomerang applies -1 MOV while outside Hand.');
boomerangPenaltyState.players.P1.hand.push(boomerangPenaltyState.players.P1.deck.pop()!);
assert.equal(effectiveMoveRange(boomerangPenaltyState.players.P1), 2, 'Boomerang applies no MOV penalty while in Hand.');
boomerangPenaltyState.players.P1.hand = [];
assert.equal(effectiveMoveRange(boomerangPenaltyState.players.P1), 2, 'A Boomerang Removed from the game applies no MOV penalty.');

const boomerangDrawMovement = createInitialState();
boomerangDrawMovement.players.P1.hand = [];
boomerangDrawMovement.players.P1.deck = [{ instanceId: 'drawn-boomerang', cardId: 'boomerang' }];
boomerangDrawMovement.players.P1.discard = [];
boomerangDrawMovement.players.P1.freeMoveUsed = true;
boomerangDrawMovement.players.P1.movementRemaining = 1;
assert.equal(drawCards(boomerangDrawMovement.players.P1, 1), 1);
assert.equal(boomerangDrawMovement.players.P1.hand.some((card) => card.cardId === 'boomerang'), true);
assert.equal(boomerangDrawMovement.players.P1.movementRemaining, 2, 'Drawing Boomerang immediately restores the 1 MOV previously lost while it was outside Hand.');

const meleeBoomerangState = createInitialState();
meleeBoomerangState.players.P1.position = { x: 2, y: 2 };
meleeBoomerangState.players.P2.position = { x: 3, y: 2 };
meleeBoomerangState.players.P1.hand = [{ instanceId: 'melee-boomerang', cardId: 'boomerang' }];
const beginMeleeBoomerang = applyCommand(meleeBoomerangState, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'melee-boomerang' });
assert.equal(beginMeleeBoomerang.ok, true);
if (beginMeleeBoomerang.ok) {
  const resolvedMeleeBoomerang = applyCommand(beginMeleeBoomerang.state, { type: 'boomerang-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(resolvedMeleeBoomerang.ok, true);
  if (resolvedMeleeBoomerang.ok) {
    assert.equal(resolvedMeleeBoomerang.state.players.P2.hp, 22, 'Boomerang automatically deals 2 Damage at melee Range 1.');
    assert.equal(resolvedMeleeBoomerang.state.players.P1.actionsRemaining, 1, 'Melee Boomerang automatically spends 1 Action.');
    assert.equal([...resolvedMeleeBoomerang.state.players.P1.hand, ...resolvedMeleeBoomerang.state.players.P1.deck, ...resolvedMeleeBoomerang.state.players.P1.discard].some((card) => card.cardId === 'boomerang'), false, 'Melee Boomerang is Removed from the game.');
    assert.equal(effectiveMoveRange(resolvedMeleeBoomerang.state.players.P1), 2, 'Removed melee Boomerang causes no MOV penalty.');
  }
}

const meleeDrawBoomerangState = createInitialState();
meleeDrawBoomerangState.players.P1.position = { x: 2, y: 2 };
meleeDrawBoomerangState.players.P2.position = { x: 3, y: 2 };
meleeDrawBoomerangState.players.P1.hand = [{ instanceId: 'melee-draw-boomerang', cardId: 'boomerang-draw' }];
meleeDrawBoomerangState.players.P1.deck = [{ instanceId: 'existing-deck-card', cardId: 'attack-2' }];
const beginMeleeDrawBoomerang = applyCommand(meleeDrawBoomerangState, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'melee-draw-boomerang' });
assert.equal(beginMeleeDrawBoomerang.ok, true);
if (beginMeleeDrawBoomerang.ok) {
  const resolvedMeleeDrawBoomerang = applyCommand(beginMeleeDrawBoomerang.state, { type: 'boomerang-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(resolvedMeleeDrawBoomerang.ok, true);
  if (resolvedMeleeDrawBoomerang.ok) {
    assert.equal(resolvedMeleeDrawBoomerang.state.players.P2.hp, 22, 'The Boomerang Draw Reward retains the melee damage and Action cost.');
    assert.equal([...resolvedMeleeDrawBoomerang.state.players.P1.hand, ...resolvedMeleeDrawBoomerang.state.players.P1.deck, ...resolvedMeleeDrawBoomerang.state.players.P1.discard].some((card) => card.cardId === 'boomerang-draw'), false, 'Every Boomerang variant is Removed after melee use.');
  }
}

const movementUndoState = createInitialState();
movementUndoState.objects = [];
movementUndoState.players.P1.position = { x: 2, y: 2 };
movementUndoState.players.P2.position = { x: 8, y: 7 };
movementUndoState.players.P1.movementRemaining = 3;
const movementUndoMoved = applyGameCommand(movementUndoState, { type: 'move', playerId: 'P1', to: { x: 3, y: 2 } });
assert.equal(movementUndoMoved.ok, true);
if (movementUndoMoved.ok) {
  assert.ok(movementUndoMoved.state.movementUndo, 'Spending movement creates a movement cancellation snapshot.');
  const movementUndone = applyGameCommand(movementUndoMoved.state, { type: 'cancel-movement', playerId: 'P1' });
  assert.equal(movementUndone.ok, true);
  if (movementUndone.ok) {
    assert.deepEqual(movementUndone.state.players.P1.position, { x: 2, y: 2 }, 'Cancel movement restores the position before movement began.');
    assert.equal(movementUndone.state.players.P1.movementRemaining, 3, 'Cancel movement restores spent MOV.');
    assert.equal(movementUndone.state.movementUndo, null, 'A restored movement cannot be cancelled repeatedly.');
  }
  movementUndoMoved.state.players.P1.actionsRemaining -= 1;
  assert.equal(applyGameCommand(movementUndoMoved.state, { type: 'cancel-movement', playerId: 'P1' }).ok, false, 'Movement cannot be reverted after an Action was used.');
}

const dashMovementUndoState = createInitialState();
dashMovementUndoState.objects = [];
dashMovementUndoState.players.P1.position = { x: 2, y: 2 };
dashMovementUndoState.players.P2.position = { x: 8, y: 7 };
dashMovementUndoState.players.P1.freeMoveUsed = true;
dashMovementUndoState.players.P1.hand = [{ instanceId: 'dash-undo-cost', cardId: 'attack-2' }];
const dashUndoStarted = applyGameCommand(dashMovementUndoState, { type: 'dash', playerId: 'P1' });
const dashUndoPaid = dashUndoStarted.ok ? applyGameCommand(dashUndoStarted.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'dash-undo-cost' }) : dashUndoStarted;
const dashUndoMoved = dashUndoPaid.ok ? applyGameCommand(dashUndoPaid.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 2 } }) : dashUndoPaid;
assert.equal(dashUndoMoved.ok, true);
if (dashUndoMoved.ok) {
  const dashMovementUndone = applyGameCommand(dashUndoMoved.state, { type: 'cancel-movement', playerId: 'P1' });
  assert.equal(dashMovementUndone.ok, true, 'Dash movement can be reverted before its movement is exhausted.');
  if (dashMovementUndone.ok) {
    assert.equal(dashMovementUndone.state.phase, 'dashing');
    assert.deepEqual(dashMovementUndone.state.players.P1.position, { x: 2, y: 2 });
    assert.equal(dashMovementUndone.state.players.P1.movementRemaining, 2, 'Dash rollback restores all additional movement to its pre-movement amount.');
  }
}

const gamblerCombatState = createInitialState() as any;
gamblerCombatState.objects = [];
gamblerCombatState.players.P1.position = { x: 2, y: 2 };
gamblerCombatState.players.P2.position = { x: 3, y: 2 };
gamblerCombatState.players.P1.hand = [{ instanceId: 'gambler-attack', cardId: 'attack-2' }];
gamblerCombatState.players.P2.hand = [{ instanceId: 'gambler-defend', cardId: 'defend-1' }];
gamblerCombatState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-gambler'], currentQuest: { id: 'the-gambler', announcedRound: 1, endsAfterRound: 3, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null };
const gamblerAttack = applyCommand(gamblerCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'gambler-attack', targetId: 'P2' });
assert.equal(gamblerAttack.ok, true);
if (gamblerAttack.ok) {
  assert.equal((gamblerAttack.state as any).questPhases.currentQuest.progress.P1, 1, 'An Attack Card played into its owner\'s Discard scores for The Gambler.');
  const gamblerDefend = applyCommand(gamblerAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'gambler-defend' });
  assert.equal(gamblerDefend.ok, true);
  if (gamblerDefend.ok) assert.equal((gamblerDefend.state as any).questPhases.currentQuest.progress.P2, 1, 'A Defend Card played during an enemy Attack scores for its owner.');
}

const gamblerRemovedState = createInitialState() as any;
gamblerRemovedState.players.P1.hand = [{ instanceId: 'removed-monarch', cardId: 'monarch-flush' }];
gamblerRemovedState.players.P2.hand = [{ instanceId: 'hidden-opponent-card', cardId: 'attack-2' }];
gamblerRemovedState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-gambler'], currentQuest: { id: 'the-gambler', announcedRound: 1, endsAfterRound: 3, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null };
const playedMonarch = applyCommand(gamblerRemovedState, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'removed-monarch' });
assert.equal(playedMonarch.ok, true);
if (playedMonarch.ok) {
  assert.equal(playedMonarch.state.players.P1.actionsRemaining, 2, 'Monarch Flush consumes no Action.');
  assert.equal(playedMonarch.state.players.P2.hand[0].revealedToOpponent, true, 'Monarch Flush reveals every opponent Hand.');
  assert.equal([...playedMonarch.state.players.P1.hand, ...playedMonarch.state.players.P1.deck, ...playedMonarch.state.players.P1.discard].some((card) => card.cardId === 'monarch-flush'), false, 'Monarch Flush is Removed from the game after play.');
  assert.equal((playedMonarch.state as any).questPhases.currentQuest.progress.P1 ?? 0, 0, 'Removed Cards do not score for The Gambler.');
}

const gamblerBoomerangDiscard = createInitialState() as any;
gamblerBoomerangDiscard.phase = 'choosing-end-discard';
gamblerBoomerangDiscard.players.P1.hand = [{ instanceId: 'gambler-boomerang', cardId: 'boomerang' }];
gamblerBoomerangDiscard.questPhases = { actionDamageByPlayer: {}, usedQuestIds: ['the-gambler'], currentQuest: { id: 'the-gambler', announcedRound: 1, endsAfterRound: 3, winners: [], progress: {} }, lastQuestWinners: [], progression: {}, phaseReward: null };
const redirectedBoomerang = applyCommand(gamblerBoomerangDiscard, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'gambler-boomerang' });
assert.equal(redirectedBoomerang.ok, true);
if (redirectedBoomerang.ok) {
  assert.equal(redirectedBoomerang.state.players.P1.discard.some((card) => card.cardId === 'boomerang'), false);
  assert.equal((redirectedBoomerang.state as any).questPhases.currentQuest?.progress.P1 ?? 0, 0, 'Boomerang redirected into the Deck does not count as a discard.');
}

const johnSetupState = createHotseatTestState(false, 'john-christ', 2, 'dummy');
assert.deepEqual(STARTING_DECKS['john-christ'].defaults, ['cleanse', 'blessed-light', 'repent', 'blessed-block', 'feed-the-spirit', 'thorns', 'blessed-prayer', 'fear-the-justice', 'inner-peace']);
assert.equal(STARTING_DECKS['john-christ'].reserve, 'blessed-prayer');
assert.deepEqual(STARTING_DECKS['john-christ'].attackFocus, ['enforce', 'blessed-might']);
assert.deepEqual(STARTING_DECKS['john-christ'].defendFocus, ['blessed-swiftness', 'resurrection']);
assert.deepEqual(STARTING_DECKS['john-christ'].perkPhase, ['mind-blast', 'spirit-guardian']);
assert.equal(johnSetupState.phase, 'choosing-focus', 'John follows the standard opening Focus setup.');
const johnAttackFocus = applyGameCommand(johnSetupState, { type: 'choose-focus', playerId: 'P1', focus: 'attack' });
assert.equal(johnAttackFocus.ok, true);
if (!johnAttackFocus.ok) throw new Error(johnAttackFocus.error);
const johnFocusCard = applyGameCommand(johnAttackFocus.state, { type: 'choose-focus-card', playerId: 'P1', cardId: 'enforce' });
assert.equal(johnFocusCard.ok, true);
if (!johnFocusCard.ok) throw new Error(johnFocusCard.error);
const johnState = johnFocusCard.state;
const john = johnState.players.P1;
assert.equal(john.maxHp, 14);
assert.equal(john.moveRange, 3);
assert.equal(john.attackRange, 3);
assert.equal(john.hand.length, 3, 'John starts with the standard three-Card opening Hand.');
assert.equal(john.hand.some((card) => card.cardId === 'blessed-prayer'), true, 'Blessed Prayer is always John\'s reserve Card in the opening Hand.');
assert.equal(john.deck.at(-1)?.cardId, 'enforce', 'John places the selected Attack Focus Card on top of his Deck.');
const johnOpeningIds = [...john.hand, ...john.deck].map((card) => card.cardId);
for (const cardId of ['cleanse', 'blessed-light', 'repent', 'blessed-block', 'feed-the-spirit', 'thorns', 'blessed-prayer', 'fear-the-justice', 'inner-peace', 'enforce'] as CardTypeId[]) assert.equal(johnOpeningIds.includes(cardId), true, `${cardId} belongs to John's opening Deck after Attack Focus.`);
for (const excluded of ['blessed-might', 'blessed-swiftness', 'resurrection', 'mind-blast', 'spirit-guardian'] as CardTypeId[]) assert.equal(johnOpeningIds.includes(excluded), false, `${excluded} remains sidelined for a later Focus or Phase choice.`);
const johnPhaseRewardState = structuredClone(johnState) as any;
johnPhaseRewardState.phase = 'choosing-phase-card';
johnPhaseRewardState.questPhases = { actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: null, lastQuestWinners: ['P1'], progression: { P1: { initialFocus: 'attack', chosenFocusCard: 'enforce' } }, phaseReward: { phase: 1, pendingPlayerIds: ['P1'] }, turnStartedOnHighGround: {}, captureTheFlag: null, objectEffectsThisTurn: {}, objectRespawns: [] };
const johnPhaseOneChoice = applyGameCommand(johnPhaseRewardState, { type: 'phase-card-choice', playerId: 'P1', cardId: 'blessed-swiftness' });
assert.equal(johnPhaseOneChoice.ok, true, 'John can select a newer Defend Card during the Phase 1 reward without command validation rejecting its Card ID.');
if (johnPhaseOneChoice.ok) {
  assert.equal(johnPhaseOneChoice.state.phase, 'choosing-phase-card');
  const johnPhaseDestination = applyGameCommand(johnPhaseOneChoice.state, { type: 'phase-card-destination', playerId: 'P1', destination: 'hand' });
  assert.equal(johnPhaseDestination.ok, true);
  if (johnPhaseDestination.ok) assert.equal(johnPhaseDestination.state.players.P1.hand.some((card) => card.cardId === 'blessed-swiftness'), true, 'Phase 1 winner can add Blessed Swiftness directly to Hand.');
}
john.movementRemaining = 3;
john.stoicShell = true;
john.stoicShellStacks = 2;
dealDamage(johnState, john, 2);
assert.equal(john.hp, 12);
assert.equal(john.spiritForm, true);
assert.equal(john.attackRange, 1, 'Spirit Form gives John Christ melee Attack Range 1.');
assert.equal(john.movementRemaining, 1, 'Entering Spirit Form caps unspent movement at 1.');
assert.equal(john.stoicShell, false, 'HP Damage removes Stoic Shell.');
assert.equal(john.stoicShellStacks, 0, 'HP Damage removes every Stoic Shell Stack at once.');
assert.equal(john.hand.filter((card) => card.cardId === 'judgement').length, 1, 'Entering Spirit Form adds exactly one Judgement to John\'s Hand.');
dealDamage(johnState, john, 1);
assert.equal(john.hand.filter((card) => card.cardId === 'judgement').length, 1, 'Taking more Damage while already in Spirit Form cannot add a second Judgement.');

const judgementPaymentState = structuredClone(johnState);
judgementPaymentState.phase = 'choosing-guard-discard';
const judgementPayment = judgementPaymentState.players.P1.hand.find((card) => card.cardId === 'judgement')!;
assert.equal(applyGameCommand(judgementPaymentState, { type: 'discard-card', playerId: 'P1', cardInstanceId: judgementPayment.instanceId }).ok, false, 'Judgement cannot pay for Guard.');
judgementPaymentState.phase = 'choosing-dash-discard';
assert.equal(applyGameCommand(judgementPaymentState, { type: 'discard-card', playerId: 'P1', cardInstanceId: judgementPayment.instanceId }).ok, false, 'Judgement cannot pay for Dash.');

const judgementExpiryState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
judgementExpiryState.players.P1.hand = [{ instanceId: 'judgement-expiry', cardId: 'judgement' }];
const judgementExpiry = applyGameCommand(judgementExpiryState, { type: 'end-turn', playerId: 'P1' });
assert.equal(judgementExpiry.ok, true);
if (judgementExpiry.ok) assert.equal(judgementExpiry.state.players.P1.hand.some((card) => card.cardId === 'judgement'), false, 'Unused Judgement is automatically Removed at the end of John\'s turn.');

const judgementCombatState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
judgementCombatState.objects = [];
judgementCombatState.players.P1.position = { x: 2, y: 2 };
judgementCombatState.players.P2.position = { x: 3, y: 2 };
judgementCombatState.players.P1.spiritForm = true;
judgementCombatState.players.P1.attackRange = 1;
judgementCombatState.players.P1.hand = [{ instanceId: 'judgement-combat', cardId: 'judgement' }];
const judgementAttack = applyGameCommand(judgementCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'judgement-combat', targetId: 'P2' });
assert.equal(judgementAttack.ok, true);
if (judgementAttack.ok) {
  const judgementResult = applyCommand(judgementAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(judgementResult.ok, true);
  if (judgementResult.ok) {
    assert.equal(judgementResult.state.players.P1.stoicShell, true, 'Winning combat with Judgement grants Stoic Shell.');
    assert.equal([...judgementResult.state.players.P1.hand, ...judgementResult.state.players.P1.deck, ...judgementResult.state.players.P1.discard].some((card) => card.cardId === 'judgement'), false, 'Used Judgement is Removed instead of entering Deck or Discard.');
  }
}

const feedSpiritScalingState = createHotseatTestState(true, 'dummy', 2, 'john-christ');
feedSpiritScalingState.objects = [];
feedSpiritScalingState.players.P1.position = { x: 2, y: 2 };
feedSpiritScalingState.players.P2.position = { x: 3, y: 2 };
feedSpiritScalingState.players.P1.hand = [{ instanceId: 'feed-scaling-attack', cardId: 'attack-3' }];
feedSpiritScalingState.players.P2.hp = 10;
feedSpiritScalingState.players.P2.hand = [{ instanceId: 'feed-scaling-defense', cardId: 'feed-the-spirit' }, { instanceId: 'feed-scaling-blessing', cardId: 'blessing-light' }];
const feedScalingAttack = applyGameCommand(feedSpiritScalingState, { type: 'attack', playerId: 'P1', cardInstanceId: 'feed-scaling-attack', targetId: 'P2' });
assert.equal(feedScalingAttack.ok, true);
if (feedScalingAttack.ok) {
  const feedScalingDefense = applyCommand(feedScalingAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'feed-scaling-defense' });
  assert.equal(feedScalingDefense.ok, true);
  if (feedScalingDefense.ok) {
    assert.equal(feedScalingDefense.state.players.P2.hp, 9, 'Feed the Spirit first restores 2 HP after John loses 3 HP from combat Damage.');
    const feedScalingChoice = applyGameCommand(feedScalingDefense.state, { type: 'feed-spirit-decision', playerId: 'P2', cardInstanceId: 'feed-scaling-blessing' });
    assert.equal(feedScalingChoice.ok, true);
    if (feedScalingChoice.ok) assert.equal(feedScalingChoice.state.players.P2.hp, 12, 'Removing a Blessing restores the exact 3 HP lost from combat Damage.');
  }
}
johnState.objects = [];
john.position = { x: 2, y: 2 };
johnState.players.P2.position = { x: 4, y: 2 };
john.hand = [{ instanceId: 'spirit-range-test', cardId: 'attack-2' }];
assert.equal(applyGameCommand(johnState, { type: 'attack', playerId: 'P1', cardInstanceId: 'spirit-range-test', targetId: 'P2' }).ok, false, 'Spirit Form cannot attack a target two Squares away.');
johnState.players.P2.position = { x: 7, y: 7 };
johnState.objects = [{ id: 'spirit-column', name: 'Arena Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 2 } }];
john.movementRemaining = 1;
const spiritOntoColumn = applyGameCommand(johnState, { type: 'move', playerId: 'P1', to: { x: 3, y: 2 } });
assert.equal(spiritOntoColumn.ok, true, 'Spirit Form can move through Wall Objects such as Arena Columns.');
if (!spiritOntoColumn.ok) throw new Error(spiritOntoColumn.error);
assert.equal(spiritOntoColumn.state.players.P1.movementRemaining, 1, 'Entering an Object-occupied Square in Spirit Form refunds the spent MOV.');
assert.equal(spiritOntoColumn.state.players.P1.spiritObjectUnderfoot, 'spirit-column');
assert.equal(applyGameCommand(spiritOntoColumn.state, { type: 'end-turn', playerId: 'P1' }).ok, false, 'Spirit Form cannot end its turn while sharing a Square with an Object.');
const spiritPastColumn = applyGameCommand(spiritOntoColumn.state, { type: 'move', playerId: 'P1', to: { x: 4, y: 2 } });
assert.equal(spiritPastColumn.ok, true, 'Spirit Form can continue beyond an occupied Object Square.');
if (!spiritPastColumn.ok) throw new Error(spiritPastColumn.error);
assert.equal(spiritPastColumn.state.players.P1.movementRemaining, 0);
assert.equal(spiritPastColumn.state.players.P1.spiritObjectUnderfoot, null);
const johnSpiritEnd = applyGameCommand(spiritPastColumn.state, { type: 'end-turn', playerId: 'P1' });
assert.equal(johnSpiritEnd.ok, true);
if (johnSpiritEnd.ok) {
  assert.equal(johnSpiritEnd.state.players.P1.spiritForm, false);
  assert.equal(johnSpiritEnd.state.players.P1.attackRange, 3, 'Leaving Spirit Form restores John Christ’s Attack Range to 3.');
}

const johnOverlapState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
johnOverlapState.objects = [];
johnOverlapState.players.P1.position = { x: 2, y: 2 };
johnOverlapState.players.P2.position = { x: 3, y: 2 };
johnOverlapState.players.P1.spiritForm = true;
johnOverlapState.players.P1.movementRemaining = 1;
const johnEnteredEnemy = applyGameCommand(johnOverlapState, { type: 'move', playerId: 'P1', to: { x: 3, y: 2 } });
assert.equal(johnEnteredEnemy.ok, true);
if (johnEnteredEnemy.ok) {
  assert.equal(johnEnteredEnemy.state.players.P1.movementRemaining, 1, 'Entering an enemy Square refunds its spent Movement.');
  assert.equal(johnEnteredEnemy.state.players.P1.spiritEnemyUnderfoot, 'P2');
  assert.equal(johnEnteredEnemy.state.players.P2.spiritSiphonedMovement, 1, 'The first Spirit Form crossing siphons 1 MOV from that enemy.');
  assert.equal(effectiveMoveRange(johnEnteredEnemy.state.players.P2), 1, 'The siphoned enemy has -1 MOV until the end of their turn.');
  assert.deepEqual(johnEnteredEnemy.state.players.P1.spiritSiphonedEnemyIds, ['P2'], 'John tracks enemies already siphoned this turn.');
  assert.equal(applyGameCommand(johnEnteredEnemy.state, { type: 'end-turn', playerId: 'P1' }).ok, false, 'Spirit Form cannot end its turn on an occupied Square.');
  const johnLeftEnemy = applyGameCommand(johnEnteredEnemy.state, { type: 'move', playerId: 'P1', to: { x: 4, y: 2 } });
  assert.equal(johnLeftEnemy.ok, true);
  if (johnLeftEnemy.ok) {
    assert.equal(johnLeftEnemy.state.players.P1.movementRemaining, 0);
    assert.equal(johnLeftEnemy.state.players.P1.spiritEnemyUnderfoot, null);
    johnLeftEnemy.state.players.P1.movementRemaining = 1;
    const johnCrossedSameEnemyAgain = applyGameCommand(johnLeftEnemy.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 2 } });
    assert.equal(johnCrossedSameEnemyAgain.ok, true);
    if (johnCrossedSameEnemyAgain.ok) assert.equal(johnCrossedSameEnemyAgain.state.players.P2.spiritSiphonedMovement, 1, 'Spirit Form can siphon each enemy only once per turn.');
  }
}

const siphonExpiryState = createHotseatTestState(true, 'dummy', 2, 'john-christ');
siphonExpiryState.players.P1.spiritSiphonedMovement = 1;
assert.equal(effectiveMoveRange(siphonExpiryState.players.P1), 1);
const siphonExpired = applyGameCommand(siphonExpiryState, { type: 'end-turn', playerId: 'P1' });
assert.equal(siphonExpired.ok, true);
if (siphonExpired.ok) {
  assert.equal(siphonExpired.state.players.P1.spiritSiphonedMovement, 0, 'The siphoned MOV penalty expires when the affected character ends their turn.');
  assert.equal(effectiveMoveRange(siphonExpired.state.players.P1), 2);
}

const cumulativeSpiritState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
cumulativeSpiritState.objects = [{ id: 'cumulative-box-one', name: 'Wooden Box', kind: 'wooden-box', hp: 1, maxHp: 1, position: { x: 4, y: 2 } }];
cumulativeSpiritState.players.P1.position = { x: 2, y: 2 };
cumulativeSpiritState.players.P2.position = { x: 7, y: 7 };
cumulativeSpiritState.players.P1.spiritForm = true;
cumulativeSpiritState.players.P1.attackRange = 1;
cumulativeSpiritState.players.P1.hand = [{ instanceId: 'cumulative-pinned', cardId: 'pinned', revealedToOpponent: true }, { instanceId: 'cumulative-attack-one', cardId: 'attack-2' }];
cumulativeSpiritState.players.P1.pinnedStacks = 1;
const cumulativeFreeMove = applyGameCommand(cumulativeSpiritState, { type: 'free-move', playerId: 'P1' });
assert.equal(cumulativeFreeMove.ok, true);
if (!cumulativeFreeMove.ok) throw new Error(cumulativeFreeMove.error);
assert.equal(cumulativeFreeMove.state.players.P1.movementRemaining, 1, 'Spirit Form has at most 1 immediately spendable MOV.');
assert.equal(cumulativeFreeMove.state.players.P1.johnCumulativeMovementRemaining, 2, 'Pinned reduces John\'s cumulative movement from 3 to 2 before affecting Spirit movement.');
const cumulativeSpiritMove = applyGameCommand(cumulativeFreeMove.state, { type: 'move', playerId: 'P1', to: { x: 3, y: 2 } });
assert.equal(cumulativeSpiritMove.ok, true);
if (!cumulativeSpiritMove.ok) throw new Error(cumulativeSpiritMove.error);
assert.equal(cumulativeSpiritMove.state.players.P1.spiritMovementDepleted, true);
removeCard(cumulativeSpiritMove.state.players.P1, 'cumulative-pinned');
assert.equal(cumulativeSpiritMove.state.players.P1.johnCumulativeMovementRemaining, 3, 'Removing Pinned restores the cumulative pool before Spirit Form movement is settled.');
const cumulativeFirstExit = applyGameCommand(cumulativeSpiritMove.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'cumulative-attack-one', targetId: 'cumulative-box-one', targetKind: 'object' });
assert.equal(cumulativeFirstExit.ok, true);
if (!cumulativeFirstExit.ok) throw new Error(cumulativeFirstExit.error);
assert.equal(cumulativeFirstExit.state.players.P1.spiritForm, false);
assert.equal(cumulativeFirstExit.state.players.P1.movementRemaining, 2, 'A fully depleted Spirit Form charges exactly 1 against John\'s cumulative movement when the Form ends.');

const exhaustedCumulativeState = cumulativeFirstExit.state;
exhaustedCumulativeState.players.P1.johnCumulativeMovementRemaining = 1;
exhaustedCumulativeState.players.P1.movementRemaining = 1;
exhaustedCumulativeState.players.P1.actionsRemaining = 1;
exhaustedCumulativeState.players.P1.hand = [{ instanceId: 'cumulative-attack-two', cardId: 'attack-2' }];
exhaustedCumulativeState.objects = [{ id: 'cumulative-box-two', name: 'Wooden Box', kind: 'wooden-box', hp: 1, maxHp: 1, position: { x: 5, y: 2 } }];
dealDamage(exhaustedCumulativeState, exhaustedCumulativeState.players.P1, 1, false, 'P2');
assert.equal(exhaustedCumulativeState.players.P1.movementRemaining, 1, 'Entering Spirit Form grants 1 MOV independently of the remaining cumulative pool.');
const exhaustedSpiritMove = applyGameCommand(exhaustedCumulativeState, { type: 'move', playerId: 'P1', to: { x: 4, y: 2 } });
assert.equal(exhaustedSpiritMove.ok, true);
if (!exhaustedSpiritMove.ok) throw new Error(exhaustedSpiritMove.error);
const exhaustedSpiritExit = applyGameCommand(exhaustedSpiritMove.state, { type: 'attack', playerId: 'P1', cardInstanceId: 'cumulative-attack-two', targetId: 'cumulative-box-two', targetKind: 'object' });
assert.equal(exhaustedSpiritExit.ok, true);
if (!exhaustedSpiritExit.ok) throw new Error(exhaustedSpiritExit.error);
assert.equal(exhaustedSpiritExit.state.players.P1.johnCumulativeMovementRemaining, 0);
assert.equal(exhaustedSpiritExit.state.players.P1.movementRemaining, 0, 'Repeated form changes cannot restore depleted cumulative movement to normal John.');
dealDamage(exhaustedSpiritExit.state, exhaustedSpiritExit.state.players.P1, 1, false, 'P2');
assert.equal(exhaustedSpiritExit.state.players.P1.movementRemaining, 0, 'A second Spirit Form entry in the same turn grants 0 MOV after its earlier MOV and John\'s full cumulative pool were spent.');

const fearJusticeState = createHotseatTestState(true, 'john-christ', 3, 'dummy');
fearJusticeState.phase = 'active';
fearJusticeState.objects = [];
fearJusticeState.players.P1.position = { x: 3, y: 3 };
fearJusticeState.players.P2.position = { x: 2, y: 3 };
fearJusticeState.players.P3.position = { x: 4, y: 3 };
fearJusticeState.players.P1.movementRemaining = 3;
fearJusticeState.players.P1.hand = [];
fearJusticeState.players.P1.spellEcho = [null, null, { instanceId: 'fear-justice-level-3', cardId: 'fear-the-justice' }];
fearJusticeState.players.P2.hand = [{ instanceId: 'fear-defend-p2', cardId: 'defend-1' }];
fearJusticeState.players.P3.hand = [{ instanceId: 'fear-defend-p3', cardId: 'defend-1' }];
const fearJusticePlayed = applyGameCommand(fearJusticeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(fearJusticePlayed.ok, true);
if (fearJusticePlayed.ok) {
  assert.equal(fearJusticePlayed.state.players.P1.spiritForm, true, 'Fear the Justice level 1 enters Spirit Form.');
  assert.equal(fearJusticePlayed.state.players.P1.movementRemaining, 1, 'Entering Spirit Form through Fear the Justice caps unspent MOV at 1.');
  assert.equal(fearJusticePlayed.state.players.P2.hand.some((card) => card.cardId === 'panic'), true, 'Fear the Justice level 2 applies Panic to adjacent P2.');
  assert.equal(fearJusticePlayed.state.players.P3.hand.some((card) => card.cardId === 'panic'), true, 'Fear the Justice level 2 applies Panic to adjacent P3.');
  assert.deepEqual(fearJusticePlayed.state.players.P2.panicAnimationSourceIds, ['P1'], 'Fear the Justice activates the Panic fear animation above P2.');
  assert.deepEqual(fearJusticePlayed.state.players.P3.panicAnimationSourceIds, ['P1'], 'Fear the Justice activates the Panic fear animation above P3.');
  assert.equal(fearJusticePlayed.state.forceDisarm?.targetId, 'P2', 'Fear the Justice level 3 begins sequential Defend discards with the first affected enemy.');
  const fearP2Discard = applyGameCommand(fearJusticePlayed.state, { type: 'force-disarm-discard', playerId: 'P2', cardInstanceId: 'fear-defend-p2' });
  assert.equal(fearP2Discard.ok, true);
  if (fearP2Discard.ok) {
    assert.equal(fearP2Discard.state.forceDisarm?.targetId, 'P3', 'Fear the Justice continues to the next affected enemy.');
    const fearP3Discard = applyGameCommand(fearP2Discard.state, { type: 'force-disarm-discard', playerId: 'P3', cardInstanceId: 'fear-defend-p3' });
    assert.equal(fearP3Discard.ok, true);
    if (fearP3Discard.ok) {
      assert.equal(fearP3Discard.state.phase, 'active');
      assert.equal(fearP3Discard.state.forceDisarm, null);
    }
  }
}

const innerPeaceState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
innerPeaceState.players.P1.spiritForm = true;
innerPeaceState.players.P1.attackRange = 1;
innerPeaceState.players.P1.hand = [
  { instanceId: 'inner-peace-pinned', cardId: 'pinned', revealedToOpponent: true },
  { instanceId: 'inner-peace-headache', cardId: 'headache', revealedToOpponent: true },
];
innerPeaceState.players.P1.pinnedStacks = 1;
innerPeaceState.players.P1.deck = [{ instanceId: 'inner-peace-burning-deck', cardId: 'burning' }];
innerPeaceState.players.P1.discard = [{ instanceId: 'inner-peace-exhaust-discard', cardId: 'exhaust' }];
innerPeaceState.players.P1.spellEcho = [null, null, { instanceId: 'inner-peace-level-3', cardId: 'inner-peace' }];
const innerPeacePlayed = applyGameCommand(innerPeaceState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(innerPeacePlayed.ok, true);
if (innerPeacePlayed.ok) {
  assert.equal(innerPeacePlayed.state.players.P1.spiritForm, false, 'Inner Peace level 1 exits Spirit Form.');
  assert.equal(innerPeacePlayed.state.phase, 'choosing-blessed-prayer-discard', 'Inner Peace waits for the Level 1 Hand Status choice.');
  const innerPeaceChoice = applyGameCommand(innerPeacePlayed.state, { type: 'inner-peace-status-choice', playerId: 'P1', cardInstanceId: 'inner-peace-pinned' });
  assert.equal(innerPeaceChoice.ok, true);
  if (innerPeaceChoice.ok) {
    assert.equal(innerPeaceChoice.state.players.P1.hand.some((card) => card.cardId === 'pinned' || card.cardId === 'headache'), false, 'Inner Peace removes the chosen negative Hand Status and one additional random negative Hand Status at level 2.');
    assert.equal(innerPeaceChoice.state.players.P1.deck.some((card) => card.cardId === 'burning'), true, 'Level 2 prefers a remaining negative Hand Status before Deck and Discard Status Cards.');
    assert.equal(innerPeaceChoice.state.players.P1.hand.some((card) => card.cardId === 'blessing-faith' && card.revealedToOpponent), true, 'Inner Peace level 3 immediately creates revealed Blessing: Faith.');
    assert.equal(innerPeaceChoice.state.players.P1.stoicShell, true, 'Perk-created Blessing: Faith immediately grants Stoic Shell.');
  }
}

const innerPeaceNoHandState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
innerPeaceNoHandState.players.P1.hand = [];
innerPeaceNoHandState.players.P1.deck = [{ instanceId: 'inner-peace-deck-priority', cardId: 'burning' }];
innerPeaceNoHandState.players.P1.discard = [{ instanceId: 'inner-peace-discard-later', cardId: 'exhaust' }];
innerPeaceNoHandState.players.P1.spellEcho = [null, { instanceId: 'inner-peace-level-2', cardId: 'inner-peace' }, null];
const innerPeaceNoHandPlayed = applyGameCommand(innerPeaceNoHandState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(innerPeaceNoHandPlayed.ok, true);
if (innerPeaceNoHandPlayed.ok) {
  assert.equal(innerPeaceNoHandPlayed.state.players.P1.deck.some((card) => card.cardId === 'burning'), false, 'Without a negative Hand Status, Inner Peace level 2 removes one random negative Status from Deck first.');
  assert.equal(innerPeaceNoHandPlayed.state.players.P1.discard.some((card) => card.cardId === 'exhaust'), true, 'Inner Peace removes only one Level 2 negative Status and leaves lower-priority Discard Status Cards untouched.');
}

const innerPeacePositiveOnlyState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
innerPeacePositiveOnlyState.players.P1.hand = [{ instanceId: 'protected-faith', cardId: 'blessing-faith', revealedToOpponent: true }];
innerPeacePositiveOnlyState.players.P1.deck = [{ instanceId: 'protected-light', cardId: 'blessing-light', revealedToOpponent: true }];
innerPeacePositiveOnlyState.players.P1.discard = [{ instanceId: 'protected-shield', cardId: 'blessing-shield', revealedToOpponent: true }];
innerPeacePositiveOnlyState.players.P1.spellEcho = [null, { instanceId: 'inner-peace-positive-only', cardId: 'inner-peace' }, null];
const innerPeacePositiveOnlyPlayed = applyGameCommand(innerPeacePositiveOnlyState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(innerPeacePositiveOnlyPlayed.ok, true);
if (innerPeacePositiveOnlyPlayed.ok) {
  assert.equal(innerPeacePositiveOnlyPlayed.state.phase, 'active', 'Inner Peace does not open a forced choice when no negative Status exists in Hand.');
  assert.deepEqual(innerPeacePositiveOnlyPlayed.state.players.P1.hand.map((card) => card.cardId), ['blessing-faith'], 'Inner Peace protects positive Status Cards in Hand.');
  assert.deepEqual(innerPeacePositiveOnlyPlayed.state.players.P1.deck.map((card) => card.cardId), ['blessing-light'], 'Inner Peace protects positive Status Cards in Deck.');
  assert.deepEqual(innerPeacePositiveOnlyPlayed.state.players.P1.discard.map((card) => card.cardId), ['blessing-shield'], 'Inner Peace protects positive Status Cards in Discard.');
}

const mindBlastState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
mindBlastState.objects = [];
mindBlastState.players.P1.position = { x: 2, y: 2 };
mindBlastState.players.P2.position = { x: 4, y: 2 };
mindBlastState.players.P1.spellEcho = [null, null, { instanceId: 'mind-blast-level-3', cardId: 'mind-blast' }];
mindBlastState.players.P2.hand = [{ instanceId: 'mind-blast-discard', cardId: 'attack-2' }];
mindBlastState.players.P2.deck = [{ instanceId: 'mind-blast-existing-deck', cardId: 'defend-1' }];
const mindBlastPlayed = applyGameCommand(mindBlastState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(mindBlastPlayed.ok, true);
if (mindBlastPlayed.ok) {
  assert.equal(mindBlastPlayed.state.phase, 'choosing-arcane-missle-target', 'Mind Blast first waits for John to select an enemy in Range and line of sight.');
  const mindBlastTargeted = applyGameCommand(mindBlastPlayed.state, { type: 'arcane-missle-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(mindBlastTargeted.ok, true);
  if (mindBlastTargeted.ok) {
    assert.equal(mindBlastTargeted.state.phase, 'choosing-force-disarm-discard', 'Mind Blast lets the target choose the Level 1 discard before later effects resolve.');
    const hpBefore = mindBlastTargeted.state.players.P2.hp;
    const mindBlastDiscarded = applyGameCommand(mindBlastTargeted.state, { type: 'force-disarm-discard', playerId: 'P2', cardInstanceId: 'mind-blast-discard' });
    assert.equal(mindBlastDiscarded.ok, true);
    if (mindBlastDiscarded.ok) {
      assert.equal(mindBlastDiscarded.state.players.P2.hand.length, 0, 'Mind Blast level 1 discards the target-selected Card.');
      assert.equal(mindBlastDiscarded.state.players.P2.hp, hpBefore - 1, 'Mind Blast level 2 deals 1 Damage after the discard.');
      assert.deepEqual(mindBlastDiscarded.state.players.P2.deck.slice(-2).map((card) => card.cardId), ['headache', 'headache'], "Mind Blast level 3 puts 2 Headache Cards on top of the target's Deck.");
      assert.equal(mindBlastDiscarded.state.players.P2.deck.slice(-2).every((card) => card.revealedToOpponent), true, 'Both generated Headache Cards are revealed Status Cards.');
      assert.equal(mindBlastDiscarded.state.players.P2.knownTopCardId, 'headache', 'The Headache added on top is tracked as the known top Card.');
      assert.equal(mindBlastDiscarded.state.phase, 'active');
    }
  }
}

const forcedDiscardImpossibleState = createHotseatTestState(true, 'john-christ', 2, 'orkk');
forcedDiscardImpossibleState.objects = [];
forcedDiscardImpossibleState.players.P1.position = { x: 2, y: 2 };
forcedDiscardImpossibleState.players.P2.position = { x: 4, y: 2 };
forcedDiscardImpossibleState.players.P1.spellEcho = [{ instanceId: 'forced-discard-mind-blast', cardId: 'mind-blast' }, null, null];
forcedDiscardImpossibleState.players.P2.hand = [{ instanceId: 'forced-discard-headache', cardId: 'headache' }];
const forcedDiscardMindBlast = applyGameCommand(forcedDiscardImpossibleState, { type: 'use-echo-perk', playerId: 'P1', position: 1 });
assert.equal(forcedDiscardMindBlast.ok, true);
if (forcedDiscardMindBlast.ok) {
  const forcedDiscardTarget = applyGameCommand(forcedDiscardMindBlast.state, { type: 'arcane-missle-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(forcedDiscardTarget.ok, true);
  if (forcedDiscardTarget.ok) {
    assert.equal(forcedDiscardTarget.state.players.P2.hp, 24, 'Failure to satisfy an enemy Card\'s forced discard does not deal defeat or Damage.');
    assert.equal(forcedDiscardTarget.state.players.P2.hand[0]?.cardId, 'headache', 'A non-discardable Card remains in Hand when an enemy forced-discard effect has no legal target.');
    assert.equal(forcedDiscardTarget.state.phase, 'active', 'Enemy forced-discard effects resolve without ending the match when no legal Card exists.');
    assert.equal(forcedDiscardTarget.state.winner, null);
  }
}

const guardianLevelThreeState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
guardianLevelThreeState.objects = [];
guardianLevelThreeState.players.P1.position = { x: 2, y: 3 };
guardianLevelThreeState.players.P2.position = { x: 3, y: 2 };
guardianLevelThreeState.players.P1.spellEcho = [null, null, { instanceId: 'guardian-level-3', cardId: 'spirit-guardian' }];
const guardianLevelThreePlayed = applyGameCommand(guardianLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(guardianLevelThreePlayed.ok, true);
if (guardianLevelThreePlayed.ok) {
  assert.equal(guardianLevelThreePlayed.state.phase, 'choosing-spirit-guardian-square');
  const guardianPlaced = applyGameCommand(guardianLevelThreePlayed.state, { type: 'spirit-guardian-square', playerId: 'P1', to: { x: 3, y: 3 } });
  assert.equal(guardianPlaced.ok, true);
  if (guardianPlaced.ok) {
    const guardian = guardianPlaced.state.objects.find((object) => object.kind === 'spirit-guardian');
    assert.equal(guardian?.guardianLevel, 3, 'Spirit Guardian preserves its played Spell Echo level.');
    assert.equal(guardian?.hp, 999, 'Level 2+ Spirit Guardian is invincible.');
    assert.equal(guardian?.heavy, true, 'Level 2+ Spirit Guardian carries the reusable Heavy Object property.');
    guardianPlaced.state.activePlayerId = 'P2';
    guardianPlaced.state.players.P2.hand = [{ instanceId: 'guardian-penalized-attack', cardId: 'attack-2' }];
    guardianPlaced.state.players.P2.actionsRemaining = 2;
    const guardianPenaltyAttack = applyGameCommand(guardianPlaced.state, { type: 'attack', playerId: 'P2', cardInstanceId: 'guardian-penalized-attack', targetId: 'P1' });
    assert.equal(guardianPenaltyAttack.ok, true);
    if (guardianPenaltyAttack.ok) {
      assert.equal(guardianPenaltyAttack.state.pendingAttack?.attackValue, 1, 'An enemy adjacent to a level 3 Guardian has -1 Attack Card Value.');
      guardianPenaltyAttack.state.players.P1.hand = [{ instanceId: 'guardian-buffed-defense', cardId: 'defend-1' }];
      const guardianDefense = applyGameCommand(guardianPenaltyAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'guardian-buffed-defense' });
      assert.equal(guardianDefense.ok, true);
      if (guardianDefense.ok) assert.equal(guardianDefense.state.combatReveal?.defendTotal, 2, 'The Guardian owner gains +1 Defend Value while adjacent.');
    }
  }
}

const guardianDurabilityState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
guardianDurabilityState.objects = [{ id: 'guardian-wall', name: 'Spirit Guardian', kind: 'spirit-guardian', hp: 999, maxHp: 999, position: { x: 3, y: 2 }, ownerId: 'P1', guardianLevel: 2, heavy: true }];
guardianDurabilityState.players.P2.position = { x: 4, y: 2 };
guardianDurabilityState.activePlayerId = 'P2';
guardianDurabilityState.players.P2.hand = [{ instanceId: 'guardian-wall-attack', cardId: 'attack-3' }];
const guardianWallAttack = applyGameCommand(guardianDurabilityState, { type: 'attack', playerId: 'P2', cardInstanceId: 'guardian-wall-attack', targetKind: 'object', targetId: 'guardian-wall' });
assert.equal(guardianWallAttack.ok, true, 'An invincible Guardian remains a valid direct Attack Card target.');
if (guardianWallAttack.ok) assert.equal(guardianWallAttack.state.objects.some((object) => object.id === 'guardian-wall'), true, 'Level 2 Guardian ignores combat and effect Damage.');
guardianDurabilityState.phase = 'choosing-force-pull-target';
guardianDurabilityState.players.P2.position = { x: 6, y: 2 };
guardianDurabilityState.forcePull = { casterId: 'P2', level: 3, distance: 3, targetRange: 4, undo: null };
const heavyGuardianPull = applyGameCommand(guardianDurabilityState, { type: 'force-pull-target', playerId: 'P2', targetKind: 'object', targetId: 'guardian-wall' });
assert.equal(heavyGuardianPull.ok, true, 'Heavy Guardian can be targeted by pull effects.');
if (heavyGuardianPull.ok) {
  assert.deepEqual(heavyGuardianPull.state.objects.find((object) => object.id === 'guardian-wall')?.position, { x: 4, y: 2 }, 'Heavy caps a pull effect to exactly 1 Square.');
  heavyGuardianPull.state.phase = 'choosing-force-throw-target';
  heavyGuardianPull.state.forceThrow = { casterId: 'P2', level: 3, distance: 4, targetRange: 4, targetKind: null, targetId: null, undo: null };
  const heavyGuardianPushTarget = applyGameCommand(heavyGuardianPull.state, { type: 'force-throw-target', playerId: 'P2', targetKind: 'object', targetId: 'guardian-wall' });
  assert.equal(heavyGuardianPushTarget.ok, true, 'Heavy Guardian can be targeted by push effects.');
  if (heavyGuardianPushTarget.ok) {
    const heavyGuardianPush = applyGameCommand(heavyGuardianPushTarget.state, { type: 'force-throw-direction', playerId: 'P2', to: { x: 3, y: 2 } });
    assert.equal(heavyGuardianPush.ok, true);
    if (heavyGuardianPush.ok) assert.deepEqual(heavyGuardianPush.state.objects.find((object) => object.id === 'guardian-wall')?.position, { x: 3, y: 2 }, 'Heavy caps a push effect to exactly 1 Square.');
  }
}

const shieldObjectState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
shieldObjectState.objects = [{ id: 'heavy-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', hp: 3, maxHp: 3, position: { x: 3, y: 2 }, ownerId: 'P1', heavy: true }];
shieldObjectState.players.P2.position = { x: 4, y: 2 };
shieldObjectState.activePlayerId = 'P2';
shieldObjectState.players.P2.hand = [{ instanceId: 'shield-object-attack', cardId: 'attack-2' }];
const shieldObjectAttack = applyGameCommand(shieldObjectState, { type: 'attack', playerId: 'P2', cardInstanceId: 'shield-object-attack', targetKind: 'object', targetId: 'heavy-shield' });
assert.equal(shieldObjectAttack.ok, true, 'A Shield is a valid direct Attack Card target.');
if (shieldObjectAttack.ok) assert.equal(shieldObjectAttack.state.objects.some((object) => object.id === 'heavy-shield'), false, 'A direct Attack destroys the Shield without replacing it with a Box.');

const shieldPerkMovementState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
shieldPerkMovementState.objects = [{ id: 'movable-heavy-shield', name: "Da Orkk's Iron Shield", kind: 'orkk-shield', hp: 3, maxHp: 3, position: { x: 3, y: 2 }, ownerId: 'P1', heavy: true }];
shieldPerkMovementState.players.P2.position = { x: 6, y: 2 };
shieldPerkMovementState.activePlayerId = 'P2';
shieldPerkMovementState.phase = 'choosing-force-pull-target';
shieldPerkMovementState.forcePull = { casterId: 'P2', level: 3, distance: 3, targetRange: 4, undo: null };
const heavyShieldPull = applyGameCommand(shieldPerkMovementState, { type: 'force-pull-target', playerId: 'P2', targetKind: 'object', targetId: 'movable-heavy-shield' });
assert.equal(heavyShieldPull.ok, true, 'A Shield can be targeted by a pull Perk.');
if (heavyShieldPull.ok) {
  assert.deepEqual(heavyShieldPull.state.objects.find((object) => object.id === 'movable-heavy-shield')?.position, { x: 4, y: 2 }, 'Heavy caps a Shield pull to exactly 1 Square.');
  heavyShieldPull.state.phase = 'choosing-force-throw-target';
  heavyShieldPull.state.forceThrow = { casterId: 'P2', level: 3, distance: 4, targetRange: 4, targetKind: null, targetId: null, undo: null };
  const heavyShieldPushTarget = applyGameCommand(heavyShieldPull.state, { type: 'force-throw-target', playerId: 'P2', targetKind: 'object', targetId: 'movable-heavy-shield' });
  assert.equal(heavyShieldPushTarget.ok, true, 'A Shield can be targeted by a push Perk.');
  if (heavyShieldPushTarget.ok) {
    const heavyShieldPush = applyGameCommand(heavyShieldPushTarget.state, { type: 'force-throw-direction', playerId: 'P2', to: { x: 3, y: 2 } });
    assert.equal(heavyShieldPush.ok, true);
    if (heavyShieldPush.ok) assert.deepEqual(heavyShieldPush.state.objects.find((object) => object.id === 'movable-heavy-shield')?.position, { x: 3, y: 2 }, 'Heavy caps a Shield push to exactly 1 Square.');
  }
}

const guardianLevelOneState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
guardianLevelOneState.objects = [{ id: 'guardian-mortal', name: 'Spirit Guardian', kind: 'spirit-guardian', hp: 1, maxHp: 1, position: { x: 3, y: 2 }, ownerId: 'P1', guardianLevel: 1 }];
guardianLevelOneState.players.P2.position = { x: 4, y: 2 };
guardianLevelOneState.activePlayerId = 'P2';
guardianLevelOneState.players.P2.hand = [{ instanceId: 'guardian-mortal-attack', cardId: 'attack-2' }];
const guardianMortalAttack = applyGameCommand(guardianLevelOneState, { type: 'attack', playerId: 'P2', cardInstanceId: 'guardian-mortal-attack', targetKind: 'object', targetId: 'guardian-mortal' });
assert.equal(guardianMortalAttack.ok, true);
if (guardianMortalAttack.ok) assert.equal(guardianMortalAttack.state.objects.some((object) => object.id === 'guardian-mortal'), false, 'Level 1 Guardian is destroyed by a direct Attack Card.');

const guardianPerkProtectionState = createHotseatTestState(true, 'john-christ', 2, 'dummy') as any;
guardianPerkProtectionState.objects = [{ id: 'guardian-protection', name: 'Spirit Guardian', kind: 'spirit-guardian', hp: 1, maxHp: 1, position: { x: 3, y: 2 }, ownerId: 'P1', guardianLevel: 1 }];
guardianPerkProtectionState.players.P1.position = { x: 2, y: 2 };
guardianPerkProtectionState.players.P1.hp = 14;
guardianPerkProtectionState.currentGuardianPerkActionId = 1;
const firstGuardianHit = dealDamage(guardianPerkProtectionState, guardianPerkProtectionState.players.P1, 2, false, 'P2', 'perk');
assert.equal(firstGuardianHit, 1, 'An adjacent Guardian blocks 1 Perk Damage during an Action.');
const secondGuardianHit = dealDamage(guardianPerkProtectionState, guardianPerkProtectionState.players.P1, 2, false, 'P2', 'perk');
assert.equal(secondGuardianHit, 2, 'The Guardian blocks only 1 Perk Damage across all hits from the same Action.');
guardianPerkProtectionState.currentGuardianPerkActionId = 2;
const nextGuardianActionHit = dealDamage(guardianPerkProtectionState, guardianPerkProtectionState.players.P1, 2, false, 'P2', 'perk');
assert.equal(nextGuardianActionHit, 1, 'A new Perk Action refreshes the Guardian\'s 1 Damage block.');
guardianPerkProtectionState.currentGuardianPerkActionId = 3;
guardianPerkProtectionState.players.P1.position = { x: 5, y: 2 };
const pushedOutsideGuardianHit = dealDamage(guardianPerkProtectionState, guardianPerkProtectionState.players.P1, 2, true, 'P2', 'perk');
assert.equal(pushedOutsideGuardianHit, 2, 'Perk collision Damage is fully applied if John was moved outside Guardian adjacency before Damage resolves.');

const guardianAttackRemovalState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
guardianAttackRemovalState.objects = [{ id: 'guardian-owned', name: 'Spirit Guardian', kind: 'spirit-guardian', hp: 999, maxHp: 999, position: { x: 2, y: 3 }, ownerId: 'P1', guardianLevel: 3 }];
guardianAttackRemovalState.players.P1.position = { x: 2, y: 2 };
guardianAttackRemovalState.players.P2.position = { x: 3, y: 2 };
guardianAttackRemovalState.players.P1.hand = [{ instanceId: 'guardian-owner-attack', cardId: 'attack-2' }];
const guardianOwnerAttack = applyGameCommand(guardianAttackRemovalState, { type: 'attack', playerId: 'P1', cardInstanceId: 'guardian-owner-attack', targetId: 'P2' });
assert.equal(guardianOwnerAttack.ok, true);
if (guardianOwnerAttack.ok) assert.equal(guardianOwnerAttack.state.objects.some((object) => object.kind === 'spirit-guardian'), true, 'John keeps his Guardian when he uses an Attack Card.');

const guardianTurnExpiryState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
guardianTurnExpiryState.activePlayerId = 'P2';
guardianTurnExpiryState.objects = [{ id: 'guardian-expiring', name: 'Spirit Guardian', kind: 'spirit-guardian', hp: 1, maxHp: 1, position: { x: 3, y: 3 }, ownerId: 'P1', guardianLevel: 1 }];
guardianTurnExpiryState.players.P2.hand = [];
const guardianNextTurn = applyGameCommand(guardianTurnExpiryState, { type: 'end-turn', playerId: 'P2' });
assert.equal(guardianNextTurn.ok, true);
if (guardianNextTurn.ok) {
  assert.equal(guardianNextTurn.state.activePlayerId, 'P1');
  assert.equal(guardianNextTurn.state.objects.some((object) => object.id === 'guardian-expiring'), false, "A surviving Guardian is removed at the beginning of John's next turn.");
}

const blessedLightState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessedLightState.objects = [];
blessedLightState.players.P1.position = { x: 2, y: 2 };
blessedLightState.players.P2.position = { x: 4, y: 2 };
blessedLightState.players.P1.hand = [{ instanceId: 'blessed-light-test', cardId: 'blessed-light' }];
blessedLightState.players.P2.hand = [];
blessedLightState.players.P2.deck = [];
const blessedLightAttack = applyGameCommand(blessedLightState, { type: 'attack', playerId: 'P1', cardInstanceId: 'blessed-light-test', targetId: 'P2' });
assert.equal(blessedLightAttack.ok, true);
if (blessedLightAttack.ok) {
  const blessedLightResolved = applyGameCommand(blessedLightAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(blessedLightResolved.ok, true);
  if (blessedLightResolved.ok) {
    const blessedAckOne = applyGameCommand(blessedLightResolved.state, { type: 'ack-combat', playerId: 'P1' });
    assert.equal(blessedAckOne.ok, true);
    const blessedAckTwo = blessedAckOne.ok ? applyGameCommand(blessedAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : blessedAckOne;
    assert.equal(blessedAckTwo.ok, true);
    if (blessedAckTwo.ok) {
      assert.equal(blessedAckTwo.state.players.P2.deck.length, 1);
      assert.equal(blessedAckTwo.state.players.P2.deck[0].cardId, 'exhaust', 'With an empty Deck, Blessed Light places Exhaust on top as the next draw.');
      assert.equal(blessedAckTwo.state.players.P1.hand.some((card) => card.cardId === 'blessing-light'), true);
      const generatedBlessing = blessedAckTwo.state.players.P1.hand.find((card) => card.cardId === 'blessing-light')!;
      assert.equal(generatedBlessing.revealedToOpponent, true, 'Generated Blessing Cards are public while in John’s Hand.');
      assert.equal(isCardRevealedToOpponents(blessedAckTwo.state.players.P1, generatedBlessing), true);
      assert.equal(blessedAckTwo.state.players.P1.stoicShell, true, 'Creating Blessing: Light immediately grants Stoic Shell.');
    }
  }
}

const blessedBlockState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessedBlockState.objects = [];
blessedBlockState.players.P1.position = { x: 2, y: 2 };
blessedBlockState.players.P2.position = { x: 4, y: 2 };
blessedBlockState.players.P1.hand = [{ instanceId: 'blessed-light-vs-block', cardId: 'blessed-light' }];
blessedBlockState.players.P2.character = 'john-christ';
blessedBlockState.players.P2.hand = [{ instanceId: 'blessed-block-test', cardId: 'blessed-block' }];
blessedBlockState.players.P2.deck = [];
const blessedBlockAttack = applyGameCommand(blessedBlockState, { type: 'attack', playerId: 'P1', cardInstanceId: 'blessed-light-vs-block', targetId: 'P2' });
assert.equal(blessedBlockAttack.ok, true);
if (blessedBlockAttack.ok) {
  const blessedBlockOffer = applyGameCommand(blessedBlockAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'blessed-block-test' });
  assert.equal(blessedBlockOffer.ok, true);
  if (blessedBlockOffer.ok) {
    assert.equal(blessedBlockOffer.state.players.P2.hand.some((card) => card.cardId === 'blessing-shield'), false, 'Blessed Block does not create Blessing: Shield during the enemy turn.');
    assert.equal(blessedBlockOffer.state.players.P2.queuedBlessingCardIds.includes('blessing-shield'), true, 'Blessed Block queues Blessing: Shield for John’s turn start.');
    assert.equal(blessedBlockOffer.state.players.P2.stoicShell, false, 'Blessed Block does not grant Stoic Shell during the enemy turn.');
    assert.notEqual(blessedBlockOffer.state.phase, 'choosing-mythril-helmet', 'A Blessing: Shield generated by Blessed Block is unavailable during that same combat.');
    {
      const blessedBlockAckOne = applyGameCommand(blessedBlockOffer.state, { type: 'ack-combat', playerId: 'P1' });
      const blessedBlockAckTwo = blessedBlockAckOne.ok ? applyGameCommand(blessedBlockAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : blessedBlockAckOne;
      assert.equal(blessedBlockAckTwo.ok, true);
      if (blessedBlockAckTwo.ok) assert.equal(blessedBlockAckTwo.state.players.P2.deck.some((card) => card.cardId === 'exhaust'), false, 'Blessed Block cancels Blessed Light’s Attack Card effect.');
    }
  }
}

const queuedDefenseBlessingState = createHotseatTestState(false, 'magician', 2, 'john-christ');
queuedDefenseBlessingState.phase = 'active';
queuedDefenseBlessingState.pendingManaChoice = null;
queuedDefenseBlessingState.players.P2.queuedBlessingCardIds = ['blessing-shield', 'blessing-swiftness'];
queuedDefenseBlessingState.players.P2.stoicShell = false;
const queuedDefenseBlessingsAwarded = applyGameCommand(queuedDefenseBlessingState, { type: 'end-turn', playerId: 'P1' });
assert.equal(queuedDefenseBlessingsAwarded.ok, true);
if (queuedDefenseBlessingsAwarded.ok) {
  assert.equal(queuedDefenseBlessingsAwarded.state.players.P2.hand.some((card) => card.cardId === 'blessing-shield' && card.revealedToOpponent), true, 'Queued Defend Blessing: Shield enters Hand at the beginning of John’s turn.');
  assert.equal(queuedDefenseBlessingsAwarded.state.players.P2.hand.some((card) => card.cardId === 'blessing-swiftness' && card.revealedToOpponent), true, 'Queued Defend Blessing: Swiftness enters Hand at the beginning of John’s turn.');
  assert.equal(queuedDefenseBlessingsAwarded.state.players.P2.stoicShell, true, 'Turn-start Defend Blessing creation grants Stoic Shell.');
  assert.equal(queuedDefenseBlessingsAwarded.state.players.P2.queuedBlessingCardIds.length, 0, 'Awarded Defend Blessings leave the queue.');
}

const thornsState = createHotseatTestState(false, 'magician', 2, 'john-christ');
thornsState.objects = [];
thornsState.phase = 'active';
thornsState.pendingManaChoice = null;
thornsState.players.P1.position = { x: 2, y: 2 };
thornsState.players.P2.position = { x: 3, y: 2 };
thornsState.players.P1.hand = [{ instanceId: 'attack-vs-thorns', cardId: 'grimoire-cleanse' }];
thornsState.players.P1.movementRemaining = 2;
thornsState.players.P2.hand = [{ instanceId: 'thorns-test', cardId: 'thorns' }];
const attackerHpBeforeThorns = thornsState.players.P1.hp;
const thornsAttack = applyGameCommand(thornsState, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-vs-thorns', targetId: 'P2' });
assert.equal(thornsAttack.ok, true, thornsAttack.ok ? '' : thornsAttack.error);
if (thornsAttack.ok) {
  const thornsCombat = applyGameCommand(thornsAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'thorns-test' });
  assert.equal(thornsCombat.ok, true);
  if (thornsCombat.ok) {
    assert.equal(thornsCombat.state.players.P1.hp, attackerHpBeforeThorns - 1, 'Thorns deals 1 Damage to the Attacker before the combat result is acknowledged.');
    const thornsAckOne = applyGameCommand(thornsCombat.state, { type: 'ack-combat', playerId: 'P1' });
    const thornsAckTwo = thornsAckOne.ok ? applyGameCommand(thornsAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : thornsAckOne;
    assert.equal(thornsAckTwo.ok, true);
    if (thornsAckTwo.ok) {
      assert.equal(thornsAckTwo.state.players.P1.hp, attackerHpBeforeThorns - 1, 'Thorns deals 1 Damage to the Attacker before combat.');
      assert.equal(thornsAckTwo.state.players.P2.spiritForm, true, 'Combat Damage causes John to enter Spirit Form.');
      assert.equal(thornsAckTwo.state.players.P1.hand.some((card) => card.cardId === 'burning'), false, 'Thorns no longer applies Burning.');
      assert.equal(thornsAckTwo.state.players.P1.movementRemaining, 0, 'Thorns annuls the Attacker\'s unspent movement after John enters Spirit Form.');
    }
  }
}

const blessedSwiftnessState = createHotseatTestState(false, 'magician', 2, 'john-christ');
blessedSwiftnessState.objects = [];
blessedSwiftnessState.phase = 'active';
blessedSwiftnessState.pendingManaChoice = null;
blessedSwiftnessState.players.P1.position = { x: 2, y: 2 };
blessedSwiftnessState.players.P2.position = { x: 3, y: 2 };
blessedSwiftnessState.players.P1.movementRemaining = 2;
blessedSwiftnessState.players.P1.hand = [{ instanceId: 'attack-vs-swiftness', cardId: 'grimoire-cleanse' }];
blessedSwiftnessState.players.P2.hand = [{ instanceId: 'blessed-swiftness-test', cardId: 'blessed-swiftness' }];
const swiftnessAttack = applyGameCommand(blessedSwiftnessState, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-vs-swiftness', targetId: 'P2' });
assert.equal(swiftnessAttack.ok, true);
if (swiftnessAttack.ok) {
  const swiftnessDefense = applyGameCommand(swiftnessAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'blessed-swiftness-test' });
  assert.equal(swiftnessDefense.ok, true);
  if (swiftnessDefense.ok) {
    assert.equal(swiftnessDefense.state.players.P1.movementRemaining, 0, 'Blessed Swiftness annuls all of the attacker’s unspent MOV.');
    assert.equal(swiftnessDefense.state.players.P1.movementAnnulledByBlessedSwiftness, true, 'Blessed Swiftness displays a temporary annulled-MOV status on the affected Player.');
    assert.equal(swiftnessDefense.state.players.P2.hand.some((card) => card.cardId === 'blessing-swiftness'), false, 'Blessed Swiftness does not create its Blessing during the enemy turn.');
    assert.equal(swiftnessDefense.state.players.P2.queuedBlessingCardIds.includes('blessing-swiftness'), true, 'Blessed Swiftness queues its Blessing for John’s turn start.');
    assert.equal(effectiveMoveRange(swiftnessDefense.state.players.P2), 3, 'Queued Blessing: Swiftness grants no MOV before entering Hand.');
    assert.equal(swiftnessDefense.state.players.P2.stoicShell, false, 'Queued Blessing: Swiftness does not grant Stoic Shell early.');
  }
}

const swiftnessExpiryState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
swiftnessExpiryState.players.P1.movementAnnulledByBlessedSwiftness = true;
swiftnessExpiryState.players.P1.hand = [
  { instanceId: 'auto-swiftness', cardId: 'blessing-swiftness', revealedToOpponent: true },
  { instanceId: 'swiftness-card-1', cardId: 'blessed-light' },
  { instanceId: 'swiftness-card-2', cardId: 'cleanse' },
  { instanceId: 'swiftness-card-3', cardId: 'repent' },
  { instanceId: 'swiftness-card-4', cardId: 'enforce' },
  { instanceId: 'swiftness-card-5', cardId: 'blessed-might' },
];
assert.equal(swiftnessExpiryState.players.P1.hand.some((card) => card.cardId === 'blessing-swiftness'), true, 'Blessing: Swiftness remains in a six-Card Hand until end-turn processing actually begins.');
const swiftnessExpired = applyGameCommand(swiftnessExpiryState, { type: 'end-turn', playerId: 'P1' });
assert.equal(swiftnessExpired.ok, true);
if (swiftnessExpired.ok) {
  assert.equal(swiftnessExpired.state.players.P1.hand.some((card) => card.cardId === 'blessing-swiftness'), false, 'Blessing: Swiftness automatically leaves an over-limit Hand at end of turn.');
  assert.equal(swiftnessExpired.state.players.P1.discard.some((card) => card.cardId === 'blessing-swiftness'), false, 'Automatically discarded Blessing: Swiftness is Removed instead of entering Discard.');
  assert.notEqual(swiftnessExpired.state.phase, 'choosing-end-discard', 'Automatic removal satisfies a one-Card Hand overage before normal discard choice.');
  assert.equal(swiftnessExpired.state.players.P1.movementAnnulledByBlessedSwiftness, false, 'The temporary annulled-MOV status clears when the affected Player begins ending their turn.');
}

const resurrectionState = createHotseatTestState(false, 'magician', 2, 'john-christ');
resurrectionState.objects = [];
resurrectionState.phase = 'active';
resurrectionState.pendingManaChoice = null;
resurrectionState.players.P1.position = { x: 2, y: 2 };
resurrectionState.players.P2.position = { x: 3, y: 2 };
resurrectionState.players.P1.hand = [{ instanceId: 'attack-vs-resurrection', cardId: 'arcane-bolt' }];
resurrectionState.players.P2.hand = [{ instanceId: 'resurrection-test', cardId: 'resurrection' }];
resurrectionState.players.P2.deck = [{ instanceId: 'resurrection-draw', cardId: 'cleanse' }];
const resurrectionAttack = applyGameCommand(resurrectionState, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-vs-resurrection', targetId: 'P2' });
assert.equal(resurrectionAttack.ok, true);
if (resurrectionAttack.ok) {
  const resurrectionCombat = applyGameCommand(resurrectionAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'resurrection-test' });
  assert.equal(resurrectionCombat.ok, true);
  if (resurrectionCombat.ok) {
    assert.equal(resurrectionCombat.state.players.P2.hp, 14, 'Resurrection negates combat Damage when a Base Square is available.');
    const resurrectionAckOne = applyGameCommand(resurrectionCombat.state, { type: 'ack-combat', playerId: 'P1' });
    const resurrectionAckTwo = resurrectionAckOne.ok ? applyGameCommand(resurrectionAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : resurrectionAckOne;
    assert.equal(resurrectionAckTwo.ok, true);
    if (resurrectionAckTwo.ok) {
      assert.equal(['H4', 'H5'].includes(cellLabel(resurrectionAckTwo.state.players.P2.position)), true, 'Resurrection teleports John to an available own Base Square.');
      assert.equal(resurrectionAckTwo.state.players.P2.hp, 14, 'Resurrection preserves HP after teleporting without Stoic Shell.');
      assert.equal(resurrectionAckTwo.state.players.P2.hand.some((card) => card.instanceId === 'resurrection-draw'), true, 'Resurrection draws 1 Card.');
    }
  }
}

const blockedResurrectionState = createHotseatTestState(false, 'magician', 2, 'john-christ');
blockedResurrectionState.phase = 'active';
blockedResurrectionState.pendingManaChoice = null;
blockedResurrectionState.players.P1.position = { x: 2, y: 2 };
blockedResurrectionState.players.P2.position = { x: 3, y: 2 };
blockedResurrectionState.objects = [
  { id: 'blocked-base-h4', name: 'Wooden Box', hp: 1, maxHp: 1, position: { x: 8, y: 3 }, kind: 'wooden-box' },
  { id: 'blocked-base-h5', name: 'Wooden Box', hp: 1, maxHp: 1, position: { x: 8, y: 4 }, kind: 'wooden-box' },
];
blockedResurrectionState.players.P1.hand = [{ instanceId: 'attack-vs-blocked-resurrection', cardId: 'arcane-bolt' }];
blockedResurrectionState.players.P2.hand = [{ instanceId: 'blocked-resurrection-test', cardId: 'resurrection' }];
blockedResurrectionState.players.P2.deck = [{ instanceId: 'blocked-resurrection-draw', cardId: 'cleanse' }];
const blockedResurrectionAttack = applyGameCommand(blockedResurrectionState, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-vs-blocked-resurrection', targetId: 'P2' });
assert.equal(blockedResurrectionAttack.ok, true);
if (blockedResurrectionAttack.ok) {
  const blockedResurrectionCombat = applyGameCommand(blockedResurrectionAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'blocked-resurrection-test' });
  assert.equal(blockedResurrectionCombat.ok, true);
  if (blockedResurrectionCombat.ok) {
    assert.equal(blockedResurrectionCombat.state.players.P2.hp, 12, 'Resurrection does not negate Damage when both Base Squares are blocked.');
    const blockedAckOne = applyGameCommand(blockedResurrectionCombat.state, { type: 'ack-combat', playerId: 'P1' });
    const blockedAckTwo = blockedAckOne.ok ? applyGameCommand(blockedAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : blockedAckOne;
    assert.equal(blockedAckTwo.ok, true);
    if (blockedAckTwo.ok) assert.equal(blockedAckTwo.state.players.P2.hand.some((card) => card.instanceId === 'blocked-resurrection-draw'), true, 'Resurrection still draws 1 Card when teleportation is impossible.');
  }
}

const cleanseState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
cleanseState.objects = [];
cleanseState.players.P1.position = { x: 2, y: 2 };
cleanseState.players.P2.position = { x: 4, y: 2 };
cleanseState.players.P1.hand = [{ instanceId: 'cleanse-test', cardId: 'cleanse' }];
cleanseState.players.P2.hand = [];
const cleanseAttack = applyGameCommand(cleanseState, { type: 'attack', playerId: 'P1', cardInstanceId: 'cleanse-test', targetId: 'P2' });
assert.equal(cleanseAttack.ok, true);
if (cleanseAttack.ok) {
  const cleanseResolved = applyGameCommand(cleanseAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(cleanseResolved.ok, true);
  if (cleanseResolved.ok) {
    const cleanseAckOne = applyGameCommand(cleanseResolved.state, { type: 'ack-combat', playerId: 'P1' });
    assert.equal(cleanseAckOne.ok, true);
    const cleanseAckTwo = cleanseAckOne.ok ? applyGameCommand(cleanseAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : cleanseAckOne;
    assert.equal(cleanseAckTwo.ok, true);
    if (cleanseAckTwo.ok) {
      const burning = cleanseAckTwo.state.players.P2.hand.find((card) => card.cardId === 'burning');
      assert.ok(burning, 'Cleanse adds Burning to the target’s Hand after combat.');
      assert.equal(burning?.revealedToOpponent, true, 'The applied Burning Status is public information.');
      assert.equal(burning?.sourcePlayerId, 'P1', 'Burning remembers John as its source.');
      assert.equal(cleanseAckTwo.state.spellProjectiles.some((event) => event.style === 'cleanse-immolate' && event.targetId === 'P2'), true, 'Cleanse emits its immolate presentation on the Burning target.');
    }
  }
}

const enforceState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
enforceState.objects = [];
enforceState.players.P1.position = { x: 2, y: 2 };
enforceState.players.P2.position = { x: 4, y: 2 };
enforceState.players.P1.hand = [{ instanceId: 'enforce-test', cardId: 'enforce' }];
enforceState.players.P2.hand = [];
const enforceAttack = applyGameCommand(enforceState, { type: 'attack', playerId: 'P1', cardInstanceId: 'enforce-test', targetId: 'P2' });
assert.equal(enforceAttack.ok, true);
if (enforceAttack.ok) {
  assert.equal(enforceAttack.state.pendingAttack?.attackValue, 2, 'Enforce has Attack Value 2.');
  const enforceCombat = applyGameCommand(enforceAttack.state, { type: 'pass-defense', playerId: 'P2' });
  const enforceAckOne = enforceCombat.ok ? applyGameCommand(enforceCombat.state, { type: 'ack-combat', playerId: 'P1' }) : enforceCombat;
  const enforceAckTwo = enforceAckOne.ok ? applyGameCommand(enforceAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : enforceAckOne;
  assert.equal(enforceAckTwo.ok, true);
  if (enforceAckTwo.ok) {
    assert.equal(enforceAckTwo.state.players.P2.hand.some((card) => card.cardId === 'panic'), true, 'Enforce applies Panic after combat.');
    assert.equal(enforceAckTwo.state.players.P2.hand.some((card) => card.cardId === 'headache'), true, 'Enforce adds Headache after combat.');
    assert.deepEqual(enforceAckTwo.state.players.P2.panicAnimationSourceIds, ['P1'], 'Enforce activates the Panic fear animation above its target.');
  }
}

const panicState = createInitialState();
panicState.objects = [];
panicState.players.P1.position = { x: 4, y: 3 };
panicState.players.P2.position = { x: 8, y: 7 };
panicState.players.P1.movementRemaining = 2;
panicState.players.P1.hand = [
  { instanceId: 'panic-status-test', cardId: 'panic', revealedToOpponent: true },
  { instanceId: 'panic-attack-test', cardId: 'attack-2' },
  { instanceId: 'panic-perk-test', cardId: 'kyk' },
];
const panicMovementToSpend = panicState.players.P1.movementRemaining + effectiveMoveRange(panicState.players.P1);
assert.equal(applyCommand(panicState, { type: 'attack', playerId: 'P1', cardInstanceId: 'panic-attack-test', targetId: 'P2' }).ok, false, 'Panic prevents Attack Cards.');
assert.equal(applyCommand(panicState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'panic-perk-test', destination: 'direct' }).ok, false, 'Panic prevents Perk Cards.');
assert.equal(applyCommand(panicState, { type: 'move', playerId: 'P1', to: { x: 5, y: 3 } }).ok, false, 'Panic prevents normal movement until Free Move Removes it.');
const panicFreeMove = applyCommand(panicState, { type: 'free-move', playerId: 'P1' });
assert.equal(panicFreeMove.ok, true);
if (panicFreeMove.ok) {
  assert.equal(panicFreeMove.state.players.P1.hand.some((card) => card.cardId === 'panic'), false, 'Free Move Removes Panic.');
  assert.equal(panicFreeMove.state.players.P1.visualMovement?.path.length, panicMovementToSpend, 'Panic randomly spends existing movement bonuses plus all movement granted by Free Move.');
  assert.equal(panicFreeMove.state.players.P1.movementRemaining, 0, 'Panic spends all currently available movement.');
  panicFreeMove.state.players.P1.movementRemaining = 1;
  const laterMovement = movementPath(panicFreeMove.state, panicFreeMove.state.players.P1, { x: Math.max(1, panicFreeMove.state.players.P1.position.x - 1), y: panicFreeMove.state.players.P1.position.y });
  assert.ok(laterMovement.length <= 1, 'Additional movement gained after Panic removal remains available normally.');
}
const panicDoubleJumpState = createHotseatTestState(true, 'dummy', 'shinobi');
panicDoubleJumpState.phase = 'active'; panicDoubleJumpState.activePlayerId = 'P1'; panicDoubleJumpState.objects = [];
panicDoubleJumpState.players.P1.position = { x: 2, y: 2 }; panicDoubleJumpState.players.P2.position = { x: 3, y: 2 };
panicDoubleJumpState.players.P1.hand = [{ instanceId: 'panic-double-jump-attack', cardId: 'attack-2' }];
panicDoubleJumpState.players.P2.hand = [{ instanceId: 'panic-double-jump-defense', cardId: 'double-jump' }, { instanceId: 'panic-double-jump-status', cardId: 'panic', revealedToOpponent: true }];
const panicDoubleJumpAttack = applyGameCommand(panicDoubleJumpState, { type: 'attack', playerId: 'P1', cardInstanceId: 'panic-double-jump-attack', targetId: 'P2', targetKind: 'player' });
const panicDoubleJumpDefense = panicDoubleJumpAttack.ok ? applyGameCommand(panicDoubleJumpAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'panic-double-jump-defense' }) : panicDoubleJumpAttack;
const panicDoubleJumpAckOne = panicDoubleJumpDefense.ok ? applyGameCommand(panicDoubleJumpDefense.state, { type: 'ack-combat', playerId: 'P1' }) : panicDoubleJumpDefense;
const panicDoubleJumpAckTwo = panicDoubleJumpAckOne.ok ? applyGameCommand(panicDoubleJumpAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : panicDoubleJumpAckOne;
assert.equal(panicDoubleJumpAckTwo.ok, true);
if (panicDoubleJumpAckTwo.ok) {
  assert.notEqual(panicDoubleJumpAckTwo.state.phase, 'double-jump', 'Panic skips movement granted by a Defend Card.');
  assert.deepEqual(panicDoubleJumpAckTwo.state.players.P2.position, { x: 3, y: 2 }, 'A Panicked defender does not move with Double Jump.');
}

const blessedMightState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessedMightState.objects = [];
blessedMightState.players.P1.position = { x: 2, y: 2 };
blessedMightState.players.P2.position = { x: 3, y: 2 };
blessedMightState.players.P1.hand = [{ instanceId: 'blessed-might-test', cardId: 'blessed-might' }];
blessedMightState.players.P2.hand = [{ instanceId: 'counterspell-vs-might', cardId: 'counterspell' }];
blessedMightState.players.P2.manaPoints = 1;
const blessedMightAttack = applyGameCommand(blessedMightState, { type: 'attack', playerId: 'P1', cardInstanceId: 'blessed-might-test', targetId: 'P2' });
assert.equal(blessedMightAttack.ok, true);
if (blessedMightAttack.ok) {
  const blessedMightDefense = applyGameCommand(blessedMightAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'counterspell-vs-might' });
  assert.equal(blessedMightDefense.ok, true);
  if (blessedMightDefense.ok) {
    const mightAckOne = applyGameCommand(blessedMightDefense.state, { type: 'ack-combat', playerId: 'P1' });
    const mightAckTwo = mightAckOne.ok ? applyGameCommand(mightAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : mightAckOne;
    assert.equal(mightAckTwo.ok, true);
    if (mightAckTwo.ok) {
      assert.equal(mightAckTwo.state.players.P1.hp, 14, 'Blessed Might cancels Counterspell retaliation while retaining its Defend Value.');
      assert.equal(mightAckTwo.state.players.P1.deck.some((card) => card.cardId === 'headache'), false, 'Blessed Might cancels Counterspell Headache.');
      assert.equal(mightAckTwo.state.players.P1.hand.some((card) => card.cardId === 'blessing-might'), true, 'Blessed Might creates Blessing: Might after combat.');
    }
  }
}

const blessingMightState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessingMightState.objects = [];
blessingMightState.players.P1.position = { x: 2, y: 2 };
blessingMightState.players.P2.position = { x: 3, y: 2 };
blessingMightState.players.P1.hand = [{ instanceId: 'might-attack', cardId: 'attack-2' }, { instanceId: 'might-blessing', cardId: 'blessing-might', revealedToOpponent: true }];
blessingMightState.players.P2.hand = [];
const blessingMightAttack = applyGameCommand(blessingMightState, { type: 'attack', playerId: 'P1', cardInstanceId: 'might-attack', targetId: 'P2' });
assert.equal(blessingMightAttack.ok, true);
if (blessingMightAttack.ok) {
  const blessingMightOffer = applyGameCommand(blessingMightAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(blessingMightOffer.ok, true);
  if (blessingMightOffer.ok) {
    assert.equal(blessingMightOffer.state.phase, 'choosing-blessing-might');
    const blessingMightApplied = applyGameCommand(blessingMightOffer.state, { type: 'blessing-might-decision', playerId: 'P1', use: true });
    assert.equal(blessingMightApplied.ok, true);
    if (blessingMightApplied.ok) {
      assert.equal(blessingMightApplied.state.combatReveal?.attackTotal, 4, 'Blessing: Might adds +2 to the played Attack Card.');
      assert.equal(blessingMightApplied.state.players.P1.hand.some((card) => card.cardId === 'blessing-might'), false, 'Blessing: Might is Removed after use.');
    }
  }
}

const spiritBlessingMightState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
spiritBlessingMightState.objects = [];
spiritBlessingMightState.players.P1.position = { x: 2, y: 2 };
spiritBlessingMightState.players.P2.position = { x: 3, y: 2 };
spiritBlessingMightState.players.P1.spiritForm = true;
spiritBlessingMightState.players.P1.attackRange = 1;
spiritBlessingMightState.players.P1.hand = [{ instanceId: 'spirit-might-attack', cardId: 'attack-2' }, { instanceId: 'spirit-might-blessing', cardId: 'blessing-might', revealedToOpponent: true }];
spiritBlessingMightState.players.P2.hand = [];
const spiritMightAttack = applyGameCommand(spiritBlessingMightState, { type: 'attack', playerId: 'P1', cardInstanceId: 'spirit-might-attack', targetId: 'P2' });
assert.equal(spiritMightAttack.ok, true);
if (spiritMightAttack.ok) {
  const spiritMightCombat = applyGameCommand(spiritMightAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(spiritMightCombat.ok, true);
  if (spiritMightCombat.ok) assert.notEqual(spiritMightCombat.state.phase, 'choosing-blessing-might', 'Blessing: Might cannot be applied in combat where John attacked in Spirit Form.');
}

const repentState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
repentState.objects = [];
repentState.players.P1.position = { x: 2, y: 2 };
repentState.players.P2.position = { x: 3, y: 2 };
repentState.players.P1.hp = 2;
repentState.players.P1.hand = [{ instanceId: 'repent-test', cardId: 'repent' }];
repentState.players.P2.hand = [];
const repentAttack = applyGameCommand(repentState, { type: 'attack', playerId: 'P1', cardInstanceId: 'repent-test', targetId: 'P2' });
assert.equal(repentAttack.ok, true);
if (repentAttack.ok) {
  assert.equal(repentAttack.state.pendingAttack?.attackValue, 1, 'Repent! has Attack Value 1.');
  const repentCombat = applyGameCommand(repentAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(repentCombat.ok, true);
  if (repentCombat.ok) {
    const repentAckOne = applyGameCommand(repentCombat.state, { type: 'ack-combat', playerId: 'P1' });
    const repentAckTwo = repentAckOne.ok ? applyGameCommand(repentAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : repentAckOne;
    assert.equal(repentAckTwo.ok, true);
    if (repentAckTwo.ok) {
      assert.equal(repentAckTwo.state.players.P1.hp, 1, 'Repent! deals 1 HP Damage to John after combat.');
      assert.equal(repentAckTwo.state.players.P1.spiritForm, true, 'Surviving HP Damage from Repent! makes John enter Spirit Form.');
      assert.equal(repentAckTwo.state.players.P2.hp, 17, 'The adjacent target takes combat Damage and 2 additional Repent! Damage.');
      assert.equal(repentAckTwo.state.spellProjectiles.some((event) => event.style === 'repent-fire' && event.targetId === 'P1'), true, 'Repent! emits a flame circle centered on John.');
    }
  }
}

const blessingCombatState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessingCombatState.objects = [];
blessingCombatState.players.P1.position = { x: 2, y: 2 };
blessingCombatState.players.P2.position = { x: 3, y: 2 };
blessingCombatState.players.P1.hand = [{ instanceId: 'john-attack', cardId: 'attack-2' }, { instanceId: 'light-blessing', cardId: 'blessing-light' }];
blessingCombatState.players.P2.hand = [{ instanceId: 'target-defense', cardId: 'defend-1' }];
const blessingAttack = applyGameCommand(blessingCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'john-attack', targetId: 'P2' });
assert.equal(blessingAttack.ok, true);
if (blessingAttack.ok) {
  const blessingDefense = applyGameCommand(blessingAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'target-defense' });
  assert.equal(blessingDefense.ok, true);
  if (blessingDefense.ok) {
    assert.equal(blessingDefense.state.phase, 'choosing-blessing-light');
    const blessingApplied = applyGameCommand(blessingDefense.state, { type: 'blessing-light-decision', playerId: 'P1', use: true });
    assert.equal(blessingApplied.ok, true);
    if (blessingApplied.ok) {
      assert.equal(blessingApplied.state.players.P1.hand.some((card) => card.cardId === 'blessing-light'), false, 'Blessing: Light is Removed after use.');
      assert.equal(blessingApplied.state.combatReveal?.defendTotal, 0, 'Blessing: Light reduces the enemy Defend Card by 1.');
    }
  }
}

const blessingDiscardState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessingDiscardState.phase = 'choosing-end-discard';
blessingDiscardState.players.P1.spiritForm = true;
blessingDiscardState.players.P1.hand.push({ instanceId: 'discarded-light-blessing', cardId: 'blessing-light' });
const blessingDiscarded = applyGameCommand(blessingDiscardState, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'discarded-light-blessing' });
assert.equal(blessingDiscarded.ok, true);
if (blessingDiscarded.ok) {
  assert.equal(blessingDiscarded.state.players.P1.hand.some((card) => card.instanceId === 'discarded-light-blessing'), false);
  assert.equal(blessingDiscarded.state.players.P1.discard.some((card) => card.instanceId === 'discarded-light-blessing'), false, 'Discarding Blessing: Light Removes it instead of placing it in Discard.');
}

const blessingFaithCombatState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessingFaithCombatState.objects = [];
blessingFaithCombatState.players.P1.position = { x: 2, y: 2 };
blessingFaithCombatState.players.P2.position = { x: 3, y: 2 };
blessingFaithCombatState.players.P1.hand = [
  { instanceId: 'faith-attack', cardId: 'attack-3' },
  { instanceId: 'combat-faith', cardId: 'blessing-faith', revealedToOpponent: true },
];
blessingFaithCombatState.players.P2.hand = [{ instanceId: 'faith-thorns', cardId: 'thorns' }];
const faithAttack = applyGameCommand(blessingFaithCombatState, { type: 'attack', playerId: 'P1', cardInstanceId: 'faith-attack', targetId: 'P2' });
assert.equal(faithAttack.ok, true);
if (faithAttack.ok) {
  const faithDefense = applyGameCommand(faithAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'faith-thorns' });
  assert.equal(faithDefense.ok, true);
  if (faithDefense.ok) {
    assert.equal(faithDefense.state.phase, 'choosing-blessing-faith', 'A held Blessing: Faith is offered during combat.');
    const faithApplied = applyGameCommand(faithDefense.state, { type: 'blessing-faith-decision', playerId: 'P1', use: true });
    assert.equal(faithApplied.ok, true);
    if (faithApplied.ok) {
      assert.equal(faithApplied.state.players.P1.hp, 14, 'Blessing: Faith negates Thorns effect Damage to the attacker.');
      assert.equal(faithApplied.state.players.P2.hp, 20, 'Blessing: Faith negates combat Damage to the defender.');
      assert.equal(faithApplied.state.players.P1.hand.some((card) => card.cardId === 'blessing-faith'), false, 'Blessing: Faith is Removed after use.');
    }
  }
}

const blessingFaithExpiryState = createHotseatTestState(true, 'magician', 2, 'john-christ');
blessingFaithExpiryState.players.P1.hand = [];
blessingFaithExpiryState.players.P2.hand = [{ instanceId: 'expiring-faith', cardId: 'blessing-faith', revealedToOpponent: true }];
const blessingFaithExpired = applyGameCommand(blessingFaithExpiryState, { type: 'end-turn', playerId: 'P1' });
assert.equal(blessingFaithExpired.ok, true);
if (blessingFaithExpired.ok) assert.equal(blessingFaithExpired.state.players.P2.hand.some((card) => card.cardId === 'blessing-faith'), false, 'Unused Blessing: Faith is Removed at the beginning of its holder’s turn.');

const blessingShieldStatusState = createHotseatTestState(true, 'dummy', 2, 'john-christ');
blessingShieldStatusState.objects = [];
blessingShieldStatusState.players.P1.position = { x: 2, y: 2 };
blessingShieldStatusState.players.P2.position = { x: 3, y: 2 };
blessingShieldStatusState.players.P1.hand = [{ instanceId: 'shield-enforce', cardId: 'enforce' }];
blessingShieldStatusState.players.P2.hand = [
  { instanceId: 'shield-defense', cardId: 'defend-1' },
  { instanceId: 'status-shield', cardId: 'blessing-shield', revealedToOpponent: true },
];
const shieldStatusAttack = applyGameCommand(blessingShieldStatusState, { type: 'attack', playerId: 'P1', cardInstanceId: 'shield-enforce', targetId: 'P2' });
assert.equal(shieldStatusAttack.ok, true);
if (shieldStatusAttack.ok) {
  const shieldStatusDefense = applyGameCommand(shieldStatusAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'shield-defense' });
  assert.equal(shieldStatusDefense.ok, true);
  if (shieldStatusDefense.ok) {
    const shieldStatusApplied = applyGameCommand(shieldStatusDefense.state, { type: 'blessing-shield-decision', playerId: 'P2', use: true });
    assert.equal(shieldStatusApplied.ok, true);
    if (shieldStatusApplied.ok) {
      const shieldAckOne = applyGameCommand(shieldStatusApplied.state, { type: 'ack-combat', playerId: 'P1' });
      const shieldAckTwo = shieldAckOne.ok ? applyGameCommand(shieldAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : shieldAckOne;
      assert.equal(shieldAckTwo.ok, true);
      if (shieldAckTwo.ok) {
        assert.equal(shieldAckTwo.state.players.P2.hand.some((card) => card.cardId === 'panic'), false, 'Blessing: Shield automatically blocks the first negative Status applied during combat.');
        assert.equal(shieldAckTwo.state.players.P2.hand.some((card) => card.cardId === 'headache'), true, 'Blessing: Shield blocks exactly one Status, so Enforce still applies its second Status.');
        assert.equal(shieldAckTwo.state.players.P2.hand.some((card) => card.cardId === 'blessing-shield'), false, 'A used Blessing: Shield is Removed from the holder\'s Deck.');
      }
    }
  }
}

const blessingIds = ['blessing-light', 'blessing-prayer', 'blessing-might', 'blessing-shield', 'blessing-swiftness', 'blessing-faith'] as const;
for (const [index, blessingId] of blessingIds.entries()) {
  assert.doesNotMatch(cardDefinition({ instanceId: `blessing-text-${index}`, cardId: blessingId }).effectText ?? '', /remove(?:d)?\s+(?:after|on|when)/i, `${blessingId} relies on the default Blessing removal rule instead of repeating it.`);
  const overstack = createHotseatTestState(true, 'john-christ', 2, 'dummy');
  overstack.phase = 'choosing-end-discard';
  overstack.players.P1.spiritForm = true;
  overstack.players.P1.hand = [
    { instanceId: `overstack-blessing-${index}`, cardId: blessingId, revealedToOpponent: true },
    ...Array.from({ length: 5 }, (_, cardIndex) => ({ instanceId: `overstack-filler-${index}-${cardIndex}`, cardId: 'attack-2' as const })),
  ];
  const discarded = applyGameCommand(overstack, { type: 'discard-card', playerId: 'P1', cardInstanceId: `overstack-blessing-${index}` });
  assert.equal(discarded.ok, true, `${blessingId} can be discarded for Overstacking while John is in Spirit Form.`);
  if (discarded.ok) {
    assert.equal(discarded.state.players.P1.hand.some((card) => card.cardId === blessingId), false);
    assert.equal(discarded.state.players.P1.discard.some((card) => card.cardId === blessingId), false, `${blessingId} is Removed instead of entering Discard.`);
  }
}

const forcedBlessingDiscardState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
forcedBlessingDiscardState.players.P1.hand = [{ instanceId: 'forced-faith', cardId: 'blessing-faith', revealedToOpponent: true }];
forcedBlessingDiscardState.phase = 'choosing-force-disarm-discard';
forcedBlessingDiscardState.forceDisarm = { targetId: 'P1', mindBlastLevel: 1, mindBlastCasterId: 'P2' } as any;
const forcedBlessingDiscard = applyGameCommand(forcedBlessingDiscardState, { type: 'force-disarm-discard', playerId: 'P1', cardInstanceId: 'forced-faith' });
assert.equal(forcedBlessingDiscard.ok, true, 'A forced any-Card discard may choose a Blessing Status Card.');
if (forcedBlessingDiscard.ok) assert.equal(forcedBlessingDiscard.state.players.P1.discard.some((card) => card.cardId === 'blessing-faith'), false, 'A forcibly discarded Blessing is Removed.');

const blessingDashState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessingDashState.players.P1.freeMoveUsed = true;
blessingDashState.players.P1.spiritForm = true;
blessingDashState.players.P1.hand = [{ instanceId: 'dash-blessing', cardId: 'blessing-light', revealedToOpponent: true }];
const blessingDashStarted = applyGameCommand(blessingDashState, { type: 'dash', playerId: 'P1' });
assert.equal(blessingDashStarted.ok, false, 'Dash cannot be selected when only a Blessing is available as payment, including in Spirit Form.');

const mixedBlessingDashState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
mixedBlessingDashState.players.P1.freeMoveUsed = true;
mixedBlessingDashState.players.P1.hand = [{ instanceId: 'mixed-dash-blessing', cardId: 'blessing-light', revealedToOpponent: true }, { instanceId: 'mixed-dash-cost', cardId: 'cleanse' }];
const mixedBlessingDash = applyGameCommand(mixedBlessingDashState, { type: 'dash', playerId: 'P1' });
assert.equal(mixedBlessingDash.ok, true);
if (mixedBlessingDash.ok) {
  assert.equal(applyGameCommand(mixedBlessingDash.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'mixed-dash-blessing' }).ok, false, 'A Blessing cannot pay for Dash when another eligible Card exists.');
  assert.equal(applyGameCommand(mixedBlessingDash.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'mixed-dash-cost' }).ok, true, 'A non-Blessing Card can still pay for Dash.');
}

const spiritBlessedGuardState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
spiritBlessedGuardState.players.P1.freeMoveUsed = true;
spiritBlessedGuardState.players.P1.spiritForm = true;
spiritBlessedGuardState.players.P1.hand = [{ instanceId: 'guard-blessed-card', cardId: 'blessed-light' }];
spiritBlessedGuardState.players.P1.deck = [{ instanceId: 'guard-draw', cardId: 'attack-2' }];
const spiritBlessedGuard = applyGameCommand(spiritBlessedGuardState, { type: 'guard', playerId: 'P1' });
assert.equal(spiritBlessedGuard.ok, true);
if (spiritBlessedGuard.ok) {
  const spiritBlessedDiscarded = applyGameCommand(spiritBlessedGuard.state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'guard-blessed-card' });
  assert.equal(spiritBlessedDiscarded.ok, true, 'John can discard a Card containing Bless for Guard while in Spirit Form.');
  if (spiritBlessedDiscarded.ok) assert.equal(spiritBlessedDiscarded.state.players.P1.discard.some((card) => card.instanceId === 'guard-blessed-card'), true, 'A normal Blessed Card enters Discard when used for Guard.');
}

const blessedPrayerState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
blessedPrayerState.players.P1.hand = [{ instanceId: 'blessed-prayer-test', cardId: 'blessed-prayer' }];
blessedPrayerState.players.P1.deck = [{ instanceId: 'prayer-draw', cardId: 'attack-2' }];
blessedPrayerState.players.P1.movementRemaining = 1;
blessedPrayerState.players.P1.johnCumulativeMovementRemaining = 1;
const blessedPrayerPlayed = applyGameCommand(blessedPrayerState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'blessed-prayer-test', destination: 'direct' });
assert.equal(blessedPrayerPlayed.ok, true);
if (blessedPrayerPlayed.ok) {
  const prayer = blessedPrayerPlayed.state.players.P1.hand.find((card) => card.cardId === 'blessing-prayer');
  assert.ok(prayer, 'Blessed Prayer Level 1 creates Blessing: Prayer.');
  assert.equal(prayer?.revealedToOpponent, true, 'Blessing: Prayer is revealed to enemies.');
  assert.equal(blessedPrayerPlayed.state.players.P1.stoicShell, true, 'Creating Blessing: Prayer grants Stoic Shell.');
  const prayerUsed = applyGameCommand(blessedPrayerPlayed.state, { type: 'play-free-action', playerId: 'P1', cardInstanceId: prayer!.instanceId });
  assert.equal(prayerUsed.ok, true);
  if (prayerUsed.ok) {
    assert.equal(prayerUsed.state.players.P1.movementRemaining, 0, 'Blessing: Prayer costs 1 MOV.');
    assert.equal(prayerUsed.state.players.P1.johnCumulativeMovementRemaining, 0, 'Blessing: Prayer also spends 1 from John\'s cumulative MOV so form changes cannot restore it.');
    assert.equal(prayerUsed.state.players.P1.hand.some((card) => card.cardId === 'blessing-prayer'), false, 'Blessing: Prayer is Removed after use.');
    assert.equal(prayerUsed.state.players.P1.hand.some((card) => card.instanceId === 'prayer-draw'), true, 'Blessing: Prayer draws 1 Card.');
  }
}

const blessedPrayerThreeState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
const blessedPrayerThreeCard = blessedPrayerThreeState.players.P1.deck.find((card) => card.cardId === 'blessed-prayer')!;
blessedPrayerThreeState.players.P1.deck = blessedPrayerThreeState.players.P1.deck.filter((card) => card.instanceId !== blessedPrayerThreeCard.instanceId);
blessedPrayerThreeState.players.P1.hand = [];
blessedPrayerThreeState.players.P1.spellEcho = [null, null, blessedPrayerThreeCard];
blessedPrayerThreeState.players.P1.discard = [{ instanceId: 'chosen-prayer-discard', cardId: 'cleanse' }];
const blessedPrayerThreePlayed = applyGameCommand(blessedPrayerThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(blessedPrayerThreePlayed.ok, true);
if (blessedPrayerThreePlayed.ok) {
  assert.equal(blessedPrayerThreePlayed.state.players.P1.movementRemaining, 4, 'Blessed Prayer Level 2 grants 1 MOV after automatically resolving Free Move + Draw.');
  assert.equal(blessedPrayerThreePlayed.state.phase, 'choosing-blessed-prayer-discard');
  const prayerDiscardDrawn = applyGameCommand(blessedPrayerThreePlayed.state, { type: 'blessed-prayer-discard', playerId: 'P1', cardInstanceId: 'chosen-prayer-discard' });
  assert.equal(prayerDiscardDrawn.ok, true);
  if (prayerDiscardDrawn.ok) assert.equal(prayerDiscardDrawn.state.players.P1.hand.some((card) => card.instanceId === 'chosen-prayer-discard'), true, 'Blessed Prayer Level 3 draws the chosen Card from Discard.');
}

const prayerExpiryState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
prayerExpiryState.players.P1.hand = [{ instanceId: 'expiring-prayer', cardId: 'blessing-prayer', revealedToOpponent: true }];
const prayerExpired = applyGameCommand(prayerExpiryState, { type: 'end-turn', playerId: 'P1' });
assert.equal(prayerExpired.ok, true);
if (prayerExpired.ok) assert.equal(prayerExpired.state.players.P1.hand.some((card) => card.cardId === 'blessing-prayer'), false, 'Unused Blessing: Prayer is Removed at end of turn.');

const stoicHealState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
stoicHealState.activePlayerId = 'P2';
stoicHealState.players.P1.hp = 10;
stoicHealState.players.P1.stoicShell = true;
stoicHealState.players.P1.stoicShellStacks = 1;
const stoicHealTurn = applyGameCommand(stoicHealState, { type: 'end-turn', playerId: 'P2' });
assert.equal(stoicHealTurn.ok, true);
if (stoicHealTurn.ok) {
  assert.equal(stoicHealTurn.state.activePlayerId, 'P1');
  assert.equal(stoicHealTurn.state.players.P1.hp, 11);
  assert.equal(stoicHealTurn.state.players.P1.stoicShellStacks, 0, 'Stoic Shell no longer accumulates Stacks.');
  assert.equal(stoicHealTurn.state.players.P1.stoicShellHealAmount, 1, 'Stoic Shell restores a flat 1 HP.');
  assert.equal(stoicHealTurn.state.players.P1.stoicShell, true, 'Stoic Shell remains after restoring HP and can only be removed by HP Damage.');
  assert.equal(stoicHealTurn.state.players.P1.stoicShellHealedTurn, stoicHealTurn.state.turn, 'Stoic Shell healing emits a turn-scoped visual/message event.');
}

const fullHealthStoicState = createHotseatTestState(true, 'john-christ', 2, 'dummy');
fullHealthStoicState.activePlayerId = 'P2';
fullHealthStoicState.players.P1.hp = fullHealthStoicState.players.P1.maxHp;
fullHealthStoicState.players.P1.stoicShell = true;
fullHealthStoicState.players.P1.stoicShellStacks = 3;
const fullHealthStoicTurn = applyGameCommand(fullHealthStoicState, { type: 'end-turn', playerId: 'P2' });
assert.equal(fullHealthStoicTurn.ok, true);
if (fullHealthStoicTurn.ok) {
  assert.equal(fullHealthStoicTurn.state.players.P1.stoicShellStacks, 0, 'Legacy Stacks are cleared at turn start.');
  assert.equal(fullHealthStoicTurn.state.players.P1.stoicShell, true, 'Stoic Shell remains intact at maximum HP.');
  assert.equal(fullHealthStoicTurn.state.players.P1.stoicShellHealAmount, 0);
  assert.equal(fullHealthStoicTurn.state.players.P1.stoicShellHealedTurn, null, 'No healing animation or message is emitted at maximum HP.');
}

assert.equal(THE_TRENCH_ARENA.name, 'The Trench');
assert.deepEqual(THE_TRENCH_ARENA.pillars, ['A3', 'A6', 'H3', 'H6']);
assert.deepEqual(THE_TRENCH_ARENA.bases.P1, ['D1', 'E1']);
assert.deepEqual(THE_TRENCH_ARENA.bases.P2, ['D8', 'E8']);
assert.deepEqual(THE_TRENCH_ARENA.slideSquares, ['C2', 'F2', 'C4', 'F4', 'C5', 'F5', 'C7', 'F7']);
assert.deepEqual(THE_TRENCH_ARENA.trenchSquares, ['C4', 'D4', 'E4', 'F4', 'C5', 'D5', 'E5', 'F5']);
assert.deepEqual(THE_TRENCH_ARENA.adjacentHighgroundOnlyTargets, ['B3', 'G3', 'B6', 'G6']);
for (const label of ['B3', 'G3', 'B6', 'G6']) assert.equal(THE_TRENCH_ARENA.highgroundProtected.includes(label), true, `${label} is Highground Protected.`);
assert.equal(arenaForPlayerCount(2).id, 'nagrand', 'Nagrand remains the default 1v1 arena for online and legacy setup flows.');
assert.deepEqual(randomTrenchBoxSpawns(() => 0), ['C3', 'C6', 'B3', 'G6'], 'The minimum random rolls use C3, C6, B3, and the opposite G6 Square.');
assert.deepEqual(randomTrenchBoxSpawns(() => .999999), ['F3', 'F6', 'G3', 'B6'], 'The maximum random rolls use F3, F6, G3, and the opposite B6 Square.');
const trenchInitialBoxes = createTrenchTestState(true, 'magician', 'dummy').objects.filter((object) => object.kind === 'wooden-box');
assert.equal(trenchInitialBoxes.length, 4, 'The Trench starts with exactly four Boxes.');
const trenchInitialBoxLabels = trenchInitialBoxes.map((object) => cellLabel(object.position));
assert.equal(trenchInitialBoxLabels.filter((label) => ['C3', 'D3', 'E3', 'F3'].includes(label)).length, 1, 'The Trench spawns one Box in Group 1.');
assert.equal(trenchInitialBoxLabels.filter((label) => ['C6', 'D6', 'E6', 'F6'].includes(label)).length, 1, 'The Trench spawns one Box in Group 2.');
assert.equal(trenchInitialBoxLabels.filter((label) => ['B3', 'G3'].includes(label)).length, 1, 'The Trench spawns one Box in Group 3.');
assert.equal(trenchInitialBoxLabels.includes('B3') ? trenchInitialBoxLabels.includes('G6') : trenchInitialBoxLabels.includes('B6'), true, 'Group 4 spawns opposite the Group 3 Box.');

const trenchLineOfSightState = createTrenchTestState(true, 'spectre', 'dummy');
trenchLineOfSightState.objects = [];
assert.equal(hasLineOfSight(trenchLineOfSightState, { x: 4, y: 3 }, { x: 4, y: 1 }), false, 'The Row 3 High Ground ridge blocks line of sight from the Trench to Row 2.');
assert.equal(hasLineOfSight(trenchLineOfSightState, { x: 4, y: 3 }, { x: 4, y: 6 }), false, 'The Row 6 High Ground ridge blocks line of sight from the Trench to Row 7.');
assert.equal(hasLineOfSight(trenchLineOfSightState, { x: 4, y: 3 }, { x: 4, y: 2 }), true, 'The facing High Ground Square itself remains visible from the Trench.');

const trenchSlopeState = createTrenchTestState(true, 'magician', 'dummy');
trenchSlopeState.objects = [];
trenchSlopeState.players.P1.position = { x: 2, y: 3 }; // B4, ordinary Low Ground
trenchSlopeState.players.P1.movementRemaining = 1;
const ordinarySlideEntry = applyGameCommand(trenchSlopeState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } }); // C4 Slide
assert.equal(ordinarySlideEntry.ok, true);
if (ordinarySlideEntry.ok) assert.deepEqual(ordinarySlideEntry.state.players.P1.position, { x: 3, y: 3 }, 'Entering a Slide Square from non-High Ground causes no automatic movement.');
assert.equal(isForbiddenSlideAscent(trenchSlopeState, { x: 3, y: 1 }, { x: 3, y: 2 }), true, 'C2 Slide cannot move or be pushed upward onto C3 High Ground.');
assert.equal(isForbiddenSlideAscent(trenchSlopeState, { x: 3, y: 3 }, { x: 3, y: 2 }), true, 'C4 Slide cannot move or be pushed upward onto C3 High Ground.');
assert.equal(isForbiddenSlideAscent(trenchSlopeState, { x: 4, y: 3 }, { x: 4, y: 2 }), true, 'D4 Trench cannot move or be pushed directly onto D3 High Ground.');
assert.equal(isForbiddenSlideAscent(trenchSlopeState, { x: 4, y: 4 }, { x: 3, y: 4 }), false, 'A Trench Square may move to another non-High-Ground Square.');
assert.equal(canAttackTargetSquare(trenchSlopeState, { x: 3, y: 2 }, { x: 2, y: 2 }), true, 'B3 can be attacked from adjacent C3 High Ground.');
assert.equal(canAttackTargetSquare(trenchSlopeState, { x: 4, y: 2 }, { x: 2, y: 2 }), false, 'B3 cannot be attacked from a non-adjacent High Ground Square.');
assert.equal(canAttackTargetSquare(trenchSlopeState, { x: 2, y: 3 }, { x: 2, y: 2 }), true, 'B3 can be attacked normally from Low Ground; Highground Protection only restricts attacks originating on High Ground.');
assert.equal(canAttackTargetSquare(trenchSlopeState, { x: 2, y: 1 }, { x: 3, y: 1 }), true, 'Ordinary Highground Protection Squares keep standard targeting from Low Ground.');

const trenchPushState = createTrenchTestState(true, 'shinobi', 'dummy');
trenchPushState.objects = [];
trenchPushState.players.P1.position = { x: 3, y: 4 }; // C5, behind the pushed target
trenchPushState.players.P2.position = { x: 3, y: 3 }; // C4 Trench
trenchPushState.phase = 'choosing-force-throw-target';
trenchPushState.forceThrow = { casterId: 'P1', level: 3, distance: 3, targetRange: 2, targetKind: null, targetId: null, undo: null };
const trenchPushTarget = applyGameCommand(trenchPushState, { type: 'force-throw-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
assert.equal(trenchPushTarget.ok, true);
if (trenchPushTarget.ok) {
  const trenchPushResolved = applyGameCommand(trenchPushTarget.state, { type: 'force-throw-direction', playerId: 'P1', to: { x: 3, y: 2 } });
  assert.equal(trenchPushResolved.ok, true);
  if (trenchPushResolved.ok) assert.deepEqual(trenchPushResolved.state.players.P2.position, { x: 3, y: 3 }, 'A push cannot move a character directly from C4 Trench onto C3 High Ground.');
}

const occupiedSlideEntryState = createTrenchTestState(true, 'john-christ', 'dummy');
occupiedSlideEntryState.objects = [];
occupiedSlideEntryState.players.P1.position = { x: 4, y: 2 }; // D3 High Ground
occupiedSlideEntryState.players.P1.spiritForm = true;
occupiedSlideEntryState.players.P1.movementRemaining = 3;
occupiedSlideEntryState.players.P2.position = { x: 3, y: 3 }; // C4 Slide
const occupiedSlideEntry = applyGameCommand(occupiedSlideEntryState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } });
assert.equal(occupiedSlideEntry.ok, false, 'Even pass-through movement cannot enter an enemy-occupied Slide Square from High Ground.');

const trenchSlideState = createTrenchTestState(true, 'magician', 'dummy');
trenchSlideState.objects = [];
trenchSlideState.players.P1.position = { x: 4, y: 2 }; // D3
trenchSlideState.players.P1.movementRemaining = 1;
const trenchSlide = applyGameCommand(trenchSlideState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } }); // C4
assert.equal(trenchSlide.ok, true);
if (trenchSlide.ok) {
  assert.deepEqual(trenchSlide.state.players.P1.position, { x: 2, y: 4 }, 'D3 -> C4 automatically Slides to B5.');
  assert.equal(trenchSlide.state.players.P1.movementRemaining, 0, 'The automatic Slide spends no additional MOV and works after MOV reaches zero.');
  assert.deepEqual(trenchSlide.state.players.P1.visualMovement?.path.at(-1), { x: 2, y: 4 }, 'Slide movement is included in the movement animation path.');
  assert.equal(trenchSlide.state.objectPushAnimations.some((event) => event.callout?.playerId === 'P1' && event.callout.text === 'Slide'), true, 'Automatic Trench movement emits a Slide callout for the sliding character.');
}

const trenchObjectState = createTrenchTestState(true, 'magician', 'dummy');
trenchObjectState.objects = [{ id: 'slide-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 4 } }]; // C5
trenchObjectState.players.P1.position = { x: 3, y: 2 }; // C3
trenchObjectState.players.P1.movementRemaining = 1;
const trenchObjectSlide = applyGameCommand(trenchObjectState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } }); // C4
assert.equal(trenchObjectSlide.ok, true);
if (trenchObjectSlide.ok) {
  assert.deepEqual(trenchObjectSlide.state.players.P1.position, { x: 3, y: 4 });
  assert.deepEqual(trenchObjectSlide.state.objects.find((object) => object.id === 'slide-box')?.position, { x: 3, y: 5 }, 'A Slide pushes an Object one Square when the next Square is free.');
}

const trenchBlockedObjectState = createTrenchTestState(true, 'magician', 'dummy');
trenchBlockedObjectState.objects = [
  { id: 'slide-box-blocked', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 4 } },
  { id: 'slide-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 5 } },
];
trenchBlockedObjectState.players.P1.position = { x: 3, y: 2 };
trenchBlockedObjectState.players.P1.movementRemaining = 1;
const trenchBlockedObjectSlide = applyGameCommand(trenchBlockedObjectState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } });
assert.equal(trenchBlockedObjectSlide.ok, true);
if (trenchBlockedObjectSlide.ok) {
  assert.equal(trenchBlockedObjectSlide.state.objects.some((object) => object.id === 'slide-box-blocked'), false, 'A Slide destroys an Object that cannot be pushed.');
  assert.equal(trenchBlockedObjectSlide.state.objectPushAnimations.some((event) => event.objectId === 'slide-box-blocked' && event.destroy), true, 'Destroyed Objects emit the general destruction animation event.');
}

const trenchEnemyState = createTrenchTestState(true, 'magician', 'dummy');
trenchEnemyState.objects = [];
trenchEnemyState.players.P1.position = { x: 3, y: 2 };
trenchEnemyState.players.P1.movementRemaining = 1;
trenchEnemyState.players.P2.position = { x: 3, y: 4 };
const enemyHpBeforeSlide = trenchEnemyState.players.P2.hp;
const trenchEnemySlide = applyGameCommand(trenchEnemyState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } });
assert.equal(trenchEnemySlide.ok, true);
if (trenchEnemySlide.ok) {
  assert.equal(trenchEnemySlide.state.players.P2.hp, enemyHpBeforeSlide - 1, 'A Slide always deals 1 Damage to an enemy in the automatic destination.');
  assert.deepEqual(trenchEnemySlide.state.players.P2.position, { x: 3, y: 4 }, 'An enemy on C5 cannot be pushed upward onto C6 High Ground.');
  assert.deepEqual(trenchEnemySlide.state.players.P1.position, { x: 3, y: 3 }, 'The sliding character remains on C4 when the enemy cannot be displaced from C5.');
}

const trenchBlockedEnemyState = createTrenchTestState(true, 'magician', 'dummy');
trenchBlockedEnemyState.objects = [{ id: 'enemy-blocker', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 5 } }];
trenchBlockedEnemyState.players.P1.position = { x: 3, y: 2 };
trenchBlockedEnemyState.players.P1.movementRemaining = 1;
trenchBlockedEnemyState.players.P2.position = { x: 3, y: 4 };
const blockedEnemyHp = trenchBlockedEnemyState.players.P2.hp;
const trenchBlockedEnemySlide = applyGameCommand(trenchBlockedEnemyState, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } });
assert.equal(trenchBlockedEnemySlide.ok, true);
if (trenchBlockedEnemySlide.ok) {
  assert.equal(trenchBlockedEnemySlide.state.players.P2.hp, blockedEnemyHp - 1, 'An unpushable enemy still receives 1 Slide Damage.');
  assert.deepEqual(trenchBlockedEnemySlide.state.players.P2.position, { x: 3, y: 4 }, 'An unpushable enemy remains in place.');
  assert.deepEqual(trenchBlockedEnemySlide.state.players.P1.position, { x: 3, y: 3 }, 'The sliding character remains on the Slide Square if the enemy cannot be displaced.');
}

const spectreState = createHotseatTestState(true, 'spectre', 'dummy');
assert.equal(spectreState.players.P1.character, 'spectre');
assert.equal(spectreState.players.P1.hp, 16, 'Spectre starts with 16 HP.');
assert.equal(spectreState.players.P1.moveRange, 3, 'Spectre starts with 3 MOV.');
assert.equal(spectreState.players.P1.attackRange, 1, 'Spectre is melee Range 1.');
assert.equal(STARTING_DECKS.spectre.reserve, 'replicate');
assert.equal(STARTING_DECKS.spectre.defaults.includes('displace'), true, 'Displace is a default Spectre Attack.');
assert.equal(STARTING_DECKS.spectre.defaults.includes('solitude'), false, 'Solitude is no longer a default Spectre Attack.');
assert.deepEqual(STARTING_DECKS.spectre.attackFocus, ['soul-strike', 'solitude'], 'Solitude replaces Displace among Spectre extra Attack choices.');
for (const cardId of ['replicate', 'relocate', 'shadow-dagger', 'consume-replica', 'haunt', 'solitude', 'deja-vu', 'echo-strike', 'soul-strike', 'displace', 'devour', 'split', 'anguish', 'dispersion', 'accumulate'] as CardTypeId[]) assert.equal(cardDefinition({ instanceId: `spectre-${cardId}`, cardId }).id, cardId);
assert.equal(cardDefinition({ instanceId: 'spectre-solitude-value', cardId: 'solitude' }).value, 3, 'Solitude has 3 base ATT.');
assert.equal(cardDefinition({ instanceId: 'spectre-deja-value', cardId: 'deja-vu' }).value, 1, 'Deja Vu has 1 base ATT.');
assert.match(cardDefinition({ instanceId: 'spectre-deja-text', cardId: 'deja-vu' }).effectText!, /return Deja Vu to your Hand/, 'Deja Vu tooltip includes its no-replica return-to-Hand branch.');
assert.match(cardDefinition({ instanceId: 'spectre-echo-text', cardId: 'echo-strike' }).effectText!, /every enemy character/, 'Echo Strike targets enemy characters only.');
assert.doesNotMatch(cardDefinition({ instanceId: 'spectre-echo-friendly-fire-text', cardId: 'echo-strike' }).effectText!, /allies|Spectre/i, 'Echo Strike no longer advertises friendly fire.');
assert.match(cardDefinition({ instanceId: 'spectre-anguish-text', cardId: 'anguish' }).effectText!, /^After combat: if you suffered Damage, draw 1 Card\./, 'Anguish identifies both effects as post-combat effects.');
assert.match(cardDefinition({ instanceId: 'spectre-replicate-tooltip', cardId: 'replicate' }).levelEffects![0], /Range 2/, 'Replicate tooltip states its new Level 1 Range.');
assert.match(cardDefinition({ instanceId: 'spectre-replicate-draw-tooltip', cardId: 'replicate' }).levelEffects![0], /draw 1 Card/i, 'Replicate tooltip states its Level 1 draw.');
assert.match(cardDefinition({ instanceId: 'spectre-replicate-pull-tooltip', cardId: 'replicate' }).levelEffects![1], /Pull each enemy within Range 2 one Square/, 'Replicate Level 2 tooltip states its one-Square pull.');
assert.doesNotMatch(cardDefinition({ instanceId: 'spectre-replicate-level-two-tooltip', cardId: 'replicate' }).levelEffects![1], /Panic/, 'Replicate Level 2 no longer applies Panic.');
assert.match(cardDefinition({ instanceId: 'spectre-replicate-panic-tooltip', cardId: 'replicate' }).levelEffects![2], /add a Panic Card/i, 'Replicate Level 3 tooltip states that Panic follows the pull.');
assert.match(cardDefinition({ instanceId: 'spectre-replicate-damage-tooltip', cardId: 'replicate' }).levelEffects![2], /deal 1 Damage/i, 'Replicate Level 3 tooltip states its adjacent-enemy damage.');
assert.match(cardDefinition({ instanceId: 'spectre-relocate-tether-tooltip', cardId: 'relocate' }).levelEffects![0], /deal 1 Damage initially.*newly intersect an enemy Square/i, 'Relocate Level 1 tooltip states its tether damage.');
assert.match(cardDefinition({ instanceId: 'spectre-relocate-movement-tooltip', cardId: 'relocate' }).levelEffects![1], /gain \+1 MOV/, 'Relocate Level 2 tooltip states its movement gain.');
assert.match(cardDefinition({ instanceId: 'spectre-haunt-tooltip', cardId: 'haunt' }).levelEffects![0], /behind each enemy/i, 'Haunt Level 1 tooltip describes replica creation.');
assert.match(cardDefinition({ instanceId: 'spectre-haunt-block-tooltip', cardId: 'haunt' }).levelEffects![1], /random Block Card.*must use that Card to Block/i, 'Haunt Level 2 tooltip describes its forced Block reveal.');
assert.match(cardDefinition({ instanceId: 'spectre-shadow-trail-tooltip', cardId: 'shadow-dagger' }).levelEffects![0], /forbidden terrain/i, 'Shadow Dagger tooltip describes its trail traversal.');
assert.match(cardDefinition({ instanceId: 'spectre-shadow-movement-tooltip', cardId: 'shadow-dagger' }).levelEffects![0], /gains \+1 MOV/, 'Shadow Dagger tooltip states its Level 1 movement bonus.');
assert.match(cardDefinition({ instanceId: 'spectre-shadow-damage-tooltip', cardId: 'shadow-dagger' }).levelEffects![1], /receive 1 Damage/i, 'Shadow Dagger Level 2 tooltip states its Damage effect.');
assert.match(cardDefinition({ instanceId: 'spectre-shadow-defense-tooltip', cardId: 'shadow-dagger' }).levelEffects![2], /-1 DEF/i, 'Shadow Dagger Level 3 tooltip states its DEF penalty.');
assert.equal(cardDefinition({ instanceId: 'spectre-shadow-cloak-name', cardId: 'consume-replica' }).name, 'Shadow Cloak', 'Consume Replica is displayed as Shadow Cloak.');
assert.match(cardDefinition({ instanceId: 'spectre-shadow-cloak-level-one-tooltip', cardId: 'consume-replica' }).levelEffects![0], /Spell Immunity until the beginning of your next turn/i, 'Shadow Cloak Level 1 states its Spell Immunity duration.');
assert.match(cardDefinition({ instanceId: 'spectre-shadow-cloak-level-two-tooltip', cardId: 'consume-replica' }).levelEffects![1], /Remove all negative Status Cards and effects from your Hand/i, 'Shadow Cloak Level 2 states its Hand cleanse.');
assert.match(cardDefinition({ instanceId: 'spectre-shadow-cloak-level-three-tooltip', cardId: 'consume-replica' }).levelEffects![2], /\+1 ATT.*for each effect removed/i, 'Shadow Cloak Level 3 states its scaling ATT bonus.');
assert.doesNotMatch(cardDefinition({ instanceId: 'spectre-soul-strike-timing-tooltip', cardId: 'soul-strike' }).effectText!, /Before combat:/, 'Soul Strike no longer labels its effect as Before combat.');
assert.match(cardDefinition({ instanceId: 'spectre-soul-strike-damage-tooltip', cardId: 'soul-strike' }).effectText!, /no Cards in Hand, deal 2 additional Damage/, 'Soul Strike states its increased Damage against an empty Hand.');
assert.equal(cardDefinition({ instanceId: 'spectre-displace-value', cardId: 'displace' }).value, 2, 'Displace has 2 base ATT.');
assert.match(cardDefinition({ instanceId: 'spectre-split-origin-tooltip', cardId: 'split' }).effectText!, /Range 1 of Spectre/, 'Split states that placement is centered on actual Spectre.');
assert.equal(cardDefinition({ instanceId: 'spectre-split-tooltip', cardId: 'split' }).effectText, 'After combat, create a replica on an empty Square within Range 1 of Spectre.', 'Split uses the simplified description.');
assert.match(cardDefinition({ instanceId: 'spectre-devour-protection-tooltip', cardId: 'devour' }).effectText!, /all Damage, negative effects, and Status Cards/, 'Devour states the full scope of its combat protection.');

const solitudeShadowColumnState = createHotseatTestState(true, 'spectre', 'dummy') as any;
solitudeShadowColumnState.phase = 'active'; solitudeShadowColumnState.activePlayerId = 'P1';
solitudeShadowColumnState.players.P1.position = { x: 3, y: 3 }; solitudeShadowColumnState.players.P2.position = { x: 4, y: 3 };
solitudeShadowColumnState.players.P1.hand = [{ instanceId: 'solitude-inside-column', cardId: 'solitude' }];
solitudeShadowColumnState.objects = [{ id: 'solitude-transit-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 3 } }];
solitudeShadowColumnState.spectreShadow = { casterId: 'P1', level: 1, origin: 'spectre', originPosition: { x: 3, y: 3 }, trail: [{ x: 3, y: 3 }, { x: 4, y: 3 }], undo: null };
const solitudeFromColumn = applyGameCommand(solitudeShadowColumnState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'solitude-inside-column', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(solitudeFromColumn.ok, true, 'Spectre may use Solitude while traversing a Column with Shadow Dagger.');
if (solitudeFromColumn.ok) {
  assert.equal(solitudeFromColumn.state.pendingAttack?.attackValue, 5, 'Solitude has conditional Attack Value 5 when declared.');
  const solitudeFromColumnResolved = applyCommand(solitudeFromColumn.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(solitudeFromColumnResolved.ok, true);
  if (solitudeFromColumnResolved.ok) {
    assert.equal(solitudeFromColumnResolved.state.combatReveal?.attackTotal, 5, 'The traversed Column is ignored and Solitude has Attack Value 5.');
    assert.equal(solitudeFromColumnResolved.state.combatReveal?.attackModifiers?.some((modifier) => modifier.source === 'Solitude · isolated target'), true, 'The combat preview identifies the Solitude bonus.');
  }
}

const consumeReplicaLevelThreeState = createHotseatTestState(true, 'spectre', 'dummy') as any;
consumeReplicaLevelThreeState.phase = 'active'; consumeReplicaLevelThreeState.activePlayerId = 'P1';
consumeReplicaLevelThreeState.objects = [
  { id: 'consume-replica-target', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 1 } },
  { id: 'consume-replica-target-two', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 1 } },
];
consumeReplicaLevelThreeState.players.P1.actionsRemaining = 1;
consumeReplicaLevelThreeState.players.P1.hand = [{ instanceId: 'consume-replica-level-three-exhaust', cardId: 'exhaust' }, { instanceId: 'consume-replica-level-three-pinned', cardId: 'pinned' }];
consumeReplicaLevelThreeState.players.P1.pinnedStacks = 1;
consumeReplicaLevelThreeState.players.P1.spellEcho = [null, null, { instanceId: 'consume-replica-level-three', cardId: 'consume-replica' }];
const consumeReplicaLevelThree = applyGameCommand(consumeReplicaLevelThreeState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(consumeReplicaLevelThree.ok, true, 'Shadow Cloak may be used from Spell Echo Level 3.');
if (consumeReplicaLevelThree.ok) {
  assert.equal(consumeReplicaLevelThree.state.players.P1.spectreShadowCloakActive, true, 'Shadow Cloak grants Spell Immunity.');
  assert.equal(consumeReplicaLevelThree.state.players.P1.hand.some((card: any) => ['exhaust', 'pinned', 'headache'].includes(card.cardId)), false, 'Shadow Cloak Level 2 removes all negative Hand effects, including its own Headache.');
  assert.equal(consumeReplicaLevelThree.state.players.P1.spectreAttackBonus, 3, 'Shadow Cloak Level 3 grants +1 ATT for each of the three removed effects.');
  assert.equal(consumeReplicaLevelThree.state.objects.some((object: any) => object.id === 'consume-replica-target' || object.id === 'consume-replica-target-two'), false, 'Shadow Cloak destroys all controlled replicas.');
  assert.equal(consumeReplicaLevelThree.state.objectPushAnimations.filter((event: any) => event.shadowDissolve).length, 2, 'Each consumed replica receives a shadow-dissolve animation.');
}

const consumeReplicaShieldState = createHotseatTestState(true, 'spectre', 'dummy') as any;
consumeReplicaShieldState.phase = 'active'; consumeReplicaShieldState.activePlayerId = 'P1';
consumeReplicaShieldState.objects = [{ id: 'consume-replica-level-one-target', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 1 } }];
consumeReplicaShieldState.players.P1.hand = [{ instanceId: 'consume-replica-level-one', cardId: 'consume-replica' }];
const consumeReplicaLevelOne = applyGameCommand(consumeReplicaShieldState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'consume-replica-level-one', destination: 'direct' });
assert.equal(consumeReplicaLevelOne.ok, true, 'Shadow Cloak Level 1 may be used with a replica.');
if (consumeReplicaLevelOne.ok) {
  assert.equal(consumeReplicaLevelOne.state.players.P1.spectreShadowCloakActive, true, 'Shadow Cloak Level 1 grants Spell Immunity.');
  assert.equal(consumeReplicaLevelOne.state.players.P1.hand.some((card: any) => card.cardId === 'headache'), true, 'Shadow Cloak Level 1 adds Headache.');
  assert.equal(dealDamage(consumeReplicaLevelOne.state, consumeReplicaLevelOne.state.players.P1, 3, false, 'P2', 'perk'), 0, 'Shadow Cloak negates all Perk Damage.');
  assert.equal(dealDamage(consumeReplicaLevelOne.state, consumeReplicaLevelOne.state.players.P1, 1, false, 'P2', 'attack'), 1, 'Shadow Cloak does not prevent Attack Damage.');
}

const uphillDisplaceState = createTrenchTestState(true, 'spectre', 'dummy');
uphillDisplaceState.phase = 'active';
uphillDisplaceState.activePlayerId = 'P1';
uphillDisplaceState.objects = [];
uphillDisplaceState.players.P1.position = { x: 3, y: 4 }; // C5, below the target
uphillDisplaceState.players.P2.position = { x: 3, y: 3 }; // C4 Trench; C3 is High Ground
uphillDisplaceState.players.P1.hand = [{ instanceId: 'uphill-displace', cardId: 'displace' }];
uphillDisplaceState.players.P2.hand = [];
const uphillDisplaceAttack = applyGameCommand(uphillDisplaceState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'uphill-displace', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(uphillDisplaceAttack.ok, true, 'Displace may attack an adjacent enemy in the Trench.');
if (uphillDisplaceAttack.ok) {
  const uphillDisplaceCombat = applyCommand(uphillDisplaceAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(uphillDisplaceCombat.ok, true, 'The uphill Displace combat resolves.');
  if (uphillDisplaceCombat.ok) {
    assert.deepEqual(uphillDisplaceCombat.state.players.P2.position, { x: 3, y: 3 }, 'Displace cannot push a character directly from C4 Trench onto C3 High Ground.');
    assert.equal(uphillDisplaceCombat.state.players.P2.hp, 17, 'Blocked uphill Displace deals 2 combat Damage plus 1 extra card-effect Damage.');
    assert.equal(uphillDisplaceCombat.state.log.some((line) => line.includes('C3') && line.includes('cannot move a character directly from a Slide or Trench Square onto High Ground')), true, 'Displace reports the attempted destination and uphill terrain restriction.');
  }
}

const replicaDisplaceState = createHotseatTestState(true, 'spectre', 'dummy');
replicaDisplaceState.phase = 'active';
replicaDisplaceState.activePlayerId = 'P1';
replicaDisplaceState.objects = [{ id: 'displace-origin-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 2 } }];
replicaDisplaceState.players.P1.position = { x: 1, y: 1 };
replicaDisplaceState.players.P2.position = { x: 4, y: 2 };
replicaDisplaceState.players.P1.hand = [{ instanceId: 'replica-displace', cardId: 'displace' }];
replicaDisplaceState.players.P2.hand = [];
const replicaDisplaceAttack = applyGameCommand(replicaDisplaceState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'replica-displace', origin: 'replica', targetKind: 'player', targetId: 'P2' });
assert.equal(replicaDisplaceAttack.ok, true, 'The replica may originate Displace when Spectre cannot reach the target.');
if (replicaDisplaceAttack.ok) {
  assert.deepEqual(replicaDisplaceAttack.state.pendingAttack?.attackerPosition, { x: 3, y: 2 }, 'Replica-only Displace captures the replica position.');
  assert.equal(replicaDisplaceAttack.state.pendingAttack?.attackerBody, 'replica', 'Replica-only Displace records the replica as attacking body.');
  const replicaDisplaceCombat = applyCommand(replicaDisplaceAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(replicaDisplaceCombat.ok, true, 'Replica-origin Displace combat resolves.');
  if (replicaDisplaceCombat.ok) assert.deepEqual(replicaDisplaceCombat.state.players.P2.position, { x: 5, y: 2 }, 'Replica-origin Displace pushes directly away from the replica.');
}

const spectrePriorityDisplaceState = createHotseatTestState(true, 'spectre', 'dummy');
spectrePriorityDisplaceState.phase = 'active';
spectrePriorityDisplaceState.activePlayerId = 'P1';
spectrePriorityDisplaceState.objects = [{ id: 'displace-origin-priority', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 2 } }];
spectrePriorityDisplaceState.players.P1.position = { x: 3, y: 3 };
spectrePriorityDisplaceState.players.P2.position = { x: 4, y: 2 };
spectrePriorityDisplaceState.players.P1.hand = [{ instanceId: 'priority-displace', cardId: 'displace' }];
spectrePriorityDisplaceState.players.P2.hand = [];
const spectrePriorityDisplaceAttack = applyGameCommand(spectrePriorityDisplaceState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'priority-displace', origin: 'replica', targetKind: 'player', targetId: 'P2' });
assert.equal(spectrePriorityDisplaceAttack.ok, true, 'Displace resolves when both Spectre and her replica can reach the target.');
if (spectrePriorityDisplaceAttack.ok) {
  assert.deepEqual(spectrePriorityDisplaceAttack.state.pendingAttack?.attackerPosition, { x: 3, y: 3 }, 'Spectre has Attack-origin priority when both bodies can reach.');
  assert.equal(spectrePriorityDisplaceAttack.state.pendingAttack?.attackerBody, 'character', 'The shared resolver overrides a replica request when Spectre can reach.');
  const spectrePriorityDisplaceCombat = applyCommand(spectrePriorityDisplaceAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(spectrePriorityDisplaceCombat.ok, true, 'Spectre-priority Displace combat resolves.');
  if (spectrePriorityDisplaceCombat.ok) assert.deepEqual(spectrePriorityDisplaceCombat.state.players.P2.position, { x: 5, y: 1 }, 'Displace pushes away from Spectre when both bodies can reach.');
}

const replicateRangeState = createHotseatTestState(true, 'spectre', 'dummy') as any;
replicateRangeState.phase = 'active'; replicateRangeState.activePlayerId = 'P1'; replicateRangeState.players.P1.position = { x: 1, y: 1 }; replicateRangeState.players.P2.position = { x: 8, y: 7 }; replicateRangeState.objects = []; replicateRangeState.players.P1.hand = [{ instanceId: 'replicate-range', cardId: 'replicate' }]; replicateRangeState.players.P1.deck = [{ instanceId: 'replicate-drawn-card', cardId: 'attack-2' }];
const replicateRangePlay = applyGameCommand(replicateRangeState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'replicate-range', destination: 'direct' });
assert.equal(replicateRangePlay.ok, true);
if (replicateRangePlay.ok) {
  assert.equal((replicateRangePlay.state as any).spectreReplicaPlacement?.range, 2, 'Replicate Level 1 placement Range is 2.');
  const replicatePlaced = applyGameCommand(replicateRangePlay.state, { type: 'spectre-replica-square', playerId: 'P1', to: { x: 3, y: 1 } });
  assert.equal(replicatePlaced.ok, true, 'Replicate may create a Level 1 replica on a valid Square.');
  if (replicatePlaced.ok) assert.equal(replicatePlaced.state.players.P1.hand.some((card: any) => card.instanceId === 'replicate-drawn-card'), true, 'Replicate draws 1 Card after creating its replica.');
}

const replicateBoxLosState = createHotseatTestState(true, 'spectre', 'dummy');
replicateBoxLosState.objects = [{ id: 'replicate-los-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 1 } }];
assert.equal(hasLineOfSight(replicateBoxLosState, { x: 2, y: 1 }, { x: 4, y: 1 }), true, 'A Wooden Box still does not block ordinary combat line of sight.');
assert.equal(hasReplicaPlacementLineOfSight(replicateBoxLosState, { x: 2, y: 1 }, { x: 4, y: 1 }), false, 'A Wooden Box blocks Replicate placement line of sight.');

const replicateOnBoxState = createHotseatTestState(true, 'spectre', 'dummy') as any;
replicateOnBoxState.phase = 'active'; replicateOnBoxState.activePlayerId = 'P1'; replicateOnBoxState.players.P1.position = { x: 1, y: 1 };
replicateOnBoxState.players.P1.hand = [{ instanceId: 'replicate-on-box', cardId: 'replicate' }];
replicateOnBoxState.objects = [{ id: 'replicate-support-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 1 } }];
const replicateOnBoxPlay = applyGameCommand(replicateOnBoxState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'replicate-on-box', destination: 'direct' });
assert.equal(replicateOnBoxPlay.ok, true, 'Replicate can begin targeting a Wooden Box.');
if (replicateOnBoxPlay.ok) {
  const replicateOnBoxPlaced = applyGameCommand(replicateOnBoxPlay.state, { type: 'spectre-replica-square', playerId: 'P1', to: { x: 3, y: 1 } });
  assert.equal(replicateOnBoxPlaced.ok, true, 'Replicate can create a replica on a Wooden Box.');
  if (replicateOnBoxPlaced.ok) {
    const replica = replicateOnBoxPlaced.state.objects.find((object) => object.kind === 'spectre-replica' && object.ownerId === 'P1');
    assert.equal(replica?.spectreOnBoxId, 'replicate-support-box', 'A Replica created on a Box retains its support Box identity.');
  }
}

const replicatePullState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
replicatePullState.phase = 'active'; replicatePullState.activePlayerId = 'P1'; replicatePullState.objects = [];
replicatePullState.players.P1.position = { x: 1, y: 1 }; replicatePullState.players.P2.position = { x: 4, y: 1 }; replicatePullState.players.P3.position = { x: 4, y: 3 };
replicatePullState.players.P1.hand = []; replicatePullState.players.P1.spellEcho = [null, { instanceId: 'replicate-pull-animation', cardId: 'replicate' }, null];
const replicatePullPlay = applyGameCommand(replicatePullState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(replicatePullPlay.ok, true, 'Replicate Level 2 begins replica placement for the pull check.');
if (replicatePullPlay.ok) {
  const replicatePullPlaced = applyGameCommand(replicatePullPlay.state, { type: 'spectre-replica-square', playerId: 'P1', to: { x: 2, y: 1 } });
  assert.equal(replicatePullPlaced.ok, true, 'Replicate Level 2 places the replica before resolving pulls.');
  if (replicatePullPlaced.ok) {
    assert.deepEqual(replicatePullPlaced.state.players.P2.position, { x: 3, y: 1 }, 'Replicate pulls an orthogonal enemy within Range 2 exactly one Square toward the replica.');
    assert.deepEqual(replicatePullPlaced.state.players.P3.position, { x: 3, y: 2 }, 'Replicate pulls a diagonal enemy within Range 2 exactly one Square toward the replica.');
    const createdReplicaId = replicatePullPlaced.state.objects.find((object) => object.kind === 'spectre-replica' && object.ownerId === 'P1')!.id;
    assert.deepEqual(replicatePullPlaced.state.players.P2.visualMovement, { from: { x: 4, y: 1 }, path: [{ x: 3, y: 1 }], kind: 'replicate-pull', source: { x: 2, y: 1 }, tetherSource: { x: 2, y: 1 }, sourceObjectId: createdReplicaId, sourcePlayerId: 'P1', delayMs: 500, durationMs: 1000 }, 'Replicate serializes the replica identity, half-second spawn delay, one-second pull, replica-facing, and replica-to-enemy chest tether animation.');
    assert.equal(replicatePullPlaced.state.players.P2.hand.some((card) => card.cardId === 'panic'), false, 'Replicate Level 2 pulls without adding Panic.');
    assert.equal(replicatePullPlaced.state.players.P3.hand.some((card) => card.cardId === 'panic'), false, 'Replicate Level 2 adds no Panic to adjacent enemies.');
  }
}

const replicateActionState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
replicateActionState.phase = 'active'; replicateActionState.activePlayerId = 'P1'; replicateActionState.objects = [];
replicateActionState.players.P1.position = { x: 1, y: 1 }; replicateActionState.players.P2.position = { x: 4, y: 1 }; replicateActionState.players.P3.position = { x: 8, y: 7 };
replicateActionState.players.P1.hand = []; replicateActionState.players.P1.spellEcho = [null, null, { instanceId: 'replicate-action', cardId: 'replicate' }];
const replicateActionPlay = applyGameCommand(replicateActionState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(replicateActionPlay.ok, true);
if (replicateActionPlay.ok) {
  const targetHp = replicateActionPlay.state.players.P2.hp;
  const replicateActionPlaced = applyGameCommand(replicateActionPlay.state, { type: 'spectre-replica-square', playerId: 'P1', to: { x: 2, y: 1 } });
  assert.equal(replicateActionPlaced.ok, true);
  if (replicateActionPlaced.ok) {
    assert.deepEqual(replicateActionPlaced.state.players.P2.position, { x: 3, y: 1 }, 'Replicate Level 3 resolves its cumulative Level 2 pull first.');
    assert.equal(replicateActionPlaced.state.players.P2.hand.some((card) => card.cardId === 'panic'), true, 'Replicate Level 3 adds Panic after pulling the enemy adjacent.');
    assert.equal(replicateActionPlaced.state.players.P2.hp, targetHp - 1, 'Replicate Level 3 deals 1 Damage to enemies adjacent after the pull.');
  }
}

const replicateObstaclePullState = createHotseatTestState(true, 'spectre', 'dummy') as any;
replicateObstaclePullState.phase = 'active'; replicateObstaclePullState.activePlayerId = 'P1';
replicateObstaclePullState.players.P1.position = { x: 1, y: 1 }; replicateObstaclePullState.players.P2.position = { x: 4, y: 4 };
replicateObstaclePullState.players.P1.hand = []; replicateObstaclePullState.players.P1.spellEcho = [null, { instanceId: 'replicate-obstacle-pull', cardId: 'replicate' }, null];
replicateObstaclePullState.objects = [{ id: 'replicate-direct-blocker', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 3 } }];
const replicateObstaclePullPlay = applyGameCommand(replicateObstaclePullState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(replicateObstaclePullPlay.ok, true);
if (replicateObstaclePullPlay.ok) {
  const replicateObstaclePullPlaced = applyGameCommand(replicateObstaclePullPlay.state, { type: 'spectre-replica-square', playerId: 'P1', to: { x: 2, y: 2 } });
  assert.equal(replicateObstaclePullPlaced.ok, true);
  if (replicateObstaclePullPlaced.ok) {
    assert.deepEqual(replicateObstaclePullPlaced.state.players.P2.position, { x: 3, y: 4 }, 'Replicate routes a one-Square pull around an Object blocking the direct diagonal.');
    assert.equal(distance({ x: 4, y: 4 }, replicateObstaclePullPlaced.state.players.P2.position), 1, 'An obstacle-routed Replicate pull still moves exactly one Square.');
  }
}

const anguishDeclineState = createHotseatTestState(true, 'spectre', 'dummy') as any;
anguishDeclineState.phase = 'choosing-blessed-prayer-discard'; anguishDeclineState.activePlayerId = 'P2';
anguishDeclineState.players.P1.hand = [{ instanceId: 'anguish-decline-pinned', cardId: 'pinned', revealedToOpponent: true }];
anguishDeclineState.spectreStatusChoice = { playerId: 'P1', mode: 'anguish', attackerId: 'P2' };
const anguishDeclined = applyGameCommand(anguishDeclineState, { type: 'spectre-status-choice', playerId: 'P1', cardInstanceId: null });
assert.equal(anguishDeclined.ok, true, 'Anguish may be declined without transferring a Status Card.');
if (anguishDeclined.ok) {
  assert.equal(anguishDeclined.state.phase, 'active', 'Declining Anguish returns the match to the active phase.');
  assert.equal(anguishDeclined.state.players.P1.hand.some((card) => card.instanceId === 'anguish-decline-pinned'), true, 'Declining Anguish leaves Spectre’s Status Card in her Hand.');
}

const anguishTransferState = createHotseatTestState(true, 'spectre', 'dummy') as any;
anguishTransferState.phase = 'choosing-blessed-prayer-discard'; anguishTransferState.activePlayerId = 'P2';
anguishTransferState.players.P1.hand = [{ instanceId: 'anguish-transfer-headache', cardId: 'headache', revealedToOpponent: true }];
anguishTransferState.players.P2.hand = [];
anguishTransferState.spectreStatusChoice = { playerId: 'P1', mode: 'anguish', attackerId: 'P2' };
const anguishTransferred = applyGameCommand(anguishTransferState, { type: 'spectre-status-choice', playerId: 'P1', cardInstanceId: 'anguish-transfer-headache' });
assert.equal(anguishTransferred.ok, true);
if (anguishTransferred.ok) {
  assert.equal(anguishTransferred.state.players.P1.hand.length, 0, 'Anguish removes the chosen negative Status from Spectre’s Hand.');
  assert.equal(anguishTransferred.state.players.P2.hand[0]?.instanceId, 'anguish-transfer-headache', 'Anguish transfers the same Card instance to the attacker.');
  assert.equal(anguishTransferred.state.players.P2.hand[0]?.revealedToOpponent, true, 'The transferred negative Status remains public.');
}

const anguishDrawState = createHotseatTestState(true, 'spectre', 'dummy');
anguishDrawState.phase = 'active'; anguishDrawState.activePlayerId = 'P2'; anguishDrawState.objects = [];
anguishDrawState.players.P1.position = { x: 1, y: 1 }; anguishDrawState.players.P2.position = { x: 2, y: 1 };
anguishDrawState.players.P1.hand = [{ instanceId: 'anguish-draw-defense', cardId: 'anguish' }, { instanceId: 'anguish-draw-pinned', cardId: 'pinned', revealedToOpponent: true }];
anguishDrawState.players.P1.deck = [{ instanceId: 'anguish-drawn-card', cardId: 'attack-2' }];
anguishDrawState.players.P2.hand = [{ instanceId: 'anguish-damaging-attack', cardId: 'attack-3' }];
const anguishDrawAttack = applyGameCommand(anguishDrawState, { type: 'attack', playerId: 'P2', cardInstanceId: 'anguish-damaging-attack', targetId: 'P1', targetKind: 'player' });
const anguishDrawDefense = anguishDrawAttack.ok ? applyGameCommand(anguishDrawAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'anguish-draw-defense' }) : anguishDrawAttack;
const anguishDrawAckOne = anguishDrawDefense.ok ? applyGameCommand(anguishDrawDefense.state, { type: 'ack-combat', playerId: 'P1' }) : anguishDrawDefense;
const anguishDrawAckTwo = anguishDrawAckOne.ok ? applyGameCommand(anguishDrawAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : anguishDrawAckOne;
assert.equal(anguishDrawAckTwo.ok, true);
if (anguishDrawAckTwo.ok) {
  assert.equal(anguishDrawAckTwo.state.players.P1.hand.some((card) => card.instanceId === 'anguish-drawn-card'), true, 'Anguish draws after Spectre suffers actual Damage.');
  assert.equal(anguishDrawAckTwo.state.phase, 'choosing-blessed-prayer-discard', 'Anguish draws before offering its optional Status transfer.');
}

const anguishBlockedState = createHotseatTestState(true, 'spectre', 'dummy');
anguishBlockedState.phase = 'active'; anguishBlockedState.activePlayerId = 'P2'; anguishBlockedState.objects = [];
anguishBlockedState.players.P1.position = { x: 1, y: 1 }; anguishBlockedState.players.P2.position = { x: 2, y: 1 };
anguishBlockedState.players.P1.hand = [{ instanceId: 'anguish-block-defense', cardId: 'anguish' }, { instanceId: 'anguish-block-pinned', cardId: 'pinned', revealedToOpponent: true }];
anguishBlockedState.players.P1.deck = [{ instanceId: 'anguish-not-drawn-card', cardId: 'attack-2' }];
anguishBlockedState.players.P2.hand = [{ instanceId: 'anguish-blocked-attack', cardId: 'attack-2' }];
const anguishBlockedAttack = applyGameCommand(anguishBlockedState, { type: 'attack', playerId: 'P2', cardInstanceId: 'anguish-blocked-attack', targetId: 'P1', targetKind: 'player' });
const anguishBlockedDefense = anguishBlockedAttack.ok ? applyGameCommand(anguishBlockedAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'anguish-block-defense' }) : anguishBlockedAttack;
const anguishBlockedAckOne = anguishBlockedDefense.ok ? applyGameCommand(anguishBlockedDefense.state, { type: 'ack-combat', playerId: 'P1' }) : anguishBlockedDefense;
const anguishBlockedAckTwo = anguishBlockedAckOne.ok ? applyGameCommand(anguishBlockedAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : anguishBlockedAckOne;
assert.equal(anguishBlockedAckTwo.ok, true);
if (anguishBlockedAckTwo.ok) assert.equal(anguishBlockedAckTwo.state.players.P1.deck.some((card) => card.instanceId === 'anguish-not-drawn-card'), true, 'Anguish draws nothing when Spectre suffers no Damage.');

const danceThroughAnguishState = createHotseatTestState(true, 'shinobi', 'spectre');
danceThroughAnguishState.phase = 'active'; danceThroughAnguishState.activePlayerId = 'P1'; danceThroughAnguishState.objects = [];
danceThroughAnguishState.players.P1.position = { x: 2, y: 2 }; danceThroughAnguishState.players.P2.position = { x: 3, y: 2 };
danceThroughAnguishState.players.P1.hand = [{ instanceId: 'dance-anguish-attack', cardId: 'dance-through' }];
danceThroughAnguishState.players.P2.hand = [{ instanceId: 'dance-anguish-defense', cardId: 'anguish' }, { instanceId: 'dance-anguish-pinned', cardId: 'pinned', revealedToOpponent: true }];
const danceAnguishAttack = applyGameCommand(danceThroughAnguishState, { type: 'attack', playerId: 'P1', cardInstanceId: 'dance-anguish-attack', targetId: 'P2', targetKind: 'player' });
const danceAnguishDefense = danceAnguishAttack.ok ? applyGameCommand(danceAnguishAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'dance-anguish-defense' }) : danceAnguishAttack;
const danceAnguishAckOne = danceAnguishDefense.ok ? applyGameCommand(danceAnguishDefense.state, { type: 'ack-combat', playerId: 'P1' }) : danceAnguishDefense;
const danceAnguishAckTwo = danceAnguishAckOne.ok ? applyGameCommand(danceAnguishAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : danceAnguishAckOne;
assert.equal(danceAnguishAckTwo.ok, true);
if (danceAnguishAckTwo.ok) {
  assert.equal(danceAnguishAckTwo.state.phase, 'dance-through', 'Dance Through movement resolves before the defender begins Anguish post-combat effects.');
  assert.equal(danceAnguishAckTwo.state.danceThrough?.stepsRemaining, 3, 'Anguish must not replace Dance Through movement.');
  const finishDanceBeforeAnguish = applyGameCommand(danceAnguishAckTwo.state, { type: 'end-dance', playerId: 'P1' });
  assert.equal(finishDanceBeforeAnguish.ok, true);
  if (finishDanceBeforeAnguish.ok) {
    assert.equal(finishDanceBeforeAnguish.state.phase, 'choosing-blessed-prayer-discard', 'Anguish begins only after Dance Through post-combat movement finishes.');
    const transferDancePinned = applyGameCommand(finishDanceBeforeAnguish.state, { type: 'spectre-status-choice', playerId: 'P2', cardInstanceId: 'dance-anguish-pinned' });
    assert.equal(transferDancePinned.ok, true);
    if (transferDancePinned.ok) {
      assert.equal(transferDancePinned.state.players.P1.hand.some((card) => card.instanceId === 'dance-anguish-pinned'), true, 'Anguish transfers the newly available Pinned Card to Shinobi.');
      assert.equal(transferDancePinned.state.players.P1.hand.some((card) => card.instanceId === 'dance-anguish-attack'), false, 'Anguish must not return Dance Through to Shinobi’s Hand.');
      assert.equal(transferDancePinned.state.players.P1.discard.some((card) => card.instanceId === 'dance-anguish-attack'), true, 'Dance Through remains in Discard after Anguish transfers Pinned.');
    }
  }
}

const danceThroughSplitState = createHotseatTestState(true, 'shinobi', 'spectre');
danceThroughSplitState.phase = 'active'; danceThroughSplitState.activePlayerId = 'P1'; danceThroughSplitState.objects = [];
danceThroughSplitState.players.P1.position = { x: 2, y: 2 }; danceThroughSplitState.players.P2.position = { x: 3, y: 2 };
danceThroughSplitState.players.P1.hand = [{ instanceId: 'dance-split-attack', cardId: 'dance-through' }];
danceThroughSplitState.players.P2.hand = [{ instanceId: 'dance-split-defense', cardId: 'split' }];
const danceSplitAttack = applyGameCommand(danceThroughSplitState, { type: 'attack', playerId: 'P1', cardInstanceId: 'dance-split-attack', targetId: 'P2', targetKind: 'player' });
const danceSplitDefense = danceSplitAttack.ok ? applyGameCommand(danceSplitAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'dance-split-defense' }) : danceSplitAttack;
const danceSplitAckOne = danceSplitDefense.ok ? applyGameCommand(danceSplitDefense.state, { type: 'ack-combat', playerId: 'P1' }) : danceSplitDefense;
const danceSplitAckTwo = danceSplitAckOne.ok ? applyGameCommand(danceSplitAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : danceSplitAckOne;
assert.equal(danceSplitAckTwo.ok, true);
if (danceSplitAckTwo.ok) {
  assert.equal(danceSplitAckTwo.state.phase, 'dance-through', 'Split cannot replace Dance Through’s attacker post-combat movement.');
  const finishDanceBeforeSplit = applyGameCommand(danceSplitAckTwo.state, { type: 'end-dance', playerId: 'P1' });
  assert.equal(finishDanceBeforeSplit.ok, true);
  if (finishDanceBeforeSplit.ok) assert.equal(finishDanceBeforeSplit.state.phase, 'choosing-spirit-guardian-square', 'Split begins replica placement after Dance Through finishes.');
}

const danceThroughDevourState = createHotseatTestState(true, 'shinobi', 'spectre');
danceThroughDevourState.phase = 'active'; danceThroughDevourState.activePlayerId = 'P1'; danceThroughDevourState.objects = [{ id: 'dance-devour-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P2', hp: 1, maxHp: 1, position: { x: 4, y: 2 } }];
danceThroughDevourState.players.P1.position = { x: 2, y: 2 }; danceThroughDevourState.players.P2.position = { x: 3, y: 2 };
danceThroughDevourState.players.P1.hand = [{ instanceId: 'dance-devour-attack', cardId: 'dance-through' }];
danceThroughDevourState.players.P2.hand = [{ instanceId: 'dance-devour-defense', cardId: 'devour' }];
const danceDevourHp = danceThroughDevourState.players.P2.hp;
const danceDevourAttack = applyGameCommand(danceThroughDevourState, { type: 'attack', playerId: 'P1', cardInstanceId: 'dance-devour-attack', targetId: 'P2', targetKind: 'player' });
const danceDevourDefense = danceDevourAttack.ok ? applyGameCommand(danceDevourAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'dance-devour-defense' }) : danceDevourAttack;
const danceDevourAckOne = danceDevourDefense.ok ? applyGameCommand(danceDevourDefense.state, { type: 'ack-combat', playerId: 'P1' }) : danceDevourDefense;
const danceDevourAckTwo = danceDevourAckOne.ok ? applyGameCommand(danceDevourAckOne.state, { type: 'ack-combat', playerId: 'P2' }) : danceDevourAckOne;
assert.equal(danceDevourAckTwo.ok, true);
if (danceDevourAckTwo.ok) {
  assert.equal(danceDevourAckTwo.state.players.P2.hp, danceDevourHp, 'Devour still prevents combat Damage.');
  assert.equal(danceDevourAckTwo.state.phase, 'dance-through', 'Devour does not cancel Dance Through’s non-damage post-combat effect.');
}

const spectreVisibleBonusState = createHotseatTestState(true, 'spectre', 'dummy');
spectreVisibleBonusState.phase = 'active'; spectreVisibleBonusState.activePlayerId = 'P1'; spectreVisibleBonusState.objects = [];
spectreVisibleBonusState.players.P1.position = { x: 3, y: 3 }; spectreVisibleBonusState.players.P2.position = { x: 4, y: 3 };
spectreVisibleBonusState.players.P1.hand = [{ instanceId: 'visible-bonus-deja', cardId: 'deja-vu' }];
spectreVisibleBonusState.players.P1.spectreAttackBonus = 2; spectreVisibleBonusState.players.P1.spectreAccumulateActive = 3;
const spectreVisibleBonusAttack = applyGameCommand(spectreVisibleBonusState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'visible-bonus-deja', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(spectreVisibleBonusAttack.ok, true);
if (spectreVisibleBonusAttack.ok) {
  assert.equal(spectreVisibleBonusAttack.state.pendingAttack?.attackValue, 6, 'Temporary Spectre ATT and active Accumulate both contribute to combat.');
  assert.deepEqual(spectreVisibleBonusAttack.state.pendingAttack?.attackModifiers?.filter((modifier) => modifier.source === 'Spectre temporary ATT' || modifier.source === 'Accumulate'), [
    { value: 2, source: 'Spectre temporary ATT' },
    { value: 3, source: 'Accumulate' },
  ], 'Combat preview separates temporary Spectre ATT from active Accumulate.');
}

const dejaCopyState = createHotseatTestState(true, 'spectre', 'dummy');
dejaCopyState.phase = 'active'; dejaCopyState.activePlayerId = 'P1'; dejaCopyState.objects = [];
dejaCopyState.players.P1.position = { x: 3, y: 3 }; dejaCopyState.players.P2.position = { x: 4, y: 3 };
dejaCopyState.players.P1.hand = [{ instanceId: 'deja-copy-player', cardId: 'deja-vu' }];
const playerDejaDeckBefore = [...dejaCopyState.players.P1.deck];
const dejaCopied = applyGameCommand(dejaCopyState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'deja-copy-player', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(dejaCopied.ok, true);
if (dejaCopied.ok) {
  assert.equal(dejaCopied.state.players.P1.hand.some((card) => card.instanceId === 'deja-copy-player'), true, 'The played Deja Vu returns to Hand when Spectre has no replica.');
  assert.equal(dejaCopied.state.players.P1.discard.some((card) => card.instanceId === 'deja-copy-player'), false, 'The returned Deja Vu does not remain in Discard.');
  assert.deepEqual(dejaCopied.state.players.P1.deck, playerDejaDeckBefore, 'Returning Deja Vu does not change or shuffle the Deck.');
  assert.equal(dejaCopied.state.players.P1.actionsRemaining, 1, 'The no-replica Deja Vu still costs one Action.');
}

const dejaObjectCopyState = createHotseatTestState(true, 'spectre', 'dummy');
dejaObjectCopyState.phase = 'active'; dejaObjectCopyState.activePlayerId = 'P1';
dejaObjectCopyState.players.P1.position = { x: 3, y: 3 };
dejaObjectCopyState.players.P1.hand = [{ instanceId: 'deja-copy-object', cardId: 'deja-vu' }];
dejaObjectCopyState.objects = [{ id: 'deja-target-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 3 } }];
const objectDejaDeckBefore = [...dejaObjectCopyState.players.P1.deck];
const dejaObjectCopied = applyGameCommand(dejaObjectCopyState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'deja-copy-object', origin: 'spectre', targetKind: 'object', targetId: 'deja-target-box' });
assert.equal(dejaObjectCopied.ok, true);
if (dejaObjectCopied.ok) {
  assert.equal(dejaObjectCopied.state.players.P1.hand.some((card) => card.instanceId === 'deja-copy-object'), true, 'Object-targeting Deja Vu returns to Hand without a replica.');
  assert.equal(dejaObjectCopied.state.players.P1.discard.some((card) => card.instanceId === 'deja-copy-object'), false, 'Object-targeting Deja Vu does not remain in Discard.');
  assert.deepEqual(dejaObjectCopied.state.players.P1.deck, objectDejaDeckBefore, 'Object-targeting Deja Vu does not change or shuffle the Deck.');
}

const dejaEmptyPilesState = createHotseatTestState(true, 'spectre', 'dummy');
dejaEmptyPilesState.phase = 'active'; dejaEmptyPilesState.activePlayerId = 'P1';
dejaEmptyPilesState.players.P1.position = { x: 3, y: 3 }; dejaEmptyPilesState.players.P2.position = { x: 4, y: 3 };
dejaEmptyPilesState.players.P1.hand = [{ instanceId: 'deja-empty-piles', cardId: 'deja-vu' }];
dejaEmptyPilesState.players.P1.deck = []; dejaEmptyPilesState.players.P1.discard = [];
dejaEmptyPilesState.objects = [{ id: 'deja-empty-piles-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 1, y: 1 } }];
const dejaEmptyPilesActions = dejaEmptyPilesState.players.P1.actionsRemaining;
const dejaEmptyPilesAttack = applyGameCommand(dejaEmptyPilesState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'deja-empty-piles', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(dejaEmptyPilesAttack.ok, true);
if (dejaEmptyPilesAttack.ok) {
  const player = dejaEmptyPilesAttack.state.players.P1;
  assert.equal(player.actionsRemaining, dejaEmptyPilesActions, 'Replica Deja Vu restores its spent Action even when no Card can be drawn.');
  assert.equal(player.hand.some((card) => card.instanceId === 'deja-empty-piles'), false, 'Deja Vu cannot draw itself when it is the only Card available.');
  assert.deepEqual(player.deck, [], 'Deja Vu leaves an otherwise empty Deck empty.');
  assert.deepEqual(player.discard.map((card) => card.instanceId), ['deja-empty-piles'], 'The resolving Deja Vu enters Discard only after its draw attempt.');
}

const dejaObjectReshuffleState = createHotseatTestState(true, 'spectre', 'dummy');
dejaObjectReshuffleState.phase = 'active'; dejaObjectReshuffleState.activePlayerId = 'P1';
dejaObjectReshuffleState.players.P1.position = { x: 3, y: 3 };
dejaObjectReshuffleState.players.P1.hand = [{ instanceId: 'deja-object-reshuffle', cardId: 'deja-vu' }];
dejaObjectReshuffleState.players.P1.deck = [];
dejaObjectReshuffleState.players.P1.discard = [{ instanceId: 'deja-prior-discard', cardId: 'attack-2' }];
dejaObjectReshuffleState.objects = [
  { id: 'deja-object-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 1, y: 1 } },
  { id: 'deja-object-target', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 3 } },
];
const dejaObjectReshuffle = applyGameCommand(dejaObjectReshuffleState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'deja-object-reshuffle', origin: 'spectre', targetKind: 'object', targetId: 'deja-object-target' });
assert.equal(dejaObjectReshuffle.ok, true);
if (dejaObjectReshuffle.ok) {
  const player = dejaObjectReshuffle.state.players.P1;
  assert.deepEqual(player.hand.map((card) => card.instanceId), ['deja-prior-discard'], 'Object-targeting Deja Vu draws from the previous Discard when its Deck is empty.');
  assert.deepEqual(player.discard.map((card) => card.instanceId), ['deja-object-reshuffle'], 'Object-targeting Deja Vu is excluded from its own reshuffle and then discarded.');
}

const solitudeConditionalValueState = createHotseatTestState(true, 'spectre', 'dummy');
solitudeConditionalValueState.phase = 'active'; solitudeConditionalValueState.activePlayerId = 'P1'; solitudeConditionalValueState.objects = [];
solitudeConditionalValueState.players.P1.position = { x: 2, y: 2 }; solitudeConditionalValueState.players.P2.position = { x: 3, y: 2 };
solitudeConditionalValueState.players.P1.hand = [{ instanceId: 'solitude-conditional-value', cardId: 'solitude' }]; solitudeConditionalValueState.players.P2.hand = [];
const solitudeConditionalValueAttack = applyGameCommand(solitudeConditionalValueState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'solitude-conditional-value', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(solitudeConditionalValueAttack.ok, true);
if (solitudeConditionalValueAttack.ok) {
  assert.equal(solitudeConditionalValueAttack.state.pendingAttack?.attackValue, 5, 'Solitude declares Attack Value 5 before the Defend response.');
  const defenderHp = solitudeConditionalValueAttack.state.players.P2.hp;
  const solitudeResolved = applyCommand(solitudeConditionalValueAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(solitudeResolved.ok, true);
  if (solitudeResolved.ok) {
    assert.equal(solitudeResolved.state.players.P2.hp, defenderHp - 5, 'Solitude has Attack Value 5 when its target is isolated.');
    assert.equal(solitudeResolved.state.combatReveal?.attackModifiers?.some((modifier) => modifier.source === 'Solitude · isolated target'), true);
  }
}

const blockedSolitudeState = createHotseatTestState(true, 'spectre', 'dummy');
blockedSolitudeState.phase = 'active'; blockedSolitudeState.activePlayerId = 'P1'; blockedSolitudeState.objects = [];
blockedSolitudeState.players.P1.position = { x: 2, y: 2 }; blockedSolitudeState.players.P2.position = { x: 3, y: 2 };
blockedSolitudeState.players.P1.hand = [{ instanceId: 'blocked-solitude', cardId: 'solitude' }]; blockedSolitudeState.players.P2.hand = [{ instanceId: 'solitude-block', cardId: 'block' }];
const blockedSolitudeAttack = applyGameCommand(blockedSolitudeState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'blocked-solitude', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(blockedSolitudeAttack.ok, true);
if (blockedSolitudeAttack.ok) {
  const defenderHp = blockedSolitudeAttack.state.players.P2.hp;
  const blockedSolitude = applyCommand(blockedSolitudeAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'solitude-block' });
  assert.equal(blockedSolitude.ok, true);
  if (blockedSolitude.ok) {
    assert.equal(blockedSolitude.state.players.P2.hp, defenderHp - 3, 'Block cannot cancel Solitude conditional Attack Value 5 against 2 DEF.');
    assert.equal(blockedSolitude.state.combatReveal?.attackModifiers?.some((modifier) => modifier.source === 'Solitude · isolated target'), true);
  }
}

spectreState.phase = 'active';
spectreState.activePlayerId = 'P1';
spectreState.objects = [{ id: 'p1-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 2 } }];
spectreState.players.P1.position = { x: 1, y: 1 };
spectreState.players.P2.position = { x: 4, y: 2 };
spectreState.players.P1.hand = [{ instanceId: 'replica-solitude', cardId: 'solitude' }];
const replicaOriginAttack = applyGameCommand(spectreState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'replica-solitude', origin: 'replica', targetKind: 'player', targetId: 'P2' });
assert.equal(replicaOriginAttack.ok, true, 'Spectre can originate a melee Attack from the replica.');
if (replicaOriginAttack.ok) {
  assert.deepEqual(replicaOriginAttack.state.pendingAttack?.attackerPosition, { x: 3, y: 2 });
  assert.equal(replicaOriginAttack.state.pendingAttack?.attackerBody, 'replica');
}

const replicaDefenseState = createHotseatTestState(true, 'spectre', 'dummy');
replicaDefenseState.phase = 'active'; replicaDefenseState.activePlayerId = 'P2'; replicaDefenseState.objects = [{ id: 'defending-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 2 } }];
replicaDefenseState.players.P1.position = { x: 1, y: 1 }; replicaDefenseState.players.P2.position = { x: 4, y: 2 };
replicaDefenseState.players.P2.hand = [{ instanceId: 'attack-replica', cardId: 'attack-2' }]; replicaDefenseState.players.P1.hand = [{ instanceId: 'devour-replica', cardId: 'devour' }];
const attackReplica = applyGameCommand(replicaDefenseState, { type: 'spectre-attack', playerId: 'P2', cardInstanceId: 'attack-replica', origin: 'spectre', targetKind: 'replica', targetId: 'defending-replica' });
assert.equal(attackReplica.ok, true, "Any character can Attack an enemy replica as its owner's combat proxy.");
if (attackReplica.ok) {
  const hpBeforeDevour = attackReplica.state.players.P1.hp;
  const devour = applyCommand(attackReplica.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'devour-replica' });
  assert.equal(devour.ok, true);
  if (devour.ok) {
    assert.equal(devour.state.players.P1.hp, hpBeforeDevour, 'Devour prevents all combat Damage.');
    assert.equal(spectreReplica(devour.state, 'P1'), undefined, 'Devour automatically destroys the sole replica without opening a choice.');
    assert.equal(devour.state.phase, 'active', 'Devour requires no replica-selection phase when exactly one replica exists.');
    assert.equal(devour.state.players.P1.hand.some((card: any) => card.cardId === 'headache'), true, 'Devour adds Headache to Spectre’s shared Hand.');
  }
}

const devourStatusProtectionState = createHotseatTestState(true, 'spectre', 'dummy');
devourStatusProtectionState.phase = 'active'; devourStatusProtectionState.activePlayerId = 'P2';
devourStatusProtectionState.players.P1.position = { x: 2, y: 1 }; devourStatusProtectionState.players.P2.position = { x: 1, y: 1 };
devourStatusProtectionState.objects = [{ id: 'devour-status-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 5 } }];
devourStatusProtectionState.players.P2.hand = [{ instanceId: 'devour-cleanse-attack', cardId: 'cleanse' }];
devourStatusProtectionState.players.P1.hand = [{ instanceId: 'devour-cleanse-defense', cardId: 'devour' }];
const devourStatusAttack = applyGameCommand(devourStatusProtectionState, { type: 'attack', playerId: 'P2', cardInstanceId: 'devour-cleanse-attack', targetId: 'P1', targetKind: 'player' });
assert.equal(devourStatusAttack.ok, true);
if (devourStatusAttack.ok) {
  const devourStatusDefense = applyCommand(devourStatusAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'devour-cleanse-defense' });
  assert.equal(devourStatusDefense.ok, true);
  if (devourStatusDefense.ok) {
    assert.equal(devourStatusDefense.state.players.P1.hand.some((card: any) => card.cardId === 'burning'), false, 'Devour prevents negative Status Cards from the combat.');
    assert.equal(devourStatusDefense.state.players.P1.hand.filter((card: any) => card.cardId === 'headache').length, 1, 'Devour still adds its own Headache as the protection exception.');
  }
}

const devourEffectProtectionState = createHotseatTestState(true, 'spectre', 'dummy');
devourEffectProtectionState.phase = 'active'; devourEffectProtectionState.activePlayerId = 'P2';
devourEffectProtectionState.players.P1.position = { x: 2, y: 1 }; devourEffectProtectionState.players.P2.position = { x: 1, y: 1 };
devourEffectProtectionState.objects = [{ id: 'devour-effect-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 5 } }];
devourEffectProtectionState.players.P2.hand = [{ instanceId: 'devour-displace-attack', cardId: 'displace' }];
devourEffectProtectionState.players.P1.hand = [{ instanceId: 'devour-displace-defense', cardId: 'devour' }];
const devourEffectAttack = applyGameCommand(devourEffectProtectionState, { type: 'attack', playerId: 'P2', cardInstanceId: 'devour-displace-attack', targetId: 'P1', targetKind: 'player' });
assert.equal(devourEffectAttack.ok, true);
if (devourEffectAttack.ok) {
  const devourEffectDefense = applyCommand(devourEffectAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'devour-displace-defense' });
  assert.equal(devourEffectDefense.ok, true);
  if (devourEffectDefense.ok) assert.deepEqual(devourEffectDefense.state.players.P1.position, { x: 2, y: 1 }, 'Devour prevents Displace from moving Spectre.');
}

const devourSoulStrikeState = createHotseatTestState(true, 'spectre', 'dummy');
devourSoulStrikeState.phase = 'active'; devourSoulStrikeState.activePlayerId = 'P2';
devourSoulStrikeState.players.P1.position = { x: 2, y: 1 }; devourSoulStrikeState.players.P2.position = { x: 1, y: 1 };
devourSoulStrikeState.objects = [{ id: 'devour-soul-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 5 } }];
devourSoulStrikeState.players.P2.hand = [{ instanceId: 'devour-soul-attack', cardId: 'soul-strike' }];
devourSoulStrikeState.players.P1.hand = [{ instanceId: 'devour-soul-defense', cardId: 'devour' }];
const devourSoulHp = devourSoulStrikeState.players.P1.hp;
const devourSoulAttack = applyGameCommand(devourSoulStrikeState, { type: 'attack', playerId: 'P2', cardInstanceId: 'devour-soul-attack', targetId: 'P1', targetKind: 'player' });
assert.equal(devourSoulAttack.ok, true);
if (devourSoulAttack.ok) {
  const devourSoulDefense = applyGameCommand(devourSoulAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'devour-soul-defense' });
  assert.equal(devourSoulDefense.ok, true);
  if (devourSoulDefense.ok) {
    assert.equal(devourSoulDefense.state.combatReveal?.soulStrikeResult?.outcome, 'prevented', 'Devour prevents Soul Strike’s empty-Hand effect after Devour leaves the Hand.');
    const attackerAck = applyGameCommand(devourSoulDefense.state, { type: 'ack-combat', playerId: 'P2' });
    const defenderAck = attackerAck.ok ? applyGameCommand(attackerAck.state, { type: 'ack-combat', playerId: 'P1' }) : attackerAck;
    assert.equal(defenderAck.ok, true);
    if (defenderAck.ok) assert.equal(defenderAck.state.players.P1.hp, devourSoulHp, 'Devour prevents both Soul Strike combat Damage and its additional Damage.');
  }
}

const multiReplicaDevourState = createHotseatTestState(true, 'spectre', 'dummy');
multiReplicaDevourState.phase = 'active'; multiReplicaDevourState.activePlayerId = 'P2';
multiReplicaDevourState.players.P1.position = { x: 1, y: 1 }; multiReplicaDevourState.players.P2.position = { x: 4, y: 2 };
multiReplicaDevourState.objects = [
  { id: 'devour-replica-one', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 3, y: 2 } },
  { id: 'devour-replica-two', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 6, y: 6 } },
];
multiReplicaDevourState.players.P2.hand = [{ instanceId: 'multi-devour-attack', cardId: 'attack-2' }];
multiReplicaDevourState.players.P1.hand = [{ instanceId: 'multi-devour-defense', cardId: 'devour' }];
const multiDevourHp = multiReplicaDevourState.players.P1.hp;
const multiDevourAttack = applyGameCommand(multiReplicaDevourState, { type: 'spectre-attack', playerId: 'P2', cardInstanceId: 'multi-devour-attack', origin: 'spectre', targetKind: 'replica', targetId: 'devour-replica-one' });
assert.equal(multiDevourAttack.ok, true);
if (multiDevourAttack.ok) {
  const multiDevourDefense = applyGameCommand(multiDevourAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'multi-devour-defense' });
  assert.equal(multiDevourDefense.ok, true);
  if (multiDevourDefense.ok) {
    assert.equal(multiDevourDefense.state.players.P1.hp, multiDevourHp, 'Devour prevents combat Damage before replica selection.');
    assert.equal(spectreReplicas(multiDevourDefense.state, 'P1').length, 2, 'No replica is destroyed while the combat result window remains open.');
    const attackerAck = applyGameCommand(multiDevourDefense.state, { type: 'ack-combat', playerId: 'P2' });
    const defenderAck = attackerAck.ok ? applyGameCommand(attackerAck.state, { type: 'ack-combat', playerId: 'P1' }) : attackerAck;
    assert.equal(defenderAck.ok, true);
    if (defenderAck.ok) {
      assert.equal(defenderAck.state.phase, 'choosing-spectre-perk-origin', 'Devour asks for a replica only after the combat window closes.');
      assert.equal(spectreReplicas(defenderAck.state, 'P1').length, 2, 'Both replicas remain available for the Devour choice.');
      assert.equal(defenderAck.state.players.P1.hand.some((card: any) => card.cardId === 'headache'), true, 'Devour adds Headache before the post-combat replica choice.');
      assert.equal(applyGameCommand(defenderAck.state, { type: 'cancel-targeting', playerId: 'P1' }).ok, false, 'The mandatory Devour replica choice cannot be cancelled.');
      const selectedDevourReplica = applyGameCommand(defenderAck.state, { type: 'spectre-perk-origin-select', playerId: 'P1', origin: 'replica', replicaId: 'devour-replica-two' });
      assert.equal(selectedDevourReplica.ok, true);
      if (selectedDevourReplica.ok) {
        const confirmedDevourReplica = applyGameCommand(selectedDevourReplica.state, { type: 'spectre-perk-origin-confirm', playerId: 'P1' });
        assert.equal(confirmedDevourReplica.ok, true);
        if (confirmedDevourReplica.ok) {
          assert.equal(confirmedDevourReplica.state.objects.some((object: any) => object.id === 'devour-replica-two'), false, 'Devour destroys the selected replica.');
          assert.equal(confirmedDevourReplica.state.objects.some((object: any) => object.id === 'devour-replica-one'), true, 'Devour preserves the unselected replica.');
          assert.equal(confirmedDevourReplica.state.phase, 'active');
        }
      }
    }
  }
}

const splitReplicaDefenseState = createHotseatTestState(true, 'spectre', 'dummy');
splitReplicaDefenseState.phase = 'active'; splitReplicaDefenseState.activePlayerId = 'P2';
splitReplicaDefenseState.players.P1.position = { x: 1, y: 1 }; splitReplicaDefenseState.players.P2.position = { x: 4, y: 5 };
splitReplicaDefenseState.objects = [{ id: 'split-defending-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 5 } }];
splitReplicaDefenseState.players.P2.hand = [{ instanceId: 'split-replica-attack', cardId: 'attack-2' }];
splitReplicaDefenseState.players.P1.hand = [{ instanceId: 'split-replica-defense', cardId: 'split' }];
const splitReplicaAttack = applyGameCommand(splitReplicaDefenseState, { type: 'spectre-attack', playerId: 'P2', cardInstanceId: 'split-replica-attack', origin: 'spectre', targetKind: 'replica', targetId: 'split-defending-replica' });
assert.equal(splitReplicaAttack.ok, true, 'An enemy may attack Spectre’s replica before Split.');
if (splitReplicaAttack.ok) {
  const splitReplicaDefense = applyGameCommand(splitReplicaAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'split-replica-defense' });
  assert.equal(splitReplicaDefense.ok, true, 'Split resolves when the replica was the attacked body.');
  if (splitReplicaDefense.ok) {
    const attackerAck = applyGameCommand(splitReplicaDefense.state, { type: 'ack-combat', playerId: 'P2' });
    const defenderAck = attackerAck.ok ? applyGameCommand(attackerAck.state, { type: 'ack-combat', playerId: 'P1' }) : attackerAck;
    assert.equal(defenderAck.ok, true);
    if (defenderAck.ok) {
      assert.equal(defenderAck.state.phase, 'choosing-spirit-guardian-square', 'Split opens placement even while Spectre already controls a replica.');
      assert.deepEqual((defenderAck.state as any).spectreReplicaPlacement?.origin, { x: 1, y: 1 }, 'Split placement is measured from Spectre when a replica was attacked.');
      assert.deepEqual(spectreReplicas(defenderAck.state, 'P1').map((replica) => replica.position), [{ x: 5, y: 5 }], 'The existing replica remains during Split placement.');
      const splitPlaced = applyGameCommand(defenderAck.state, { type: 'spectre-replica-square', playerId: 'P1', to: { x: 1, y: 2 } });
      assert.equal(splitPlaced.ok, true, 'Split can create an additional replica.');
      if (splitPlaced.ok) {
        assert.equal(spectreReplicas(splitPlaced.state, 'P1').length, 2, 'Split preserves the existing replica and adds a new one.');
        assert.equal(splitPlaced.state.objects.some((object: any) => object.id === 'split-defending-replica'), true, 'Split does not replace the existing replica.');
      }
    }
  }
}

const splitWithoutReplicaState = createHotseatTestState(true, 'spectre', 'dummy');
splitWithoutReplicaState.phase = 'active'; splitWithoutReplicaState.activePlayerId = 'P2'; splitWithoutReplicaState.objects = [];
splitWithoutReplicaState.players.P1.position = { x: 1, y: 1 }; splitWithoutReplicaState.players.P2.position = { x: 2, y: 1 };
splitWithoutReplicaState.players.P2.hand = [{ instanceId: 'split-no-replica-attack', cardId: 'attack-2' }];
splitWithoutReplicaState.players.P1.hand = [{ instanceId: 'split-no-replica-defense', cardId: 'split' }];
const splitWithoutReplicaAttack = applyGameCommand(splitWithoutReplicaState, { type: 'spectre-attack', playerId: 'P2', cardInstanceId: 'split-no-replica-attack', origin: 'spectre', targetKind: 'player', targetId: 'P1' });
assert.equal(splitWithoutReplicaAttack.ok, true);
if (splitWithoutReplicaAttack.ok) {
  const splitWithoutReplicaDefense = applyCommand(splitWithoutReplicaAttack.state, { type: 'defend', playerId: 'P1', cardInstanceId: 'split-no-replica-defense' });
  assert.equal(splitWithoutReplicaDefense.ok, true);
  if (splitWithoutReplicaDefense.ok) {
    const attackerAck = applyGameCommand(splitWithoutReplicaDefense.state, { type: 'ack-combat', playerId: 'P2' });
    const defenderAck = attackerAck.ok ? applyGameCommand(attackerAck.state, { type: 'ack-combat', playerId: 'P1' }) : attackerAck;
    assert.equal(defenderAck.ok, true);
    if (defenderAck.ok) {
      assert.deepEqual((defenderAck.state as any).spectreReplicaPlacement?.origin, { x: 1, y: 1 }, 'Split opens placement around actual Spectre when no replica exists.');
      const splitPlaced = applyGameCommand(defenderAck.state, { type: 'spectre-replica-square', playerId: 'P1', to: { x: 1, y: 2 } });
      assert.equal(splitPlaced.ok, true, 'Split creates a replica within Range 1 of Spectre.');
      if (splitPlaced.ok) assert.deepEqual(spectreReplica(splitPlaced.state, 'P1')?.position, { x: 1, y: 2 });
    }
  }
}

const hauntState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
hauntState.phase = 'active'; hauntState.activePlayerId = 'P1';
hauntState.players.P1.position = { x: 2, y: 2 };
hauntState.players.P2.position = { x: 4, y: 2 };
hauntState.players.P3.position = { x: 2, y: 4 };
hauntState.objects = [{ id: 'old-haunt-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 1, y: 1 } }];
hauntState.players.P1.hand = [];
hauntState.players.P1.actionsRemaining = 1;
hauntState.players.P1.spellEcho = [null, null, { instanceId: 'haunt-level-three', cardId: 'haunt' }];
hauntState.players.P2.hand = [{ instanceId: 'haunt-non-block-p2', cardId: 'attack-2' }, { instanceId: 'haunt-reveal-p2', cardId: 'defend-1' }];
hauntState.players.P3.hand = [{ instanceId: 'haunt-reveal-p3', cardId: 'defend-1' }];
const haunted = applyGameCommand(hauntState, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(haunted.ok, true, 'Haunt resolves immediately from Spell Echo.');
if (haunted.ok) {
  assert.deepEqual(spectreReplicas(haunted.state, 'P1').map((replica) => replica.position), [{ x: 5, y: 2 }, { x: 2, y: 5 }], 'Haunt replaces old replicas and creates one directly behind each enemy.');
  assert.equal(haunted.state.objects.some((object: any) => object.id === 'old-haunt-replica'), false, 'Haunt removes existing replicas.');
  assert.equal(haunted.state.players.P1.spectreAttackBonus, 1, 'Haunt Level 1 grants +1 ATT until turn end.');
  assert.deepEqual(haunted.state.players.P2.hand.find((card: any) => card.instanceId === 'haunt-reveal-p2')?.revealedToPlayerIds, ['P1'], 'Haunt Level 2 privately reveals one Block Card from P2 to Spectre.');
  assert.equal(haunted.state.players.P2.hand.find((card: any) => card.instanceId === 'haunt-reveal-p2')?.soulStrikeForcedUse, 'defend', 'Haunt Level 2 marks P2’s revealed Block for forced use.');
  assert.deepEqual(haunted.state.players.P3.hand[0].revealedToPlayerIds, ['P1'], 'Haunt Level 2 privately reveals one Card from P3 to Spectre.');
  assert.equal(haunted.state.players.P3.hand[0].soulStrikeForcedUse, 'defend', 'Haunt Level 2 marks P3’s revealed Block for forced use.');
  assert.equal(haunted.state.players.P1.actionsRemaining, 1, 'Haunt Level 3 restores the Action spent to use it.');
  haunted.state.players.P1.hand.push({ instanceId: 'haunt-second-replica-attack', cardId: 'attack-2' });
  const hauntReplicaAttack = applyGameCommand(haunted.state, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'haunt-second-replica-attack', origin: 'replica', targetKind: 'player', targetId: 'P3' });
  assert.equal(hauntReplicaAttack.ok, true, 'Any replica created by Haunt may originate Spectre’s melee Attack.');
  if (hauntReplicaAttack.ok) assert.deepEqual(hauntReplicaAttack.state.pendingAttack?.attackerPosition, { x: 2, y: 5 }, 'The resolver uses the Haunt replica that can reach the selected target.');
}

const hauntEchoStrikeState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
hauntEchoStrikeState.phase = 'active'; hauntEchoStrikeState.activePlayerId = 'P1';
hauntEchoStrikeState.players.P1.position = { x: 1, y: 1 };
hauntEchoStrikeState.players.P2.position = { x: 4, y: 2 };
hauntEchoStrikeState.players.P3.position = { x: 2, y: 4 };
hauntEchoStrikeState.players.P1.hand = [{ instanceId: 'haunt-echo-strike', cardId: 'echo-strike' }];
hauntEchoStrikeState.players.P2.hand = []; hauntEchoStrikeState.players.P3.hand = [];
hauntEchoStrikeState.objects = [
  { id: 'haunt-echo-replica-p2', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 2 } },
  { id: 'haunt-echo-replica-p3', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 2, y: 5 } },
  { id: 'haunt-echo-replica-owner', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 2, y: 1 } },
];
const hauntEchoSpectreHp = hauntEchoStrikeState.players.P1.hp;
const hauntEchoP2Hp = hauntEchoStrikeState.players.P2.hp;
const hauntEchoP3Hp = hauntEchoStrikeState.players.P3.hp;
const hauntEchoAttack = applyGameCommand(hauntEchoStrikeState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'haunt-echo-strike', origin: 'replica', targetKind: 'player', targetId: 'P2' });
assert.equal(hauntEchoAttack.ok, true, 'Echo Strike may originate from one of several Haunt replicas.');
if (hauntEchoAttack.ok) {
  const hauntEchoResolved = applyCommand(hauntEchoAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(hauntEchoResolved.ok, true, 'Echo Strike resolves with several Haunt replicas.');
  if (hauntEchoResolved.ok) {
    assert.equal(hauntEchoResolved.state.players.P1.hp, hauntEchoSpectreHp, 'Echo Strike does not damage Spectre when she is adjacent to her own replica.');
    assert.equal(hauntEchoResolved.state.players.P2.hp, hauntEchoP2Hp - 3, 'The attacked dummy receives 2 combat Damage and 1 Echo Strike Damage from its adjacent replica.');
    assert.equal(hauntEchoResolved.state.players.P3.hp, hauntEchoP3Hp - 1, 'A dummy adjacent to another Haunt replica also receives 1 Echo Strike Damage.');
  }
}

const hauntFacingState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
hauntFacingState.phase = 'active'; hauntFacingState.activePlayerId = 'P1';
hauntFacingState.players.P1.position = { x: 1, y: 1 };
hauntFacingState.players.P2.position = { x: 5, y: 5 };
hauntFacingState.players.P3.position = { x: 5, y: 4 };
hauntFacingState.objects = [];
hauntFacingState.players.P1.hand = [];
hauntFacingState.players.P1.actionsRemaining = 1;
hauntFacingState.players.P1.spellEcho = [{ instanceId: 'haunt-facing-level-one', cardId: 'haunt' }, null, null];
const facingHaunt = applyGameCommand(hauntFacingState, { type: 'use-echo-perk', playerId: 'P1', position: 1 });
assert.equal(facingHaunt.ok, true, 'Haunt resolves using enemy facing.');
if (facingHaunt.ok) {
  assert.deepEqual(spectreReplicas(facingHaunt.state, 'P1').map((replica) => replica.position), [{ x: 5, y: 6 }, { x: 5, y: 3 }], 'Haunt places replicas behind each enemy’s facing toward its closest enemy, rather than projecting from Spectre.');
}

const hauntObstacleState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
hauntObstacleState.phase = 'active'; hauntObstacleState.activePlayerId = 'P1';
hauntObstacleState.players.P1.position = { x: 2, y: 2 };
hauntObstacleState.players.P2.position = { x: 4, y: 2 };
hauntObstacleState.players.P3.position = { x: 2, y: 4 };
hauntObstacleState.objects = [
  { id: 'haunt-box', name: 'Wooden Box', kind: 'wooden-box', hp: 1, maxHp: 1, position: { x: 5, y: 2 } },
  { id: 'haunt-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 2, y: 5 } },
];
hauntObstacleState.players.P1.hand = [];
hauntObstacleState.players.P1.actionsRemaining = 2;
hauntObstacleState.players.P1.spellEcho = [{ instanceId: 'haunt-obstacles-level-one', cardId: 'haunt' }, null, null];
const obstacleHaunt = applyGameCommand(hauntObstacleState, { type: 'use-echo-perk', playerId: 'P1', position: 1 });
assert.equal(obstacleHaunt.ok, true, 'Haunt resolves with occupied behind Squares.');
if (obstacleHaunt.ok) {
  const replicas = spectreReplicas(obstacleHaunt.state, 'P1');
  assert.deepEqual(replicas.map((replica) => replica.position), [{ x: 5, y: 2 }, { x: 1, y: 5 }], 'Haunt uses a Box directly behind an enemy and the next-best adjacent Square when another Object blocks behind.');
  assert.equal(replicas[0].spectreOnBoxId, 'haunt-box', 'A Haunt replica placed on a Box records its High Ground support.');
  assert.equal(replicas[1].spectreOnBoxId, null, 'A fallback replica on an empty Square is not elevated.');
  obstacleHaunt.state.players.P1.hand.push({ instanceId: 'haunt-box-high-ground-attack', cardId: 'attack-2' });
  const boxReplicaAttack = applyGameCommand(obstacleHaunt.state, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'haunt-box-high-ground-attack', origin: 'replica', targetKind: 'player', targetId: 'P2' });
  assert.equal(boxReplicaAttack.ok, true, 'A Haunt replica may Attack from atop its supporting Box.');
  if (boxReplicaAttack.ok) assert.equal(boxReplicaAttack.state.pendingAttack?.attackModifiers?.some((modifier) => modifier.source === 'High Ground advantage'), true, 'A Haunt replica atop a Box receives the High Ground ATT bonus.');
}

const soulStrikeEmptyAfterBlockState = createHotseatTestState(true, 'spectre', 'dummy');
soulStrikeEmptyAfterBlockState.phase = 'active'; soulStrikeEmptyAfterBlockState.activePlayerId = 'P1'; soulStrikeEmptyAfterBlockState.objects = [];
soulStrikeEmptyAfterBlockState.players.P1.position = { x: 3, y: 3 }; soulStrikeEmptyAfterBlockState.players.P2.position = { x: 4, y: 3 };
soulStrikeEmptyAfterBlockState.players.P1.hand = [{ instanceId: 'soul-strike-empty-after-block', cardId: 'soul-strike' }];
soulStrikeEmptyAfterBlockState.players.P2.hand = [{ instanceId: 'soul-strike-only-block', cardId: 'defend-1' }];
const soulStrikeEmptyAfterBlockHp = soulStrikeEmptyAfterBlockState.players.P2.hp;
const soulStrikeEmptyAfterBlockAttack = applyGameCommand(soulStrikeEmptyAfterBlockState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'soul-strike-empty-after-block', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(soulStrikeEmptyAfterBlockAttack.ok, true);
if (soulStrikeEmptyAfterBlockAttack.ok) {
  assert.equal(soulStrikeEmptyAfterBlockAttack.state.players.P2.hp, soulStrikeEmptyAfterBlockHp, 'Soul Strike waits until the enemy chooses whether to Block.');
  const blockedSoulStrike = applyCommand(soulStrikeEmptyAfterBlockAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'soul-strike-only-block' });
  assert.equal(blockedSoulStrike.ok, true);
  if (blockedSoulStrike.ok) {
    assert.equal(blockedSoulStrike.state.players.P2.hp, soulStrikeEmptyAfterBlockHp - 4, 'Using the only Block empties the Hand, causing 2 additional Damage plus 2 combat Damage.');
    assert.deepEqual(blockedSoulStrike.state.combatReveal?.soulStrikeResult, { outcome: 'damage', damage: 2 }, 'The combat dialogue receives Soul Strike’s empty-Hand result.');
  }
}

const soulStrikeAttackRevealState = createHotseatTestState(true, 'spectre', 'dummy');
soulStrikeAttackRevealState.phase = 'active'; soulStrikeAttackRevealState.activePlayerId = 'P1'; soulStrikeAttackRevealState.objects = [];
soulStrikeAttackRevealState.players.P1.position = { x: 3, y: 3 }; soulStrikeAttackRevealState.players.P2.position = { x: 4, y: 3 };
soulStrikeAttackRevealState.players.P1.hand = [{ instanceId: 'soul-strike-reveal-attack', cardId: 'soul-strike' }];
soulStrikeAttackRevealState.players.P2.hand = [{ instanceId: 'soul-strike-marked-attack', cardId: 'attack-2' }];
const soulStrikeAttackReveal = applyCommand(applyGameCommand(soulStrikeAttackRevealState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'soul-strike-reveal-attack', origin: 'spectre', targetKind: 'player', targetId: 'P2' }).state, { type: 'pass-defense', playerId: 'P2' });
assert.equal(soulStrikeAttackReveal.ok, true);
if (soulStrikeAttackReveal.ok) {
  const marked = soulStrikeAttackReveal.state.players.P2.hand.find((card: any) => card.instanceId === 'soul-strike-marked-attack');
  assert.deepEqual(marked?.revealedToPlayerIds, ['P1'], 'Soul Strike privately reveals the random Attack to Spectre after defense is chosen.');
  assert.equal(marked?.soulStrikeForcedUse, 'attack', 'The revealed Attack is marked for forced use.');
  assert.deepEqual(soulStrikeAttackReveal.state.combatReveal?.soulStrikeResult, { cardId: 'attack-2', outcome: 'forced-attack' }, 'The revealed Attack is included in the combat dialogue summary.');
  soulStrikeAttackReveal.state.phase = 'active'; soulStrikeAttackReveal.state.activePlayerId = 'P2'; soulStrikeAttackReveal.state.players.P2.actionsRemaining = 2;
  soulStrikeAttackReveal.state.players.P2.hand.push({ instanceId: 'soul-strike-other-attack', cardId: 'attack-3' });
  assert.equal(applyGameCommand(soulStrikeAttackReveal.state, { type: 'attack', playerId: 'P2', cardInstanceId: 'soul-strike-other-attack', targetId: 'P1', targetKind: 'player' }).ok, false, 'Another Attack cannot be used while the marked Attack remains in Hand.');
  assert.equal(applyGameCommand(soulStrikeAttackReveal.state, { type: 'attack', playerId: 'P2', cardInstanceId: 'soul-strike-marked-attack', targetId: 'P1', targetKind: 'player' }).ok, true, 'The marked Attack can be used first.');
}

for (const [oldCardId, oldMark, newCardId, expectedOutcome] of [
  ['attack-2', 'attack', 'defend-1', 'forced-defend'],
  ['defend-1', 'defend', 'attack-2', 'forced-attack'],
  ['attack-2', 'attack', 'replicate', 'discarded-perk'],
] as const) {
  const replacementState = createHotseatTestState(true, 'spectre', 'dummy');
  replacementState.phase = 'active'; replacementState.activePlayerId = 'P1'; replacementState.objects = [];
  replacementState.players.P1.position = { x: 3, y: 3 }; replacementState.players.P2.position = { x: 4, y: 3 };
  replacementState.players.P1.hand = [{ instanceId: 'soul-strike-replacement', cardId: 'soul-strike' }];
  replacementState.players.P2.hand = [
    { instanceId: 'previously-marked-card', cardId: oldCardId, revealedToPlayerIds: ['P1'], soulStrikeForcedUse: oldMark },
    { instanceId: 'new-soul-strike-card', cardId: newCardId },
  ];
  const replacementAttack = applyGameCommand(replacementState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'soul-strike-replacement', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
  assert.equal(replacementAttack.ok, true);
  if (!replacementAttack.ok) continue;
  const previousRandom = Math.random;
  Math.random = () => 0.999;
  let replacementResult: ReturnType<typeof applyCommand>;
  try { replacementResult = applyCommand(replacementAttack.state, { type: 'pass-defense', playerId: 'P2' }); }
  finally { Math.random = previousRandom; }
  assert.equal(replacementResult.ok, true);
  if (!replacementResult.ok) continue;
  assert.equal(replacementResult.state.combatReveal?.soulStrikeResult?.outcome, expectedOutcome, 'Soul Strike resolves the newly selected Card.');
  const oldCard = replacementResult.state.players.P2.hand.find((card: any) => card.instanceId === 'previously-marked-card');
  assert.equal(oldCard?.soulStrikeForcedUse, undefined, 'The new Soul Strike result clears the previous forced-use mark.');
  assert.deepEqual(oldCard?.revealedToPlayerIds, ['P1'], 'Replacing a mark does not erase a Card still revealed in Hand.');
  const newCard = replacementResult.state.players.P2.hand.find((card: any) => card.instanceId === 'new-soul-strike-card');
  assert.equal(newCard?.soulStrikeForcedUse, expectedOutcome === 'forced-defend' ? 'defend' : expectedOutcome === 'forced-attack' ? 'attack' : undefined, 'Only a newly revealed Attack or Block remains marked.');
}

const soulStrikePerkRevealState = createHotseatTestState(true, 'spectre', 'dummy');
soulStrikePerkRevealState.phase = 'active'; soulStrikePerkRevealState.activePlayerId = 'P1'; soulStrikePerkRevealState.objects = [];
soulStrikePerkRevealState.players.P1.position = { x: 3, y: 3 }; soulStrikePerkRevealState.players.P2.position = { x: 4, y: 3 };
soulStrikePerkRevealState.players.P1.hand = [{ instanceId: 'soul-strike-reveal-perk', cardId: 'soul-strike' }];
soulStrikePerkRevealState.players.P2.hand = [{ instanceId: 'soul-strike-perk', cardId: 'replicate' }];
const soulStrikePerkAttack = applyGameCommand(soulStrikePerkRevealState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'soul-strike-reveal-perk', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(soulStrikePerkAttack.ok, true);
if (soulStrikePerkAttack.ok) {
  const soulStrikePerkResolved = applyCommand(soulStrikePerkAttack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(soulStrikePerkResolved.ok, true);
  if (soulStrikePerkResolved.ok) {
    assert.equal(soulStrikePerkResolved.state.players.P2.discard.some((card: any) => card.instanceId === 'soul-strike-perk'), true, 'A randomly revealed Perk is discarded.');
    assert.deepEqual(soulStrikePerkResolved.state.combatReveal?.soulStrikeResult, { cardId: 'replicate', outcome: 'discarded-perk' }, 'The discarded Perk is included in the combat dialogue summary.');
  }
}

const soulStrikeForcedBlockState = createHotseatTestState(true, 'dummy', 'dummy');
soulStrikeForcedBlockState.phase = 'active'; soulStrikeForcedBlockState.activePlayerId = 'P1'; soulStrikeForcedBlockState.objects = [];
soulStrikeForcedBlockState.players.P1.position = { x: 3, y: 3 }; soulStrikeForcedBlockState.players.P2.position = { x: 4, y: 3 };
soulStrikeForcedBlockState.players.P1.hand = [{ instanceId: 'forced-block-test-attack', cardId: 'attack-2' }];
soulStrikeForcedBlockState.players.P2.hand = [{ instanceId: 'soul-strike-marked-block', cardId: 'defend-1', soulStrikeForcedUse: 'defend' }, { instanceId: 'soul-strike-other-block', cardId: 'split' }];
const forcedBlockAttack = applyGameCommand(soulStrikeForcedBlockState, { type: 'attack', playerId: 'P1', cardInstanceId: 'forced-block-test-attack', targetId: 'P2', targetKind: 'player' });
assert.equal(forcedBlockAttack.ok, true);
if (forcedBlockAttack.ok) {
  assert.equal(applyGameCommand(forcedBlockAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'soul-strike-other-block' }).ok, false, 'Another Block cannot be used while the marked Block remains in Hand.');
  assert.equal(applyGameCommand(forcedBlockAttack.state, { type: 'pass-defense', playerId: 'P2' }).ok, true, 'The enemy may take the hit instead of using the marked Block.');
}

const soulStrikeDeferredMarkState = createHotseatTestState(true, 'spectre', 'dummy');
soulStrikeDeferredMarkState.phase = 'active'; soulStrikeDeferredMarkState.activePlayerId = 'P1'; soulStrikeDeferredMarkState.objects = [];
soulStrikeDeferredMarkState.players.P1.position = { x: 3, y: 3 }; soulStrikeDeferredMarkState.players.P2.position = { x: 4, y: 3 };
soulStrikeDeferredMarkState.players.P1.hand = [{ instanceId: 'soul-strike-deferred-mark', cardId: 'soul-strike' }];
soulStrikeDeferredMarkState.players.P2.hand = [
  { instanceId: 'soul-strike-committed-block', cardId: 'arcane-barrier' },
  { instanceId: 'soul-strike-future-block', cardId: 'spellblock' },
  { instanceId: 'soul-strike-helmet-choice', cardId: 'mythril-helmet', revealedToOpponent: true },
];
const soulStrikeDeferredAttack = applyGameCommand(soulStrikeDeferredMarkState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'soul-strike-deferred-mark', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(soulStrikeDeferredAttack.ok, true);
if (soulStrikeDeferredAttack.ok) {
  const soulStrikeDefenseCommitted = applyGameCommand(soulStrikeDeferredAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'soul-strike-committed-block' });
  assert.equal(soulStrikeDefenseCommitted.ok, true, 'Soul Strike accepts the defender’s selected Block before revealing another Card.');
  if (soulStrikeDefenseCommitted.ok) {
    assert.equal(soulStrikeDefenseCommitted.state.phase, 'choosing-mythril-helmet', 'The selected Block may open an intervening combat choice.');
    assert.equal(soulStrikeDefenseCommitted.state.players.P2.hand.some((card) => card.soulStrikeForcedUse === 'defend'), false, 'Soul Strike does not mark a future Block before intervening combat choices finish.');
    const soulStrikeHelmetDeclined = applyGameCommand(soulStrikeDefenseCommitted.state, { type: 'mythril-helmet-decision', playerId: 'P2', use: false });
    assert.equal(soulStrikeHelmetDeclined.ok, true, 'Resuming the committed defense is not rejected by a prematurely marked Block.');
    if (soulStrikeHelmetDeclined.ok) {
      assert.equal(soulStrikeHelmetDeclined.state.players.P2.hand.find((card) => card.instanceId === 'soul-strike-future-block')?.soulStrikeForcedUse, 'defend', 'Soul Strike marks the revealed Block only after the committed defense proceeds to combat.');
      assert.equal(soulStrikeHelmetDeclined.state.players.P2.hand.some((card) => card.instanceId === 'soul-strike-committed-block'), false, 'The originally selected Block is used and discarded normally.');
    }
  }
}

const soulStrikeMarkerDiscardState = createHotseatTestState(true, 'dummy', 'dummy');
soulStrikeMarkerDiscardState.phase = 'choosing-end-discard'; soulStrikeMarkerDiscardState.activePlayerId = 'P1';
soulStrikeMarkerDiscardState.players.P1.hand = [
  { instanceId: 'discard-marked-attack', cardId: 'attack-2', revealedToOpponent: true, revealedToPlayerIds: ['P2'], soulStrikeForcedUse: 'attack' },
  { instanceId: 'discard-filler-1', cardId: 'attack-2' }, { instanceId: 'discard-filler-2', cardId: 'attack-2' },
  { instanceId: 'discard-filler-3', cardId: 'attack-2' }, { instanceId: 'discard-filler-4', cardId: 'attack-2' },
  { instanceId: 'discard-filler-5', cardId: 'attack-2' },
];
const discardedSoulStrikeMarker = applyGameCommand(soulStrikeMarkerDiscardState, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'discard-marked-attack' });
assert.equal(discardedSoulStrikeMarker.ok, true, 'A Soul Strike-marked Card may be discarded for the Hand limit.');
if (discardedSoulStrikeMarker.ok) {
  const discardedMarkedCard = discardedSoulStrikeMarker.state.players.P1.discard.find((card) => card.instanceId === 'discard-marked-attack');
  assert.equal(discardedMarkedCard?.soulStrikeForcedUse, undefined, 'The forced-use marker ends when the Card leaves Hand.');
  assert.equal(discardedMarkedCard?.revealedToOpponent, false, 'A discarded Card is no longer globally revealed.');
  assert.equal(discardedMarkedCard?.revealedToPlayerIds, undefined, 'A discarded Card forgets Soul Strike’s private reveal viewers.');
  discardedSoulStrikeMarker.state.players.P1.deck = [];
  discardedSoulStrikeMarker.state.players.P1.discard = [discardedMarkedCard!];
  assert.equal(drawCards(discardedSoulStrikeMarker.state.players.P1, 1), 1, 'The discarded Card can be shuffled and drawn again.');
  const recycledMarkedCard = discardedSoulStrikeMarker.state.players.P1.hand.find((card) => card.instanceId === 'discard-marked-attack');
  assert.equal(isCardRevealedToOpponents(discardedSoulStrikeMarker.state.players.P1, recycledMarkedCard!, 'P2'), false, 'The recycled Card returns to Hand unrevealed.');
}

const shadowOriginState = createHotseatTestState(true, 'spectre', 'dummy') as any;
shadowOriginState.phase = 'active';
shadowOriginState.activePlayerId = 'P1';
shadowOriginState.players.P1.position = { x: 1, y: 1 };
shadowOriginState.objects = [
  { id: 'shadow-origin-replica-one', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 4 } },
  { id: 'shadow-origin-replica-two', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 6, y: 6 } },
];
shadowOriginState.players.P1.hand = [{ instanceId: 'shadow-origin-card', cardId: 'shadow-dagger' }];
const shadowOriginStarted = applyGameCommand(shadowOriginState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'shadow-origin-card', destination: 'direct' });
assert.equal(shadowOriginStarted.ok, true, 'Shadow Dagger begins body selection before direction selection.');
if (shadowOriginStarted.ok) {
  const shadowReplicaSelected = applyGameCommand(shadowOriginStarted.state, { type: 'spectre-perk-origin-select', playerId: 'P1', origin: 'replica', replicaId: 'shadow-origin-replica-two' });
  assert.equal(shadowReplicaSelected.ok, true);
  if (shadowReplicaSelected.ok) {
    const shadowOriginConfirmed = applyGameCommand(shadowReplicaSelected.state, { type: 'spectre-perk-origin-confirm', playerId: 'P1' });
    assert.equal(shadowOriginConfirmed.ok, true, 'Confirming Shadow Dagger origin advances to direction selection.');
    if (shadowOriginConfirmed.ok) {
      assert.equal(shadowOriginConfirmed.state.phase, 'choosing-arkane-arow-target');
      assert.deepEqual((shadowOriginConfirmed.state as any).spectreShadow.originPosition, { x: 6, y: 6 }, 'Shadow Dagger stores the specifically selected replica origin position.');
      const shadowCancelled = applyGameCommand(shadowOriginConfirmed.state, { type: 'cancel-targeting', playerId: 'P1' });
      assert.equal(shadowCancelled.ok, true, 'Shadow Dagger remains cancellable during direction selection.');
      if (shadowCancelled.ok) {
        assert.equal(shadowCancelled.state.players.P1.hand.some((card: any) => card.instanceId === 'shadow-origin-card'), true, 'Cancelling Shadow Dagger restores its Card.');
        assert.equal(shadowCancelled.state.spellProjectiles.length, 0, 'Cancelling before the throw creates no projectile or trail.');
      }
    }
  }
}

const singleReplicaRelocateState = createHotseatTestState(true, 'spectre', 'dummy') as any;
singleReplicaRelocateState.phase = 'active'; singleReplicaRelocateState.activePlayerId = 'P1';
singleReplicaRelocateState.players.P1.position = { x: 1, y: 1 };
singleReplicaRelocateState.players.P1.freeMoveUsed = true;
singleReplicaRelocateState.players.P1.movementRemaining = 0;
singleReplicaRelocateState.players.P1.hand = [{ instanceId: 'single-replica-relocate', cardId: 'relocate' }];
singleReplicaRelocateState.objects = [
  { id: 'only-relocate-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 4 } },
];
const singleReplicaRelocated = applyGameCommand(singleReplicaRelocateState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'single-replica-relocate', destination: 'direct' });
assert.equal(singleReplicaRelocated.ok, true, 'Relocate resolves when exactly one replica is available.');
if (singleReplicaRelocated.ok) {
  assert.equal(singleReplicaRelocated.state.phase, 'active', 'Relocate skips replica selection when there is only one valid choice.');
  assert.equal(singleReplicaRelocated.state.spectrePerkOrigin, undefined, 'Single-replica Relocate does not create a redundant origin choice.');
  assert.deepEqual(singleReplicaRelocated.state.players.P1.position, { x: 4, y: 4 }, 'Spectre immediately swaps with her only replica.');
  assert.deepEqual(singleReplicaRelocated.state.objects.find((object: any) => object.id === 'only-relocate-replica')?.position, { x: 1, y: 1 }, 'The only replica immediately moves to Spectre’s former Square.');
  assert.equal(singleReplicaRelocated.state.players.P1.movementRemaining, 0, 'Relocate Level 1 does not grant the Level 2 movement bonus.');
  assert.equal(singleReplicaRelocated.state.players.P1.spectreAttackBonus, 0, 'Relocate no longer grants temporary ATT.');
  assert.equal(singleReplicaRelocated.state.players.P1.spectreRelocateTetherReplicaId, 'only-relocate-replica', 'Relocate keeps its tether active through the end of Spectre\'s turn.');
}

const relocateLevelTwoState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
relocateLevelTwoState.phase = 'active'; relocateLevelTwoState.activePlayerId = 'P1';
relocateLevelTwoState.players.P1.position = { x: 1, y: 1 };
relocateLevelTwoState.players.P1.freeMoveUsed = true;
relocateLevelTwoState.players.P1.movementRemaining = 0;
relocateLevelTwoState.players.P1.hand = [{ instanceId: 'relocate-level-two-headache', cardId: 'headache' }];
relocateLevelTwoState.players.P1.spellEcho = [null, { instanceId: 'relocate-level-two', cardId: 'relocate' }, null];
relocateLevelTwoState.objects = [{ id: 'relocate-level-two-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 1 } }];
const relocateLevelTwoPlayed = applyGameCommand(relocateLevelTwoState, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(relocateLevelTwoPlayed.ok, true, 'Relocate Level 2 resolves the swap before its Status choice.');
if (relocateLevelTwoPlayed.ok) {
  assert.equal(relocateLevelTwoPlayed.state.players.P1.movementRemaining, 1, 'Relocate Level 2 grants +1 MOV.');
  assert.equal(relocateLevelTwoPlayed.state.phase, 'choosing-blessed-prayer-discard', 'Relocate Level 2 asks Spectre to choose a negative Status Card.');
  const relocateStatusRemoved = applyGameCommand(relocateLevelTwoPlayed.state, { type: 'spectre-status-choice', playerId: 'P1', cardInstanceId: 'relocate-level-two-headache' });
  assert.equal(relocateStatusRemoved.ok, true, 'Relocate Level 2 removes the chosen negative Status Card.');
  if (relocateStatusRemoved.ok) {
    assert.equal(relocateStatusRemoved.state.players.P1.hand.some((card: any) => card.instanceId === 'relocate-level-two-headache'), false);
    const relocateTurnEnded = applyGameCommand(relocateStatusRemoved.state, { type: 'end-turn', playerId: 'P1' });
    assert.equal(relocateTurnEnded.ok, true);
    if (relocateTurnEnded.ok) assert.equal(relocateTurnEnded.state.players.P1.spectreRelocateTetherReplicaId, null, 'Relocate tether expires at the end of Spectre\'s turn.');
  }
}

const relocateTetherDamageState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
relocateTetherDamageState.phase = 'active'; relocateTetherDamageState.activePlayerId = 'P1';
relocateTetherDamageState.players.P1.position = { x: 1, y: 1 };
relocateTetherDamageState.players.P2.position = { x: 3, y: 2 };
relocateTetherDamageState.players.P3.position = { x: 3, y: 3 };
relocateTetherDamageState.players.P1.hand = [{ instanceId: 'relocate-tether-damage', cardId: 'relocate' }];
relocateTetherDamageState.objects = [{ id: 'relocate-tether-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 2 } }];
const relocateTetherTargetHp = relocateTetherDamageState.players.P2.hp;
const relocateOffLineTargetHp = relocateTetherDamageState.players.P3.hp;
const relocateTetherDamaged = applyGameCommand(relocateTetherDamageState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'relocate-tether-damage', destination: 'direct' });
assert.equal(relocateTetherDamaged.ok, true, 'Level 1 Relocate resolves with a selected replica.');
if (relocateTetherDamaged.ok) {
  assert.equal(relocateTetherDamaged.state.players.P2.hp, relocateTetherTargetHp - 1, 'Relocate Level 1 deals 1 Damage when the tether crosses any part of an enemy tile.');
  assert.equal(relocateTetherDamaged.state.players.P3.hp, relocateOffLineTargetHp, 'Relocate Level 1 does not damage enemies outside the tether line.');
}

const relocateMovingTetherState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
relocateMovingTetherState.phase = 'active'; relocateMovingTetherState.activePlayerId = 'P1'; relocateMovingTetherState.objects = [];
relocateMovingTetherState.players.P1.position = { x: 1, y: 1 };
relocateMovingTetherState.players.P2.position = { x: 3, y: 3 };
relocateMovingTetherState.players.P3.position = { x: 8, y: 7 };
relocateMovingTetherState.players.P1.hand = [{ instanceId: 'relocate-moving-tether', cardId: 'relocate' }];
relocateMovingTetherState.objects = [{ id: 'relocate-moving-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 5, y: 1 } }];
const relocateBeforeMovingHp = relocateMovingTetherState.players.P2.hp;
const relocateBeforeMoving = applyGameCommand(relocateMovingTetherState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'relocate-moving-tether', destination: 'direct' });
assert.equal(relocateBeforeMoving.ok, true);
if (relocateBeforeMoving.ok) {
  assert.equal(relocateBeforeMoving.state.players.P2.hp, relocateBeforeMovingHp, 'Relocate does not initially damage an enemy outside the tether.');
  relocateBeforeMoving.state.players.P1.movementRemaining = 8;
  relocateBeforeMoving.state.players.P1.freeMoveUsed = true;
  const movingTetherCrossed = applyGameCommand(relocateBeforeMoving.state, { type: 'move', playerId: 'P1', to: { x: 5, y: 5 } });
  assert.equal(movingTetherCrossed.ok, true, 'Spectre can move while the Relocate tether persists.');
  if (movingTetherCrossed.ok) {
    assert.equal(movingTetherCrossed.state.players.P2.hp, relocateBeforeMovingHp - 1, 'Relocate deals 1 Damage when Spectre movement makes the tether newly intersect an enemy tile.');
    movingTetherCrossed.state.players.P1.movementRemaining = 8;
    const movingTetherStillCrossing = applyGameCommand(movingTetherCrossed.state, { type: 'move', playerId: 'P1', to: { x: 5, y: 4 } });
    assert.equal(movingTetherStillCrossing.ok, true);
    if (movingTetherStillCrossing.ok) assert.equal(movingTetherStillCrossing.state.players.P2.hp, relocateBeforeMovingHp - 1, 'An enemy remaining inside the moving tether is not damaged repeatedly.');
  }
}

const multiReplicaRelocateState = createHotseatTestState(true, 'spectre', 'dummy') as any;
multiReplicaRelocateState.phase = 'active'; multiReplicaRelocateState.activePlayerId = 'P1';
multiReplicaRelocateState.players.P1.position = { x: 1, y: 1 };
multiReplicaRelocateState.players.P1.hand = [{ instanceId: 'multi-replica-relocate', cardId: 'relocate' }];
multiReplicaRelocateState.objects = [
  { id: 'relocate-replica-one', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 4 } },
  { id: 'relocate-replica-two', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 6, y: 6 } },
];
const multiReplicaRelocateStarted = applyGameCommand(multiReplicaRelocateState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'multi-replica-relocate', destination: 'direct' });
assert.equal(multiReplicaRelocateStarted.ok, true, 'Relocate begins replica selection.');
if (multiReplicaRelocateStarted.ok) {
  assert.equal(multiReplicaRelocateStarted.state.phase, 'choosing-spectre-perk-origin', 'Relocate uses the shared Spectre body-selection controls.');
  const secondReplicaSelected = applyGameCommand(multiReplicaRelocateStarted.state, { type: 'spectre-perk-origin-select', playerId: 'P1', origin: 'replica', replicaId: 'relocate-replica-two' });
  assert.equal(secondReplicaSelected.ok, true, 'Relocate allows a specific Haunt replica to be selected.');
  if (secondReplicaSelected.ok) {
    const multiReplicaRelocated = applyGameCommand(secondReplicaSelected.state, { type: 'spectre-perk-origin-confirm', playerId: 'P1' });
    assert.equal(multiReplicaRelocated.ok, true, 'Enter-style confirmation resolves Relocate with the selected replica.');
    if (multiReplicaRelocated.ok) {
      assert.deepEqual(multiReplicaRelocated.state.players.P1.position, { x: 6, y: 6 }, 'Spectre swaps with the specifically selected replica.');
      assert.deepEqual(multiReplicaRelocated.state.objects.find((object: any) => object.id === 'relocate-replica-two')?.position, { x: 1, y: 1 }, 'The selected replica moves to Spectre’s former Square.');
      assert.deepEqual(multiReplicaRelocated.state.objects.find((object: any) => object.id === 'relocate-replica-one')?.position, { x: 4, y: 4 }, 'The unselected replica remains in place.');
    }
  }
}

const shadowReplicaThrowState = createHotseatTestState(true, 'spectre', 'dummy') as any;
shadowReplicaThrowState.phase = 'choosing-arkane-arow-target';
shadowReplicaThrowState.activePlayerId = 'P1';
shadowReplicaThrowState.players.P1.position = { x: 1, y: 1 };
shadowReplicaThrowState.objects = [{ id: 'shadow-throw-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P1', hp: 999, maxHp: 999, position: { x: 4, y: 4 } }];
shadowReplicaThrowState.spectreShadow = { casterId: 'P1', level: 1, origin: 'replica', originPosition: { x: 4, y: 4 }, trail: [], undo: null };
const shadowReplicaThrow = applyGameCommand(shadowReplicaThrowState, { type: 'spectre-shadow-direction', playerId: 'P1', to: { x: 5, y: 4 } });
assert.equal(shadowReplicaThrow.ok, true);
if (shadowReplicaThrow.ok) {
  assert.deepEqual((shadowReplicaThrow.state as any).spectreShadow.trail[0], { x: 5, y: 4 }, 'Replica-origin Shadow Dagger trail starts next to the replica.');
  assert.deepEqual(shadowReplicaThrow.state.spellProjectiles.at(-1)?.from, { x: 4, y: 4 }, 'Replica-origin Shadow Dagger projectile starts from the replica.');
}

const shadowWithoutReplicaState = createHotseatTestState(true, 'spectre', 'dummy') as any;
shadowWithoutReplicaState.phase = 'active';
shadowWithoutReplicaState.activePlayerId = 'P1';
shadowWithoutReplicaState.objects = [];
shadowWithoutReplicaState.players.P1.hand = [{ instanceId: 'shadow-no-replica', cardId: 'shadow-dagger' }];
const shadowWithoutReplica = applyGameCommand(shadowWithoutReplicaState, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'shadow-no-replica', destination: 'direct' });
assert.equal(shadowWithoutReplica.ok, true, 'Shadow Dagger may be used without a replica.');
if (shadowWithoutReplica.ok) {
  assert.equal(shadowWithoutReplica.state.phase, 'choosing-arkane-arow-target', 'Shadow Dagger skips body selection when no replica exists.');
  assert.deepEqual(shadowWithoutReplica.state.spectreShadow?.originPosition, shadowWithoutReplica.state.players.P1.position, 'Shadow Dagger immediately uses Spectre as its origin without a replica.');
}

const shadowMovementState = createTrenchTestState(true, 'spectre', 'dummy') as any;
shadowMovementState.objects = [{ id: 'trail-column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 3, y: 3 } }];
shadowMovementState.players.P1.position = { x: 3, y: 4 }; // C5 Trench
shadowMovementState.spectreShadow = { casterId: 'P1', level: 1, trail: [{ x: 3, y: 3 }, { x: 3, y: 2 }], undo: null };
const shadowPath = movementPath(shadowMovementState, shadowMovementState.players.P1, { x: 3, y: 2 });
assert.deepEqual(shadowPath, [{ x: 3, y: 3 }, { x: 3, y: 2 }], 'Shadow trail crosses a Column and overrides forbidden Trench ascent.');
assert.equal(movementCost(shadowMovementState, shadowMovementState.players.P1, shadowPath), 1, 'Entering the Column costs 1 MOV, while leaving it along the trail costs 0 MOV.');

const shadowTransitState = createHotseatTestState(true, 'spectre', 2, 'dummy') as any;
shadowTransitState.objects = [
  { id: 'trail-shield', name: 'Shield', kind: 'orkk-shield', hp: 3, maxHp: 3, position: { x: 2, y: 1 } },
  { id: 'trail-tomb', name: 'Tomb', kind: 'tomb', hp: 3, maxHp: 3, position: { x: 4, y: 1 } },
  { id: 'trail-column-2', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 5, y: 1 } },
  { id: 'trail-box', name: 'Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 8, y: 1 } },
];
shadowTransitState.players.P1.position = { x: 1, y: 1 };
shadowTransitState.players.P2.position = { x: 3, y: 1 };
shadowTransitState.spectreShadow = { casterId: 'P1', level: 1, trail: Array.from({ length: 7 }, (_, index) => ({ x: index + 2, y: 1 })), undo: null };
const occupiedShadowPath = movementPath(shadowTransitState, shadowTransitState.players.P1, { x: 7, y: 1 });
assert.deepEqual(occupiedShadowPath, Array.from({ length: 6 }, (_, index) => ({ x: index + 2, y: 1 })), 'Shadow trail permits transit through an enemy, Shield, Tomb, Column, and Box.');
assert.equal(movementCost(shadowTransitState, shadowTransitState.players.P1, occupiedShadowPath), 2, 'Entering the first transit Object and the second ordinary empty Square each cost 1 MOV; exits from non-Box occupied Squares are free.');
for (const x of [2, 3, 4, 5]) {
  const transitPath = movementPath(shadowTransitState, shadowTransitState.players.P1, { x, y: 1 });
  assert.equal(transitPath.length, x - 1, 'Spectre may select an occupied trail Square as an intermediate movement destination.');
  assert.equal(movementCost(shadowTransitState, shadowTransitState.players.P1, transitPath), 1, 'Entering the first character or non-Box Object costs 1 MOV; each subsequent occupied-to-occupied exit is free.');
}
assert.deepEqual(movementPath(shadowTransitState, shadowTransitState.players.P1, { x: 8, y: 1 }), Array.from({ length: 7 }, (_, index) => ({ x: index + 2, y: 1 })), 'Spectre may finish movement on a Box.');
assert.equal(movementCost(shadowTransitState, shadowTransitState.players.P1, movementPath(shadowTransitState, shadowTransitState.players.P1, { x: 8, y: 1 })), 3, 'Entering the first transit Object, crossing the second ordinary empty Square, and entering the Box each cost 1 MOV.');
shadowTransitState.phase = 'active';
shadowTransitState.activePlayerId = 'P1';
shadowTransitState.players.P1.movementRemaining = 0;
const enterShadowColumnWithoutMovement = applyGameCommand(shadowTransitState, { type: 'move', playerId: 'P1', to: { x: 5, y: 1 } });
assert.equal(enterShadowColumnWithoutMovement.ok, false, 'A Column is unreachable from an empty Square when Spectre has 0 MOV.');
shadowTransitState.players.P1.movementRemaining = 1;
const enterShadowColumn = applyGameCommand(shadowTransitState, { type: 'move', playerId: 'P1', to: { x: 5, y: 1 } });
assert.equal(enterShadowColumn.ok, true, 'Spectre may enter a Column on the Shadow trail as an intermediate destination.');
if (enterShadowColumn.ok) {
  assert.equal(enterShadowColumn.state.players.P1.movementRemaining, 0, 'Entering the Column consumes 1 MOV.');
  const endInsideColumn = applyGameCommand(enterShadowColumn.state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(endInsideColumn.ok, false, 'Spectre cannot end the turn inside a Column.');
  const freeExitPath = movementPath(enterShadowColumn.state, enterShadowColumn.state.players.P1, { x: 6, y: 1 });
  assert.equal(movementCost(enterShadowColumn.state, enterShadowColumn.state.players.P1, freeExitPath), 0, `Leaving an occupied trail chain is free. Path: ${JSON.stringify(freeExitPath)}`);
  const leaveShadowColumn = applyGameCommand(enterShadowColumn.state, { type: 'move', playerId: 'P1', to: { x: 6, y: 1 } });
  assert.equal(leaveShadowColumn.ok, true, 'Spectre may leave a Column along the Shadow trail with 0 MOV.');
  if (leaveShadowColumn.ok) assert.equal(leaveShadowColumn.state.players.P1.movementRemaining, 0, 'The free exit from the occupied trail chain consumes no additional MOV.');
}

const shadowCharacterExitState = createHotseatTestState(true, 'spectre', 2, 'dummy') as any;
shadowCharacterExitState.phase = 'active';
shadowCharacterExitState.activePlayerId = 'P1';
shadowCharacterExitState.objects = [];
shadowCharacterExitState.players.P1.position = { x: 3, y: 1 };
shadowCharacterExitState.players.P2.position = { x: 3, y: 1 };
shadowCharacterExitState.players.P1.movementRemaining = 0;
shadowCharacterExitState.spectreShadow = { casterId: 'P1', level: 1, trail: Array.from({ length: 7 }, (_, index) => ({ x: index + 2, y: 1 })), undo: null };
const shadowCharacterExitPath = movementPath(shadowCharacterExitState, shadowCharacterExitState.players.P1, { x: 4, y: 1 });
assert.deepEqual(shadowCharacterExitPath, [{ x: 4, y: 1 }], 'A shared character Square has a direct exit along the Shadow trail.');
assert.equal(movementCost(shadowCharacterExitState, shadowCharacterExitState.players.P1, shadowCharacterExitPath), 0, 'Leaving a character Square along the Shadow trail costs 0 MOV.');
const shadowCharacterExit = applyGameCommand(shadowCharacterExitState, { type: 'move', playerId: 'P1', to: { x: 4, y: 1 } });
assert.equal(shadowCharacterExit.ok, true, 'Spectre may leave a character Square along the Shadow trail with 0 MOV.');
if (shadowCharacterExit.ok) assert.deepEqual(shadowCharacterExit.state.players.P1.position, { x: 4, y: 1 }, 'The free character exit reaches the selected trail Square.');

const highgroundBoxState = createHotseatTestState(true, 'spectre', 2, 'dummy');
highgroundBoxState.phase = 'active';
highgroundBoxState.activePlayerId = 'P1';
highgroundBoxState.players.P1.position = { x: 4, y: 3 }; // D4 High Ground
highgroundBoxState.players.P2.position = { x: 5, y: 3 }; // E4 High Ground
highgroundBoxState.objects = [{ id: 'highground-spectre-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 3 } }];
highgroundBoxState.players.P1.spectreOnBoxId = 'highground-spectre-box';
highgroundBoxState.players.P1.hand = [{ instanceId: 'box-highground-attack', cardId: 'deja-vu' }];
const highgroundBoxAttack = applyGameCommand(highgroundBoxState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'box-highground-attack', origin: 'spectre', targetKind: 'player', targetId: 'P2' });
assert.equal(highgroundBoxAttack.ok, true, 'Spectre may attack from a Box on High Ground.');
if (highgroundBoxAttack.ok) {
  assert.equal(highgroundBoxAttack.state.pendingAttack?.attackValue, 2, 'A High Ground Box is one level above ordinary High Ground and grants +1 ATT against it.');
  assert.equal(highgroundBoxAttack.state.pendingAttack?.attackModifiers?.some((modifier) => modifier.source === 'High Ground advantage' && modifier.value === 1), true, 'The extra Box elevation is reported as High Ground advantage.');
}

const highgroundBoxRangeState = createHotseatTestState(true, 'spectre', 2, 'dummy');
highgroundBoxRangeState.phase = 'active';
highgroundBoxRangeState.activePlayerId = 'P1';
highgroundBoxRangeState.players.P1.position = { x: 4, y: 3 };
highgroundBoxRangeState.players.P2.position = { x: 6, y: 3 };
highgroundBoxRangeState.objects = [{ id: 'range-spectre-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 3 } }];
highgroundBoxRangeState.players.P1.spectreOnBoxId = 'range-spectre-box';
highgroundBoxRangeState.players.P1.hand = [{ instanceId: 'box-range-attack', cardId: 'deja-vu' }];
assert.equal(applyGameCommand(highgroundBoxRangeState, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'box-range-attack', origin: 'spectre', targetKind: 'player', targetId: 'P2' }).ok, false, 'Box elevation does not increase Spectre’s melee Attack Range.');

const highgroundBoxFallState = createHotseatTestState(true, 'spectre', 2, 'dummy');
highgroundBoxFallState.phase = 'active';
highgroundBoxFallState.activePlayerId = 'P2';
highgroundBoxFallState.players.P1.position = { x: 4, y: 3 };
highgroundBoxFallState.players.P2.position = { x: 5, y: 3 };
highgroundBoxFallState.objects = [{ id: 'fall-highground-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 3 } }];
highgroundBoxFallState.players.P1.spectreOnBoxId = 'fall-highground-box';
highgroundBoxFallState.players.P2.hand = [{ instanceId: 'destroy-highground-box', cardId: 'attack-2' }];
const hpBeforeHighgroundBoxFall = highgroundBoxFallState.players.P1.hp;
const destroyHighgroundBox = applyGameCommand(highgroundBoxFallState, { type: 'attack', playerId: 'P2', cardInstanceId: 'destroy-highground-box', targetKind: 'object', targetId: 'fall-highground-box' });
assert.equal(destroyHighgroundBox.ok, true, 'An adjacent enemy may destroy Spectre’s supporting High Ground Box.');
if (destroyHighgroundBox.ok) {
  assert.equal(destroyHighgroundBox.state.players.P1.hp, hpBeforeHighgroundBoxFall - 1, 'Falling from a destroyed Box deals 1 Damage even when Spectre lands on High Ground.');
  assert.equal(destroyHighgroundBox.state.players.P1.spectreOnBoxId, null, 'Destroying the Box clears Box-top occupancy.');
}

const shadowStealState = createHotseatTestState(true, 'spectre', 3, 'dummy') as any;
shadowStealState.phase = 'choosing-arkane-arow-target';
shadowStealState.activePlayerId = 'P1';
shadowStealState.players.P1.position = { x: 1, y: 1 };
shadowStealState.players.P2.position = { x: 3, y: 1 };
shadowStealState.players.P3.position = { x: 5, y: 1 };
for (const player of Object.values(shadowStealState.players) as any[]) {
  player.freeMoveUsed = true;
  player.movementRemaining = 2;
  player.hand = [];
}
shadowStealState.spectreShadow = { casterId: 'P1', level: 2, trail: [], undo: null };
const shadowSteal = applyGameCommand(shadowStealState, { type: 'spectre-shadow-direction', playerId: 'P1', to: { x: 2, y: 1 } });
assert.equal(shadowSteal.ok, true, 'Shadow Dagger resolves its selected direction.');
if (shadowSteal.ok) {
  assert.equal(shadowSteal.state.players.P1.spectreShadowMoveBonus, 1, 'Spectre gains only Shadow Dagger Level 1’s +1 MOV.');
  assert.equal(shadowSteal.state.players.P1.movementRemaining, 3, 'Shadow Dagger Level 2 does not add unspent MOV.');
  assert.equal(shadowSteal.state.players.P2.spectreShadowDefensePenalty, 0, 'Shadow Dagger Level 2 does not apply the Level 3 DEF penalty.');
  assert.equal(shadowSteal.state.players.P3.spectreShadowDefensePenalty, 0, 'Shadow Dagger Level 2 does not apply the Level 3 DEF penalty.');
  assert.equal(shadowSteal.state.players.P2.hp, 19, 'Shadow Dagger Level 2 deals 1 Damage to the first enemy hit.');
  assert.equal(shadowSteal.state.players.P3.hp, 19, 'Shadow Dagger Level 2 deals 1 Damage to the second enemy hit.');
  assert.equal(effectiveMoveRange(shadowSteal.state.players.P1), shadowSteal.state.players.P1.moveRange + 1, 'Spectre’s maximum MOV includes only the Level 1 bonus.');
  const shadowExpired = applyGameCommand(shadowSteal.state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(shadowExpired.ok, true, 'Spectre may end the turn after Shadow Dagger.');
  if (shadowExpired.ok) {
    assert.equal(shadowExpired.state.players.P1.spectreShadowMoveBonus, 0, 'Shadow Dagger MOV expires at the end of Spectre’s turn.');
    assert.equal(shadowExpired.state.players.P2.spectreShadowDefensePenalty, 0, 'Enemy Shadow Dagger DEF penalties expire at the end of Spectre’s turn.');
    assert.equal(shadowExpired.state.players.P3.spectreShadowDefensePenalty, 0, 'All enemy Shadow Dagger DEF penalties expire together.');
  }
}

const shadowDaggerDefenseState = createHotseatTestState(true, 'spectre', 'dummy') as any;
shadowDaggerDefenseState.phase = 'active'; shadowDaggerDefenseState.activePlayerId = 'P1';
shadowDaggerDefenseState.players.P1.position = { x: 1, y: 1 }; shadowDaggerDefenseState.players.P2.position = { x: 2, y: 1 };
shadowDaggerDefenseState.players.P1.hand = [{ instanceId: 'shadow-dagger-defense-attack', cardId: 'attack-2' }];
shadowDaggerDefenseState.players.P2.hand = [{ instanceId: 'shadow-dagger-defense-card', cardId: 'defend-1' }];
shadowDaggerDefenseState.players.P2.spectreShadowDefensePenalty = 1;
const shadowDaggerDefenseAttack = applyGameCommand(shadowDaggerDefenseState, { type: 'attack', playerId: 'P1', cardInstanceId: 'shadow-dagger-defense-attack', targetKind: 'player', targetId: 'P2' });
assert.equal(shadowDaggerDefenseAttack.ok, true, 'A Shadow Dagger-marked enemy can still be attacked normally.');
if (shadowDaggerDefenseAttack.ok) {
  const shadowDaggerDefense = applyGameCommand(shadowDaggerDefenseAttack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'shadow-dagger-defense-card' });
  assert.equal(shadowDaggerDefense.ok, true, 'A Shadow Dagger-marked enemy may still choose a Defend Card.');
  if (shadowDaggerDefense.ok) {
    assert.equal(shadowDaggerDefense.state.combatReveal?.defendTotal, 0, 'Shadow Dagger Level 3 reduces the chosen 1-DEF card to 0.');
    assert.equal(shadowDaggerDefense.state.combatReveal?.defendModifiers?.some((modifier) => modifier.source === 'Shadow Dagger' && modifier.value === -1), true, 'The combat reveal identifies Shadow Dagger as a Defend Card penalty.');
  }
}

console.log('Rules checks passed.');
