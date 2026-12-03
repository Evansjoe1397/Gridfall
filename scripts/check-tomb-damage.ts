import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, dealDamage, type GameCommand, type GameState } from '../shared/game.ts';

function step(state: GameState, command: GameCommand): GameState {
  const before = JSON.stringify(state), result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error); assert.equal(JSON.stringify(state), before); return result.state;
}
function setup(stack: boolean, rage: number, defense: 'tomb-block' | 'graveyard' | null) {
  const state = createHotseatTestState(true, 'orkk', 2, 'wreckna');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const p of Object.values(state.players)) { p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null]; }
  Object.assign(state.players.P1, { position: { x: 2, y: 2 }, rageStacks: rage, hand: [{ instanceId: 'attack', cardId: 'attack-3' }] });
  Object.assign(state.players.P2, { position: { x: 3, y: 2 }, wrecknaInsideTombId: 'occupied', hp: 10, hand: defense ? [{ instanceId: 'defense', cardId: defense }] : [] });
  state.objects.push({ id: 'occupied', name: 'Tomb', kind: 'tomb', ownerId: 'P2', hp: 3, maxHp: 3, heavy: true, position: { x: 3, y: 2 } });
  return state;
}
function declare(state: GameState, objectTarget = true) {
  return step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: objectTarget ? 'occupied' : 'P2', targetKind: objectTarget ? 'object' : 'player' });
}
function defend(state: GameState, defense: boolean) {
  state = step(state, defense ? { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' } : { type: 'pass-defense', playerId: 'P2' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  return state;
}
const ack = (state: GameState) => step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });

for (const stack of [false, true]) for (const defense of ['tomb-block', 'graveyard', null] as const) for (const rage of [0, 1, 2, 3, 5]) for (const objectTarget of [false, true]) {
  const initial = setup(stack, rage, defense);
  let state = defend(declare(initial, objectTarget), defense !== null);
  const reveal = state.combatReveal!;
  assert.ok(reveal);
  const incoming = Math.max(0, reveal.attackTotal - reveal.defendTotal), expectedDamage = Math.max(0, incoming - 1);
  assert.equal(reveal.combatDamage, expectedDamage, 'Combat summary uses actual HP rollover');
  assert.equal(state.players.P2.hp, 10 - expectedDamage);
  assert.equal(state.objects.some(o => o.id === 'occupied'), incoming === 0, 'First actual Damage breaks the Tomb; wins/ties preserve it');
  assert.equal(state.players.P2.matchStats?.combatDamageBlocked, reveal.attackTotal - expectedDamage, 'Tomb absorption is counted exactly once');
  assert.equal(state.players.P1.matchStats?.attackDamage ?? 0, expectedDamage, 'Attack stats count rollover only');
  assert.equal(state.players.P1.matchStats?.totalDamage ?? 0, expectedDamage);
  assert.equal(state.objectPushAnimations.filter(e => e.objectId === 'occupied' && e.destroy).length, incoming > 0 ? 1 : 0);
  assert.equal(state.objectPushAnimations.filter(e => e.damage?.playerId === 'P2').reduce((total, e) => total + e.damage!.amount, 0), expectedDamage);
  state = ack(state); assert.equal(state.players.P2.hp, 10 - expectedDamage, 'Acknowledgement cannot apply rollover twice');
  assert.ok(!state.objects.some(o => o.kind === 'tomb' && o.id !== 'occupied'), 'Inside Tomb Block cannot create a replacement Tomb');
}

// Later damage in the same combat cannot reuse the old Tomb ID for immunity.
let state = declare(setup(true, 0, 'graveyard'));
assert.equal(dealDamage(state, state.players.P2, 4, false, 'P1', 'attack', true), 3);
assert.equal(state.players.P2.hp, 7); assert.equal(state.players.P2.wrecknaInsideTombId, null);
assert.equal(dealDamage(state, state.players.P2, 2, false, 'P1', 'attack', true), 2);
assert.equal(state.players.P2.hp, 5);
assert.equal(state.objectPushAnimations.filter(e => e.objectId === 'occupied' && e.destroy).length, 1);

// Independent prevention takes priority; no Damage means no broken Tomb.
state = declare(setup(true, 5, 'graveyard')); state.pendingAttack!.immortalityNegatesDamage = true;
assert.equal(dealDamage(state, state.players.P2, 5, false, 'P1', 'attack'), 0);
assert.ok(state.objects.some(o => o.id === 'occupied')); assert.equal(state.players.P2.hp, 10);

// A defense that cannot be used inside a Tomb must not trap the response.
state = setup(true, 0, null);
state.players.P2.hand = [{ instanceId: 'oracle', cardId: 'oracle', oracleValue: 1 }];
state = ack(defend(declare(state), false));
assert.equal(state.players.P2.hp, 8);

for (const phylacteryTomb of [false, true]) {
  state = setup(true, 5, 'tomb-block'); state.players.P2.hp = 2;
  if (phylacteryTomb) Object.assign(state.objects[0], { phylacteryType: 'might', phylacteryOwnerId: 'P2' });
  state = ack(defend(declare(state), true));
  assert.equal(state.players.P2.hp, 0); assert.equal(state.phase, 'finished'); assert.equal(state.winner, 'P1');
  assert.ok(!state.objects.some(o => o.id === 'occupied'), 'A Phylactery Tomb is destroyed before checking The Lich survival floor');
}
console.log('Tomb Damage checks passed: both combat modes and targeting paths, win/tie/loss/unopposed Damage, 1-point absorption, HP rollover, no repeat shield, stats/visuals/acknowledgements, independent prevention, lethal and Phylactery Tombs.');
