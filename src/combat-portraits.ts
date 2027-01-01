import type { CardTypeId, HotseatCharacterId } from '../shared/game.ts';

export type CombatPortraitRole = 'attack' | 'defend';

const portraitModules = import.meta.glob<string>(
  './assets/combat-portraits/*.{avif,png,webp}',
  { eager: true, query: '?url', import: 'default' },
);

const portraitBySlot = new Map<string, string>();
const generalPortraitVariants = new Set(['spirit', 'replica', 'shield']);

for (const [path, url] of Object.entries(portraitModules)) {
  const filename = path.split('/').pop();
  const match = filename?.match(/^([^.]+)\.(attack|defend)(?:\.([^.]+))?(?:\.([^.]+))?\.(?:avif|png|webp)$/i);
  if (!match) continue;
  const [, character, role, cardId, variant] = match;
  const generalVariant = cardId && !variant && generalPortraitVariants.has(cardId.toLowerCase()) ? cardId.toLowerCase() : undefined;
  portraitBySlot.set(`${character.toLowerCase()}:${role.toLowerCase()}:${generalVariant ? '*' : cardId?.toLowerCase() ?? '*'}:${generalVariant ?? variant?.toLowerCase() ?? '*'}`, url);
}

export function combatPortrait(character: HotseatCharacterId | 'dummy', role: CombatPortraitRole, cardId?: CardTypeId, variant?: string, look?: string): string | undefined {
  if (character === 'dummy') return undefined;
  return (look ? portraitFor(`${character}-${look}`, role, cardId, variant) : undefined) ?? portraitFor(character, role, cardId, variant);
}

function portraitFor(character: string, role: CombatPortraitRole, cardId?: CardTypeId, variant?: string) {
  return (cardId && variant ? portraitBySlot.get(`${character}:${role}:${cardId}:${variant}`) : undefined)
    ?? (variant ? portraitBySlot.get(`${character}:${role}:*:${variant}`) : undefined)
    ?? (cardId ? portraitBySlot.get(`${character}:${role}:${cardId}:*`) : undefined)
    ?? portraitBySlot.get(`${character}:${role}:*:*`);
}
