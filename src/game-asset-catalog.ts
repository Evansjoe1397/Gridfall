/** Only shipped gameplay assets: exclude source models and abandoned variants. */
export const GAME_MODEL_PATHS = [
  'arena-crate-square', 'arena-lordaeron-pillar', 'arena-wooden-pillar',
  'celestial-archmage', 'crimson-archmage', 'fyrebanks-block', 'fyrebanks-cast-2', 'fyrebanks-imperial', 'fyrebanks-pilot', 'fyrebanks-shoved', 'da-orkh-optimized-skill03',
  'da-orkh-professor', 'da-orkh-runebinder', 'da-orkh-stargazer', 'excalibur',
  'john-christ', 'john-christ-justice', 'john-christ-pontiff', 'john-christ-pope', 'john-christ-scepter', 'john-christ-spirit', 'kazka', 'tsuru', 'vesper', 'lightbringer',
  'lordaeron-cemetery-perimeter', 'lordaeron-cemetery-tomb', 'long-hat-logan-comet', 'merylin-pendragon', 'merylin-starweaver',
  'moonlight', 'nagrand-outer-ring', 'obi-wan-meditation', 'obi-wan-optimized', 'pipe-column', 'pipe-perimeter',
  'shinobi-fremen', 'shinobi-keeper', 'shinobi-keeper-meditation', 'spectre-optimized', 'sting', 'trench-column-1', 'trench-column-2', 'trench-perimeter', 'wreckna', 'wreckna-tomb',
].map(name => `models/${name}.glb`);

export const GAME_TEXTURE_PATHS = [
  'textures/pipe/wall-pavers.webp', 'textures/pipe/sand.webp',
  ...Array.from({ length: 6 }, (_, i) => `textures/lordaeron/base-${i + 1}.png`),
  ...Array.from({ length: 4 }, (_, i) => `textures/trench/base-${i + 1}.png`),
  ...['C4', 'C5', 'D4', 'D5', 'E4', 'E5', 'F4', 'F5'].map(name => `textures/trench/${name}.png`),
  ...['cliff-rock-v1', 'ground', 'polish-stone-v1'].map(name => `textures/nagrand/${name}.webp`),
];

export const GAME_ASSET_PATHS = [...GAME_MODEL_PATHS, ...GAME_TEXTURE_PATHS];

/** Spectre is hidden from the public character picker. Keep its resources out of startup. */
export const STARTUP_CHARACTERS = ['shinobi', 'orkk', 'magician', 'john-christ', 'wreckna', 'merylin', 'fyrebanks', 'kazka', 'vesper', 'tsuru'] as const;

export function artworkForCharacters(path: string, characters: readonly string[]) {
  return path.includes('/icons/') || characters.some(character => path.split('/').at(-1)?.startsWith(`${character}.`));
}

const characterModels: Record<string, string[]> = {
  wreckna: ['wreckna', 'wreckna-tomb'], kazka: ['kazka'], vesper: ['vesper'], tsuru: ['tsuru'], magician: ['celestial-archmage'], orkk: ['da-orkh-optimized-skill03'],
  shinobi: ['obi-wan-optimized', 'obi-wan-meditation'], spectre: ['spectre-optimized'],
  'john-christ': ['john-christ', 'john-christ-justice', 'john-christ-scepter'],
  merylin: ['merylin-pendragon', 'sting', 'excalibur', 'moonlight', 'lightbringer'],
  // Loaded only when a player picks this look, together with the entry above.
  'merylin-starweaver': ['merylin-starweaver'],
  'orkk-professor': ['da-orkh-professor'], 'orkk-stargazer': ['da-orkh-stargazer'], 'orkk-runebinder': ['da-orkh-runebinder'],
  'fyrebanks-imperial': ['fyrebanks-imperial'], 'john-christ-pontiff': ['john-christ-pontiff'],
  'john-christ-pope': ['john-christ-pope'], 'shinobi-fremen': ['shinobi-fremen'],
  'shinobi-keeper': ['shinobi-keeper', 'shinobi-keeper-meditation'], 'magician-comet': ['long-hat-logan-comet'],
  fyrebanks: ['crimson-archmage', 'fyrebanks-block', 'fyrebanks-cast-2', 'fyrebanks-pilot', 'fyrebanks-shoved'],
};
const arenaModels: Record<string, string[]> = {
  nagrand: ['arena-crate-square', 'arena-wooden-pillar', 'nagrand-outer-ring'],
  swamp: ['arena-crate-square'],
  trench: ['arena-crate-square', 'trench-column-1', 'trench-column-2', 'trench-perimeter'],
  lordaeron: ['arena-crate-square', 'arena-lordaeron-pillar', 'lordaeron-cemetery-perimeter', 'lordaeron-cemetery-tomb'],
  pipe: ['arena-crate-square', 'pipe-column', 'pipe-perimeter'],
};

/** No arena or unrelated character assets are needed to open the menu/archive. */
export function assetsForScene(arena: string | undefined, characters: readonly string[]) {
  const models = [...(arena ? arenaModels[arena] ?? [] : []), ...characters.flatMap(character => characterModels[character] ?? [])];
  return [...new Set([
    ...models.map(name => `models/${name}.glb`),
    ...GAME_TEXTURE_PATHS.filter(path => arena && path.startsWith(`textures/${arena === 'swamp' ? 'lordaeron' : arena}/`)),
  ])];
}
