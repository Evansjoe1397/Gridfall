import assert from 'node:assert/strict';
import { applyCommand, armDaWizPath, armDaWizPreview, createHotseatTestState, shieldRecallEnemyCount, type BoardObject, type Cell, type GameCommand, type GameState } from '../shared/game.ts';

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const box = (id: string, position: Cell, kind: 'wooden-box' | 'wall-pillar' | 'tomb' = 'wooden-box'): BoardObject => ({ id, name: id, kind, position, hp: 3, maxHp: 3 });
function setup(source: Cell, target: Cell, enemy: Cell) {
  const state = createHotseatTestState(true, 'orkk', 2, 'spectre');
  Object.assign(state, { phase: 'choosing-arm-da-wiz-target', activePlayerId: 'P1', elevations: {} });
  state.players.P1.position = target; state.players.P1.shieldEquipped = false;
  state.players.P2.position = enemy; state.players.P2.hp = 20;
  state.objects = [{ id: 'shield', name: 'Iron Shield', kind: 'orkk-shield', ownerId: 'P1', hp: 3, maxHp: 3, position: source }];
  state.armDaWiz = { casterId: 'P1', level: 2, range: 16, canCreate: true, canRecall: true, undo: null };
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function assertNoSqueeze(state: GameState, path: Cell[]) {
  let previous = state.objects.find(o => o.id === 'shield')!.position;
  const solid = (cell: Cell) => state.objects.some(o => o.id !== 'shield' && !(o.kind === 'spectre-replica' && o.ownerId !== 'P1') && same(o.position, cell));
  for (const next of path) {
    assert.equal(Math.max(Math.abs(next.x - previous.x), Math.abs(next.y - previous.y)), 1);
    if (next.x !== previous.x && next.y !== previous.y) {
      assert.ok(!(solid({ x: next.x, y: previous.y }) && solid({ x: previous.x, y: next.y })), 'Never cross the seam between diagonal Objects');
    }
    previous = next;
  }
}

// Mirror the crate/column diagonal gap in all four orientations. The minimum
// legal route is four steps; an enemy-crossing four-step alternative exists.
const rotate = (cell: Cell): Cell => ({ x: 4 - (cell.y - 3), y: 3 + (cell.x - 4) });
let source = { x: 3, y: 3 }, target = { x: 5, y: 5 }, enemy = { x: 4, y: 4 };
let sideA = { x: 4, y: 3 }, sideB = { x: 3, y: 4 };
for (let orientation = 0; orientation < 4; orientation++) {
  for (const level of [1, 2, 3]) {
    const state = setup(source, target, enemy); state.armDaWiz!.level = level;
    state.objects.push(box('crate', sideA), box('column', sideB, 'wall-pillar'));
    const before = JSON.stringify(state);
    const preview = armDaWizPreview(state, 'shield'); assert.ok(preview);
    assert.equal(preview.path.length, 4, 'Use the shortest legal obstacle detour');
    assert.ok(preview.path.some(cell => same(cell, enemy)), 'Prefer the enemy-crossing shortest route');
    assertNoSqueeze(state, preview.path); assert.equal(JSON.stringify(state), before, 'Preview is read-only');
    assert.deepEqual(armDaWizPreview(state, 'shield'), preview, 'Ties are deterministic');
    const result = applyCommand(state, { type: 'arm-da-wiz-target', playerId: 'P1', objectId: 'shield' }); assert.ok(result.ok);
    const flight = result.state.objectPushAnimations.find(event => event.objectId === 'shield' && event.equipPlayerId === 'P1');
    assert.deepEqual(flight?.path, preview.path, 'The authoritative flight follows the preview');
    assert.equal(20 - result.state.players.P2.hp, preview.hits.reduce((sum, hit) => sum + hit.damage, 0));
    assert.equal(result.state.players.P1.shieldEquipped, true);
    state.armDaWiz!.range = 3; assert.equal(armDaWizPreview(state, 'shield'), null, 'A blocked shortcut cannot defeat the range limit');
    assert.equal(armDaWizPath(state, state.objects[0], target, 16, { breaksTombs: false }).length, 4, 'Combat recalls share the corner rule');
  }
  source = rotate(source); target = rotate(target); enemy = rotate(enemy); sideA = rotate(sideA); sideB = rotate(sideB);
}

// Straight and zigzag paths are equally short. Enemy contact wins over a
// cosmetic preference for fewer diagonals; it never justifies a longer trip.
let state = setup({ x: 1, y: 3 }, { x: 5, y: 3 }, { x: 3, y: 4 });
let path = armDaWizPath(state, state.objects[0], state.players.P1.position, 16);
assert.equal(path.length, 4); assert.ok(path.some(cell => same(cell, state.players.P2.position)));
state.players.P2.position = { x: 3, y: 6 };
path = armDaWizPath(state, state.objects[0], state.players.P1.position, 16);
assert.equal(path.length, 4); assert.ok(!path.some(cell => same(cell, state.players.P2.position)), 'Do not extend a route merely to hit an enemy');

// The shield can cross C2 on a three-step route, but the direct pull from C2 to B1 hits the crate.
for (const level of [1, 2, 3]) {
  state = setup({ x: 4, y: 1 }, { x: 1, y: 0 }, { x: 3, y: 1 });
  state.armDaWiz!.level = level;
  state.armDaWiz!.range = 3;
  state.objects.push(box('crate', { x: 2, y: 0 }));
  const preview = armDaWizPreview(state, 'shield');
  assert.equal(preview?.path.length, 3);
  assert.equal(preview.hits[0]?.pulls, true, 'The returning shield crosses C2');
  const command = { type: 'arm-da-wiz-target', playerId: 'P1', objectId: 'shield' } as const;
  const result = step(state, command);
  assert.deepEqual(result.players.P2.position, { x: 2, y: 1 }, 'Pull to B2 when B1 is blocked');
  assert.deepEqual(result.objectPushAnimations.find(event => event.equipPlayerId === 'P1')?.path, preview.path);

  // The shield can fly through the replica on B2, which is already adjacent to Da Orkk.
  state.objects.push(
    { id: 'replica', name: 'Replica', kind: 'spectre-replica', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 2, y: 1 } },
    box('crate-b3', { x: 2, y: 2 }),
  );
  assert.deepEqual(step(state, command).players.P2.position, { x: 3, y: 1 }, 'Stay put when every closer square is blocked');
}

