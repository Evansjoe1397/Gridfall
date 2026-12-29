import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, createPipeTestState, createTrenchTestState, movementPath, type Cell, type GameCommand, type GameState } from '../shared/game.ts';
import { MatchReplayRecorder, ReplayCursor } from '../shared/match-replay.ts';

const cell = (label: string): Cell => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
const step = (state: GameState, command: GameCommand): GameState => {
  const result = applyCommand(state, command);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
  return result.state;
};
const modes = ['spirit', 'swiftform', 'windwalker', 'dance', 'jump', 'shizzle', 'shadow'] as const;
type Mode = typeof modes[number];
const setup = (mode: Mode, origin = 'C6'): GameState => {
  const character = mode === 'spirit' ? 'john-christ' : mode === 'windwalker' ? 'merylin' : mode === 'shizzle' ? 'magician' : mode === 'shadow' ? 'spectre' : 'shinobi';
  const state = createTrenchTestState(false, character, 'dummy');
  state.phase = 'active'; state.activePlayerId = 'P1'; state.objects = [];
  state.players.P1.position = cell(origin); state.players.P2.position = cell('H8');
  state.players.P1.freeMoveUsed = true; state.players.P1.movementRemaining = 6;
  if (mode === 'spirit') state.players.P1.spiritForm = true;
  if (mode === 'swiftform') state.players.P1.swiftformCanPassEnemies = true;
  if (mode === 'windwalker') state.players.P1.windwalkerUnrestrictedMovement = true;
  if (mode === 'dance') { state.phase = 'dance-through'; state.danceThrough = { playerId: 'P1', stepsRemaining: 3, enemyUnderfoot: null, damagePrevented: false }; }
  if (mode === 'jump') { state.phase = 'double-jump'; state.doubleJump = { playerId: 'P1', stepsRemaining: 2, enemyUnderfoot: null, resumePhase: 'active' }; }
  if (mode === 'shizzle') { state.phase = 'shizzle-move'; state.shizzle = { casterId: 'P1', level: 1, stepsRemaining: 2, consume: true, enemyUnderfoot: null, started: false, undo: null }; }
  if (mode === 'shadow') Object.assign(state, { spectreShadow: { casterId: 'P1', level: 1, originPosition: cell(origin), trail: [cell('C7'), cell('C8'), cell('C4'), cell('C5')], undo: null } });
  return state;
};
const move = (state: GameState, label: string) => step(state, { type: 'move', playerId: 'P1', to: cell(label) });

const ridge = createHotseatTestState(false, 'shinobi', 2, 'dummy');
ridge.phase = 'active';
ridge.activePlayerId = 'P1';
ridge.objects = [];
ridge.players.P1.position = cell('C3');
ridge.players.P1.movementRemaining = 1;
ridge.players.P2.position = cell('H8');
const diagonalClimb = { type: 'move', playerId: 'P1', to: cell('D4') } as const;
assert.equal(applyCommand(ridge, diagonalClimb).ok, false, 'One MOV cannot climb diagonally onto High Ground.');
assert.deepEqual(move(ridge, 'B2').players.P1.visualMovement?.path, [cell('B2')], 'Low Ground still permits diagonal movement.');
ridge.players.P1.movementRemaining = 2;
const climbed = step(ridge, diagonalClimb);
const climbPath = climbed.players.P1.visualMovement?.path;
assert.equal(climbPath?.length, 2, 'The pathfinder takes two steps to the diagonal destination.');
const climbFrom = climbPath![0];
assert.equal(Math.abs(climbFrom.x - 4) + Math.abs(climbFrom.y - 3), 1, 'The last step climbs orthogonally.');
climbed.players.P1.movementRemaining = 1;
assert.deepEqual(move(climbed, 'E5').players.P1.visualMovement?.path, [cell('E5')], 'High Ground still permits diagonal movement.');
assert.deepEqual(move(climbed, 'C3').players.P1.visualMovement?.path, [cell('C3')], 'Descending diagonally is allowed.');

