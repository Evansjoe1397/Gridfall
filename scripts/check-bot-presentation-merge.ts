import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { applyCommand, cellLabel, createHotseatTestState, createTrenchTestState, type GameCommand } from '../shared/game.ts';
import { chooseNagrandCommand } from '../src/nagrand-bot.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { BotDecisionPacer } from '../src/bot-pacing.ts';

const ast = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const code = ['botPresentationBusy', 'botActionPresentationActive', 'finishingBlowVisualsActive'].map(name => {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name); assert.ok(fn); return fn.getText(ast);
}).join('\n');
let movement = false, impact = false;
const context: any = {
  spellStage: { blocking: false }, gameState: { phase: 'active', combatReveal: null }, postCombatVisualNotBefore: 0,
  combatAnimationImpactPending: () => impact, actionMovementAndEffectsActive: () => movement,
  arcaneBarriersActive: () => false, wrecknaFigure: () => undefined, kazkaFigure: () => undefined, tsuruFigure: () => undefined, damageNumbers: [], statEffectBubbles: [],
  dummyGroups: new Map(), fyrebanksDashVisuals: new Map(), spellblockVisual: null, fireShieldVisual: null, manaShieldVisual: null, oracleBlockVisual: null,
  loganPowerWaits: new Map(), merylinImpactWaits: new Map(), orkkAttackImpactWaits: new Map(), obiWanAttackImpactWaits: new Map(), johnCastWaits: new Map(),
  loganAttackVisuals: [], repentFireAnimations: [], manaConsumeAnimations: [], stoicShellHealAnimations: [], counterspellVisuals: [],
  pendingDamageVisuals: new Map(), pendingCombatDamageVisuals: [], impactTriggeredCharacterMovements: new Map(), blessingPresentationQueues: new Map(),
};
runInNewContext(ts.transpile(code, { target: ts.ScriptTarget.ES2022 }), context);
assert.equal(context.botPresentationBusy(0), false);
context.dummyGroups.set('P1', { userData: { playerId: 'P1', character: 'fyrebanks' } });
const landing = { finished: false };
context.fyrebanksDashVisuals.set('P1', { landing });
assert.equal(context.finishingBlowVisualsActive(0), true, 'Wait for a lethal landing before the fall');
landing.finished = true;
assert.equal(context.finishingBlowVisualsActive(0), false);
context.dummyGroups.clear();
context.fyrebanksDashVisuals.clear();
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

// Round 6 on The Trench stalled after a legal Force Throw. Its held animation
// waited for the two targeting choices that the bot's presentation gate was blocking.
state = createTrenchTestState(true, 'john-christ', 'shinobi');
state.phase = 'active'; state.activePlayerId = 'P2';
state.players.P1.position = { x: 1, y: 3 };
state.players.P2.position = { x: 2, y: 4 };
state.players.P2.movementRemaining = 0;
state.players.P2.hand = [{ instanceId: 'throw', cardId: 'force-throw' }];
state.objects = state.objects.filter(object => object.kind === 'wall-pillar');
state.objects.push({ id: 'box', name: 'Wooden Box', kind: 'wooden-box', hp: 1, maxHp: 1, position: { x: 6, y: 2 } });
step({ type: 'play-perk', playerId: 'P2', cardInstanceId: 'throw', destination: 'echo' });
assert.equal(state.phase, 'choosing-force-throw-target');
context.gameState = state;
const power = { phase: 'playing' };
context.dummyGroups.set('P2', { userData: { obiWanAnimation: { power } } });
assert.equal(context.botPresentationBusy(1000), true, 'The wind-up still gets time to play.');
power.phase = 'holding';
assert.equal(context.finishingBlowVisualsActive(2000), true, 'The finishing-blow gate still sees a held pose by default.');
assert.equal(context.botPresentationBusy(2000), false, 'The bot must be able to select an object while the pose is held.');
const throwPacer = new BotDecisionPacer();
assert.equal(throwPacer.delay(2000, context.botPresentationBusy(2000)), 500);
assert.equal(throwPacer.delay(2500, context.botPresentationBusy(2500)), 0, 'The quiet window expires while waiting for targeting.');
const target = chooseNagrandCommand(observeMerylinMatch(state));
assert.ok(target?.command.type === 'force-throw-target');
step(target.command); context.gameState = state;
assert.equal(state.phase, 'choosing-force-throw-direction');
assert.equal(context.botPresentationBusy(3500), false, 'A held pose also permits the direction choice.');
const direction = chooseNagrandCommand(observeMerylinMatch(state));
assert.ok(direction?.command.type === 'force-throw-direction');
step(direction.command); context.gameState = state;
assert.equal(state.phase, 'active');
assert.equal(cellLabel(state.objects.find(object => object.id === 'box')!.position), 'F1');
power.phase = 'resolving';
assert.equal(context.botPresentationBusy(4500), true, 'The throw animation still plays before the next ordinary action.');

console.log('Merged bot presentation checks passed: pacing, pending visuals, Frostmourne, and both Force Throw targeting choices.');
