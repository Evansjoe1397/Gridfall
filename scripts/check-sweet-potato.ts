import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, isNegativeStatusCard, sweetPotatoStatusCount, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';

function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command);
  assert.equal(result.ok, true, result.error);
  return result.state;
}

for (const choice of ['heal', 'cleanse', 'cancel'] as const) {
  for (const hasEffect of [true, false]) {
    let state = createHotseatTestState(true, 'magician', 2, 'merylin');
    state.phase = 'active';
    const player = state.players.P1;
    player.hp = player.maxHp - (hasEffect ? 2 : 0);
    player.hand = [{ instanceId: 'sweet-test', cardId: 'sweet-potato' }];
    player.deck = hasEffect ? [{ instanceId: 'status-test', cardId: 'headache' }] : [];
    const originalHp = player.hp;
    state = step(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'sweet-test', destination: 'direct' });
    assert.equal(state.objectPushAnimations.some(event => event.sweetPotato), false);
    state = step(state, { type: 'sweet-potato-choice', playerId: 'P1', choice });
    const events = state.objectPushAnimations.filter(event => event.sweetPotato);
    assert.equal(events.length, choice === 'cancel' ? 0 : 1);
    if (choice !== 'cancel') assert.deepEqual(events[0].sweetPotato, { playerId: 'P1', choice });
    assert.equal(state.players.P1.hp, choice === 'heal' ? player.maxHp : originalHp);
    assert.equal(state.players.P1.deck.length, choice === 'cleanse' ? 0 : Number(hasEffect));
    if (choice === 'cancel') assert.equal(state.players.P1.hand.some(card => card.instanceId === 'sweet-test'), true);
  }
}
assert.equal(cardDefinition({ instanceId: '', cardId: 'sweet-potato' }).effectText, 'As an Action: restore 2 Hit Points or Remove all negative Status Cards from your Hand, Deck and Discard.');
for (const simultaneous of [false, true]) {
  let state = createHotseatTestState(true, 'magician', 2, 'wreckna');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: simultaneous });
  const player = state.players.P1;
  const negatives: CardTypeId[] = ['grave-chill', 'pinned', 'headache', 'exhaust', 'burning', 'panic'];
  for (const pile of ['hand', 'deck', 'discard'] as const) {
    player[pile] = negatives.map((cardId, i) => ({ instanceId: `${pile}-${i}`, cardId, sourcePlayerId: 'P2' }));
    player[pile].push({ instanceId: `${pile}-keep`, cardId: 'attack-2' });
  }
  player.hand.push({ instanceId: 'sweet', cardId: 'sweet-potato' }, { instanceId: 'positive', cardId: 'blessing-shield' });
  player.pinnedStacks = 1; player.knownTopCardId = 'panic'; player.knownTopCardIds = ['panic'];
  player.removedDeck = [{ instanceId: 'already-removed', cardId: 'grave-chill' }];
  state.players.P2.hand = [{ instanceId: 'enemy-chill', cardId: 'grave-chill' }];
  const enemy = JSON.stringify(state.players.P2), hp = player.hp;
  assert.equal(sweetPotatoStatusCount(player), 18);
  const before = JSON.stringify(state);
  const result = applyCommand(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'sweet', destination: 'direct' });
  assert.ok(result.ok); assert.equal(JSON.stringify(state), before);
  state = result.state;
  assert.ok(!applyCommand(state, { type: 'sweet-potato-choice', playerId: 'P2', choice: 'cleanse' }).ok);
  state = step(state, { type: 'sweet-potato-choice', playerId: 'P1', choice: 'cleanse' });
  const cleansed = state.players.P1;
  for (const pile of ['hand', 'deck', 'discard'] as const) {
    assert.ok(!cleansed[pile].some(isNegativeStatusCard), `${pile} has no negative Status Cards`);
    assert.ok(cleansed[pile].some(card => card.instanceId === `${pile}-keep`));
  }
  assert.ok(cleansed.hand.some(card => card.instanceId === 'positive'), 'Positive Blessings remain');
  assert.equal(cleansed.removedDeck?.length, 19, 'Every copy is Removed once, preserving the existing Removed pile');
  assert.equal(new Set(cleansed.removedDeck?.map(card => card.instanceId)).size, 19);
  assert.equal(cleansed.pinnedStacks, 0); assert.equal(sweetPotatoStatusCount(cleansed), 0);
  assert.equal(cleansed.knownTopCardId, null); assert.deepEqual(cleansed.knownTopCardIds, []);
  assert.equal(cleansed.hp, hp, 'Removing Burning does not cause Burning Damage');
  assert.equal(JSON.stringify(state.players.P2), enemy, 'The opponent is unaffected');
}
console.log('Sweet Potato checks passed: heal/cancel/zero-effect compatibility, all negative copies across Hand/Deck/Discard, Grave Chill, ownership, Removed IDs, positive Cards, Pinned cleanup, known top and no Burning Damage in both combat modes.');
