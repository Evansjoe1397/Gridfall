import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { FireboltVisual } from '../src/fireboltVisuals.ts';
import { AbsorbFlamesVisual } from '../src/absorbFlamesVisual.ts';
import { CombatVisualPool } from '../src/combat-visual-pool.ts';
import { BotDecisionPacer } from '../src/bot-pacing.ts';
import { simulateGameCommand } from '../shared/game.ts';
import { chooseOrkkCommand } from '../src/orkk-bot.ts';

const fixture = JSON.parse(readFileSync(new URL('./pyro-discharge-stall-2026-11-29.fixture.json', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
function extract(name: string) {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn); return fn.getText(ast);
}
let now = 1000, displayedHp = 18;
const released: unknown[][] = [], diagnostics: any[] = [];
const context: Record<string, any> = {
  THREE, FireboltVisual, scene: new THREE.Scene(), performance: { now: () => now }, botActionPresentationActive: () => false,
  fireboltPool: new CombatVisualPool(() => new FireboltVisual(new THREE.Vector3(), new THREE.Vector3(), 0), visual => visual.group),
  absorbFlamesPool: new CombatVisualPool(() => new AbsorbFlamesVisual(), visual => visual.group), objectGroups: new Map(),
  worldPosition: (cell: { x: number; y: number }) => new THREE.Vector3(cell.x, 0, cell.y),
  dummyGroups: new Map(), gameState: structuredClone(fixture.observation.state),
  fireboltAnimations: [], spellProjectileAnimations: [], moonwaveAnimations: [], repentFireAnimations: [], holyFireAnimations: [],
  completedAttackEffectAnimations: new Set(), completedObjectMovementAnimationIds: new Set(), pendingDamageVisuals: new Map(),
  spawnDamageVisual: (...args: any[]) => { released.push(args); displayedHp -= args[1]; },
  debugRecorder: { event: (kind: string, data: unknown) => diagnostics.push({ kind, data }) },
  spellStage: { blocking: false }, burningTransitionsPending: false, syncBoard() {}, combatAnimationImpactPending: () => false, postCombatVisualNotBefore: 0,
  finishingBlowVisualsActive: () => context.fireboltAnimations.length > 0,
  spellblockVisual: null, fireShieldVisual: null, manaShieldVisual: null, oracleBlockVisual: null, counterspellVisuals: [], loganAttackVisuals: [],
  pendingCombatDamageVisuals: [], impactTriggeredCharacterMovements: new Map(), blessingPresentationQueues: new Map(),
};
runInNewContext(ts.transpile(['liveChestPosition', 'absorbedBodyId', 'startAbsorbFlamesVisual', 'startFireSpellVisual', 'releaseCompletedEffectDamageVisuals', 'updateSpellProjectiles', 'botPresentationBusy'].map(extract).join('\n'), { target: ts.ScriptTarget.ES2022 }), context);

// The recorded build started these during combat reveal. Current code defers them,
// but damage arriving after its visual completed must still be released.
context.gameState.combatReveal = {};
context.startAbsorbFlamesVisual(fixture.absorption);
context.startFireSpellVisual(fixture.projectile);
const [parent, child] = context.fireboltAnimations;
assert.ok(child.visual.impactAt > parent.visual.impactAt);
now = child.visual.impactAt + 700;
context.updateSpellProjectiles(now);
assert.equal(context.fireboltAnimations.length, 0);
assert.ok(context.completedAttackEffectAnimations.has(fixture.projectile.id));
assert.equal(displayedHp, 18);

// Confirmation now allows the deferred packet into the queue. There is no
// newly completed projectile this frame: the every-frame recovery is necessary.
context.gameState.combatReveal = null;
context.pendingDamageVisuals.set(fixture.projectile.id, [fixture.damage]);
const pacer = new BotDecisionPacer();
assert.equal(context.botPresentationBusy(now), true);
assert.equal(pacer.delay(now, context.botPresentationBusy(now)), 100);
now += 16; context.updateSpellProjectiles(now);
assert.equal(context.pendingDamageVisuals.size, 0);
assert.equal(displayedHp, fixture.observation.state.players.P2.hp);
assert.equal(released.length, 1);
assert.deepEqual(released[0], ['P2', 2, false, false, undefined]);
assert.equal(diagnostics.length, 1);
assert.equal(context.botPresentationBusy(now), false);
assert.equal(pacer.delay(now, false), 500);
context.updateSpellProjectiles(now + 16);
assert.equal(released.length, 1, 'Completed damage releases exactly once');
assert.equal(pacer.delay(now + 500, false), 0, 'Bot resumes after the existing quiet window');

// Healthy visuals still hold damage until impact and keep pacing busy until
// their burst finishes. Recovery must never shortcut an active projectile.
now += 1000;
const active = { ...fixture.projectile, id: 'active-discharge', afterProjectileId: undefined };
context.startFireSpellVisual(active);
context.pendingDamageVisuals.set(active.id, [fixture.damage]);
const impactAt = context.fireboltAnimations[0].visual.impactAt;
context.updateSpellProjectiles(impactAt - 1);
assert.equal(released.length, 1);
assert.equal(context.pendingDamageVisuals.size, 1);
context.updateSpellProjectiles(impactAt);
assert.equal(released.length, 2);
assert.equal(context.botPresentationBusy(impactAt), true);
context.updateSpellProjectiles(impactAt + 700);
assert.equal(context.botPresentationBusy(impactAt + 700), false);
assert.equal(released.length, 2);

// No timeout guesses: unstarted/unknown effects continue to hold their damage.
context.pendingDamageVisuals.set('not-completed', [fixture.damage]);
context.updateSpellProjectiles(now + 100_000);
assert.equal(context.pendingDamageVisuals.size, 1);
assert.equal(released.length, 2);
context.pendingDamageVisuals.clear();

// The actual stalled turn has a legal planner continuation. This is a visual
// gate failure, not a reason to weaken Orkk's tactics or change game rules.
const before = JSON.stringify(fixture.observation);
const random = Math.random;
try {
  Math.random = () => { throw Error('Planning must not consume live randomness'); };
  const decision = chooseOrkkCommand(fixture.observation);
  assert.ok(decision);
  assert.equal(JSON.stringify(fixture.observation), before);
  assert.ok(simulateGameCommand(fixture.observation.state, decision.command).ok);
} finally { Math.random = random; }
console.log('Pyro discharge stall checks passed: recorded completed-projectile race, exactly-once late damage, HP catch-up, pacing recovery, active impact timing, unknown effect retention and legal Orkk continuation.');
