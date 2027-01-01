import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { absorbFlames, addForcedStatusCard, applyCommand, createHotseatTestState, effectiveMoveRange, isBurningCard, flameAbsorptionPath, flameAbsorptionSources, isBurningSquare, modifySquare, type Cell, type GameCommand, type GameState } from '../shared/game.ts';
import { updatePyroChargeVisuals, disposePyroChargeVisuals } from '../src/pyro-charge-visuals.ts';
import { AbsorbFlamesVisual } from '../src/absorbFlamesVisual.ts';
import { fyrebanksAbsorptionPreview } from '../shared/game.ts';

const cell = (label: string): Cell => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
function setup(): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'shinobi');
  state.phase = 'active'; state.objects = []; state.elevations = {}; state.spellProjectiles = []; state.objectPushAnimations = [];
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null]; player.freeMoveUsed = true; player.movementRemaining = 0; }
  state.players.P1.position = cell('B2'); state.players.P2.position = cell('D2');
  state.players.P1.hp = 10;
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function burn(state: GameState, id: 'P1' | 'P2', count = 1): void {
  for (let index = 0; index < count; index++) state.players[id].hand.push({ instanceId: `${id}-burning-${index}`, cardId: 'burning', sourcePlayerId: 'P2' });
}
const countBurning = (state: GameState, id: 'P1' | 'P2') => state.players[id].hand.filter(isBurningCard).length;
const ignite = (state: GameState, label: string) => assert.ok(modifySquare(state, cell(label), 'patch-of-flames'));

{
  const state = setup();
  const target = { cell: cell('D2'), ownerId: 'P2' as const, fp: 1 };
  const preview = (id: Parameters<typeof fyrebanksAbsorptionPreview>[2], level = 1) =>
    fyrebanksAbsorptionPreview(state, 'P1', id, level, target);
  ignite(state, 'E2');
  const before = structuredClone(state);
  assert.equal(preview('evocation'), undefined);
  assert.equal(preview('evocation', 2)?.count, '0');
  assert.equal(preview('evocation', 3)?.count, '1');
  assert.equal(preview('ray-of-fire'), undefined);
  assert.equal(preview('ray-of-fire', 2)?.sources[0]?.kind, 'square');
  assert.equal(preview('ray-of-fire', 2)?.count, '1');
  assert.equal(preview('immolate-improved')?.count, '1');
  assert.equal(preview('immolate-improved')?.immolateCharges, 1);
  assert.deepEqual(state, before, 'Speculative patches, statuses and absorption stay out of live play.');
  burn(state, 'P2');
  ignite(state, 'D2');
  assert.equal(preview('immolate-improved')?.count, '2');
  state.players.P1.pyroCharges = 2;
  state.players.P1.pyroChargesGainedThisTurn = 1;
  assert.equal(preview('immolate-improved')?.immolateCharges, 3,
    'Count both forecast absorptions and the charge earned earlier this turn, including across discharge.');
  assert.equal(state.players.P1.pyroCharges, 2);
  assert.equal(state.players.P1.pyroChargesGainedThisTurn, 1);
  assert.equal(preview('dragon-claws')?.count, '0');
  for (const id of ['fyrestarter', 'fire-shield', 'wall-of-fire'] as const) {
    assert.equal(preview(id)?.count, '1');
    assert.deepEqual(preview(id)?.sources.map(source => source.kind), ['enemy', 'square']);
  }
}

