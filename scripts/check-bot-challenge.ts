import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { BOT_CHALLENGE_ARENAS, BOT_CHALLENGE_ENDPOINT, BotChallenge, BotChallengeRecordSchema, challengeReport, type ChallengeSeat } from '../shared/bot-challenge.ts';
import { applyCommand, arenaForState, STARTING_DECKS, type GameCommand, type GameState } from '../shared/game.ts';
import { BotChallengeStore, botChallengeMiddleware } from '../server/bot-challenge-store.ts';
import { challengeRequest, createChallengeDuel, queuedBotChallenges, retryBotChallengeSaves, saveBotChallenge } from '../src/bot-challenge-client.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { DUEL_BOT_CHARACTERS } from '../src/nagrand-bot.ts';

function seeded(seed: number) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 0x100000000);
}

function finish(challenge: BotChallenge, winner: ChallengeSeat | null) {
  const duel = challenge.next!;
  const state = createChallengeDuel(duel);
  assert.equal(arenaForState(state).id, duel.arena);
  assert.equal(state.players.P1.character, duel.human);
  assert.equal(state.players.P2.character, duel.bot);
  state.phase = 'finished';
  state.winner = winner;
  state.players.P1.hp = winner === 'P1' ? 4 : 0;
  state.players.P2.hp = winner === 'P2' ? 4 : 0;
  state.matchStartedAt = challenge.startedAt + 100 * duel.number;
  state.matchEndedAt = state.matchStartedAt + 99;
  assert.equal(challenge.record(duel, state), true);
  assert.equal(challenge.record(duel, state), false, 'Repeated result renders cannot record a duel twice.');
  return duel;
}

const initial = Date.UTC(2026, 11, 14);
for (let size = 1; size <= DUEL_BOT_CHARACTERS.length; size++) {
  for (let seed = 1; seed <= 10; seed++) {
    const roll = seeded(seed);
    const challenge = new BotChallenge(randomUUID(), 'Tester', DUEL_BOT_CHARACTERS.slice(0, size), initial, seeded(seed));
    for (let duel = 0; challenge.next; duel++) {
      assert.ok(duel < 2 * size - 1);
      finish(challenge, roll() < 0.5 ? 'P1' : 'P2');
    }
    const completed = BotChallengeRecordSchema.parse(challenge.completed());
    for (let first = 0; first < completed.matches.length; first += 3) {
      const batch = completed.matches.slice(first, first + 3).map(match => match.arena);
      assert.equal(new Set(batch).size, batch.length, 'An arena is used only once in each shuffled group.');
    }
  }
}

let run = new BotChallenge(randomUUID(), 'Evening tester', DUEL_BOT_CHARACTERS, initial, seeded(27));
for (let battle = 0; battle < DUEL_BOT_CHARACTERS.length; battle++) finish(run, battle === 0 ? 'P2' : 'P1');
assert.equal(run.survivors.P1.length, DUEL_BOT_CHARACTERS.length - 1);
assert.equal(run.survivors.P2.length, 1);
const singleBot = run.survivors.P2[0];
const playedArenas = run.matches.map(match => match.arena).concat(run.next!.arena);
const lastBatch = playedArenas.slice(Math.floor(run.matches.length / BOT_CHALLENGE_ARENAS.length) * BOT_CHALLENGE_ARENAS.length);
assert.equal(new Set(lastBatch).size, lastBatch.length);
const rested = new Set(run.survivors.P1);
const drawn = finish(run, null);
assert.equal(run.next?.human, drawn.human);
assert.equal(run.next?.bot, drawn.bot);
assert.equal(run.next?.round, drawn.round);
for (let round = 2; round <= DUEL_BOT_CHARACTERS.length; round++) {
  const duel = run.next!;
  assert.equal(duel.round, round);
  assert.equal(duel.bot, singleBot);
  assert.ok(rested.delete(duel.human), 'Priority goes to the seeded characters who sat out.');
  finish(run, 'P2');
}
const elimination = BotChallengeRecordSchema.parse(run.completed());
assert.equal(elimination.winner, 'P2');
assert.equal(elimination.matches.filter(match => match.winner === null).length, 1);
assert.equal(rested.size, 0);

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}
const cardsRun = new BotChallenge(randomUUID(), 'Morning tester', ['shinobi'], initial, seeded(31));
const match = cardsRun.next!;
let board = createChallengeDuel(match);
while (board.phase === 'choosing-focus' || board.phase === 'choosing-focus-card') {
  const playerId = board.activePlayerId;
  const card = STARTING_DECKS.shinobi.attackFocus[0];
  assert.ok(card);
  board = step(board, { type: 'choose-focus-card', playerId, cardId: card });
}
const focus = board.players.P1.deck.find(card => card.instanceId === board.players.P1.challengeCards?.focusInstanceId)!;
assert.ok(focus);
assert.equal(board.players.P1.challengeCards?.totals[focus.cardId]?.focusPicks, 1);
assert.equal(observeMerylinMatch(board).state.players.P1.challengeCards, undefined);

