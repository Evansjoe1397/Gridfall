import type { PlayerId } from './game.ts';

/** Merylin's selectable character models. This is presentation only: rules never read it. */
export const MERYLIN_LOOKS = ['classic', 'starweaver'] as const;
export type MerylinLook = typeof MERYLIN_LOOKS[number];
export type MerylinLooks = Partial<Record<PlayerId, MerylinLook>>;
/** Kept with the match so opponents, replays and later series matches show the same model. */
export type GameStateWithMerylinLooks = { merylinLooks?: MerylinLooks };

export function merylinLookFor(state: object, playerId: PlayerId | undefined): MerylinLook {
  return playerId && (state as GameStateWithMerylinLooks).merylinLooks?.[playerId] === 'starweaver' ? 'starweaver' : 'classic';
}
