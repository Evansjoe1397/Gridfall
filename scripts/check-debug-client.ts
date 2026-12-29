import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BrowserDebugRecorder, DebugChunkCollector, buildDebugBundle, DEBUG_DUMP_LIMIT_BYTES } from '../src/debug-recorder';
import type { VisualTraceWriter } from '../src/debug-recorder';
import { FrameWorkProfiler } from '../src/frame-work';
import { createDeveloperPanel } from '../src/developerPanel';

const lines = (text: string) => text.trim().split('\n').map((line) => JSON.parse(line));
const size = (text: string) => new TextEncoder().encode(text).length;
const full = buildDebugBundle('{"k":"recording"}\n', { incomplete: false }, { status: 'offline' }, { turn: 1 });
assert.equal(lines(full).at(-1).incomplete, false, 'Offline matches have complete client history');
const oversized = buildDebugBundle('{"k":"recording"}\n', {}, { status: 'offline' }, { items: Array.from({ length: 2000 }, () => '€'.repeat(4000)) });
assert.ok(size(oversized) <= DEBUG_DUMP_LIMIT_BYTES);
assert.ok(lines(oversized).at(-1).omitted.includes('current-state'));
const serverIncomplete = buildDebugBundle('{"k":"recording"}\n', {}, { status: 'received', text: '{"k":"recording","incomplete":true}\n' }, {});
assert.equal(lines(serverIncomplete).at(-1).incomplete, true);
const collector = new DebugChunkCollector();
assert.equal(collector.accept({ index: 1, total: 2, text: 'B' }), undefined);
assert.equal(collector.accept({ index: 0, total: 2, text: 'A' }), 'AB');
assert.throws(() => new DebugChunkCollector().accept({ index: 0, total: 513, text: 'A' }));
assert.throws(() => new DebugChunkCollector().accept({ index: 0, total: 1, text: 'A'.repeat(48 * 1024 + 1) }));
const bigCollector = new DebugChunkCollector();
for (let i = 0; i < 400; i++) bigCollector.accept({ index: i, total: 400, text: '1234' });
const byteCollector = new DebugChunkCollector();
assert.throws(() => {
  for (let i = 0; i < 100; i++) byteCollector.accept({ index: i, total: 100, text: '€'.repeat(10_000) });
}, /exceed size/);

// Minimal asynchronous DOM/IndexedDB fakes verify lifecycle behavior without launching a browser.
const listeners = new Map<string, (() => void)[]>();
const downloads: Blob[] = [];
const sessions = new Map<string, any>(), chunks = new Map<string, any>();
const tabStorage = new Map<string, string>();
let longTaskCallback: ((list: { getEntries: () => Partial<PerformanceResourceTiming>[] }) => void) | undefined;
function fakeRequest<T>(result: T) {
  const value: any = { result, onsuccess: null, onerror: null };
  queueMicrotask(() => value.onsuccess?.());
  return value;
}
const realSetTimeout = globalThis.setTimeout;
function fakeTransaction() {
  const tx: any = { oncomplete: null, onerror: null, onabort: null };
  tx.objectStore = (name: string) => {
    const map = name === 'sessions' ? sessions : chunks;
    return {
      getAll: () => fakeRequest([...map.values()]),
      get: (key: string) => fakeRequest(map.get(key)),
      put: (value: any) => { map.set(name === 'sessions' ? value.id : `${value.session}:${value.number}`, structuredClone(value)); },
      delete: (key: string) => map.delete(key),
      index: () => ({
        getAll: (key: string) => fakeRequest([...chunks.values()].filter((item) => item.session === key)),
        openCursor: (key: string) => {
          const entries = [...chunks.entries()].filter(([, item]) => item.session === key);
          let i = 0;
          const cursor: any = {};
          const step = () => {
            const entry = entries[i++];
            cursor.result = entry ? { delete: () => chunks.delete(entry[0]), continue: () => queueMicrotask(step) } : null;
            cursor.onsuccess?.();
          };
          queueMicrotask(step); return cursor;
        },
      }),
    };
  };
  realSetTimeout(() => tx.oncomplete?.(), 1);
  return tx;
}
const fakeDb = { transaction: () => fakeTransaction() };
const on = (name: string, listener: () => void) => listeners.set(name, [...(listeners.get(name) ?? []), listener]);
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', language: 'en', onLine: true, hardwareConcurrency: 4 } });
Object.assign(globalThis, {
  window: { addEventListener: on, location: { origin: 'https://local.test' }, devicePixelRatio: 1, innerWidth: 100, innerHeight: 100, prompt: () => { throw new Error('Native dialogs must not be used'); } },
  document: { hidden: false, addEventListener: on, createElement: () => ({ click() {}, href: '', download: '' }) },
  indexedDB: { open: () => fakeRequest(fakeDb) },
  sessionStorage: { getItem: (key: string) => tabStorage.get(key) ?? null, setItem: (key: string, value: string) => tabStorage.set(key, value) },
  PerformanceObserver: class {
    static supportedEntryTypes = ['longtask', 'resource'];
    constructor(callback: typeof longTaskCallback) { longTaskCallback = callback; }
    observe() {}
  },
  IDBKeyRange: { only: (key: string) => key },
  setInterval: () => 0,
  setTimeout: ((callback: (...args: any[]) => void, delay?: number) => {
    const timer = realSetTimeout(callback, delay === 20_000 ? 1 : delay);
    if (delay === 30_000) timer.unref();
    return timer;
  }),
});
URL.createObjectURL = ((blob: Blob) => { downloads.push(blob); return 'blob:test'; }) as typeof URL.createObjectURL;
URL.revokeObjectURL = () => {};