const cardSetup = (source: GameState): GameState => {
  const state = structuredClone(source);
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', roundFirstPlayerId: 'P1', objects: [], elevations: {}, turn: 1 });
  Object.assign(state.players.P1, { position: { x: 3, y: 3 }, freeMoveUsed: true, actionsRemaining: 2, movementRemaining: 2 });
  Object.assign(state.players.P2, { position: { x: 4, y: 3 } });
  return state;
};
board = cardSetup(board);
board.players.P1.deck = board.players.P1.deck.filter(card => card.instanceId !== focus.instanceId);
board.players.P1.hand = [focus, { instanceId: 'same-card', cardId: focus.cardId }];
board.players.P2.hand = [{ instanceId: 'block', cardId: 'defend-1' }];
let combat = step(board, { type: 'attack', cardInstanceId: 'same-card', targetId: 'P2', playerId: 'P1' });
assert.equal(combat.players.P1.challengeCards?.totals[focus.cardId]?.used, 1);
assert.equal(combat.players.P1.challengeCards?.totals[focus.cardId]?.focusUsed, 0, 'An identical card does not mark the chosen Focus copy as used.');
combat = step(combat, { type: 'defend', cardInstanceId: 'block', playerId: 'P2' });
for (const playerId of ['P1', 'P2'] as const) if (combat.combatReveal) combat = step(combat, { type: 'ack-combat', playerId });
assert.equal(combat.players.P2.challengeCards?.totals['defend-1']?.used, 1);
assert.equal(combat.players.P2.challengeCards?.totals['defend-1']?.discarded, 0);
combat = cardSetup(combat);
combat.players.P1.hand = [focus];
combat = step(combat, { type: 'attack', cardInstanceId: focus.instanceId, targetId: 'P2', playerId: 'P1' });
assert.deepEqual(combat.players.P1.challengeCards?.totals[focus.cardId], { used: 2, discarded: 0, focusPicks: 1, focusUsed: 1 });
combat = step(combat, { type: 'pass-defense', playerId: 'P2' });
for (const playerId of ['P1', 'P2'] as const) if (combat.combatReveal) combat = step(combat, { type: 'ack-combat', playerId });

let stacked = cardSetup(combat);
(stacked as GameState & { simultaneousCombatStack: boolean }).simultaneousCombatStack = true;
stacked.players.P1.hand = [{ instanceId: 'strike', cardId: 'attack-3' }, { instanceId: 'boost', cardId: 'vicious-mockery' }];
stacked.players.P2.hand = [{ instanceId: 'guard', cardId: 'defend-1' }];
stacked = step(stacked, { type: 'attack', cardInstanceId: 'strike', targetId: 'P2', playerId: 'P1' });
stacked = step(stacked, { type: 'defend', cardInstanceId: 'guard', playerId: 'P2' });
stacked = step(stacked, { type: 'combat-stack-choice', cardInstanceId: 'boost', playerId: 'P1' });
for (const playerId of ['P1', 'P2'] as const) if (stacked.combatReveal) stacked = step(stacked, { type: 'ack-combat', playerId });
assert.equal(stacked.players.P1.challengeCards?.totals['vicious-mockery']?.used, 1);
assert.equal(stacked.players.P2.challengeCards?.totals['defend-1']?.used, 2);

let paid = cardSetup(combat);
paid.objects = [{ id: 'target-box', name: 'Box', kind: 'wooden-box', position: { x: 3, y: 4 }, hp: 2 }];
paid.players.P1.hand = [{ instanceId: 'exhaust', cardId: 'exhaust' }, { instanceId: 'portal', cardId: 'portal' },
  { instanceId: 'sweet', cardId: 'sweet-potato' }, { instanceId: 'force', cardId: 'force-throw' }];
