import { z } from 'zod';
import { CardTypeIdSchema, CharacterIdSchema, arenaForState, createHotseatTestState, createPipeTestState, createTrenchTestState, type CardTypeId, type DamageLogEntry, type GameState, type HotseatCharacterId } from './game.ts';
import { HISTORY_CHARACTERS, type CharacterAggregate } from './match-history.ts';

export const BOT_CHALLENGE_ENDPOINT = '/api/bot-challenges';
export const BOT_CHALLENGE_ARENAS = ['nagrand', 'trench', 'pipe'] as const;
export const BOT_CHALLENGE_NAME_LIMIT = 48;
export const BOT_CHALLENGE_PAGE_SIZE = 25;
export type ChallengeArena = typeof BOT_CHALLENGE_ARENAS[number];
export type ChallengeSeat = 'P1' | 'P2';

const seats = ['P1', 'P2'] as const;
const cardId = z.union([CardTypeIdSchema, z.enum(['helmet', 'boomerang-draw', 'feint', 'weak-feint'])]);
const characterId = CharacterIdSchema.or(z.enum(['kazka', 'vesper', 'tsuru']));
const arenaId = z.enum(BOT_CHALLENGE_ARENAS);
const seatId = z.enum(seats);
const timestamp = z.number().int().nonnegative().max(8_640_000_000_000_000);
const count = z.number().int().nonnegative();
export const challengeName = z.string().trim().min(1).max(BOT_CHALLENGE_NAME_LIMIT).refine(name => !/[\u0000-\u001f\u007f]/.test(name));
export const challengeId = z.uuid();
const cardTotals = z.object({ used: count, discarded: count, focusPicks: count.max(1), focusUsed: count.max(1) })
  .refine(row => row.focusUsed <= row.focusPicks && row.focusUsed <= row.used);
const seatStats = z.object({
  metrics: z.object({
    attackDamage: count, perkDamage: count, defensiveRetaliationDamage: count, totalDamage: count, creditedDamage: count,
    damageTaken: count, finalHp: count, maxHp: count.positive(), hitPointsHealed: count, combatDamageBlocked: count,
    squaresMoved: count, objectsDestroyed: count,
  }),
  cards: z.partialRecord(cardId, cardTotals),
});
const duelResult = z.object({
  number: count.positive(), round: count.positive(), arena: arenaId, human: characterId, bot: characterId,
  startedAt: timestamp, endedAt: timestamp, turns: count.positive(), winner: seatId.nullable(),
  stats: z.object({ P1: seatStats, P2: seatStats }),
});
const roster = z.array(characterId).min(1).max(characterId.options[0].options.length + 1).refine(team => new Set(team).size === team.length);

export const BotChallengeRecordSchema = z.object({
  version: z.literal(1), id: challengeId, tester: challengeName, roster,
  startedAt: timestamp, endedAt: timestamp, winner: seatId, matches: z.array(duelResult).min(1),
}).superRefine((record, ctx) => {
  const alive = { P1: new Set(record.roster), P2: new Set(record.roster) };
  let lastEnd = record.startedAt;
  let lastRound = 1;
  let lastMatch: ChallengeMatch | undefined;
  const usedArenas = new Set<ChallengeArena>();
  const played = { P1: new Set<HotseatCharacterId>(), P2: new Set<HotseatCharacterId>() };
  let slots = alive.P1.size;
  for (const [index, match] of record.matches.entries()) {
    const retry = lastMatch?.winner === null ? lastMatch : undefined;
    if (!retry && match.round === lastRound + 1 && slots === 0) {
      lastRound = match.round; slots = Math.min(alive.P1.size, alive.P2.size);
      played.P1.clear(); played.P2.clear();
    }
    const wrongPair = retry ? retry.human !== match.human || retry.bot !== match.bot
      : played.P1.has(match.human) || played.P2.has(match.bot) || slots <= 0;
    if (match.number !== index + 1 || match.round !== lastRound || wrongPair || !alive.P1.has(match.human) || !alive.P2.has(match.bot)
      || match.startedAt < lastEnd || match.endedAt < match.startedAt || !alive.P1.size || !alive.P2.size || usedArenas.has(match.arena)) {
      ctx.addIssue({ code: 'custom', path: ['matches', index], message: 'Invalid challenge sequence' });
      return;
    }
    usedArenas.add(match.arena);
    if (usedArenas.size === BOT_CHALLENGE_ARENAS.length) usedArenas.clear();
    lastEnd = match.endedAt; lastMatch = match;
    if (!match.winner) continue;
    slots--;
    played.P1.add(match.human); played.P2.add(match.bot);
    if (match.winner === 'P1') alive.P2.delete(match.bot);
    else alive.P1.delete(match.human);
  }
  if (record.endedAt !== lastEnd || record.winner !== lastMatch?.winner
    || (record.winner === 'P1' ? alive.P2.size !== 0 || alive.P1.size === 0 : alive.P1.size !== 0 || alive.P2.size === 0)) {
    ctx.addIssue({ code: 'custom', message: 'The other team must be eliminated' });
  }
});

