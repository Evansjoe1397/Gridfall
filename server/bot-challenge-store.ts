import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  BOT_CHALLENGE_ENDPOINT, BOT_CHALLENGE_PAGE_SIZE, BotChallengeRecordSchema, ChallengeFilterSchema, challengeId,
  challengeCompletedEntry, challengeReport, filterChallengeMatches, type BotChallengeRecord, type ChallengeCompletedEntry, type ChallengeFilter,
} from '../shared/bot-challenge.ts';

const MAX_RECORD_BYTES = 256 * 1024;
const ownerToken = /^[a-f0-9]{64}$/;
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const proxyHeaders = ['cf-ray', 'cf-connecting-ip', 'forwarded', 'x-forwarded-for', 'x-forwarded-host'];
type Stored = { id: string; owner_hash: string; record_json: string | null };
type Page = { entries: ChallengeCompletedEntry[]; total: number };

export class BotChallengeStore {
  private database: DatabaseSync | undefined;
  constructor(private readonly file = process.env.GRIDFALL_BOT_CHALLENGE_DB ?? '.gridfall-bot-challenges/statistics.sqlite') {}

  private get db(): DatabaseSync {
    if (this.database) return this.database;
    if (this.file !== ':memory:') mkdirSync(dirname(resolve(this.file)), { recursive: true });
    const db = new DatabaseSync(this.file);
    db.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA auto_vacuum = INCREMENTAL;");
    db.exec("CREATE TABLE IF NOT EXISTS bot_challenges (id TEXT PRIMARY KEY, ended_at INTEGER NOT NULL, owner_hash TEXT NOT NULL, record_json TEXT);");
    db.exec("CREATE INDEX IF NOT EXISTS active_bot_challenges ON bot_challenges (ended_at DESC, id) WHERE record_json IS NOT NULL;");
    this.database = db;
    return db;
  }

  save(record: BotChallengeRecord, owner: string): 'saved' | 'duplicate' | 'conflict' | 'deleted' {
    const json = JSON.stringify(record);
    const result = this.db.prepare('INSERT INTO bot_challenges VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING')
      .run(record.id, record.endedAt, owner, json);
    if (result.changes) return 'saved';
    const existing = this.row(record.id);
    if (existing?.owner_hash !== owner) return 'conflict';
    return existing.record_json === null ? 'deleted' : existing.record_json === json ? 'duplicate' : 'conflict';
  }

  private row(id: string): Stored | undefined {
    return this.db.prepare('SELECT id, owner_hash, record_json FROM bot_challenges WHERE id = ?').get(id) as Stored | undefined;
  }

  get(id: string): BotChallengeRecord | null {
    const record = this.row(id)?.record_json;
    return record ? JSON.parse(record) as BotChallengeRecord : null;
  }

  *records(): IterableIterator<BotChallengeRecord> {
    const statement = this.db.prepare('SELECT record_json FROM bot_challenges WHERE record_json IS NOT NULL');
    for (const row of statement.iterate()) yield JSON.parse(row.record_json as string) as BotChallengeRecord;
  }

  completed(filter: ChallengeFilter, page: number, owner: string | null, admin: boolean): Page {
    const entries: ChallengeCompletedEntry[] = [];
    let total = 0;
    const statement = this.db.prepare('SELECT id, owner_hash, record_json FROM bot_challenges WHERE record_json IS NOT NULL ORDER BY ended_at DESC, id');
    for (const row of statement.iterate() as Iterable<Stored>) {
      const record = JSON.parse(row.record_json!) as BotChallengeRecord;
      if (!filterChallengeMatches(record, filter).length) continue;
      const index = total++;
      if (index < page * BOT_CHALLENGE_PAGE_SIZE || entries.length === BOT_CHALLENGE_PAGE_SIZE) continue;
      entries.push(challengeCompletedEntry(record, admin || owner === row.owner_hash));
    }
    return { entries, total };
  }

