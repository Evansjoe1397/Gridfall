import assert from 'node:assert/strict';
import { CARDS, addForcedStatusCard, applyCommand, cardDefinition, createHotseatTestState } from '../shared/game.ts';
import { characterStatusCards } from '../src/character-status-cards.ts';

const state = createHotseatTestState(true, 'fyrebanks', 2, 'orkk');
assert.ok(!CARDS.some(c => c.id === 'byrning'));
assert.deepEqual(characterStatusCards('fyrebanks').map(c => c.id), ['burning', 'headache']);
assert.equal(state.players.P1.byrningReserve, undefined);
assert.equal(addForcedStatusCard(state, state.players.P1, 'byrning', 'hand'), false);
assert.equal(cardDefinition({ instanceId: 'legacy', cardId: 'byrning' }).id, 'burning');
state.phase = 'active'; state.objects = []; state.elevations = {};
const p = state.players.P1; p.hp = 10; p.pyroCharges = 0; p.hand = [];
p.byrningReserve = [{ instanceId: 'unused-reserve', cardId: 'byrning', byrningOwnerId: 'P1' }];
for (const pile of ['hand', 'deck', 'discard', 'removedDeck'] as const) p[pile] = [{ instanceId: `legacy-${pile}`, cardId: 'byrning', byrningOwnerId: 'P1', sourcePlayerId: 'P2' }];
state.players.P2.hand = []; state.players.P2.deck = []; state.players.P2.discard = [];
const before = JSON.stringify(state), result = applyCommand(state, { type: 'end-turn', playerId: 'P1' });
assert.ok(result.ok); assert.equal(JSON.stringify(state), before);
assert.equal(result.state.players.P1.hp, 9, 'Legacy Byrning no longer has immunity');
assert.equal(result.state.players.P1.byrningReserve, undefined);
for (const pile of ['hand', 'deck', 'discard', 'removedDeck'] as const) {
  const card = result.state.players.P1[pile]![0];
  assert.equal(card.cardId, 'burning'); assert.equal(card.instanceId, `legacy-${pile}`);
  assert.equal(card.byrningOwnerId, undefined); assert.equal(card.sourcePlayerId, 'P2');
}
// Undo can restore an older JSON snapshot; normalize its result as well.
p.deck = []; p.discard = []; p.removedDeck = [];
p.position = { x: 2, y: 1 }; state.players.P2.position = { x: 3, y: 1 };
p.spellEcho[1] = { instanceId: 'absorb-perk', cardId: 'evocation' };
state.players.P2.hand = [{ instanceId: 'enemy-fire', cardId: 'burning', sourcePlayerId: 'P2' }];
const absorbed = applyCommand(state, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.ok(absorbed.ok);
const undone = applyCommand(absorbed.state, { type: 'undo-last-action', playerId: 'P1' });
assert.ok(undone.ok);
assert.equal(undone.state.players.P1.byrningReserve, undefined);
assert.equal(undone.state.players.P1.hand[0].cardId, 'burning');
assert.equal(undone.state.players.P2.hand[0].instanceId, 'enemy-fire');
console.log('Byrning removal compatibility passed: no definition/archive/pool/generation, legacy alias/migration, original IDs/sources retained and ordinary Burning damage.');
