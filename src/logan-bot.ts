import {
  STARTING_DECKS, arcaneMisslePath, cardDefinition, chainLightningCanTarget, distance, effectiveAttackRange, hasLineOfSight,
  forcedStatusCount, isBurningCard, isFixedWallObject, isNegativeStatusCard, magicHandDestinationValid, pinnedCount,
  type CardTypeId, type GameCommand, type GameState, type GameStateWithQuestPhases, type PlayerId,
} from '../shared/game.ts';
import { botArenaCells, createNagrandPlanner } from './nagrand-bot-core.ts';

function loganChoices(state: GameState, id: PlayerId): GameCommand[] | undefined {
  const player = state.players[id];
  switch (state.phase) {
    case 'choosing-mana-mode':
      return [true, false].map(consume => ({ type: 'mana-choice', playerId: id, consume }));
    case 'choosing-mana-barrage':
      // Keep Mana when the revealed defense makes both outcomes equivalent.
      return [false, true].map(use => ({ type: 'mana-barrage-decision', playerId: id, use }));
    case 'choosing-preparation-discard':
    case 'choosing-snowball-discard': {
      const type = state.phase === 'choosing-preparation-discard' ? 'discard-card' : 'snowball-discard';
      return player.hand.filter(card => !cardDefinition(card).cannotBeDiscarded)
        .map(card => ({ type, playerId: id, cardInstanceId: card.instanceId }));
    }
    case 'choosing-preparation-teleport':
      return state.objects.filter(object => !isFixedWallObject(object) && hasLineOfSight(state, player.position, object.position))
        .map(object => ({ type: 'preparation-teleport', playerId: id, objectId: object.id }));
    case 'choosing-shizzle-destination':
      return botArenaCells(state).filter(to => {
        const dx = Math.abs(to.x - player.position.x), dy = Math.abs(to.y - player.position.y);
        return (dx === 0 || dy === 0 || dx === dy) && Math.max(dx, dy) <= (state.shizzle?.stepsRemaining ?? 0);
      }).map(to => ({ type: 'shizzle-destination', playerId: id, to }));
    case 'shizzle-move':
      return botArenaCells(state).filter(to => distance(to, player.position) === 1)
        .map(to => ({ type: 'move', playerId: id, to }));
    case 'choosing-arcane-missle-target': {
      const level = state.arcaneMissle?.level;
      if (!level) return [];
      const targets: GameCommand[] = Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0
        && !enemy.spectreShadowCloakActive && arcaneMisslePath(state, player, enemy, level))
        .map(enemy => ({ type: 'arcane-missle-target', playerId: id, targetId: enemy.id, targetKind: 'player' }));
      for (const object of state.objects) {
        const owner = object.ownerId && state.players[object.ownerId];
        if (object.kind !== 'spectre-replica' || !owner || owner.id === id || owner.hp <= 0 || owner.spectreShadowCloakActive) continue;
        if (arcaneMisslePath(state, player, { ...owner, position: object.position }, level)) {
          targets.push({ type: 'arcane-missle-target', playerId: id, targetId: object.id, targetKind: 'replica' });
        }
      }
      return targets;
    }
    case 'choosing-chain-lightning-target': {
      const targets = [
        ...Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0).map(enemy => ({ id: enemy.id, kind: 'player' as const })),
        ...state.objects.map(object => ({ id: object.id, kind: object.kind === 'spectre-replica' ? 'replica' as const : 'object' as const })),
      ];
      return targets.filter(target => chainLightningCanTarget(state, id, target.id, target.kind))
        .map(target => ({ type: 'chain-lightning-target', playerId: id, targetId: target.id, targetKind: target.kind }));
    }
    case 'choosing-magic-hand-target': {
      const level = state.magicHand?.level;
      if (!level) return [];
      const targets: GameCommand[] = state.objects.filter(object => !isFixedWallObject(object)
        && (level > 1 || distance(player.position, object.position) <= 5))
        .map(object => ({ type: 'magic-hand-target', playerId: id, targetId: object.id, targetKind: 'object' }));
      if (level === 3) {
        targets.push(...Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0)
          .map<GameCommand>(enemy => ({ type: 'magic-hand-target', playerId: id, targetId: enemy.id, targetKind: 'player' })));
      }
      return targets;
    }
    case 'choosing-magic-hand-direction':
      return botArenaCells(state).filter(to => magicHandDestinationValid(state, to))
        .map(to => ({ type: 'magic-hand-direction', playerId: id, to }));
    default: return undefined;
  }
}

const priorities: Partial<Record<CardTypeId, number>> = {
  'arcane-bolt': 5.1, 'mana-blast': 3.8, 'snowball-effect': 4.7, 'grimoire-cleanse': 5.4, 'mana-barrage': 5.2,
  spellblock: 5.3, 'mana-shield': 4.7, 'arcane-barrier': 4.4, counterspell: 5.4, blink: 5.1,
  preparation: 4.8, shizzle: 4.4, 'magic-hand': 4.2, 'arcane-missle': 5.5, 'chain-lightning': 5.2,
};

