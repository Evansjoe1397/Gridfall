import {
  STARTING_DECKS, cardDefinition, distance, effectiveAttackRange, effectiveMoveRange, hasLineOfSight, isBurningCard, isNegativeStatusCard,
  mindBlastCanTarget, spiritGuardianDefenseBonus, spiritGuardianEnemyPenalty, spiritGuardianSquareInRange,
  type CardInstance, type CardTypeId, type GameCommand, type GameState, type GameStateWithQuestPhases, type PlayerId,
} from '../shared/game.ts';
import { botArenaCells, createNagrandPlanner } from './nagrand-bot-core.ts';

function johnChoices(state: GameState, id: PlayerId): GameCommand[] | undefined {
  const player = state.players[id];
  switch (state.phase) {
    case 'choosing-blessed-prayer-discard': {
      const innerPeace = (state as GameState & { innerPeace?: { playerId: PlayerId } | null }).innerPeace;
      if (innerPeace?.playerId === id) {
        return player.hand.filter(isNegativeStatusCard)
          .map(card => ({ type: 'inner-peace-status-choice', playerId: id, cardInstanceId: card.instanceId }));
      }
      return player.discard.map(card => ({ type: 'blessed-prayer-discard', playerId: id, cardInstanceId: card.instanceId }));
    }
    case 'choosing-spirit-guardian-square':
      return botArenaCells(state).filter(to => spiritGuardianSquareInRange(state, player, to)
        && !state.objects.some(object => distance(object.position, to) === 0)
        && !Object.values(state.players).some(other => other.hp > 0 && distance(other.position, to) === 0))
        .map(to => ({ type: 'spirit-guardian-square', playerId: id, to }));
    case 'choosing-arcane-missle-target': {
      const targets: GameCommand[] = Object.values(state.players).filter(enemy => mindBlastCanTarget(state, player, enemy))
        .map(enemy => ({ type: 'arcane-missle-target', playerId: id, targetId: enemy.id, targetKind: 'player' }));
      for (const object of state.objects) {
        if (object.kind !== 'spectre-replica' || !object.ownerId) continue;
        const owner = state.players[object.ownerId];
        if (owner && mindBlastCanTarget(state, player, { ...owner, position: object.position })) {
          targets.push({ type: 'arcane-missle-target', playerId: id, targetId: object.id, targetKind: 'replica' });
        }
      }
      return targets;
    }
    case 'mana-blast-offer':
      if (!state.pendingAttack?.feedSpiritOffered) return undefined;
      return [{ type: 'feed-spirit-decision', playerId: id, cardInstanceId: null },
        ...player.hand.filter(isBlessing)
          .map<GameCommand>(card => ({ type: 'feed-spirit-decision', playerId: id, cardInstanceId: card.instanceId }))];
    default:
      return undefined;
  }
}

function isBlessing(card: CardInstance): boolean {
  return card.cardId.startsWith('blessing-');
}

const priorities: Partial<Record<CardTypeId, number>> = {
  'blessed-light': 5.1, cleanse: 4.7, repent: 3.8, enforce: 5.5, 'blessed-might': 5.5, judgement: 1,
  'blessed-block': 5.5, 'feed-the-spirit': 4.3, thorns: 5.2, 'blessed-swiftness': 5.3, resurrection: 5.5,
  'blessed-prayer': 4.8, 'fear-the-justice': 4.1, 'inner-peace': 5, 'mind-blast': 5.6, 'spirit-guardian': 5,
  'blessing-prayer': 1.2, 'blessing-light': 2.4, 'blessing-might': 3.5, 'blessing-shield': 3.5,
  'blessing-swiftness': 2.6, 'blessing-faith': 2.5,
};

const john = STARTING_DECKS['john-christ'];
const planner = createNagrandPlanner({
  character: 'john-christ', name: 'John Christ',
  focus: [...john.attackFocus, ...john.defendFocus],
  // Blessed Might can cancel Mana Shield or Counterspell's retaliation.
  focusAgainst: { magician: 'blessed-might' },
  priorities,
  candidates: johnChoices,
  forecastPhases: [
    'choosing-blessed-prayer-discard', 'choosing-spirit-guardian-square', 'choosing-arcane-missle-target',
    'choosing-force-disarm-discard', 'choosing-blessing-light', 'choosing-blessing-might', 'choosing-blessing-faith',
    'choosing-mythril-helmet', 'mana-blast-offer',
  ],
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
    const usable = player.hand.map(cardDefinition).filter(card => !player.spiritForm || !/bless/i.test(card.name));
    const attacks = usable.filter(card => card.kind === 'attack').length;
    const defenders = usable.filter(card => card.kind === 'defend').length;
    const echoCount = player.spellEcho.filter(Boolean).length;
    const shell = player.stoicShell && !player.traitBlocked ? (player.hp < player.maxHp ? 5 : 2) : 0;
    const queued = player.queuedBlessingCardIds.filter(cardId => !player.hand.some(card => card.cardId === cardId)).length;
    const rivals = Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0);
    // Measure actual lost movement and retain its value through the exit and
    // the completed turn. A protected or already limited rival may lose no MOV.
    const movementStolen = rivals.reduce((total, enemy) => {
      if (!enemy.spiritSiphonedMovement) return total;
      const unsiphoned = { ...enemy, spiritSiphonedMovement: 0 };
      return total + effectiveMoveRange(unsiphoned) - effectiveMoveRange(enemy);
    }, 0);
    const rivalCards = rivals.reduce((n, enemy) => n + enemy.hand.filter(card => !isNegativeStatusCard(card)).length, 0);
    const headaches = rivals.reduce((n, enemy) => n + enemy.deck.filter(card => card.cardId === 'headache').length, 0);
    return (attacks > 0 ? 2.5 : 0) + (defenders > 0 ? 5 : 0) + (defenders > 1 ? 1.5 : 0)
      + shell + queued * 1.5 - rivalCards * 1.6 + headaches * 1.4 + movementStolen * 4
      + Math.max(0, echoCount - 1) * 4 + player.spellEcho.reduce((score, card, index) => score + (card ? index * 2.3 : 0), 0)
      - player.hand.filter(isBurningCard).length * 12;
  },
  position(state, id) {
    const player = state.players[id];
    let score = spiritGuardianDefenseBonus(state, player) * 4;
    for (const enemy of Object.values(state.players)) {
      if (enemy.id === id || enemy.hp <= 0) continue;
      score += spiritGuardianEnemyPenalty(state, enemy) * 2;
      const gap = distance(player.position, enemy.position);
      if (!player.spiritForm && gap <= effectiveAttackRange(state, player) && gap > effectiveAttackRange(state, enemy)
        && hasLineOfSight(state, player.position, enemy.position)) score += 3;
    }
    return score;
  },
  commandValue(before, _after, command) {
    if (command.type === 'attack' && command.targetKind === 'object'
      && before.objects.some(object => object.id === command.targetId && object.kind === 'wooden-box')
      && (before as GameStateWithQuestPhases).questPhases?.currentQuest?.id !== 'the-elephant') return -3;
    return 0;
  },
});

export const chooseJohnChristCommand = planner.choose;
export const johnChristDecisionPending = planner.decisionPending;
