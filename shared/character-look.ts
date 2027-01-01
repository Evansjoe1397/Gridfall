import type { PlayerId } from './game.ts';

/** Characters whose selectable models share one skeleton and one set of clips. This is presentation only: rules never read it. */
export const CHARACTER_LOOKS = {
  fyrebanks: ['classic', 'imperial'],
  'john-christ': ['classic', 'pontiff'],
  shinobi: ['classic', 'keeper'],
  magician: ['classic', 'comet'],
} as const;
export type LookCharacter = keyof typeof CHARACTER_LOOKS;
export type CharacterLook<C extends LookCharacter = LookCharacter> = typeof CHARACTER_LOOKS[C][number];
/** One player's choices. A series can use two characters, so each keeps its own. */
export type PlayerLooks = { [C in LookCharacter]?: CharacterLook<C> };
export type CharacterLooks = Partial<Record<PlayerId, PlayerLooks>>;
/** Kept with the match so opponents, replays and later series matches show the same model. */
export type GameStateWithCharacterLooks = { characterLooks?: CharacterLooks };

export const LOOK_CHARACTERS = Object.keys(CHARACTER_LOOKS) as LookCharacter[];

export function hasCharacterLooks(character: string): character is LookCharacter {
  return Object.hasOwn(CHARACTER_LOOKS, character);
}

/** An unknown or missing name is always the classic model. */
export function knownLook(character: string, look: unknown): CharacterLook {
  return hasCharacterLooks(character) && CHARACTER_LOOKS[character].find(name => name === look) || 'classic';
}

export function characterLookFor(state: object, playerId: PlayerId | undefined, character: string): CharacterLook {
  const looks = playerId && (state as GameStateWithCharacterLooks).characterLooks?.[playerId];
  return looks && hasCharacterLooks(character) ? knownLook(character, looks[character]) : 'classic';
}