paid = step(paid, { type: 'dash', playerId: 'P1' });
paid = step(paid, { type: 'discard-card', cardInstanceId: 'exhaust', playerId: 'P1' });
assert.equal(paid.players.P1.challengeCards?.totals.exhaust?.discarded, 1);
paid = step(paid, { type: 'cancel-dash', playerId: 'P1' });
assert.equal(paid.players.P1.challengeCards?.totals.exhaust?.discarded, 0);
for (const [id, play] of [
  ['portal', { type: 'play-free-action', cardInstanceId: 'portal', playerId: 'P1' }],
  ['force-throw', { type: 'play-perk', cardInstanceId: 'force', destination: 'echo', playerId: 'P1' }],
] as const) {
  paid = step(paid, play);
  assert.equal(paid.players.P1.challengeCards?.totals[id]?.used, 1);
  paid = step(paid, { type: 'cancel-targeting', playerId: 'P1' });
  assert.equal(paid.players.P1.challengeCards?.totals[id]?.used ?? 0, 0);
}
paid = step(paid, { type: 'play-perk', cardInstanceId: 'sweet', playerId: 'P1', destination: 'direct' });
paid = step(paid, { type: 'sweet-potato-choice', playerId: 'P1', choice: 'cancel' });
assert.equal(paid.players.P1.challengeCards?.totals['sweet-potato']?.used ?? 0, 0);
paid = step(paid, { type: 'guard', playerId: 'P1' });
paid = step(paid, { type: 'discard-card', cardInstanceId: 'exhaust', playerId: 'P1' });
assert.equal(paid.players.P1.challengeCards?.totals.exhaust?.discarded, 1);
assert.equal(paid.players.P1.challengeCards?.totals.exhaust?.used, 0);

paid.phase = 'finished'; paid.winner = 'P1'; paid.players.P2.hp = 0;
paid.matchStartedAt = initial; paid.matchEndedAt = initial + 1200;
assert.ok(cardsRun.record(match, paid));
const recorded = BotChallengeRecordSchema.parse(cardsRun.completed());
const stats = challengeReport([elimination, recorded], { tester: 'Morning tester', character: 'shinobi', bot: 'shinobi' });
assert.equal(stats.challenges, 1);
assert.equal(stats.duels, 1);
assert.deepEqual(stats.aggregates.map(row => [row.character, row.seat, row.wins]), [['shinobi', 'P1', 1], ['shinobi', 'P2', 0]]);
assert.equal(stats.matchups[0].games, 1, 'A mirrored duel is counted once.');
assert.equal(stats.cards.find(row => row.seat === 'P1' && row.card === focus.cardId)?.focusUsed, 1);
assert.equal(stats.cards.find(row => row.seat === 'P2' && row.card === 'defend-1')?.used, 1);

const loganChallenge = new BotChallenge(randomUUID(), 'Logan tester', ['magician'], initial, seeded(41));
finish(loganChallenge, 'P2');
loganChallenge.matches[0].stats.P1.cards['mana-shield'] = { used: 2, discarded: 0, focusPicks: 0, focusUsed: 0 };
loganChallenge.matches[0].stats.P2.cards['arcane-bolt'] = { used: 4, discarded: 1, focusPicks: 0, focusUsed: 0 };
const loganRecord = BotChallengeRecordSchema.parse(loganChallenge.completed());

// This challenge is cross-paired, so human Shinobi's extra uses come against Orkk.
const mixedChallenge = new BotChallenge(randomUUID(), 'Mixed tester', ['shinobi', 'orkk'], initial, (() => {
  const seeds = [0.1, 0.9];
  return () => seeds.shift() ?? 0.5;
})());
finish(mixedChallenge, 'P1');
finish(mixedChallenge, 'P1');
const humanShinobi = mixedChallenge.matches.find(match => match.human === 'shinobi')!;
assert.equal(humanShinobi.bot, 'orkk');
humanShinobi.stats.P1.cards[focus.cardId] = { used: 3, discarded: 2, focusPicks: 0, focusUsed: 0 };
const mixedRecord = BotChallengeRecordSchema.parse(mixedChallenge.completed());

const cardFixtures = [recorded, loganRecord, mixedRecord];
const unfiltered = challengeReport(cardFixtures);
assert.equal(unfiltered.cardChallenges, 3);
assert.equal(unfiltered.cardDuels, 4);
assert.ok(unfiltered.cards.some(row => row.seat === 'P2' && row.character === 'shinobi'));
const humanOnly = challengeReport(cardFixtures, { character: 'shinobi' });
assert.ok(humanOnly.cards.every(row => row.seat === 'P1' && row.character === 'shinobi'));
assert.equal(humanOnly.cards.find(row => row.card === focus.cardId)?.used, 5);
const botOnly = challengeReport(cardFixtures, { bot: 'magician' });
assert.deepEqual(botOnly.cards.map(row => [row.seat, row.character, row.card, row.used]), [['P2', 'magician', 'arcane-bolt', 4]]);
const independent = challengeReport(cardFixtures, { character: 'shinobi', bot: 'magician' });
assert.equal(independent.duels, 0, 'Overview and Matchups still require the selected pairing.');
assert.equal(independent.cardDuels, 3, 'Card usage includes both roles across their own duels.');
assert.equal(independent.cardChallenges, 3);
assert.deepEqual(independent.cards, [...humanOnly.cards, ...botOnly.cards].sort((a, b) =>
  b.used - a.used || b.focusPicks - a.focusPicks || b.discarded - a.discarded));
