import { z } from 'zod';
import { CharacterIdSchema, GameCommandSchema, type BestOfThreeMode, type CharacterId,
  type ForcePowerActionEvent, type OrkkActionEvent, type PerkUseEvent,
  type PlayerId, type SpectreActionEvent, type WizardActionEvent } from './game.ts';
import { MERYLIN_LOOKS, type MerylinLooks } from './merylin-look.ts';
import { ORKK_LOOKS, type OrkkLooks } from './orkk-look.ts';
import { CHARACTER_LOOKS, type CharacterLooks } from './character-look.ts';
import type { OnlineView } from './online-view.ts';
import type { ReplayChunk, ReplaySummary } from './match-replay.ts';

export type GameFormat = 'duel' | 'ffa' | 'bo3';
export const JoinOptionsSchema = z.object({
  password: z.string().optional(),
  format: z.enum(['duel', 'ffa', 'bo3']).optional(),
  arena: z.enum(['nagrand', 'trench', 'pipe', 'lordaeron', 'swamp']).optional(),
  seriesMode: z.enum(['duel', 'tournament']).optional(),
});
export type JoinOptions = z.infer<typeof JoinOptionsSchema>;
export type OnlineLobbyState = {
  perkMode: boolean;
  playerCount: number;
  requiredPlayerCount: 2 | 3;
  selections: Partial<Record<PlayerId, CharacterId>>;
  characters: Partial<Record<PlayerId, CharacterId>>;
  seriesCharacters: Partial<Record<PlayerId, readonly [CharacterId, CharacterId]>>;
  seriesMode: BestOfThreeMode | null;
  merylinLooks?: MerylinLooks;
  orkkLooks?: OrkkLooks;
  characterLooks?: CharacterLooks;
  arena: string;
  mode: string;
  started: boolean;
};

// Repeated copies of the same ID historically count as one. An empty list
// explicitly submits None. The connection alone identifies the seat.
export const CombatStackSubmitSchema = z.object({
  type: z.literal('combat-stack-submit'),
  cardInstanceIds: z.array(z.string()).transform(ids => [...new Set(ids)]).refine(ids => ids.length <= 1),
});
export const OnlineCommandSchema = z.union([CombatStackSubmitSchema, GameCommandSchema]);
export type OnlineCommand = z.infer<typeof OnlineCommandSchema>;
const schemas = {
  ready: z.undefined(),
  'assets-ready': z.object({ token: z.number().int().safe() }),
  'hover-character': CharacterIdSchema.nullable(),
  'select-character': z.union([CharacterIdSchema, z.tuple([CharacterIdSchema, CharacterIdSchema])]),
  'set-perk-mode': z.boolean(),
  'set-merylin-look': z.enum(MERYLIN_LOOKS),
  'set-orkk-look': z.enum(ORKK_LOOKS),
  'set-character-look': z.discriminatedUnion('character', [
    z.object({ character: z.literal('fyrebanks'), look: z.enum(CHARACTER_LOOKS.fyrebanks) }),
    z.object({ character: z.literal('john-christ'), look: z.enum(CHARACTER_LOOKS['john-christ']) }),
    z.object({ character: z.literal('shinobi'), look: z.enum(CHARACTER_LOOKS.shinobi) }),
    z.object({ character: z.literal('magician'), look: z.enum(CHARACTER_LOOKS.magician) }),
  ]),
  command: OnlineCommandSchema,
  'match-replay-request': z.string().max(100),
  'debug-ping': z.object({ id: z.number().int().safe() }),
  'debug-export': z.object({ requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/) }),
};
export type ClientMessages = { [K in keyof typeof schemas]: z.output<(typeof schemas)[K]> };
export const clientSchemas: { [K in keyof ClientMessages]: z.ZodType<ClientMessages[K]> } = schemas;
export type ClientArgs<K extends keyof ClientMessages> = ClientMessages[K] extends undefined ? [] : [data: ClientMessages[K]];

export type ServerMessages = {
  seat: PlayerId;
  'lobby-state': OnlineLobbyState;
  'match-loading': { token: number; pendingSeats: PlayerId[] };
  state: OnlineView;
  'combat-stack-status': { revision: number; submittedPlayerIds: PlayerId[] };
  'character-activity': { playerId: PlayerId };
  'orkk-action': OrkkActionEvent;
  'wizard-action': WizardActionEvent;
  'spectre-action': SpectreActionEvent;
  'force-power-action': ForcePowerActionEvent;
  'perk-used': PerkUseEvent;
  'match-replay-ready': ReplaySummary;
  'match-replay-chunk': ReplayChunk;
  'match-replay-unavailable': { id: string };
  'debug-meta': { recordingId: string; revision: number; event: number; elapsedMs: number };
  'debug-pong': { id: number; serverTime: number };
  'debug-export-chunk': { requestId: string; index: number; total: number; text: string };
  'debug-export-error': { requestId: string; error: string };
  error: string;
  notice: string;
};
