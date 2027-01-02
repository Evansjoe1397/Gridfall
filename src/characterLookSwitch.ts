import './character-look.css';
import fyrebanksClassic from './assets/character-looks/fyrebanks-classic.webp?url';
import fyrebanksImperial from './assets/character-looks/fyrebanks-imperial.webp?url';
import johnClassic from './assets/character-looks/john-christ-classic.webp?url';
import johnPontiff from './assets/character-looks/john-christ-pontiff.webp?url';
import johnPope from './assets/character-looks/john-christ-pope.webp?url';
import loganClassic from './assets/character-looks/magician-classic.webp?url';
import loganComet from './assets/character-looks/magician-comet.webp?url';
import obiWanClassic from './assets/character-looks/shinobi-classic.webp?url';
import obiWanFremen from './assets/character-looks/shinobi-fremen.webp?url';
import obiWanKeeper from './assets/character-looks/shinobi-keeper.webp?url';
import { CHARACTER_LOOKS, hasCharacterLooks, knownLook, LOOK_CHARACTERS, type CharacterLook, type LookCharacter, type PlayerLooks } from '../shared/character-look.ts';

const details: { [C in LookCharacter]: { name: string; looks: Record<CharacterLook<C>, { label: string; portrait: string }> } } = {
  fyrebanks: { name: 'Fyrebanks', looks: {
    classic: { label: 'Classic', portrait: fyrebanksClassic }, imperial: { label: 'Imperial Scarlet', portrait: fyrebanksImperial },
  } },
  'john-christ': { name: 'John Christ', looks: {
    classic: { label: 'Classic', portrait: johnClassic }, pontiff: { label: 'Radiant Pontiff', portrait: johnPontiff },
    pope: { label: 'The Pope', portrait: johnPope },
  } },
  shinobi: { name: 'Obi Wan', looks: {
    classic: { label: 'Classic', portrait: obiWanClassic }, keeper: { label: 'Keeper of the Archive', portrait: obiWanKeeper },
    fremen: { label: 'Fremen', portrait: obiWanFremen },
  } },
  magician: { name: 'Long Hat Logan', looks: {
    classic: { label: 'Classic', portrait: loganClassic }, comet: { label: 'Comet Chaser', portrait: loganComet },
  } },
};
const storageKey = (character: LookCharacter) => `gridfall.look.${character}`;
const preferred: Partial<Record<LookCharacter, CharacterLook>> = {};
for (const character of LOOK_CHARACTERS) {
  try { preferred[character] = knownLook(character, localStorage.getItem(storageKey(character))); } catch { /* Storage may be unavailable. */ }
}

export function preferredCharacterLook(character: string): CharacterLook {
  return hasCharacterLooks(character) ? preferred[character] ?? 'classic' : 'classic';
}

/** A copy, so a match keeps the looks it started with. */
export function preferredCharacterLooks() { return { ...preferred } as PlayerLooks; }

/** Shown under the character's card on every selection screen and in the archive entry. */
export function characterLookSwitch(character: string) {
  if (!hasCharacterLooks(character)) return '';
  const { name, looks } = details[character];
  return `<div class="character-look-switch" data-look-character="${character}" role="group" aria-label="${name}'s character model"><span>MODEL</span>${CHARACTER_LOOKS[character].map(look => {
    const { label, portrait } = (looks as Record<CharacterLook, { label: string; portrait: string }>)[look];
    return `<button type="button" data-character-look="${look}" aria-pressed="${look === preferredCharacterLook(character)}"><img src="${portrait}" alt="" draggable="false"><b>${label}</b></button>`;
  }).join('')}</div>`;
}

/** One listener serves every screen, since the selection panels are rebuilt often. */
export function initializeCharacterLookSwitch(changed: (character: LookCharacter) => void) {
  document.addEventListener('click', event => {
    const button = (event.target as Element | null)?.closest?.<HTMLButtonElement>('[data-character-look]');
    const character = button?.closest<HTMLElement>('[data-look-character]')?.dataset.lookCharacter;
    if (!button || !character || !hasCharacterLooks(character)) return;
    const look = knownLook(character, button.dataset.characterLook);
    if (look === preferredCharacterLook(character)) return;
    preferred[character] = look;
    try { localStorage.setItem(storageKey(character), look); } catch { /* Keep the session preference. */ }
    document.querySelectorAll<HTMLButtonElement>(`[data-look-character="${character}"] [data-character-look]`).forEach(other =>
      other.setAttribute('aria-pressed', String(other.dataset.characterLook === look)));
    changed(character);
  });
}
