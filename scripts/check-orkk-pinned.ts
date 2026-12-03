import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, type GameCommand, type GameState } from '../shared/game.ts';
import { chooseOrkkCommand } from '../src/orkk-bot.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';

function setup(fresh = false): GameState {
  const state = createHotseatTestState(true, 'shinobi', 2, 'orkk');
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: { D4: 1, E4: 1, D5: 1, E5: 1 } });
  for (const p of Object.values(state.players)) {
    p.hand = []; p.deck = []; p.discard = []; p.spellEcho = [null, null, null];
    p.freeMoveUsed = true; p.movementRemaining = 0; p.actionsRemaining = 0;
  }
  state.players.P1.position = { x: 8, y: 6 }; state.players.P2.position = { x: 4, y: 3 };
  state.players.P2.hand = [{ instanceId: 'pin', cardId: 'pinned' }];
  state.players.P2.pinnedStacks = 1; state.players.P2.pinnedGainedThisTurn = Number(fresh);
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command); assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state); const decision = chooseOrkkCommand(observeMerylinMatch(state));
  assert.ok(decision); assert.equal(JSON.stringify(state), before); return decision.command;
}

let state = setup();
assert.equal(choose(state).type, 'end-turn', 'Wait safely for automatic removal instead of recycling the only old Pinned through a pointless Dash.');
state = step(state, choose(state));
assert.equal(state.players.P2.hand.length, 0); assert.equal(state.players.P2.discard.length, 0);
assert.equal(state.players.P2.removedDeck?.filter((card) => card.cardId === 'pinned').length, 1);

state = setup(); state.players.P2.hp = 4;
state.players.P2.position = { x: 2, y: 1 }; state.players.P1.position = { x: 3, y: 1 };
assert.equal(choose(state).type, 'dash', 'Use Pinned for Dash when the relocation escapes danger, even though waiting could remove it.');
state = step(state, choose(state));
assert.equal(state.phase, 'choosing-dash-discard');
const payment = choose(state); assert.equal(payment.type, 'discard-card');
if (payment.type === 'discard-card') assert.equal(payment.cardInstanceId, 'pin');
state = step(state, payment); assert.equal(state.phase, 'dashing');
const relocation = choose(state); assert.equal(relocation.type, 'move');
state = step(state, relocation);
assert.ok(Math.max(Math.abs(state.players.P2.position.x - state.players.P1.position.x), Math.abs(state.players.P2.position.y - state.players.P1.position.y)) > 1);

state = setup(true);
const waitFresh = step(state, { type: 'end-turn', playerId: 'P2' });
assert.equal(waitFresh.players.P2.hand[0]?.cardId, 'pinned', 'A newly gained Pinned is not eligible for automatic removal.');
assert.notEqual(choose(state).type, 'end-turn', 'Do not treat a new Pinned as one that expires this turn.');

state = setup(); state.players.P2.turnEndPinnedRemoved = true;
assert.notEqual(choose(state).type, 'end-turn', 'Already-used automatic removal cannot be counted again.');

state = setup(); state.players.P2.hand.push({ instanceId: 'pin-two', cardId: 'pinned' }); state.players.P2.pinnedStacks = 2;
const onlyOneExpires = step(state, { type: 'end-turn', playerId: 'P2' });
assert.equal(onlyOneExpires.players.P2.hand.filter((card) => card.cardId === 'pinned').length, 1, 'Waiting removes only one eligible Pinned, not every copy.');
assert.notEqual(choose(state).type, 'end-turn', 'Paying a finishing cost can clear an additional Pinned when several remain.');

state = setup(); state.players.P2.deck = [{ instanceId: 'useful-draw', cardId: 'knee-blast' }];
assert.equal(choose(state).type, 'guard', 'A worthwhile Guard draw can justify recycling Pinned despite automatic removal being available.');
state = step(state, choose(state)); state = step(state, choose(state));
assert.ok(state.players.P2.hand.some((card) => card.instanceId === 'useful-draw'));
assert.ok(state.players.P2.discard.some((card) => card.instanceId === 'pin'));

state = setup(); state.players.P2.actionsRemaining = 1; state.players.P1.hp = 1;
state.players.P1.position = { x: 5, y: 3 };
state.players.P2.hand.push({ instanceId: 'win', cardId: 'fistbolt' });
assert.equal(choose(state).type, 'attack', 'A winning Attack takes priority over waiting or Dash cleanup.');
state = setup(); state.players.P2.actionsRemaining = 1;
state.players.P2.hand = [{ instanceId: 'reward', cardId: 'fireball' }]; state.players.P2.pinnedStacks = 0;
state.players.P1.position = { x: 8, y: 7 }; state.players.P2.position = { x: 1, y: 0 };
assert.notEqual(choose(state).type, 'play-perk', 'Repositioning must not lead into an uncompletable out-of-range Fireball reward.');
state.players.P1.position = { x: 2, y: 0 }; state.players.P1.hp = 2;
assert.equal(choose(state).type, 'play-perk', 'A legal winning Fireball reward remains valuable.');
state = step(state, choose(state));
assert.equal(choose(state).type, 'fireball-target');
state = step(state, choose(state)); assert.equal(state.winner, 'P2');
console.log('Orkk Pinned decisions passed: automatic removal, useful Dash/Guard, multiple/fresh/already-removed exceptions, urgent wins and Fireball target safety.');
