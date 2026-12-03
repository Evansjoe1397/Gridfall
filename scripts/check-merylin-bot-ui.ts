import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { applyCommand, createHotseatTestState, type GameCommand } from '../shared/game.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { chooseNagrandCommand, nagrandDecisionPending } from '../src/nagrand-bot.ts';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
function extract(name: string): string {
  const node = ast.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, name);
  return node.getText(ast);
}
const tasks = new Map<number, () => void>(); let timer = 0; let retries = 0;
const sent: unknown[] = []; const dispatched: unknown[] = [];
class FakeWorker {
  onmessage?: (event: unknown) => void;
  onerror?: () => void;
  postMessage(value: unknown) { sent.push(value); }
  terminate() {}
}
const state = createHotseatTestState(true, 'shinobi', 2, process.argv.includes('--orkk') ? 'orkk' : 'merylin');
state.activePlayerId = 'P2'; state.phase = 'active';
state.players.P1.hand = [{ instanceId: 'private-human-card', cardId: 'hello-there' }];
let now = 0;
const context: Record<string, any> = {
  gameState: state, mode: 'hotseat', localSeat: null, merylinBotEnabled: true,
  orkkCombatImpactPending: false,
  merylinBotWorker: null, merylinBotTimer: undefined, merylinBotRevision: 0,
  merylinBotBusy: false, merylinBotRequestedState: null, merylinBotWaitingForPresentation: false,
  performance: { now: () => now },
  postCombatVisualNotBefore: 0,
  dummyGroups: new Map(), movementAnimations: new Map(), objectMovementAnimations: new Map(),
  objectImpactAnimations: new Map(), impactAnimations: new Map(), loganPowerWaits: new Map(),
  merylinImpactWaits: new Map(), orkkAttackImpactWaits: new Map(), obiWanAttackImpactWaits: new Map(), johnCastWaits: new Map(),
  fireboltAnimations: [], spellProjectileAnimations: [], johnCastProjectiles: [], johnBlessedBeams: [], moonwaveAnimations: [], holyFireAnimations: [],
  loganAttackVisuals: [], repentFireAnimations: [], manaConsumeAnimations: [], stoicShellHealAnimations: [], counterspellVisuals: [],
  spellblockVisual: null, manaShieldVisual: null, oracleBlockVisual: null, arcaneBarriersActive: () => false,
  combatAnimationImpactPending: () => context.orkkCombatImpactPending,
  Worker: FakeWorker, observeMerylinMatch, merylinDecisionPending: nagrandDecisionPending,
  setTimeout: (callback: () => void) => { tasks.set(++timer, callback); return timer; },
  clearTimeout: (id: number) => tasks.delete(id),
  dispatch: (...args: unknown[]) => dispatched.push(args),
  debugRecorder: { event() {} }, console: { error() {} }, notify() {},
  showMerylinRetry: () => retries++, blessingPresentationQueues: new Map(), interactionPlayer: () => 'P2',
};
const code = ['scheduleMerylinBot', 'deferMerylinBotForPresentation', 'resumeMerylinBotAfterPresentation', 'botActionPresentationActive', 'actionMovementAndEffectsActive', 'actingPlayer', 'canLocalAct'].map(extract).join('\n')
  .replace("new URL('./merylin-bot-worker.ts', import.meta.url)", "'worker://merylin'");
runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText, context);
const flush = () => { const pending = [...tasks.values()]; tasks.clear(); pending.forEach((callback) => callback()); };

assert.equal(context.actingPlayer(), 'P1', 'The human Hand stays selected on bot turns');
assert.equal(context.canLocalAct('P2'), false, 'Human input never controls the bot');
assert.equal(context.canLocalAct('P1'), true);
context.scheduleMerylinBot(); flush();
assert.equal(sent.length, 1);
assert.ok(!JSON.stringify(sent).includes('private-human-card'), 'Worker receives no secret Hand IDs');
const oldRevision = context.merylinBotRevision;
context.gameState = structuredClone(state); // Human submitted another independent choice while the worker was busy.
context.merylinBotWorker.onmessage({ data: { revision: oldRevision, decision: { command: { type: 'end-turn', playerId: 'P2' } } } });
assert.equal(dispatched.length, 0, 'Stale-state responses cannot dispatch');
flush(); assert.equal(sent.length, 2);
context.merylinBotWorker.onmessage({ data: { revision: context.merylinBotRevision, decision: { command: { type: 'end-turn', playerId: 'P2' }, evaluated: 12 } } });
assert.equal(dispatched.length, 1); assert.equal((dispatched[0] as unknown[])[1], true, 'Planner commands use the authorized bot path');
context.scheduleMerylinBot(); flush();
context.merylinBotWorker.onerror(); assert.equal(retries, 1); assert.equal(context.merylinBotBusy, false);
context.merylinBotEnabled = false; context.scheduleMerylinBot(); flush();
assert.equal(sent.length, 3, 'Leaving bot mode does not schedule more work');