export type ChallengeCardTotals = z.infer<typeof cardTotals>;
export type ChallengeTrackedCards = {
  totals: Partial<Record<CardTypeId, ChallengeCardTotals>>;
  focusInstanceId?: string;
};
export type ChallengeSeatStats = z.infer<typeof seatStats>;
export type ChallengeMatch = z.infer<typeof duelResult>;
export type BotChallengeRecord = z.infer<typeof BotChallengeRecordSchema>;
export type ChallengeDuel = Pick<ChallengeMatch, 'number' | 'round' | 'arena' | 'human' | 'bot'>;

export type HotseatBotDuel = { human: HotseatCharacterId; bot: HotseatCharacterId; arena: ChallengeArena };

export function createHotseatBotDuel(duel: HotseatBotDuel): GameState {
  const { arena, human, bot } = duel;
  const state = arena === 'trench' ? createTrenchTestState(false, human, bot)
    : arena === 'pipe' ? createPipeTestState(false, human, bot)
      : createHotseatTestState(false, human, 2, bot);
  state.players.P2.name += ' · Bot';
  return state;
}

export function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export class BotChallenge {
  readonly matches: ChallengeMatch[] = [];
  readonly survivors: Record<ChallengeSeat, HotseatCharacterId[]>;
  private waiting: Record<ChallengeSeat, HotseatCharacterId[]> = { P1: [], P2: [] };
  private schedule: { human: HotseatCharacterId; bot: HotseatCharacterId }[] = [];
  private arenas: ChallengeArena[] = [];
  private round = 0;
  next: ChallengeDuel | null;

  constructor(readonly id: string, readonly tester: string, readonly roster: readonly HotseatCharacterId[], readonly startedAt: number,
    private random = Math.random) {
    this.survivors = { P1: [...roster], P2: [...roster] };
    this.seedRound();
    this.next = this.nextDuel();
  }

  private seedRound() {
    const slots = Math.min(this.survivors.P1.length, this.survivors.P2.length);
    if (!slots) return;
    this.round++;
    const order = (seat: ChallengeSeat) => {
      const rest = this.waiting[seat].filter(character => this.survivors[seat].includes(character));
      const team = [...rest, ...shuffled(this.survivors[seat].filter(character => !rest.includes(character)), this.random)];
      this.waiting[seat] = team.slice(slots);
      return team.slice(0, slots);
    };
    const human = order('P1'), bots = order('P2');
    this.schedule = human.map((character, index) => ({ human: character, bot: bots[index] }));
  }

  private nextDuel(): ChallengeDuel | null {
    const pair = this.schedule[0];
    if (!pair) return null;
    if (!this.arenas.length) this.arenas = shuffled(BOT_CHALLENGE_ARENAS, this.random);
    return { ...pair, number: this.matches.length + 1, round: this.round, arena: this.arenas.shift()! };
  }

  record(matched: ChallengeDuel, game: GameState): boolean {
    if (this.next !== matched || game.phase !== 'finished' || game.combatReveal || arenaForState(game).id !== matched.arena
      || game.players.P1.character !== matched.human || game.players.P2.character !== matched.bot) return false;
    const lastEnd = this.matches.at(-1)?.endedAt ?? this.startedAt;
    const startedAt = Math.max(lastEnd, game.matchStartedAt ?? lastEnd);
    const endedAt = Math.max(startedAt, game.matchEndedAt ?? Date.now());
    const winner = game.winner === 'P1' || game.winner === 'P2' ? game.winner : null;
    this.matches.push({ ...matched, startedAt, endedAt, winner, turns: game.turn,
      stats: { P1: captureSeat(game, 'P1'), P2: captureSeat(game, 'P2') } });
    if (winner) {
      const loser = winner === 'P1' ? 'P2' : 'P1';
      const eliminated = loser === 'P1' ? matched.human : matched.bot;
      this.survivors[loser] = this.survivors[loser].filter(character => character !== eliminated);
      this.schedule.shift();
      if (!this.survivors[loser].length) this.schedule = [];
      else if (!this.schedule.length) this.seedRound();
    }
    this.next = this.nextDuel();
    return true;
  }

  completed(): BotChallengeRecord | null {
    const last = this.matches.at(-1);
    if (this.next || !last?.winner) return null;
    return { version: 1, id: this.id, tester: this.tester, roster: [...this.roster], startedAt: this.startedAt,
      endedAt: last.endedAt, winner: last.winner, matches: [...this.matches] };
  }
}

