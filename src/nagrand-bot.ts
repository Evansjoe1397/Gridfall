import { chooseMerylinCommand, merylinDecisionPending } from './merylin-bot.ts';
import { chooseOrkkCommand, orkkDecisionPending } from './orkk-bot.ts';
import { chooseShinobiCommand, shinobiDecisionPending } from './shinobi-bot.ts';
import { chooseLoganCommand, loganDecisionPending } from './logan-bot.ts';
import { chooseJohnChristCommand, johnChristDecisionPending } from './john-christ-bot.ts';
import { chooseFyrebanksCommand, fyrebanksDecisionPending } from './fyrebanks-bot.ts';
import { chooseWrecknaCommand, wrecknaDecisionPending } from './wreckna-bot.ts';
import type { GameState, PlayerId } from '../shared/game.ts';
import type { MerylinObservation } from './merylin-bot-observation.ts';
export type { NagrandDecision } from './nagrand-bot-core.ts';

const duelBots = {
  orkk: { choose: chooseOrkkCommand, pending: orkkDecisionPending },
  merylin: { choose: chooseMerylinCommand, pending: merylinDecisionPending },
  shinobi: { choose: chooseShinobiCommand, pending: shinobiDecisionPending },
  magician: { choose: chooseLoganCommand, pending: loganDecisionPending },
  'john-christ': { choose: chooseJohnChristCommand, pending: johnChristDecisionPending },
  fyrebanks: { choose: chooseFyrebanksCommand, pending: fyrebanksDecisionPending },
  wreckna: { choose: chooseWrecknaCommand, pending: wrecknaDecisionPending },
};
export const DUEL_BOT_CHARACTERS = Object.keys(duelBots) as (keyof typeof duelBots)[];

function botForPlayer(state: GameState, id: PlayerId) {
  const character = DUEL_BOT_CHARACTERS.find(name => name === state.players[id]?.character);
  return character ? duelBots[character] : undefined;
}

export function nagrandDecisionPending(state: GameState, id: PlayerId): boolean {
  return botForPlayer(state, id)?.pending(state, id) ?? false;
}
export function chooseNagrandCommand(observation: MerylinObservation) {
  return botForPlayer(observation.state, observation.playerId)?.choose(observation) ?? null;
}
