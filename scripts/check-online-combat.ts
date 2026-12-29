import assert from 'node:assert/strict';
import { OnlineSnapshots } from '../src/network/online-snapshots.ts';
import { Client, type Room } from '@colyseus/sdk';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { GridfallRoom } from '../server/duel-room.ts';
import type { OnlineView } from '../shared/online-view.ts';
import type { MatchRecord } from '../shared/match-history.ts';
import { createHotseatTestState, type GameState, type PlayerId } from '../shared/game.ts';

function combat(automatic = false) {
  const game = createHotseatTestState(true, 'shinobi', 3, 'merylin');
  game.phase = 'active';
  game.objects = [];
  game.elevations = {};
  Object.assign(game, { simultaneousCombatStack: true });
  for (const player of Object.values(game.players)) {
    player.hand = []; player.discard = []; player.deck = [];
    player.position = { x: 7, y: 6 };
  }
  game.players.P1.position = { x: 2, y: 2 };
  game.players.P2.position = { x: 3, y: 2 };
  game.players.P1.hand = [{ instanceId: 'attack', cardId: 'attack-3' }, { instanceId: 'extra-one', cardId: 'vicious-mockery' }];
  game.players.P2.hand = [{ instanceId: 'defend', cardId: 'defend-1' }];
  if (!automatic) game.players.P2.hand.push({ instanceId: 'extra-two', cardId: 'vicious-mockery' });
  return game;
}

let adapter: FixtureRoom;
const results: MatchRecord[] = [];
class FixtureRoom extends GridfallRoom {
  protected identity = { commit: null, dirty: null };
  protected historyOutbox = { hostId: 'test', enqueue(record: MatchRecord) { results.push(record); }, async flush() {} };
  onCreate(options: Parameters<GridfallRoom['onCreate']>[0]) { super.onCreate(options); adapter = this; }
  seed(state: GameState) { this.session.start(state); this.broadcastState(); }
  finish(winner: PlayerId | null = 'P1') {
    const game = this.session.game!;
    game.phase = 'finished'; game.winner = winner; game.matchEndedAt = Date.now();
    this.broadcastState();
  }
}

