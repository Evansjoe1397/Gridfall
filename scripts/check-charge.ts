import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CARDS, STARTING_DECKS, applicableCombatCardInstanceIds, applyCommand, canUndoLastAction, chargePath, chargeTargets, createLordaeronMultiplayerState, createHotseatTestState, drawnPerkCandidates,
  enablePerkMode, forecastAbility, isBurningCard, modifySquare, phaseCardCandidates, resolveMultiplayerCombatStack, type CardTypeId, type Cell, type GameCommand, type GameState,
  type GameStateWithQuestPhases, type HotseatCharacterId } from '../shared/game.ts';
import { interactionPlayer } from '../src/interaction-player.ts';
import { ORKK_LEAP_SETTLE_SECONDS, planOrkkLeap, sampleOrkkLeap } from '../src/orkk-leap.ts';
import { cardReferenceById, referenceTextHtml } from '../src/card-references.ts';
import { LeapImpactVisual } from '../src/leap-impact-visual.ts';
import { ChargeDebuffVisual } from '../src/charge-debuff-visuals.ts';

const cell = (label: string): Cell => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}
function setup(level: 1 | 2 | 3, from = 'A1', to = 'A5', rival: HotseatCharacterId = 'shinobi', shield = true): GameState {
  const state = createHotseatTestState(true, 'orkk', 2, rival);
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {} });
  Object.assign(state.players.P1, { position: cell(from), hand: [{ instanceId: 'attack', cardId: 'attack-3' }], deck: [], discard: [], shieldEquipped: shield, rageStacks: 0 });
  Object.assign(state.players.P2, { position: cell(to), hand: [], deck: [], discard: [], manaPoints: 2 });
  state.players.P1.spellEcho = [null, null, null];
  state.players.P1.spellEcho[level - 1] = { instanceId: 'charge', cardId: 'charge' };
  return state;
}
const cast = (state: GameState) => step(state, { type: 'use-echo-perk', playerId: 'P1', position: state.players.P1.spellEcho.findIndex(Boolean) + 1 });
const charge = (state: GameState) => step(cast(state), { type: 'charge-target', playerId: 'P1', targetId: 'P2' });
const holdDefense = (state: GameState, ...cards: CardTypeId[]) => {
  state.players.P2.hand = cards.map((cardId) => ({ instanceId: cardId, cardId }));
  return state;
};
const attack = (state: GameState) => step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
function defend(state: GameState, cardId?: CardTypeId): GameState {
  state = step(attack(state), cardId ? { type: 'defend', playerId: 'P2', cardInstanceId: cardId } : { type: 'pass-defense', playerId: 'P2' });
  if (state.phase === 'choosing-combat-stack') {
    const result = resolveMultiplayerCombatStack(state, {});
    assert.ok(result.ok, result.ok ? '' : result.error);
    state = result.state;
  }
  return state;
}
function acknowledge(state: GameState): GameState {
  assert.ok(state.combatReveal);
  return step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
}

// Route, Shield drop and Rage.
for (const [from, to, landing] of [['A1', 'A5', 'A4'], ['A1', 'F1', 'E1'], ['A1', 'E5', 'D4'], ['H8', 'C3', 'D4']] as const) {
  let state = cast(setup(1, from, to));
  assert.equal(state.phase, 'choosing-charge-target');
  assert.equal(interactionPlayer(state), 'P1');
  const forecast = forecastAbility(state, { type: 'charge-target', playerId: 'P1', targetId: 'P2' });
  assert.deepEqual(forecast?.paths[0]?.at(-1), cell(landing));
  state = step(state, { type: 'charge-target', playerId: 'P1', targetId: 'P2' });
  const orkk = state.players.P1;
  assert.deepEqual(orkk.position, cell(landing));
  assert.equal(orkk.visualMovement?.sourceCardId, 'charge');
  assert.deepEqual(orkk.visualMovement?.path.at(-1), cell(landing));
  assert.equal(orkk.shieldEquipped, false);
  assert.deepEqual(state.objects.filter((object) => object.kind === 'orkk-shield').map((object) => object.position), [cell(from)]);
  assert.equal(orkk.rageStacks, 1);
  assert.ok(!state.players.P2.chargeDebuff);
  assert.ok(canUndoLastAction(state, 'P1'));
  const undone = step(state, { type: 'undo-last-action', playerId: 'P1' });
  assert.deepEqual([undone.players.P1.position, undone.players.P1.shieldEquipped, undone.players.P1.rageStacks, undone.objects.length], [cell(from), true, 0, 0]);
}
let state = charge(setup(1, 'A1', 'A5', 'shinobi', false));
assert.equal(state.players.P1.rageStacks, 0, 'No Shield, no Rage.');
assert.equal(state.objects.length, 0);
state = charge(setup(3, 'A1', 'A2'));
assert.deepEqual([state.players.P1.position, state.players.P1.shieldEquipped, state.players.P1.rageStacks, state.players.P2.chargeDebuff], [cell('A1'), true, 0, 'stun']);

