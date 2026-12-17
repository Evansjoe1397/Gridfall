import assert from 'node:assert/strict';
import {
  STARTING_DECKS, applyCommand, bakDoorDestinations, cardDefinition, createHotseatTestState, distance,
  resolveMultiplayerCombatStack, type CardTypeId, type GameCommand, type GameState, type PlayerId,
} from '../shared/game.ts';
import { interactionPlayer } from '../src/interaction-player.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { chooseOrkkCommand } from '../src/orkk-bot.ts';

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

function setup(stack: boolean, equipped: boolean, attack: CardTypeId = 'attack-3'): GameState {
  const state = createHotseatTestState(true, 'shinobi', 2, 'orkk');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', simultaneousCombatStack: stack, objects: [], elevations: {} });
  Object.assign(state.players.P1, { position: { x: 3, y: 3 }, hand: [{ instanceId: 'attack', cardId: attack }], deck: [], discard: [] });
  Object.assign(state.players.P2, { position: { x: 4, y: 3 }, hand: [{ instanceId: 'bak-door', cardId: 'bak-door' }], deck: [], discard: [],
    shieldEquipped: equipped, rageStacks: 0 });
  return state;
}

function shieldAt(state: GameState, x: number, y: number, ownerId: PlayerId = 'P2') {
  state.objects.push({ id: 'shield-' + x + '-' + y, name: "Da Orkk's Iron Shield", ownerId, kind: 'orkk-shield',
    position: { x, y }, hp: 2, maxHp: 3, heavy: true });
}

function fight(state: GameState): GameState {
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'bak-door' });
  if (state.phase === 'choosing-combat-stack') {
    const result = resolveMultiplayerCombatStack(state, {});
    assert.ok(result.ok, result.ok ? '' : result.error);
    state = result.state;
  }
  assert.ok(state.combatReveal);
  return state;
}

function acknowledge(state: GameState): GameState {
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  assert.ok(state.combatReveal);
  return step(state, { type: 'ack-combat', playerId: 'P2' });
}

const newFocus = cardDefinition({ instanceId: 'focus', cardId: 'bak-door' });
assert.equal(newFocus.name, 'Bak Door');
assert.equal(newFocus.value, 2);
assert.deepEqual(STARTING_DECKS.orkk.defendFocus, ['bak-door', 'mana-baryer']);
let opening = createHotseatTestState(false, 'orkk', 2, 'shinobi');
assert.equal(applyCommand(opening, { type: 'choose-focus-card', playerId: 'P1', cardId: 'countaspell' }).ok, false);
opening = step(opening, { type: 'choose-focus-card', playerId: 'P1', cardId: 'bak-door' });
assert.equal(opening.players.P1.deck.at(-1)?.cardId, 'bak-door');

