import assert from 'node:assert/strict';
import { absorbFlames, addForcedStatusCard, applyCommand, burningResistance, createHotseatTestState, modifySquare, type GameCommand, type GameState } from '../shared/game.ts';

function setup(charges = 0, count = 0, blocked = false): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks');
  Object.assign(state, { phase: 'active', objects: [], elevations: {} });
  for (const p of Object.values(state.players)) {
    p.hand = []; p.deck = []; p.discard = []; p.removedDeck = []; p.spellEcho = [null, null, null];
    p.freeMoveUsed = true; p.movementRemaining = 0;
  }
  Object.assign(state.players.P1, { hp: 10, pyroCharges: charges, traitBlocked: blocked, position: { x: 2, y: 1 } });
  state.players.P2.position = { x: 7, y: 6 };
  for (let i = 0; i < count; i++) state.players.P1.hand.push({ instanceId: `fire-${i}`, cardId: 'burning', sourcePlayerId: 'P2' });
  return state;
}
function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}

for (const charges of [0, 1, 2, 3]) for (const count of [1, 2, 3, 4, 5]) for (const blocked of [false, true]) for (const dash of [false, true]) {
  let state = setup(charges, count, blocked);
  const original = JSON.stringify(state), resistance = blocked ? 0 : Math.min(2, charges);
  assert.equal(burningResistance(state.players.P1), resistance);
  state = step(state, { type: dash ? 'dash' : 'end-turn', playerId: 'P1' });
  const damage = Math.max(0, count - resistance);
  assert.equal(state.players.P1.hp, 10 - damage, `${count} Burning, ${charges} Charges, blocked ${blocked}, Dash ${dash}`);
  assert.equal(state.players.P1.pyroCharges, charges, 'Resistance never spends or generates Charges');
  assert.equal(state.players.P2.matchStats.attackDamage, damage, 'Credit only actual unresisted Damage to the source Fyrebanks');
  assert.equal(state.players.P2.matchStats.totalDamage, damage);
  assert.equal(state.players.P1.hand.filter(c => c.cardId === 'burning').length, dash ? 0 : count, 'Turn end retains Burning; Dash Removes it');
  assert.equal(state.players.P1.removedDeck?.filter(c => c.cardId === 'burning').length, dash ? count : 0);
  if (dash && charges > 0 && !blocked) {
    assert.equal(state.phase, 'dashing'); assert.equal(state.players.P1.movementRemaining, 2 + count, 'All paid Cards retain their existing bonus MOV');
  }
  assert.equal(JSON.parse(original).players.P1.hp, 10);
}

// Protection repeats next turn with the same stored Charges; no per-Card allowance.
let state = setup(1, 2);
state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.players.P1.hp, 9);
state = step(state, { type: 'end-turn', playerId: 'P2' });
state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.players.P1.hp, 8);

// Shallow Water extinguishes after the resisted damage, even if damage is zero.
for (const charges of [1, 2]) {
  state = setup(charges, 2); assert.ok(modifySquare(state, state.players.P1.position, 'shallow-water'));
  state = step(state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(state.players.P1.hp, charges === 2 ? 10 : 9);
  assert.equal(state.players.P1.hand.length, 0); assert.equal(state.players.P1.removedDeck?.length, 2);
}

// A queued Patch Card still arrives after turn-end damage, with no retroactive hit.
state = setup(0); state.pendingDashBurning = { P1: 1 }; state.pendingDashBurningSources = { P1: ['P2'] };
state = step(state, { type: 'end-turn', playerId: 'P1' });
assert.equal(state.players.P1.hp, 10); assert.equal(state.players.P1.hand.filter(c => c.cardId === 'burning').length, 1);

// Hand-limit choices must not rerun damage or grant a second resistance budget.
state = setup(1, 2);
for (let i = 0; i < 5; i++) state.players.P1.hand.push({ instanceId: `limit-${i}`, cardId: 'defend-1' });
state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.players.P1.hp, 9);
for (const id of ['limit-0', 'limit-1']) state = step(state, { type: 'discard-card', playerId: 'P1', cardInstanceId: id });
state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.players.P1.hp, 9);

// Other characters keep normal Burning and grouped Rage, regardless of a stale Charge field.
state = setup(2, 3); state.players.P1.character = 'orkk';
state = step(state, { type: 'end-turn', playerId: 'P1' });
assert.equal(state.players.P1.hp, 7);
assert.equal(state.log.filter(line => line.includes('Rage from taking damage')).length, 1);

// Absorption retains the original Card/source and still heals/charges/restores spent MOV.
state = setup(); state.players.P2.position = { x: 3, y: 1 };
state.players.P2.hand = [{ instanceId: 'original-fire', cardId: 'burning', sourcePlayerId: 'P2' }];
state.players.P1.movementSpentThisTurn = 1;
state.players.P1.deck = [{ instanceId: 'no-bonus-draw', cardId: 'arch-beam' }];
assert.ok(absorbFlames(state, 'P1'));
assert.equal(state.players.P1.hand[0].instanceId, 'original-fire'); assert.equal(state.players.P1.hand[0].sourcePlayerId, 'P2');
assert.equal(state.players.P1.hp, 11); assert.equal(state.players.P1.pyroCharges, 1); assert.equal(state.players.P1.movementRemaining, 1);
assert.equal(state.players.P1.deck.length, 1); assert.equal(state.players.P1.removedDeck?.length, 0);

// A third-Charge discharge resets current resistance to zero before the turn ends.
state = setup(2, 1); state.players.P2.position = { x: 3, y: 1 };
state.players.P2.hand = [{ instanceId: 'third-charge-fire', cardId: 'burning', sourcePlayerId: 'P2' }];
assert.ok(absorbFlames(state, 'P1')); assert.equal(state.players.P1.pyroCharges, 0);
state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.players.P1.hp, 9);

// This is not blanket immunity to fire Attacks or Card acquisition.
state = setup(2); state.players.P2.position = { x: 4, y: 1 };
state.players.P2.hand = [{ instanceId: 'firebolt', cardId: 'firebolt' }]; state.activePlayerId = 'P2';
state = step(state, { type: 'play-perk', playerId: 'P2', cardInstanceId: 'firebolt', destination: 'direct' });
if (state.phase === 'choosing-fireball-target') state = step(state, { type: 'fireball-target', playerId: 'P2', targetId: 'P1', targetKind: 'player' });
assert.ok(state.players.P1.hp < 10, 'Direct fire Card Damage remains normal');
state = setup(2); assert.ok(addForcedStatusCard(state, state.players.P1, 'burning', 'hand', 'P2'));
assert.equal(state.players.P1.hand.length, 1, 'Charges do not prevent receiving Burning');
console.log('Burning resistance passed: 0/1/2 Charges, capped batches, blocked Trait, retained Charges/Cards, Dash removal/MOV, repeat turns, water/deferred fire/hand limit, attribution, ordinary absorption, discharge reset and other fire damage.');
