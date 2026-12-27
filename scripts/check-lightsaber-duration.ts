import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, effectiveMoveRange, lightsaberStackCount, markCharacterMoved,
  type CardTypeId, type GameCommand, type GameState, type HotseatCharacterId } from '../shared/game.ts';

const card = (cardId: CardTypeId) => ({ cardId, instanceId: cardId });

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

function end(state: GameState): GameState {
  return step(state, { type: 'end-turn', playerId: state.activePlayerId });
}

function setup(stacks = 0, opponent: HotseatCharacterId | 'dummy' = 'dummy', playerCount: 2 | 3 = 2): GameState {
  const state = createHotseatTestState(true, 'shinobi', playerCount, opponent);
  Object.assign(state, { objects: [], elevations: {}, simultaneousCombatStack: true });
  Object.assign(state.players.P1, { position: { x: 3, y: 3 }, hand: [], deck: [], discard: [],
    lightsaberBuff: stacks > 0, lightsaberStacks: stacks });
  Object.assign(state.players.P2, { position: { x: 7, y: 6 }, hand: [], deck: [], discard: [] });
  if (playerCount === 3) Object.assign(state.players.P3, { hand: [], deck: [], discard: [] });
  return state;
}

function assertStacks(state: GameState, stacks: number, message?: string) {
  const player = state.players.P1;
  assert.equal(player.lightsaberStacks, stacks, message);
  assert.equal(player.lightsaberBuff, stacks > 0, message);
}

function confirmCombat(state: GameState) {
  const first = step(state, { type: 'ack-combat', playerId: 'P1' });
  return step(first, { type: 'ack-combat', playerId: 'P2' });
}

let stationary = end(setup());
assertStacks(stationary, 1);
stationary = end(stationary);
assertStacks(stationary, 1, 'One stack carries into a fresh turn.');
stationary = end(stationary);
assertStacks(stationary, 2, 'Another stationary turn adds a second stack.');
assert.equal(effectiveMoveRange(stationary.players.P1), 3, 'Two stacks still grant only +1 MOV.');
stationary = end(stationary);
assertStacks(stationary, 1, 'Two stacks lose exactly one at the start of the next Shinobi turn.');
assertStacks(end(setup(2)), 2, 'Stationary gain respects the cap.');

