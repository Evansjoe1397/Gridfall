import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, dealDamage, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
import { ManaShieldVisual } from '../src/manaShieldVisuals.ts';
import * as THREE from 'three';

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, command.type + ': ' + (result.ok ? '' : result.error));
  return JSON.parse(JSON.stringify(result.state));
}
function setup(stack = false, mana = 3, reserve = 0): GameState {
  const state = createHotseatTestState(true, 'shinobi', 2, 'magician');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const player of Object.values(state.players)) {
    player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null];
    player.hp = player.maxHp = 30; player.actionsRemaining = 2; player.baseDefenseBonus = 0;
  }
  state.players.P1.position = { x: 2, y: 2 }; state.players.P2.position = { x: 3, y: 2 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId: 'attack-3' }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId: 'mana-shield' }];
  state.players.P2.manaPoints = mana;
  state.players.P2.manaShieldAbsorption = reserve;
  return state;
}
function reveal(state: GameState, attack = 1, pass = false, attackId: CardTypeId = 'attack-3'): GameState {
  state.players.P1.hand.find((card) => card.instanceId === 'attack')!.cardId = attackId;
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state.pendingAttack!.attackValue = attack;
  state = step(state, pass ? { type: 'pass-defense', playerId: 'P2' } : { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  while (state.phase === 'choosing-combat-stack') {
    const selections = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selections.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  while (state.phase === 'choosing-exhaust' && state.combatReveal?.exhaust) {
    const choice = state.combatReveal.exhaust;
    const id = choice.eligible.find((id) => !choice.decided.includes(id))!;
    state = step(state, { type: 'exhaust-decision', playerId: id, use: false });
  }
  return state;
}
function finish(state: GameState): GameState {
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  return step(state, { type: 'ack-combat', playerId: 'P2' });
}
const shieldCard = cardDefinition({ instanceId: '', cardId: 'mana-shield' });
assert.equal(shieldCard.value, 2);
assert.equal(shieldCard.effectText, 'Before combat: remove all stored Mana Points to create a Mana Shield that absorbs an equal amount of combat or Perk Damage. New shields replace existing ones; effects do not stack. The shield breaks after absorbing any Damage. Using Shizzle or Dash removes the shield.');
for (const stack of [false, true]) {
  for (const mana of [0, 1, 2, 3]) for (const attack of [0, 1, 2, 3, 5, 8]) for (const reserve of [0, 2, 5]) {
    const state = reveal(setup(stack, mana, reserve), attack);
    const incoming = Math.max(0, attack - 2);
    const capacity = mana > 0 ? mana : reserve;
    assert.equal(state.combatReveal?.defendTotal, 2);
    assert.equal(state.players.P2.manaPoints, 0, 'All Mana is converted before combat.');
    assert.equal(state.pendingAttack?.manaShieldCreated ?? false, mana > 0);
    assert.equal(state.combatReveal?.combatDamage, Math.max(0, incoming - capacity));
    assert.equal(state.players.P2.manaShieldAbsorption, incoming > 0 ? 0 : capacity);
    const settled = finish(state);
    assert.equal(settled.players.P2.manaShieldAbsorption, state.players.P2.manaShieldAbsorption);
    assert.ok(settled.players.P2.discard.some((card) => card.instanceId === 'defense'));
  }

  // Match dump events 149 and 636: the second cast replaces the unused 2-point shield.
  for (const [reserve, mana] of [[2, 3], [3, 1], [2, 0]]) {
    const recast = finish(reveal(setup(stack, mana, reserve), 2));
    assert.equal(recast.players.P2.manaShieldAbsorption, mana || reserve,
      'A new shield replaces the old one; casting without Mana leaves the existing shield intact.');
  }

  let state = finish(reveal(setup(stack, 2), 3));
  assert.equal(state.players.P2.hp, 30, 'A 2-point shield absorbs the first 1 Damage after DEF.');
  assert.equal(state.players.P2.manaShieldAbsorption, 0, 'The unused point is lost.');
  state.players.P1.hand.push({ instanceId: 'attack', cardId: 'attack-3' });
  state = finish(reveal(state, 1, true));
  assert.equal(state.players.P2.hp, 29, 'A separate 1 Damage hit reaches HP.');

  state = finish(reveal(setup(stack, 2), 2));
  state = step(state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(state.players.P2.manaShieldAbsorption, 2, 'DEF stopped the entire hit, so the shield survives the turn.');
  state = step(state, { type: 'end-turn', playerId: 'P2' });
  state.players.P1.hand.push({ instanceId: 'attack', cardId: 'attack-3' });
  state = finish(reveal(state, 3, true));
  assert.equal(state.players.P2.hp, 29, 'The stored shield absorbs 2 of a single 3 Damage hit.');
  assert.equal(state.players.P2.manaShieldAbsorption, 0);

  state = setup(stack, 2, 4);
  state.players.P2.hand[0].cardId = 'defend-1';
  const defended = reveal(state, 3);
  assert.equal(defended.combatReveal?.defendTotal, 1);
  assert.equal(defended.players.P2.manaShieldAbsorption, 0, 'Absorbing damage left after ordinary DEF breaks the stored shield.');
  assert.equal(defended.combatReveal?.combatDamage, 0);
  assert.equal(defended.players.P2.manaPoints, 2);

  for (const attackId of ['blessed-might', 'feint'] as const) {
    state = setup(stack, 3, 1);
    state.players.P1.character = 'john-christ';
    const cancelled = reveal(state, 4, false, attackId);
    assert.equal(cancelled.combatReveal?.defendTotal, 2);
    assert.equal(cancelled.combatReveal?.combatDamage, 1, 'An existing shield still absorbs a point.');
    assert.equal(cancelled.players.P2.manaPoints, 3, 'Cancellation preserves all stored Mana.');
    assert.equal(cancelled.players.P2.manaShieldAbsorption, 0);
    assert.equal(cancelled.pendingAttack?.manaShieldCreated, undefined);
  }
}

for (const [cardId, targetCommand] of [['arcane-missle', 'arcane-missle-target'], ['fireball', 'fireball-target']] as const) {
  let state = setup(false, 0, cardId === 'arcane-missle' ? 3 : 1);
  state.players.P1.character = 'magician';
  state.players.P1.hand = [{ instanceId: 'perk', cardId }];
  state = step(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'perk', destination: 'direct' });
  state = step(state, { type: targetCommand, playerId: 'P1', targetId: 'P2' });
  assert.equal(state.players.P2.manaShieldAbsorption, 0, 'Any Perk hit breaks the shield, including a fully absorbed hit.');
  assert.equal(state.players.P2.hp, cardId === 'fireball' ? 29 : 30, 'The breaking hit still uses the available absorption.');
  assert.equal(dealDamage(state, state.players.P2, 1, false, 'P1', 'perk'), 1, 'A following Perk hit reaches HP.');
}
for (const mode of ['generate', 'consume'] as const) {
  let state = setup(false, 3);
  state.players.P1.character = 'magician';
  state.players.P1.manaMode = mode;
  state.players.P1.manaPoints = 2;
  state = reveal(state, 3, false, 'mana-barrage');
  if (state.phase === 'choosing-mana-barrage') {
    state = step(state, { type: 'mana-barrage-decision', playerId: 'P1', use: true });
  }
  assert.equal(state.combatReveal?.combatDamage, mode === 'generate' ? 1 : 0,
    'The initial combat hit breaks the shield before the separate Mana-powered hit.');
  state = finish(state);
  assert.equal(state.players.P2.manaShieldAbsorption, 0);
  assert.equal(state.players.P2.hp, mode === 'generate' ? 29 : 28, 'The second damage instance reaches HP.');
}
const hazard = setup(false, 0, 2);
assert.equal(dealDamage(hazard, hazard.players.P2, 1), 1);
assert.equal(hazard.players.P2.manaShieldAbsorption, 2, 'Other damage does not deplete the shield.');
assert.equal(dealDamage(hazard, hazard.players.P2, 0, false, 'P1', 'perk'), 0);
assert.equal(hazard.players.P2.manaShieldAbsorption, 2, 'Zero Perk Damage leaves the shield intact.');

for (const manaMode of ['generate', 'consume'] as const) {
  let state = setup(false, 0, 2);
  state.activePlayerId = 'P2';
  state.players.P2.manaMode = manaMode;
  state.players.P2.hand = [{ instanceId: 'shizzle', cardId: 'shizzle' }];
  const targeting = step(state, { type: 'play-perk', playerId: 'P2', cardInstanceId: 'shizzle', destination: 'direct' });
  assert.equal(targeting.players.P2.manaShieldAbsorption, 2);
  const cancelled = step(targeting, { type: 'cancel-targeting', playerId: 'P2' });
  assert.equal(cancelled.players.P2.manaShieldAbsorption, 2, 'Cancelling targeting preserves the shield.');
  state = step(targeting, { type: manaMode === 'consume' ? 'move' : 'shizzle-destination', playerId: 'P2', to: { x: 4, y: 2 } });
  assert.equal(state.players.P2.manaShieldAbsorption, 0);
}
for (const cost of ['attack-2', 'burning'] as const) {
  let state = setup(false, 0, 2);
  state.activePlayerId = 'P2';
  state.players.P2.freeMoveUsed = true;
  state.players.P2.hand = [{ instanceId: 'cost', cardId: cost }];
  state = step(state, { type: 'dash', playerId: 'P2' });
  if (cost === 'attack-2') {
    state = step(state, { type: 'discard-card', playerId: 'P2', cardInstanceId: 'cost' });
    assert.equal(state.players.P2.manaShieldAbsorption, 2);
    const cancelled = step(state, { type: 'cancel-dash', playerId: 'P2' });
    assert.equal(cancelled.players.P2.manaShieldAbsorption, 2, 'Cancelling Dash before movement preserves the shield.');
    state = step(state, { type: 'move', playerId: 'P2', to: { x: 4, y: 2 } });
  }
  assert.equal(state.players.P2.manaShieldAbsorption, 0, 'Dash removes the shield.');
}

// The bubble has no timeout while stored, follows movement, and frees GPU resources.
const scene = new THREE.Scene();
const effect = new ManaShieldVisual(scene, new THREE.Vector3(), 0);
assert.equal(effect.update(600_000, new THREE.Vector3(2, 1, 3)), true);
assert.deepEqual(effect.root.position.toArray(), [2, 1, 3]);
assert.equal(scene.children.length, 1);
effect.dispose(); effect.dispose();
assert.equal(scene.children.length, 0);
assert.equal(effect.update(600_001), false);
const reusableShield = new ManaShieldVisual(scene, new THREE.Vector3(), 0, 2.8, true);
const shell = reusableShield.root.children[0];
reusableShield.impact(100);
assert.equal(reusableShield.update(751), false);
assert.equal(reusableShield.root.parent, null);
reusableShield.root.visible = false;
reusableShield.start(scene, new THREE.Vector3(1, 0, 2), 1000, 3.2);
assert.equal(reusableShield.root.children[0], shell);
assert.equal(reusableShield.root.visible, true);
assert.equal(reusableShield.update(600_000), true, 'A reused shield must clear its previous burst');
reusableShield.dispose();
console.log('Mana Shield checks passed: combat and Perk absorption, turn persistence, cancellation, Shizzle, Dash, and bubble lifecycle.');