function captureSeat(game: GameState, seat: ChallengeSeat): ChallengeSeatStats {
  const player = game.players[seat], stats = player.matchStats;
  const log = (game as GameState & { damageLog?: DamageLogEntry[] }).damageLog ?? [];
  const attackDamage = stats?.attackDamage ?? 0, perkDamage = stats?.perkDamage ?? 0, defensiveRetaliationDamage = stats?.defensiveRetaliationDamage ?? 0;
  return {
    metrics: { attackDamage, perkDamage, defensiveRetaliationDamage, totalDamage: attackDamage + perkDamage + defensiveRetaliationDamage,
      creditedDamage: stats?.totalDamage ?? 0, finalHp: Math.max(0, player.hp), maxHp: player.maxHp,
      damageTaken: log.reduce((sum, entry) => sum + (entry.eventType === 'damage' && entry.targetId === seat ? entry.amount : 0), 0),
      hitPointsHealed: stats?.hitPointsHealed ?? 0, combatDamageBlocked: stats?.combatDamageBlocked ?? 0,
      squaresMoved: stats?.squaresMoved ?? 0, objectsDestroyed: stats?.objectsDestroyed ?? 0 },
    cards: structuredClone(player.challengeCards?.totals ?? {}),
  };
}

export const ChallengeFilterSchema = z.object({
  character: characterId.optional(), bot: characterId.optional(), tester: challengeName.optional(), arena: arenaId.optional(),
  from: timestamp.optional(), to: timestamp.optional(),
});
export type ChallengeFilter = z.infer<typeof ChallengeFilterSchema>;
export type ChallengeAggregate = CharacterAggregate & { seat: ChallengeSeat };
export type ChallengeMatchup = { human: HotseatCharacterId; bot: HotseatCharacterId; games: number; humanWins: number; botWins: number };
export type ChallengeCardAggregate = ChallengeCardTotals & { character: HotseatCharacterId; seat: ChallengeSeat; card: CardTypeId; duelsUsed: number };
export type ChallengeCompletedEntry = {
  record: Pick<BotChallengeRecord, 'id' | 'tester' | 'startedAt' | 'endedAt' | 'winner' | 'roster'> & { matches: Omit<ChallengeMatch, 'stats'>[] };
  canDelete: boolean;
};

