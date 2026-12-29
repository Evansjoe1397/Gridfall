import assert from 'node:assert/strict';
import { applyCommand, createLordaeronMultiplayerState, createMultiplayerState,
  type GameStateWithQuestPhases, type PlayerId } from '../shared/game.ts';
import { onlineView, publicBattleLog } from '../server/online-view.ts';
import { OnlineSnapshots } from '../src/network/online-snapshots.ts';

// Reuse exactly the same inputs on both paths. No sockets, trace contents or
// hidden card identifiers are emitted. This is JSON cost, not WebSocket bytes.
function fixture(ffa: boolean, late: boolean) {
  const characters = { P1: 'shinobi', P2: 'merylin', P3: 'orkk' } as const;
  const game: GameStateWithQuestPhases = ffa ? createLordaeronMultiplayerState(characters) : createMultiplayerState(characters);
  delete game.openingSetup;
  delete game.lordaeronPlacement;
  game.activePlayerId = 'P1';
  game.phase = 'active';
  game.turn = late ? 31 : 1;
  game.matchStartedAt = 1700000000000;
  for (const player of Object.values(game.players)) {
    player.hand = Array.from({ length: 4 }, (_, i) => ({ instanceId: player.id + '-h-' + i, cardId: 'attack-2' }));
    player.deck = Array.from({ length: 8 }, (_, i) => ({ instanceId: player.id + '-d-' + i, cardId: 'defend-1' }));
  }
  if (late) {
    game.log = Array.from({ length: 600 }, (_, i) => `Round ${Math.ceil((600 - i) / 20)}. A player used a movement action and drew one card.`);
    Object.assign(game, { damageLog: Array.from({ length: 60 }, (_, i) => ({
      eventType: 'damage', turn: Math.ceil((60 - i) / 2), targetId: 'P1', sourceId: 'P2', sourceKind: 'attack',
      amount: 1, hpAfter: 10, collision: false,
    })) });
    game.perkUndo = { playerId: 'P1', stateJson: JSON.stringify(game) };
  }
  const result = applyCommand(game, { type: 'free-move', playerId: 'P1' });
  assert.ok(result.ok, result.ok ? '' : result.error);
  return { game, next: result.state, seats: Object.values(game.players).map(p => p.id) };
}

function measure({ game, next, seats }: ReturnType<typeof fixture>, personal: boolean) {
  function messages(state: typeof next, seat: PlayerId, revision: number, log?: string[]) {
    const packets: unknown[] = [];
    if (revision === 1) packets.push(['character-activity', { playerId: 'P1' }]);
    packets.push(['debug-meta', { recordingId: '0'.repeat(36), revision, event: 100, elapsedMs: 5000 }]);
    packets.push(['state', personal ? onlineView(state, seat, log) : state]);
    return packets;
  }
  const bytes = (packets: unknown[]) => packets.reduce<number>((n, packet) => n + Buffer.byteLength(JSON.stringify(packet)), 0);
  const initial = bytes(messages(game, 'P1', 0));
  const previous = personal ? onlineView(game) : undefined;
  const prepare: number[] = [];
  const serialize: number[] = [];
  let total = 0;
  for (let i = -20; i < 100; i++) {
    const t = performance.now();
    const log = personal ? publicBattleLog(next, previous, [{ kind: 'action', playerId: 'P1', name: 'Free Move + Draw' }]) : undefined;
    const packets = seats.flatMap(seat => messages(next, seat, 1, log));
    const p = performance.now();
    total = bytes(packets);
    const e = performance.now();
    if (i >= 0) { prepare.push(p - t); serialize.push(e - p); }
  }
  const median = (samples: number[]) => +samples.sort((a, b) => a - b)[50].toFixed(3);
  const snapshots = new OnlineSnapshots();
  snapshots.revision = 1;
  assert.ok(snapshots.acceptState());
  const repeats = [1, 2].filter(() => !personal || snapshots.acceptState()).length;
  return { initial, commandBytes: total, prepareMs: median(prepare), serializeMs: median(serialize),
    repeatRenders: repeats };
}

const original = Math.random;
try {
  let seed = 37;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (const name of ['duel', 'ffa', 'late']) {
    const data = fixture(name === 'ffa', name === 'late');
    const before = measure(data, false);
    const after = measure(data, true);
    assert.equal(after.repeatRenders, 0);
    if (name === 'late') assert.ok(after.commandBytes < before.commandBytes);
    console.log(name, JSON.stringify({ before, after }));
  }
} finally { Math.random = original; }
