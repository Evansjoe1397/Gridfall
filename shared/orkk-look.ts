import type { PlayerId } from './game.ts';

/** Da Orkk's selectable character models. This is presentation only: rules never read it. */
export const ORKK_LOOKS = ['classic', 'professor', 'stargazer', 'runebinder'] as const;
export type OrkkLook = typeof ORKK_LOOKS[number];
export type OrkkLooks = Partial<Record<PlayerId, OrkkLook>>;
/** Kept with the match so opponents, replays and later series matches show the same model. */
export type GameStateWithOrkkLooks = { orkkLooks?: OrkkLooks };

export function orkkLookFor(state: object, playerId: PlayerId | undefined): OrkkLook {
  const look = playerId && (state as GameStateWithOrkkLooks).orkkLooks?.[playerId];
  return ORKK_LOOKS.find(name => name === look) ?? 'classic';
}
