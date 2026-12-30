import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';

// Regression: Cleanse destroyed a Spirit Guardian, a third point light compiled 16
// programs in one 1140 ms frame, and the 900 ms destruction expired undrawn.
const text = readFileSync('src/main.ts', 'utf8');
const source = ts.createSourceFile('src/main.ts', text, ts.ScriptTarget.Latest, true);
const extract = (name: string) => {
  const node = source.statements.find(item => ts.isFunctionDeclaration(item) && item.name?.text === name);
  assert.ok(node, name);
  return node.getText(source);
};
const load = (names: string[], context: Record<string, unknown>) => {
  runInNewContext(ts.transpile(names.map(extract).join('\n'), { target: ts.ScriptTarget.ES2022 }), context);
  return context as any;
};

// Every Hotseat start must request the loading screen, whose reveal warms the shaders.
for (const inlineLoading of [true, false]) {
  const calls: string[] = [];
  const context = load(['startHotseatState'], {
    botChallengeSession: null, mortalKombatSession: null, restartHotseat: null, returnToHotseatSetup: null,
    prepareGameResources: async () => {}, setAssetPreparationStatus() {},
    trackGameAssetPreparation(promise: Promise<unknown>, blocking = false) { calls.push(`track:${blocking}`); return promise; },
    enterHotseatState() { calls.push('enter'); }, reportDiagnosticError(_: string, error: unknown) { throw error; },
  });
  const state = { players: { P1: { character: 'john-christ' }, P2: { character: 'john-christ' } } };
  assert.equal(await context.startHotseatState(() => state, false, false, { inlineLoading }), true);
  assert.deepEqual(calls, inlineLoading ? ['track:false', 'enter', 'track:true'] : ['track:true', 'enter']);
  calls.length = 0;
  assert.equal(await context.startHotseatState(() => state, false, false, { inlineLoading, beforeStart: () => false }), false);
  assert.equal(calls.length, 1, 'Cancelled setup never opens the loading screen');
}
assert.match(extract('prepareArenaGraphics'), /johnFireWarmup \?\?= createJohnFireImpact/);
const fire = load(['createJohnFireImpact'], { THREE }).createJohnFireImpact(true);
assert.equal(fire.flames.length, 7);
assert.equal(fire.group.children.length, 9, 'Flames, ring and light');

const destruction = { startedAt: 1000, destroy: true }, push = { startedAt: 1000 }, flames = { startedAt: 1000 };
const late = { startedAt: 2100, destroy: true };
const { resumeImpactEffectsAfterStall } = load(['resumeImpactEffectsAfterStall'], {
  objectMovementAnimations: new Map(Object.entries({ destruction, push, late })), holyFireAnimations: [flames],
});
resumeImpactEffectsAfterStall(1017, 17);
assert.equal(destruction.startedAt, 1000, 'Normal frames keep real time');
resumeImpactEffectsAfterStall(2142, 1133);
assert.equal(2142 - destruction.startedAt, 59, 'Destruction resumes where it was last drawn');
assert.equal(2142 - flames.startedAt, 59);
assert.equal(late.startedAt, 2142, 'An effect queued during the stall is not pushed into the future');
assert.equal(push.startedAt, 1000);
console.log('Hotseat warmup checks passed: inline starts warm shaders, Cleanse flames are prepared, impact effects survive a stalled frame.');
