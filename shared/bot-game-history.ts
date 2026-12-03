/** Bot history is role based so new character planners need no recorder changes. */
export const BOT_HISTORY_COMPLETED_LIMIT = 10;
export const BOT_HISTORY_UNFINISHED_LIMIT = 3;
export const BOT_HISTORY_ENDPOINT = '/api/bot-games';
export type BotParticipant = { playerId: string; character: string; controller: 'human' | 'bot' };
export type BotGameStatus = 'playing' | 'completed' | 'abandoned';
export type BotGameHistory = { id: string; status: BotGameStatus; participants: BotParticipant[]; startedAt: number; updatedAt: number };
export type BotHistoryBatch = {
  id: string; header: string; summary: Record<string, unknown>; lines: string[];
  after: number; through: number; history: BotGameHistory;
};

export function botParticipants(metadata: unknown): BotParticipant[] | undefined {
  if (!metadata || typeof metadata !== 'object') return;
  const value = metadata as { mode?: unknown; botMatch?: { players?: unknown } };
  if (value.mode !== 'hotseat' || !Array.isArray(value.botMatch?.players)) return;
  const players = value.botMatch.players as BotParticipant[];
  if (players.length < 2 || players.length > 3 || players.some(p => !p || typeof p.playerId !== 'string'
    || !/^[a-z0-9-]{1,64}$/i.test(p.playerId) || typeof p.character !== 'string' || !/^[a-z0-9-]{1,64}$/i.test(p.character)
    || !['human', 'bot'].includes(p.controller)) || new Set(players.map(p => p.playerId)).size !== players.length
    || players.filter(p => p.controller === 'human').length !== 1 || !players.some(p => p.controller === 'bot')) return;
  return players.map(({ playerId, character, controller }) => ({ playerId, character, controller }));
}

export function retainedBotGames<T extends { id: string; status: BotGameStatus; startedAt: number }>(games: T[]): T[] {
  const newest = [...games].sort((a, b) => b.startedAt - a.startedAt || b.id.localeCompare(a.id));
  return [...newest.filter(g => g.status === 'completed').slice(0, BOT_HISTORY_COMPLETED_LIMIT),
    ...newest.filter(g => g.status !== 'completed').slice(0, BOT_HISTORY_UNFINISHED_LIMIT)];
}
