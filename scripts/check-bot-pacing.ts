import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { BotDecisionPacer } from '../src/bot-pacing.ts';

const pacer = new BotDecisionPacer();
assert.equal(pacer.delay(0, false), 500); assert.equal(pacer.delay(500, false), 0);
pacer.committed(500); assert.equal(pacer.delay(500, false), 1000);
assert.equal(pacer.delay(1100, true), 100); assert.equal(pacer.delay(2000, true), 100);
assert.equal(pacer.delay(2200, false), 500); assert.equal(pacer.delay(2699, false), 1); assert.equal(pacer.delay(2700, false), 0);
pacer.stateChanged(); assert.equal(pacer.delay(2700, false), 500);
pacer.reset(); assert.equal(pacer.delay(0, false), 500, 'New matches reset the previous match clock');

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
function extract(name: string) {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name); assert.ok(fn); return fn.getText(ast);
}
let now = 200_000, renderedResults = false, displayedHp = 13, released = 0;
const callbacks: number[] = [], events: any[] = [];
const action = { paused: false, isRunning: () => false, getEffectiveTimeScale: () => 1 };
const animation: any = { current: 'IdleNoShield', actions: { CharacterAttack: action } };
const attacker = new THREE.Group(); attacker.userData.orkkAnimation = animation;
const defender = new THREE.Group(); defender.userData.characterModelLoadSettled = true;
// Recorded event 675: Orkk no longer has an active CharacterAttack, but three
// callbacks remain 127877 ms overdue, leaving 13 displayed HP versus 0 actual.
const waits = new Map([['P2', { fallbackAt: now - 127877, callbacks: [() => callbacks.push(1), () => callbacks.push(2)] }]]);
const context: Record<string, any> = {
  gameState: { phase: 'finished', players: { P1: { hp: 0, position: { x: 4, y: 0 } }, P2: { character: 'orkk' } } },
  botActionPresentationActive: () => false, spellStage: { blocking: false },
  performance: { now: () => now }, dummyGroups: new Map([['P2', attacker], ['P1', defender]]),
  orkkAttackImpactWaits: waits, orkkCombatImpactPending: true, genericCombatImpactAt: 0,
  postCombatVisualNotBefore: Infinity, characterFacingRotation: () => 0,
  debugRecorder: { event: (kind: string, data: unknown) => events.push({ kind, data }) },
  showMissedCombatCallout() {}, syncBoard() {}, releaseCombatDamageVisuals: () => released++,
  refreshCombatImpactUi: () => { displayedHp = context.gameState.players.P1.hp; },
  matchEndPresentation: { phase: 'effects', defeatedId: 'P1' }, ensureMatchEndPresentation() {},
  finishingBlowVisualsActive: () => false, playAvailableDeathAnimation: () => now + 100,
  renderMatchResults: () => { renderedResults = true; },
};
const code = ['startOrkkCombatAttack', 'playOrkkCharacterAttack', 'updateOrkkAttackImpacts', 'updateMatchEndPresentation'].map(extract).join('\n');
runInNewContext(ts.transpile(code, { target: ts.ScriptTarget.ES2022 }), context);
context.startOrkkCombatAttack({ attackerId: 'P2', defenderId: 'P1' });
assert.equal(waits.get('P2')!.callbacks.length, 3);
context.updateMatchEndPresentation(now); assert.equal(context.matchEndPresentation.phase, 'effects');
context.updateOrkkAttackImpacts(now);
assert.equal(waits.size, 0); assert.deepEqual(callbacks, [1, 2]); assert.equal(released, 1);
assert.equal(context.orkkCombatImpactPending, false); assert.equal(displayedHp, 0);
assert.equal(context.postCombatVisualNotBefore, now); assert.equal(events.at(-1).data.recovered, true);
context.updateOrkkAttackImpacts(now); assert.equal(released, 1, 'Damage releases once');
context.updateMatchEndPresentation(now); assert.equal(context.matchEndPresentation.phase, 'death');
now += 100; context.updateMatchEndPresentation(now); assert.equal(context.matchEndPresentation.phase, 'delay');
now += 1000; context.updateMatchEndPresentation(now); assert.equal(renderedResults, true);
assert.equal(displayedHp, 0, 'The final displayed HP catches up before the result sequence completes');

// Real hit frames remain authoritative for a healthy, slow clip. An interrupted
// clip waits until its fallback, then releases even if characterAttack is gone.
let hits = 0;
animation.current = 'CharacterAttack'; animation.characterAttack = { impactReached: false };
action.isRunning = () => true; action.getEffectiveTimeScale = () => 0.1;
waits.set('P2', { fallbackAt: now - 1000, callbacks: [() => hits++] });
context.updateOrkkAttackImpacts(now); assert.equal(hits, 0);
animation.characterAttack.impactReached = true; context.updateOrkkAttackImpacts(now); assert.equal(hits, 1);
animation.current = 'Running'; delete animation.characterAttack;
waits.set('P2', { fallbackAt: now + 500, callbacks: [() => hits++] });
context.updateOrkkAttackImpacts(now); assert.equal(hits, 1);
now += 500; context.updateOrkkAttackImpacts(now); assert.equal(hits, 2);

