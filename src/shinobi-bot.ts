import { STARTING_DECKS, cardDefinition, distance, isBurningCard, isFixedWallObject, isNegativeStatusCard, lightsaberMovementPending, lightsaberStackCount, lightsaberTurnEndStacks, pinnedCount,
  type CardTypeId, type GameCommand, type GameState, type GameStateWithQuestPhases, type PlayerId } from '../shared/game.ts';
import { botArenaCells, createNagrandPlanner } from './nagrand-bot-core.ts';

const forceTargetPhases = ['choosing-force-throw-target', 'choosing-force-throw-direction', 'choosing-force-pull-target'];

function shinobiChoices(state: GameState, id: PlayerId): GameCommand[] | undefined {
  const player = state.players[id];
  switch (state.phase) {
    case 'choosing-force-throw-target':
    case 'choosing-force-pull-target': {
      const throwing = state.phase === 'choosing-force-throw-target';
      const power = throwing ? state.forceThrow : state.forcePull;
      if (!power) return [];
      const type = throwing ? 'force-throw-target' : 'force-pull-target';
      const targets: GameCommand[] = state.objects.filter(object => !isFixedWallObject(object)
        && distance(player.position, object.position) <= power.targetRange)
        .map(object => ({ type, playerId: id, targetId: object.id, targetKind: 'object' }));
      if (!throwing || power.level >= 3) {
        targets.push(...Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0
          && distance(player.position, enemy.position) <= power.targetRange)
          .map<GameCommand>(enemy => ({ type, playerId: id, targetId: enemy.id, targetKind: 'player' })));
      }
      return targets;
    }
    case 'choosing-force-throw-direction': {
      const targetId = state.forceThrow?.targetId;
      const target = state.forceThrow?.targetKind === 'player' ? state.players[targetId as PlayerId]
        : state.objects.find(object => object.id === targetId);
      return target ? botArenaCells(state).filter(to => distance(to, target.position) === 1)
        .map(to => ({ type: 'force-throw-direction', playerId: id, to })) : [];
    }
    case 'dance-through':
    case 'double-jump': {
      const steps = botArenaCells(state).filter(to => distance(to, player.position) === 1)
        .map<GameCommand>(to => ({ type: 'move', playerId: id, to }));
      if (state.phase === 'dance-through') steps.push({ type: 'end-dance', playerId: id });
      return steps;
    }
    case 'choosing-mind-tricks-discard':
      return [
        { type: 'mind-tricks-finish', playerId: id },
        ...player.hand.filter(card => !card.revealedToOpponent)
          .map<GameCommand>(card => ({ type: 'mind-tricks-discard', playerId: id, cardInstanceId: card.instanceId })),
      ];
    default: return undefined;
  }
}

const priorities: Partial<Record<CardTypeId, number>> = {
  'cut-them-legs': 5.6, 'hello-there': 5.3, 'light-the-saber': 5.1, 'dance-through': 4.5, 'force-disarm': 4.1,
  block: 4.8, calmness: 4.6, 'double-jump': 5, 'not-a-shinobi': 5.1, 'flurry-defensive-strikes': 3.7,
  'higround-advantage': 5.2, 'force-throw': 4.5, 'force-pull': 4.6, swiftform: 4.7, 'mind-tricks': 4.1,
};