for (const mode of modes) {
  const lowGround = setup(mode, 'B2');
  lowGround.players.P1.movementRemaining = 1;
  assert.equal(applyCommand(lowGround, { type: 'move', playerId: 'P1', to: cell('C3') }).ok, mode === 'windwalker', `${mode}: only Level 3 Windwalker can ascend diagonally from ordinary Low Ground.`);
  lowGround.players.P1.position = cell('B3');
  assert.deepEqual(move(lowGround, 'C3').players.P1.position, cell('C3'), `${mode}: orthogonal ascent from ordinary Low Ground is allowed.`);
}

const diagonalShizzle = setup('shizzle', 'B2');
diagonalShizzle.phase = 'choosing-shizzle-destination';
diagonalShizzle.shizzle!.consume = false;
assert.equal(applyCommand(diagonalShizzle, { type: 'shizzle-destination', playerId: 'P1', to: cell('D4') }).ok, false, 'Linear Shizzle checks intermediate steps for diagonal ascent.');

function forcedSlideSetup(casterAt: string, obstacleAt?: string, flooded = false): GameState {
  const state = createPipeTestState(false, 'shinobi', 'dummy');
  state.phase = 'active';
  state.activePlayerId = 'P1';
  state.objects = [];
  state.players.P1.position = cell(casterAt);
  Object.assign(state.players.P2, { position: cell('D3'), hp: 10, maxHp: 10 });
  state.pipeTurnIndex = 0;
  state.pipeFloodUntil = flooded ? { 2: 4 } : {};
  if (obstacleAt) state.players.P3 = { ...structuredClone(state.players.P2), id: 'P3', name: 'Bystander', position: cell(obstacleAt) };
  return state;
}

function forceThrow(state: GameState): GameState {
  state.phase = 'choosing-force-throw-direction';
  state.forceThrow = { casterId: 'P1', level: 3, distance: 3, targetRange: 3, targetKind: 'player', targetId: 'P2', undo: null };
  return step(state, { type: 'force-throw-direction', playerId: 'P1', to: cell('E3') });
}

for (const [caster, target, direction, landing] of [
  ['B2', 'C3', 'D4', 'C3'],
  ['B4', 'C4', 'D4', 'D4'],
] as const) {
  const state = structuredClone(ridge);
  state.players.P1.position = cell(caster);
  state.players.P2.position = cell(target);
  state.phase = 'choosing-force-throw-direction';
  state.forceThrow = { casterId: 'P1', level: 3, distance: 1, targetRange: 3, targetKind: 'player', targetId: 'P2', undo: null };
  const pushed = step(state, { type: 'force-throw-direction', playerId: 'P1', to: cell(direction) });
  assert.deepEqual(pushed.players.P2.position, cell(landing), 'A forced ascent from ordinary Low Ground also requires an orthogonal step.');
}

for (const flooded of [false, true]) {
  const impact = flooded ? 'G3' : 'F3';
  const pushed = forceThrow(forcedSlideSetup('C3', impact, flooded));
  assert.deepEqual(pushed.players.P2.position, cell(impact));
  assert.deepEqual(pushed.players.P2.visualMovement?.path, flooded ? [cell('E3'), cell('F3'), cell('G3')] : [cell('E3'), cell('F3')]);
  assert.deepEqual(pushed.players.P2.visualMovement?.slideSections, [{ entryIndex: 1, exitIndex: flooded ? 3 : 2, collided: true }]);
  assert.equal(pushed.players.P2.hp, 9, 'A forced Slide collision damages the slider once, even with Push steps left.');
  assert.equal(pushed.players.P3.hp, 10, 'The struck character keeps their HP.');
  assert.deepEqual(pushed.players.P3.position, cell(flooded ? 'H3' : 'G3'), 'The Slide still displaces the struck character.');
  const damage = pushed.objectPushAnimations.filter((event) => event.damage?.collision);
  assert.deepEqual(damage.map((event) => [event.damage?.playerId, event.damage?.amount]), [['P2', 1]]);
  assert.equal(pushed.players.P1.matchStats?.perkDamage, 1, 'Damage belongs to the Perk that caused the Slide.');
}

