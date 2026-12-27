import assert from 'node:assert/strict';
import * as THREE from 'three';
import { applyCommand, attackLensesForTarget, cellLabel, createHotseatTestState, directAttackReaches, isStraightAttackLine, lensAttackFyrePoints, pyrodashDirectionAt, summonLens, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
import { DragonClawsFire } from '../src/dragonClawsFire.ts';
import { FyrebanksFireBeam } from '../src/fyrebanksFireBeam.ts';
import { createLens, disposeLens, orientLens } from '../src/lens-model.ts';

const cell = (label: string) => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
function setup(cardId: CardTypeId = 'arch-beam', stack = true): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'shinobi');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null]; }
  state.players.P1.position = cell('B2'); state.players.P2.position = cell('E2');
  state.players.P1.hand = [{ instanceId: 'attack', cardId }];
  if (cardId === 'pyrodash') state.players.P1.hand.push({ instanceId: 'pyrodash-fuel', cardId: 'burning' });
  state.players.P2.hand = [{ instanceId: 'defense', cardId: 'defend-1' }];
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function place(state: GameState, label = 'C2'): string {
  assert.ok(summonLens(state, 'P1', cell(label)));
  return state.objects.at(-1)!.id;
}
function clickLens(state: GameState): GameState {
  return step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: state.objects.find((object) => object.kind === 'lens')!.id });
}
function attackThroughLens(state: GameState, targetId = 'P2', targetKind: 'player' | 'replica' = 'player'): GameState {
  return step(state, targetKind === 'player' ? { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId, targetKind }
    : { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'attack', origin: 'spectre', targetId, targetKind });
}
function defend(state: GameState, card: CardTypeId = 'defend-1'): GameState {
  state.players.P2.hand = [{ instanceId: 'defense', cardId: card }];
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as any).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const acknowledge = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const labels = (state: GameState) => state.players.P1.visualMovement?.path.map((at) => String.fromCharCode(64 + at.x) + (at.y + 1));
const attackEnemy = { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2', targetKind: 'player' } as const;
let state = setup();
assert.equal(state.objects.some((object) => object.kind === 'lens'), false, 'No Card or default board summons Lens yet.');
assert.equal(summonLens(state, 'P2', cell('C2')), false);
assert.equal(summonLens(state, 'P1', cell('B2')), false);
assert.equal(summonLens(state, 'P1', { x: 1.5, y: 1 }), false);
const first = place(state);
assert.equal(state.objects[0].hp, 1); assert.equal(state.objects[0].maxHp, 1);
const second = place(state, 'D2');
state.players.P2.character = 'fyrebanks';
assert.ok(summonLens(state, 'P2', cell('F2')));
assert.ok(summonLens(state, 'P2', cell('G2')));
const enemyLenses = state.objects.slice(2).map((object) => object.id);
assert.equal(summonLens(state, 'P1', cell('F2')), false, 'An opposing Lens still occupies its Square.');
assert.equal(summonLens(state, 'P1', cell('D2')), false, 'A newer Lens still occupies its Square.');
assert.deepEqual(state.objects.map((object) => object.id), [first, second, ...enemyLenses]);
const third = place(state);
assert.deepEqual(state.objects.map((object) => object.id), [second, ...enemyLenses, third], 'The oldest Lens can be replaced in place.');
assert.ok(isStraightAttackLine(cell('B2'), cell('D4'))); assert.ok(!isStraightAttackLine(cell('B2'), cell('D3')));

state = setup();
place(state, 'H7');
const relay = place(state);
state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
assert.deepEqual(state.objects.find((object) => object.id === relay)?.lensFacing, { x: 2, y: 0 }, 'Selecting the enemy uses a later reachable Lens.');

state = setup();
state.players.P2.position = cell('D2');
assert.equal(step(state, attackEnemy).pendingAttack?.fyrePoints, 1, 'Without a Lens, use direct Range 2.');
const preferredLens = place(state);
assert.ok(directAttackReaches(state, state.players.P1, 'arch-beam', state.players.P2.position));
const magnified = step(state, attackEnemy);
assert.equal(magnified.pendingAttack?.lensAttack?.lensId, preferredLens);
assert.equal(magnified.pendingAttack?.fyrePoints, 3, 'Prefer a Lens even when a direct attack is available.');

state.players.P2.character = 'spectre';
state.players.P2.position = cell('H7');
state.objects.push({ id: 'nearby-replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P2', hp: 999, maxHp: 999, position: cell('D2') });
assert.ok(directAttackReaches(state, state.players.P1, 'arch-beam', cell('D2')));
assert.equal(step(state, { ...attackEnemy, type: 'spectre-attack', origin: 'spectre', targetKind: 'replica', targetId: 'nearby-replica' })
  .pendingAttack?.lensAttack?.lensId, preferredLens, 'Prefer a Lens against a directly reachable enemy replica.');

state = setup('immolate-improved');
state.players.P1.position = cell('D4');
state.players.P2.position = cell('A4');
state.elevations.D4 = 1;
const offAxisLens = place(state, 'C5');
const alignedLens = place(state, 'C4');
assert.deepEqual(attackLensesForTarget(state, state.players.P1, 'immolate-improved', state.players.P2.position).map(lens => lens.id), [alignedLens],
  'The route preview prefers the aligned exit even when the off-axis Lens was summoned first.');
assert.equal(step(state, attackEnemy).pendingAttack?.lensAttack?.lensId, alignedLens, 'Combat uses the same Lens as the preview.');

// Past the Lens: straight ahead at Range 1; ahead or one Square beside at Range 2.
for (const [from, lens, legal] of [
  ['B4', 'C4', ['D4', 'E3', 'E4', 'E5']],
  ['B2', 'C3', ['D4', 'D5', 'E4', 'E5']],
] as const) {
  for (let x = 1; x <= 5; x++) for (let y = 1; y <= 5; y++) {
    const at = String.fromCharCode(64 + x + 1) + (y + 1);
    state = setup(); state.players.P1.position = cell(from); state.players.P2.position = cell(at);
    if (at === from || at === lens) continue;
    place(state, lens);
    assert.equal(attackLensesForTarget(state, state.players.P1, 'arch-beam', cell(at)).length === 1, (legal as readonly string[]).includes(at), `${from} through ${lens} to ${at}`);
  }
}

// FP come from the distance to the Lens; a target adjacent to the Lens adds 1.
for (let range = 1; range <= 5; range++) for (let lensDistance = 1; lensDistance <= Math.min(range, 4); lensDistance++) {
  state = setup(); state.players.P1.position = cell('A2'); state.players.P1.attackRange = range;
  const lens = { x: 1 + lensDistance, y: 1 };
  assert.equal(lensAttackFyrePoints(state, state.players.P1, lens, { x: lens.x + 1, y: 1 }), Math.min(3, range - lensDistance + 2));
  assert.equal(lensAttackFyrePoints(state, state.players.P1, lens, { x: lens.x + 2, y: 1 }), Math.min(3, range - lensDistance + 1));
}
for (const stack of [false, true]) for (const [range, incoming, outgoing, fp] of [
  [2, 1, 1, 3], [2, 2, 1, 2], [3, 2, 1, 3], [3, 1, 2, 3], [3, 2, 2, 2],
] as const) {
  state = setup('arch-beam', stack);
  state.players.P1.position = cell('A2'); state.players.P1.attackRange = range;
  state.players.P2.position = { x: 1 + incoming + outgoing, y: 1 };
  place(state, `${String.fromCharCode(65 + incoming)}2`);
  state = attackThroughLens(state);
  assert.equal(state.pendingAttack?.fyrePoints, fp, `Range ${range}, incoming ${incoming}, outgoing ${outgoing}`);
  state = defend(state); assert.equal(state.combatReveal?.attackTotal, fp, 'Arch Beam uses the captured Lens FP');
}
for (const stack of [false, true]) {
  state = setup('arch-beam', stack); place(state);
  state = attackThroughLens(state);
  assert.equal(state.phase, 'defending'); assert.equal(state.players.P1.actionsRemaining, 1);
  assert.equal(state.players.P1.discard[0].cardId, 'arch-beam'); assert.equal(state.pendingAttack?.fyrePoints, 2);
  assert.deepEqual(state.players.P1.position, cell('B2')); assert.deepEqual(state.pendingAttack?.attackerPosition, cell('B2'));
  assert.equal(state.objects.some((object) => object.kind === 'lens'), true);
  assert.deepEqual(state.objects.find((object) => object.kind === 'lens')?.lensFacing, { x: 2, y: 0 });
  state = defend(state); assert.equal(state.combatReveal?.attackTotal, 2);
  state = acknowledge(state); assert.ok(state.players.P2.hand.some((card) => card.cardId === 'burning'));
  assert.equal(state.objects.some((object) => object.kind === 'lens'), true);

  state = setup('arch-beam', stack); state.players.P2.position = cell('D2'); place(state);
  state = attackThroughLens(state); assert.equal(state.pendingAttack?.fyrePoints, 3);
  state = defend(state); assert.equal(state.combatReveal?.attackTotal, 3);

  state = setup('dragon-claws', stack);
  state.players.P1.position = cell('D4');
  state.players.P2.position = cell('D2');
  assert.equal(applyCommand(state, attackEnemy).ok, false, 'A direct Dragon Claws attack still requires melee range.');
  const clawsLens = place(state, 'D3');
  const clawsPreview = attackLensesForTarget(state, state.players.P1, 'dragon-claws', cell('D2'));
  assert.deepEqual(clawsPreview.map(lens => lens.id), [clawsLens]);
  const automaticClaws = step(state, attackEnemy);
  assert.deepEqual(automaticClaws.pendingAttack?.lensAttack, {
    lensId: clawsLens, position: cell('D3'), target: cell('D2'), origin: cell('D4'), fyrePoints: 3,
  });
  assert.equal(defend(automaticClaws).combatReveal?.attackTotal, 2);
  state = step(state, { ...attackEnemy, targetKind: 'object', targetId: clawsLens });
  assert.equal(state.objects.length, 0, 'Dragon Claws can still destroy an adjacent Lens directly.');

  state = setup('dragon-claws', stack);
  state.players.P2.position = cell('G2');
  const firstClawsLens = place(state, 'C2');
  const secondClawsLens = place(state, 'E2');
  assert.deepEqual(attackLensesForTarget(state, state.players.P1, 'dragon-claws', cell('G2')).map(lens => lens.id),
    [firstClawsLens, secondClawsLens]);
  const twoLensClaws = step(state, attackEnemy);
  assert.deepEqual(twoLensClaws.pendingAttack?.lensAttack, {
    entry: { lensId: firstClawsLens, position: cell('C2') }, lensId: secondClawsLens, position: cell('E2'),
    target: cell('G2'), origin: cell('B2'), fyrePoints: 2,
  });
  state.players.P1.position = cell('A2');
  assert.equal(applyCommand(state, attackEnemy).ok, false, 'Dragon Claws needs Fyrebanks adjacent to the first Lens.');

  for (const label of ['C2', 'D3']) {
    state = setup('arch-beam', stack); state.players.P1.attackRange = 3;
    const clicked = place(state, label);
    state = clickLens(state);
    assert.equal(state.objects.some(object => object.id === clicked), false, 'Clicking a Lens is always an ordinary Object Attack.');
    assert.equal(state.players.P1.actionsRemaining, 1); assert.equal(state.phase, 'active');
  }

  for (const [count, expected] of [[0, ['C2', 'D2', 'E2', 'F2']], [2, ['C2', 'D2', 'E2', 'F2', 'G2', 'H2']], [4, ['C2', 'D2', 'E2', 'F2', 'G2', 'H2', 'G2', 'F2']]] as const) {
    state = setup('pyrodash', stack); place(state);
    state.players.P1.hand = [{ instanceId: 'attack', cardId: 'pyrodash' }, ...Array.from({ length: count }, (_, i) => ({ instanceId: `fuel-${i}`, cardId: 'burning' as const }))];
    const hp = state.players.P1.hp;
    state = acknowledge(defend(attackThroughLens(state)));
    assert.deepEqual(labels(state), expected, `Lens resets to captured FP plus ${count} Burning, without spending fuel again.`);
    assert.equal(state.players.P1.removedDeck?.filter((card) => card.cardId === 'burning').length ?? 0, count);
    assert.equal(state.players.P1.hp, hp);
  }
  state = setup('pyrodash', stack); state.players.P2.position = cell('D2'); place(state);
  state = attackThroughLens(state); state = acknowledge(defend(state));
  assert.deepEqual(labels(state), ['C2', 'D2', 'E2', 'F2', 'G2', 'H2']);
  assert.equal(state.objects.some((object) => object.kind === 'lens'), true);
  assert.ok(state.players.P2.hand.some((card) => card.cardId === 'burning'));
  state = setup('pyrodash', stack); state.players.P2.position = cell('D2'); place(state);
  state.objects.push({ id: 'bounce-box', name: 'Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: cell('F2') });
  state = acknowledge(defend(attackThroughLens(state)));
  assert.deepEqual(labels(state), ['C2', 'D2', 'E2', 'D2', 'C2', 'B2', 'A2', 'B2'], 'The used Lens stays transparent and free on the return leg, without resetting the budget twice.');
  assert.ok(state.objects.some((object) => object.kind === 'lens'));
  state = setup('pyrodash', stack); state.players.P1.attackRange = 3; place(state);
  state = acknowledge(defend(attackThroughLens(state))); assert.deepEqual(labels(state), ['C2', 'D2', 'E2', 'F2', 'G2', 'H2']);
  for (const direction of [{ x: 1, y: 0 }, { x: 1, y: 1 }]) {
    state = setup('pyrodash', stack); state.players.P1.attackRange = 3; state.players.P2.position = cell('E3'); place(state);
    state = acknowledge(defend(attackThroughLens(state)));
    assert.equal(state.phase, 'choosing-pyrodash-direction');
    assert.deepEqual(state.players.P1.position, cell('B2'), 'Choose outgoing direction before any movement.');
    assert.deepEqual(pyrodashDirectionAt(state, { x: 3 + direction.x, y: 1 + direction.y }), direction);
    assert.equal(applyCommand(state, { type: 'pyrodash-direction', playerId: 'P1', dx: -1, dy: 0 }).ok, false);
    state = step(state, { type: 'pyrodash-direction', playerId: 'P1', dx: direction.x, dy: direction.y });
    assert.deepEqual(labels(state), direction.y ? ['C2', 'D3', 'E4', 'F5', 'G6'] : ['C2', 'D2', 'E2', 'F2', 'G2']);
  }
  state = setup('pyrodash', stack); place(state);
  state = acknowledge(defend(attackThroughLens(state))); assert.deepEqual(labels(state), ['C2', 'D2', 'E2', 'F2', 'G2'], 'Default Range 2 grants 2 FP through an adjacent Lens, plus 1 Burning after the reset; crossing the enemy is free.');
  state = setup('pyrodash', stack); state.players.P2.position = cell('D2'); place(state);
  state = acknowledge(defend(attackThroughLens(state), 'block')); assert.equal(state.players.P1.visualMovement, undefined, 'Block cancels magnified Pyrodash normally.');
}

// The second Lens must sit straight ahead of the first; the last leg may step one Square aside.
for (const cardId of ['arch-beam', 'immolate-improved', 'pyrodash', 'pocket-lens'] as const) {
  state = setup(cardId);
  state.players.P2.position = cell('F7');
  const firstLens = place(state, 'C3');
  const secondLens = place(state, 'E5');
  if (cardId === 'pyrodash') state.players.P1.hand = state.players.P1.hand.filter(card => card.cardId !== 'burning');
  state = step(state, attackEnemy);
  assert.equal(state.pendingAttack?.lensAttack?.entry?.lensId, firstLens);
  assert.equal(state.pendingAttack?.lensAttack?.lensId, secondLens);
  assert.equal(state.pendingAttack?.fyrePoints, 2);
  assert.deepEqual(state.objects.map(lens => lens.lensFacing), [{ x: 2, y: 2 }, { x: 1, y: 2 }]);
  state = acknowledge(defend(state));
  if (cardId === 'pocket-lens') {
    assert.equal(state.objects.length, 2);
    assert.deepEqual(state.objects.at(-1)?.position, cell('B2'));
    assert.equal(state.objects[0].id, secondLens);
  }
}
state = setup(); state.players.P2.position = cell('F7'); place(state, 'C3'); place(state, 'D5');
assert.equal(applyCommand(state, attackEnemy).ok, false, 'A second Lens beside the line cannot relay.');

state = setup();
state.players.P2.character = 'fyrebanks';
assert.ok(summonLens(state, 'P2', cell('C2')));
assert.equal(applyCommand(state, attackEnemy).ok, false, 'An enemy Lens cannot be used as the first relay.');
assert.equal(clickLens(state).objects.length, 0, 'An enemy Lens is still a destructible Object.');

state = setup();
state.players.P2.character = 'fyrebanks';
state.players.P2.position = cell('F2');
place(state, 'C2');
assert.ok(summonLens(state, 'P2', cell('E2')));
assert.equal(applyCommand(state, attackEnemy).ok, false, 'An enemy Lens cannot be used as the second relay.');

const attackBox = { ...attackEnemy, targetId: 'lens-target-box', targetKind: 'object' } as const;
for (const secondLens of [false, true]) {
  const board = setup();
  board.players.P2.position = cell('H7');
  const entry = place(board);
  const exit = secondLens ? place(board, 'E2') : entry;
  const boxPosition = cell(secondLens ? 'F2' : 'E2');
  board.objects.push({ id: attackBox.targetId, name: 'Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: boxPosition });
  for (const attacked of [step(board, attackBox)]) {
    assert.equal(attacked.phase, 'active');
    assert.equal(attacked.pendingAttack, null);
    assert.equal(attacked.players.P1.actionsRemaining, board.players.P1.actionsRemaining - 1);
    assert.equal(attacked.players.P1.discard.filter(card => card.instanceId === 'attack').length, 1);
    assert.deepEqual(attacked.players.P1.position, cell('B2'));
    assert.ok(attacked.objects.every(object => object.kind === 'lens'));
    assert.deepEqual(attacked.objects.find(object => object.id === exit)?.lensFacing, { x: secondLens ? 1 : 2, y: 0 });
    assert.deepEqual(attacked.objectPushAnimations.find(event => event.objectId === attackBox.targetId)?.attackLensWaypoints,
      (secondLens ? ['C2', 'E2'] : ['C2']).map(cell));
    assert.ok(attacked.log.some(line => line.includes(`through the Lens (+${secondLens ? 3 : 2} FP)`)));
  }
}

for (const cardId of ['arch-beam', 'dragon-claws'] as const) {
  const board = setup(cardId);
  board.players.P2.position = cell('H7');
  place(board);
  const box = { id: attackBox.targetId, name: 'Box', kind: 'wooden-box' as const, hp: 3, maxHp: 3, position: cell('E2') };
  board.objects.push(box, { id: 'wall', name: 'Wall', kind: 'wall-pillar', hp: 999, maxHp: 999, position: cell('D2') });
  assert.equal(applyCommand(board, attackBox).ok, false);
  board.objects.pop();
  if (cardId === 'dragon-claws') {
    const attacked = step(board, attackBox);
    assert.deepEqual(attacked.objectPushAnimations.find(event => event.objectId === box.id)?.attackLensWaypoints, [cell('C2')]);
  } else {
    box.position = cell('D2');
    assert.equal(step(board, attackBox).objects[0].lensFacing, undefined, 'A direct Object Attack takes precedence.');
  }
}

state = setup();
place(state);
const tombId = 'lens-target-tomb';
state.players.P2.character = 'wreckna';
state.players.P2.wrecknaInsideTombId = tombId;
state.objects.push({ id: tombId, name: 'Tomb', kind: 'tomb', hp: 1, maxHp: 1, position: state.players.P2.position });
state = step(state, { ...attackBox, targetId: tombId });
assert.equal(state.phase, 'defending', 'Attacking an occupied Tomb through the Lens engages Wreckna inside it.');
assert.equal(state.pendingAttack?.defenderId, 'P2');

state = setup('pyrodash');
state.players.P2.position = cell('H7');
const dashLens = place(state);
state.objects.push({ id: attackBox.targetId, name: 'Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: cell('E3') });
state = step(state, attackBox);
assert.equal(state.phase, 'choosing-pyrodash-direction');
assert.equal(state.pyrodash?.lens?.lensId, dashLens);
assert.equal(state.pyrodash?.fp, 2);
assert.deepEqual(state.pyrodash?.target, cell('C2'));
assert.deepEqual(state.pyrodash?.lens?.target, cell('E3'));

// Selecting the enemy directly can relay over a raised square between two low squares.
state = setup(); state.players.P2.position = cell('D2'); state.elevations = { C2: 1 };
assert.equal(applyCommand(state, attackEnemy).ok, false);
place(state);
const automaticRelay = step(state, attackEnemy);
assert.equal(automaticRelay.pendingAttack?.fyrePoints, 3);

state = setup();
Object.assign(state, { arenaId: 'trench', elevations: { D3: 1, C3: 1 } });
state.players.P1.position = cell('D3'); state.players.P2.position = cell('B3');
assert.equal(applyCommand(state, attackEnemy).ok, false, 'Protected low ground blocks the direct attack.');
place(state, 'C3');
assert.deepEqual(step(state, attackEnemy).pendingAttack?.lensAttack?.position, cell('C3'));

// The target Lens turns toward whichever legal Square it magnifies to.
for (const label of ['D2', 'E1', 'E2', 'E3']) {
  state = setup(); state.players.P2.position = cell(label); place(state);
  state = attackThroughLens(state);
  assert.deepEqual(state.objects[0].lensFacing, { x: cell(label).x - 3, y: cell(label).y - 1 });
}
state = setup(); state.players.P2.character = 'spectre'; state.players.P2.position = cell('H8'); place(state);
state.objects.push({ id: 'replica', name: "Spectre's Replica", kind: 'spectre-replica', ownerId: 'P2', hp: 999, maxHp: 999, position: cell('E2') });
state = attackThroughLens(state, 'replica', 'replica');
assert.equal(state.pendingAttack?.defenderReplicaId, 'replica'); assert.equal(state.pendingAttack?.fyrePoints, 2);
assert.deepEqual(state.objects.find((object) => object.kind === 'lens')?.lensFacing, { x: 2, y: 0 }, 'Face the replica body rather than its owner.');
state = setup(); place(state, 'D2');
state.objects.push({ id: 'wall', name: 'Wall', kind: 'wall-pillar', hp: 999, maxHp: 999, position: cell('C2') });
assert.equal(applyCommand(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: state.objects[0].id }).ok, false);
state = setup(); place(state); state.players.P2.position = cell('E2');
state.objects.push({ id: 'wall', name: 'Wall', kind: 'wall-pillar', hp: 999, maxHp: 999, position: cell('D2') });
assert.equal(applyCommand(state, attackEnemy).ok, false, 'A Wall past the Lens blocks the outgoing leg.');
state = setup(); place(state); state.players.P1.traitBlocked = true;
state = attackThroughLens(state); assert.equal(state.pendingAttack?.fyrePoints, 0);

// Ordinary characters destroy Lens just like a Box.
state = setup('attack-2'); place(state); state.players.P1.character = 'shinobi'; state = clickLens(state);
assert.equal(state.objects.length, 0);
// Lens is movable by both pulls and pushes through the generic Object handlers.
state = setup(); state.players.P1.position = cell('A2'); state.players.P2.position = cell('H7'); const pullId = place(state, 'E2');
state.phase = 'choosing-force-pull-target'; state.forcePull = { casterId: 'P1', level: 1, distance: 2, targetRange: 8, undo: null };
state = step(state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'object', targetId: pullId });
assert.deepEqual(state.objects.find((object) => object.id === pullId)?.position, cell('C2'));
state = setup(); state.players.P1.position = cell('A2'); state.players.P2.position = cell('H7'); const pushId = place(state);
state.phase = 'choosing-force-throw-direction'; state.forceThrow = { casterId: 'P1', level: 1, distance: 2, targetRange: 8, targetKind: 'object', targetId: pushId, undo: null };
state = step(state, { type: 'force-throw-direction', playerId: 'P1', to: cell('E2') });
assert.deepEqual(state.objects.find((object) => object.id === pushId)?.position, cell('E2'));

const model = createLens(); const bounds = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
for (const direction of [{ x: 2, y: 0 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 2 }, { x: -2, y: -1 }]) {
  orientLens(model, direction);
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(model.quaternion);
  const expected = new THREE.Vector3(direction.x, 0, direction.y).normalize();
  assert.ok(normal.distanceTo(expected) < 1e-10, 'Lens glass normal points toward the attacked body.');
}
orientLens(model); assert.equal(model.rotation.y, 0);
assert.ok(model.getObjectByName('LensGlass')); assert.ok(model.getObjectByName('LensGoldRim')); assert.ok(model.getObjectByName('LensHitArea'));
assert.ok(bounds.x <= 1.2 && bounds.y <= 1.5 && bounds.z <= .8);
const glass = model.getObjectByName('LensGlass') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
assert.ok(glass.material.transparent && glass.material.opacity < 1, 'Keep the glass see-through');
assert.equal(glass.material.transmission, 0, 'Summoning the Lens must not trigger the full-arena transmission pass');
// Exercise the actual Three.js transforms without rendering a frame.
const center = glass.position.clone();
const muzzle = center.clone().add(new THREE.Vector3(-2, 0, 0));
const secondCenter = center.clone().add(new THREE.Vector3(0, 0, 2));
const victim = secondCenter.clone().add(new THREE.Vector3(2, 0, 0));
const points = [center, secondCenter, victim];
const beam = new FyrebanksFireBeam();
beam.start(0, () => muzzle, points);
for (const [index, endpoint] of points.entries()) {
  const segment = beam.group.children[index];
  assert.ok(segment.localToWorld(new THREE.Vector3(0, 1, 0)).distanceTo(endpoint) < 1e-8);
}
const claws = new DragonClawsFire();
claws.start(points);
claws.charge(0, 1, Array.from({ length: 6 }, () => muzzle.clone()));
let impacts = 0;
claws.release(0, () => impacts++);
const fireball = claws.group.children.at(-1)!;
for (const [index, point] of points.entries()) {
  claws.update(280 * (index + 1) / 3);
  assert.ok(fireball.position.distanceTo(point) < 1e-8);
  assert.equal(impacts, index === 2 ? 1 : 0);
}
claws.update(400);
assert.equal(impacts, 1);
const nextLens = createLens();
const nextGlass = nextLens.getObjectByName('LensGlass') as THREE.Mesh;
const ownedLenses = [createLens('#5e54ff'), createLens('#d11f4f')];
const stripes = ownedLenses.map(lens => lens.getObjectByName('LensOwnerStripe') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>);
assert.deepEqual(stripes.map(stripe => stripe.material.color.getHexString()), ['5e54ff', 'd11f4f']);
assert.ok(stripes.every(stripe => stripe.visible && stripe.geometry.parameters.height < .04));
assert.equal(stripes[0].geometry, stripes[1].geometry);
assert.equal(nextLens.getObjectByName('LensOwnerStripe')?.visible, false);
let stripeDisposals = 0;
for (const stripe of stripes) stripe.material.addEventListener('dispose', () => stripeDisposals++);
ownedLenses.forEach(disposeLens);
assert.equal(stripeDisposals, 2);
assert.equal(nextGlass.geometry, glass.geometry, 'Summons reuse the geometry from the hidden warmup draw');
assert.equal(nextGlass.material, glass.material, 'Summons reuse the warmed material and its programs');
glass.visible = false;
assert.equal(nextGlass.visible, true, 'Shattering a Lens must not hide a later summon');
let sharedDisposals = 0;
glass.geometry.addEventListener('dispose', () => sharedDisposals++);
glass.material.addEventListener('dispose', () => sharedDisposals++);
const shard = new THREE.Mesh(new THREE.ConeGeometry(.2, .45, 3), new THREE.MeshStandardMaterial());
let shardDisposals = 0;
shard.geometry.addEventListener('dispose', () => shardDisposals++);
shard.material.addEventListener('dispose', () => shardDisposals++);
model.add(shard);
disposeLens(model);
assert.equal(sharedDisposals, 0);
assert.equal(shardDisposals, 2, 'The Lens still releases its own destruction fragments');
console.log('Lens checks passed: summoning limits by owner, Box interactions, click-to-destroy, forward cone and FP rules, extended character combat/LOS, Pyrodash Lens reset/redirection, and model lifecycle.');