function pinnedBurden(state: GameState, id: PlayerId) {
  const player = state.players[id];
  const expires = state.activePlayerId === id && !player.turnEndPinnedRemoved
    && pinnedCount(player) > (player.pinnedGainedThisTurn ?? 0);
  const circulating = Math.max(0, forcedStatusCount(player, 'pinned') - Number(expires));
  const overflowRisk = circulating >= 5 ? 3 : 0;
  return circulating * 3.6 + Math.max(0, circulating - 2) * 1.25 + overflowRisk;
}

const planner = createNagrandPlanner({
  character: 'magician', name: 'Long Hat Logan',
  focus: [...STARTING_DECKS.magician.attackFocus, ...STARTING_DECKS.magician.defendFocus],
  // Mana Barrage can damage shielded Orkk even when his DEF stops the hit.
  focusAgainst: { orkk: 'mana-barrage' },
  candidates: loganChoices,
  priorities,
  forecastPhases: ['choosing-mana-barrage', 'choosing-preparation-teleport', 'choosing-preparation-discard',
    'choosing-arcane-missle-target', 'choosing-chain-lightning-target', 'choosing-magic-hand-target',
    'choosing-magic-hand-direction', 'choosing-shizzle-destination', 'choosing-blink-discard',
    'choosing-blink-teleport', 'choosing-snowball-discard'],
  forecastFinishingMoves: true,
  forecastAttackingMoves: true,
  forecastCombatPressure: true,
  forecastDashMovement: true,
  forecastUnknownDraws: true,
  contextualDiscards: true,
  turnAwarePositioning: true,
  settleSpentTurnMovement: true,
  forecastEnemyApproach: true,
  pressReadyHand: true,
  resources(state, id) {
    const player = state.players[id];
    const attacks = player.hand.filter(card => cardDefinition(card).kind === 'attack').length;
    const defenses = player.hand.filter(card => cardDefinition(card).kind === 'defend').length;
    const echoCount = player.spellEcho.filter(Boolean).length;
    const waitingPerk = player.hand.some(card => cardDefinition(card).kind === 'perk');
    const acting = state.activePlayerId === id && player.actionsRemaining > 0;
    const combo = acting ? Math.min(attacks, player.actionsRemaining) * player.arcaneBoltAttackBonus * 3 : 0;
    const protection = player.hand.some(card => ['mana-shield', 'counterspell', 'blink'].includes(card.cardId));
    const mana = player.manaPoints * (protection ? 2.4 : 1.7);
    const consuming = acting && player.manaMode === 'consume' && (attacks || waitingPerk || echoCount) ? 2 : 0;
    const exposedHands = Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0)
      .reduce((total, enemy) => total + enemy.hand.filter(card => !isNegativeStatusCard(card)).length, 0);
    return mana + consuming + combo
      + (defenses > 0 ? 4 : 0) + (defenses > 1 ? 1.2 : 0) + (attacks > 0 ? 2 : 0)
      + Math.max(0, echoCount - 1) * 4 + player.spellEcho.reduce((total, card, index) => total + (card ? index * 2.5 : 0), 0)
      + (waitingPerk && echoCount > 0 && !player.spellEcho[0] ? 4 : 0)
      + (acting && player.perkUsed && player.manaMode === 'consume' ? player.actionsRemaining * 0.8 : 0)
      - exposedHands * 1.7 - player.hand.filter(isBurningCard).length * 12 - pinnedBurden(state, id)
      - (state.activePlayerId !== id ? Math.min(6, player.movementRemaining) * 0.12 : 0);
  },
  commandValue(before, after, command, id) {
    if (command.type !== 'attack' || command.targetKind !== 'object') return 0;
    const player = before.players[id];
    if (player.manaMode !== 'generate' || after.players[id].manaPoints > player.manaPoints) return 0;
    if ((before as GameStateWithQuestPhases).questPhases?.currentQuest?.id === 'the-elephant') return 0;
    const box = before.objects.some(object => object.id === command.targetId && object.kind === 'wooden-box');
    const snowball = player.hand.find(card => card.instanceId === command.cardInstanceId)?.cardId === 'snowball-effect';
    // A returning Snowball can make spending an Action look free after Mana is full.
    return box && snowball ? -3 : 0;
  },
  position(state, id) {
    const player = state.players[id];
    const range = effectiveAttackRange(state, player);
    // Logan can threaten melee rivals from beyond their immediate reach.
    return Object.values(state.players).some(enemy => enemy.id !== id && enemy.hp > 0
      && distance(player.position, enemy.position) <= range
      && distance(player.position, enemy.position) > effectiveAttackRange(state, enemy)
      && hasLineOfSight(state, player.position, enemy.position)) ? 1.8 : 0;
  },
});

export const chooseLoganCommand = planner.choose;
export const loganDecisionPending = planner.decisionPending;
