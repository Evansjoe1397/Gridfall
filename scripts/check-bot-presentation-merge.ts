import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { applyCommand, createHotseatTestState, type GameCommand } from '../shared/game.ts';
import { chooseNagrandCommand } from '../src/nagrand-bot.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { BotDecisionPacer } from '../src/bot-pacing.ts';

const ast = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const code = ['botPresentationBusy', 'botActionPresentationActive'].map(name => {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name); assert.ok(fn); return fn.getText(ast);
}).join('\n');
let movement = false, impact = false;
const context: any = {
  gameState: { phase: 'active', combatReveal: null }, postCombatVisualNotBefore: 0,
  combatAnimationImpactPending: () => impact, actionMovementAndEffectsActive: () => movement,
  finishingBlowVisualsActive: () => false, arcaneBarriersActive: () => false,
  dummyGroups: new Map(), spellblockVisual: null, fireShieldVisual: null, manaShieldVisual: null, oracleBlockVisual: null,
  loganPowerWaits: new Map(), merylinImpactWaits: new Map(), orkkAttackImpactWaits: new Map(), obiWanAttackImpactWaits: new Map(), johnCastWaits: new Map(),
  loganAttackVisuals: [], repentFireAnimations: [], manaConsumeAnimations: [], stoicShellHealAnimations: [], counterspellVisuals: [],
  pendingDamageVisuals: new Map(), pendingCombatDamageVisuals: [], impactTriggeredCharacterMovements: new Map(), blessingPresentationQueues: new Map(),
};
runInNewContext(ts.transpile(code, { target: ts.ScriptTarget.ES2022 }), context);
assert.equal(context.botPresentationBusy(0), false);
movement = true; assert.equal(context.botPresentationBusy(0), true); movement = false;
context.dummyGroups.set('P2', { userData: { orkkAnimation: { oneShotUntil: 1000 } } });
assert.equal(context.botPresentationBusy(0), true); context.dummyGroups.clear();
context.pendingDamageVisuals.set('late-projectile', [{}]); assert.equal(context.botPresentationBusy(0), true); context.pendingDamageVisuals.clear();
context.manaConsumeAnimations.push({}); assert.equal(context.botPresentationBusy(0), true); context.manaConsumeAnimations.pop();
context.blessingPresentationQueues.set('P1', [{}]);
assert.equal(context.botActionPresentationActive(0), true, 'Replay pacing allows queued Blessings to begin');
context.blessingPresentationQueues.clear();
impact = true; context.gameState.combatReveal = {}; assert.equal(context.botPresentationBusy(0), false);

// Preserve upstream's Frostmourne deadlock fix while retaining local pacing.
let state = createHotseatTestState(true, 'magician', 2, 'merylin');
Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [] });
state.players.P1.position = { x: 1, y: 3 }; state.players.P1.hand = [{ instanceId: 'barrier', cardId: 'arcane-barrier' }];
state.players.P2.position = { x: 2, y: 2 }; state.players.P2.hand = [{ instanceId: 'frost', cardId: 'frostmourne' }]; state.players.P2.merylinSummonActive = true;
function step(command: GameCommand) {
  const result = applyCommand(state, command); assert.ok(result.ok, result.ok ? '' : result.error); state = result.state;
}
step({ type: 'attack', playerId: 'P2', cardInstanceId: 'frost', targetId: 'P1', targetKind: 'player' });
step({ type: 'defend', playerId: 'P1', cardInstanceId: 'barrier' });
step({ type: 'ack-combat', playerId: 'P2' }); step({ type: 'ack-combat', playerId: 'P1' });
assert.equal(state.phase, 'choosing-frostmourne'); context.gameState = state;
assert.equal(context.botPresentationBusy(0), false, 'The choice that releases a hit cannot wait for the hit');
const pacer = new BotDecisionPacer(); assert.equal(pacer.delay(0, false), 500); assert.equal(pacer.delay(500, false), 0);
const decision = chooseNagrandCommand(observeMerylinMatch(state)); assert.ok(decision); assert.equal(decision.command.type, 'frostmourne-decision');
step(decision.command); context.gameState = state;
assert.equal(state.phase, 'active'); assert.equal(context.botPresentationBusy(500), true, 'Ordinary actions keep waiting for the pending hit');
impact = false; assert.equal(context.botPresentationBusy(500), false);
console.log('Merged bot presentation checks passed: upstream animation/effect gate, local pending queues and quiet window, plus actual Frostmourne choice/hit sequencing.');
