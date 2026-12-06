import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, effectiveAttackRange, type CardTypeId, type GameState, type PlayerState } from '../shared/game.ts';
import { johnAttackAnimation, johnAttackUsesProjectile } from '../src/johnChristLocomotion.ts';

function resolveJohnAttack(cardId: CardTypeId, targetX = 4, hp = 14, stack = true): GameState {
  const state = createHotseatTestState(true, 'john-christ', 2, 'dummy');
  (state as GameState & { simultaneousCombatStack: boolean }).simultaneousCombatStack = stack;
  state.objects = [];
  state.players.P1.hp = hp;
  state.players.P1.position = { x: 2, y: 2 };
  state.players.P2.position = { x: targetX, y: 2 };
  state.players.P1.hand = [{ instanceId: `${cardId}-presentation`, cardId }];
  state.players.P2.hand = [];
  const attack = applyCommand(state, { type: 'attack', playerId: 'P1', cardInstanceId: `${cardId}-presentation`, targetId: 'P2' });
  assert.equal(attack.ok, true);
  if (!attack.ok) throw new Error(attack.error);
  const combat = applyCommand(attack.state, { type: 'pass-defense', playerId: 'P2' });
  assert.equal(combat.ok, true);
  if (!combat.ok) throw new Error(combat.error);
  const firstAck = applyCommand(combat.state, { type: 'ack-combat', playerId: 'P1' });
  assert.equal(firstAck.ok, true);
  if (!firstAck.ok) throw new Error(firstAck.error);
  const secondAck = applyCommand(firstAck.state, { type: 'ack-combat', playerId: 'P2' });
  assert.equal(secondAck.ok, true);
  if (!secondAck.ok) throw new Error(secondAck.error);
  return secondAck.state;
}

const cleanse = resolveJohnAttack('cleanse');
assert(cleanse.players.P2.hand.some((card) => card.cardId === 'burning'));
assert(cleanse.spellProjectiles.some((event) => event.style === 'cleanse-immolate' && event.targetId === 'P2'));
assert.equal(johnAttackAnimation('cleanse'), 'Cleanse');
assert.equal(johnAttackUsesProjectile('cleanse'), false);

function cleanseFixture(character: PlayerState['character'], stack = true) {
  const state = createHotseatTestState(true, 'john-christ', 2, character);
  (state as GameState & { simultaneousCombatStack: boolean }).simultaneousCombatStack = stack;
  state.objects = [];
  state.players.P1.position = { x: 2, y: 2 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId: 'cleanse' }];
  state.players.P2.position = { x: 4, y: 2 };
  state.players.P2.hand = [];
  return state;
}

