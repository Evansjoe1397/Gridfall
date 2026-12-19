import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { applyCommand, cardDefinition, createHotseatTestState, type CardInstance, type GameCommand, type GameState } from '../shared/game.ts';
import { interactionPlayer } from '../src/interaction-player.ts';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const code = ['combatEffectsPending', 'renderFlurryModal', 'finishingBlowVisualsActive'].map(name => {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn);
  return fn.getText(ast);
}).join('\n');
const frame = source.match(/if \(manaBlastOfferDeferred && .*renderFlurryModal\(\);/);
assert.ok(frame);
let impact = true, hidden = false, shows = 0;
const modal = {
  innerHTML: '',
  classList: { toggle(_name: string, hide: boolean) { hidden = hide; if (!hide) shows++; } },
  querySelectorAll: () => [], querySelector: () => null,
};
const context: any = {
  gameState: {
    phase: 'mana-blast-offer', pendingAttack: { attackerId: 'P1', defenderId: 'P2' },
    players: { P1: { name: 'Logan' }, P2: { id: 'P2', hand: [] } },
  },
  manaBlastOfferDeferred: false, byId: () => modal, actingPlayer: () => 'P2', canLocalAct: () => true,
  escapeHtml: String, cardDefinition, cardNameHtml: (card: ReturnType<typeof cardDefinition>) => card.name,
  performance: { now: () => 100 }, combatAnimationImpactPending: () => impact,
  actionMovementAndEffectsActive: () => false, postCombatVisualNotBefore: 0, damageNumbers: [],
  statEffectBubbles: [], stoicShellHealAnimations: [], manaConsumeAnimations: [], dummyGroups: new Map(),
  spellblockVisual: null, fireShieldVisual: null, manaShieldVisual: null, oracleBlockVisual: null,
  counterspellVisuals: [], loganAttackVisuals: [],
};
runInNewContext(ts.transpile(code + '\nfunction tick(time) {' + frame[0] + '}', { target: ts.ScriptTarget.ES2022 }), context);
context.renderFlurryModal();
assert.ok(hidden, 'Wait for the cast');
impact = false;
context.loganAttackVisuals.push({});
context.tick(100);
assert.ok(hidden, 'Wait for the impact wave');
context.loganAttackVisuals.pop();
context.damageNumbers.push({});
context.tick(100);
assert.ok(hidden, 'Wait for floating damage');
context.damageNumbers.pop();
context.tick(100);
assert.ok(!hidden);
assert.match(modal.innerHTML, /manaBlastRefuse/);
context.tick(100);
assert.equal(shows, 1, 'Show once without another server update');
impact = true;
context.renderFlurryModal();
context.gameState.pendingAttack.feedSpiritOffered = true;
context.renderFlurryModal();
assert.match(modal.innerHTML, /feedSpiritDecline/);
assert.equal(context.manaBlastOfferDeferred, false);

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.error}`);
  return result.state;
}

function fight(
  attack: 'mana-blast' | 'grimoire-cleanse',
  defenderHand: CardInstance[],
  { feed = false, stack = false, consume = false } = {},
): GameState {
  let state = createHotseatTestState(true, 'magician', 2, feed ? 'john-christ' : 'orkk');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  Object.assign(state.players.P1, {
    position: { x: 2, y: 2 }, hand: [{ instanceId: 'attack', cardId: attack }],
    manaPoints: 0, manaMode: consume ? 'consume' : 'generate',
  });
  Object.assign(state.players.P2, {
    position: { x: 3, y: 2 }, hp: 10, spiritForm: feed && consume,
    hand: feed ? [{ instanceId: 'defense', cardId: 'feed-the-spirit' }, ...defenderHand] : defenderHand,
    deck: [], discard: [],
  });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  state = step(state, feed
    ? { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' }
    : { type: 'pass-defense', playerId: 'P2' });
  while (state.phase === 'choosing-combat-stack') {
    const selected = (state as GameState & { combatStackSelections?: Record<string, unknown> }).combatStackSelections ?? {};
    state = step(state, { type: 'combat-stack-choice', playerId: selected.P1 === undefined ? 'P1' : 'P2', cardInstanceId: null });
  }
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  return step(state, { type: 'ack-combat', playerId: 'P2' });
}

const blessing: CardInstance = { instanceId: 'blessing', cardId: 'blessing-light' };
const payment: CardInstance = { instanceId: 'payment', cardId: 'attack-2' };
for (const stack of [false, true]) {
  for (const accept of [false, true]) {
    let state = fight('mana-blast', [blessing, payment], { feed: true, stack, consume: accept });
    assert.equal(state.pendingAttack?.feedSpiritOffered, true);
    assert.equal(interactionPlayer(state), 'P2');
    assert.ok(!applyCommand(state, { type: 'mana-blast-refuse', playerId: 'P2' }).ok, 'Feed the Spirit resolves first.');
    assert.ok(!applyCommand(state, { type: 'mana-blast-discard', playerId: 'P2', cardInstanceId: 'payment' }).ok);
    const hpBefore = state.players.P2.hp;
    const healing = state.pendingAttack.feedSpiritCombatDamage ?? 0;
    state = step(state, { type: 'feed-spirit-decision', playerId: 'P2', cardInstanceId: accept ? 'blessing' : null });
    assert.equal(state.players.P2.hp, hpBefore + (accept ? healing : 0));
    assert.equal(state.players.P2.hand.some((card) => card.instanceId === 'blessing'), !accept);
    assert.equal(state.phase, 'mana-blast-offer');
    assert.ok(!state.pendingAttack?.feedSpiritOffered);

    impact = false;
    context.gameState = state;
    context.renderFlurryModal();
    assert.match(modal.innerHTML, /data-mana-blast-discard="payment"/);
    assert.match(modal.innerHTML, /manaBlastRefuse/);
    const manaBefore = state.players.P1.manaPoints;
    const paid = step(state, { type: 'mana-blast-discard', playerId: 'P2', cardInstanceId: 'payment' });
    assert.equal(paid.phase, 'active');
    assert.equal(paid.players.P1.manaPoints, manaBefore);
    assert.ok(paid.players.P2.discard.some((card) => card.instanceId === 'payment'));
    const refused = step(state, { type: 'mana-blast-refuse', playerId: 'P2' });
    assert.equal(refused.phase, 'active');
    assert.equal(refused.players.P1.manaPoints, Math.min(3, manaBefore + (accept ? 3 : 1)));
    assert.ok(refused.players.P2.hand.some((card) => card.instanceId === 'payment'));
  }

  const onlyBlessing = fight('mana-blast', [blessing], { feed: true, stack, consume: true });
  const noPayment = step(onlyBlessing, { type: 'feed-spirit-decision', playerId: 'P2', cardInstanceId: 'blessing' });
  assert.equal(noPayment.phase, 'active', 'Consuming the last eligible Card skips the Mana Blast decision.');
  assert.equal(noPayment.players.P1.manaPoints, onlyBlessing.players.P1.manaPoints);
}

for (const cardId of ['banner', 'banner-draw', 'overpower'] as const) {
  const special: CardInstance = { instanceId: 'special', cardId };
  const manaBlast = fight('mana-blast', [special, payment]);
  assert.equal(manaBlast.phase, 'mana-blast-offer', `${cardId} must leave Mana Blast's choice pending.`);
  assert.deepEqual(manaBlast.players.P2.hand.map((card) => card.instanceId), ['special', 'payment']);
  const paid = step(manaBlast, { type: 'mana-blast-discard', playerId: 'P2', cardInstanceId: 'payment' });
  assert.deepEqual(paid.players.P2.hand.map((card) => card.instanceId), ['special']);

  const second: CardInstance = { instanceId: 'second', cardId: 'defend-1' };
  let grimoire = fight('grimoire-cleanse', [special, payment, second]);
  assert.equal(grimoire.phase, 'choosing-grimoire-discard');
  assert.equal(grimoire.pendingAttack?.grimoireDiscardsRemaining, 2, `${cardId} must leave both removals to the target.`);
  grimoire = step(grimoire, { type: 'grimoire-discard', playerId: 'P2', cardInstanceId: 'payment' });
  assert.equal(grimoire.phase, 'choosing-grimoire-discard');
  grimoire = step(grimoire, { type: 'grimoire-discard', playerId: 'P2', cardInstanceId: 'second' });
  assert.equal(grimoire.phase, 'active');
  assert.deepEqual(grimoire.players.P2.hand.map((card) => card.instanceId), ['special']);
}

console.log('Mana Blast follow-up timing, Feed the Spirit sequencing, and explicit Mana Blast and Grimoire Cleanse choices passed.');