export function challengeCompletedEntry(record: BotChallengeRecord, canDelete: boolean): ChallengeCompletedEntry {
  return { record: { ...record, matches: record.matches.map(({ stats, ...match }) => match) }, canDelete };
}

export function filterChallengeMatches(record: BotChallengeRecord, filter: ChallengeFilter = {}): ChallengeMatch[] {
  if (filter.tester && filter.tester !== record.tester || filter.from !== undefined && record.endedAt < filter.from
    || filter.to !== undefined && record.endedAt > filter.to) return [];
  return record.matches.filter(match => (!filter.character || match.human === filter.character)
    && (!filter.bot || match.bot === filter.bot) && (!filter.arena || match.arena === filter.arena));
}

export function challengeReport(records: Iterable<BotChallengeRecord>, filter: ChallengeFilter = {}) {
  const testers = new Set<string>();
  const aggregates = new Map<string, ChallengeAggregate>();
  const matchups = new Map<string, ChallengeMatchup>();
  const cards = new Map<string, ChallengeCardAggregate>();
  const { character: human, bot, ...scope } = filter;
  const allCards = !human && !bot;
  let challenges = 0, duels = 0, cardChallenges = 0, cardDuels = 0;
  for (const record of records) {
    testers.add(record.tester);
    let hasMatchup = false, hasCardDuel = false;
    for (const match of filterChallengeMatches(record, scope)) {
      const humanSelected = match.human === human;
      const botSelected = match.bot === bot;
      const includeMatchup = (!human || humanSelected) && (!bot || botSelected);
      if (includeMatchup) {
        hasMatchup = true; duels++;
        const matchupKey = match.human + ':' + match.bot;
        const matchup = matchups.get(matchupKey) ?? { human: match.human, bot: match.bot, games: 0, humanWins: 0, botWins: 0 };
        matchup.games++; matchup.humanWins += Number(match.winner === 'P1'); matchup.botWins += Number(match.winner === 'P2');
        matchups.set(matchupKey, matchup);
      }
      if (allCards || humanSelected || botSelected) { hasCardDuel = true; cardDuels++; }
      for (const seat of seats) {
        const character = seat === 'P1' ? match.human : match.bot;
        const key = seat + ':' + character;
        if (includeMatchup) {
          const row = aggregates.get(key) ?? { character, seat, name: HISTORY_CHARACTERS[character] ?? character, games: 0, wins: 0, metrics: {} };
          row.games++; row.wins += Number(match.winner === seat);
          for (const [metric, value] of Object.entries(match.stats[seat].metrics)) {
            const total = row.metrics[metric] ??= { sum: 0, count: 0 };
            total.sum += value; total.count++;
          }
          aggregates.set(key, row);
        }
        // Card usage follows the selected seat across all opponents.
        if (!allCards && !(seat === 'P1' ? humanSelected : botSelected)) continue;
        for (const [id, counts] of Object.entries(match.stats[seat].cards)) {
          if (!counts || !counts.used && !counts.discarded && !counts.focusPicks) continue;
          const cardKey = key + ':' + id;
          const total = cards.get(cardKey) ?? { character, seat, card: id as CardTypeId, used: 0, discarded: 0, focusPicks: 0, focusUsed: 0, duelsUsed: 0 };
          total.used += counts.used; total.discarded += counts.discarded; total.focusPicks += counts.focusPicks;
          total.focusUsed += counts.focusUsed; total.duelsUsed += Number(counts.used > 0);
          cards.set(cardKey, total);
        }
      }
    }
    if (hasMatchup) challenges++;
    if (hasCardDuel) cardChallenges++;
  }
  return { challenges, duels, cardChallenges, cardDuels, testers: [...testers].sort((a, b) => a.localeCompare(b)),
    aggregates: [...aggregates.values()], matchups: [...matchups.values()].sort((a, b) => b.games - a.games),
    cards: [...cards.values()].sort((a, b) => b.used - a.used || b.focusPicks - a.focusPicks || b.discarded - a.discarded) };
}
export type ChallengeReport = ReturnType<typeof challengeReport>;
