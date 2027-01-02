import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as THREE from 'three';
import ts from 'typescript';
import { BotDecisionPacer } from '../src/bot-pacing.ts';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const code = ['queueTriggeredDamageVisual', 'updateObjectMovement', 'moveAlongAnimationRoute', 'botPresentationBusy'].map(name => {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn, name); return fn.getText(ast);
}).join('\n');
assert.ok(source.includes('queueTriggeredDamageVisual(event.damage.triggerAnimationId, pendingDamage)'));

// Match dump 2026-12-19, events 1400–1431: Mana Baryer recalls the shield
// from G4 to B5, dealing 2 damage when its route crosses C4 (80%).
const id = '11-mana-baryer-35';
const shieldId = 'P2-iron-shield-8-193';
const damage = { playerId: 'P1', amount: 2, collision: true, fatal: false, effect: true, triggerRouteProgress: 0.8 };
const hits: unknown[][] = [];
const context: any = {
  THREE, gameState: { phase: 'active', combatReveal: null, objectPushAnimations: [] },
  objectMovementAnimations: new Map(), objectGroups: new Map(), completedObjectMovementAnimationIds: new Set(),
  pendingDamageVisuals: new Map(), processedObjectPushAnimations: new Set(),
  destructionRouteProgress: new Map(), lastObjectVisualCells: new Map(), dummyGroups: new Map(),
  startImpactTriggeredCharacterMovement() {}, removeArenaObjectVisual() {}, syncBoard() {}, swampPickups: { update() {} },
  deferredOrkkCombatAttack: null,
  spawnDamageVisual: (...args: unknown[]) => hits.push(args),
  spellStage: { blocking: false }, botActionPresentationActive: () => context.objectMovementAnimations.size > 0,
  combatAnimationImpactPending: () => false, postCombatVisualNotBefore: 0, finishingBlowVisualsActive: () => false,
  spellblockVisual: null, fireShieldVisual: null, manaShieldVisual: null, oracleBlockVisual: null,
  counterspellVisuals: [], loganAttackVisuals: [], pendingCombatDamageVisuals: [], impactTriggeredCharacterMovements: new Map(),
};
runInNewContext(ts.transpile(code, { target: ts.ScriptTarget.ES2022 }), context);

function beginRecall() {
  context.completedObjectMovementAnimationIds.clear(); hits.length = 0;
  const point = (x: number, y: number) => new THREE.Vector3(x, 0, y);
  const animation = {
    animationId: id, from: point(6, 3), to: point(1, 4), path: [point(5, 3), point(4, 3), point(3, 3), point(2, 3), point(1, 4)],
    startedAt: 0, duration: 1000, collided: false, dx: -1, dy: 1, preserveQuaternion: new THREE.Quaternion(),
    removeOnComplete: true, equipPlayerId: 'P2', impactDamage: context.pendingDamageVisuals.get(id),
  };
  context.pendingDamageVisuals.delete(id); // Same handoff as syncBoard.
  context.objectMovementAnimations.set(shieldId, animation);
  context.objectGroups.set(shieldId, new THREE.Group());
}
function queue() { context.queueTriggeredDamageVisual(id, { ...damage }); }
function checkFinished() {
  context.updateObjectMovement(1001);
  assert.equal(context.objectMovementAnimations.size, 0);
  assert.equal(context.pendingDamageVisuals.size, 0);
  assert.deepEqual(hits, [['P1', 2, true, false, true]], 'Exactly one damage presentation');
  assert.equal(context.botPresentationBusy(1001), false);
  const pacer = new BotDecisionPacer();
  assert.equal(pacer.delay(1001, context.botPresentationBusy(1001)), 500);
  assert.equal(pacer.delay(1501, context.botPresentationBusy(1501)), 0, 'Bot resumes after its quiet window');
}

// Normal ingestion before the object starts.
queue(); assert.equal(context.pendingDamageVisuals.size, 1);
beginRecall(); context.updateObjectMovement(300); assert.equal(hits.length, 0);
context.updateObjectMovement(500); assert.equal(hits.length, 1); checkFinished();

// Late ingestion while the shield is still travelling, before crossing C4.
beginRecall(); context.updateObjectMovement(100); queue();
assert.equal(context.pendingDamageVisuals.size, 0);
context.updateObjectMovement(300); assert.equal(hits.length, 0);
context.updateObjectMovement(500); assert.equal(hits.length, 1); checkFinished();

// Late ingestion after the crossing, but before the shield is equipped.
beginRecall(); context.updateObjectMovement(700); queue();
context.updateObjectMovement(716); assert.equal(hits.length, 1); checkFinished();

// Combat confirmation can defer ingestion until the object is already gone.
beginRecall(); context.updateObjectMovement(1000);
assert.equal(hits.length, 0); assert.ok(context.completedObjectMovementAnimationIds.has(id));
queue(); assert.equal(hits.length, 1); checkFinished();

// Unrelated not-yet-started effects still wait rather than firing prematurely.
context.queueTriggeredDamageVisual('future-projectile', { ...damage });
assert.equal(context.pendingDamageVisuals.size, 1);
assert.equal(hits.length, 1);
console.log('Late object damage regression passed: before, during and after Mana Baryer recall, route timing, exactly-once presentation and bot resumption.');