const planner = createNagrandPlanner({
  character: 'shinobi', name: 'Obi Wan Shinobi',
  focus: [...STARTING_DECKS.shinobi.attackFocus, ...STARTING_DECKS.shinobi.defendFocus],
  // Answer repeated Pinned, Burning and Grave Chill effects.
  focusAgainst: { shinobi: 'not-a-shinobi', fyrebanks: 'not-a-shinobi', wreckna: 'not-a-shinobi' },
  priorities,
  candidates: shinobiChoices,
  forecastPhases: [...forceTargetPhases, 'choosing-mind-tricks-discard', 'choosing-mind-tricks-enemy-discard', 'flurry-offer'],
  forecastFinishingMoves: true,
  forecastAttackingMoves: true,
  forecastDashMovement: true,
  forecastUnknownDraws: true,
  contextualDiscards: true,
  turnAwarePositioning: true,
  settleSpentTurnMovement: true,
  forecastEnemyApproach: true,
  pressReadyHand: true,
  resources(state, id) {
    const player = state.players[id];
    const enemy = Object.values(state.players).find(other => other.id !== id)!;
    const attacks = player.hand.filter(card => cardDefinition(card).kind === 'attack');
    const guards = player.hand.filter(card => cardDefinition(card).kind === 'defend').length;
    const pinned = Math.min(3, pinnedCount(enemy));
    const finishers = attacks.filter(card => card.cardId === 'hello-there').length;
    const redundantFinishers = pinned ? 0 : Math.max(0, finishers - 1);
    const hasPinDefense = player.hand.some(card => card.cardId === 'calmness' || card.cardId === 'double-jump');
    const saberStacks = lightsaberStackCount(player);
    const ownTurn = state.activePlayerId === id;
    const enemyTurnStacks = ownTurn ? lightsaberTurnEndStacks(player).afterSwiftform : saberStacks;
    // Two stacks share one bonus. Value the bonus against the current reply
    // and whether it survives to the next turn, including a queued forced move.
    const carriesThroughEnemyTurn = enemyTurnStacks > 0 && (ownTurn || !player.traitBlocked);
    const keepsSaberNextTurn = enemyTurnStacks > Number(!ownTurn && lightsaberMovementPending(player)) && (ownTurn || !player.traitBlocked);
    const usableNow = ownTurn && saberStacks > 0 && !player.traitBlocked
      && (player.movementRemaining > 0 || player.actionsRemaining > 0 && attacks.length > 0);
    const readySaber = (usableNow ? 1.2 : 0) + (carriesThroughEnemyTurn ? guards ? 2.6 : 1.8 : 0)
      + (keepsSaberNextTurn ? 3.5 : 0);
    const echoCount = player.spellEcho.filter(Boolean).length;
    const waitingPerk = player.hand.some(card => cardDefinition(card).kind === 'perk');
    const unrevealedValue = player.hand.reduce((value, card) => value + (card.revealedToOpponent && !isNegativeStatusCard(card)
      ? (priorities[card.cardId] ?? 2) * 0.24 : 0), 0);
    const mindDiscards = state.mindTricks?.casterId === id ? state.mindTricks.enemyDiscardsRemaining : 0;
    const flurryDiscard = state.flurry?.defenderId === id ? state.flurry.remainingEnemyDiscards : 0;
    // The rival can spend a negative Status first. Losing the last useful Card leaves no ordinary combat response.
    const usefulEnemyCards = enemy.hand.filter(card => !isNegativeStatusCard(card)).length;
    const remainingEnemyCards = Math.min(usefulEnemyCards, Math.max(0, enemy.hand.length - mindDiscards - flurryDiscard));
    // Clearing the last usable Card also denies a reply before the rival has to draw.
    const enemyHandValue = remainingEnemyCards * 2.4 + (remainingEnemyCards > 0 ? 10 : 0);
    return readySaber + (player.highgroundAdvantageBuff && attacks.length ? 2 : 0)
      + pinned * (1.6 + (finishers ? 1.6 : 0) + (hasPinDefense ? 0.55 : 0)) - redundantFinishers * 2
      + (guards > 0 ? 4 : 0) + (guards >= 2 ? 1.3 : 0) + (attacks.length ? 2 : 0)
      + Math.max(0, echoCount - 1) * 5 + player.spellEcho.reduce((value, card, index) => value + (card ? index * 2.6 : 0), 0)
      + (waitingPerk && echoCount < 3 && !player.spellEcho[0] && echoCount > 0 ? 4 : 0)
      - enemyHandValue - unrevealedValue - player.hand.filter(isBurningCard).length * 12;
  },
  commandValue(before, after, command, id) {
    const player = before.players[id];
    if (command.type === 'attack' && command.targetKind === 'object'
      && before.objects.some(object => object.id === command.targetId && object.kind === 'wooden-box')) {
      // Level 3 can return an Attack against the rival on a later turn.
      const rival = Object.values(before.players).find(enemy => enemy.id !== id && enemy.hp > 0);
      if (player.highgroundAdvantageBuff && rival && distance(player.position, rival.position) <= 4
        && (before as GameStateWithQuestPhases).questPhases?.currentQuest?.id !== 'the-elephant') return -12;
      const next = after.players[id];
      const restoredSaber = lightsaberTurnEndStacks(player).afterSwiftform === 0
        && lightsaberTurnEndStacks(next).afterSwiftform > 0;
      const litSaber = lightsaberStackCount(player) === 0 && lightsaberStackCount(next) > 0;
      return restoredSaber || litSaber ? -0.8 : -3.5;
    }
    if (command.type === 'mind-tricks-discard') {
      const card = player.hand.find(card => card.instanceId === command.cardInstanceId);
      return card && isNegativeStatusCard(card) ? 0.3 : 0;
    }
    return 0;
  },
});

export const chooseShinobiCommand = planner.choose;
export const shinobiDecisionPending = planner.decisionPending;
