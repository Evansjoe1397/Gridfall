import assert from 'node:assert/strict';
import { applyCommand, createHotseatTestState, handCardValueBonus, WISDOM_DESCRIPTION, type BoardObject, type CardTypeId, type CombatReveal, type GameCommand, type GameState, type HotseatCharacterId } from '../shared/game.ts';
import { presentationState } from '../shared/online-view.ts';
import { onlineView } from '../server/online-view.ts';
import { CARD_REFERENCES } from '../src/card-references.ts';

// P1 is Wreckna and P2 attacks. Ids: h0, h1... are in Hand, d0, d1... are in the Deck, drawn from the end.
const cards = (prefix: string, ids: CardTypeId[]) => ids.map((cardId, index) => ({ instanceId: `${prefix}${index}`, cardId }));
const wisdom = { id: 'vessel', name: 'Tomb', kind: 'tomb', ownerId: 'P1', hp: 3, maxHp: 3, position: { x: 1, y: 0 }, phylacteryType: 'wisdom', phylacteryOwnerId: 'P1' } as BoardObject;

function setup(foe: HotseatCharacterId, attack: CardTypeId, hand: CardTypeId[], deck: CardTypeId[], objects: BoardObject[] = []): GameState {
  const state = createHotseatTestState(false, 'wreckna', 2, foe) as GameState;
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', turn: 6, objects: [structuredClone(wisdom), ...objects] });
  Object.assign(state.players.P1, { hp: 15, position: { x: 4, y: 4 }, hand: cards('h', hand), deck: cards('d', deck), discard: [] });
  Object.assign(state.players.P2, { position: { x: 4, y: 5 }, actionsRemaining: 3, hand: cards('a', [attack, attack]) });
  return state;
}

function step(state: GameState, type: GameCommand['type'], fields: Record<string, unknown> = {}, playerId = 'P1'): GameState {
  const result = applyCommand(state, { type, playerId, ...fields });
  assert.ok(result.ok, result.ok ? '' : `${type}: ${result.error}`);
  return result.state;
}

const attack = (state: GameState, cardInstanceId = 'a0') => step(state, 'attack', { cardInstanceId, targetId: 'P1', targetKind: 'player' }, 'P2');
const draw = (state: GameState) => step(state, 'wreckna-wisdom-choice', { use: true });
const phase = (state: GameState) => state.phase as string;

/** Decline every optional effect until the final values are known. */
function resolve(state: GameState): { state: GameState; reveal: CombatReveal } {
  for (let count = 0; count < 10 && !state.combatReveal?.deferredAfterCombatState; count++) {
    if (phase(state) === 'choosing-combat-stack') {
      for (const playerId of ['P1', 'P2']) {
        const result = applyCommand(state, { type: 'combat-stack-choice', playerId, cardInstanceId: null });
        if (result.ok) state = result.state;
      }
    } else break;
  }
  assert.ok(state.combatReveal, `Combat resolved (${phase(state)})`);
  return { state, reveal: state.combatReveal };
}
const fromWisdom = (reveal: CombatReveal) => (reveal.defendModifiers ?? []).filter(modifier => modifier.source === 'Phylactery of Wisdom');

// Draw, discard, then defend with +1 DEF.
const base = setup('orkk', 'fistbolt', ['tomb-block', 'hex'], ['brain-freeze']);
const offered = attack(base);
assert.equal(phase(offered), 'wreckna-wisdom-offer');
const drawn = draw(offered);
assert.equal(phase(drawn), 'wreckna-wisdom-discard');
assert.equal(handCardValueBonus(drawn, drawn.players.P1, drawn.players.P1.hand[0]), 0, 'The bonus is earned by the discard.');
const paid = step(drawn, 'wreckna-wisdom-discard', { cardInstanceId: 'h1' });
assert.equal(phase(paid), 'defending');
assert.equal(paid.pendingAttack?.wisdomDefenseBonus, 1);
assert.equal(handCardValueBonus(paid, paid.players.P1, paid.players.P1.hand[0]), 1, 'The Hand shows the earned DEF.');
const boosted = resolve(step(paid, 'defend', { cardInstanceId: 'h0' }));
const declined = resolve(step(step(offered, 'wreckna-wisdom-choice', { use: false }), 'defend', { cardInstanceId: 'h0' }));
assert.equal(boosted.reveal.defendTotal, declined.reveal.defendTotal + 1);
assert.deepEqual(fromWisdom(boosted.reveal), [{ value: 1, source: 'Phylactery of Wisdom' }]);
assert.deepEqual(fromWisdom(declined.reveal), []);
assert.equal(boosted.state.players.P1.hp, Math.min(15, declined.state.players.P1.hp + 1), 'The extra DEF stops 1 Damage.');

