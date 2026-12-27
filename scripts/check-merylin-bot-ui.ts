import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { arenaForState, cellLabel, createHotseatTestState, createPipeTestState, createTrenchTestState, distance, type GameState } from '../shared/game.ts';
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
const opponent = process.argv.includes('--john') ? 'john-christ' : process.argv.includes('--shinobi') ? 'shinobi' : process.argv.includes('--orkk') ? 'orkk' : 'merylin';
const state = createHotseatTestState(true, 'shinobi', 2, opponent);
state.activePlayerId = 'P2'; state.phase = 'active';
state.players.P1.hand = [{ instanceId: 'private-human-card', cardId: 'hello-there' }];
const context: Record<string, any> = {
  gameState: state, mode: 'hotseat', localSeat: null, hotseatBotSeats: ['P2'], isReplayViewer: false,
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
context.hotseatBotSeats = []; context.scheduleMerylinBot(); flush();
assert.equal(sent.length, 3, 'Leaving bot mode does not schedule more work');

// Active movement/effects cannot be overtaken by either a new request or a
// response that finishes planning after the presentation has become busy.
context.hotseatBotSeats = ['P2']; context.merylinBotPacer.reset();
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
context.hotseatBotSeats = [];

assert.match(extract('showHotseatOpponentSelect'), /startHotseat\(playerCharacter, 'duel', character, arena, true\)/);
const starts: { state: GameState; bot: boolean }[] = [];
const startup = { createHotseatTestState, createPipeTestState, createTrenchTestState, DUEL_BOT_CHARACTERS, selectedPerkMode: true,
  showDuelPreparation: (_label: string, _back: () => void, start: (isCurrent: () => boolean) => void) => start(() => true),
  startHotseatState: (create: () => GameState, bot: boolean) => starts.push({ state: create(), bot }) };
runInNewContext(ts.transpile(extract('startHotseat') + `
  for (const arena of ['nagrand', 'trench', 'pipe']) {
    for (const bot of DUEL_BOT_CHARACTERS) startHotseat('shinobi', 'duel', bot, arena, true);
  }
  startHotseat('shinobi', 'ffa', 'magician', 'nagrand', true);
`), startup);
assert.deepEqual(starts.slice(0, -1).map(({ state }) => arenaForState(state).id), ['nagrand', 'trench', 'pipe'].flatMap(arena => DUEL_BOT_CHARACTERS.map(() => arena)));
assert.ok(starts.slice(0, -1).every(({ state, bot }) => bot && !state.perkMode && state.players.P2.name.endsWith(' · Bot')));
assert.ok(DUEL_BOT_CHARACTERS.includes('magician'));
assert.ok(DUEL_BOT_CHARACTERS.includes('john-christ'));
const lordaeron = starts.at(-1)!;
assert.equal(arenaForState(lordaeron.state).id, 'lordaeron');
assert.ok(lordaeron.bot && !lordaeron.state.perkMode);
assert.equal(lordaeron.state.players.P2.character, 'magician');
assert.equal(lordaeron.state.players.P3.character, 'magician');
assert.match(extract('showHotseatFreeForAllOpponents'), /startHotseat\(playerCharacter, 'ffa', 'magician', 'nagrand', true\)/);
assert.match(extract('showHotseatOpponentSelect'), /of DUEL_BOT_CHARACTERS/, 'All registered bots are selectable');
assert.match(extract('dispatch'), /hotseatBotSeats\.includes\(command\.playerId\) && !fromBot/);
assert.match(extract('renderCombatReveal'), /viewer && !combatants\.includes\(viewer\)/, 'Private Combat Card UI treats a human outside combat as a spectator.');
context.hotseatBotSeats = ['P2', 'P3'];
context.gameState = { ...lordaeron.state, phase: 'active', activePlayerId: 'P3' };
context.merylinBotPacer.reset();
context.merylinBotBusy = false;
assert.equal(context.actingPlayer(), 'P1');
assert.equal(context.canLocalAct('P3'), false);
context.scheduleMerylinBot(); flush();
assert.equal((sent.at(-1) as { observation: { playerId: string } }).observation.playerId, 'P3');

const pipeState = createPipeTestState(true, 'shinobi', opponent);
pipeState.phase = 'active';
const floodButton = pipeState.objects.find((object) => object.kind === 'pipe-button')!;
pipeState.players.P1.position = { ...floodButton.position, x: floodButton.position.x + 1 };
pipeState.players.P2.position = { ...floodButton.position, x: floodButton.position.x - 1 };
const floodControls: { textContent?: string }[] = [];
const pipeUi = {
  gameState: pipeState, mode: 'hotseat', localSeat: null as string | null, hotseatBotSeats: ['P2'],
  isReplayViewer: false, blessingPresentationQueues: new Map(),
  visualArena: () => arenaForState(pipeState), distance, cellLabel,
  document: { createElement: () => ({ addEventListener() {} }) },
  pipeButtonControls: {
    replaceChildren: () => { floodControls.length = 0; },
    append: (control: { textContent: string }) => floodControls.push(control),
  },
};
runInNewContext(ts.transpile(`${extract('canLocalAct')}\n${extract('renderPipeButtonControls')}`), pipeUi);
const renderFlood = () => runInNewContext('renderPipeButtonControls()', pipeUi);
pipeState.activePlayerId = 'P1';
renderFlood();
assert.equal(floodControls[0]?.textContent, `Use Action - Flood · ${cellLabel(floodButton.position)}`);
pipeState.activePlayerId = 'P2';
renderFlood();
assert.equal(floodControls.length, 0, 'An adjacent Flood Button is hidden during the bot turn.');
pipeUi.mode = 'online';
pipeUi.localSeat = 'P1';
renderFlood();
assert.equal(floodControls.length, 0, 'An adjacent Flood Button is hidden during a remote turn.');
pipeState.activePlayerId = 'P1';
renderFlood();
assert.equal(floodControls[0]?.textContent, `Use Action - Flood · ${cellLabel(floodButton.position)}`);
console.log('Bot UI/controller checks passed: all four arenas, both Lordaeron bot seats, human-only input, sanitized Worker messages, stale responses, recovery and leaving bot mode.');