// Absorb Flames restores real spent MOV, never an ungranted/penalized pool or maximum Range.
for (const fromEnemy of [false, true]) for (const remaining of [0, 1, 2, 3]) {
  const restored = setup(); const p = restored.players.P1;
  p.movementRemaining = remaining; p.movementSpentThisTurn = Math.max(0, 2 - remaining);
  if (fromEnemy) burn(restored, 'P2'); else ignite(restored, 'C2');
  const cap = effectiveMoveRange(p);
  assert.ok(absorbFlames(restored, 'P1'));
  assert.equal(p.movementRemaining, remaining < 2 ? remaining + 1 : remaining);
  assert.equal(effectiveMoveRange(p), cap); assert.equal(p.moveRange, 2);
}
for (const freeMoveUsed of [false, true]) {
  const untouched = setup(); untouched.players.P1.freeMoveUsed = freeMoveUsed;
  burn(untouched, 'P2'); assert.ok(absorbFlames(untouched, 'P1'));
  assert.equal(untouched.players.P1.movementRemaining, 0, 'A movement deficit alone is not proof that MOV was spent.');
}
let walked = setup(); walked.players.P1.movementRemaining = 2; burn(walked, 'P2', 4);
walked = step(walked, { type: 'move', playerId: 'P1', to: cell('B3') });
assert.equal(walked.players.P1.movementSpentThisTurn, 1);
const cancelledWalk = step(walked, { type: 'cancel-movement', playerId: 'P1' });
assert.equal(cancelledWalk.players.P1.movementSpentThisTurn ?? 0, 0, 'Movement undo restores the spend ledger.');
assert.ok(absorbFlames(walked, 'P1')); assert.equal(walked.players.P1.movementRemaining, 2);
assert.ok(absorbFlames(walked, 'P1')); assert.equal(walked.players.P1.movementRemaining, 2, 'Repeated absorption cannot restore the same spent MOV twice.');
assert.equal(walked.players.P1.movementSpentThisTurn, 0);

for (const unavailable of ['no-source', 'blocked'] as const) {
  const failed = setup(); failed.players.P1.movementSpentThisTurn = 2;
  if (unavailable === 'blocked') { burn(failed, 'P2'); failed.players.P1.traitBlocked = true; }
  assert.equal(absorbFlames(failed, 'P1'), false); assert.equal(failed.players.P1.movementRemaining, 0);
}
const penalized = setup(); penalized.players.P1.pinnedStacks = 1; penalized.players.P1.movementSpentThisTurn = 2;
burn(penalized, 'P2', 2); assert.ok(absorbFlames(penalized, 'P1')); assert.equal(penalized.players.P1.movementRemaining, 1);
assert.ok(absorbFlames(penalized, 'P1')); assert.equal(penalized.players.P1.movementRemaining, 1, 'Restoration respects the reduced effective movement cap.');

