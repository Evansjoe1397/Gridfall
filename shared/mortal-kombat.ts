import { BOT_CHALLENGE_ARENAS, createHotseatBotDuel, shuffled, type ChallengeArena, type HotseatBotDuel } from './bot-challenge.ts';
import {
  arenaForState, FINAL_CHAMPION_STATUS,
  type GameState, type HotseatCharacterId,
} from './game.ts';

export type MortalKombatDuel = HotseatBotDuel & { index: number; final: boolean };

export function createMortalKombatDuel(duel: MortalKombatDuel): GameState {
  const state = createHotseatBotDuel(duel);
  if (duel.final) {
    state.players.P2.mortalKombatChampion = true;
    state.log.unshift(`${state.players.P2.name} gained ${FINAL_CHAMPION_STATUS} for the final duel.`);
  }
  return state;
}

export class MortalKombatRun {
  readonly duels: readonly MortalKombatDuel[];
  next: MortalKombatDuel | null;
  wins = 0;

  constructor(readonly human: HotseatCharacterId, roster: readonly HotseatCharacterId[], random = Math.random) {
    const order = shuffled(roster, random);
    let arenas: ChallengeArena[] = [];
    this.duels = order.map((bot, index) => {
      if (!arenas.length) arenas = shuffled(BOT_CHALLENGE_ARENAS, random);
      return { human, bot, index, arena: arenas.shift()!, final: index === order.length - 1 };
    });
    this.next = this.duels[0] ?? null;
  }

  record(duel: MortalKombatDuel, state: GameState): boolean {
    if (this.next !== duel || state.phase !== 'finished' || state.combatReveal || arenaForState(state).id !== duel.arena
      || state.players.P1.character !== duel.human || state.players.P2.character !== duel.bot) return false;
    if (state.winner === 'P1') {
      this.wins++;
      this.next = this.duels[this.wins] ?? null;
    } else {
      this.next = state.winner === null ? { ...duel } : null;
    }
    return true;
  }
}