// Terrain is ignored when the target is visible; lines, blockers and hidden targets are not.
state = setup(1, 'C4', 'C7'); state.elevations = { C6: 1, C7: 1 };
assert.deepEqual(charge(state).players.P1.position, cell('C6'));
state = setup(1, 'A1', 'A5'); state.elevations = { A3: 1 };
assert.equal(chargePath(state, 'P1', 'P2'), null, 'High Ground between them hides the target.');
assert.equal(chargePath(setup(1, 'A1', 'B5'), 'P1', 'P2'), null);
const box = (label: string) => ({ id: 'box', name: 'Wooden Box', kind: 'wooden-box' as const, hp: 2, maxHp: 2, position: cell(label) });
state = setup(1); state.objects = [box('A3')];
state = charge(state);
assert.deepEqual(state.players.P1.position, cell('A4'), 'The leap clears a Box.');
assert.equal(state.objects.find((object) => object.id === 'box')?.hp, 2);
state = setup(1); state.objects = [{ ...box('A3'), kind: 'lens', name: 'Lens' }];
assert.equal(chargePath(state, 'P1', 'P2'), null, 'Other Objects still block.');
// Fire below the flight is harmless; fire on the landing Square is not.
for (const [label, burned] of [['A2', false], ['A3', false], ['A4', true]] as const) {
  state = setup(1);
  assert.ok(modifySquare(state, cell(label), 'patch-of-flames', 'P2'));
  assert.equal(charge(state).players.P1.hand.some(isBurningCard), burned, label);
}
state = setup(1); state.objects = [box('A4')];
assert.equal(chargePath(state, 'P1', 'P2'), null, 'The landing Square must be empty.');
assert.deepEqual(chargeTargets(state, 'P1'), []);
assert.equal(applyCommand(state, { type: 'use-echo-perk', playerId: 'P1', position: 1 }).ok, false, 'Without a target the Perk is not spent.');
state.players.P1.hand.push({ instanceId: 'held', cardId: 'charge' });
for (const destination of ['direct', 'echo'] as const) assert.equal(applyCommand(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'held', destination, replaceExisting: true }).ok, false);
state = setup(1); state.players.P2.spectreShadowCloakActive = true;
assert.equal(chargePath(state, 'P1', 'P2'), null);
state = step(cast(setup(3)), { type: 'cancel-targeting', playerId: 'P1' });
assert.deepEqual([state.phase, state.players.P1.actionsRemaining, state.players.P1.perkUsed, state.players.P1.spellEcho[2]?.cardId], ['active', 2, false, 'charge']);

// Free For All: one route per reachable enemy, and only the chosen one is hit.
state = createLordaeronMultiplayerState({ P1: 'orkk', P2: 'shinobi', P3: 'merylin' });
delete (state as GameState & { openingSetup?: unknown }).openingSetup;
Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {} });
state.players.P1.spellEcho = [null, null, { instanceId: 'charge', cardId: 'charge' }];
state.players.P1.position = cell('A1');
state.players.P2.position = cell('A5');
state.players.P3.position = cell('E5');
assert.deepEqual(chargeTargets(state, 'P1').map(({ targetId, path }) => [targetId, path.at(-1)]), [['P2', cell('A4')], ['P3', cell('D4')]]);
const routeSquares = chargeTargets(state, 'P1').flatMap(({ path }) => path.map(({ x, y }) => `${x},${y}`));
assert.equal(new Set(routeSquares).size, routeSquares.length, 'A route Square never belongs to two targets.');
state = step(cast(state), { type: 'charge-target', playerId: 'P1', targetId: 'P3' });
assert.deepEqual([state.players.P1.position, state.players.P2.chargeDebuff ?? null, state.players.P3.chargeDebuff], [cell('D4'), null, 'stun']);
state.players.P1.position = cell('A1'); state.players.P3.position = cell('A7');
assert.deepEqual(chargeTargets(state, 'P1').map(({ targetId }) => targetId), ['P2'], 'The nearer enemy covers the one behind.');

