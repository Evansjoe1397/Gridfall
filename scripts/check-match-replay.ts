import assert from 'node:assert/strict';
import { Box3, PerspectiveCamera, Ray, Vector3 } from 'three';
import { applyCommand, createHotseatTestState, type GameCommand, type GameState } from '../shared/game.ts';
import { isMatchReplay, MatchReplayRecorder, REPLAY_CHUNK_CHARS, replayChunks, replayCues, ReplayChunkAssembler, ReplayCursor, type MatchReplay } from '../shared/match-replay.ts';
import { replayCameraPose } from '../src/replay-camera.ts';
import { layoutReplayLabels } from '../src/replay-label-layout.ts';

function fixture() {
  const state = createHotseatTestState(true, 'orkk', 2, 'shinobi');
  state.phase = 'active';
  state.activePlayerId = 'P1';
  state.objects = [{ id: 'crate', kind: 'wooden-box', name: 'Crate', position: { x: 3, y: 3 }, hp: 3, maxHp: 3 }];
  state.elevations = {};
  state.players.P1.position = { x: 1, y: 2 };
  state.players.P1.movementRemaining = 2;
  state.players.P1.rageStacks = 3;
  state.players.P1.hand = [{ cardId: 'knee-blast', instanceId: 'knee' }, { cardId: 'attack-2', instanceId: 'private-hand' }];
  state.players.P2.hp = 2;
  state.players.P2.position = { x: 3, y: 2 };
  state.players.P2.hand = [{ cardId: 'block', instanceId: 'block' }];
  state.players.P2.deck = [{ cardId: 'cut-them-legs', instanceId: 'private-deck' }];
  state.players.P2.knownTopCardId = 'cut-them-legs';
  state.players.P2.perkMode = { remaining: ['fyrestarter'], pendingChoices: 0 };
  return state;
}

let recording: MatchReplay | undefined;
let state = fixture();
let ids = 0;
const recorder = new MatchReplayRecorder('hotseat', () => `battle-${++ids}`);
function capture(cues?: ReturnType<typeof replayCues>) {
  recording = recorder.capture(state, cues) ?? recording;
}
function step(command: GameCommand) {
  const previous = state;
  const result = applyCommand(state, command);
  assert.ok(result.ok, !result.ok ? result.error : '');
  state = result.state;
  capture(replayCues(previous, command, state, {}));
}

capture();
step({ type: 'move', playerId: 'P1', to: { x: 2, y: 2 } });
step({ type: 'attack', playerId: 'P1', cardInstanceId: 'knee', targetId: 'P2' });
step({ type: 'defend', playerId: 'P2', cardInstanceId: 'block' });
const revealAt = state.combatReveal?.expiresAt;
assert.ok(state.combatReveal?.deferredAfterCombatState, 'Actual card choices create the finalized reveal');
const beforeImpact = state.players.P2.hp;
step({ type: 'ack-combat', playerId: 'P1', combatExpiresAt: revealAt });
assert.equal(recording, undefined, 'Playback cannot be fetched before combat finishes');
step({ type: 'ack-combat', playerId: 'P2', combatExpiresAt: revealAt });
assert.ok(recording);
const serialized = JSON.stringify(recording);
const replay: unknown = JSON.parse(serialized);
assert.ok(isMatchReplay(replay));
const largeReplay = { ...replay, frames: [...replay.frames, ...Array.from({ length: 100 }, () => replay.frames[0])] };
const packets = [...replayChunks(replay.summary.id, JSON.stringify(largeReplay))].reverse();
assert.ok(packets.length > 1);
const receiver = new ReplayChunkAssembler(replay.summary.id);
assert.equal(receiver.receive({ ...packets[0], id: 'old-battle' }), undefined);
assert.throws(() => receiver.receive({ ...packets[0], index: -1 }), /Invalid replay chunk/);
assert.equal(receiver.receive(packets[0]), undefined);
for (const packet of packets.slice(0, -1)) assert.equal(receiver.receive(packet), undefined);
assert.deepEqual(receiver.receive(packets[packets.length - 1]), largeReplay);
const boundary = ' '.repeat(REPLAY_CHUNK_CHARS - 1) + '🔥';
const transported = [...replayChunks(replay.summary.id, boundary)]
  .map(packet => Buffer.from(packet.data, 'utf8').toString('utf8')).join('');