// Upstream adds a hard deadline for a stalled live clip. Preserve it together
// with the local interrupted-clip fallback and slow-clip behavior above.
animation.current = 'CharacterAttack'; animation.characterAttack = { impactReached: false };
waits.set('P2', { fallbackAt: now - 100, deadline: now + 100, callbacks: [() => hits++] } as any);
context.updateOrkkAttackImpacts(now); assert.equal(hits, 2);
now += 100; context.updateOrkkAttackImpacts(now); assert.equal(hits, 3);

// The actual presentation predicate covers queued damage and movement without
// waiting on an attack that can start only after combat acknowledgements.
let activeVisuals = false;
Object.assign(context, { gameState: { combatReveal: null }, combatAnimationImpactPending: () => false,
  postCombatVisualNotBefore: 0, finishingBlowVisualsActive: () => activeVisuals,
  spellblockVisual: null, fireShieldVisual: null, manaShieldVisual: null, oracleBlockVisual: null, counterspellVisuals: [], loganAttackVisuals: [],
  pendingDamageVisuals: new Map(), pendingCombatDamageVisuals: [], impactTriggeredCharacterMovements: new Map(), blessingPresentationQueues: new Map() });
runInNewContext(ts.transpile(extract('botPresentationBusy'), { target: ts.ScriptTarget.ES2022 }), context);
assert.equal(context.botPresentationBusy(now), false);
activeVisuals = true; assert.equal(context.botPresentationBusy(now), true); activeVisuals = false;
context.pendingDamageVisuals.set('projectile', [{}]); assert.equal(context.botPresentationBusy(now), true);
context.pendingDamageVisuals.clear(); context.impactTriggeredCharacterMovements.set('attack', [{}]); assert.equal(context.botPresentationBusy(now), true);
context.gameState.combatReveal = {}; context.postCombatVisualNotBefore = Infinity;
assert.equal(context.botPresentationBusy(now), false, 'Combat acknowledgements cannot deadlock on their own future impact');
// December 18, client events 1044-1051. Mana Baryer's Shield had already
// recalled when Frostmourne's impact allowed 2 Damage to enter the visual queue.
const recallId = '10-mana-baryer-27';
const recallImpacts: unknown[][] = [];
Object.assign(context, {
  THREE,
  gameState: { phase: 'active', combatReveal: null, objectPushAnimations: [] },
  postCombatVisualNotBefore: 0,
  completedAttackEffectAnimations: new Set(),
  completedObjectMovementAnimationIds: new Set(),
  pendingDamageVisuals: new Map(),
  impactTriggeredCharacterMovements: new Map(),
  objectMovementAnimations: new Map(),
  swampPickups: { update() {} },
  objectGroups: new Map(),
  lastObjectVisualCells: new Map(),
  destructionRouteProgress: new Map(),
  deferredOrkkCombatAttack: null,
  moveAlongAnimationRoute: (position: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3, _path: unknown, progress: number) =>
    position.lerpVectors(from, to, progress),
  removeArenaObjectVisual() {},
  startImpactTriggeredCharacterMovement() {},
  spawnDamageVisual: (...args: unknown[]) => { recallImpacts.push(args); },
});
runInNewContext(ts.transpile(['updateObjectMovement', 'releaseCompletedEffectDamageVisuals'].map(extract).join('\n'), { target: ts.ScriptTarget.ES2022 }), context);

function startRecall(animationId: string) {
  context.objectGroups.set('shield', new THREE.Group());
  context.objectMovementAnimations.set('shield', {
    animationId, from: new THREE.Vector3(), to: new THREE.Vector3(5, 0, 0), startedAt: now, duration: 1000,
    preserveQuaternion: new THREE.Quaternion(), removeOnComplete: true,
  });
}
const recallDamage = () => ({ playerId: 'P2', amount: 2, collision: true, fatal: false, effect: true, triggerRouteProgress: 0.8 });
startRecall(recallId);
context.updateObjectMovement(now + 1000);
assert.ok(context.completedObjectMovementAnimationIds.has(recallId));
context.pendingDamageVisuals.set(recallId, [recallDamage()]);
assert.equal(context.botPresentationBusy(now + 1700), true);
context.releaseCompletedEffectDamageVisuals();
assert.equal(context.pendingDamageVisuals.size, 0);
assert.deepEqual(recallImpacts, [['P2', 2, true, false, true]]);
assert.equal(context.botPresentationBusy(now + 1700), false);
context.releaseCompletedEffectDamageVisuals();
assert.equal(recallImpacts.length, 1, 'The late hit releases exactly once.');

startRecall('in-flight-recall');
context.pendingDamageVisuals.set('in-flight-recall', [recallDamage()]);
context.releaseCompletedEffectDamageVisuals();
context.updateObjectMovement(now + 300);
assert.equal(recallImpacts.length, 1, 'Damage waits for the Shield to reach the target.');
context.updateObjectMovement(now + 450);
assert.equal(recallImpacts.length, 2, 'Damage that arrives mid-flight uses the original route progress.');
context.updateObjectMovement(now + 1000);
context.releaseCompletedEffectDamageVisuals();
assert.equal(recallImpacts.length, 2);
assert.equal(context.pendingDamageVisuals.size, 0);

console.log('Bot pacing checks passed: combat impact recovery, slow authored impacts, match-end completion, and late Shield recall damage.');