  delete(id: string, owner: string | null, admin: boolean): 'deleted' | 'missing' | 'forbidden' {
    const row = this.row(id);
    if (!row) return 'missing';
    if (!admin && row.owner_hash !== owner) return 'forbidden';
    // Keep just the ID and owner so an interrupted save retry cannot restore a deletion.
    this.db.prepare('UPDATE bot_challenges SET record_json = NULL WHERE id = ?').run(id);
    this.db.exec('PRAGMA incremental_vacuum;');
    return 'deleted';
  }
}

function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin || !req.headers.host) return false;
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return false;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

function localAdmin(req: IncomingMessage): boolean {
  if (!loopback.has(req.socket.remoteAddress ?? '') || proxyHeaders.some(header => req.headers[header])) return false;
  try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL('http://' + req.headers.host).hostname); } catch { return false; }
}

function send(res: ServerResponse, code: number, result: unknown): void {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(result));
}

export function botChallengeMiddleware(store = new BotChallengeStore()) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://gridfall.local');
    if (url.pathname !== BOT_CHALLENGE_ENDPOINT && !url.pathname.startsWith(BOT_CHALLENGE_ENDPOINT + '/')) { next(); return; }
    const suffix = url.pathname.slice(BOT_CHALLENGE_ENDPOINT.length);
    const token = req.headers['x-gridfall-challenge-owner'];
    const owner = typeof token === 'string' && ownerToken.test(token) ? createHash('sha256').update(token).digest('hex') : null;
    const admin = localAdmin(req);
    if ((req.method === 'POST' || req.method === 'DELETE') && !sameOrigin(req)) {
      send(res, 403, { error: 'Open Bot Challenge on the game host to make changes.' }); return;
    }
    try {
      if (req.method === 'POST' && !suffix) {
        if (!owner || !req.headers['content-type']?.startsWith('application/json')) { send(res, 400, { error: 'Invalid save request.' }); return; }
        if (Number(req.headers['content-length']) > MAX_RECORD_BYTES) { send(res, 413, { error: 'Challenge record is too large.' }); return; }
        const chunks: Buffer[] = [];
        let bytes = 0;
        for await (const data of req) {
          const chunk = Buffer.from(data);
          bytes += chunk.length;
          if (bytes > MAX_RECORD_BYTES) { send(res, 413, { error: 'Challenge record is too large.' }); return; }
          chunks.push(chunk);
        }
        let input: unknown;
        try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { send(res, 400, { error: 'Invalid challenge record.' }); return; }
        const record = BotChallengeRecordSchema.safeParse(input);
        if (!record.success) { send(res, 400, { error: 'Invalid completed challenge.' }); return; }
        const outcome = store.save(record.data, owner);
        send(res, outcome === 'conflict' ? 409 : outcome === 'saved' ? 201 : 200, { id: record.data.id, outcome });
        return;
      }
      if (req.method === 'GET' && (suffix === '/report' || suffix === '/completed')) {
        const input: Record<string, string | number> = {};
        for (const field of ['character', 'bot', 'tester', 'arena', 'from', 'to']) {
          const value = url.searchParams.get(field);
          if (value) input[field] = field === 'from' || field === 'to' ? Number(value) : value;
        }
        const filter = ChallengeFilterSchema.safeParse(input);
        const page = Number(url.searchParams.get('page') ?? 0);
        if (!filter.success || !Number.isSafeInteger(page) || page < 0) { send(res, 400, { error: 'Invalid statistics filter.' }); return; }
        send(res, 200, suffix === '/report' ? challengeReport(store.records(), filter.data) : store.completed(filter.data, page, owner, admin));
        return;
      }
      const id = challengeId.safeParse(suffix.slice(1));
      if (id.success && req.method === 'GET') {
        const record = store.get(id.data);
        send(res, record ? 200 : 404, record ?? { error: 'Challenge not found.' });
        return;
      }
      if (id.success && req.method === 'DELETE') {
        const outcome = store.delete(id.data, owner, admin);
        send(res, outcome === 'forbidden' ? 403 : outcome === 'missing' ? 404 : 200, { outcome });
        return;
      }
      send(res, 404, { error: 'Bot Challenge endpoint not found.' });
    } catch (error) {
      console.error('Bot Challenge storage:', error instanceof Error ? error.message : 'Unknown error');
      send(res, 503, { error: 'Bot Challenge statistics are temporarily unavailable.' });
    }
  };
}
