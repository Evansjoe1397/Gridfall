import assert from 'node:assert/strict';
import { Lobby } from '../server/lobby.ts';
import { MatchSession } from '../server/match-session.ts';
import { createBestOfThreeState, createHotseatTestState } from '../shared/game.ts';

const lobby = new Lobby({ format: 'bo3', seriesMode: 'tournament' });
assert.equal(lobby.join('a'), 'P1');
assert.equal(lobby.join('b'), 'P2');
assert.equal(lobby.setPerkMode('P2', true), false);
assert.ok('error' in lobby.confirm('P1', ['orkk', 'orkk']));
lobby.confirm('P1', ['shinobi', 'magician']);
assert.equal(lobby.setPerkMode('P1', true), false);
lobby.leave('a');
assert.equal(lobby.snapshot().characters.P1, undefined);
assert.equal(lobby.join('c'), 'P1');
lobby.confirm('P1', ['shinobi', 'magician']);
const battle = lobby.confirm('P2', ['merylin', 'orkk']);
assert.ok('game' in battle && battle.game);
lobby.leave('c');
assert.equal(lobby.join('d'), 'P1');
assert.equal(lobby.snapshot().characters.P1, 'shinobi');
assert.ok('error' in lobby.confirm('P1', ['merylin', 'orkk']));

const session = new MatchSession();
for (const perk of ['force-pull', 'force-throw'] as const) {
  const game = createHotseatTestState(true, 'shinobi', 2, 'orkk');
  game.phase = 'active';
  game.players.P1.hand = [{ instanceId: 'force', cardId: perk }];
  game.players.P1.position = { x: 2, y: 2 };
  game.players.P2.position = { x: 3, y: 2 };
  session.start(game);
  const result = session.execute('P1', { type: 'play-perk', playerId: 'P1', cardInstanceId: 'force', destination: 'echo' });
  assert.ok(result.ok, result.ok ? '' : result.error);
  assert.equal(result.events[0][0], 'character-activity');
  const force = result.events.find(([type]) => type === 'force-power-action');
  assert.ok(force);
  assert.deepEqual(result.cues.find(cue => cue.kind === 'force')?.event, force[1]);
  assert.equal(result.events.at(-1)?.[0], 'force-power-action');
}

const seats = ['P1', 'P2'] as const;
const game = createBestOfThreeState('duel', { P1: ['orkk', 'orkk'], P2: ['shinobi', 'shinobi'] });
game.phase = 'finished';
game.winner = null;
session.start(game);
assert.ok(session.prepareLoading(seats));
assert.equal(session.prepareLoading(seats), false);
const token = session.loading.snapshot().token;
session.loading.acknowledge(token, 'P1');
assert.ok(session.loading.remove('P2'));
for (const playerId of seats) assert.ok(session.execute(playerId, { type: 'ready-series-match', playerId }).ok);
assert.equal(session.game?.series?.match, 1);
assert.ok(session.prepareLoading(seats), 'A drawn match needs a new loading token');
assert.deepEqual(session.loading.expire(token), []);
assert.ok(session.loading.blocked);
const stale = structuredClone(game);
stale.phase = 'finishing-fyrebanks-dash';
assert.equal(session.finishDash(stale), undefined);
console.log('Match session checks passed for seats, authority, replay/live Force cues, draw replay, loading and stale timers.');
