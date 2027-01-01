import assert from 'node:assert/strict';
import { applyCommand, beginWrecknaPhylacteryChoice, createHotseatTestState, createTrenchTestState, isForbiddenHighGroundStep, movementPath, wrecknaTombEntryCost, wrecknaTombMoveCost, type BoardObject, type Cell, type GameState, type PhylacteryType } from '../shared/game.ts';

const cell = (label: string): Cell => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
const tomb = (id: string, position: Cell, damaged = false): BoardObject => ({ id, name: "Wreckna's Tomb", kind: 'tomb', ownerId: 'P1', hp: damaged ? 1 : 3, maxHp: damaged ? 2 : 3, heavy: true, position });
const reliquary = (type: PhylacteryType, label: string, owner: 'P1' | 'P2' = 'P1'): BoardObject => ({ id: `${owner}-${type}`, name: 'Wooden Box', kind: 'wooden-box', hp: 2, maxHp: 2, position: cell(label), phylacteryType: type, phylacteryOwnerId: owner });
const step = (state: GameState, command: Parameters<typeof applyCommand>[1]): GameState => {
  const result = applyCommand(state, command);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
  return result.state;
};
const setup = (active: number, movement: number): GameState => {
  const state = createHotseatTestState(true, 'wreckna', 2, 'magician');
  state.phase = 'active'; state.activePlayerId = 'P1';
  state.players.P1.position = cell('B2');
  state.players.P2.position = cell('H8');
  state.players.P1.movementRemaining = movement;
  state.objects = [tomb('near', cell('C2')), ...[reliquary('might', 'H6'), reliquary('wisdom', 'G6')].slice(0, active)];
  return state;
};
const enter = (state: GameState, to = cell('C2')) => applyCommand(state, { type: 'move', playerId: 'P1', to });

// 2 MOV without a Phylactery, 1 MOV with one, free with two.
for (const [active, cost] of [[0, 2], [1, 1], [2, 0]] as const) {
  assert.equal(wrecknaTombEntryCost(setup(active, 2), 'P1'), cost);
  for (const movement of [0, 1, 2, 3]) {
    const state = setup(active, movement), result = enter(state);
    assert.equal(wrecknaTombMoveCost(state, state.players.P1, cell('C2')), cost, 'The board highlights use the same price.');
    assert.equal(result.ok, movement >= cost, `${active} Phylacteries, ${movement} MOV`);
    if (!result.ok) continue;
    assert.equal(result.state.players.P1.wrecknaInsideTombId, 'near');
    assert.equal(result.state.players.P1.movementRemaining, movement - cost);
    assert.ok(result.state.log.some((line) => line.includes(cost ? `spent ${cost} MOV to enter` : 'freely entered')));
    const undone = step(result.state, { type: 'undo-last-action', playerId: 'P1' });
    assert.deepEqual([undone.players.P1.movementRemaining, undone.players.P1.wrecknaInsideTombId ?? null], [movement, null], 'Undo returns exactly what was paid.');
  }
}

// Leaving still costs MOV, so free entry cannot be repeated without end.
const inside = step(setup(2, 1), { type: 'move', playerId: 'P1', to: cell('C2') });
const outside = step(inside, { type: 'move', playerId: 'P1', to: cell('B2') });
assert.equal(outside.players.P1.movementRemaining, 0);

// An infused Tomb counts as well, an enemy's Phylactery does not, and the price rises again when one is lost.
const own = setup(0, 1);
Object.assign(own.objects[0], { phylacteryType: 'ritual', phylacteryOwnerId: 'P1' });
assert.equal(wrecknaTombEntryCost(own, 'P1'), 1);
const enemy = setup(0, 1);
enemy.objects.push(reliquary('might', 'H6', 'P2'));
assert.equal(wrecknaTombEntryCost(enemy, 'P1'), 2);
const lost = setup(2, 1);
lost.objects.pop();
assert.equal(wrecknaTombEntryCost(lost, 'P1'), 1);

// Distance, a blocked Trait and other characters.
const far = setup(2, 3);
assert.equal(wrecknaTombMoveCost(far, { ...far.players.P1, position: cell('E2') }, cell('C2')), null);
const cursed = setup(2, 3);
cursed.players.P1.traitBlocked = true;
assert.equal(wrecknaTombMoveCost(cursed, cursed.players.P1, cell('C2')), null);
assert.equal(enter(cursed).ok, false);
const logan = setup(2, 3);
assert.equal(wrecknaTombMoveCost(logan, { ...logan.players.P2, position: cell('B2') }, cell('C2')), null);