assert.equal(transported, boundary);
assert.equal(replay.summary.winner, 'P1');
assert.ok(!/private-hand|private-deck|fyrestarter|deferredAfterCombatState/.test(serialized));
const cursor = new ReplayCursor(replay);
const copy = cursor.state;
copy.players.P1.hp = 0;
assert.ok(cursor.state.players.P1.hp > 0, 'Render-side mutations are isolated from the stored state');
const beats = [];
let stepResult;
while ((stepResult = cursor.next())) beats.push(stepResult);
const movement = beats.find(({ state }) => state.players.P1.visualMovement);
assert.deepEqual(movement?.state.players.P1.position, { x: 2, y: 2 });
const ready = beats.find(({ frame }) => frame.beat === 'combat-ready');
assert.deepEqual(ready?.frame.combat && [ready.frame.combat.attack, ready.frame.combat.defense], ['knee-blast', 'block']);
assert.equal(ready?.state.players.P2.hp, beforeImpact);
const impacts = beats.filter(({ frame }) => frame.beat === 'combat-impact');
assert.equal(impacts.length, 1);
assert.equal(impacts[0].state.players.P2.hp, 0);
assert.deepEqual(impacts[0].state.objectPushAnimations, state.objectPushAnimations);
assert.equal(cursor.state.phase, 'finished');
assert.equal(cursor.state.players.P2.hp, state.players.P2.hp);
assert.equal(recorder.capture(state), undefined, 'Finished broadcasts cannot publish duplicate replays');

state = fixture();
capture();
state.winner = null;
state.turn = 7;
state.phase = 'finished';
capture();
assert.equal(recording?.summary.id, 'battle-2');
assert.equal(recording?.summary.winner, null);
assert.equal(recording?.summary.rounds, 7);

const board = { position: new Vector3(0, 12, 14), target: new Vector3(0, 0, 0) };
const subjects = [new Vector3(-1.5, 0, 0), new Vector3(1.5, 0, 0)];
const blocker = new Box3(new Vector3(-3, 0, 1), new Vector3(3, 4, 2));
const line = (from: Vector3, to: Vector3) => {
  const hit = new Ray(from, to.clone().sub(from).normalize()).intersectBox(blocker, new Vector3());
  return hit && from.distanceTo(hit) < from.distanceTo(to);
};
const clear = replayCameraPose(board, subjects, [], 38, 1.4);
const obstructed = replayCameraPose(board, subjects, [blocker], 38, 1.4);
assert.ok(clear.position.distanceTo(clear.target) < board.position.distanceTo(board.target));
assert.ok(subjects.some(subject => line(clear.position, subject.clone().setY(1.4))));
assert.ok(subjects.every(subject => !line(obstructed.position, subject.clone().setY(1.4))));
assert.equal(replayCameraPose(board, subjects, [], 38, 1.4, true), board);
assert.deepEqual(replayCameraPose(board, subjects, [blocker], 38, .4).target, board.target);

// A fighter on high ground can be close to the top edge during the zoom.
const raisedSubjects = [new Vector3(-2, 1.35, -1), new Vector3(2, 0, 1)];
const shot = replayCameraPose(board, raisedSubjects, [], 38, 1.8);
const camera = new PerspectiveCamera(38, 1.8, 0.1, 100);
camera.position.copy(shot.position);
camera.lookAt(shot.target);
camera.updateMatrixWorld();
assert.ok(shot.position.distanceTo(shot.target) < board.position.distanceTo(board.target));
for (const subject of raisedSubjects) {
  const overhead = subject.clone().add(new Vector3(0, 2.6, 0)).project(camera);
  assert.ok(Math.abs(overhead.x) <= .78 + 1e-8 && overhead.y <= .60 + 1e-8);
}

function expectReadableLabels(labels: Parameters<typeof layoutReplayLabels>[0], width: number, height: number) {
  const placed = layoutReplayLabels(labels, width, height, 42).map(({ x, bottom }, i) => ({
    left: x - labels[i].width / 2, right: x + labels[i].width / 2, top: bottom - labels[i].height, bottom,
  }));
  for (const label of placed) {
    assert.ok(label.left >= 12 && label.right <= width - 12 && label.top >= 50 && label.bottom <= height - 12);
  }
  const [a, b] = placed;
  assert.ok(a.right + 8 <= b.left || b.right + 8 <= a.left || a.bottom + 8 <= b.top || b.bottom + 8 <= a.top);
}

expectReadableLabels([{ x: -85, bottom: -60, width: 250, height: 40 }, { x: 940, bottom: 550, width: 260, height: 42 }], 800, 500);
expectReadableLabels([{ x: 60, bottom: -30, width: 220, height: 40 }, { x: 95, bottom: -50, width: 260, height: 40 }], 800, 500);
expectReadableLabels([{ x: 220, bottom: -30, width: 240, height: 66 }, { x: 240, bottom: -50, width: 260, height: 52 }], 320, 360);

console.log('Match replay capture, combat release, privacy, transport, reset, camera and label layout checks passed.');
