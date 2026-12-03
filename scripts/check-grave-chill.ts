import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { CARDS, CardTypeIdSchema, addForcedStatusCard, applyCommand, cardDefinition, createHotseatTestState, drawCards, effectiveMoveRange, isNegativeStatusCard, type CardInstance } from '../shared/game.ts';
import { characterStatusCards, CHARACTER_STATUS_CARD_IDS } from '../src/character-status-cards.ts';

const chill = (id: string): CardInstance => ({ instanceId: id, cardId: 'grave-chill', sourcePlayerId: 'P1' });
function setup(simultaneous = true) {
  const state = createHotseatTestState(simultaneous, 'wreckna', 2, 'orkk');
  state.phase = 'active'; state.activePlayerId = 'P2'; state.objects = []; state.elevations = {};
  const p = state.players.P2;
  p.hand = []; p.deck = []; p.discard = []; p.removedDeck = []; p.actionsRemaining = 0; p.movementRemaining = 2;
  return state;
}
assert.equal(CardTypeIdSchema.parse('grave-chill'), 'grave-chill');
assert.equal(CARDS.find(c => c.id === 'grave-chill')?.effectText, 'You may Remove this card by losing 1 unspent MOV. Discard this Grave Chill from Hand, if you take another Grave Chill.');
assert.ok(isNegativeStatusCard(chill('test')));
assert.ok(characterStatusCards('wreckna').some(c => c.id === 'grave-chill'));
assert.deepEqual(Object.entries(CHARACTER_STATUS_CARD_IDS).filter(([, ids]) => ids.includes('grave-chill')).map(([id]) => id), ['wreckna']);

for (const simultaneous of [false, true]) {
  let state = setup(simultaneous), p = state.players.P2;
  p.hand = [chill('old')]; p.deck = [chill('new')];
  assert.equal(drawCards(p, 1), 1);
  assert.deepEqual(p.hand.map(c => c.instanceId), ['new']);
  assert.deepEqual(p.discard.map(c => c.instanceId), ['old']);
  assert.equal(p.hand[0].revealedToOpponent, true);
  assert.equal(p.discard[0].sourcePlayerId, 'P1');
  assert.equal(p.removedDeck?.length, 0);
  assert.ok(addForcedStatusCard(state, p, 'grave-chill', 'hand', 'P1'));
  assert.equal(p.hand.length, 1); assert.equal(p.discard.length, 2);
  const id = p.hand[0].instanceId, maxMov = effectiveMoveRange(p), hp = p.hp;
  const before = JSON.stringify(state);
  const result = applyCommand(state, { type: 'remove-status', playerId: 'P2', cardInstanceId: id });
  assert.ok(result.ok); assert.equal(JSON.stringify(state), before, 'Command leaves input unchanged');
  p = result.state.players.P2;
  assert.equal(p.movementRemaining, 1); assert.equal(p.actionsRemaining, 0);
  assert.equal(effectiveMoveRange(p), maxMov); assert.equal(p.hp, hp);
  assert.ok(!p.hand.length); assert.equal(p.removedDeck?.at(-1)?.instanceId, id);
  assert.equal(p.discard.length, 2);
  assert.ok(!applyCommand(result.state, { type: 'remove-status', playerId: 'P2', cardInstanceId: id }).ok);
  for (const mov of [0, 0.5]) {
    state = setup(simultaneous); p = state.players.P2; p.hand = [chill('blocked')]; p.movementRemaining = mov; p.actionsRemaining = 2;
    const unchanged = JSON.stringify(state);
    assert.ok(!applyCommand(state, { type: 'remove-status', playerId: 'P2', cardInstanceId: 'blocked' }).ok);
    assert.equal(JSON.stringify(state), unchanged);
  }
  state = setup(simultaneous); state.players.P2.hand = [chill('other-turn')]; state.activePlayerId = 'P1';
  assert.ok(!applyCommand(state, { type: 'remove-status', playerId: 'P2', cardInstanceId: 'other-turn' }).ok);
  state.activePlayerId = 'P2'; state.phase = 'dashing';
  assert.ok(!applyCommand(state, { type: 'remove-status', playerId: 'P2', cardInstanceId: 'other-turn' }).ok);
  // Multi-draw and recycling never leave more than one held copy.
  state = setup(simultaneous); p = state.players.P2; p.deck = [chill('a'), chill('b'), chill('c')];
  assert.equal(drawCards(p, 3), 3); assert.equal(p.hand.length, 1); assert.equal(p.discard.length, 2);
  assert.equal(drawCards(p, 1), 1); assert.equal(p.hand.length, 1); assert.equal(p.deck.length + p.discard.length, 2);
  // Recovery from Discard replaces the held copy, rather than losing either.
  state = setup(simultaneous); p = state.players.P2; p.hand = [chill('held')]; p.discard = [chill('recover')];
  state.phase = 'choosing-blessed-prayer-discard';
  const recovered = applyCommand(state, { type: 'blessed-prayer-discard', playerId: 'P2', cardInstanceId: 'recover' });
  assert.ok(recovered.ok);
  assert.deepEqual(recovered.state.players.P2.hand.map(c => c.instanceId), ['recover']);
  assert.deepEqual(recovered.state.players.P2.discard.map(c => c.instanceId), ['held']);
  // Headache still requires its Action; no new MOV payment applies to it.
  state = setup(simultaneous); p = state.players.P2; p.hand = [{ instanceId: 'ache', cardId: 'headache' }];
  assert.ok(!applyCommand(state, { type: 'remove-status', playerId: 'P2', cardInstanceId: 'ache' }).ok);
  p.actionsRemaining = 1;
  const ache = applyCommand(state, { type: 'remove-status', playerId: 'P2', cardInstanceId: 'ache' }); assert.ok(ache.ok);
  assert.equal(ache.state.players.P2.actionsRemaining, 0); assert.equal(ache.state.players.P2.movementRemaining, 2);
  // General negative-Status cleansing recognizes the new Status too.
  state = setup(simultaneous); p = state.players.P2;
  p.character = 'spectre'; p.actionsRemaining = 1;
  state.objects.push({ id: 'replica', kind: 'spectre-replica', ownerId: 'P2', name: 'Replica', hp: 999, maxHp: 999, position: { x: 4, y: 3 } });
  p.hand = [chill('cleanse')]; p.spellEcho[1] = { instanceId: 'cloak', cardId: 'consume-replica' };
  const cleansed = applyCommand(state, { type: 'use-echo-perk', playerId: 'P2', position: 2 });
  assert.ok(cleansed.ok, cleansed.ok ? '' : cleansed.error);
  assert.ok(!cleansed.state.players.P2.hand.some(c => c.cardId === 'grave-chill'));
  assert.ok(cleansed.state.players.P2.removedDeck?.some(c => c.instanceId === 'cleanse'));
}

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
function extract(name: string) {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name); assert.ok(fn); return fn.getText(ast);
}
const state = setup(), p = state.players.P2;
const commands: unknown[] = [];
let allowed = true;
const context: any = { gameState: state, canLocalAct: () => allowed, dispatch: (command: unknown) => commands.push(command), gameIcon: () => '<svg/>', cardDefinition };
runInNewContext(ts.transpile(['graveChillStatusIcon', 'removeGraveChillOnDoubleClick'].map(extract).join('\n'), { target: ts.ScriptTarget.ES2022 }), context);
assert.equal(context.graveChillStatusIcon(p), '');
p.hand = [chill('hand')]; p.discard = [chill('discard')]; p.deck = [chill('deck')]; p.removedDeck = [chill('removed')];
let html = context.graveChillStatusIcon(p);
assert.match(html, /grave-chill-status in-hand/); assert.match(html, /<b>3<\/b>/);
context.removeGraveChillOnDoubleClick('P2', 'hand'); assert.equal(commands.length, 1);
p.movementRemaining = 0; context.removeGraveChillOnDoubleClick('P2', 'hand'); assert.equal(commands.length, 1);
p.movementRemaining = 2; allowed = false; context.removeGraveChillOnDoubleClick('P2', 'hand'); assert.equal(commands.length, 1);
allowed = true; state.activePlayerId = 'P1'; context.removeGraveChillOnDoubleClick('P2', 'hand'); assert.equal(commands.length, 1);
p.hand = []; html = context.graveChillStatusIcon(p);
assert.match(html, /grave-chill-status inactive/); assert.match(html, /<b>2<\/b>/);
p.deck = []; p.discard = []; assert.equal(context.graveChillStatusIcon(p), '', 'Removed copies do not keep an icon');