// Like every DEF bonus, it needs a Defend Card.
const taken = resolve(step(paid, 'pass-defense'));
const takenWithout = resolve(step(step(offered, 'wreckna-wisdom-choice', { use: false }), 'pass-defense'));
assert.equal(taken.reveal.defendTotal, 0);
assert.equal(taken.state.players.P1.hp, takenWithout.state.players.P1.hp);

// The bonus belongs to one combat.
let later = boosted.state;
for (const playerId of ['P1', 'P2']) later = step(later, 'ack-combat', {}, playerId);
assert.equal(later.pendingAttack, null);
const second = attack(later, 'a1');
assert.equal(phase(second), 'wreckna-wisdom-offer', 'Every Attack offers the effect again.');
assert.equal(second.pendingAttack?.wisdomDefenseBonus, undefined);

// Nothing to draw: no discard, no bonus.
const empty = draw(attack(setup('orkk', 'fistbolt', ['tomb-block'], [])));
assert.equal(phase(empty), 'defending');
assert.equal(empty.pendingAttack?.wisdomDefenseBonus, undefined);

// No discardable Card after the draw: the match continues without the bonus.
for (const [hand, deck] of [[['headache'], ['burning']], [[], ['headache']]] as [CardTypeId[], CardTypeId[]][]) {
  const locked = draw(attack(setup('orkk', 'fistbolt', hand, deck)));
  assert.equal(phase(locked), 'defending', 'An undiscardable Hand must not stop the match.');
  assert.equal(locked.players.P1.hand.length, hand.length + 1, 'The drawn Card stays in Hand.');
  assert.equal(locked.pendingAttack?.wisdomDefenseBonus, undefined);
  resolve(step(locked, 'pass-defense'));
}
// One discardable Card among them still has to be paid.
assert.equal(phase(draw(attack(setup('orkk', 'fistbolt', ['headache'], ['hex'])))), 'wreckna-wisdom-discard');

// Spectre's Attacks and Attacks relayed through a Lens offer it too.
const replica = { id: 'replica', name: 'Replica', kind: 'spectre-replica', ownerId: 'P2', hp: 1, maxHp: 1, position: { x: 5, y: 4 } } as BoardObject;
for (const origin of ['spectre', 'replica']) {
  const spectre = setup('spectre', 'echo-strike', ['tomb-block', 'hex'], ['brain-freeze'], [replica]);
  if (origin === 'replica') spectre.players.P2.position = { x: 8, y: 7 };
  const struck = step(spectre, 'spectre-attack', { cardInstanceId: 'a0', origin, targetId: 'P1', targetKind: 'player' }, 'P2');
  assert.equal(phase(struck), 'wreckna-wisdom-offer', `Attack from ${origin}`);
  const ready = step(draw(struck), 'wreckna-wisdom-discard', { cardInstanceId: 'h1' });
  assert.equal(fromWisdom(resolve(step(ready, 'defend', { cardInstanceId: 'h0' })).reveal).length, 1);
}
const lens = { id: 'lens', name: 'Lens', kind: 'lens', ownerId: 'P2', hp: 1, maxHp: 1, position: { x: 4, y: 6 } } as BoardObject;
const relayed = setup('fyrebanks', 'arch-beam', ['tomb-block', 'hex'], ['brain-freeze'], [lens]);
relayed.players.P2.position = { x: 4, y: 7 };
const beam = attack(relayed);
assert.ok(beam.pendingAttack?.lensAttack, 'The Attack uses the Lens.');
assert.equal(phase(beam), 'wreckna-wisdom-offer');

// Other characters and a blocked trait go straight to defending.
const blocked = setup('orkk', 'fistbolt', ['tomb-block'], ['hex']);
blocked.players.P1.traitBlocked = true;
assert.equal(phase(attack(blocked)), 'defending');

// Online, the defender sees the earned DEF while the Attack Card stays hidden.
const view = onlineView(paid as Parameters<typeof onlineView>[0], 'P1');
assert.equal(view.pendingAttack, null);
const shown = presentationState(view);
assert.equal(handCardValueBonus(shown, shown.players.P1, shown.players.P1.hand.find(card => card.instanceId === 'h0')!), 1);

assert.equal(WISDOM_DESCRIPTION, 'Before choosing a Defend Card, draw 1 Card and then discard 1 Card. Gain +1 DEF in this combat if you chose to do this.');
assert.equal(CARD_REFERENCES.find(reference => reference.id === 'phylactery-wisdom')?.description, WISDOM_DESCRIPTION);
console.log('Phylactery of Wisdom passed: +1 DEF for the discard, every Attack source, empty and undiscardable Hands, a blocked trait and the online view.');