let undoRestore = setup(); undoRestore.players.P1.movementRemaining = 2; burn(undoRestore, 'P2');
undoRestore = step(undoRestore, { type: 'move', playerId: 'P1', to: cell('B3') });
undoRestore.players.P1.spellEcho[1] = { instanceId: 'evocation-restore', cardId: 'evocation' };
undoRestore = step(undoRestore, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(undoRestore.players.P1.movementRemaining, 2); assert.equal(undoRestore.players.P1.movementSpentThisTurn, 0);
undoRestore = step(undoRestore, { type: 'undo-last-action', playerId: 'P1' });
assert.equal(undoRestore.players.P1.movementRemaining, 1); assert.equal(undoRestore.players.P1.movementSpentThisTurn, 1, 'Perk undo restores both MOV and restoration eligibility.');

// Absorb Flames never draws from Deck/Discard, including discharge and full HP.
for (const charges of [0, 1, 2]) {
  for (const fromDiscard of [false, true]) {
    const reward = setup(); burn(reward, 'P2');
    reward.players.P1.pyroCharges = charges;
    reward.players.P1.hp = reward.players.P1.maxHp;
    reward.players.P1[fromDiscard ? 'discard' : 'deck'] = [{ instanceId: 'charge-draw', cardId: 'arch-beam' }];
    assert.ok(absorbFlames(reward, 'P1'));
    assert.equal(reward.players.P1.hand.filter((card) => card.instanceId === 'charge-draw').length, 0);
    assert.equal(reward.players.P1[fromDiscard ? 'discard' : 'deck'][0].instanceId, 'charge-draw');
    assert.equal(reward.players.P1.pyroCharges, (charges + 1) % 3);
    assert.equal(reward.players.P1.hp, reward.players.P1.maxHp);
  }
}
for (const blocked of [false, true]) {
  const noReward = setup();
  noReward.players.P1.deck = [{ instanceId: 'no-charge-no-draw', cardId: 'arch-beam' }];
  if (blocked) { burn(noReward, 'P2'); noReward.players.P1.traitBlocked = true; }
  assert.equal(absorbFlames(noReward, 'P1'), false);
  assert.equal(noReward.players.P1.deck.length, 1, 'No Charge means no bonus draw');
  addForcedStatusCard(noReward, noReward.players.P1, 'burning', 'hand', 'P2');
  assert.equal(noReward.players.P1.deck.length, 1, 'Incidental Burning grants no draw');
}

// Absorption transfers the original Burning with its identity and source intact.
let state = setup(); burn(state, 'P2', 2);
const card = { ...state.players.P2.hand[0] };
assert.ok(absorbFlames(state, 'P1'));
assert.equal(state.players.P1.pyroCharges, 1); assert.equal(state.players.P1.hp, 11);
assert.equal(state.players.P1.matchStats?.hitPointsHealed, 1);
assert.equal(countBurning(state, 'P2'), 1);
assert.equal(state.players.P1.hand[0].cardId, 'burning');
assert.equal(state.players.P1.hand[0].instanceId, card.instanceId);
assert.equal(state.players.P1.removedDeck?.length ?? 0, 0);
assert.equal(state.players.P1.hand[0].sourcePlayerId, card.sourcePlayerId);
assert.equal(state.players.P2.discard.length, 0); assert.equal(state.players.P2.removedDeck?.length ?? 0, 0);
assert.equal(state.spellProjectiles[0].style, 'absorb-flames');
assert.deepEqual(state.spellProjectiles[0].from, cell('D2')); assert.deepEqual(state.spellProjectiles[0].to, cell('B2'));

state = setup(); ignite(state, 'C2'); ignite(state, 'D2'); burn(state, 'P2');
assert.equal(flameAbsorptionSources(state, 'P1')[0].kind, 'square', 'A nearer Square wins over a farther enemy.');
assert.ok(absorbFlames(state, 'P1'));
assert.equal(isBurningSquare(state, cell('C2')), false); assert.ok(isBurningSquare(state, cell('D2')));
assert.equal(countBurning(state, 'P1'), 1); assert.equal(countBurning(state, 'P2'), 1);
assert.equal(flameAbsorptionSources(state, 'P1')[0].kind, 'enemy', 'Enemy wins a same-Square/same-distance tie.');
assert.ok(absorbFlames(state, 'P1')); assert.equal(countBurning(state, 'P2'), 0);

state = setup(); state.players.P2.position = cell('F2'); ignite(state, 'E2');
const untouched = JSON.stringify(state);
assert.equal(absorbFlames(state, 'P1'), false); assert.equal(JSON.stringify(state), untouched, 'No source means no mutation or charge/heal.');
assert.ok(absorbFlames(state, 'P1', 3), 'A Card may override absorption Range.');
assert.equal(state.players.P1.pyroCharges, 1);

// Closed diagonal corners force a longer route; its complete length must fit Range.
state = setup(); state.players.P1.position = cell('C3'); state.players.P2.position = cell('D4'); burn(state, 'P2');
state.objects = ['D3', 'C4'].map((label, index) => ({ id: `wall-${index}`, kind: 'wall-pillar', name: 'Column', hp: 999, maxHp: 999, position: cell(label) }));
assert.equal(flameAbsorptionPath(state, cell('C3'), cell('D4'), 1), null);
const bent = flameAbsorptionPath(state, cell('C3'), cell('D4'), 8)!;
assert.ok(bent.length > 2);
assert.equal(absorbFlames(state, 'P1', bent.length - 2), false);
assert.ok(absorbFlames(state, 'P1', bent.length - 1));
assert.deepEqual(state.spellProjectiles[0].path, bent.slice().reverse());

// Third charge: two Damage, Burning, correct source attribution and sequenced animation.
state = setup(); burn(state, 'P2', 3);
const enemyHp = state.players.P2.hp;
for (let index = 0; index < 3; index++) assert.ok(absorbFlames(state, 'P1'));
assert.equal(state.players.P1.pyroCharges, 0); assert.equal(state.players.P1.hp, 13);
assert.equal(countBurning(state, 'P1'), 3); assert.equal(countBurning(state, 'P2'), 1);
assert.equal(state.players.P2.hp, enemyHp - 2);
assert.equal(state.players.P1.matchStats?.totalDamage, 2);
const discharge = state.spellProjectiles.find((event) => event.style === 'pyro-discharge')!;
assert.equal(discharge.targetId, 'P2'); assert.equal(discharge.damage, 2);
assert.equal(discharge.afterProjectileId, state.spellProjectiles.filter((event) => event.style === 'absorb-flames').at(-1)!.id);
assert.ok(state.objectPushAnimations.some((event) => event.damage?.triggerAnimationId === discharge.id));

state = setup(); state.players.P2.position = cell('G7'); state.players.P1.pyroCharges = 2; ignite(state, 'B2');
assert.ok(absorbFlames(state, 'P1'));
assert.equal(state.players.P1.pyroCharges, 0, 'All 3 Charges are spent even without a target.');
assert.equal(state.spellProjectiles.some((event) => event.style === 'pyro-discharge'), false);
assert.equal(state.players.P2.hp, state.players.P2.maxHp);

state = setup(); state.players.P1.hp = state.players.P1.maxHp; burn(state, 'P2');
assert.ok(absorbFlames(state, 'P1')); assert.equal(state.players.P1.hp, state.players.P1.maxHp); assert.equal(state.players.P1.pyroCharges, 1);
state.players.P1.traitBlocked = true;
const blocked = JSON.stringify(state); assert.equal(absorbFlames(state, 'P1'), false); assert.equal(JSON.stringify(state), blocked);

state = setup(); state.players.P2.position = cell('C2'); ignite(state, 'B3');
assert.equal(flameAbsorptionSources(state, 'P1')[0].kind, 'square', 'An enemy without Burning is not a source.');
modifySquare(state, cell('B3'), 'shallow-water');
assert.equal(absorbFlames(state, 'P1'), false, 'Extinguished fire cannot grant a Charge.');
burn(state, 'P2'); state.players.P2.hp = 0;
assert.equal(absorbFlames(state, 'P1'), false, 'Defeated enemies are not sources.');

// Discharge uses the nearest enemy, not necessarily the source of absorption;
// a Card's absorption Range override does not extend the fixed discharge Range.
state = setup();
state.players.P3 = { ...structuredClone(state.players.P2), id: 'P3', name: 'Nearest enemy', position: cell('C2') };
state.players.P2.position = cell('E2'); state.players.P1.pyroCharges = 2; burn(state, 'P2');
const p3Hp = state.players.P3.hp;
assert.ok(absorbFlames(state, 'P1', 3));
assert.equal(state.players.P3.hp, p3Hp - 2); assert.equal(state.players.P2.hp, state.players.P2.maxHp);
assert.equal(state.spellProjectiles.find((event) => event.style === 'pyro-discharge')?.targetId, 'P3');

// Discharge always uses Range 3, regardless of the current Attack Range.
for (const attackRange of [1, 2, 3, 5]) {
  for (const enemyDistance of [3, 4]) {
    const fixed = setup();
    fixed.players.P1.attackRange = attackRange;
    fixed.players.P1.pyroCharges = 2;
    fixed.players.P2.position = { x: fixed.players.P1.position.x + enemyDistance, y: fixed.players.P1.position.y };
    ignite(fixed, 'B2');
    assert.ok(absorbFlames(fixed, 'P1'));
    assert.equal(fixed.players.P1.pyroCharges, 0);
    assert.equal(fixed.players.P2.hp, fixed.players.P2.maxHp - (enemyDistance === 3 ? 2 : 0));
    assert.equal(countBurning(fixed, 'P2'), Number(enemyDistance === 3));
    assert.equal(fixed.spellProjectiles.some((event) => event.style === 'pyro-discharge'), enemyDistance === 3);
  }
}
const obstructed = setup();
obstructed.players.P1.pyroCharges = 2;
obstructed.players.P2.position = cell('E2');
obstructed.objects = [{ id: 'sight-blocker', kind: 'wall-pillar', name: 'Column', hp: 999, maxHp: 999, position: cell('C2') }];
ignite(obstructed, 'B2');
assert.ok(absorbFlames(obstructed, 'P1'));
assert.equal(obstructed.players.P1.pyroCharges, 0);
assert.equal(obstructed.players.P2.hp, obstructed.players.P2.maxHp, 'Range 3 does not bypass blocked line of sight');
assert.equal(obstructed.spellProjectiles.some((event) => event.style === 'pyro-discharge'), false);

// Regular Burning and Patch interactions cannot feed the charge/healing path.
state = setup(); addForcedStatusCard(state, state.players.P1, 'burning', 'hand', 'P2');
assert.equal(state.players.P1.pyroCharges, 0); assert.equal(state.players.P1.hp, 10);
ignite(state, 'C2'); state.players.P1.movementRemaining = 1;
state = step(state, { type: 'move', playerId: 'P1', to: cell('C2') });
assert.equal(state.players.P1.pyroCharges, 0); assert.equal(state.players.P1.hp, 10);
assert.equal(countBurning(state, 'P1'), 2);

// Fyrebanks chooses his Dash route and gains one MOV per Burning Removed as Dash payment.
for (const charges of [1, 2]) for (const count of [1, 2, 3]) {
  state = setup(); burn(state, 'P1', count);
  state.players.P1.pyroCharges = charges;
  state.players.P2.position = cell('G7');
  state = step(state, { type: 'dash', playerId: 'P1' });
  assert.equal(state.phase, 'dashing'); assert.deepEqual(state.players.P1.position, cell('B2'));
  assert.equal(state.players.P1.hp, 10 - Math.max(0, count - charges), 'Charges resist the total pre-Dash Burning Damage.');
  assert.equal(state.players.P1.movementRemaining, 2 + count);
  assert.equal(countBurning(state, 'P1'), 0); assert.equal(state.players.P1.discard.filter((card) => card.cardId === 'burning').length, 0);
  assert.equal(state.players.P1.removedDeck?.filter((card) => card.cardId === 'burning').length, count);
  assert.equal(state.players.P1.pyroCharges, charges, 'Controlled Dash requires existing Charges but does not spend them.');
  ignite(state, 'C2');
  state = step(state, { type: 'move', playerId: 'P1', to: cell('C2') });
  assert.equal(countBurning(state, 'P1'), 0); assert.equal(state.pendingDashBurning?.P1, 1);
  const cancelled = step(state, { type: 'cancel-movement', playerId: 'P1' });
  assert.equal(cancelled.pendingDashBurning?.P1 ?? 0, 0); assert.equal(cancelled.players.P1.discard.length, 0);
  assert.equal(cancelled.players.P1.removedDeck?.filter((card) => card.cardId === 'burning').length, count);
  state = step(state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(state.phase, 'finishing-fyrebanks-dash'); assert.equal(state.fyrebanksShovedDelayMs, 0);
  assert.equal(state.activePlayerId, 'P1'); assert.equal(countBurning(state, 'P1'), 0);
  state = step(state, { type: 'finish-fyrebanks-dash', playerId: 'P1' });
  assert.equal(state.activePlayerId, 'P2'); assert.equal(countBurning(state, 'P1'), 1);
  assert.equal(state.players.P1.hp, 10 - Math.max(0, count - charges), 'New Patch Burning still arrives after turn-end Damage.');
}
for (const charges of [0, undefined]) {
  state = setup(); state.players.P1.pyroCharges = charges; burn(state, 'P1');
  state = step(state, { type: 'dash', playerId: 'P1' });
  assert.equal(state.activePlayerId, 'P2', 'Zero/missing Charges use ordinary random Burning Dash and end the turn.');
  assert.equal(state.players.P1.discard.length, 0, 'Uncharged Burning is Removed rather than discarded for bonus MOV.');
  assert.equal(state.players.P1.movementRemaining, 0);
}
state = setup(); state.players.P1.pyroCharges = 2; state.players.P1.traitBlocked = true; burn(state, 'P1');
assert.notEqual(step(state, { type: 'dash', playerId: 'P1' }).phase, 'dashing', 'A blocked Trait uses normal random Burning Dash.');
state = setup(); state.players.P1.pyroCharges = 1; burn(state, 'P1'); state.players.P2.position = cell('G7');
state = step(step(state, { type: 'dash', playerId: 'P1' }), { type: 'move', playerId: 'P1', to: cell('E2') });
assert.deepEqual(state.players.P1.position, cell('E2')); assert.equal(state.activePlayerId, 'P1');
assert.equal(state.phase, 'finishing-fyrebanks-dash'); assert.equal(state.players.P1.visualMovement?.fyrebanksDash, true);
assert.equal(step(state, { type: 'finish-fyrebanks-dash', playerId: 'P1' }).activePlayerId, 'P2', 'Spending all controlled Dash MOV ends the turn after landing.');

state = setup(); state.players.P1.pyroCharges = 1;
state.players.P1.hand.push({ instanceId: 'dash-cost', cardId: 'attack-2' });
state = step(state, { type: 'dash', playerId: 'P1' });
state = step(state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'dash-cost' });
assert.equal(state.fyrebanksControlledBurningDash, undefined);
assert.equal(step(state, { type: 'end-turn', playerId: 'P1' }).activePlayerId, 'P2', 'A normal card payment skips the landing.');

state = setup(); burn(state, 'P2', 3);
for (let index = 0; index < 3; index++) assert.ok(absorbFlames(state, 'P1'));
assert.equal(state.players.P1.pyroCharges, 0);
state = step(state, { type: 'dash', playerId: 'P1' });
assert.notEqual(state.phase, 'dashing', 'Previously gained but discharged Charges do not qualify for controlled Dash.');

const root = new THREE.Group(); updatePyroChargeVisuals(root, 2, 1000);
const aura = root.getObjectByName('PyroChargeAura')!;
assert.equal(aura.children.filter((orb) => orb.visible).length, 2);
const positions = aura.children.map((orb) => orb.position.clone());
updatePyroChargeVisuals(root, 2, 1500);
assert.ok(aura.children.some((orb, index) => !orb.position.equals(positions[index])));
assert.notEqual(aura.children[0].position.y, aura.children[1].position.y, 'Each fireball has an independent irregular orbit.');
updatePyroChargeVisuals(root, 0, 2000); assert.equal(aura.visible, false);
updatePyroChargeVisuals(root, 3, 2500, false); assert.equal(aura.visible, false);
let disposed = 0; aura.userData.geometry.addEventListener('dispose', () => disposed++); aura.userData.material.addEventListener('dispose', () => disposed++);
disposePyroChargeVisuals(root); assert.equal(disposed, 2); assert.equal(root.children.length, 0);

// The plume leaves its source, follows a moving chest and ends inside it, including at distance zero.
const flamePlume = new AbsorbFlamesVisual();
for (const [source, via, fromGround] of [
  [new THREE.Vector3(0, .2, 0), [new THREE.Vector3(0, 1.3, 2)], true],
  [new THREE.Vector3(0, 1.4, 0), [], false],
  [new THREE.Vector3(3, .2, 0), [], true],
] as const) {
  const chest = new THREE.Vector3(3, 1.4, 0);
  const plume = flamePlume.group.children[0] as THREE.Mesh<THREE.BufferGeometry>;
  const centers = plume.geometry.getAttribute('position');
  const end = () => new THREE.Vector3().fromBufferAttribute(centers, 40 * 2);
  flamePlume.start({ source: () => source, chest: () => chest, via: [...via], fromGround }, 1000);
  assert.equal(plume.visible, false, 'Fire gathers before the plume leaves.');
  flamePlume.update(1430); assert.equal(plume.visible, true);
  assert.ok(end().distanceTo(source) < .2, 'The plume starts at the absorbed fire.');
  chest.x += .5;
  assert.equal(flamePlume.update(flamePlume.impactAt - 1), false);
  assert.ok(end().distanceTo(chest) < .05, 'The plume ends in the live chest.');
  assert.ok([...centers.array].every(Number.isFinite));
  assert.equal(flamePlume.update(flamePlume.impactAt + 1000), true); flamePlume.stop();
}
flamePlume.dispose();

// Both combat presentations wait for all pre-combat fire; a generic hit moves with them.
{
  const mainSource = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('main.ts', mainSource, ts.ScriptTarget.Latest, true);
  const hold = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === 'holdCombatForAbsorption')!.getText(ast);
  const context: Record<string, any> = { pendingFlurryAttack: { startsAt: 1001 }, genericCombatImpactAt: 1421, postCombatVisualNotBefore: 1500, POST_COMBAT_VISUAL_DELAY_MS: 500,
    preCombatFire: new Set(['absorb', 'discharge']),
    fireboltAnimations: [{ animationId: 'absorb', visual: { impactAt: 2500 } }, { animationId: 'discharge', visual: { impactAt: 3200 } }, { animationId: 'other', visual: { impactAt: 9000 } }] };
  runInNewContext(ts.transpile(hold, { target: ts.ScriptTarget.ES2022 }), context);
  context.holdCombatForAbsorption(1016); context.holdCombatForAbsorption(1032);
  assert.equal(context.pendingFlurryAttack.startsAt, 3200); assert.equal(context.genericCombatImpactAt, 3620); assert.equal(context.postCombatVisualNotBefore, 3700);
  context.holdCombatForAbsorption(3200); assert.equal(context.pendingFlurryAttack.startsAt, 3200, 'Arrival releases combat.');
}