// Execute the actual Hand renderer with a lightweight DOM, including its event
// registration. One click must not pay; two clicks and dblclick pay once.
const listeners = new Map<string, () => void>();
const button = { dataset: { instance: 'ui-card' }, addEventListener: (name: string, fn: () => void) => listeners.set(name, fn) };
const hand = { innerHTML: '', classList: { toggle() {}, remove() {} }, style: { setProperty() {} } };
state.activePlayerId = 'P2'; state.phase = 'active'; p.hand = [chill('ui-card')]; p.actionsRemaining = 0; p.movementRemaining = 1;
Object.assign(context, {
  actingPlayer: () => 'P2', interactionPlayer: () => 'P2', unreleasedBlessingForCard: () => false,
  byId: () => hand, compactHandMode: false, selection: { getSnapshot: () => ({ context: { selection: { kind: 'none' } } }) },
  hasPendingPerkChoice: () => false, cardVisualClass: () => 'status', cardNameHtml: (card: any) => card.name,
  cardRulesHtml: (card: any) => card.effectText, cardBaseValue: () => 0, defenseCardValueBonus: () => 0,
  storedManaShieldDefenseBonus: () => 0, escapeHtml: (text: string) => text,
  document: { querySelectorAll: () => /<button[^>]* disabled/.test(hand.innerHTML) ? [] : [button] },
});
runInNewContext(ts.transpile(extract('renderHand'), { target: ts.ScriptTarget.ES2022 }), context);
context.renderHand();
assert.doesNotMatch(hand.innerHTML, /<button[^>]* disabled/);
assert.match(hand.innerHTML, /DOUBLE-CLICK TO REMOVE FOR 1 MOV/);
const prior = commands.length;
listeners.get('click')!(); listeners.get('click')!(); assert.equal(commands.length, prior);
listeners.get('dblclick')!(); assert.equal(commands.length, prior + 1);
p.movementRemaining = 0; listeners.clear(); context.renderHand();
assert.match(hand.innerHTML, /<button[^>]* disabled/); assert.equal(listeners.size, 0);

console.log('Grave Chill checks passed: definition/archive, both combat modes, draws/recycling/recovery, identity-preserving replacement, MOV-only removal, ownership/phase/payment guards, Headache compatibility, icon states/count and double-click validation.');
