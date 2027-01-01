import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { applyCommand, createHotseatTestState, TSURU_CARD_IDS, type CardTypeId, type GameState } from '../shared/game.ts';
import { createTsuruFigure, disposeTsuruFigure, tsuruFigure, tsuruMoves, TSURU_HIT_SECONDS } from '../src/tsuruModel.ts';

type Cell = { x: number; y: number };

function duel(from: Cell, to: Cell) {
  const state = createHotseatTestState(true, 'tsuru', 2, 'kazka');
  state.objects = [];
  state.elevations = {};
  state.phase = 'active';
  state.activePlayerId = 'P1';
  state.players.P1.position = { ...from };
  state.players.P2.position = { ...to };
  return state;
}

function card(state: GameState, playerId: 'P1' | 'P2', cardId: CardTypeId) {
  const { hand } = state.players[playerId];
  // Basic cards start in the shuffled deck, so deal one when a case needs it.
  if (!hand.some(c => c.cardId === cardId)) hand.push({ instanceId: `test-${cardId}`, cardId });
  return hand.find(c => c.cardId === cardId)!.instanceId;
}

function apply(state: GameState, command: Parameters<typeof applyCommand>[1]) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

const declare = (state: GameState, cardId: CardTypeId) =>
  apply(state, { type: 'attack', playerId: 'P1', targetId: 'P2', cardInstanceId: card(state, 'P1', cardId) });

test('Tsuru starts with every named card and 18 HP', () => {
  const state = createHotseatTestState(true, 'tsuru', 2, 'kazka');
  assert.deepEqual(state.players.P1.hand.map(c => c.cardId), TSURU_CARD_IDS);
  assert.equal(state.players.P1.maxHp, 18);
});

test("Wing's Edge needs exactly two Squares in a line", () => {
  for (const [to, value] of [
    [{ x: 4, y: 2 }, 4], [{ x: 4, y: 4 }, 4], [{ x: 3, y: 2 }, 2], [{ x: 4, y: 3 }, 2],
  ] as const) {
    const state = declare(duel({ x: 2, y: 2 }, to), 'attack-2');
    assert.equal(state.pendingAttack?.attackValue, value, JSON.stringify(to));
  }
});

test('Falling Heron sets up a Piercing Bill follow-up through real combat', () => {
  let state = declare(duel({ x: 2, y: 2 }, { x: 3, y: 2 }), 'falling-heron');
  state = apply(state, { type: 'pass-defense', playerId: 'P2' });
  for (const playerId of ['P1', 'P2'] as const) {
    if (state.combatReveal) state = apply(state, { type: 'ack-combat', playerId, combatExpiresAt: state.combatReveal.expiresAt });
  }
  assert.equal(state.phase, 'active');
  // Falling Heron's shove leaves the foe on Wing's Edge: 3 printed + 2 Edge + 1 follow-up.
  assert.deepEqual(state.players.P2.position, { x: 4, y: 2 });
  assert.equal(declare(state, 'piercing-bill').pendingAttack?.attackValue, 6);
});

test('Crane Wheel shoves adjacent enemies and delays the push for the spin', () => {
  const state = duel({ x: 3, y: 3 }, { x: 4, y: 3 });
  const next = apply(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: card(state, 'P1', 'crane-wheel'), destination: 'direct' });
  assert.deepEqual(next.players.P2.position, { x: 5, y: 3 });
  assert.equal(next.players.P2.visualMovement?.sourceCardId, 'crane-wheel');
});

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);

test('The Tsuru rig plays every move, returns to idle, falls, revives and disposes', async () => {
  const bytes = readFileSync(new URL('../public/models/tsuru.glb', import.meta.url));
  const asset = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const loading: Promise<void>[] = [];
  const root = createTsuruFigure(Promise.resolve(asset), pending => loading.push(pending));
  new THREE.Scene().add(root);
  await Promise.all(loading);
  const actor = tsuruFigure(root)!;
  let now = 0;
  const step = () => actor.update(.05, now += 50);
  for (const move of tsuruMoves) {
    let impacts = 0;
    actor.perform(move, () => impacts++);
    assert.equal(actor.activeAction!.getClip().name, move);
    assert.ok(actor.activeAction!.getClip().duration > TSURU_HIT_SECONDS[move], `${move} recovers after its hit`);
    for (let i = 0; i < 100 && actor.inCombat; i++) step();
    assert.equal(impacts, 1, `${move} hits once`);
    assert.equal(actor.inCombat, false);
    assert.equal(actor.activeAction!.getClip().name, 'Idle');
  }
  for (const [fast, name] of [[false, 'Walk'], [true, 'Run']] as const) {
    actor.update(.05, now += 50, true, fast);
    assert.equal(actor.activeAction!.getClip().name, name);
  }
  const end = actor.die(now)!;
  assert.ok(end > now);
  actor.update(3, end + 1, false, false, false, true);
  assert.equal(actor.activeAction!.getClip().name, 'Fall');
  actor.update(.05, end + 60);
  assert.equal(actor.activeAction!.getClip().name, 'Idle');
  disposeTsuruFigure(root);
  assert.equal(tsuruFigure(root), undefined);
});