// Even when both flanking Objects can be broken on entry, the Shield cannot
// pass between them without entering either Square.
state = setup({ x: 1, y: 0 }, { x: 2, y: 1 }, { x: 8, y: 7 });
state.objects.push(box('tomb-a', { x: 2, y: 0 }, 'tomb'), box('tomb-b', { x: 1, y: 1 }, 'tomb'));
path = armDaWizPath(state, state.objects[0], state.players.P1.position, 16);
assert.equal(path.length, 2); assertNoSqueeze(state, path);
assert.deepEqual(armDaWizPath(state, state.objects[0], state.players.P1.position, 16, { breaksTombs: false }), []);
state.objects[1].kind = 'wall-pillar'; state.objects[2].kind = 'wooden-box';
assert.deepEqual(armDaWizPath(state, state.objects[0], state.players.P1.position, 16), [], 'A fully closed corner is unreachable');

// Prefer the route crossing both enemy characters when that remains shortest.
state = createHotseatTestState(true, 'orkk', 3, 'spectre');
state.objects = [{ id: 'shield', name: 'Shield', kind: 'orkk-shield', ownerId: 'P1', hp: 3, maxHp: 3, position: { x: 1, y: 3 } }];
state.players.P1.position = { x: 5, y: 3 }; state.players.P2.position = { x: 3, y: 4 }; state.players.P3!.position = { x: 4, y: 3 };
path = armDaWizPath(state, state.objects[0], state.players.P1.position, 16);
assert.equal(path.length, 4); assert.equal(shieldRecallEnemyCount(state, 'P1', path), 2);

// Automatic combat recalls must obey the same route as the manual Perk.
for (const cardId of ['shield-bash', 'mana-baryer', 'arcane-shield'] as const) {
  state = setup({ x: 3, y: 3 }, { x: 5, y: 5 }, { x: 4, y: 4 });
  state.objects.push(box('crate', { x: 4, y: 3 }), box('column', { x: 3, y: 4 }, 'wall-pillar'));
  const expected = armDaWizPath(state, state.objects[0], state.players.P1.position, 16, { breaksTombs: false });
  state.phase = 'active'; state.armDaWiz = null;
  state.players.P1.hand = [{ instanceId: 'recall', cardId }]; state.players.P2.hand = [{ instanceId: 'attack', cardId: 'attack-2' }];
  if (cardId === 'shield-bash') {
    state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'recall', targetId: 'P2' });
    state = step(state, { type: 'pass-defense', playerId: 'P2' });
  } else {
    state.activePlayerId = 'P2';
    state = step(state, { type: 'attack', playerId: 'P2', cardInstanceId: 'attack', targetId: 'P1' });
    state = step(state, { type: 'defend', playerId: 'P1', cardInstanceId: 'recall' });
  }
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  state = step(state, { type: 'ack-combat', playerId: 'P2' });
  const flight = state.objectPushAnimations.find(event => event.objectId === 'shield' && event.equipPlayerId === 'P1');
  assert.deepEqual(flight?.path, expected, `${cardId} shares the shortest valid enemy-crossing route`);
}
console.log('Shield recall routing passed: corner rules, shortest detours, enemy-first ties, alternate pull squares, range limits, Tomb gaps, combat recalls, multiple enemies and preview parity.');
