import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, type BoardObject, type CharacterId, type GameState } from '../shared/game.ts';

const blockedAdjacentCells = [
  { x: 2, y: 3 },
  { x: 3, y: 1 },
  { x: 3, y: 3 },
  { x: 4, y: 1 },
  { x: 4, y: 3 },
];

function column(position: { x: number; y: number }, index: number): BoardObject {
  return { id: `tomb-block-column-${index}`, name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position };
}

function setup(objects: BoardObject[], attacker: CharacterId = 'shinobi'): GameState {
  const state = createHotseatTestState(true, attacker, 2, 'wreckna');
  state.players.P1.position = { x: 2, y: 2 };
  state.players.P2.position = { x: 3, y: 2 };
  state.objects = [...objects, ...blockedAdjacentCells.map(column)];
  state.players.P1.hand = [{ instanceId: 'tomb-block-priority-attack', cardId: 'attack-2' }];
  state.players.P2.hand = [{ instanceId: 'tomb-block-priority-defense', cardId: 'tomb-block' }];
  return state;
}

function resolveTombBlock(state: GameState): GameState {
  const attack = applyCommand(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'tomb-block-priority-attack', targetId: 'P2' });
  assert.equal(attack.ok, true, 'The Tomb Block priority scenario starts combat.');
  const defense = applyCommand(attack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'tomb-block-priority-defense' });
  assert.equal(defense.ok, true, 'Tomb Block resolves.');
  const deferred = defense.state.combatReveal?.deferredAfterCombatState;
  return deferred ? JSON.parse(deferred) as GameState : defense.state;
}

const infusedObject: BoardObject = {
  id: 'protected-phylactery',
  name: 'Infused Wooden Box',
  kind: 'wooden-box',
  hp: 3,
  maxHp: 3,
  position: { x: 2, y: 1 },
  phylacteryType: 'might',
  phylacteryOwnerId: 'P2',
};
const ordinaryObject: BoardObject = {
  id: 'ordinary-object',
  name: 'Wooden Box',
  kind: 'wooden-box',
  hp: 3,
  maxHp: 3,
  position: { x: 4, y: 2 },
};
const occupiedTomb: BoardObject = {
  id: 'existing-tomb', name: "Wreckna's Tomb", kind: 'tomb', ownerId: 'P2', hp: 3, maxHp: 3,
  position: { x: 2, y: 1 },
};

const originalRandom = Math.random;
try {
  Math.random = () => 0;
  const prioritized = resolveTombBlock(setup([infusedObject, ordinaryObject]));
  assert.ok(prioritized.objects.some((object) => object.id === infusedObject.id), 'Tomb Block preserves an infused Object when another eligible Square exists.');
  assert.equal(prioritized.objects.some((object) => object.id === ordinaryObject.id), false, 'Tomb Block may replace a non-infused Object instead.');
  assert.ok(prioritized.objects.some((object) => object.kind === 'tomb' && object.position.x === ordinaryObject.position.x && object.position.y === ordinaryObject.position.y), 'The Tomb spawns on the prioritized non-infused Square.');

  const fallback = resolveTombBlock(setup([infusedObject, column({ x: 4, y: 2 }, 99)]));
  assert.equal(fallback.objects.some((object) => object.id === infusedObject.id), false, 'An infused Object remains the last-resort target when no other eligible Square exists.');
  assert.ok(fallback.objects.some((object) => object.kind === 'tomb' && object.position.x === infusedObject.position.x && object.position.y === infusedObject.position.y), 'The last-resort Tomb uses the only eligible Square.');

  const sparedTomb = resolveTombBlock(setup([occupiedTomb, ordinaryObject]));
  assert.ok(sparedTomb.objects.some((object) => object.id === occupiedTomb.id), 'Tomb Block prefers replacing another Object over an existing Tomb.');
  assert.equal(sparedTomb.objects.some((object) => object.id === ordinaryObject.id), false);

  const sparedInfusedTomb = resolveTombBlock(setup([{ ...occupiedTomb, phylacteryType: 'might', phylacteryOwnerId: 'P2' }, ordinaryObject]));
  assert.ok(sparedInfusedTomb.objects.some((object) => object.id === occupiedTomb.id), 'An infused Tomb is also deprioritized.');
} finally {
  Math.random = originalRandom;
}

const defendedTomb = { ...occupiedTomb, position: { x: 3, y: 2 } };
const entombed = setup([defendedTomb], 'orkk');
entombed.players.P1.rageStacks = 3;
entombed.players.P2.wrecknaInsideTombId = defendedTomb.id;
entombed.players.P2.necronomiconTombDefenseActive = true;
const tombCombat = resolveTombBlock(entombed);
assert.equal(tombCombat.objects.some((object) => object.id === defendedTomb.id), false, 'Rage boosts the Attack Value enough to destroy the defended Tomb.');
assert.equal(tombCombat.players.P2.hp, entombed.players.P2.hp, 'The defended Tomb protects Wreckna from Damage.');
assert.equal(tombCombat.players.P1.rageStacks, 3, 'Da Orkk retains Rage when attacking a defended Tomb.');

const exposed = setup([], 'orkk');
exposed.players.P1.rageStacks = 3;
const characterCombat = resolveTombBlock(exposed);
assert.equal(characterCombat.players.P1.rageStacks, 0, 'Tomb Block outside a Tomb still consumes Rage on a character attack.');

console.log('Tomb Block checks passed.');
