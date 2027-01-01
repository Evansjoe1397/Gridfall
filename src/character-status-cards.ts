import { CARDS, type CardTypeId, type HotseatCharacterId } from '../shared/game.ts';

// Directly generated cards only: exclude quest rewards, copied/transferred cards,
// and non-card effects. John's positive Blessings have their own archive tab.
export const CHARACTER_STATUS_CARD_IDS: Record<HotseatCharacterId, readonly CardTypeId[]> = {
  shinobi: ['pinned', 'headache', 'exhaust'], // Movement effects, Hello There / Mind Tricks, Force Disarm.
  orkk: ['headache', 'exhaust'], // Knee Blast / Bak Door, Teef Strike / Consume Rage.
  magician: ['headache'], // Counterspell.
  'john-christ': ['headache', 'exhaust', 'burning', 'panic'], // Enforce / Mind Blast, Blessed Light, Cleanse, Fear the Justice.
  spectre: ['headache', 'panic'], // Consume Replica / Devour, Replicate.
  wreckna: ['headache', 'exhaust', 'grave-chill'], // Grave Chill is Wreckna's unique Status Card.
  merylin: ['headache', 'exhaust'], // Excalibur; Tactician / Frostmourne.
  vesper: [],
  tsuru: [],
  kazka: ['headache'], // Escalation.
  fyrebanks: ['burning', 'headache'], // Fire effects and ordinary Absorb Flames transfers; Fire Shield.
};

export function characterStatusCards(character: HotseatCharacterId) {
  return CHARACTER_STATUS_CARD_IDS[character].flatMap((id) => {
    const card = CARDS.find((candidate) => candidate.id === id);
    return card?.kind === 'status' && !card.id.startsWith('blessing-') ? [card] : [];
  });
}
