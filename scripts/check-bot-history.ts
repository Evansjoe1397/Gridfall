import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { DebugRecorder } from '../shared/debug-recording.ts';
import { botParticipants, retainedBotGames, type BotHistoryBatch } from '../shared/bot-game-history.ts';
import { BotHistoryWriter } from '../src/bot-game-history.ts';
import { BOT_HISTORY_DIRECTORY, BotGameArchive, botGameHistoryMiddleware, listBotGames } from '../server/bot-game-history.ts';

const players = [{ playerId: 'P1', character: 'shinobi', controller: 'human' },
  { playerId: 'P2', character: 'future-bot', controller: 'bot' }] as const;
assert.ok(botParticipants({ mode: 'hotseat', botMatch: { players } }), 'Future bots qualify without a character allowlist');
for (const metadata of [{ mode: 'online', botMatch: { players } }, { mode: 'hotseat' },
  { mode: 'hotseat', botMatch: { players: players.map(p => ({ ...p, controller: 'human' })) } },
  { mode: 'hotseat', botMatch: { players: players.map(p => ({ ...p, controller: 'bot' })) } }]) assert.equal(botParticipants(metadata), undefined);

const temporaryRoot = await mkdtemp(join(tmpdir(), 'gridfall-bot-history-'));
const directory = join(temporaryRoot, BOT_HISTORY_DIRECTORY);
const archive = new BotGameArchive(directory);
const middleware = botGameHistoryMiddleware(archive);
const server = createServer((req, res) => { void middleware(req, res, () => res.writeHead(404).end()); });
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const address = server.address(); assert.ok(address && typeof address !== 'string');
const url = `http://127.0.0.1:${address.port}/api/bot-games`;
const batches: BotHistoryBatch[] = [];
const upload = async (batch: BotHistoryBatch) => {
  batches.push(structuredClone(batch));
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' }, body: JSON.stringify(batch) });
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json()).through;
};
function recording(id: number) {
  const recorder = new DebugRecorder({ source: 'client', maxBytes: 2 * 1024 * 1024 });
  recorder.reset({ game: { mode: 'hotseat', botMatch: { players }, build: { commit: 'fixture', dirty: true } } });
  recorder.state({ phase: 'active', turn: 1, players: {}, log: [] });
  const writer = new BotHistoryWriter(recorder, `game-${id}`, [...players], upload);
  return { recorder, writer };
}
try {
  const { recorder, writer } = recording(0);
  await writer.flush();
  const first = batches.at(-1)!;
  recorder.record('bot.decision', { type: 'move' });
  recorder.state({ phase: 'finished', turn: 4, winner: 'P2', players: {}, log: ['done'] });
  writer.finish('completed'); await writer.flush();
  const final = batches.at(-1)!;
  assert.equal(final.after, first.through);
  assert.ok(final.lines.every(line => JSON.parse(line).n > first.through), 'Uploads append only new event lines');
  await archive.save(final); // Lost acknowledgement retry must not duplicate events.
  const file = (await listBotGames(directory))[0].file;
  let text = await readFile(file, 'utf8');
  assert.equal(text.split('\n').filter(line => line.includes('"k":"bot.decision"')).length, 1);
  assert.equal(JSON.parse(text.split('\n')[0]).client.botHistory.status, 'completed');
  const reconstructed = JSON.parse(execFileSync(process.execPath, ['--experimental-transform-types', 'scripts/read-debug-dump.ts', file,
    '--source', 'client', '--state-at', String(final.through)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  assert.equal(reconstructed.state.phase, 'finished'); assert.equal(reconstructed.state.winner, 'P2');
  assert.equal(reconstructed.recordingIncomplete, false, 'Existing reader accepts complete history unchanged');
  await archive.save({ ...first, history: { ...first.history, status: 'playing' } });
  assert.equal((await listBotGames(directory))[0].status, 'completed', 'Stale recovery cannot downgrade completed history');
  await assert.rejects(archive.save({ ...final, after: final.through + 1, through: final.through + 2, summary: { ...final.summary, lastSequence: final.through + 2 } }), /sequence gap/);
  await assert.rejects(archive.save({ ...final, id: '../escape' }), /Invalid/);
  const foreign = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://example.com' }, body: '{}' });
  assert.equal(foreign.status, 403);
  assert.equal((await fetch(url)).status, 405, 'Archive is not publicly downloadable');
  const humanHeader = JSON.parse(final.header); delete humanHeader.metadata.game.botMatch;
  await assert.rejects(archive.save({ ...final, header: JSON.stringify(humanHeader) }), /Hotseat/);

  // New games and unfinished attempts cannot evict the retained completed games.
  for (let i = 1; i <= 14; i++) {
    const next = recording(i); next.writer.history.startedAt = next.recorder.snapshot().startedAt;
    next.recorder.state({ phase: 'finished', turn: i, winner: 'P1' });
    next.writer.finish('completed'); await next.writer.flush();
  }
  let games = await listBotGames(directory);
  assert.equal(games.filter(game => game.status === 'completed').length, 10);
  for (let i = 15; i <= 20; i++) { const next = recording(i); await next.writer.flush(); }
  games = await listBotGames(directory);
  assert.equal(games.filter(game => game.status === 'completed').length, 10);
  assert.equal(games.filter(game => game.status === 'playing').length, 3);
  assert.equal(retainedBotGames(games).length, 13);
  const selection = JSON.parse(execFileSync(process.execPath, ['--experimental-transform-types', resolve('scripts/read-bot-history.ts'),
    '--games', '3', '--skip', '2', '--bot', 'future-bot', '--human', 'shinobi'], { cwd: temporaryRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  assert.equal(selection.selected, 3); assert.equal(selection.available, 10);
  assert.deepEqual(selection.games.map((game: { id: string }) => game.id), games.filter(game => game.status === 'completed').slice(2, 5).map(game => game.id));
  const missing = JSON.parse(execFileSync(process.execPath, ['--experimental-transform-types', resolve('scripts/read-bot-history.ts'),
    '--games', '3', '--bot', 'unknown'], { cwd: temporaryRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  assert.equal(missing.selected, 0); assert.match(missing.note, /Fewer/);
  const wrongSeat = JSON.parse(execFileSync(process.execPath, ['--experimental-transform-types', resolve('scripts/read-bot-history.ts'),
    '--human', 'future-bot'], { cwd: temporaryRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  assert.equal(wrongSeat.selected, 0, 'A bot opponent cannot qualify as a human example.');
  const newest = games.find(game => game.status === 'playing')!;
  text = await readFile(newest.file, 'utf8');
  assert.ok(text.includes('fixture') && text.includes('future-bot'), 'Build and generic controller metadata survive');

  // A failed write retains all unacknowledged lines for the next incremental retry.
  const retry = recording(30); let attempts = 0;
  const retryWriter = new BotHistoryWriter(retry.recorder, 'retry', [...players], async batch => {
    if (++attempts === 1) throw Error('offline'); return upload(batch);
  });
  await retryWriter.flush(); assert.match(retryWriter.status, /unavailable/);
  retry.recorder.record('issue', { comment: 'evidence only' });
  retryWriter.finish('abandoned'); await retryWriter.flush({ intentionalGaps: 1, paused: true });
  assert.equal(batches.at(-1)!.after, 0);
  const partial = (await listBotGames(directory)).find(game => game.id === 'retry')!;
  assert.ok(partial.incomplete); assert.equal(partial.status, 'abandoned');
  console.log('Bot history checks passed: generic eligibility, incremental HTTP writes/retries, existing reader reconstruction, atomic rollover of ten completed plus three unfinished games, build metadata, incomplete evidence and local-only access.');
} finally {
  await new Promise<void>(resolve => server.close(() => resolve()));
  assert.ok(resolve(temporaryRoot).startsWith(resolve(tmpdir()) + '\\') || resolve(temporaryRoot).startsWith(resolve(tmpdir()) + '/'));
  await rm(temporaryRoot, { recursive: true, force: true });
}
