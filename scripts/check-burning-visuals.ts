import assert from 'node:assert/strict';
import * as THREE from 'three';
import { absorbFlames, addForcedStatusCard, applyCommand, createHotseatTestState } from '../shared/game.ts';
import { PatchOfFlamesVisuals } from '../src/patch-of-flames.ts';

const setup = () => {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks');
  state.objects = []; state.elevations = {}; state.squareModifications = {};
  state.spellProjectiles = [];
  for (const player of Object.values(state.players)) {
    player.hand = []; player.deck = []; player.pyroCharges = 0;
    player.hp = 20; player.freeMoveUsed = true; player.movementRemaining = 0;
  }
  state.players.P1.position = { x: 2, y: 1 };
  state.players.P2.position = { x: 3, y: 1 };
  return state;
};

for (const kind of ['attack', 'perk', 'defense', 'other'] as const) {
  const state = setup();
  for (let i = 0; i < 5; i++) {
    assert.ok(addForcedStatusCard(state, state.players.P2, 'burning', 'hand', 'P1', kind, true));
    assert.equal(state.spellProjectiles.filter(e => e.style === 'burning-ignite').length, i + 1);
  }
  assert.equal(addForcedStatusCard(state, state.players.P2, 'burning', 'hand', 'P1', kind, true), false);
  assert.equal(state.spellProjectiles.length, 5, 'Overflow damage must not look like a new Burning application');
}
{
  const state = setup(); state.players.P2.spectreShadowCloakActive = true;
  assert.equal(addForcedStatusCard(state, state.players.P2, 'burning', 'hand', 'P1', 'perk'), false);
  assert.equal(state.spellProjectiles.length, 0, 'Blocked status has no ignition');
}
{
  const state = setup();
  for (let i = 0; i < 2; i++) addForcedStatusCard(state, state.players.P2, 'burning', 'hand', 'P1');
  assert.ok(absorbFlames(state, 'P1'));
  assert.equal(state.players.P2.hand.length, 1);
  const smoke = state.spellProjectiles.find(e => e.style === 'burning-extinguish');
  assert.equal(smoke?.targetId, 'P2', 'Partial absorption extinguishes on the donor');
  assert.equal(state.spellProjectiles.find(e => e.id === smoke?.afterProjectileId)?.style, 'absorb-flames');
}
for (const charged of [false, true]) {
  const state = setup(); state.players.P1.pyroCharges = charged ? 1 : 0;
  state.players.P1.hand.push({ instanceId: 'burning', cardId: 'burning', sourcePlayerId: 'P2' });
  const result = applyCommand(state, { type: 'dash', playerId: 'P1' });
  assert.ok(result.ok);
  assert.equal(result.state.spellProjectiles.filter(e => e.style === 'burning-extinguish' && e.targetId === 'P1').length, 1);
}
{
  const state = setup(); const visuals = new PatchOfFlamesVisuals();
  const position = () => new THREE.Vector3();
  visuals.update(state, 0, position);
  visuals.extinguish('test', new THREE.Vector3(2, .35, 3), 1000);
  visuals.update(state, 1100, position);
  const batch = visuals.group.children[0] as THREE.InstancedMesh;
  assert.equal(batch.count, 8);
  assert.equal(batch.instanceMatrix.array[2], 1);
  visuals.update(state, 2900, position);
  assert.equal(batch.count, 0, 'Character smoke expires without leaving a ground fire');
  visuals.dispose();
}
console.log('Burning visual events: repeated application, defense, blocked/overflow status, absorption, Dash and smoke lifecycle passed.');