const browser = new BrowserDebugRecorder();
assert.equal(browser.markIssue({}, 'Before starting'), false);
assert.match(browser.status(), /Start a game/);
browser.start({ mode: 'local', match: 'A' });
const metadataHandlers = new Map<string, (value: unknown) => void>();
browser.attachRoom({ onMessage: (name: string, handler: (value: unknown) => void) => metadataHandlers.set(name, handler), send() {} });
metadataHandlers.get('debug-meta')!({ recordingId: 'server-A', revision: 3, event: 8, elapsedMs: 1500, password: 'never copy' });
browser.state({ turn: 1, log: [] });
browser.attachRoom(null);
for (let i = 0; i < 200; i++) browser.event('runtime.error', { message: 'Repeated fault', stack: 'same-stack' });
for (let i = 0; i < 100; i++) browser.event('client.handled-error', { message: 'Failed model', error: 'same error' });
longTaskCallback!({ getEntries: () => [{ duration: 75 }, { duration: 100 }] });
longTaskCallback!({ getEntries: () => [{ duration: 80 }] });
browser.frame(100); browser.frame(116);
(document as any).hidden = true;
listeners.get('visibilitychange')!.forEach((listener) => listener());
(document as any).hidden = false;
listeners.get('visibilitychange')!.forEach((listener) => listener());
browser.frame(10_000); browser.frame(10_016);
browser.sample(() => ({ calls: 10, triangles: 20, animations: [] }), true);
await browser.exportDump({ turn: 1 });
const offlineDump = lines(await downloads.at(-1)!.text());
assert.ok(!offlineDump.some((event) => event.k === 'performance.frame-gap'), 'Hidden-tab duration must not look like a gameplay stall');
assert.equal(offlineDump.find(event => event.k === 'performance.frames').d.p95Ms, 16, 'Ignore hidden-tab intervals in percentiles');
assert.equal(offlineDump.at(-1).incomplete, false);
assert.equal(offlineDump.filter((event) => event.k === 'runtime.error').length, 1);
assert.equal(offlineDump.find((event) => event.k === 'runtime.error-repeats').d.count, 199);
assert.equal(offlineDump.filter((event) => event.k === 'client.handled-error').length, 1);
assert.equal(offlineDump.find((event) => event.k === 'runtime.error-repeats' && event.d.kind === 'client.handled-error').d.count, 99);
assert.equal(offlineDump.filter((event) => event.k === 'performance.long-tasks').length, 1);
assert.equal(offlineDump.find((event) => event.k === 'performance.long-tasks').d.count, 3);
assert.equal(offlineDump.find((event) => event.k === 'state').d.context.server.revision, 3);
assert.ok(!JSON.stringify(offlineDump).includes('never copy'));
await (browser as any).persistence;
const idA = (browser as any).session;
assert.ok([...chunks.values()].some((chunk) => chunk.session === idA));

