import type { Cell, GameState, GameStateWithQuestPhases, PendingAttack, PlayerId, BestOfThreeState,
  GameStateWithOnceUpon, GameStateWithNarrative, GameStateWithMockingjay, DamageLogEntry } from './game.ts';

export type OnlineInfo = {
  zones: Partial<Record<PlayerId, { hand: number; deck: number; queuedBlessings?: number }>>;
  canUndo: boolean;
  canUndoMovement: boolean;
  returnSquare?: Cell;
  returnPath?: Cell[];
  combatCards: string[];
  might: boolean;
  concealedAttack?: Pick<PendingAttack, 'attackerId' | 'defenderId' | 'attackerPosition' | 'defenderPosition'
    | 'attackerBody' | 'defenderBody' | 'attackerReplicaId' | 'defenderReplicaId' | 'defenderTombId' | 'wisdomDefenseBonus'
    | 'oracleInstanceId' | 'oracleRequiredInstanceIds'>;
};
export type OnlineSource = GameStateWithQuestPhases & GameStateWithOnceUpon & GameStateWithNarrative & GameStateWithMockingjay
  & { damageLog?: DamageLogEntry[] };
export type OnlineView = Omit<OnlineSource, 'series'> & {
  online: OnlineInfo;
  series?: Omit<BestOfThreeState, 'winningSnapshots' | 'arenaOrder'>;
};

export function onlineInfo(state: GameState & { online?: OnlineInfo }) { return state.online; }

// Hotseat and online share the board renderer. Supply inert local defaults
// for required fields the renderer does not read until a public reveal.
export function presentationState(view: OnlineView): GameState & { online: OnlineInfo } {
  const hidden = view.online.concealedAttack;
  return {
    ...view,
    series: view.series && { ...view.series, winningSnapshots: {}, arenaOrder: ['nagrand', 'trench', 'pipe'] },
    pendingAttack: hidden ? { ...hidden, cardId: 'attack-2', cardInstanceId: 'concealed',
      attackValue: 0, returnToHandAfterCombat: false } : view.pendingAttack,
  };
}
