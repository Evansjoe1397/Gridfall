import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { Box3, PerspectiveCamera, Ray, Vector3 } from 'three';
import ts from 'typescript';
import { applyCommand, createHotseatTestState, type GameCommand, type GameState, type PlayerState } from '../shared/game.ts';
import { isMatchReplay, MatchReplayRecorder, REPLAY_CHUNK_CHARS, replayChunks, replayCues, ReplayChunkAssembler, ReplayCursor, type MatchReplay } from '../shared/match-replay.ts';
import { replayCameraPose } from '../src/replay-camera.ts';
import { layoutReplayLabels } from '../src/replay-label-layout.ts';
import { hudPortraitCondition, type renderHudPortrait } from '../src/hud-portraits.ts';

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

// The replay's portrait strip uses the recorded HP and waits for the shared impact cue.
assert.ok(ready);
let replayState = new ReplayCursor(replay).state;
let impactPending = false;
const playback = { finished: false };
const visiblePortraits = new Map<string, ReturnType<typeof hudPortraitCondition>>();
const portraitSeats = new Map<string, { identity: string; side: 'left' | 'right'; active: boolean }>();
const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const sourceFunctions = ['renderReplayPortraits', 'refreshCombatImpactUi'].map(name => {
  const fn = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn, name);
  return fn.getText(source);
}).join('\n');
const refresh = runInNewContext(`${ts.transpile(sourceFunctions, { target: ts.ScriptTarget.ES2022 })}\nrefreshCombatImpactUi`, {
  get gameState() { return replayState; },
  playback, isReplayViewer: true,
  updateCharacterHealthBars: () => {},
  renderFighterHud: () => { throw new Error('Replay attempted to render the live HUD'); },
  combatImpactUiDeferred: () => impactPending,
  byId: (id: string) => id,
  characterProfile: (character: string) => character, orkkLookFor: () => 'classic',
  playerUiColor: (id: string) => id,
  renderHudPortrait: (slot: string, player: PlayerState, { identity, side, active, updateHealth }: Parameters<typeof renderHudPortrait>[2]) => {
    portraitSeats.set(slot, { identity, side, active });
    if (!visiblePortraits.has(slot) || updateHealth) visiblePortraits.set(slot, hudPortraitCondition(player.character, player.hp, player.maxHp));
  },
});
refresh();
assert.equal(visiblePortraits.size, 2);
assert.deepEqual(portraitSeats.get('hudPortrait1'), { identity: 'P1:orkk', side: 'left', active: true });
assert.deepEqual(portraitSeats.get('hudPortrait2'), { identity: 'P2:shinobi', side: 'right', active: false });
assert.ok(visiblePortraits.get('hudPortrait2')!.critical > 0);
assert.equal(visiblePortraits.get('hudPortrait2')?.defeated, false);
impactPending = true;
replayState = ready.state;
refresh();
assert.equal(visiblePortraits.get('hudPortrait2')?.defeated, false, 'The reveal keeps the initial portrait condition.');
replayState = impacts[0].state;
refresh();
assert.equal(visiblePortraits.get('hudPortrait2')?.defeated, false, 'Pending impacts preserve the previous portrait condition.');
impactPending = false;
refresh();
assert.equal(visiblePortraits.get('hudPortrait2')?.defeated, true, 'The visual impact updates the portrait.');

replayState = createHotseatTestState(true, 'orkk', 3, 'merylin');
replayState.phase = 'active';
replayState.activePlayerId = 'P3';
replayState.players.P1.hp = 4;
refresh();
assert.equal(portraitSeats.get('hudPortrait1')?.identity, 'P1:orkk', 'The replay keeps each fighter in their original seat.');
assert.equal(portraitSeats.get('hudPortrait3')?.active, true);
assert.ok(visiblePortraits.get('hudPortrait1')!.critical > .9);
replayState.players.P1.hp = replayState.players.P1.maxHp;
refresh();
assert.equal(visiblePortraits.get('hudPortrait1')?.wear, 0, 'Healing clears the portrait damage.');

playback.finished = true;
impactPending = true;
replayState.players.P1.hp = 0;
refresh();
assert.equal(visiblePortraits.get('hudPortrait1')?.defeated, true, 'Playback ends with the recorded final portrait condition.');
assert.equal(portraitSeats.get('hudPortrait3')?.active, false);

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

function expectReadableLabels(labels: Parameters<typeof layoutReplayLabels>[0], width: number, height: number, headerBottom: number) {
  const placed = layoutReplayLabels(labels, width, height, headerBottom).map(({ x, bottom }, i) => ({
    left: x - labels[i].width / 2, right: x + labels[i].width / 2, top: bottom - labels[i].height, bottom,
  }));
  for (const label of placed) {
    assert.ok(label.left >= 12 && label.right <= width - 12 && label.top >= headerBottom + 8 && label.bottom <= height - 12);
  }
  const [a, b] = placed;
  assert.ok(a.right + 8 <= b.left || b.right + 8 <= a.left || a.bottom + 8 <= b.top || b.bottom + 8 <= a.top);
}

expectReadableLabels([{ x: -85, bottom: -60, width: 250, height: 40 }, { x: 940, bottom: 550, width: 260, height: 42 }], 800, 500, 86);
expectReadableLabels([{ x: 60, bottom: -30, width: 220, height: 40 }, { x: 95, bottom: -50, width: 260, height: 40 }], 800, 500, 86);
expectReadableLabels([{ x: 220, bottom: -30, width: 240, height: 66 }, { x: 240, bottom: -50, width: 260, height: 52 }], 320, 360, 58);

console.log('Match replay capture, combat release, privacy, transport, reset, camera, portrait damage and label layout checks passed.');
