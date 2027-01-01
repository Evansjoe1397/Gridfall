import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, modifySquare, summonLens, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';

const cell = (label: string) => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
function setup(stack = true): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null]; }
  state.players.P1.position = cell('D4'); state.players.P2.position = cell('E4');
  state.players.P1.hand = [{ instanceId: 'attack', cardId: 'pocket-lens' }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId: 'defend-1' }];
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command); assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function fight(state: GameState, defense: CardTypeId = 'defend-1', heated = false, declared = false): GameState {
  state.players.P2.hand = [{ instanceId: 'defense', cardId: defense }];
  if (heated) state.players.P2.hand.push({ instanceId: 'heated', cardId: 'heated-debate' });
  if (!declared) state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as any).combatStackSelections ?? {};
    const playerId = selected.P1 === undefined ? 'P1' : 'P2';
    state = step(state, { type: 'combat-stack-choice', playerId, cardInstanceId: heated && playerId === 'P2' ? 'heated' : null });
  }
  return state;
}
const acknowledge = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
const lenses = (state: GameState) => state.objects.filter((object) => object.kind === 'lens');
const pocketCasts = (state: GameState) => state.spellProjectiles.filter(event => event.style === 'pocket-lens');
const held = (state: GameState) => state.players.P1.hand.some((card) => card.instanceId === 'attack');
const burning = (state: GameState, id: 'P1' | 'P2' = 'P2') => state.players[id].hand.filter((card) => card.cardId === 'burning').length;
const object = (id: string, at: string, kind: 'wooden-box' | 'wall-pillar' = 'wooden-box') => ({ id, name: id, kind, position: cell(at), hp: 1, maxHp: 1 });
const card = cardDefinition({ instanceId: '', cardId: 'pocket-lens' });
assert.equal(card.name, 'Pocket Lens'); assert.equal(card.kind, 'attack'); assert.equal(card.value, 2);
for (const player of Object.values(createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks').players)) assert.equal([...player.hand, ...player.deck].some((card) => card.cardId === 'pocket-lens'), false, 'pocket-lens is outside the base starting pool.');
for (const stack of [false, true]) {
  // Both Cards count toward the same limit for their owner.
  let sequence = setup(stack);
  sequence.players.P1.hand.push({ instanceId: 'summon-first', cardId: 'lens' });
  sequence = step(sequence, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'summon-first', destination: 'direct' });
  sequence = step(sequence, { type: 'lens-square', playerId: 'P1', to: cell('C3') });
  const summonedId = lenses(sequence)[0].id;
  sequence = acknowledge(fight(sequence));
  assert.equal(lenses(sequence).length, 2); assert.equal(lenses(sequence)[0].id, summonedId);
  assert.deepEqual(lenses(sequence)[1].position, cell('D4'), 'Pocket Lens coexists with the first Summon Lens.');
  const pocketId = lenses(sequence)[1].id;
  sequence = step(sequence, { type: 'end-turn', playerId: 'P1' });
  assert.ok(summonLens(sequence, 'P2', cell('G7')));
  assert.ok(summonLens(sequence, 'P2', cell('H7')));
  const secondEnemyLens = lenses(sequence)[3].id;
  sequence.players.P2.hand.push({ instanceId: 'summon-second', cardId: 'lens' });
  sequence = step(sequence, { type: 'play-perk', playerId: 'P2', cardInstanceId: 'summon-second', destination: 'direct' });
  sequence = step(sequence, { type: 'lens-square', playerId: 'P2', to: cell('F4') });
  assert.equal(lenses(sequence).length, 4);
  assert.deepEqual(lenses(sequence).slice(0, 3).map((lens) => lens.id), [summonedId, pocketId, secondEnemyLens]);
  assert.equal(lenses(sequence)[3].ownerId, 'P2');
  assert.deepEqual(lenses(sequence)[3].position, cell('F4'), 'Enemy Summon Lens replaces only that player’s oldest Lens.');
  for (const [range, target, landing] of [[2, 'F4', 'C4'], [2, 'E4', 'B4'], [3, 'E4', 'A4']] as const) {
    let state = setup(stack); state.players.P1.attackRange = range; state.players.P2.position = cell(target); state.players.P1.movementRemaining = 5;
    assert.ok(summonLens(state, 'P1', cell('H7'))); const oldLens = lenses(state)[0].id;
    assert.ok(summonLens(state, 'P1', cell('G7'))); const retainedLens = lenses(state)[1].id;
    assert.ok(summonLens(state, 'P2', cell('F7'))); const enemyLens = lenses(state)[2].id;
    state = fight(state); assert.deepEqual(state.players.P1.position, cell('D4')); assert.equal(lenses(state)[0].id, oldLens);
    assert.equal(pocketCasts(state).length, 0, 'Wait for combat confirmation.');
    state = acknowledge(state);
    assert.deepEqual(state.players.P1.position, cell(landing)); assert.equal(state.players.P1.movementRemaining, 5);
    const newLens = lenses(state)[2];
    assert.deepEqual(newLens.lensFacing, { x: 1, y: 0 }, 'The glass faces the attack along the recoil axis.');
    assert.equal(lenses(state).length, 3); assert.deepEqual(newLens.position, cell('D4'));
    assert.deepEqual(lenses(state).slice(0, 2).map((lens) => lens.id), [retainedLens, enemyLens]);
    assert.notEqual(newLens.id, oldLens);
    assert.equal(held(state), false); assert.equal(burning(state), 1);
    assert.equal(state.players.P1.visualMovement?.sourceCardId, 'pocket-lens');
    assert.deepEqual(pocketCasts(state).map(event => event.targetId), [newLens.id]);
    assert.equal(state.players.P1.visualMovement?.triggerAnimationId, pocketCasts(state)[0].id);
    assert.equal(state.objectPushAnimations.find(event => event.objectId === oldLens)?.triggerAnimationId, pocketCasts(state)[0].id);
    assert.equal(state.players.P1.actionsRemaining, 1);
  }
}
for (const stack of [false, true]) {
  for (const defense of ['counterflame', 'not-a-shinobi'] as const) {
    let state = acknowledge(fight(setup(stack), defense));
    assert.ok(held(state), `${defense}: tie/loss returns the used instance.`); assert.equal(burning(state), 0);
    assert.deepEqual(state.players.P1.position, cell('B4')); assert.deepEqual(lenses(state)[0].position, cell('D4'));
  }
  let state = acknowledge(fight(setup(stack), 'block'));
  assert.deepEqual(state.players.P1.position, cell('D4')); assert.equal(lenses(state).length, 0); assert.equal(held(state), false); assert.equal(burning(state), 0);
  assert.equal(pocketCasts(state).length, 0, 'Block cancels the cast presentation.');
  state = setup(stack); state.players.P1.traitBlocked = true; assert.ok(summonLens(state, 'P1', cell('H7')));
  const oldId = lenses(state)[0].id; state = acknowledge(fight(state));
  assert.deepEqual(state.players.P1.position, cell('D4')); assert.equal(lenses(state)[0].id, oldId);
  assert.deepEqual(lenses(state)[1].position, cell('D3'), 'Zero FP uses the common adjacent fallback.'); assert.equal(burning(state), 1);
  state = setup(stack); state.objects.push(object('Column', 'C4', 'wall-pillar')); const hp = state.players.P1.hp;
  state = acknowledge(fight(state)); assert.deepEqual(state.players.P1.position, cell('D4')); assert.equal(state.players.P1.hp, hp); assert.deepEqual(lenses(state)[0].position, cell('D3'));
  state = setup(stack); state.players.P1.attackRange = 3; state.objects.push(object('Box', 'C4'));
  state = acknowledge(fight(state)); assert.deepEqual(state.players.P1.position, cell('D4')); assert.deepEqual(state.objects.find((entry) => entry.id === 'Box')?.position, cell('A4')); assert.deepEqual(lenses(state)[0].position, cell('D3'));
  state = setup(stack); state.players.P1.position = cell('A4'); state.players.P2.position = cell('B4');
  state = acknowledge(fight(state)); assert.deepEqual(state.players.P1.position, cell('A4')); assert.deepEqual(lenses(state)[0].position, cell('A3'), 'Edge blocks retreat; use a vacant common adjacent Square.');
  for (const existing of [false, true]) {
    state = setup(stack); state.objects.push(object('Retreat Column', 'C4', 'wall-pillar'));
    for (const label of ['D3', 'D5', 'E3', 'E5']) state.objects.push(object(`Block ${label}`, label));
    if (existing) {
      assert.ok(summonLens(state, 'P1', cell('H7')));
      assert.ok(summonLens(state, 'P1', cell('G7')));
    }
    const previous = lenses(state).map((lens) => lens.id);
    state = acknowledge(fight(state));
    assert.deepEqual(lenses(state).map((lens) => lens.id), previous, 'Failed placement preserves all existing Lenses.');
    assert.equal(pocketCasts(state).length, 0, 'Failed placement never starts an animation.');
  }
  state = setup(stack); state.players.P2.position = cell('F4'); state.objects.push(object('Retreat Column', 'C4', 'wall-pillar'));
  state = acknowledge(fight(state)); assert.deepEqual(lenses(state)[0].position, cell('E4'), 'Prefer the nearest orthogonal common Square.');
  state = setup(stack); state.players.P2.position = cell('F4'); state.objects.push(object('Retreat Column', 'C4', 'wall-pillar'));
  assert.ok(summonLens(state, 'P1', cell('E4'))); const occupyingLens = lenses(state)[0].id;
  state = acknowledge(fight(state)); assert.equal(lenses(state).length, 2); assert.equal(lenses(state)[0].id, occupyingLens);
  assert.deepEqual(lenses(state)[1].position, cell('E3'), 'Occupied nearest candidates are skipped.');
  state = setup(stack); state.players.P2.position = cell('E5'); state.objects.push(object('Diagonal Column', 'C3', 'wall-pillar'));
  state = acknowledge(fight(state)); assert.deepEqual(lenses(state)[0].position, cell('D5'), 'Diagonal targets also require adjacency to both bodies.');
  state = setup(stack); state.objects.push(object('Partial Retreat Column', 'B4', 'wall-pillar'));
  state = acknowledge(fight(state)); assert.deepEqual(state.players.P1.position, cell('C4')); assert.deepEqual(lenses(state)[0].position, cell('D4'), 'A partial retreat still uses the vacated origin.');
  state = setup(stack); state.players.P2.position = cell('G4'); state.objects.push(object('Retreat Column', 'C4', 'wall-pillar'));
  assert.ok(summonLens(state, 'P1', cell('E4'))); const remoteTargetLens = lenses(state)[0].id;
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = acknowledge(fight(state, 'defend-1', false, true));
  assert.equal(lenses(state)[0].id, remoteTargetLens, 'Use the actual magnified enemy, not the intermediary Lens, for common adjacency.');
  state = setup(stack); Object.assign(state, { arenaId: 'trench' }); state.elevations = { D4: 1 };
  state = acknowledge(fight(state)); assert.deepEqual(state.players.P1.position, cell('A4'), 'High Ground into C4 Slide grants the extra step.'); assert.deepEqual(lenses(state)[0].position, cell('D4'));
  state = setup(stack); state.players.P1.position = cell('E4'); state.players.P2.position = cell('F4'); state.players.P1.attackRange = 3;
  Object.assign(state, { arenaId: 'trench' }); state.elevations = { D4: 1 }; state.objects.push(object('Trench Edge Box', 'D4'));
  state = acknowledge(fight(state));
  assert.deepEqual(state.players.P1.position, cell('E4'));
  assert.deepEqual(state.objects.find(entry => entry.id === 'Trench Edge Box')?.position, cell('D4'), 'A retreat blocked by the Trench edge cannot transfer momentum into an Object beyond it.');

  state = setup(stack); state.players.P1.position = cell('F7'); state.players.P2.position = cell('G7'); state.players.P1.attackRange = 3;
  Object.assign(state, { arenaId: 'pipe', pipeFloodUntil: {} }); state.elevations = { E7: 1 }; state.objects.push(object('Sliding Box', 'E7'));
  state = acknowledge(fight(state));
  assert.deepEqual(state.players.P1.position, cell('F7'));
  assert.deepEqual(state.objects.find(entry => entry.id === 'Sliding Box')?.position, cell('B7'), 'Transferred momentum also respects Object Slides.');
  state = setup(stack); state.players.P2.position = cell('G5'); assert.ok(summonLens(state, 'P1', cell('E4')));
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = acknowledge(fight(state, 'defend-1', false, true));
  assert.deepEqual(state.players.P1.position, cell('B4'), 'Magnified Attack retreats opposite the incoming Lens leg.'); assert.equal(lenses(state).length, 2); assert.deepEqual(lenses(state)[1].position, cell('D4'));
  state = acknowledge(fight(setup(stack), 'fire-shield'));
  assert.equal(burning(state), 1); assert.equal(burning(state, 'P1'), 0); assert.equal(state.players.P1.hand.filter((card) => card.cardId === 'headache').length, 1, 'Pocket Lens Burning precedes Fire Shield Headache retaliation.');
  state = setup(stack); assert.ok(modifySquare(state, cell('C4'), 'patch-of-flames'));
  state = acknowledge(fight(state)); assert.equal(burning(state, 'P1'), 1, 'Forced retreat pays Burning once on leaving the Patch.'); assert.equal(state.players.P1.pyroCharges, 0);
  state = setup(stack); state.players.P1.hp = 1; state.players.P2.flameWard = { level: 2, triggered: false };
  state = acknowledge(fight(state)); assert.equal(state.players.P1.hp, 0); assert.deepEqual(state.players.P1.position, cell('C4'));
  assert.equal(lenses(state).length, 0); assert.equal(burning(state), 0, 'A lethal Ward stops the retreat and remaining effects.');
  state = setup(stack); Object.assign(state, { arenaId: 'pipe', pipeTurnIndex: 0, pipeFloodUntil: { 2: 4 } });
  state.players.P1.position = cell('C1'); state.players.P2.position = cell('B1'); state.players.P1.attackRange = 3;
  state.elevations = { D1: 1 }; state.objects.push(object('Flood Sliding Box', 'D1'));
  state = acknowledge(fight(state));
  const flight = state.objectPushAnimations.find(event => event.objectId === 'Flood Sliding Box' && event.path)!;
  assert.deepEqual(flight.to, cell('H1'), 'Object inertia continues along flooded Pipe Slide water.');
  assert.ok(!state.objects.some(entry => entry.id === 'Flood Sliding Box'));
  assert.ok(state.objectPushAnimations.some(event => event.objectId === flight.objectId && event.destroy && event.waitForAnimationId === flight.id),
    'The Box breaks at the edge after its first impact with Fyrebanks.');
}
let state = setup(); state.players.P2.position = cell('H8'); state.objects.push(object('Target Box', 'E4'));
state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: 'Target Box' });
assert.deepEqual(state.players.P1.position, cell('B4')); assert.equal(lenses(state).length, 1); assert.deepEqual(lenses(state)[0].position, cell('D4')); assert.equal(held(state), false);
assert.deepEqual(pocketCasts(state).map(event => event.targetId), [lenses(state)[0].id], 'Object Attacks use the same presentation cue.');
const boxDestruction = (state: GameState) => state.objectPushAnimations.find(event => event.objectId === 'Target Box' && event.destroy);
const destruction = boxDestruction(state);
assert.ok(destruction);
assert.equal(destruction.triggerAnimationId, pocketCasts(state)[0].id, 'The Box waits for the Pocket Lens cast to release.');

state = setup(); state.players.P2.position = cell('H8');
state.objects.push(object('Target Box', 'E4'), object('Retreat Column', 'C4', 'wall-pillar'));
for (const label of ['D3', 'D5', 'E3', 'E5']) state.objects.push(object(`Block ${label}`, label));
state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: 'Target Box' });
assert.equal(pocketCasts(state).length, 0);
const untriggeredDestruction = boxDestruction(state);
assert.ok(untriggeredDestruction);
assert.equal(untriggeredDestruction.triggerAnimationId, undefined, 'With no Lens placement, the Box can break immediately.');

state = acknowledge(fight(setup(), 'defend-1', true));
assert.deepEqual(state.players.P1.position, cell('D4')); assert.equal(lenses(state).length, 0); assert.equal(burning(state), 0, 'Heated Debate cancels all after-combat effects.');
assert.equal(pocketCasts(state).length, 0);
console.log('Pocket Lens checks passed: captured FP, wins/ties/losses, return identity, cancellation, Lens replacement/magnification, blocked origins, momentum transfer, character/Object Slides, Object Attacks and Fire Shield timing.');