context.merylinBotEnabled = true;
const botAnimation = state.players.P2.character === 'orkk'
  ? { orkkAnimation: { oneShotUntil: 1000 } }
  : { merylinAnimation: { isAttacking: true } };
context.dummyGroups.set('P2', { userData: botAnimation });
context.scheduleMerylinBot(); flush();
assert.equal(sent.length, 3, 'An attack or ability clip blocks the next bot decision');
assert.equal(context.merylinBotWaitingForPresentation, true);
context.dummyGroups.clear();
context.resumeMerylinBotAfterPresentation(now);
context.movementAnimations.set('P1', {});
flush();
assert.equal(sent.length, 3, 'Movement started during the bot timer also blocks its next decision');
context.movementAnimations.clear();
context.resumeMerylinBotAfterPresentation(now); flush();
assert.equal(sent.length, 4, 'The bot automatically resumes after movement finishes');
context.spellProjectileAnimations.push({});
context.merylinBotWorker.onmessage({ data: { revision: context.merylinBotRevision, decision: { command: { type: 'end-turn', playerId: 'P2' } } } });
assert.equal(dispatched.length, 1, 'An already planned end-turn cannot interrupt a newly started projectile');
context.spellProjectileAnimations.pop();
context.resumeMerylinBotAfterPresentation(now); flush();
assert.equal(sent.length, 5, 'The blocked command is reconsidered after the effect ends');
context.merylinBotWorker.onmessage({ data: { revision: context.merylinBotRevision, decision: { command: { type: 'play-perk', playerId: 'P2' } } } });
assert.equal(dispatched.length, 2, 'The next ability reaches dispatch after the board settles');

context.gameState.combatReveal = {};
context.postCombatVisualNotBefore = Infinity;
context.orkkCombatImpactPending = true;
assert.equal(context.botActionPresentationActive(now), false, 'An open combat reveal still accepts decisions that release it');
context.gameState.combatReveal = null;
context.orkkCombatImpactPending = false;

