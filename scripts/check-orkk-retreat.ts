import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardDefinition, createHotseatTestState, effectiveMoveRange, simulateGameCommand, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { chooseOrkkCommand } from '../src/orkk-bot.ts';

const fixtures = JSON.parse(readFileSync(new URL('./orkk-retreat-2026-11-23.fixture.json', import.meta.url), 'utf8')) as { event: number; observation: MerylinObservation }[];
const snapshot = (event: number) => structuredClone(fixtures.find(f => f.event === event)!.observation.state);
function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state), random = Math.random;
  Math.random = () => { throw Error('Retreat planning must not consume live randomness'); };
  try {
    const result = chooseOrkkCommand(observeMerylinMatch(state)); assert.ok(result, JSON.stringify({ phase: state.phase, active: state.activePlayerId, hp: state.players.P2.hp, actions: state.players.P2.actionsRemaining, movement: state.players.P2.movementRemaining, hand: state.players.P2.hand.map(c => c.cardId) }));
    assert.equal(JSON.stringify(state), before); assert.ok(simulateGameCommand(state, result.command).ok);
    return result.command;
  } finally { Math.random = random; }
}
function step(state: GameState, command: GameCommand): GameState {
  const result = simulateGameCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); return result.state;
}
function finish(state: GameState) {
  const commands: GameCommand[] = [], positions = new Set([JSON.stringify(state.players.P2.position)]);
  for (let n = 0; n < 9 && state.activePlayerId === 'P2'; n++) {
    const command = choose(state); commands.push(command); state = step(state, command);
    if (command.type === 'move') {
      const square = JSON.stringify(state.players.P2.position);
      assert.ok(!positions.has(square), 'Retreat never returns to an already visited endpoint'); positions.add(square);
    }
  }
  assert.equal(state.activePlayerId, 'P1'); return { state, commands };
}

// Probe actual move/Attack commands for a plausible public enemy Card. Summon
// plus Free Move can leave Merylin one Action and her normal 2 MOV next turn.
// This is a counterfactual threat, not knowledge of her hidden Hand.
function canChaseAndAttack(source: GameState, cardId: CardTypeId, movement = effectiveMoveRange(source.players.P1)): boolean {
  const state = structuredClone(source); state.activePlayerId = 'P1'; state.phase = 'active';
  state.pendingAttack = null; state.combatReveal = null;
  Object.assign(state.players.P1, { merylinSummonActive: true, actionsRemaining: 1, movementRemaining: movement, freeMoveUsed: true,
    hand: [{ instanceId: 'public-threat-hypothesis', cardId }] });
  const origins = [state];
  for (let i = 0; i < 64; i++) {
    const next = simulateGameCommand(state, { type: 'move', playerId: 'P1', to: { x: i % 8 + 1, y: Math.floor(i / 8) } });
    if (next.ok && next.state.phase === 'active') origins.push(next.state);
  }
  return origins.some(position => simulateGameCommand(position, { type: 'attack', playerId: 'P1', cardInstanceId: 'public-threat-hypothesis', targetId: 'P2', targetKind: 'player' }).ok);
}

// Recorded Round 9: no defender, 4 HP, three unused MOV. Retreat before Guard
// instead of staying C7 where Frostmourne/Lightbringer can reach next turn.
let state = snapshot(861); assert.equal(state.players.P2.hand.filter(c => cardDefinition(c).kind === 'defend').length, 0);
assert.ok(canChaseAndAttack(state, 'frostmourne'));
const retreat = choose(state); assert.equal(retreat.type, 'move'); state = step(state, retreat);
assert.deepEqual(state.players.P2.position, { x: 1, y: 5 });
assert.equal(canChaseAndAttack(state, 'frostmourne'), false);
assert.equal(canChaseAndAttack(state, 'lightbringer'), false);
assert.ok(canChaseAndAttack(state, 'excalibur'), 'Range-2 Excalibur remains a threat; retreat is not guaranteed immunity');
assert.ok(canChaseAndAttack(state, 'frostmourne', 4), 'A genuinely faster enemy can catch this retreat');
let result = finish(snapshot(861));
assert.equal(result.state.players.P2.hp, 4);
assert.ok(result.commands.some(c => c.type === 'guard'));
assert.ok(result.state.players.P2.hand.some(c => c.cardId === 'knee-blast'), 'Do not spend the Attack to escape when existing MOV suffices');

// Recorded Round 10: a weak single defender does not make 2 HP safe. Move to
// A5, then Guard and clean up while retaining Double!, rather than standing C7.
result = finish(snapshot(925));
assert.equal(result.commands[0].type, 'move');
assert.deepEqual(result.state.players.P2.position, { x: 1, y: 4 });
assert.equal(result.state.players.P2.hp, 2);
assert.ok(result.state.players.P2.hand.some(c => c.cardId === 'double'));

// A Yellow detour before a useful Guard is worthwhile with spare MOV.
const guardedYellow = finish(snapshot(755));
assert.deepEqual(guardedYellow.state.players.P2.position, { x: 4, y: 7 });
assert.ok(guardedYellow.commands.some(command => command.type === 'guard'));
assert.ok(guardedYellow.state.players.P2.hand.some(card => card.cardId === 'arcane-shield'));
const slow = snapshot(861); slow.players.P1.moveRange = 1;
assert.notDeepEqual(choose(slow), retreat, 'Use the opponent movement allowance rather than a fixed safe distance');
const fast = snapshot(861); fast.players.P1.moveRange = 4;
const chasedYellow = finish(fast);
assert.deepEqual(chasedYellow.state.players.P2.position, { x: 4, y: 7 }, 'Use spare MOV for Yellow when a faster opponent still catches the retreat.');
assert.ok(chasedYellow.commands.some(command => command.type === 'guard'));
assert.ok(chasedYellow.commands.every(command => command.type !== 'dash'), 'Do not discard a card to buy an escape the opponent can still catch.');

// Public mobility development must be considered even before it is activated.
const windwalker = snapshot(861); windwalker.players.P1.spellEcho[2] = { instanceId: 'public-windwalker', cardId: 'windwalker-stance' };
assert.notDeepEqual(choose(windwalker), retreat);

// Immediate wins outrank safety; low HP/no defenders cannot force endless flight.
state = createHotseatTestState(true, 'merylin', 2, 'orkk');
Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {} });
state.players.P1.position = { x: 4, y: 3 }; state.players.P1.hp = 1; state.players.P1.hand = [];
state.players.P2.position = { x: 3, y: 3 }; state.players.P2.hp = 1; state.players.P2.rageStacks = 5;
state.players.P2.hand = [{ instanceId: 'finish', cardId: 'fistbolt' }]; state.players.P2.freeMoveUsed = true;
assert.equal(choose(state).type, 'attack');

// No hidden opponent Hand or own shuffled draw order influences the escape.
state = snapshot(861); const reference = choose(state); const changed = structuredClone(state);
changed.players.P1.hand = changed.players.P1.hand.map(c => c.instanceId.startsWith('unknown-') ? { ...c, cardId: 'frostmourne' } : c);
changed.players.P1.deck.reverse(); changed.players.P2.deck.reverse();
assert.deepEqual(choose(changed), reference);
console.log('Orkk retreat checks passed: actual 4/2 HP escapes, legal chase costs/terrain/range, Excalibur caveat, movement speeds, public Windwalker, recovery/defense reserve, urgent win, no oscillation and privacy/RNG isolation.');