assert.equal(challengeReport(cardFixtures, { character: 'shinobi', bot: 'magician', tester: 'Morning tester' }).cardDuels, 1);
assert.equal(stats.cardDuels, 1, 'An actual mirror matchup contributes one duel to the Card usage count.');

const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const fakeStorage = Object.create(null) as Record<string, string>;
Object.defineProperties(fakeStorage, {
  getItem: { value: (key: string) => fakeStorage[key] ?? null },
  setItem: { value: (key: string, value: string) => { fakeStorage[key] = value; } },
  removeItem: { value: (key: string) => { delete fakeStorage[key]; } },
});
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: fakeStorage });
const realFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => new Response('<!doctype html><title>Gridfall</title>', {
    status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
  await assert.rejects(challengeRequest('/report'), /statistics API is unavailable/);
  assert.equal(await saveBotChallenge(recorded), false);
  assert.deepEqual(queuedBotChallenges(), [recorded]);
  assert.equal(challengeReport(queuedBotChallenges()).duels, 1, 'The first duel is available to display while the API is offline.');
  globalThis.fetch = async (input, options) => {
    assert.equal(input, BOT_CHALLENGE_ENDPOINT);
    assert.deepEqual(JSON.parse(String(options?.body)), recorded);
    return Response.json({ id: recorded.id, outcome: 'saved' }, { status: 201 });
  };
  await retryBotChallengeSaves();
  assert.deepEqual(queuedBotChallenges(), [], 'Only a confirmed API receipt clears the browser copy.');
} finally {
  globalThis.fetch = realFetch;
  if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
  else Reflect.deleteProperty(globalThis, 'localStorage');
}

const database = new BotChallengeStore(':memory:');
const middleware = botChallengeMiddleware(database);
const server = createServer((req, res) => void middleware(req, res, () => res.writeHead(404).end()));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = 'http://127.0.0.1:' + address.port;
  const testerOne = 'a'.repeat(64), testerTwo = 'b'.repeat(64);
  const request = (method: string, suffix: string, token: string, record?: BotChallengeRecord, crossOrigin = false) => fetch(origin + BOT_CHALLENGE_ENDPOINT + suffix, {
    method, headers: { Origin: crossOrigin ? 'https://elsewhere.example' : origin, 'X-Gridfall-Challenge-Owner': token,
      'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.1' },
    body: record ? JSON.stringify(record) : undefined,
  });
  assert.equal((await request('POST', '', testerOne, recorded, true)).status, 403);
  assert.equal((await request('POST', '', testerOne, recorded)).status, 201);
  assert.equal((await request('POST', '', testerOne, recorded)).status, 200);
  assert.equal((await request('POST', '', testerTwo, recorded)).status, 409);
  assert.equal((await request('POST', '', testerTwo, elimination)).status, 201);
  const combined = await (await request('GET', '/report', testerTwo)).json();
  assert.equal(combined.challenges, 2);
  assert.deepEqual(combined.testers, ['Evening tester', 'Morning tester']);
  const filtered = await (await request('GET', '/completed?tester=Morning%20tester', testerTwo)).json();
  assert.equal(filtered.total, 1);
  assert.equal(filtered.entries[0].canDelete, false);
  assert.equal(filtered.entries[0].record.matches[0].stats, undefined);
  assert.equal((await request('GET', '/' + recorded.id, testerTwo)).status, 200);
  assert.equal((await request('DELETE', '/' + recorded.id, testerTwo)).status, 403);
  assert.equal((await request('DELETE', '/' + recorded.id, testerOne)).status, 200);
  assert.equal((await request('GET', '/' + recorded.id, testerOne)).status, 404);
  const retry = await (await request('POST', '', testerOne, recorded)).json();
  assert.equal(retry.outcome, 'deleted', 'A delayed retry cannot restore a deleted record.');
  assert.equal((await (await request('GET', '/report', testerOne)).json()).challenges, 1);
  assert.equal((await request('POST', '', testerTwo, loganRecord)).status, 201);
  const cardReport = await (await request('GET', '/report?character=shinobi&bot=magician&tester=Logan%20tester', testerOne)).json();
  assert.equal(cardReport.duels, 0);
  assert.equal(cardReport.cardDuels, 1);
  assert.deepEqual(cardReport.cards.map((row: { seat: string; card: string }) => [row.seat, row.card]), [['P2', 'arcane-bolt']]);
} finally { server.close(); await once(server, 'close'); }

console.log('Bot Challenge checks passed: roster sizes, queued survivors, draw retries, arena batches, Focus and discard accounting, browser recovery after an HTML response, independent card filters, shared reports, and deletion.');
