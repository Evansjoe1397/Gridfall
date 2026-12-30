/// <reference types="vite/client" />

/** Row-major source sheet order, also used by the PNG export script. */
export const GAME_ICONS = [
  'rage', 'shield', 'lightsaber', 'magic', 'spirit', 'replica',
  'skull', 'attack', 'burning', 'pinned', 'headache', 'exhaust',
  'ice', 'movement', 'movement-blocked', 'dagger', 'range', 'spellbook',
  'highground', 'flag', 'panic', 'boomerang', 'shell', 'double',
  'might', 'wisdom', 'ritual', 'accumulate', 'square', 'pass-through',
] as const;

export type GameIconName = typeof GAME_ICONS[number] | 'weaver' | 'smart-push' | 'mana-shield-reserve' | 'focus-lens' | 'fire-points' | 'fire-soul' | 'pyro-charges' | 'flame-ward' | 'lens-burning' | 'grave-chill' | 'stun' | 'concussion';

// Inline the tiny PNGs so cached overhead markers cannot retain failed requests.
const iconSources = import.meta.glob<string>('./assets/icons/*.{png,svg}', {
  eager: true,
  query: '?inline',
  import: 'default',
});

/** Decorative artwork; the enclosing control supplies its name and tooltip. */
export function gameIcon(name: GameIconName): string {
  const source = iconSources[`./assets/icons/${name}.png`] ?? iconSources[`./assets/icons/${name}.svg`];
  if (!source) throw new Error(`Missing game icon: ${name}`);
  return `<img class="game-icon" src="${source}" alt="" aria-hidden="true" width="64" height="64" draggable="false">`;
}
