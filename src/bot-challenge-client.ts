import {
  BOT_CHALLENGE_ENDPOINT, BotChallengeRecordSchema, challengeName, createHotseatBotDuel, type BotChallengeRecord, type ChallengeDuel,
} from '../shared/bot-challenge.ts';

const nameKey = 'gridfall.botChallenge.playerName';
const ownerKey = 'gridfall.botChallenge.owner';
const pendingPrefix = 'gridfall.botChallenge.pending.';
const saves = new Map<string, Promise<boolean>>();
let tester = '';
let owner = '';

function stored(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function store(key: string, value: string): boolean {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}

export function challengeTester(): string {
  const parsed = challengeName.safeParse(stored(nameKey) ?? tester);
  return parsed.success ? parsed.data : '';
}

export function rememberChallengeTester(name: string): void {
  tester = challengeName.parse(name);
  store(nameKey, tester);
}

function randomHex(length: number): string {
  return [...crypto.getRandomValues(new Uint8Array(length))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function newChallengeId(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const hex = randomHex(16);
  return [hex.slice(0, 8), hex.slice(8, 12), '4' + hex.slice(13, 16), '8' + hex.slice(17, 20), hex.slice(20)].join('-');
}

function challengeOwner(): string {
  if (owner) return owner;
  const saved = stored(ownerKey);
  owner = saved && /^[a-f0-9]{64}$/.test(saved) ? saved : randomHex(32);
  store(ownerKey, owner);
  return owner;
}

export function createChallengeDuel(duel: ChallengeDuel) {
  const game = createHotseatBotDuel(duel);
  for (const player of Object.values(game.players)) player.challengeCards = { totals: {} };
  return game;
}

export async function challengeRequest<T>(suffix: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-Gridfall-Challenge-Owner', challengeOwner());
  const response = await fetch(BOT_CHALLENGE_ENDPOINT + suffix, { ...options, headers, signal: AbortSignal.timeout(8000) });
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type') ?? '')) {
    throw new Error('Bot Challenge statistics API is unavailable on this game server.');
  }
  if (!response.ok) throw new Error(response.status === 404 ? 'Challenge record unavailable.' : 'Bot Challenge statistics are temporarily unavailable.');
  try { return await response.json() as T; }
  catch { throw new Error('The Bot Challenge statistics API returned an invalid response.'); }
}

export function saveBotChallenge(record: BotChallengeRecord): Promise<boolean> {
  const existing = saves.get(record.id);
  if (existing) return existing;
  const key = pendingPrefix + record.id;
  const body = JSON.stringify(record);
  const queued = store(key, body);
  const saving = challengeRequest<{ id: string; outcome: string }>('', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
  }).then(receipt => {
    if (receipt.id !== record.id || !['saved', 'duplicate', 'deleted'].includes(receipt.outcome)) throw new Error('Invalid save receipt.');
    try { localStorage.removeItem(key); } catch { /* A repeated save uses the same record ID. */ }
    return true;
  }).catch(error => {
    if (queued) return false;
    throw error;
  }).finally(() => saves.delete(record.id));
  saves.set(record.id, saving);
  return saving;
}

export function queuedBotChallenges(): BotChallengeRecord[] {
  let keys: string[];
  try { keys = Object.keys(localStorage).filter(key => key.startsWith(pendingPrefix)); } catch { return []; }
  return keys.flatMap(key => {
    const json = stored(key);
    if (!json) return [];
    try {
      const result = BotChallengeRecordSchema.safeParse(JSON.parse(json));
      return result.success && key === pendingPrefix + result.data.id ? [result.data] : [];
    } catch { return []; }
  });
}

export async function retryBotChallengeSaves(): Promise<void> {
  for (const record of queuedBotChallenges()) {
    try { if (!await saveBotChallenge(record)) break; }
    catch { break; }
  }
}
