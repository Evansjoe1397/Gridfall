import assert from 'node:assert/strict';
import { applyCommand, armDaWizPath, armDaWizPreview, createHotseatTestState, createWrecknaTomb } from '../shared/game.ts';

for (const level of [1, 2, 3]) {
  const state = createHotseatTestState(true, 'orkk', 2, 'spectre');
  state.players.P1.position = { x: 5, y: 1 };
  state.players.P2.position = { x: 2, y: 1 };
  state.players.P2.hp = 20;
  state.objects = [
    { id: 'shield', name: 'Iron Shield', kind: 'orkk-shield', ownerId: 'P1', hp: 3, maxHp: 3, position: { x: 1, y: 1 } },
    { id: 'replica', name: 'Replica', kind: 'spectre-replica', ownerId: 'P2', hp: 999, maxHp: 999, position: { x: 3, y: 1 } },
  ];
  state.activePlayerId = 'P1';
  state.phase = 'choosing-arm-da-wiz-target';
  state.armDaWiz = { casterId: 'P1', level, range: 16, canCreate: true, canRecall: true, undo: null };
  const before = structuredClone(state);
  const preview = armDaWizPreview(state, 'shield');
  assert.ok(preview);
  assert.deepEqual(state, before, 'Hover must not mutate the match.');
  assert.deepEqual(armDaWizPreview(state, 'shield'), preview);
  assert.deepEqual(preview.path, armDaWizPath(state, state.objects[0], state.players.P1.position, 16));
  assert.equal(preview.hits.length, 2, 'Enemy tiles are highlighted for pulls at every level.');
  assert.deepEqual(preview.hits.map((hit) => hit.pathIndex), [0, 1]);
  assert.ok(preview.hits.every((hit) => hit.pulls));
  if (level === 1) assert.ok(preview.hits.every((hit) => hit.damage === 0));
  if (level >= 2) {
    assert.deepEqual(preview.hits.map((hit) => hit.pathIndex), [0, 1]);
    assert.ok(preview.hits.every((hit) => hit.damage === 1));
  }
  const actual = applyCommand(state, { type: 'arm-da-wiz-target', playerId: 'P1', objectId: 'shield' });
  assert.ok(actual.ok);
  assert.equal(before.players.P2.hp - actual.state.players.P2.hp, preview.hits.reduce((sum, hit) => sum + hit.damage, 0));
  state.armDaWiz.range = 1;
  assert.equal(armDaWizPreview(state, 'shield'), null, 'Unreachable shields have no preview.');
  assert.equal(armDaWizPreview(before, 'replica'), null, 'Only owned Iron Shields are eligible.');
}
for (const damaged of [false, true]) for (const [level, occupied] of [[1, false], [1, true], [2, true], [3, true]] as const) {
  const state = createHotseatTestState(true, 'orkk', 2, 'wreckna');
  state.objects = [];
  state.elevations = {};
  state.players.P1.position = { x: 1, y: 1 };
  state.players.P1.shieldEquipped = true;
  state.players.P2.position = { x: 7, y: 7 };
  state.players.P2.hp = 20;
  const target = { x: 3, y: 1 };
  const tomb = createWrecknaTomb(state, 'P2', target)!;
  if (damaged) Object.assign(tomb, { hp: 1, maxHp: 2 });
  if (occupied) {
    state.players.P2.position = target;
    state.players.P2.wrecknaInsideTombId = tomb.id;
  }
  state.phase = 'choosing-arkane-arow-target';
  state.arkaneArow = { casterId: 'P1', level, range: 3, undo: null };
  const result = applyCommand(state, { type: 'arkane-arow-target', playerId: 'P1', to: target });
  assert.ok(result.ok);
  assert.equal(result.state.objects.some((object) => object.id === tomb.id), !damaged, 'A thrown Shield is one collision; the second one breaks the Tomb.');
  assert.deepEqual(result.state.objects.find((object) => object.kind === 'orkk-shield')?.position, { x: 2, y: 1 });
  assert.equal(result.state.players.P2.hp, 20);
  if (occupied) {
    assert.equal(result.state.players.P2.wrecknaInsideTombId, damaged ? null : tomb.id);
    assert.deepEqual(result.state.players.P2.position, target);
  }
  const flight = result.state.objectPushAnimations.find((event) => event.collisionTargetId === tomb.id);
  assert.ok(flight?.collided);
  assert.equal(result.state.objectPushAnimations.find((event) => (damaged ? event.destroy : event.boxDamaged) && event.objectId === tomb.id)?.triggerAnimationId, flight.id);
}

for (const level of [1, 2, 3]) {
  const state = createHotseatTestState(true, 'orkk', 2, 'wreckna');
  state.objects = [{ id: 'shield', name: 'Iron Shield', kind: 'orkk-shield', ownerId: 'P1', hp: 3, maxHp: 3, position: { x: 1, y: 1 } }];
  state.elevations = {};
  state.players.P1.position = { x: 5, y: 1 };
  state.players.P1.shieldEquipped = false;
  state.players.P2.position = { x: 7, y: 7 };
  state.players.P2.hp = 20;
  const occupiedTomb = createWrecknaTomb(state, 'P2', { x: 2, y: 1 })!;
  const emptyTomb = createWrecknaTomb(state, 'P2', { x: 3, y: 1 })!;
  const offRouteTomb = createWrecknaTomb(state, 'P2', { x: 3, y: 2 })!;
  state.players.P2.position = occupiedTomb.position;
  state.players.P2.wrecknaInsideTombId = occupiedTomb.id;
  state.phase = 'choosing-arm-da-wiz-target';
  state.armDaWiz = { casterId: 'P1', level, range: 4, canCreate: true, canRecall: true, undo: null };
  const before = structuredClone(state);
  const damage = level >= 2 ? 1 : 0;
  const preview = armDaWizPreview(state, 'shield');
  assert.deepEqual(preview?.hits.map((hit) => [hit.pathIndex, hit.destroysTomb, hit.pulls, hit.damage]), [
    [0, true, true, damage],
    [1, true, false, 0],
  ]);
  assert.deepEqual(state, before);

  const result = applyCommand(state, { type: 'arm-da-wiz-target', playerId: 'P1', objectId: 'shield' });
  assert.ok(result.ok);
  assert.deepEqual(result.state.objects.map((object) => object.id), [offRouteTomb.id]);
  assert.equal(result.state.players.P1.shieldEquipped, true);
  assert.equal(result.state.players.P1.rageStacks - before.players.P1.rageStacks, level === 3 ? 3 : 0);
  assert.equal(result.state.players.P2.wrecknaInsideTombId, null);
  assert.equal(result.state.players.P2.hp, 20 - damage);
  assert.deepEqual(result.state.players.P2.position, emptyTomb.position, 'A broken Tomb clears the pull destination.');
  const flight = result.state.objectPushAnimations.find((event) => event.equipPlayerId === 'P1');
  assert.ok(flight);
  assert.deepEqual(result.state.objectPushAnimations.filter((event) => event.destroy && event.triggerAnimationId === flight.id)
    .map((event) => [event.objectId, event.triggerRouteProgress]), [[occupiedTomb.id, 0.25], [emptyTomb.id, 0.5]]);
  assert.equal(result.state.players.P2.visualMovement?.triggerAnimationId, flight.id);
}
console.log('Arm da Wiz preview and Iron Shield Tomb interactions passed.');