// Concussion: position never changes.
state = charge(setup(2));
assert.equal(state.players.P2.chargeDebuff, 'concussion');
const hpBefore = state.players.P2.hp;
state = defend(holdDefense(charge(setup(2, 'A1', 'A5', 'merylin')), 'yamato'), 'yamato');
assert.ok(state.combatReveal, 'Yamato offers no movement choice.');
assert.deepEqual(state.players.P2.position, cell('A5'));
state = acknowledge(defend(holdDefense(charge(setup(2)), 'double-jump'), 'double-jump'));
assert.equal(state.phase, 'active');
assert.deepEqual(state.players.P2.position, cell('A5'));
state = setup(2, 'A1', 'A5', 'magician'); const loganHp = state.players.P2.hp;
state = acknowledge(defend(holdDefense(charge(state), 'blink'), 'blink'));
assert.deepEqual([state.players.P2.position, state.players.P2.manaPoints], [cell('A5'), 2]);
assert.equal(state.players.P2.hp, loganHp - 4, 'Blink does not avoid the Attack (3 + 1 Rage).');
state = setup(2, 'A1', 'A5', 'john-christ'); const johnHp = state.players.P2.hp;
state = acknowledge(defend(holdDefense(charge(state), 'resurrection'), 'resurrection'));
assert.deepEqual(state.players.P2.position, cell('A5'));
assert.equal(state.players.P2.hp, johnHp - 4, 'Resurrection does not negate Damage.');
state = acknowledge(defend(holdDefense(charge(setup(2, 'A1', 'A5', 'orkk')), 'bak-door'), 'bak-door'));
assert.notEqual(state.phase, 'choosing-bak-door');

