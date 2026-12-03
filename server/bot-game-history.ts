import { mkdir, readdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildDebugBundle, DEBUG_DUMP_LIMIT_BYTES } from '../shared/debug-bundle.ts';
import { botParticipants, retainedBotGames, BOT_HISTORY_ENDPOINT, type BotHistoryBatch, type BotGameHistory } from '../shared/bot-game-history.ts';

export const BOT_HISTORY_DIRECTORY = '.gridfall-bot-games';
const safeId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{1,128}$/i.test(id);
const loopback = (address = '') => ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost', '[::1]'].includes(address);

export async function listBotGames(directory = BOT_HISTORY_DIRECTORY): Promise<(BotGameHistory & { file: string; incomplete: boolean })[]> {
  let names: string[];
  try { names = await readdir(directory); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
  const games = [];
  for (const name of names.filter(n => n.endsWith('.jsonl') && safeId(n.slice(0, -6)))) {
    const file = resolve(directory, name);
    try {
      const text = await readFile(file, 'utf8'), header = JSON.parse(text.slice(0, text.indexOf('\n')));
      const history = header.client?.botHistory as BotGameHistory;
      if (header.k === 'dump' && history?.id === name.slice(0, -6)) games.push({ ...history, file, incomplete: Boolean(header.client.incomplete || header.client.intentionalGaps) });
    } catch { /* A corrupt file is preserved for inspection, never selected for training. */ }
  }
  return games.sort((a, b) => b.startedAt - a.startedAt || b.id.localeCompare(a.id));
}

/** Serialized, atomic updates keep retries/tabs from interleaving or pruning live writes. */
export class BotGameArchive {
  private pending: Promise<unknown> = Promise.resolve();
  constructor(readonly directory = BOT_HISTORY_DIRECTORY) {}
  save(batch: BotHistoryBatch): Promise<{ through: number }> {
    const result = this.pending.then(() => this.write(batch));
    this.pending = result.catch(() => {});
    return result;
  }
  private async write(batch: BotHistoryBatch): Promise<{ through: number }> {
    if (!batch || !safeId(batch.id) || typeof batch.header !== 'string' || !batch.summary || !Array.isArray(batch.lines)
      || !Number.isSafeInteger(batch.after) || batch.after < 0 || !Number.isSafeInteger(batch.through) || batch.through < batch.after
      || batch.lines.some(line => typeof line !== 'string' || line.includes('\n'))
      || !batch.history || batch.history.id !== batch.id || !['playing', 'completed', 'abandoned'].includes(batch.history.status)
      || !Number.isFinite(batch.history.startedAt) || !Number.isFinite(batch.history.updatedAt)) throw Error('Invalid bot history batch');
    const recording = JSON.parse(batch.header);
    const participants = botParticipants(recording.metadata?.game);
    if (recording.k !== 'recording' || !participants || JSON.stringify(participants) !== JSON.stringify(batch.history.participants)
      || recording.startedAt !== batch.history.startedAt || batch.summary.lastSequence !== batch.through) throw Error('Not a human-versus-bot Hotseat recording');
    await mkdir(this.directory, { recursive: true });
    const file = join(this.directory, `${batch.id}.jsonl`);
    let events: string[] = [], previous: Record<string, any> | undefined;
    try {
      const saved = (await readFile(file, 'utf8')).trim().split('\n');
      previous = JSON.parse(saved[0]);
      events = saved.filter(line => typeof JSON.parse(line).n === 'number');
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    const acknowledged = Number(previous?.client?.lastSequence ?? 0);
    if (batch.after > acknowledged) throw Error('Bot history sequence gap; retry from the last acknowledged event');
    if (previous && (JSON.stringify(previous.client.botHistory.participants) !== JSON.stringify(participants)
      || previous.client.botHistory.startedAt !== batch.history.startedAt)) throw Error('Bot history identity changed');
    if (previous?.client?.botHistory.status === 'completed' && batch.history.status !== 'completed' || batch.through < acknowledged) return { through: acknowledged };
    let sequence = batch.after;
    for (const line of batch.lines) {
      const event = JSON.parse(line);
      if (!Number.isSafeInteger(event.n) || event.n <= sequence || event.n > batch.through || typeof event.k !== 'string'
        || !Number.isFinite(event.t)) throw Error('Invalid bot history event sequence');
      sequence = event.n;
      if (event.n > acknowledged) events.push(line);
    }
    const eventText = events.join('\n');
    if (Buffer.byteLength(eventText) > 2 * 1024 * 1024) throw Error('Bot history exceeds client recording limit');
    const index = events.flatMap(line => { const e = JSON.parse(line); return /issue|error|reject|anomaly/.test(e.k) ? [{ source: 'client', n: e.n, k: e.k, t: e.t }] : []; }).slice(0, 256);
    const summary = { ...batch.summary, botHistory: batch.history };
    const stream = batch.header + '\n' + eventText + '\n' + JSON.stringify({ k: 'recording.end', ...summary }) + '\n';
    const text = buildDebugBundle(stream, summary, { status: 'offline' }, null, index);
    if (Buffer.byteLength(text) > DEBUG_DUMP_LIMIT_BYTES || JSON.parse(text.split('\n').at(-2)!).omitted.includes('client')) throw Error('Bot history bundle exceeds size limit');
    await writeFile(`${file}.tmp`, text, 'utf8');
    await rename(`${file}.tmp`, file);
    const games = await listBotGames(this.directory), keep = new Set(retainedBotGames(games).map(g => g.id));
    for (const game of games) if (!keep.has(game.id)) await unlink(game.file);
    return { through: batch.through };
  }
}

/** Local diagnostic writes only; no public upload/read endpoint or stats-service dependency. */
export function botGameHistoryMiddleware(archive = new BotGameArchive()) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.split('?')[0] !== BOT_HISTORY_ENDPOINT) { next(); return; }
    res.setHeader('Cache-Control', 'no-store');
    let originAllowed = true;
    try { if (req.headers.origin) originAllowed = loopback(new URL(req.headers.origin).hostname); } catch { originAllowed = false; }
    if (!loopback(req.socket.remoteAddress) || !originAllowed) { res.writeHead(403).end('Local bot history only'); return; }
    if (req.method !== 'POST') { res.writeHead(405, { Allow: 'POST' }).end(); return; }
    if (!req.headers['content-type']?.startsWith('application/json')) { res.writeHead(415).end(); return; }
    try {
      const chunks: Buffer[] = []; let bytes = 0;
      for await (const chunk of req) { const data = Buffer.from(chunk); bytes += data.length; if (bytes > DEBUG_DUMP_LIMIT_BYTES) { res.writeHead(413).end(); return; } chunks.push(data); }
      const result = await archive.save(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
    } catch (error) { res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: error instanceof Error ? error.message : 'Bot history save failed' })); }
  };
}
