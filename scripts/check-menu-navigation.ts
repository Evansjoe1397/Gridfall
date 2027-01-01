import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { subscribeRoom } from '../src/network/connection.ts';
import { OnlineSnapshots } from '../src/network/online-snapshots.ts';
import { arenaSelectMarkup } from '../src/arena-select.ts';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
function extract(name: string) {
  const node = ast.statements.find((entry): entry is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(entry) && entry.name?.text === name);
  assert.ok(node, name);
  return node.getText(ast);
}

class MenuControl {
  readonly classList = new Set<string>() as Set<string> & { remove(name: string): void };
  readonly dataset: Record<string, string> = {};
  onclick?: () => void;
  value = '';
  hidden = false;
  focused = false;

  constructor(readonly attributes: Record<string, string> = {}) {
    this.classList.remove = name => { this.classList.delete(name); };
    for (const [name, value] of Object.entries(attributes)) {
      if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value;
    }
  }
  addEventListener(event: string, listener: () => void) { if (event === 'click') this.onclick = listener; }
  focus() { this.focused = true; }
}

class MenuPanel extends MenuControl {
  private content = '';
  controls: MenuControl[] = [];
  get innerHTML() { return this.content; }
  set innerHTML(html: string) {
    this.content = html;
    this.controls = [];
    this.addMarkup(html);
  }
  private addMarkup(html: string) {
    for (const [, attributes] of html.matchAll(/<(?:button|input|p)\b([^>]*)>/g)) {
      const values: Record<string, string> = {};
      for (const [, name, value] of attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) values[name] = value ?? '';
      this.controls.push(new MenuControl(values));
    }
  }
  insertAdjacentHTML(_position: string, html: string) {
    this.content += html;
    this.addMarkup(html);
  }
  querySelectorAll(selector: string) {
    if (selector.startsWith('#')) return this.controls.filter(control => control.attributes.id === selector.slice(1));
    const attribute = selector.match(/^\[([^=\]]+)(?:="([^"]+)")?\]$/);
    assert.ok(attribute, selector);
    return this.controls.filter(control => attribute[1] in control.attributes
      && (attribute[2] === undefined || control.attributes[attribute[1]] === attribute[2]));
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  contains(control: MenuControl) { return this.controls.includes(control); }
  replaceChildren() { this.innerHTML = ''; }
  click(selector: string) {
    const control = this.querySelector(selector);
    assert.ok(control?.onclick, selector);
    assert.equal(control.hidden, false, selector);
    control.onclick();
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

const panel = new MenuPanel();
const modeGrid = new MenuControl();
const fields: Record<string, MenuControl> = { createRoom: new MenuControl(), hotseat: new MenuControl(), joinRoom: new MenuControl(),
  password: new MenuControl(), roomId: new MenuControl(), connection: new MenuControl(), leaveGame: new MenuControl() };
const route: unknown[][] = [];
let connection = deferred<unknown>();
const context: Record<string, any> = {
  byId: (id: string) => id === 'onlineWaiting' ? panel : fields[id],
  document: { querySelector: (selector: string) => selector === '.mode-grid' ? modeGrid
    : selector.startsWith('#') ? fields[selector.slice(1)] : null },
  lobby: { scrollIntoView() {}, classList: new MenuControl().classList },
  DUEL_ARENAS: { pipe: { name: 'The Pipe' } },
  arenaSelectMarkup,
  CHARACTER_BROWSER_ORDER: ['shinobi', 'orkk', 'magician'],
  characterSelectButton: (character: string, attribute: string, disabled?: boolean) =>
    `<button ${attribute}="${character}" ${disabled ? 'disabled' : ''}>Choose</button>`,
  renderPerkModeSwitch() {}, rememberFirstHotseatLook() {}, sendPreferredMerylinLook() {}, sendPreferredOrkkLook() {}, sendPreferredCharacterLooks() {},
  showHotseatOpponentSelect: (...args: unknown[]) => route.push(args),
  showBotChallengeSize: () => route.push(['challenge']),
  showMortalKombatCharacterSelect: () => route.push(['ladder']),
  pendingOnlineConnection: null, room: null, localSeat: null, onlineLobbyState: null, onlineLobbyBack: null,
  mode: 'hotseat', tournamentFirstChoice: null, roomIdAutoSelected: false,
  game: new MenuControl(), gameState: {}, hotseatBotSeats: ['P2'],
  returnToHotseatSetup: null, restartHotseat: null, botChallengeSession: null, mortalKombatSession: null,
  merylinBotTimer: undefined, merylinBotWorker: null, merylinBotRevision: 0,
  merylinBotBusy: false, merylinBotRequestedState: null, announcedTurnKey: 'last-round',
  resetMatchEndPresentation() {}, resetSeriesMatchVisuals() { route.push(['reset-match']); },
  cameraKeys: new Set<string>(), app: { querySelectorAll: () => [] },
  onlineReplaySummary: undefined, cachedOnlineReplay: undefined,
  location: { protocol: 'http:', port: '2567', host: '127.0.0.1:2567' },
  connectRoom: () => connection.promise, subscribeRoom, OnlineSnapshots, onlineSnapshots: null,
  debugRecorder: { start() {}, event(type: string, payload: unknown) { if (type === 'network.connect-failed') route.push([type, payload]); }, attachRoom() {}, state() {}, finishBotGame() {} },
  __GRIDFALL_BUILD__: {}, resetDiagnosticObservations() {}, notify() {},
  onlineReplayDownload: { cancel() {} }, disposeLobbyModelPreviews() {}, updateRoomUrl() {},
  onlineSessions: { forget() {}, save() {} }, resetCombatSummary() {}, sendRoomMessage() {},
  multiplayerRoomUrl: (id: string) => 'http://127.0.0.1:2567/?room=' + id,
  escapeHtml: (text: string) => text, requestAnimationFrame() {}, renderLobbyModelPreviews() {},
  characterSelectionFrames() { return ''; }, ONLINE_CHARACTER_ORDER: ['shinobi'],
  closeOnlineRoom: (room: unknown) => route.push(['closed', room]),
};

const functions = [
  'showMainMenu', 'showFormatSelect', 'showHotseatArenaSelect', 'showOnlineArenaSelect',
  'showHotseatCharacterSelect', 'showBestOfThreeModeSelect', 'showHotseatFreeForAllOpponents',
  'showHotseatTournamentSelect', 'showDuelPreparation', 'connectOnline', 'renderOnlineLobby', 'returnFromMatchMenu',
];
runInNewContext(ts.transpileModule(functions.map(extract).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);

context.showFormatSelect('hotseat');
panel.click('[data-format="duel"]');
panel.click('[data-hotseat-arena="pipe"]');
panel.click('#backFromCharacterSelect');
assert.ok(panel.querySelector('[data-hotseat-arena="pipe"]'));
panel.click('#backToFormat');
panel.click('[data-format="ffa"]');
panel.click('[data-hotseat-character="shinobi"]');
panel.click('#backToPlayerCharacter');
panel.click('#backFromCharacterSelect');
assert.ok(panel.querySelector('[data-format="ffa"]'));
panel.click('[data-format="bo3"]');
panel.click('[data-series-mode="duel"]');
panel.click('#backFromCharacterSelect');
panel.click('[data-series-mode="tournament"]');
panel.click('[data-hotseat-character="shinobi"]');
panel.click('[data-hotseat-character="orkk"]');
panel.click('#backTournament');
assert.ok(panel.querySelector('[data-hotseat-character="shinobi"]')?.attributes.disabled !== undefined, "Back keeps Player 1\'s first pick.");
panel.click('#backTournament');
panel.click('#backTournament');
panel.click('#backToFormat');
panel.click('#backFromFormat');
assert.equal(modeGrid.classList.has('hidden'), false);
assert.equal(fields.hotseat.focused, true);

const prepared = deferred<void>();
let started = false;
context.showDuelPreparation('Hotseat', () => context.showFormatSelect('hotseat'), async (isCurrent: () => boolean) => {
  await prepared.promise;
  started = isCurrent();
  return started;
});
panel.click('#backFromDuelPreparation');
prepared.resolve();
await prepared.promise;
assert.equal(started, false, 'Backing out during loading prevents a late match launch.');
assert.ok(panel.querySelector('[data-format="duel"]'));

context.showFormatSelect('online');
panel.click('[data-format="duel"]');
panel.click('[data-online-arena="pipe"]');
panel.click('#backFromOnlineConnection');
assert.ok(panel.querySelector('[data-online-arena="pipe"]'));
const lateRoom = {};
connection.resolve(lateRoom);
await new Promise<void>(resolve => setImmediate(resolve));
assert.deepEqual(route.at(-1), ['closed', lateRoom]);
assert.equal(context.room, null);
assert.equal(context.pendingOnlineConnection, null);
panel.click('#backToOnlineFormat');
panel.click('#backFromFormat');
assert.equal(fields.createRoom.focused, true);

connection = deferred();
const roomHandlers = new Map<string, (data: unknown) => void>();
const signal = () => Object.assign(() => {}, { remove() {} });
const joined = {
  reconnection: {},
  roomId: 'test-room', sessionId: 'session', reconnectionToken: 'token',
  onMessage: (event: string, listener: (data: unknown) => void) => { roomHandlers.set(event, listener); return () => {}; },
  onError: signal(), onDrop: signal(), onReconnect: signal(), onLeave: signal(),
};
context.showFormatSelect('online');
panel.click('[data-format="duel"]');
panel.click('[data-online-arena="pipe"]');
connection.resolve(joined);
await new Promise<void>(resolve => setImmediate(resolve));
assert.equal(context.room, joined, JSON.stringify(route.slice(-3)));
context.localSeat = 'P1';
const lobbyState = { playerCount: 1, requiredPlayerCount: 2, characters: {}, arena: 'The Pipe', mode: '1 versus 1' };
roomHandlers.get('lobby-state')!(lobbyState);
panel.click('#backFromOnlineLobby');
assert.equal(context.room, null);
roomHandlers.get('lobby-state')!(lobbyState);
assert.ok(panel.querySelector('[data-online-arena="pipe"]'), 'A late update from the previous room cannot reopen its lobby.');
assert.deepEqual(route.at(-1), ['closed', joined]);

context.returnToHotseatSetup = () => context.showHotseatCharacterSelect('duel', 'pipe');
context.returnFromMatchMenu();
assert.ok(route.some(row => row[0] === 'reset-match'), 'Leaving a live game retires its queues before returning to setup.');
assert.ok(context.game.classList.has('hidden'));
assert.equal(context.hotseatBotSeats.length, 0);
assert.ok(panel.querySelector('#backFromCharacterSelect'));
panel.click('#backFromCharacterSelect');
assert.ok(panel.querySelector('[data-hotseat-arena="pipe"]'));

console.log('Menu navigation checks passed: Hotseat setup and return, tournament, interrupted loading, and online room cancellation.');