for (const stacks of [0, 1, 2]) {
  let state = setup(stacks);
  const shinobi = state.players.P1;
  Object.assign(shinobi, { freeMoveUsed: true, movementRemaining: 1, spellEcho: [null, card('higround-advantage'), null] });
  state.players.P2.position = { x: 4, y: 2 };
  shinobi.hand = [card('light-the-saber')];
  const highGround = step(state, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
  assertStacks(highGround, Math.min(2, stacks + 1));
  assert.equal(highGround.players.P1.movementRemaining, stacks === 0 ? 2 : 1, 'Gain MOV only on activation.');

  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'light-the-saber', targetId: 'P2' });
  assert.equal(state.pendingAttack?.attackValue, stacks === 0 ? 2 : 3, 'The ATT bonus is always +1.');
  state = step(state, { type: 'pass-defense', playerId: 'P2' });
  state = confirmCombat(state);
  assertStacks(state, Math.min(2, stacks + 1), 'Light the Saber adds one stack after combat.');
  assert.equal(state.players.P1.movementRemaining, stacks === 0 ? 2 : 1);
  assert.equal(state.players.P2.hand.filter(held => held.cardId === 'pinned').length, 1);

  let swift = setup(stacks);
  swift.players.P1.spellEcho = [null, null, card('swiftform')];
  swift = step(swift, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
  const movedSwift = step(swift, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
  assertStacks(movedSwift, stacks, 'Moving before Swiftform resolves preserves the stack count during the turn.');
  assertStacks(end(movedSwift), Math.max(0, stacks - 1) + 1, 'Swiftform grants its stack after the movement loss.');
  assertStacks(end(swift), 2, 'A stationary Swiftform turn can gain two stacks.');
}

for (const stacks of [0, 1, 2]) {
  let moved = step(setup(stacks), { type: 'free-move', playerId: 'P1' });
  for (const x of [4, 5]) {
    moved = step(moved, { type: 'move', playerId: 'P1', to: { x, y: 3 } });
    assertStacks(moved, stacks, 'Moving several times leaves the status intact until turn end.');
  }
  assertStacks(end(moved), Math.max(0, stacks - 1), 'MOV spent on movement costs just one stack.');
}

let gainedAfterMove = setup(0);
gainedAfterMove.players.P1.hand = [card('light-the-saber')];
gainedAfterMove.players.P2.position = { x: 5, y: 3 };
gainedAfterMove = step(gainedAfterMove, { type: 'free-move', playerId: 'P1' });
gainedAfterMove = step(gainedAfterMove, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
gainedAfterMove = step(gainedAfterMove, { type: 'attack', playerId: 'P1', cardInstanceId: 'light-the-saber', targetId: 'P2' });
gainedAfterMove = confirmCombat(step(gainedAfterMove, { type: 'pass-defense', playerId: 'P2' }));
assertStacks(gainedAfterMove, 1, 'An ability can grant Lightsaber after movement.');
assertStacks(end(gainedAfterMove), 1, 'Movement before the first stack preserves the new stack.');
assertStacks(end(end(gainedAfterMove)), 1, 'The new stack lasts through the enemy turn.');
const movedAgain = step(gainedAfterMove, { type: 'move', playerId: 'P1', to: { x: 3, y: 3 } });
assertStacks(end(movedAgain), 0, 'Spending MOV after the grant costs a stack.');
assertStacks(end(step(movedAgain, { type: 'undo-last-action', playerId: 'P1' })), 1, 'Undoing the move after the grant saves the stack.');

for (const stacks of [0, 1]) {
  const start = setup(stacks);
  start.players.P1.spellEcho = [null, card('higround-advantage'), null];
  const freeMove = step(start, { type: 'free-move', playerId: 'P1' });
  const move = { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } } as const;
  const use = { type: 'use-echo-perk', playerId: 'P1', position: 2 } as const;
  const acquiredAfterMoving = step(step(freeMove, move), use);
  assertStacks(acquiredAfterMoving, stacks + 1);
  assertStacks(end(acquiredAfterMoving), 1, 'Higround Advantage keeps its new stack, and an older stack pays for movement.');
  assertStacks(end(step(step(freeMove, use), move)), stacks, 'Moving after activating Higround Advantage costs one stack.');
}

let portal = setup();
portal.players.P1.hand = [card('portal')];
portal = step(portal, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'portal' });
portal = step(portal, { type: 'portal-teleport', playerId: 'P1', to: { x: 5, y: 3 } });
assert.equal(portal.players.P1.movedThisTurn, false);
assertStacks(end(portal), 1, 'Portal remains exempt.');

let dance = setup();
dance.players.P1.hand = [card('dance-through')];
dance.players.P2.position = { x: 4, y: 3 };
dance = step(dance, { type: 'attack', playerId: 'P1', cardInstanceId: 'dance-through', targetId: 'P2' });
dance = confirmCombat(step(dance, { type: 'pass-defense', playerId: 'P2' }));
dance = step(dance, { type: 'move', playerId: 'P1', to: { x: 3, y: 4 } });
dance = step(dance, { type: 'end-dance', playerId: 'P1' });
assert.equal(dance.players.P1.movedThisTurn, false);
assertStacks(end(dance), 1, 'Dance Through movement remains exempt.');

for (const startingStacks of [0, 1]) {
  let forced = setup(startingStacks, 'shinobi');
  Object.assign(forced.players.P2, { position: { x: 6, y: 3 }, spellEcho: [card('force-pull'), null, null] });
  forced = end(forced);
  const beforePull = forced.players.P1.position;
  forced = step(forced, { type: 'use-echo-perk', playerId: 'P2', position: 1 });
  forced = step(forced, { type: 'force-pull-target', playerId: 'P2', targetId: 'P1', targetKind: 'player' });
  assert.notDeepEqual(forced.players.P1.position, beforePull);
  assertStacks(forced, startingStacks + 1, 'An enemy pull keeps stacks active throughout the enemy turn.');
  forced = end(forced);
  assertStacks(forced, startingStacks, 'Forced movement and two-stack decay do not remove separate stacks.');
  assert.equal(forced.players.P1.movedThisTurn, false);
  assertStacks(end(forced), startingStacks + 1, 'Enemy movement does not cancel a later stationary gain.');
}

