import * as THREE from 'three';
import { VESPER_RELEASE_SECONDS } from '../src/kazkaModel.ts';
import { KazkaSpellVisual } from '../src/kazkaSpells.ts';
import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, VESPER_CARD_IDS } from '../shared/game.ts';

for (const [x, y, blocked, expected] of [[4, 4, false, 3], [4, 3, false, 2], [4, 4, true, 2]] as const) {
  const state = createHotseatTestState(true, 'vesper', 2, 'kazka');
  state.objects = [];
  state.elevations = {};
  state.phase = 'active';
  state.activePlayerId = 'P1';
  const player = state.players.P1;
  assert.deepEqual(player.hand.map(c => c.cardId), VESPER_CARD_IDS);
  player.position = { x: 2, y: 2 };
  state.players.P2.position = { x, y };
  const perk = applyCommand(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: player.hand[0].instanceId, destination: 'direct' });
  assert.ok(perk.ok, perk.ok ? '' : perk.error);
  const after = perk.state.players.P1;
  assert.equal(after.movementRemaining, 3);
  assert.equal(after.deck.length, 2);
  after.traitBlocked = blocked;
  const hit = applyCommand(perk.state, { type: 'attack', playerId: 'P1', targetId: 'P2', cardInstanceId: after.hand.find(c => c.cardId === 'attack-2')!.instanceId });
  assert.ok(hit.ok, hit.ok ? '' : hit.error);
  assert.equal(hit.state.pendingAttack?.attackValue, expected);
}
console.log('Vesper starting hand, Zenith and diagonal attack checks passed.');

for (const strike of ['Rake', 'Dive'] as const) {
  const scene = new THREE.Scene();
  let impacts = 0;
  const effect = new KazkaSpellVisual(scene, 'Attack', new THREE.Group(), new THREE.Vector3(2, 1, 2), 0,
    { strike, seconds: t => t / 1000, palm: out => out.set(0, 1.6, 0) }, () => impacts++);
  const release = VESPER_RELEASE_SECONDS[strike] * 1000;
  for (const ms of [0, release - 1, release, release + 150, release + 299]) effect.update(ms);
  assert.equal(impacts, 0);
  effect.update(release + 301);
  assert.equal(impacts, 1);
  assert.equal(effect.update(release + 1000), false);
  assert.equal(scene.children.length, 0);
}