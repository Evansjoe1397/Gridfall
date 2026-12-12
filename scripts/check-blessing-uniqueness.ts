import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, drawCards, effectiveMoveRange, queueBlessingCard, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';

const blessings: CardTypeId[] = ['blessing-light', 'blessing-prayer', 'blessing-might', 'blessing-shield', 'blessing-swiftness', 'blessing-faith'];
function setup(): GameState {
  const state = createHotseatTestState(true, 'john-christ', 2, 'dummy');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {} });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  state.players.P1.position = { x: 2, y: 2 }; state.players.P2.position = { x: 3, y: 2 };
  state.players.P1.hp = 8; state.players.P1.stoicShell = false;
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const before = JSON.stringify(state), result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error); assert.equal(JSON.stringify(state), before); return result.state;
}
function absent(state: GameState, id: string) {
  const p = state.players.P1;
  assert.ok(![...p.hand, ...p.deck, ...p.discard, ...(p.removedDeck ?? [])].some(c => c.instanceId === id), 'Old positive Blessing is Removed, not discarded or recycled');
}

// Every Blessing obeys the Hand cap when drawn, without touching stored copies of that type.
for (const cardId of blessings) for (const unspent of [0, 2]) {
  const state = setup(), p = state.players.P1;
  p.freeMoveUsed = true; p.movementRemaining = unspent; p.johnCumulativeMovementRemaining = unspent;
  p.hand = [{ instanceId: 'old', cardId }, { instanceId: 'other', cardId: cardId === 'blessing-light' ? 'blessing-might' : 'blessing-light' }];
  p.deck = [{ instanceId: 'stored-deck', cardId }, { instanceId: 'drawn', cardId }];
  p.discard = [{ instanceId: 'stored-discard', cardId }];
  const range = effectiveMoveRange(p);
  assert.equal(drawCards(p, 1), 1);
  absent(state, 'old'); assert.equal(p.hand.filter(c => c.cardId === cardId).length, 1);
  assert.ok(p.hand.some(c => c.instanceId === 'drawn')); assert.ok(p.hand.some(c => c.instanceId === 'other'));
  assert.ok(p.deck.some(c => c.instanceId === 'stored-deck')); assert.ok(p.discard.some(c => c.instanceId === 'stored-discard'));
  assert.equal(effectiveMoveRange(p), range); assert.equal(p.movementRemaining, unspent, 'Refreshing Swiftness does not create or lose MOV');
}

for (const cardId of blessings.filter(id => id !== 'blessing-faith')) for (const traitBlocked of [false, true]) {
  let state = setup(); state.activePlayerId = 'P2';
  state.players.P1.hand = [{ instanceId: 'old', cardId }]; state.players.P1.traitBlocked = traitBlocked;
  queueBlessingCard(state.players.P1, cardId); queueBlessingCard(state.players.P1, cardId);
  state = step(state, { type: 'end-turn', playerId: 'P2' });
  absent(state, 'old');
  const held = state.players.P1.hand.filter(c => c.cardId === cardId);
  assert.equal(held.length, 1); assert.notEqual(held[0].instanceId, 'old');
  const animations = state.blessingAnimations.filter(a => a.cardId === cardId);
  assert.equal(animations.length, 2); assert.equal(animations.at(-1)?.cardInstanceId, held[0].instanceId);
  assert.equal(animations[0].revealStoicShell, !traitBlocked); assert.equal(animations[1].revealStoicShell, false);
  assert.equal(state.players.P1.stoicShell, !traitBlocked); assert.equal(state.players.P1.hp, 8, 'A fresh Shell does not retroactively heal at this turn start');
}

for (const [perk, position, blessing] of [['blessed-prayer', 1, 'blessing-prayer'], ['inner-peace', 3, 'blessing-faith']] as const) {
  let state = setup(); state.players.P1.hand = [{ instanceId: 'old', cardId: blessing }];
  state.players.P1.spellEcho[position - 1] = { instanceId: 'perk', cardId: perk };
  state = step(state, { type: 'use-echo-perk', playerId: 'P1', position });
  absent(state, 'old'); assert.equal(state.players.P1.hand.filter(c => c.cardId === blessing).length, 1);
  assert.equal(state.players.P1.stoicShell, true); assert.equal(state.blessingAnimations.at(-1)?.source, 'perk');
}

for (const stack of [false, true]) {
  let state = setup(); Object.assign(state, { simultaneousCombatStack: stack });
  state.players.P1.hand = [{ instanceId: 'old', cardId: 'blessing-light' }, { instanceId: 'attack', cardId: 'blessed-light' }];
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, { type: 'pass-defense', playerId: 'P2' });
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  assert.ok(state.players.P1.hand.some(c => c.instanceId === 'old'), 'Replacement waits for both acknowledgements');
  state = step(state, { type: 'ack-combat', playerId: 'P2' });
  absent(state, 'old'); assert.equal(state.players.P1.hand.filter(c => c.cardId === 'blessing-light').length, 1);
  assert.equal(state.players.P1.stoicShell, true);
}
console.log('Blessing uniqueness passed: all six types, draws, queued duplicates, distinct types/stored copies, fresh IDs/animations/Shell, blocked Trait, MOV-neutral Swiftness, Perks and acknowledged Attacks in both modes.');