let pushed = setup(2, 'magician');
pushed.players.P2.position = { x: 4, y: 3 };
pushed.players.P1.hand = [card('attack-3')];
pushed.players.P2.hand = [card('arcane-barrier')];
pushed = step(pushed, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack-3', targetId: 'P2' });
pushed = step(pushed, { type: 'defend', playerId: 'P2', cardInstanceId: 'arcane-barrier' });
pushed = confirmCombat(pushed);
assert.deepEqual(pushed.players.P1.position, { x: 2, y: 3 });
assertStacks(pushed, 2);
assertStacks(end(pushed), 1, 'An enemy push during the Shinobi turn counts at turn end.');

let jump = end(setup(0, 'orkk'));
jump.players.P1.hand = [card('double-jump')];
Object.assign(jump.players.P2, { position: { x: 4, y: 3 }, hand: [card('attack-2')] });
jump = step(jump, { type: 'attack', playerId: 'P2', cardInstanceId: 'attack-2', targetId: 'P1' });
jump = confirmCombat(step(jump, { type: 'defend', playerId: 'P1', cardInstanceId: 'double-jump' }));
jump = step(jump, { type: 'move', playerId: 'P1', to: { x: 3, y: 4 } });
jump = step(jump, { type: 'move', playerId: 'P1', to: { x: 3, y: 5 } });
assert.equal(jump.players.P1.movedThisTurn, false);
assertStacks(end(jump), 1, 'Off-turn movement from Double Jump is exempt.');

let undo = step(setup(), { type: 'free-move', playerId: 'P1' });
undo = step(undo, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
undo = step(undo, { type: 'undo-last-action', playerId: 'P1' });
assert.equal(undo.players.P1.movedThisTurn, false);
assertStacks(end(undo), 1, 'Undo restores eligibility for the stationary stack.');

let multipleRivals = end(setup(1, 'orkk', 3));
markCharacterMoved(multipleRivals.players.P1, 'enemy-ability');
multipleRivals = end(multipleRivals);
assert.equal(multipleRivals.activePlayerId, 'P3');
assertStacks(multipleRivals, 2, 'The first enemy turn does not consume the stack.');
markCharacterMoved(multipleRivals.players.P1, 'enemy-ability');
assertStacks(end(multipleRivals), 1, 'Several forced moves between turns cost one stack in total.');

for (const stacks of [0, 1, 2]) {
  let burning = setup(stacks);
  const shinobi = burning.players.P1;
  shinobi.hand = [{ ...card('burning'), sourcePlayerId: 'P2' }];
  shinobi.freeMoveUsed = true;
  const hpBefore = shinobi.hp;
  burning = step(burning, { type: 'dash', playerId: 'P1' });
  assert.equal(burning.players.P1.visualMovement?.path.length, stacks > 0 ? 3 : 2);
  assert.equal(burning.players.P1.hp, hpBefore - 1);
  assert.equal(burning.activePlayerId, 'P2');
  assertStacks(burning, Math.max(0, stacks - 1), 'Burning Dash spends MOV and loses one stack.');

  let panicked = setup(stacks);
  panicked.players.P1.hand = [{ ...card('panic'), sourcePlayerId: 'P2' }];
  panicked = step(panicked, { type: 'free-move', playerId: 'P1' });
  assert.ok(panicked.players.P1.visualMovement?.path.length);
  assertStacks(panicked, stacks, 'Panic movement also delays the loss until turn end.');
  assertStacks(end(panicked), Math.max(0, stacks - 1));
}

const stationaryDash = setup();
Object.assign(stationaryDash.players.P1, { hand: [{ ...card('burning'), sourcePlayerId: 'P2' }], freeMoveUsed: true, moveRange: 0 });
const dashEnded = step(stationaryDash, { type: 'dash', playerId: 'P1' });
assert.equal(dashEnded.players.P1.visualMovement?.path.length ?? 0, 0);
assertStacks(dashEnded, 1, 'A Dash that cannot move still qualifies for the stationary gain.');

let cursed = setup(1);
cursed.players.P1.traitBlocked = true;
assert.equal(effectiveMoveRange(cursed.players.P1), 2);
assertStacks(end(cursed), 1, 'Curse suppresses the passive stack gain.');
cursed.players.P1.spellEcho = [null, card('higround-advantage'), null];
cursed = step(cursed, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assertStacks(cursed, 2, 'Card-granted stacks can accumulate while Curse suppresses bonuses.');
assert.equal(effectiveMoveRange(cursed.players.P1), 2);
assertStacks(end(cursed), 2);

const legacy = setup(0);
Object.assign(legacy.players.P1, { lightsaberBuff: true, lightsaberMovementProtection: true, movedThisTurn: true });
assert.equal(lightsaberStackCount(legacy.players.P1), 2, 'Recover a duration stack spent early by the older rules.');
assertStacks(end(legacy), 1, 'An old movement checkpoint converts before turn end charges the stack.');

console.log('Lightsaber checks passed: grants, cap, turn timing, movement sources, FFA, Curse, and legacy saves.');
