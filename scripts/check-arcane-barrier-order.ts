import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { applyCommand, cellLabel, createHotseatTestState, type CardTypeId, type GameState, type HotseatCharacterId } from '../shared/game.ts';

function play(attackCard: CardTypeId, attacker: HotseatCharacterId, blocked = false): GameState {
  const state = createHotseatTestState(true, attacker, 2, 'magician');
  state.phase = 'active';
  state.activePlayerId = 'P1';
  state.objects = [];
  state.players.P1.position = { x: blocked ? 1 : 2, y: 2 };
  state.players.P2.position = { x: blocked ? 2 : 3, y: 2 };
  state.players.P1.hp = state.players.P1.maxHp = 20;
  state.players.P2.hp = state.players.P2.maxHp = 20;
  state.players.P1.merylinSummonActive = true;
  state.players.P1.hand = [{ instanceId: 'attack', cardId: attackCard }];
  state.players.P2.hand = [{ instanceId: 'barrier', cardId: 'arcane-barrier' }];
  const attack = applyCommand(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
  assert.equal(attack.ok, true, attack.ok ? undefined : attack.error);
  if (!attack.ok) throw new Error(attack.error);
  const defense = applyCommand(attack.state, { type: 'defend', playerId: 'P2', cardInstanceId: 'barrier' });
  assert.equal(defense.ok, true, defense.ok ? undefined : defense.error);
  if (!defense.ok) throw new Error(defense.error);
  const first = applyCommand(defense.state, { type: 'ack-combat', playerId: 'P1' });
  assert.equal(first.ok, true);
  if (!first.ok) throw new Error(first.error);
  const second = applyCommand(first.state, { type: 'ack-combat', playerId: 'P2' });
  assert.equal(second.ok, true);
  if (!second.ok) throw new Error(second.error);
  return second.state;
}

const names = new Set(['combatAnimationImpactPending', 'combatImpactUiDeferred', 'arcaneBarrierWaiting']);
const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const timingCode = source.statements
  .filter(statement => ts.isFunctionDeclaration(statement) && names.has(statement.name?.text ?? ''))
  .map(statement => statement.getText(source)).join('\n');
const timing = {
  gameState: { combatReveal: true },
  pendingFlurryAttack: null,
  merylinCombatImpactPending: false,
  obiWanCombatImpactPending: false,
  orkkCombatImpactPending: false,
  johnCombatImpactPending: false,
  fyrebanksCombatImpactPending: false,
  kazkaCombatImpactPending: false,
  wrecknaCombatImpactPending: false,
  loganCombatImpactPending: false,
  genericCombatImpactAt: 0,
  performance: { now: () => 1 },
  completedAttackEffectAnimations: new Set<string>(),
  lastVisualCells: new Map([['P1', 'F1']]),
  dummyGroups: new Map([['P1', { userData: { lastPyrodashAnimationId: '' } }]]),
  movementAnimations: new Map<string, { animationId: string; completed?: boolean }>(),
  cellLabel,
};
const arcaneBarrierWaiting: (event: GameState['objectPushAnimations'][number]) => boolean =
  runInNewContext(ts.transpile(timingCode) + '\narcaneBarrierWaiting;', timing);

for (const [card, attacker, impactFlag, expectedStyles] of [
  ['arch-beam', 'fyrebanks', 'fyrebanksCombatImpactPending', ['burning-ignite']],
  ['repent', 'john-christ', 'johnCombatImpactPending', ['repent-fire', 'cleanse-immolate']],
  ['cleanse', 'john-christ', 'johnCombatImpactPending', ['cleanse-immolate']],
  ['moonlight', 'merylin', 'merylinCombatImpactPending', ['moonwave']],
  ['blessed-light', 'john-christ', 'johnCombatImpactPending', ['blessing']],
  ['attack-2', 'shinobi', 'obiWanCombatImpactPending', []],
] as const) {
  const state = play(card, attacker);
  const pulse = state.objectPushAnimations.find((event) => event.arcaneBarrier);
  assert(pulse?.arcaneBarrier, `${card} creates a barrier presentation event`);
  assert.equal(pulse.arcaneBarrier.targetPlayerId, 'P1');
  const effects = [
    ...state.spellProjectiles.map(effect => ({ id: effect.id, style: effect.style })),
    ...state.blessingAnimations.map(effect => ({ id: effect.id, style: 'blessing' })),
  ];
  assert.deepEqual(effects.map(effect => effect.style), expectedStyles);
  // Old replay frames can carry dependencies on effects that outlive combat impact.
  const recordedPulse = { ...pulse, arcaneBarrier: { ...pulse.arcaneBarrier, waitForAttackEffectIds: effects.map(effect => effect.id) } };
  timing.gameState.combatReveal = true;
  assert.equal(arcaneBarrierWaiting(recordedPulse), true, `${card} holds the barrier through the reveal`);
  timing.gameState.combatReveal = false;
  timing[impactFlag] = true;
  assert.equal(arcaneBarrierWaiting(recordedPulse), true, `${card} holds the barrier until impact`);
  timing[impactFlag] = false;
  assert.equal(arcaneBarrierWaiting(recordedPulse), false, `${card} releases the barrier at impact with effects still pending`);
  assert.deepEqual(state.players.P1.position, { x: 1, y: 2 }, `${card} still resolves the push in the game state`);
}

const blocked = play('repent', 'john-christ', true);
const blockedBarrier = blocked.objectPushAnimations.find((event) => event.arcaneBarrier);
assert(blockedBarrier?.collided, 'The board edge blocks the push');
assert(blocked.objectPushAnimations.some((event) => event.damage && event.afterBarrierAnimationId === blockedBarrier.id), 'Blocked-push damage waits for the barrier visual');

const dashPulse = {
  ...blockedBarrier,
  arcaneBarrier: {
    ...blockedBarrier.arcaneBarrier!,
    afterPyrodash: { from: { x: 6, y: 0 }, path: [{ x: 5, y: 0 }], animationId: 'dash-1', sourceCardId: 'pyrodash' as const },
  },
};
assert.equal(arcaneBarrierWaiting(dashPulse), true, 'Wait for Pyrodash to start.');
timing.lastVisualCells.set('P1', 'E1');
timing.dummyGroups.get('P1')!.userData.lastPyrodashAnimationId = 'dash-1';
timing.movementAnimations.set('P1', { animationId: 'dash-1' });
assert.equal(arcaneBarrierWaiting(dashPulse), true, 'Wait for Pyrodash to land.');
timing.movementAnimations.set('P1', { animationId: 'dash-1', completed: true });
assert.equal(arcaneBarrierWaiting(dashPulse), false, 'Release Arcane Barrier when the Pyrodash animation completes.');

console.log('Arcane Barrier combat impact timing checks passed.');
