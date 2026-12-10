import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { arenaForState, createHotseatTestState, createPipeTestState, createTrenchTestState, type GameState } from '../shared/game.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { DUEL_BOT_CHARACTERS, nagrandDecisionPending } from '../src/nagrand-bot.ts';
import { BotDecisionPacer } from '../src/bot-pacing.ts';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
function extract(name: string): string {
  const node = ast.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, name);
  return node.getText(ast);
}
const tasks = new Map<number, () => void>(); let timer = 0; let retries = 0;
const sent: unknown[] = []; const dispatched: unknown[] = [];
let now = 0, presentationBusy = false;
class FakeWorker {
  onmessage?: (event: unknown) => void;
  onerror?: () => void;
  postMessage(value: unknown) { sent.push(value); }
  terminate() {}
}
const opponent = process.argv.includes('--shinobi') ? 'shinobi' : process.argv.includes('--orkk') ? 'orkk' : 'merylin';
const state = createHotseatTestState(true, 'shinobi', 2, opponent);
state.activePlayerId = 'P2'; state.phase = 'active';
state.players.P1.hand = [{ instanceId: 'private-human-card', cardId: 'hello-there' }];
const context: Record<string, any> = {
  gameState: state, mode: 'hotseat', localSeat: null, merylinBotEnabled: true, isReplayViewer: false,
  merylinBotWorker: null, merylinBotTimer: undefined, merylinBotRevision: 0,
  merylinBotBusy: false, merylinBotRequestedState: null,
  merylinBotPacer: new BotDecisionPacer(), merylinBotPacingState: null,
  performance: { now: () => now }, botPresentationBusy: () => presentationBusy,
  Worker: FakeWorker, observeMerylinMatch, merylinDecisionPending: nagrandDecisionPending,
  setTimeout: (callback: () => void, delay = 0) => { tasks.set(++timer, () => { now += delay; callback(); }); return timer; },
  clearTimeout: (id: number) => tasks.delete(id),
  dispatch: (...args: unknown[]) => dispatched.push(args),
  debugRecorder: { event() {} }, console: { error() {} }, notify() {},
  showMerylinRetry: () => retries++, blessingPresentationQueues: new Map(), interactionPlayer: () => 'P2',
};
const code = ['scheduleMerylinBot', 'actingPlayer', 'canLocalAct'].map(extract).join('\n')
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

// Active movement/effects cannot be overtaken by either a new request or a
// response that finishes planning after the presentation has become busy.
context.merylinBotEnabled = true; context.merylinBotPacer.reset();
presentationBusy = true; context.scheduleMerylinBot();
for (let i = 0; i < 5; i++) flush();
assert.equal(sent.length, 3, 'Visual activity keeps the planner waiting');
presentationBusy = false; flush();
assert.equal(sent.length, 3, 'A quiet presentation gap follows animation completion');
flush(); assert.equal(sent.length, 4);
presentationBusy = true;
context.merylinBotWorker.onmessage({ data: { revision: context.merylinBotRevision, decision: { command: { type: 'end-turn', playerId: 'P2' } } } });
assert.equal(dispatched.length, 1, 'A late response cannot bypass the visual gate');
presentationBusy = false; flush(); flush();
const readyAt = now;
context.merylinBotWorker.onmessage({ data: { revision: context.merylinBotRevision, decision: { command: { type: 'end-turn', playerId: 'P2' }, evaluated: 1 } } });
assert.equal(dispatched.length, 2);
context.scheduleMerylinBot(); flush(); assert.ok(now - readyAt >= 1000, 'Every bot decision has a readable minimum interval');
context.merylinBotEnabled = false;

assert.match(extract('showHotseatOpponentSelect'), /startHotseat\(playerCharacter, 'duel', character, arena, true\)/);
const starts: { state: GameState; bot: boolean }[] = [];
const startup = { createHotseatTestState, createPipeTestState, createTrenchTestState, DUEL_BOT_CHARACTERS, selectedPerkMode: true,
  startHotseatState: (create: () => GameState, bot: boolean) => starts.push({ state: create(), bot }) };
runInNewContext(ts.transpile(extract('startHotseat') + `
  for (const arena of ['nagrand', 'trench', 'pipe']) {
    for (const bot of DUEL_BOT_CHARACTERS) startHotseat('shinobi', 'duel', bot, arena, true);
  }
`), startup);
assert.deepEqual(starts.map(({ state }) => arenaForState(state).id), ['nagrand', 'trench', 'pipe'].flatMap(arena => DUEL_BOT_CHARACTERS.map(() => arena)));
assert.ok(starts.every(({ state, bot }) => bot && !state.perkMode && state.players.P2.name.endsWith(' · Bot')));
assert.deepEqual(DUEL_BOT_CHARACTERS, ['orkk', 'merylin', 'shinobi']);
assert.match(extract('showHotseatOpponentSelect'), /of DUEL_BOT_CHARACTERS/, 'All registered bots are selectable');
assert.match(extract('dispatch'), /command\.playerId === 'P2' && !fromBot/);
assert.match(extract('renderCombatReveal'), /merylinBotEnabled \? 'P1'/, 'Private Combat Card UI never switches to bot Hand');
console.log('Bot UI/controller checks passed: all duel arenas, human-only input/perspective, sanitized Worker messages, stale responses, recovery and leaving bot mode.');