if (state.players.P2.character === 'orkk') {
  let renderedHp = state.players.P1.hp;
  let releasedDamage = 0;
  state.players.P1.hp -= 1;
  const animation: { current: string; characterAttack?: { impactReached: boolean }; oneShotUntil?: number } = {
    current: 'CharacterAttack', characterAttack: { impactReached: false },
  };
  const orkk = { rotation: { y: 0 }, position: { x: 0, z: 0 }, userData: { orkkAnimation: animation, characterModelLoadSettled: true } };
  Object.assign(context, {
    merylinBotEnabled: true, orkkCombatImpactPending: true, genericCombatImpactAt: 0,
    postCombatVisualNotBefore: Infinity, orkkAttackImpactWaits: new Map(), dummyGroups: new Map([['P2', orkk]]),
    ORKK_CHARACTER_ATTACK_IMPACT_FRAME: 28, ORKK_CHARACTER_ATTACK_FPS: 24, ATTACK_IMPACT_TIMEOUT_MS: 8000,
    characterFacingRotation: () => 0, playOrkkOneShot: () => {}, showMissedCombatCallout: () => {}, syncBoard: () => {},
    releaseCombatDamageVisuals: () => { releasedDamage++; }, refreshCombatImpactUi: () => { renderedHp = state.players.P1.hp; },
  });
  const combatCode = ['startOrkkCombatAttack', 'playOrkkCharacterAttack', 'updateOrkkAttackImpacts', 'shouldWaitForAttackImpact'].map(extract).join('\n');
  runInNewContext(ts.transpileModule(combatCode, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  context.startOrkkCombatAttack({ attackerId: 'P2', defenderId: 'P1' }, { x: 1, z: 0 });
  context.scheduleMerylinBot(); flush();
  assert.equal(sent.length, 5, 'The bot cannot start another action before its attack lands');
  animation.current = 'Encourage';
  animation.characterAttack = undefined;
  animation.oneShotUntil = 1600;
  now = 600;
  context.updateOrkkAttackImpacts(now);
  assert.equal(releasedDamage, 0, 'An interrupted attack preserves the intended hit delay');
  assert.equal(renderedHp, state.players.P1.maxHp);
  now = 1200;
  context.updateOrkkAttackImpacts(now);
  context.updateOrkkAttackImpacts(now);
  assert.equal(releasedDamage, 1, 'An interrupted attack releases combat exactly once');
  assert.equal(renderedHp, state.players.P1.hp, 'The HUD catches up to the damage recorded by the rules');
  assert.equal(context.orkkCombatImpactPending, false);
  assert.equal(context.postCombatVisualNotBefore, now);
  context.resumeMerylinBotAfterPresentation(now); flush();
  assert.equal(sent.length, 5, 'Releasing damage does not interrupt the replacement animation');
  now = 1600;
  animation.oneShotUntil = undefined;
  context.resumeMerylinBotAfterPresentation(now); flush();
  assert.equal(sent.length, 6, 'The bot resumes after the replacement animation finishes');

  let hits = 0;
  animation.current = 'CharacterAttack';
  animation.characterAttack = { impactReached: false };
  context.playOrkkCharacterAttack('P2', () => hits++);
  now += 1300;
  context.updateOrkkAttackImpacts(now);
  assert.equal(hits, 0, 'A playing clip may reach its hit frame after the expected hit time');
  animation.characterAttack.impactReached = true;
  context.updateOrkkAttackImpacts(now);
  assert.equal(hits, 1, 'The authored hit frame releases a playing clip');
  animation.characterAttack.impactReached = false;
  context.playOrkkCharacterAttack('P2', () => hits++);
  now += 8000;
  context.updateOrkkAttackImpacts(now);
  assert.equal(hits, 2, 'A stalled clip cannot hold combat indefinitely');
}

if (state.players.P2.character === 'merylin') {
  let frostState = createHotseatTestState(true, 'magician', 2, 'merylin');
  frostState.phase = 'active';
  frostState.activePlayerId = 'P2';
  frostState.objects = [];
  frostState.players.P1.position = { x: 1, y: 3 };
  frostState.players.P1.hand = [{ instanceId: 'barrier', cardId: 'arcane-barrier' }];
  frostState.players.P2.position = { x: 2, y: 2 };
  frostState.players.P2.hand = [{ instanceId: 'frost', cardId: 'frostmourne' }];
  frostState.players.P2.merylinSummonActive = true;
  const step = (command: GameCommand) => {
    const result = applyCommand(frostState, command);
    assert.ok(result.ok, result.ok ? '' : result.error);
    frostState = result.state;
  };
  step({ type: 'attack', playerId: 'P2', cardInstanceId: 'frost', targetId: 'P1', targetKind: 'player' });
  step({ type: 'defend', playerId: 'P1', cardInstanceId: 'barrier' });
  step({ type: 'ack-combat', playerId: 'P2' });
  step({ type: 'ack-combat', playerId: 'P1' });
  assert.equal(frostState.phase, 'choosing-frostmourne');

  context.gameState = frostState;
  let merylinImpactPending = true;
  context.combatAnimationImpactPending = () => merylinImpactPending;
  const requestsBeforeChoice = sent.length;
  context.scheduleMerylinBot(); flush();
  assert.equal(sent.length, requestsBeforeChoice + 1, 'A queued combat hit cannot block the Frostmourne choice that releases it');
  const decision = chooseNagrandCommand(observeMerylinMatch(frostState));
  assert.equal(decision?.command.type, 'frostmourne-decision');
  context.merylinBotWorker.onmessage({ data: { revision: context.merylinBotRevision, decision } });
  assert.equal(dispatched.length, 3, 'The Frostmourne choice reaches dispatch while the hit is queued');
  step(decision.command);
  context.gameState = frostState;
  assert.equal(frostState.phase, 'active');
  context.scheduleMerylinBot(); flush();
  assert.equal(sent.length, requestsBeforeChoice + 1, 'Ordinary bot actions still wait for the pending hit');
  merylinImpactPending = false;
  context.resumeMerylinBotAfterPresentation(now); flush();
  assert.equal(sent.length, requestsBeforeChoice + 2, 'The bot resumes its turn after the hit');
}

assert.match(extract('showHotseatOpponentSelect'), /arena === 'nagrand'/);
assert.match(extract('showHotseatOpponentSelect'), /startHotseatState\(state, true\)/);
assert.match(extract('showHotseatOpponentSelect'), /\['orkk', 'merylin'\]/, 'Both character-specific bots remain selectable');
assert.match(extract('dispatch'), /command\.playerId === 'P2' && !fromBot/);
assert.match(extract('renderCombatReveal'), /merylinBotEnabled \? 'P1'/, 'Private Combat Card UI never switches to bot Hand');
console.log('Merylin bot UI/controller checks passed: Nagrand entry, human-only input/perspective, sanitized Worker messages, stale responses, recovery and leaving bot mode.');