browser.toggleRecording();
const count = (browser as any).recorder.snapshot().events;
browser.event('test.paused'); browser.state({ turn: 2 }); browser.frame(20_000);
let sampled = false;
browser.sample(() => { sampled = true; return {}; });
assert.equal(sampled, false);
assert.equal((browser as any).recorder.snapshot().events, count);
assert.equal(browser.markIssue({ turn: 2 }, 'Paused issue'), true);
assert.ok((browser as any).recorder.exportLines().includes('"recordingPaused":true'), 'Explicit issue marker must work while paused');
assert.match(browser.status(), /Issue marker saved/);
assert.equal(lines((browser as any).recorder.exportLines()).find((event) => event.k === 'issue').d.comment, 'Paused issue');
assert.equal(browser.markIssue({ turn: 2 }, 'x'.repeat(2100)), true);
assert.equal(lines((browser as any).recorder.exportLines()).filter((event) => event.k === 'issue').at(-1).d.comment.length, 2000);
browser.toggleRecording(); browser.state({ turn: 2 });
await browser.exportDump({ turn: 2 });
assert.equal(lines(await downloads.at(-1)!.text()).at(-1).incomplete, true, 'Paused interval must be explicitly incomplete');

const roomHandlers = new Map<string, (value: unknown) => void>();
browser.attachRoom({ onMessage: (name: string, handler: (value: unknown) => void) => roomHandlers.set(name, handler), send() {} });
await browser.exportDump({ turn: 2 });
const timeoutDump = lines(await downloads.at(-1)!.text());
assert.equal(timeoutDump[0].server.status, 'timeout');
assert.ok(timeoutDump.some((event) => event.k === 'state'), 'Missing server must still download local history');
browser.attachRoom(null);

browser.event('test.last-A');
(browser as any).flush();
browser.start({ mode: 'local', match: 'B' });
browser.event('test.first-B');
(browser as any).flush();
await (browser as any).persistence;
const idB = (browser as any).session;
assert.notEqual(idA, idB);
const aText = [...chunks.values()].filter((chunk) => chunk.session === idA).map((chunk) => chunk.text).join('');
const bText = [...chunks.values()].filter((chunk) => chunk.session === idB).map((chunk) => chunk.text).join('');
assert.ok(aText.includes('test.last-A') && !aText.includes('test.first-B'));
assert.ok(bText.includes('test.first-B') && !bText.includes('test.last-A'), 'Queued writes must retain original match ID');
await browser.exportPrevious();
assert.ok((await downloads.at(-1)!.text()).includes('test.last-A'));

tabStorage.delete('gridfall.debug.tab');
const otherTab = new BrowserDebugRecorder();
otherTab.start({ match: 'other-tab' }); otherTab.event('test.other-tab'); (otherTab as any).flush();
await (otherTab as any).persistence;
assert.ok(sessions.has(idB), 'Another tab must not prune a live recording');
assert.ok([...chunks.values()].some((chunk) => chunk.session === idB));
const oldMetaHandler = roomHandlers.get('debug-meta')!;
browser.start({ match: 'C' }); oldMetaHandler({ recordingId: 'stale', revision: 99, event: 100, elapsedMs: 1 });
assert.equal((browser as any).serverMeta, undefined, 'New match must detach old room metadata');
await (browser as any).persistence;

// Bot history follows controller roles, persists multiple games and excludes ordinary Hotseat/online.
const actualFetch = globalThis.fetch;
const uploads: any[] = [];
globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
  const batch = JSON.parse(init.body as string); uploads.push(batch);
  return { ok: true, json: async () => ({ through: batch.through }) };
}) as typeof fetch;
const botHistory = new BrowserDebugRecorder();
const participants = [{ playerId: 'P1', character: 'shinobi', controller: 'human' }, { playerId: 'P2', character: 'future-bot', controller: 'bot' }];
for (let i = 0; i < 5; i++) {
  botHistory.start({ mode: 'hotseat', botMatch: { players: participants } });
  botHistory.state({ phase: 'active', turn: 1 });
  botHistory.state({ phase: 'finished', turn: 2, winner: 'P2' });
  await (botHistory as any).botWriter.flush(); await (botHistory as any).persistence;
}
assert.equal(new Set(uploads.map(batch => batch.id)).size, 5);
assert.ok(uploads.every(batch => batch.history.status === 'completed'));
assert.ok([...sessions.values()].filter(entry => entry.botHistory?.status === 'completed').length >= 3, 'Recovery must retain at least three bot games');
const recoveredBotHistory = new BrowserDebugRecorder();
await (recoveredBotHistory as any).persistence;
assert.equal(new Set(uploads.filter(batch => batch.after === 0).map(batch => batch.id)).size, 5, 'Reload recovers the retained bot games using their original IDs');
const countUploads = uploads.length;
botHistory.start({ mode: 'hotseat' }); botHistory.state({ phase: 'finished' });
await (botHistory as any).persistence;
botHistory.start({ mode: 'online', botMatch: { players: participants } }); botHistory.state({ phase: 'finished' });
await (botHistory as any).persistence;
assert.equal(uploads.length, countUploads, 'Non-bot/online games must not enter bot history');
globalThis.fetch = actualFetch;