// Concussion: Combat Cards stay in Hand, in both combat flows.
for (const stack of [false, true]) for (const combatCard of ['banner', 'helmet', 'mythril-helmet', 'vicious-mockery', 'blessing-shield', 'blessing-faith', 'exhaust', 'heated-debate'] as const) {
  for (const affected of [true, false]) {
    state = holdDefense(charge(setup(affected ? 2 : 1)), 'defend-1', combatCard);
    (state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack = stack;
    state = step(attack(state), { type: 'defend', playerId: 'P2', cardInstanceId: 'defend-1' });
    if (!affected) {
      if (stack && combatCard === 'banner') assert.deepEqual(applicableCombatCardInstanceIds(state, 'P2'), ['banner'], 'Control: Banner is normally usable.');
      continue;
    }
    assert.deepEqual(applicableCombatCardInstanceIds(state, 'P2'), []);
    assert.ok(state.combatReveal?.combatWinnerId, `${combatCard} opens no choice while Concussed (${state.phase}).`);
    assert.ok(state.players.P2.hand.some((card) => card.cardId === combatCard));
  }
}

// Stun: only Take the Hit, including Merylin's otherwise mandatory Oracle.
state = attack(holdDefense(charge(setup(3)), 'defend-1'));
assert.equal(applyCommand(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defend-1' }).ok, false);
state = acknowledge(step(state, { type: 'pass-defense', playerId: 'P2' }));
assert.equal(state.players.P2.hp, hpBefore - 4);
state = holdDefense(charge(setup(3, 'A1', 'A5', 'merylin')), 'oracle');
state.players.P2.hand[0].oracleValue = 5;
assert.ok(applyCommand(attack(state), { type: 'pass-defense', playerId: 'P2' }).ok);

// Both end with the current turn, and Shinobi's protection prevents them.
for (const level of [2, 3] as const) {
  state = step(charge(setup(level)), { type: 'end-turn', playerId: 'P1' });
  assert.equal(state.activePlayerId, 'P2');
  assert.ok(!state.players.P2.chargeDebuff);
}
state = setup(3); state.players.P2.shinobiTurnProtection = { rewarded: true };
assert.ok(!charge(state).players.P2.chargeDebuff);

// Perk Mode only.
state = createHotseatTestState(false, 'orkk', 2, 'dummy');
enablePerkMode(state);
state = step(state, { type: 'choose-focus-card', playerId: 'P1', cardId: STARTING_DECKS.orkk.attackFocus[0] });
assert.ok(drawnPerkCandidates(state.players.P1).includes('charge'));
state.players.P1.perkMode!.pendingChoices = 1;
state = step(state, { type: 'choose-drawn-perk', playerId: 'P1', cardId: 'charge' });
assert.ok(state.players.P1.hand.some((card) => card.cardId === 'charge'));
const regular = createHotseatTestState(false, 'orkk', 2, 'dummy');
(regular as GameStateWithQuestPhases).questPhases!.phaseReward = { phase: 2, pendingPlayerIds: ['P1'], completedPlayerIds: [], playerProgress: {} };
assert.ok(!phaseCardCandidates(regular, 'P1').includes('charge'));

// The leap covers any distance continuously; only the flight changes with distance.
let previousDuration = 0;
for (const [squares, rise] of [[1, 0], [3, 0], [7, 0], [3, 1.2], [3, -1.2]] as const) {
  const from = new THREE.Vector3(2, 0, 2), to = new THREE.Vector3(2, rise, 2 + squares * 1.92);
  const leap = planOrkkLeap(from, to);
  const position = new THREE.Vector3();
  let lastZ = from.z, lastClip = 0;
  for (let i = 0; i <= 200; i++) {
    const { clipTime } = sampleOrkkLeap(leap, leap.durationMs * i / 200, from, to, position);
    assert.ok(position.z >= lastZ - 1e-6 && position.z - lastZ < 0.25 && clipTime >= lastClip - 1e-6);
    lastZ = position.z; lastClip = clipTime;
  }
  assert.ok(position.distanceTo(to) < 1e-6 && Math.abs(lastClip - ORKK_LEAP_SETTLE_SECONDS) < 1e-6);
  assert.equal(sampleOrkkLeap(leap, leap.touchdownMs - 1, from, to, position).landed, false);
  assert.equal(sampleOrkkLeap(leap, leap.touchdownMs, from, to, position).landed, true);
  if (!rise) {
    assert.ok(leap.durationMs > previousDuration && leap.durationMs < 1600);
    console.log(`Leap ${squares} Square(s): flight ${Math.round(leap.touchdownMs - leap.takeoffMs)} ms, total ${Math.round(leap.durationMs)} ms`);
    previousDuration = leap.durationMs;
  }
}

// Card text links the statuses instead of explaining them.
const effects = CARDS.find((card) => card.id === 'charge')!.levelEffects!;
for (const [level, id] of [[1, 'concussion'], [2, 'stun']] as const) {
  assert.match(referenceTextHtml(effects[level], (part) => part), new RegExp(`data-card-reference="${id}"`));
  assert.ok(cardReferenceById(id)?.description);
}

// One marker at a time: Stun replaces Concussion.
const scene = new THREE.Scene();
const visual = new ChargeDebuffVisual(scene);
visual.set('concussion', 0);
const orange = visual.root.children[0];
visual.set('stun', 100);
visual.update(400, new THREE.Vector3(1, 2, 3), true);
assert.equal(visual.root.children.length, 1);
assert.notEqual(visual.root.children[0], orange);
visual.root.traverse((child) => {
  if (child instanceof THREE.Mesh) assert.ok(Array.from(child.geometry.getAttribute('position').array).every(Number.isFinite));
});
visual.dispose();
assert.equal(scene.children.length, 0);
const impact = new LeapImpactVisual(scene, new THREE.Vector3(1, 0.5, 2), 1000);
assert.equal(impact.update(1200), true);
const cracks = impact.root.children[0] as THREE.Mesh;
cracks.geometry.computeBoundingSphere();
assert.ok(cracks.geometry.boundingSphere!.radius < 0.96 && Array.from(cracks.geometry.getAttribute('position').array).every((value) => Math.abs(value) < 0.96), 'Cracks stay on the landing Square.');
assert.equal(impact.update(5000), false);
assert.equal(scene.children.length, 0);
console.log('Krash Landin checks passed.');