// Moving between adjacent Tombs is free without any Phylactery.
const transfer = setup(0, 0);
transfer.players.P1.position = cell('C2');
transfer.players.P1.wrecknaInsideTombId = 'near';
transfer.objects.push(tomb('next', cell('D2')));
assert.equal(wrecknaTombMoveCost(transfer, transfer.players.P1, cell('D2')), 0);
assert.equal(step(transfer, { type: 'move', playerId: 'P1', to: cell('D2') }).players.P1.wrecknaInsideTombId, 'next');

// Phylacteries never pay for walking around a Trench wall.
let detours = 0;
const trench = createTrenchTestState(true, 'wreckna', 'magician');
trench.players.P2.position = cell('H8');
for (let x = 1; x <= 8; x++) for (let y = 0; y < 8; y++) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
  const from = { x, y }, to = { x: x + dx, y: y + dy };
  if ((!dx && !dy) || to.x < 1 || to.x > 8 || to.y < 0 || to.y > 7 || !isForbiddenHighGroundStep(trench, from, to)) continue;
  const state = structuredClone(trench);
  state.phase = 'active'; state.activePlayerId = 'P1';
  state.players.P1.position = from; state.players.P1.movementRemaining = 0;
  state.objects = [tomb('near', to), { ...reliquary('might', 'A1'), position: { x: -9, y: -9 } }, { ...reliquary('wisdom', 'A1'), position: { x: -9, y: -8 } }];
  if (!movementPath(state, state.players.P1, to).length) continue;
  assert.equal(wrecknaTombMoveCost(state, state.players.P1, to), 2);
  assert.equal(enter(state, to).ok, false);
  detours++;
}
assert.ok(detours > 0);

// Infusion restores a damaged Tomb, which then needs two more collisions.
const infuse = (target: BoardObject, active = 0) => {
  const state = setup(active, 2);
  state.objects[0] = target;
  const begun = beginWrecknaPhylacteryChoice(state, 'P1', target.id);
  assert.equal(begun.ok, true);
  return step(begun.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'ritual' });
};
const collide = (state: GameState) => {
  const next = structuredClone(state);
  next.objectPushAnimations = [];
  next.phase = 'choosing-force-throw-direction';
  if (!next.objects.some((object) => object.id === 'wall')) next.objects.push({ ...tomb('wall', cell('D2')) });
  next.forceThrow = { casterId: 'P1', level: 1, distance: 2, targetRange: 3, targetKind: 'object', targetId: 'near', undo: null };
  return step(next, { type: 'force-throw-direction', playerId: 'P1', to: cell('D2') });
};
for (const damaged of [true, false]) {
  let state = infuse(tomb('near', cell('C2'), damaged));
  const infused = () => state.objects.find((object) => object.id === 'near');
  assert.deepEqual([infused()!.hp, infused()!.maxHp, infused()!.phylacteryType], [3, 3, 'ritual']);
  assert.equal(state.log.some((line) => line.includes('restored the damaged Tomb')), damaged);
  state = collide(state);
  assert.ok(infused()!.hp < infused()!.maxHp, 'The first new collision only damages it.');
  assert.equal(infused()!.phylacteryType, 'ritual');
  state = collide(state);
  assert.equal(infused(), undefined, 'The second one destroys it.');
}

// The same applies when the new Phylactery replaces an old one.
const replacing = infuse(tomb('near', cell('C2'), true), 2);
assert.equal(replacing.objects.find((object) => object.id === 'near')!.hp, 1, 'Nothing is restored before the choice is complete.');
const replaced = step(replacing, { type: 'wreckna-phylactery-replace', playerId: 'P1', objectId: 'P1-might' });
assert.deepEqual([replaced.objects.find((object) => object.id === 'near')!.hp, wrecknaTombEntryCost(replaced, 'P1')], [3, 0]);

// Boxes keep their damage.
const crate = infuse({ id: 'near', name: 'Wooden Box', kind: 'wooden-box', hp: 1, maxHp: 2, position: cell('C2') });
assert.deepEqual([crate.objects[0].hp, crate.objects[0].maxHp], [1, 2]);

console.log(`Tomb entry and infusion checks passed (${detours} detours).`);