// Actual clock changes, plateaus and deliberate pauses with Three.js actions.
// The project uses rAF timestamps for frame intervals, independent of CPU work.
const diagnostics = new BrowserDebugRecorder();
async function exportEvents() {
  await diagnostics.exportDump({});
  return lines(await downloads.at(-1)!.text());
}
const stage = { worldMs: .2, charactersMs: .7, renderMs: 2, calls: 51, triangles: 100, programs: 12, pendingDamage: 1 };
const mixer = new THREE.AnimationMixer(new THREE.Object3D());
const action = mixer.clipAction(new THREE.AnimationClip('TestCast', 12, [])).setLoop(THREE.LoopOnce, 1).play();
let observations = 0, hold = false, waitDeadline: number | undefined;
function visual(trace: VisualTraceWriter, now: number) {
  observations++;
  trace.clip('P1', 'mage', 'TestCast', mixer, action, 'windup', hold);
  if (waitDeadline !== undefined) trace.wait('P1', 'release', waitDeadline - now, 'waiting for projectile', 'attack-3');
}
diagnostics.start({ match: 'stable' });
for (const hz of [30, 60, 120, 144]) {
  diagnostics.skipFrame();
  for (let frame = 0; frame <= hz; frame++) {
    mixer.update(1 / hz);
    diagnostics.frame(frame * 1000 / hz, 3, stage, visual);
  }
}
assert.ok(observations <= 20, 'Detailed animation inspection is bounded by elapsed time');
assert.equal((diagnostics as any).recorder.snapshot().events, 0, 'Ordinary frames never emit event lines');
const stable = await exportEvents();
const stableSummary = stable.find(e => e.k === 'performance.frames').d;
assert.equal(stableSummary.count, 354);
assert.equal(stableSummary.overMs[33], 30);
assert.equal(stableSummary.p50Ms, 8.33);
assert.equal(stableSummary.p99Ms, 33.33);
assert.ok(!stable.some(e => e.k === 'performance.trace-anomaly'));

diagnostics.start({ match: 'irregular' });
let time = 0;
diagnostics.frame(time);
const durations = [10, 33, 34, 50, 51, 100, 101, 250, 251, 500, 501, 2000];
for (const duration of durations) {
  stage.charactersMs = duration === 100 ? 83 : 2;
  diagnostics.frame(time += duration, stage.charactersMs + 3, stage, visual);
}
diagnostics.skipFrame();
diagnostics.frame(time += 300_000, 2, stage, visual);
diagnostics.frame(time += 16, 2, stage, visual);
const irregular = await exportEvents();
const gaps = irregular.find(e => e.k === 'performance.frame-gap').d;
assert.equal(gaps.count, 13);
assert.equal(gaps.maxMs, 2000);
assert.equal(gaps.p50Ms, 100);
assert.equal(gaps.p95Ms, 2000);
assert.deepEqual(gaps.overMs, { 33: 10, 50: 8, 100: 6, 250: 4, 500: 2 }, 'Counts strictly exceed the threshold');
assert.deepEqual(gaps.gapsMs, [250, 251, 500, 501, 2000], 'Retain the legacy inclusive 250ms threshold');
assert.equal(gaps.stageMaxMs.charactersMs, 83);
assert.ok(gaps.recorder.traceBytes > 0);
const gapHistory = irregular.find(e => e.k === 'performance.trace-anomaly').d;
assert.equal(gapHistory.reason, 'frame-gap');
assert.equal(gapHistory.windows.at(-1).stageMs[gapHistory.columns.stageMs.indexOf('charactersMs')], 83);
assert.equal(gapHistory.windows.at(-1).counters[gapHistory.columns.counters.indexOf('programs')], 12);
assert.equal(irregular.filter(e => e.k === 'performance.trace-anomaly').length, 1, 'Suppress back-to-back gap traces');