for (const stack of [false, true]) {
  let result = fight(setup(stack, true));
  const adjacent = { x: 3, y: 4 };
  const teleport = { type: 'bak-door-choice', playerId: 'P2', to: adjacent } as const;
  assert.equal(result.combatReveal?.defendTotal, 3, 'Shield DEF applies through combat');
  assert.equal(result.combatReveal?.combatDamage, 0);
  assert.equal(result.players.P2.shieldEquipped, true);
  assert.equal(applyCommand(result, teleport).ok, false, 'Teleport waits for both acknowledgements');
  result = acknowledge(result);
  assert.equal(result.phase, 'choosing-bak-door');
  assert.equal(interactionPlayer(result), 'P2');
  assert.equal(result.players.P2.shieldEquipped, true, 'The shield stays equipped until the player commits');
  assert.equal(applyCommand(result, { ...teleport, playerId: 'P1' }).ok, false);
  assert.equal(applyCommand(result, { ...teleport, to: { x: 5, y: 4 } }).ok, false);
  assert.equal(applyCommand(result, { ...teleport, to: result.players.P1.position }).ok, false);
  assert.ok(bakDoorDestinations(result).every(cell => distance(cell, result.players.P1.position) === 1));
  let declined = step(result, { ...teleport, to: null });
  assert.equal(declined.players.P2.shieldEquipped, true);
  assert.equal(declined.players.P1.hand.some(card => card.cardId === 'headache'), false);
  result = step(result, teleport);
  assert.equal(result.phase, 'active');
  assert.equal(result.players.P2.shieldEquipped, false);
  assert.equal(result.players.P2.rageStacks, 0);
  assert.deepEqual(result.players.P2.position, adjacent);
  assert.equal(result.players.P2.visualMovement?.sourceCardId, 'bak-door');
  assert.equal(result.players.P1.hand.filter(card => card.cardId === 'headache').length, 1);
  assert.deepEqual(result.objects.find(object => object.ownerId === 'P2')?.position, { x: 4, y: 3 });
  assert.equal(applyCommand(result, teleport).ok, false, 'The choice is spent once');

  const shieldSwap = setup(stack, false);
  shieldAt(shieldSwap, 7, 4);
  shieldAt(shieldSwap, 8, 1);
  shieldAt(shieldSwap, 6, 4, 'P1');
  result = fight(shieldSwap);
  assert.equal(result.combatReveal?.defendTotal, 2);
  result = acknowledge(result);
  const rageAfterHit = result.players.P2.rageStacks;
  assert.equal(applyCommand(result, { ...teleport, to: { x: 6, y: 4 } }).ok, false, 'Cannot swap with the enemy Shield');
  const decision = chooseOrkkCommand(observeMerylinMatch(result, 'P2'));
  assert.equal(decision?.command.type, 'bak-door-choice');
  assert.equal(step(result, decision!.command).phase, 'active');
  declined = step(result, { ...teleport, to: null });
  assert.equal(declined.players.P2.rageStacks, rageAfterHit);
  assert.deepEqual(declined.players.P2.position, { x: 4, y: 3 });
  result = step(result, { ...teleport, to: { x: 7, y: 4 } });
  assert.equal(result.players.P2.shieldEquipped, false, 'Swapping keeps the Shield on the board');
  assert.equal(result.players.P2.rageStacks, rageAfterHit + 1);
  assert.deepEqual(result.players.P2.position, { x: 7, y: 4 });
  assert.deepEqual(result.objects.find(object => object.id === 'shield-7-4')?.position, { x: 4, y: 3 });
  assert.equal(result.objects.find(object => object.id === 'shield-7-4')?.hp, 2);
  assert.deepEqual(result.objects.find(object => object.id === 'shield-8-1')?.position, { x: 8, y: 1 });
  assert.equal(result.players.P1.hand.some(card => card.cardId === 'headache'), false);

  const moonlight = setup(stack, false, 'moonlight');
  moonlight.players.P1.character = 'merylin';
  moonlight.players.P1.merylinSummonActive = true;
  shieldAt(moonlight, 5, 3);
  result = fight(moonlight);
  assert.equal(result.objects.length, 1, 'The Shield stays in the displayed combat snapshot');
  const rageAfterMoonlightHit = result.players.P2.rageStacks;
  result = acknowledge(result);
  assert.equal(result.phase, 'active', 'A destroyed Shield earns Rage without a swap prompt');
  assert.equal(result.objects.length, 0);
  assert.equal(result.players.P2.rageStacks, rageAfterMoonlightHit + 1);
  assert.equal(result.players.P1.hand.some(card => card.cardId === 'headache'), false);

  const blessed = setup(stack, true, 'blessed-might');
  blessed.players.P1.character = 'john-christ';
  result = acknowledge(fight(blessed));
  assert.equal(result.phase, 'active', 'Blessed Might cancels the post-combat choice');
  assert.equal(result.players.P2.shieldEquipped, true);

  const frost = setup(stack, true, 'frostmourne');
  frost.players.P1.character = 'merylin';
  frost.players.P1.merylinSummonActive = true;
  result = acknowledge(fight(frost));
  assert.equal(result.phase, 'choosing-frostmourne', 'Existing attack choices resolve first');
  assert.equal(result.players.P2.shieldEquipped, true);
  result = step(result, { type: 'frostmourne-decision', playerId: 'P1', use: false });
  assert.equal(result.phase, 'choosing-bak-door');
  assert.equal(step(result, teleport).phase, 'active');

  const lethal = setup(stack, false);
  lethal.players.P2.hp = 1;
  result = acknowledge(fight(lethal));
  assert.equal(result.phase, 'finished');
  assert.equal(result.bakDoor, undefined, 'Defeat clears the choice.');
}

console.log('Bak Door checks passed: Focus replacement, DEF timing, both choices, decline, destroyed Shield, cancellation, bot choice and combat continuations.');