// Actual queue code: the reveal hides nothing, and discharge never overtakes its absorption.
{
  const mainSource = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('main.ts', mainSource, ts.ScriptTarget.Latest, true);
  const extract = (name: string) => ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name)!.getText(ast);
  for (const preCombat of [true, false]) {
    const started: string[] = [];
    let impactPending = true;
    const at = { x: 3, y: 1 };
    const context: Record<string, any> = {
      performance: { now: () => 1000 }, burningTransitionsPending: false, combatRevealWasVisible: false,
      preCombatFire: new Set(), fyrebanksCastCues: new Map(), DRAGON_CLAWS_CLIP: 'claws', heldAbsorptionTiles: new Set(), pendingRayOfFire: new Map(), processedSpellProjectiles: new Set(),
      combatAnimationImpactPending: () => impactPending, cellLabel: () => 'C2',
      startAbsorbFlamesVisual: (event: { id: string }) => started.push(event.id), startFireSpellVisual: (event: { id: string }) => started.push(event.id),
      gameState: { combatReveal: preCombat ? {} : null, spellProjectiles: [
        { id: 'absorb', style: 'absorb-flames', from: at, to: at, path: [at] },
        { id: 'discharge', style: 'pyro-discharge', afterProjectileId: 'absorb', from: at, to: at, path: [at] },
      ] },
    };
    runInNewContext(ts.transpile(['absorbedBodyId', 'syncSpellProjectiles'].map(extract).join('\n'), { target: ts.ScriptTarget.ES2022 }), context);
    context.syncSpellProjectiles();
    assert.deepEqual(started, []); assert.equal(context.burningTransitionsPending, true, 'Deferred absorption retries every frame.');
    assert.deepEqual([...context.heldAbsorptionTiles], ['C2'], 'Ground fire remains until it is drawn in.');
    context.gameState.combatReveal = null;
    context.syncSpellProjectiles();
    assert.deepEqual(started, preCombat ? ['absorb', 'discharge'] : [], 'Only pre-combat absorption precedes the hit.');
    impactPending = false; context.syncSpellProjectiles(); context.syncSpellProjectiles();
    assert.deepEqual(started, ['absorb', 'discharge'], 'Each effect starts exactly once.');
    assert.equal(context.heldAbsorptionTiles.size, 0);
    assert.deepEqual([...context.preCombatFire], preCombat ? ['absorb', 'discharge'] : []);
  }
}

const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('main.ts', main, ts.ScriptTarget.Latest, true);
const renderer = parsed.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === 'renderFighter')!;
const output = { dataset: {}, className: '', innerHTML: '', style: { setProperty() {} }, querySelector() { return null; } };
const hudState = setup(); hudState.players.P1.pyroCharges = 2;
const code = ts.transpileModule(renderer.getText(parsed), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const render = runInNewContext(code + '\nrenderFighter;', { gameState: hudState, byId: () => output, playerUiColor: () => '#fff', combatImpactUiDeferred: () => false, renderHudPortrait: () => {}, characterProfile: () => '', orkkLookFor: () => 'classic', playerAbilityIcon: () => '', playerStatusIcons: () => '', escapeHtml: (value: string) => value });
render('P1', 1); assert.match(output.innerHTML, /Pyro Charges: 2\/3/); assert.equal((output.innerHTML.match(/class="filled"/g) ?? []).length, 2);
console.log('Pyro Charges checks passed: routing, nearest/ties, transfer, healing, discharge/no target, controlled Dash, no incidental charges, HUD and visuals.');