const expectedFlags = new Map([
  ['intentional-pause', 'paused'], ['expected-hold', 'hold'], ['loop-alias', 'running'],
  ['stopped', 'stopped'], ['disabled', 'disabled'], ['zero-mixer', 'zero-scale'], ['zero-action', 'zero-scale'],
]);
for (const reason of ['mixer-stationary', 'clip-stationary', 'wait-overdue', ...expectedFlags.keys()]) {
  diagnostics.start({ match: reason });
  mixer.timeScale = reason === 'zero-mixer' ? 0 : 1;
  action.reset().setLoop(reason === 'loop-alias' ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
    .setEffectiveTimeScale(reason === 'zero-action' ? 0 : 1).play();
  if (reason === 'stopped') action.stop();
  if (reason === 'disabled') action.enabled = false;
  waitDeadline = reason === 'wait-overdue' ? 1000 : undefined;
  hold = reason === 'expected-hold';
  for (let frame = 0; frame < 480; frame++) {
    if (reason === 'intentional-pause') action.paused = true;
    if (reason !== 'mixer-stationary') mixer.update(1 / 60);
    if (reason === 'clip-stationary' || reason === 'loop-alias' || hold) action.time = .5;
    diagnostics.frame(frame * 1000 / 60, 4, stage, visual);
  }
  const events = await exportEvents();
  const alerts = events.filter(e => e.k === 'performance.trace-anomaly');
  if (expectedFlags.has(reason)) {
    assert.equal(alerts.length, 0, reason);
    const trace = events.find(e => e.k === 'performance.trace').d;
    assert.equal(trace.windows.at(-1).clips[0][trace.columns.clips.indexOf('flags')], expectedFlags.get(reason), reason);
    continue;
  }
  assert.equal(alerts.length, 1, 'A persistent stall emits one automatic trace');
  assert.equal(alerts[0].d.reason, reason);
  assert.ok(events[0].index.some((entry: any) => entry.n === alerts[0].n));
  const latest = alerts[0].d.windows.at(-1);
  assert.deepEqual(latest.clips[0].slice(0, 4), ['P1', 'mage', 'TestCast', 'windup']);
  if (reason === 'wait-overdue') assert.deepEqual(latest.waits[0].slice(0, 3), ['P1', 'release', 'attack-3']);
  else assert.ok(latest.clips[0].at(-1) >= 1000);
  const manual = events.find(e => e.k === 'performance.trace').d;
  assert.equal(manual.windows.length, 16, 'Manual export keeps the bounded tail');
  assert.ok(manual.windows[0].agoMs >= 3750 && manual.windows[0].agoMs < 5000);
}

diagnostics.start({ match: 'card-comparisons' });
const base = performance.now();
diagnostics.frame(base);
diagnostics.cardVisual('P1', 'mage', 'test-cast', 'first');
for (let f = 1; f <= 140; f++) diagnostics.frame(base + 16 * f, 2);
diagnostics.cardVisual('P1', 'mage', 'test-cast', 'repeat');
diagnostics.cardVisual('P2', 'mage', 'other', 'overlap');
diagnostics.skipFrame();
diagnostics.frame(base + 400_000, 1, stage, () => { throw new Error('Bad sampler'); });
diagnostics.frame(base + 400_016);
assert.equal(diagnostics.markIssue({}, 'Check this trace'), true);
const cards = await exportEvents();
const launches = cards.filter(e => e.k === 'animation.card-start');
assert.deepEqual(launches.map(e => e.d.play), [1, 2, 1]);
const timings = cards.filter(e => e.k === 'performance.card');
assert.equal(timings[0].d.startEvent, launches[0].n);
assert.ok(timings[0].d.observedMs >= 2000 && !timings[0].d.incomplete && !timings[0].d.overlapping);
assert.equal(timings[0].d.p99Ms, 16);
assert.equal(timings.length, 3);
assert.ok(timings.slice(1).every(e => e.d.overlapping && e.d.incomplete === 'frame-loop-inactive'));
assert.equal(cards.find(e => e.k === 'performance.frames').d.recorder.traceFailures, 1, 'Sampler faults are observable and isolated');
assert.equal(cards.filter(e => e.k === 'performance.trace').length, 1, 'Issue and export reuse the same observation');
assert.equal(cards.find(e => e.k === 'performance.trace').d.reason, 'issue');

diagnostics.start({ match: 'assets' });
const resource = (name: string, duration: number, startTime = performance.now()) =>
  ({ name, duration, transferSize: 100, entryType: 'resource', startTime });
longTaskCallback!({ getEntries: () => [
  resource('https://local.test/assets/shield.glb?token=do-not-copy', 150),
  resource('https://local.test/assets/arm.png', 220), resource('https://local.test/head.webp', 30),
  resource('https://local.test/flash.ktx2', 70), resource('https://local.test/api/do-not-copy', 500),
  resource('https://remote.test/do-not-copy.glb', 900), resource('https://local.test/do-not-copy.glb', 1000, 0),
] });
const assets = await exportEvents();
const loads = assets.find(e => e.k === 'performance.resources').d;
assert.equal(loads.count, 4);
assert.equal(loads.transferBytes, 400);
assert.deepEqual(loads.slowest.map((r: any) => r.asset), ['arm.png', 'shield.glb', 'flash.ktx2']);
assert.ok(!JSON.stringify(assets).includes('do-not-copy'));

const profiler = new FrameWorkProfiler();
const slots = new Set();
for (let i = 0; i < 20_000; i++) slots.add(profiler.record(1, i === 0 ? 7 : 2, 3, i === 0 ? 6 : 3));
assert.equal(slots.size, 600, 'Timing slots are reused after wraparound');
assert.deepEqual(profiler.snapshot().lastGrowth, { programs: 6, added: 3, renderMs: 7 });

diagnostics.start({ match: 'delayed-summary' });
for (let frame = 0; frame <= 10_000; frame++) diagnostics.frame(frame === 0 ? 0 : 510 + frame * 10, 2, stage, trace => {
  for (let i = 0; i < 10; i++) trace.clip('P' + i, 'mage', 'TestCast', mixer, action, 'hold', true);
  for (let i = 0; i < 20; i++) trace.wait('P1', 'impact', 120, 'hit', i);
});
const delayed = await exportEvents();
const delayedSummary = delayed.find(e => e.k === 'performance.frame-gap').d;
assert.equal(delayedSummary.count, 10_000);
assert.equal(delayedSummary.percentileCount, 2048);
assert.equal(delayedSummary.p99Ms, 10);
assert.equal(delayedSummary.overMs[500], 1, 'Keep threshold counts after the quantile window wraps');
const lastPoint = delayed.find(e => e.k === 'performance.trace').d.windows.at(-1);
assert.equal(lastPoint.omitted, 10);
assert.equal(lastPoint.clips.length, 8);
assert.equal(lastPoint.waits.length, 12);

diagnostics.start({ match: 'trace-reset' });
diagnostics.frame(0);
diagnostics.frame(1000);
diagnostics.start({ match: 'fresh' });
diagnostics.frame(20_000);
diagnostics.frame(20_017);
const fresh = await exportEvents();
assert.ok(!fresh.some(e => e.k === 'performance.trace-anomaly'), 'Deferred traces cannot cross recordings');
assert.equal(fresh.find(e => e.k === 'performance.frames').d.maxMs, 17);

// Exercise the actual panel buttons and form with DOM fakes, including cancellation and failure.
const elements: any[] = [];
(document as any).createElement = (tag: string) => {
  const handlers = new Map<string, (event: any) => void>();
  const element: any = { tag, style: {}, hidden: false, value: '', children: [],
    setAttribute() {}, append(...children: any[]) { this.children.push(...children); },
    addEventListener(name: string, handler: (event: any) => void) { handlers.set(name, handler); },
    focus() { this.focused = true; },
    fire(name: string) { handlers.get(name)?.({ preventDefault() {} }); },
  };
  elements.push(element); return element;
};
(document as any).body = { append() {} };
const comments: string[] = [];
let canSave = true;
createDeveloperPanel(() => [], { exportDump() {}, toggleRecording() {}, status: () => 'Marker result',
  markIssue: (comment) => { comments.push(comment); return canSave; } });
const button = (label: string) => elements.find((entry) => entry.textContent === label);
const form = elements.find((entry) => entry.tag === 'form');
const textarea = elements.find((entry) => entry.tag === 'textarea');
button('Mark issue').fire('click');
assert.equal(form.hidden, false);
assert.equal(textarea.focused, true);
textarea.value = 'Rendering froze';
button('Cancel').fire('click');
assert.equal(form.hidden, true);
assert.deepEqual(comments, []);
button('Mark issue').fire('click'); form.fire('submit');
assert.deepEqual(comments, ['Rendering froze']);
assert.equal(form.hidden, true);
assert.equal(textarea.value, '');
button('Mark issue').fire('click'); form.fire('submit');
assert.equal(comments.at(-1), '', 'Comments are optional');
canSave = false;
button('Mark issue').fire('click'); textarea.value = 'Keep on failure'; form.fire('submit');
assert.equal(form.hidden, false);
assert.equal(textarea.value, 'Keep on failure');

console.log('Debug client checks passed for lifecycle, persistence, exports, frame timing, Three.js clocks, waits, card comparisons, resources and bounded trace history.');