for (const blocker of [false, true]) {
  let pulled = forcedSlideSetup('G3', blocker ? 'F3' : undefined);
  pulled.players.P1.hand = [{ instanceId: 'pull', cardId: 'force-pull' }];
  pulled = step(pulled, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'pull', destination: 'direct' });
  pulled = step(pulled, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
  assert.deepEqual(pulled.players.P2.position, cell(blocker ? 'E3' : 'F3'));
  assert.deepEqual(pulled.players.P2.visualMovement?.path, blocker ? [cell('E3')] : [cell('E3'), cell('F3')]);
  assert.deepEqual(pulled.players.P2.visualMovement?.slideSections, [{ entryIndex: 1, exitIndex: blocker ? 1 : 2, collided: blocker }]);
  assert.equal(pulled.players.P2.hp, blocker ? 9 : 10, 'Force Pull enters a Slide normally and damages only a slider who collides.');
  if (blocker) assert.equal(pulled.players.P3.hp, 10);
}

const longPull = forcedSlideSetup('H3');
longPull.phase = 'choosing-force-pull-target';
longPull.forcePull = { casterId: 'P1', level: 2, distance: 2, targetRange: 4, undo: null };
const afterLongPull = step(longPull, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
assert.deepEqual(afterLongPull.players.P2.visualMovement?.path, [cell('E3'), cell('F3'), cell('G3')], 'The remaining pull step continues from the end of a clear Slide.');
assert.deepEqual(afterLongPull.players.P2.visualMovement?.slideSections, [{ entryIndex: 1, exitIndex: 2, collided: false }]);
assert.equal(afterLongPull.players.P2.hp, 10);

const boxSlide = forcedSlideSetup('C3');
boxSlide.objects = [{ id: 'box', name: 'Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: cell('F3') }];
const boxResult = forceThrow(boxSlide);
assert.deepEqual(boxResult.objects[0].position, cell('G3'), 'Moving Boxes retain their usual Slide displacement.');
assert.equal(boxResult.objects[0].hp, 1, 'The collision damages the Box while the forced slider takes character damage.');
assert.equal(boxResult.players.P2.hp, 9);

const atEdge = forcedSlideSetup('C3', undefined, true);
atEdge.players.P2.hp = 1;
const recorder = new MatchReplayRecorder('hotseat', () => 'flooded-slide');
recorder.capture(atEdge);
const defeated = forceThrow(atEdge);
assert.equal(defeated.phase, 'finished');
assert.equal(defeated.players.P2.hp, 0);
assert.deepEqual(defeated.players.P2.position, cell('H3'), 'Lethal edge collisions keep the last legal position.');
assert.deepEqual(defeated.players.P2.visualMovement?.slideSections, [{ entryIndex: 1, exitIndex: 4, collided: true }]);
const replay = recorder.capture(defeated);
assert.ok(replay);
const cursor = new ReplayCursor(JSON.parse(JSON.stringify(replay)));
while (cursor.next()) { /* Advance to the forced Slide and its match-ending impact. */ }
assert.deepEqual(cursor.state.players.P2.visualMovement, defeated.players.P2.visualMovement, 'Saved replays retain the exact Slide route and collision.');

const assertNoSlide = (state: GameState, label: string, context: string) => {
  assert.deepEqual(state.players.P1.position, cell(label), `${context}: stop at the chosen Square without a Slide.`);
  assert.equal(state.log.some((entry) => entry.includes('slid automatically')), false, `${context}: no automatic Slide log.`);
  assert.equal(state.objectPushAnimations.some((event) => event.callout?.text === 'Slide'), false, `${context}: no Slide callout.`);
  assert.equal(state.players.P1.visualMovement?.slideEffectsIgnored, true, `${context}: presentation must not infer a Slide.`);
  assert.ok(!state.players.P1.visualMovement?.slideSections?.length, `${context}: no Slide pose is recorded.`);
};

for (const mode of modes) {
  const entered = move(setup(mode), 'C7');
  assertNoSlide(entered, 'C7', mode);
  // C7 is a Slide, but not a Trench: every adjacent free Square is an exit.
  for (const exit of ['B6', 'C6', 'D6', 'B7', 'D7', 'B8', 'C8', 'D8']) {
    const exited = move(entered, exit);
    assert.deepEqual(exited.players.P1.position, cell(exit), `${mode}: may leave C7 for adjacent ${exit}.`);
    assert.equal(exited.players.P1.visualMovement?.path.length, 1, `${mode}: the exit is one adjacent step.`);
  }
  const trench = move(setup(mode, 'C3'), 'C4');
  assertNoSlide(trench, 'C4', `${mode} on a Trench Slide`);
  trench.players.P1.movementRemaining = 1;
  for (const exit of ['C3', 'D3']) {
    assert.equal(applyCommand(trench, { type: 'move', playerId: 'P1', to: cell(exit) }).ok, mode === 'windwalker', `${mode}: only Level 3 Windwalker can climb directly from a Trench Slide.`);
    if (['spirit', 'swiftform', 'shadow'].includes(mode)) assert.notDeepEqual(movementPath(trench, trench.players.P1, cell(exit)), [cell(exit)], `${mode}: pathfinding must not offer the forbidden ascent.`);
  }
  assert.deepEqual(move(trench, 'B4').players.P1.position, cell('B4'), `${mode}: a Trench Slide still permits a non-High-Ground exit.`);

  const trenchFloor = setup(mode, 'D5');
  trenchFloor.players.P1.movementRemaining = 1;
  if (mode === 'shadow') {
    Object.assign(trenchFloor, { spectreShadow: { casterId: 'P1', level: 1, originPosition: cell('D5'), trail: [cell('D6'), cell('E6')], undo: null } });
  }
  for (const exit of ['D6', 'E6']) {
    assert.equal(applyCommand(trenchFloor, { type: 'move', playerId: 'P1', to: cell(exit) }).ok, mode === 'windwalker', `${mode}: only Level 3 Windwalker can climb directly from the Trench floor to ${exit}.`);
  }
  assert.deepEqual(move(trenchFloor, 'D4').players.P1.position, cell('D4'), `${mode}: movement along the Trench floor is allowed.`);
}

for (const mode of modes) {
  // Windwalker uses the route and enemy-transit checks below.
  if (mode === 'windwalker') continue;
  for (const occupant of ['enemy', 'box'] as const) {
    if (mode === 'swiftform' && occupant === 'box') continue;
    const state = setup(mode);
    if (occupant === 'enemy') state.players.P2.position = cell('C7');
    else state.objects.push({ id: 'slide-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: cell('C7') });
    const entered = move(state, 'C7');
    assertNoSlide(entered, 'C7', `${mode} through ${occupant}`);
    const exited = move(entered, 'D6');
    assert.deepEqual(exited.players.P1.position, cell('D6'));
    assert.deepEqual(exited.players.P2.position, state.players.P2.position, 'Passing does not push the enemy.');
    assert.equal(exited.players.P2.hp, state.players.P2.hp, 'Passing causes no Slide collision Damage.');
    if (occupant === 'box') assert.deepEqual(exited.objects[0].position, cell('C7'), 'Passing leaves the Box on the Slide.');
  }
}
for (const occupant of ['enemy', 'box'] as const) {
  const state = setup('windwalker');
  state.players.P1.movementRemaining = 2;
  if (occupant === 'enemy') state.players.P2.position = cell('C7');
  else state.objects.push({ id: 'windwalker-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: cell('C7') });
  const crossed = move(state, 'C8');
  assert.deepEqual(crossed.players.P1.visualMovement?.path, [cell('C7'), cell('C8')]);
  assertNoSlide(crossed, 'C8', `Windwalker through ${occupant}`);
  assert.equal(crossed.players.P1.movementRemaining, 0);
  assert.equal(applyCommand(state, { type: 'move', playerId: 'P1', to: cell('C7') }).ok, occupant === 'enemy', 'Windwalker can step onto an enemy on a Slide while reserving exit MOV.');
}

const linearShizzle = setup('shizzle');
linearShizzle.phase = 'choosing-shizzle-destination'; linearShizzle.shizzle!.consume = false;
assertNoSlide(step(linearShizzle, { type: 'shizzle-destination', playerId: 'P1', to: cell('C8') }), 'C8', 'Linear Shizzle across a Slide');
const trenchLine = setup('shizzle', 'C5');
trenchLine.phase = 'choosing-shizzle-destination'; trenchLine.shizzle!.consume = false;
assert.equal(applyCommand(trenchLine, { type: 'shizzle-destination', playerId: 'P1', to: cell('C7') }).ok, false, 'Linear Shizzle cannot cross a forbidden Trench Slide ascent as an intermediate step.');

const trenchFloorLine = setup('shizzle', 'D4');
trenchFloorLine.phase = 'choosing-shizzle-destination';
trenchFloorLine.shizzle!.consume = false;
assert.equal(applyCommand(trenchFloorLine, { type: 'shizzle-destination', playerId: 'P1', to: cell('D6') }).ok, false, 'Linear Shizzle cannot climb orthogonally from the Trench floor.');

const detour = setup('swiftform', 'D5');
detour.players.P1.swiftformCanPassEnemies = false;
const aroundTrench = move(detour, 'D6');
assert.deepEqual(aroundTrench.players.P1.visualMovement?.path, [cell('C5'), cell('B6'), cell('C6'), cell('D6')], 'A character can leave the Trench, then climb from ordinary Low Ground.');

const shadowEntry = setup('shadow', 'C5');
Object.assign(shadowEntry, { spectreShadow: { casterId: 'P1', level: 1, originPosition: cell('A1'), trail: [cell('D6')], undo: null } });
shadowEntry.players.P1.movementRemaining = 1;
assert.notDeepEqual(movementPath(shadowEntry, shadowEntry.players.P1, cell('D6')), [cell('D6')], 'Entering the shadow trail cannot bypass the Trench Slide ascent restriction.');
assert.equal(applyCommand(shadowEntry, { type: 'move', playerId: 'P1', to: cell('D6') }).ok, false);

const pipe = createPipeTestState(false, 'shinobi', 'dummy');
pipe.phase = 'active'; pipe.activePlayerId = 'P1'; pipe.players.P1.freeMoveUsed = true;
pipe.objects = []; pipe.players.P1.position = cell('D3'); pipe.players.P2.position = cell('H8');
pipe.players.P1.movementRemaining = 4;
const ordinaryPipe = move(pipe, 'E3');
assert.deepEqual(ordinaryPipe.players.P1.position, cell('F3'), 'Ordinary movement still triggers the Pipe Slide.');
pipe.players.P1.swiftformCanPassEnemies = true;
const traversingPipe = move(pipe, 'E3');
assertNoSlide(traversingPipe, 'E3', 'Swiftform on the Pipe');
assert.deepEqual(move(traversingPipe, 'D3').players.P1.position, cell('D3'), 'A Pipe Slide-only Square permits a High Ground exit.');

assert.deepEqual(move(traversingPipe, 'D2').players.P1.visualMovement?.path, [cell('D2')], 'A Pipe Slide still permits a diagonal High Ground exit.');

const ordinary = setup('swiftform'); ordinary.players.P1.swiftformCanPassEnemies = false;
assert.deepEqual(move(ordinary, 'C7').players.P1.position, cell('C8'), 'Without a traversal ability, ordinary Slide effects remain active.');
console.log('Slide traversal checks passed.');