function respondToCleanse(state: GameState, defense: CardTypeId | null = null) {
  if (defense) state.players.P2.hand.push({ instanceId: 'defense', cardId: defense });
  const attack = applyCommand(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  assert.ok(attack.ok);
  const response = applyCommand(attack.state, defense
    ? { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' }
    : { type: 'pass-defense', playerId: 'P2' });
  assert.ok(response.ok);
  return response.state;
}

for (const stack of [true, false]) {
  for (const defense of [null, 'mana-shield', 'spellblock'] as const) {
    const state = cleanseFixture('magician', stack);
    const target = state.players.P2;
    target.manaShieldAbsorption = 2;
    target.manaPoints = 2;
    target.manaMode = 'consume';
    target.grimoireMoveBonus = 1;
    target.freeMoveUsed = true;
    target.appleMovementRemaining = 1;
    target.movementRemaining = 3;
    target.hand = [{ instanceId: 'headache', cardId: 'headache' }];
    const response = respondToCleanse(state, defense);
    const defender = response.players.P2;
    const blocked = defense === 'spellblock';
    assert.equal(defender.hand.some((card) => card.instanceId === 'headache'), true);
    assert.equal(defender.manaShieldAbsorption, blocked ? 2 : 0);
    assert.equal(defender.manaPoints, defense === 'mana-shield' ? 0 : 2);
    assert.equal(defender.manaMode, 'consume');
    assert.equal(defender.movementRemaining, blocked ? 3 : 1);
    assert.equal(response.pendingAttack?.manaShieldCreated, undefined);
    assert.equal(defender.hand.some((card) => card.cardId === 'burning'), false);
    const firstAck = applyCommand(response, { type: 'ack-combat', playerId: 'P1' });
    assert.ok(firstAck.ok);
    const resolved = applyCommand(firstAck.state, { type: 'ack-combat', playerId: 'P2' });
    assert.ok(resolved.ok);
    assert.equal(resolved.state.players.P2.hand.some((card) => card.cardId === 'burning'), !blocked);
    if (!defense) assert.equal(resolved.state.players.P2.hp, target.hp - 1, 'Cleanse dispels Mana Shield before combat damage.');
  }
}

{
  const state = cleanseFixture('shinobi');
  Object.assign(state.players.P2, { lightsaberBuff: true, lightsaberStacks: 2, lightsaberMovementProtection: true, highgroundAdvantageBuff: true });
  const response = respondToCleanse(state, 'defend-1');
  const target = response.players.P2;
  assert.equal(target.lightsaberBuff, false);
  assert.equal(target.lightsaberStacks, 0);
  assert.equal(target.lightsaberMovementProtection, false);
  assert.equal(target.highgroundAdvantageBuff, false);
  assert.equal(response.combatReveal?.defendTotal, 1, 'Cleanse removes the Lightsaber defense bonus before combat.');
}

{
  const state = cleanseFixture('orkk');
  state.players.P2.rageStacks = 3;
  const target = respondToCleanse(state, 'defend-1').players.P2;
  assert.equal(target.rageStacks, 3);
  assert.equal(target.shieldEquipped, true);
}

{
  const state = cleanseFixture('merylin');
  Object.assign(state.players.P2, {
    merylinSummonActive: true, merylinSummonedDefenseBonus: 1, carianReturnNextDefend: true,
    windwalkerMoveBonus: 2, windwalkerUnrestrictedMovement: true, barbarianNextAttackBonus: 2, spellsingerExtraAttacks: 1,
  });
  const response = respondToCleanse(state, 'defend-1');
  const target = response.players.P2;
  assert.equal(target.merylinSummonActive, true);
  assert.equal(target.merylinSummonedDefenseBonus, 0);
  assert.equal(target.carianReturnNextDefend, false);
  assert.equal(target.windwalkerMoveBonus, 0);
  assert.equal(target.windwalkerUnrestrictedMovement, false);
  assert.equal(target.barbarianNextAttackBonus, 0);
  assert.equal(target.spellsingerExtraAttacks, 0);
  assert.equal(response.combatReveal?.defendTotal, 1, 'Cleanse removes Carian Stance’s defense bonus before combat.');
  assert.ok(target.discard.some((card) => card.instanceId === 'defense'));
}

{
  const state = cleanseFixture('john-christ');
  state.players.P2.stoicShell = true;
  state.players.P2.hand = [
    { instanceId: 'faith', cardId: 'blessing-faith' },
    { instanceId: 'shield', cardId: 'blessing-shield' },
  ];
  const response = respondToCleanse(state);
  assert.equal(response.players.P2.stoicShell, false);
  assert.ok(!response.players.P2.hand.some((card) => card.instanceId === 'faith' || card.instanceId === 'shield'));
  assert.ok(response.combatReveal && !response.combatReveal.blessingFaith);
}

{
  const state = cleanseFixture('fyrebanks');
  state.players.P2.flameWard = { level: 3, triggered: false };
  state.players.P2.pyroCharges = 1;
  const previousRange = effectiveAttackRange(state, state.players.P2);
  const response = respondToCleanse(state);
  assert.equal(response.players.P2.flameWard, undefined);
  assert.equal(effectiveAttackRange(response, response.players.P2), previousRange - 1);
  assert.equal(response.players.P2.pyroCharges, 1);
}

const repent = resolveJohnAttack('repent', 3);
assert(repent.spellProjectiles.some((event) => event.style === 'cleanse-immolate' && event.targetId === 'P2'));
assert.equal(repent.spellProjectiles.filter((event) => event.style === 'cleanse-immolate' && event.targetId === 'P2').length, 1, 'Adjacent targets get one impact, not overlapping duplicate fire.');
assert(repent.spellProjectiles.some((event) => event.style === 'repent-fire' && event.to.x === 2 && event.to.y === 2));
const distantRepent = resolveJohnAttack('repent', 5);
assert(distantRepent.spellProjectiles.some((event) => event.style === 'cleanse-immolate' && event.targetId === 'P2'), 'A distant target still receives the immolation impact.');
assert.equal(distantRepent.players.P2.hp, repent.players.P2.hp + 2, 'Distant impact does not add adjacent-area damage.');
assert.equal(distantRepent.players.P1.hp, repent.players.P1.hp);
assert.equal(distantRepent.players.P1.spiritForm, true, 'Self-damage enters Spirit Form.');
assert.equal(johnAttackAnimation('repent'), 'Cleanse');
assert.equal(johnAttackUsesProjectile('repent'), false);

for (const stack of [true, false]) {
  const lethal = resolveJohnAttack('repent', 3, 1, stack);
  const surviving = resolveJohnAttack('repent', 3, 2, stack);
  assert.equal(lethal.players.P1.hp, 0);
  assert.equal(lethal.players.P2.hp, lethal.players.P2.maxHp - 1, 'Lethal self-damage leaves only ordinary combat Damage');
  assert.equal(lethal.spellProjectiles.some((event) => event.style === 'repent-fire' || event.style === 'cleanse-immolate'), false, 'No area animation if John dies');
  assert.equal(surviving.players.P1.hp, 1);
  assert.equal(surviving.players.P2.hp, surviving.players.P2.maxHp - 3);
}

for (const hp of [1, 2]) {
  const initial = createHotseatTestState(true, 'john-christ', 2, 'dummy');
  initial.objects = [{ id: 'repent-box', kind: 'box', name: 'Wooden Box', hp: 3, maxHp: 3, position: { x: 2, y: 3 } }];
  initial.players.P1.position = { x: 2, y: 2 };
  initial.players.P2.position = { x: 3, y: 2 };
  initial.players.P1.hp = hp;
  initial.players.P1.hand = [{ instanceId: 'repent-object', cardId: 'repent' }];
  const attack = applyCommand(initial, { type: 'attack', playerId: 'P1', cardInstanceId: 'repent-object', targetId: 'repent-box', targetKind: 'object' });
  assert.ok(attack.ok);
  if (!attack.ok) throw new Error(attack.error);
  assert.equal(attack.state.players.P1.hp, hp - 1);
  assert.equal(attack.state.players.P2.hp, initial.players.P2.hp - (hp > 1 ? 2 : 0), 'Object Attack area Damage requires survival');
  assert.equal(attack.state.spellProjectiles.some((event) => event.style === 'repent-fire'), hp > 1, 'Object Attack flames require survival');
}

const mindBlast = createHotseatTestState(true, 'john-christ', 2, 'dummy');
mindBlast.objects = [];
mindBlast.players.P1.position = { x: 2, y: 2 };
mindBlast.players.P2.position = { x: 4, y: 2 };
mindBlast.players.P1.spellEcho = [{ instanceId: 'mind-blast-presentation', cardId: 'mind-blast' }, null, null];
mindBlast.players.P2.hand = [];
const mindBlastPlayed = applyCommand(mindBlast, { type: 'use-echo-perk', playerId: 'P1', position: 1 });
assert.equal(mindBlastPlayed.ok, true);
if (!mindBlastPlayed.ok) throw new Error(mindBlastPlayed.error);
const mindBlastTargeted = applyCommand(mindBlastPlayed.state, { type: 'arcane-missle-target', playerId: 'P1', targetId: 'P2' });
assert.equal(mindBlastTargeted.ok, true);
if (!mindBlastTargeted.ok) throw new Error(mindBlastTargeted.error);
assert(mindBlastTargeted.state.spellProjectiles.some((event) => event.style === 'mind-blast' && event.targetId === 'P2'));

console.log('John Cleanse, Repent, and Mind Blast presentation checks passed.');