const transport = new WebSocketTransport();
const server = new Server({ transport, gracefullyShutdown: false, greet: false });
server.define('duel', FixtureRoom);
const rooms: Room[] = [];
async function until(test: () => boolean, reason: string) {
  const deadline = Date.now() + 4000;
  while (!test()) {
    if (Date.now() > deadline) throw Error(reason);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}
function watch(room: Room) {
  rooms.push(room);
  const messages: { type: string; data: unknown }[] = [];
  const snapshots = new OnlineSnapshots();
  const peer = { room, messages, seat: '' as string, state: undefined as OnlineView | undefined, revision: 0,
    get submitted() { return snapshots.submitted; }, rendered: 0, errors: [] as string[], loading: true,
    submit(...cardInstanceIds: string[]) { room.send('command', { type: 'combat-stack-submit', cardInstanceIds }); } };
  room.onMessage('*', (type, data) => {
    messages.push({ type: String(type), data });
    if (type === 'seat') peer.seat = data;
    if (type === 'state' && snapshots.acceptState()) {
      snapshots.display(peer.revision);
      peer.state = data;
      peer.rendered++;
    }
    if (type === 'debug-meta') snapshots.revision = peer.revision = data.revision;
    if (type === 'combat-stack-status') {
      snapshots.update(data);
    }
    if (type === 'error') peer.errors.push(data);
    if (type === 'match-loading') {
      peer.loading = data.pendingSeats.length > 0;
      if (data.pendingSeats.includes(peer.seat)) room.send('assets-ready', { token: data.token });
    }
  });
  room.send('ready');
  return peer;
}
try {
  await server.listen(0, '127.0.0.1');
  const address = transport.server!.address();
  assert.ok(address && typeof address !== 'string');
  const sdk = new Client('ws://127.0.0.1:' + address.port);
  let one = watch(await sdk.create('duel', { format: 'ffa' }));
  let two = watch(await sdk.joinById(one.room.roomId));
  let observer = watch(await sdk.joinById(one.room.roomId));
  await until(() => observer.seat === 'P3', 'Missing third seat');
  async function enter(automatic = false, might = false) {
    const revision = observer.revision;
    const state = combat(automatic);
    if (might) {
      state.players.P1.character = 'wreckna';
      state.players.P1.movementRemaining = 2;
      state.objects.push({ id: 'might', kind: 'tomb', name: 'Might', hp: 3, maxHp: 3,
        phylacteryOwnerId: 'P1', phylacteryType: 'might', position: { x: 5, y: 5 } });
    }
    adapter.seed(state);
    await until(() => observer.revision > revision && !observer.loading && observer.state?.phase === 'active', 'Seed failed');
    one.room.send('command', { type: 'attack', playerId: 'P1', targetId: 'P2', cardInstanceId: 'attack' });
    await until(() => two.state?.phase === 'defending', 'Attack failed ' + one.errors);
    assert.equal(two.state!.pendingAttack, null);
    assert.equal(two.state!.online.concealedAttack?.defenderId, 'P2');
    assert.doesNotMatch(two.state!.log.join(' '), /ATT\)|attack-3/i);
    assert.ok(!two.state!.players.P1.discard.some(card => card.cardId === 'attack-3'));
    two.room.send('command', { type: 'defend', playerId: 'P2', cardInstanceId: 'defend' });
    await until(() => [one, two, observer].every(peer => peer.state?.phase === 'choosing-combat-stack'), 'Defense failed ' + two.errors);
    assert.ok(observer.state!.log.some(line => line.includes('ATT)') && line.includes('DEF)')));
  }
  async function restore(peer: ReturnType<typeof watch>) {
    const token = peer.room.reconnectionToken;
    peer.room.reconnection.enabled = false;
    await peer.room.leave(false);
    const next = watch(await sdk.reconnect(token));
    await until(() => next.state?.phase === 'choosing-combat-stack', 'Missing snapshot');
    assert.equal(next.seat, peer.seat);
    assert.equal(next.revision, peer.revision);
    return next;
  }
  await enter();
  observer.submit();
  await until(() => observer.errors.length > 0, 'Spectator submitted');
  for (const malformed of [
    { type: 'combat-stack-submit', cardInstanceIds: [1] },
    { type: 'combat-stack-submit', cardInstanceIds: ['one', 'two'] },
    { type: 'combat-stack-choice', playerId: 'P1', cardInstanceId: null },
    { type: 'finish-fyrebanks-dash', playerId: 'P1' },
    { type: 'wreckna-might-choice', playerId: 'P2', use: false },
  ]) one.room.send('command', malformed);
  await until(() => one.errors.length === 5, 'Invalid command accepted');
  assert.deepEqual(one.submitted, []);
  one.submit('extra-one', 'extra-one');
  await until(() => two.submitted.includes('P1'), 'Private submission missed');
  one = await restore(one);
  assert.deepEqual(one.submitted, ['P1'], 'Returning submitter must stay locked');
  two = await restore(two);
  assert.deepEqual(two.submitted, ['P1'], 'Returning opponent must see the lock');
  assert.ok(!JSON.stringify(two.messages).includes('extra-one'));
  assert.ok(!JSON.stringify(observer.messages).includes('extra-one'));
  assert.ok(!JSON.stringify(observer.messages).includes('extra-two'));
  const revision = one.revision;
  const receivedByObserver = observer.messages.length;
  const receivedByOne = one.messages.filter(m => m.type === 'state').length;
  one.room.send('ready');
  one.room.send('ready');
  await until(() => one.messages.filter(m => m.type === 'state').length >= receivedByOne + 2, 'Missing repeated snapshots');
  assert.equal(observer.messages.length, receivedByObserver, 'Snapshots must not broadcast to opponents');
  one.submit();
  await until(() => one.errors.length > 0, 'Duplicate was accepted');
  assert.equal(one.revision, revision);
  assert.equal(one.rendered, 1, 'Repeated ready must not replay state');
  console.log('Two duplicate ready requests:', one.revision - revision, 'new revisions,', observer.messages.length - receivedByObserver, 'extra opponent messages,', one.rendered - 1, 'duplicate UI state applications.');
  assert.ok(!one.messages.some(m => m.type === 'character-activity'), 'Recovery cannot replay animations');
  assert.deepEqual(one.submitted, ['P1']);
  two.submit();
  await until(() => observer.state?.phase !== 'choosing-combat-stack', 'Resolution stalled');
  assert.equal(observer.revision, revision + 1);
  assert.deepEqual(observer.state?.combatReveal?.combatStackApplied?.P1, ['vicious-mockery']);
  await enter();
  assert.deepEqual(observer.submitted, []);
  one.submit();
  await until(() => two.submitted.includes('P1'), 'None must lock');
  one = await restore(one);
  assert.deepEqual(one.submitted, ['P1']);
  two.submit('unavailable-secret');
  await until(() => one.errors.length > 0, 'Missing failure notice');
  assert.deepEqual(one.submitted, [], 'Failed combat must unlock both manual choices');
  assert.ok(!JSON.stringify(one.messages).includes('unavailable-secret'));
  one.submit();
  two.submit();
  await until(() => observer.state?.phase !== 'choosing-combat-stack', 'Retry stalled');
  await enter(true);
  assert.deepEqual(observer.submitted, ['P2']);
  assert.deepEqual(observer.messages.filter(m => ['debug-meta', 'combat-stack-status', 'state'].includes(m.type)).slice(-3).map(m => m.type),
    ['debug-meta', 'combat-stack-status', 'state']);
  one.submit('invalid');
  await until(() => observer.errors.length >= 3, 'Expected automatic resolution error');
  assert.deepEqual(observer.submitted, ['P2'], 'Automatic choices must survive errors');
  one.submit();
  await until(() => observer.state?.phase !== 'choosing-combat-stack', 'Automatic retry stalled');
  await enter(false, true);
  assert.ok(one.state?.online.might && !two.state?.online.might);
  const base = two.state!.combatReveal!.attackTotal;
  const movement = two.state!.players.P1.movementRemaining;
  one.room.send('command', { type: 'wreckna-might-choice', playerId: 'P1', use: true });
  await until(() => two.submitted.includes('P1'), 'Might was not locked');
  two = await restore(two);
  assert.equal(two.state!.combatReveal!.attackTotal, base, 'Might must stay private before resolution');
  assert.equal(two.state!.players.P1.movementRemaining, movement);
  two.submit();
  await until(() => two.state?.phase !== 'choosing-combat-stack', 'Might resolution stalled');
  assert.equal(two.state!.combatReveal!.attackTotal, base + 1);
  assert.equal(two.state!.players.P1.movementRemaining, movement - 1);
  for (const peer of [one, two, observer]) {
    for (const { type, data } of peer.messages) {
      if (type === 'combat-stack-status') assert.deepEqual(Object.keys(data as object).sort(), ['revision', 'submittedPlayerIds']);
    }
  }
  const secret = combat();
  for (const player of Object.values(secret.players)) {
    player.hand.push({ instanceId: 'secret-hand-' + player.id, cardId: 'attack-2' });
    player.deck = [{ instanceId: 'secret-deck-' + player.id, cardId: 'shizzle' },
      { instanceId: 'secret-top-' + player.id, cardId: 'attack-2' }];
    player.knownTopCardId = 'attack-2';
  }
  secret.players.P1.hand.push({ instanceId: 'private-grant', cardId: 'blink', revealedToPlayerIds: ['P2'] });
  secret.players.P2.hand.push({ instanceId: 'public-card', cardId: 'exhaust', revealedToOpponent: true });
  secret.log = ['never-send-log'];
  secret.perkUndo = { playerId: 'P1', stateJson: 'never-send-undo' };
  Object.assign(secret, { privateNotice: { playerId: 'P3', message: 'private-P3' },
    combatStackSelections: { P1: ['never-send-lock'] }, unknownFutureFeature: { card: 'never-send-future' } });
  const peers = () => [one, two, observer];
  const assertViews = () => {
    for (const [i, peer] of peers().entries()) {
      const text = JSON.stringify(peer.messages);
      for (const id of ['P1', 'P2', 'P3']) {
        for (const kind of ['hand', 'deck', 'top']) assert.equal(text.includes('secret-' + kind + '-' + id), id === peer.seat, kind + ' visibility');
      }
      assert.ok(!text.includes('never-send-'));
      assert.equal(text.includes('private-P3'), i === 2);
      assert.equal(text.includes('private-grant'), i < 2);
      assert.ok(text.includes('public-card'));
      assert.equal(peer.state!.online.zones.P1!.hand, secret.players.P1.hand.length);
      assert.equal(peer.state!.online.zones.P2!.deck, 2);
      assert.equal(peer.state!.players.P1.knownTopCardId, i === 0 ? 'attack-2' : null);
    }
  };
  for (const peer of peers()) peer.messages.length = 0;
  adapter.seed(secret);
  await until(() => peers().every(p => !p.loading && !!p.state?.players.P1 && p.state.online.zones.P2?.deck === 2), 'Missing per-seat views');
  assertViews();
  for (const p of peers()) p.room.send('ready');
  await until(() => peers().every(p => p.messages.filter(m => m.type === 'state').length >= 3), 'Missing ready');
  assertViews();
  for (const p of peers()) {
    const token = p.room.reconnectionToken;
    p.room.reconnection.enabled = false;
    await p.room.leave(false);
    const restored = watch(await sdk.reconnect(token));
    await until(() => !!restored.state, 'Missing reconnect view');
    if (p === one) one = restored;
    else if (p === two) two = restored;
    else observer = restored;
  }
  assertViews();
  const before = observer.revision;
  const startTime = observer.state!.matchStartedAt;
  adapter.finish();
  await until(() => peers().every(p => p.state?.phase === 'finished'), 'No result');
  const replay = observer.messages.find(m => m.type === 'match-replay-ready')!.data as { id: string };
  assert.equal(results.length, 1);
  observer.room.send('ready');
  await until(() => observer.messages.filter(m => m.type === 'match-replay-ready').length >= 2, 'Missing replay on ready');
  assert.equal(observer.revision, before + 1);
  assert.equal(observer.state!.matchStartedAt, startTime);
  assert.equal(results.length, 1);
  const nextBattle = combat();
  adapter.seed(nextBattle);
  await until(() => peers().every(p => !p.loading && p.state?.phase === 'active'), 'Next battle failed');
  for (const peer of peers()) {
    peer.room.send('debug-export', { requestId: 'privacy' });
    peer.room.send('match-replay-request', replay.id);
  }
  for (const peer of peers()) {
    for (const type of ['debug-export-chunk', 'match-replay-chunk']) {
      const chunks = () => peer.messages.filter(m => m.type === type).map(m => m.data as { total: number; index: number; text?: string; data?: string });
      await until(() => chunks().length === chunks()[0]?.total, 'Incomplete ' + type);
      const text = chunks().sort((a, b) => a.index - b.index).map(c => c.text ?? c.data).join('');
      const leak = text.match(/secret-|never-send-|private-grant|private-P3|unavailable-secret|invalid-secret|extra-one|extra-two/);
      if (leak) throw Error(type + ' exposed fixture marker near ' + text.slice(leak.index! - 65, leak.index! + 42));
      if (type === 'debug-export-chunk') assert.ok(text.includes('server.current'));
      else assert.equal(JSON.parse(text).summary.id, replay.id);
    }
  }
  assert.equal(results.length, 1);

  const host = watch(await sdk.create('duel', { format: 'bo3', seriesMode: 'duel' }));
  const guest = watch(await sdk.joinById(host.room.roomId));
  await until(() => guest.seat === 'P2', 'Missing BO3 guest');
  host.room.send('select-character', 'shinobi');
  guest.room.send('select-character', 'orkk');
  await until(() => !host.loading && !!host.state?.series, 'BO3 failed to start');
  const seriesStart = host.state!.series!.startedAt;
  adapter.finish(null);
  await until(() => guest.state?.phase === 'finished', 'No BO3 draw');
  host.room.send('command', { type: 'ready-series-match', playerId: 'P1' });
  guest.room.send('command', { type: 'ready-series-match', playerId: 'P2' });
  await until(() => !guest.loading && guest.state?.phase !== 'finished', 'No BO3 rematch');
  assert.equal(results.length, 2, 'Readiness must not duplicate the drawn battle');
  adapter.finish();
  await until(() => guest.state?.phase === 'finished', 'No rematch result');
  assert.equal(results.length, 3, 'The rematch must have its own result despite its repeated match number');
  assert.notEqual(results[1].id, results[2].id);
  assert.equal(results[1].seriesId, results[2].seriesId);
  assert.deepEqual(results.slice(1).map(record => record.matchNumber), [1, 1]);
  assert.equal(guest.state!.series!.startedAt, seriesStart);
  console.log('Combat Stack recovery, FFA, private views, exports, completed replay, and distinct BO3 draw and rematch results passed.');
} finally {
  await Promise.allSettled(rooms.filter(room => room.connection.isOpen).map(room => room.leave()));
  await server.gracefullyShutdown(false);
}
