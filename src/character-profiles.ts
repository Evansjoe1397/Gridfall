import type { HotseatCharacterId } from '../shared/game.ts';

const profileModules = import.meta.glob<string>(
  './assets/character-profiles/*.{avif,png,webp,svg}',
  { eager: true, query: '?url', import: 'default' },
);

const profileByCharacter = new Map<string, string>();
const hudByCharacter = new Map<string, string>();

for (const [path, url] of Object.entries(profileModules)) {
  const filename = path.split('/').pop();
  const match = filename?.match(/^([^.]+)(\.hud)?\.(?:avif|png|webp|svg)$/i);
  if (match) (match[2] ? hudByCharacter : profileByCharacter).set(match[1].toLowerCase(), url);
}

export function characterProfile(character: HotseatCharacterId | 'dummy', variant: 'profile' | 'hud' = 'profile'): string | undefined {
  if (character === 'dummy') return undefined;
  return (variant === 'hud' ? hudByCharacter.get(character) : undefined) ?? profileByCharacter.get(character);
}
