import assert from 'node:assert/strict';
import { createBestOfThreeState, createHotseatTestState, canRevealWithOracle,
  type GameStateWithQuestPhases, type CardInstance } from '../shared/game.ts';
import { presentationState, type OnlineSource } from '../shared/online-view.ts';
import { onlineView } from '../server/online-view.ts';

const game: GameStateWithQuestPhases = createHotseatTestState(true, 'shinobi', 3, 'merylin');
game.phase = 'defending';
const { P1, P2, P3 } = game.players;
for (const player of [P1, P2, P3]) {
  player.deck = []; player.discard = []; player.removedDeck = []; player.spellEcho = [null, null, null];
}
const hiddenAttack: CardInstance = { instanceId: 'hidden-attack-id', cardId: 'moonlight' };
P1.hand = [{ instanceId: 'p1-hand', cardId: 'double-jump' }];
P1.discard = [hiddenAttack];
P1.deck = [{ instanceId: 'top-private', cardId: 'sting' }, { instanceId: 'second-private', cardId: 'banner' }];
P1.knownTopCardId = null;
P2.hand = [{ instanceId: 'oracle-private', cardId: 'oracle' }, { instanceId: 'hidden-defense-id', cardId: 'blink' }];
P3.hand = [{ instanceId: 'third-private', cardId: 'overpower' }];
game.pendingAttack = { attackerId: 'P1', defenderId: 'P2', cardInstanceId: hiddenAttack.instanceId, cardId: hiddenAttack.cardId,
  attackValue: 3, returnToHandAfterCombat: false, oracleInstanceId: 'oracle-private', counterflameBefore: structuredClone(P3),
  combatStackDefenseCommand: { type: 'defend', playerId: 'P2', cardInstanceId: 'hidden-defense-id' } };
game.movementUndo = { playerId: 'P1', stateJson: JSON.stringify({ players: { P1: { position: { x: 4, y: 2 }, deck: ['no-undo'] } } }),
  actionsRemaining: P1.actionsRemaining, perkUsed: P1.perkUsed };
Object.assign(game, { sweetPotato: { casterId: 'P1', undo: { hand: [{ instanceId: 'no-rollback' }] } },
  questPhases: { progression: { P1: { chosenFocusCard: 'no-focus' } }, phaseReward: { phase: 3, pendingPlayerIds: ['P1'],
    playerProgress: { P1: { selectedCardInstanceId: 'no-reward' } } } } });
const original = structuredClone(game);
const defender = onlineView(game, 'P2');
assert.ok(canRevealWithOracle(presentationState(defender), 'P2'));
assert.equal(defender.online.concealedAttack?.attackerId, 'P1');
assert.equal(JSON.stringify(defender).match(/hidden-attack-id|moonlight|p1-hand|third-private|top-private|no-/)?.[0], undefined);
assert.match(JSON.stringify(onlineView(game, 'P1')), /hidden-attack-id/);
assert.equal(JSON.stringify(onlineView(game, 'P1')).match(/hidden-defense-id|oracle-private|third-private|no-undo|no-rollback/)?.[0], undefined);
assert.equal(JSON.stringify(onlineView(game, 'P3')).match(/hidden-attack-id|moonlight|hidden-defense-id|oracle-private|p1-hand|no-/)?.[0], undefined);
assert.deepEqual(game, original);
const ownDeck = onlineView(game, 'P1').players.P1.deck;
P1.deck.reverse();
assert.deepEqual(onlineView(game, 'P1').players.P1.deck, ownDeck, 'Shuffled order is not observable');
P1.knownTopCardId = 'sting';
assert.equal(onlineView(game, 'P1').players.P1.deck.at(-1)?.cardId, 'sting');
game.pendingAttack.oracleAttackRevealed = true;
assert.equal(onlineView(game, 'P2').pendingAttack?.cardId, 'moonlight');
assert.equal(JSON.stringify(onlineView(game, 'P3')).match(/moonlight|oracle-private/)?.[0], undefined);
game.combatReveal = { attackCardId: 'moonlight', defendCardId: 'blink', attackBase: 3, attackTotal: 3, defendBase: 1,
  defendTotal: 1, expiresAt: 1, acknowledged: [], deferredAfterCombatState: '{"future":"no-future"}' };
game.pendingCounterflame = { combat: structuredClone(game.pendingAttack), lost: true };
game.pendingCounterflame.combat.oracleRequiredInstanceIds = ['no-nested-oracle'];
for (const seat of ['P1', 'P2', 'P3'] as const) {
  const view = onlineView(game, seat);
  assert.equal(view.combatReveal?.defendCardId, 'blink');
  assert.equal(view.pendingAttack?.cardId, 'moonlight');
  assert.equal(JSON.stringify(view).match(/no-future|no-rollback|no-undo|no-nested-oracle/)?.[0], undefined);
  assert.equal(view.pendingAttack?.oracleInstanceId, seat === 'P2' ? 'oracle-private' : undefined);
}
delete game.pendingCounterflame;
game.pendingAttack = game.combatReveal = null;
game.activePlayerId = 'P1';
game.phase = 'active';
assert.deepEqual(onlineView(game, 'P1').online.returnSquare, { x: 4, y: 2 });
assert.ok(onlineView(game, 'P1').online.canUndoMovement);
assert.ok(!onlineView(game, 'P2').online.canUndo);
assert.equal(onlineView(game, 'P2').online.returnSquare, undefined);
const kazka = { ...game, weaverChoice: { targetId: 'P3', kazkaId: 'P1' },
  onceUponReturn: { playerId: 'P1', level: 1, drawnInstanceIds: ['p1-hand'] },
  narrativeChoice: { id: 'story', kazkaId: 'P1', resumePhase: 'active', selectedEffect: 'enemy-hp' },
  mockingjayNarrativeSpend: { playerId: 'P1', resumePhase: 'active' } } satisfies OnlineSource;
const owner = onlineView(kazka, 'P1');
assert.deepEqual(owner.onceUponReturn, kazka.onceUponReturn);
assert.equal(owner.narrativeChoice?.selectedEffect, 'enemy-hp');
assert.equal(owner.mockingjayNarrativeSpend?.playerId, 'P1');
assert.equal(onlineView(kazka, 'P3').weaverChoice?.targetId, 'P3');
for (const view of [onlineView(kazka), onlineView(kazka, 'P2'), onlineView(kazka, 'P3')]) {
  assert.doesNotMatch(JSON.stringify(view), /p1-hand|drawnInstanceIds|enemy-hp|mockingjayNarrativeSpend/);
}
const series = createBestOfThreeState('duel', { P1: ['orkk', 'orkk'], P2: ['shinobi', 'shinobi'] });
series.series!.winningSnapshots.P1 = { phase: 1, character: 'orkk', cards: [{ instanceId: 'no-series', cardId: 'double' }],
  spellEcho: [null, null, null], usedQuestIds: [] };
assert.equal(JSON.stringify(onlineView(series, 'P2')).match(/no-series|winningSnapshots|arenaOrder/)?.[0], undefined);
console.log('Online view checks passed for concealed combat, Oracle, public reveal, undo, deck order, nested data, BO3 and immutability.');
