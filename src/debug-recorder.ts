import type { Room } from '@colyseus/sdk';
import { listen, send } from './network/messages.ts';
import { DebugRecorder, projectDebugState, diffDebugValues, type DebugValue } from '../shared/debug-recording.ts';
import { buildDebugBundle, type IndexEntry, type ServerResult } from '../shared/debug-bundle.ts';
import { botParticipants, retainedBotGames, type BotGameHistory } from '../shared/bot-game-history.ts';
import { BotHistoryWriter, uploadBotHistory } from './bot-game-history.ts';
import { FrameTrace, FrameWindow, type DebugFrameMetrics, type VisualTraceProvider } from './frame-diagnostics.ts';
export type { DebugFrameMetrics, VisualTraceWriter } from './frame-diagnostics.ts';
export { buildDebugBundle, DEBUG_DUMP_LIMIT_BYTES } from '../shared/debug-bundle.ts';
const CLIENT_BYTES = 2 * 1024 * 1024;
const SERVER_BYTES = 2 * 1024 * 1024;
const byteSize = (text: string) => new TextEncoder().encode(text).length;

/** Strict bounds prevent an export response allocating arbitrary client memory. */
export class DebugChunkCollector {
  private chunks = new Map<number, string>();
  private total = 0;
  private bytes = 0;
  accept(value: unknown): string | undefined {
    if (!value || typeof value !== 'object') throw new Error('Invalid diagnostic chunk');
    const { index, total, text } = value as { index: number; total: number; text: string };
    if (!Number.isInteger(total) || total < 1 || total > 512 || !Number.isInteger(index) || index < 0 || index >= total ||
      typeof text !== 'string' || text.length > 48 * 1024 || (this.total && total !== this.total)) throw new Error('Invalid diagnostic chunk bounds');
    this.total = total;
    if (this.chunks.has(index)) {
      if (this.chunks.get(index) !== text) throw new Error('Conflicting diagnostic chunk');
      return undefined;
    }
    this.bytes += byteSize(text);
    if (this.bytes > SERVER_BYTES) throw new Error('Server diagnostics exceed size limit');
    this.chunks.set(index, text);
    if (this.chunks.size !== total) return undefined;
    return Array.from({ length: total }, (_, i) => this.chunks.get(i)!).join('');
  }
}

type SavedSession = { id: string; tabId: string; startedAt: number; header: string; summary: ReturnType<DebugRecorder['snapshot']> & { intentionalGaps?: number; paused?: boolean }; chunks: number; botHistory?: BotGameHistory };
type SavedChunk = { session: string; number: number; text: string };
type CardWindow = {
  startEvent: number; start: number; frames: FrameWindow; overlapping: boolean; endedAt?: number; incomplete?: string;
};
type ResourceSample = { asset: string; startMs: number; durationMs: number; transferBytes: number };
function request<T>(value: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { value.onsuccess = () => resolve(value.result); value.onerror = () => reject(value.error); });
}
function completed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onerror = transaction.onabort = () => reject(transaction.error); });
}
function openStorage(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('gridfall-debug-recordings', 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('sessions', { keyPath: 'id' });
      opening.result.createObjectStore('chunks', { keyPath: ['session', 'number'] }).createIndex('session', 'session');
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(new Error('Diagnostic storage blocked'));
  });
}
function download(text: string, suffix: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-ndjson' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `gridfall-debug-${suffix}-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
const shortError = (error: unknown) => String(error instanceof Error ? error.message : error).slice(0, 2000)
  .replace(/(https?:\/\/[^\s?#]+)[?#][^\s)]*/g, '$1[parameters removed]');

export class BrowserDebugRecorder {
  private recorder = new DebugRecorder({ maxBytes: CLIENT_BYTES, source: 'client' });
  private started = false;
  private isPaused = false;
  private persistenceStarted = false;
  private persistenceAllowed = true;
  private tabId = '';
  private session = '';
  private sequence = 0;
  private chunkNumber = 0;
  private previous: SavedSession | undefined;
  private storage: Promise<IDBDatabase> | undefined;
  private persistence = Promise.resolve();
  private storageStatus = 'starting';
  private botWriter: BotHistoryWriter | undefined;
  private botRetries: BotHistoryWriter[] = [];
  private lastFrame: number | undefined;
  private frames = new FrameWindow();
  private trace = new FrameTrace();
  private pendingTraces: Array<() => void> = [];
  private traceBytes = 0;
  private cardPlays = new Map<string, number>();
  private cards: CardWindow[] = [];
  private completedCards: CardWindow[] = [];
  private omittedCards = 0;
  private epoch = 0;
  private observerSince = 0;
  private recorderMs = 0;
  private maxStateMs = 0;
  private maxSampleMs = 0;
  private resources: { count: number; transferBytes: number; slowest: ResourceSample[] } = { count: 0, transferBytes: 0, slowest: [] };
  private lastSample = -Infinity;
  private previousSample: DebugValue | undefined;
  private sampleAnomalous = false;
  private pauseCount = 0;
  private index: IndexEntry[] = [];
  private indexOmitted = 0;
  private room: Room | null = null;
  private roomSubscriptions: (() => void)[] = [];
  private pending: { id: string; collector: DebugChunkCollector; finish: (result: ServerResult) => void } | undefined;
  private exporting = false;
  private exportStatus = '';
  private ping: { id: number; start: number } | undefined;
  private pingId = 0;
  private timerTicks = 0;
  private serverMeta: { recordingId: string; revision: number; event: number; elapsedMs: number } | undefined;
  private repeatedErrors = new Map<string, { kind: string; original: number; repeats: number; firstAt: number; lastAt: number }>();
  private longTasks = { count: 0, totalMs: 0, maxMs: 0 };

  constructor() {
    if (typeof window === 'undefined') return;
    try {
      const saved = sessionStorage.getItem('gridfall.debug.tab');
      this.tabId = saved && /^[a-z0-9-]{1,128}$/i.test(saved) ? saved : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem('gridfall.debug.tab', this.tabId);
    } catch { this.persistenceAllowed = false; this.storageStatus = 'unavailable: tab session storage disabled'; }
    if (this.persistenceAllowed) this.storage = openStorage();
    if (this.storage) {
    this.persistence = this.persistence.then(async () => {
      const db = await this.storage!;
      const transaction = db.transaction('sessions', 'readonly');
      const sessions = await request<SavedSession[]>(transaction.objectStore('sessions').getAll());
      if (!this.session) this.previous = sessions.filter((entry) => entry.tabId === this.tabId).sort((a, b) => b.startedAt - a.startedAt)[0];
      this.storageStatus = 'available (saved every 5s)';
      // Recovery uses the same persisted chunks, including completed games not yet
      // acknowledged by the local archive before a reload or connection failure.
      for (const saved of sessions.filter(entry => entry.botHistory)) {
        const read = db.transaction('chunks', 'readonly');
        const chunks = await request<SavedChunk[]>(read.objectStore('chunks').index('session').getAll(IDBKeyRange.only(saved.id)));
        void uploadBotHistory({ id: saved.id, header: saved.header, summary: { ...saved.summary,
          ...(saved.botHistory!.status === 'playing' ? { incomplete: true, recovery: true } : {}) },
          lines: chunks.sort((a, b) => a.number - b.number).flatMap(chunk => chunk.text.trim().split('\n').filter(Boolean)),
          after: 0, through: saved.summary.lastSequence, history: saved.botHistory! }).catch(() => {});
      }
    }).catch((error) => { this.storageStatus = `unavailable: ${shortError(error)}`; });
    }
    window.addEventListener('error', (event) => this.event('runtime.error', { message: shortError(event.message),
      file: shortError(event.filename), line: event.lineno, column: event.colno, stack: shortError(event.error?.stack ?? '') }));
    window.addEventListener('unhandledrejection', (event) => this.event('runtime.rejection', { error: shortError(event.reason) }));
    window.addEventListener('online', () => this.event('network.online'));
    window.addEventListener('offline', () => this.event('network.offline'));
    document.addEventListener('visibilitychange', () => {
      this.skipFrame();
      this.event('page.visibility', { hidden: document.hidden });
      this.drainTraces();
      this.flush();
    });
    window.addEventListener('pagehide', () => { this.summarizeDiagnostics(); this.flush(); });
    document.addEventListener('webglcontextlost', () => this.event('render.context-lost'), true);
    document.addEventListener('webglcontextrestored', () => this.event('render.context-restored'), true);
    try {
      const entryTypes = typeof PerformanceObserver === 'undefined' ? [] :
        PerformanceObserver.supportedEntryTypes.filter(type => type === 'longtask' || type === 'resource');
      if (entryTypes.length) {
        const observer = new PerformanceObserver((list) => {
          if (!this.recordingEnabled) return;
          for (const entry of list.getEntries()) {
            if (entry.startTime < this.observerSince) continue;
            if (entry.entryType === 'resource') {
              this.observeResource(entry as PerformanceResourceTiming);
              continue;
            }
            this.longTasks.count++; this.longTasks.totalMs += entry.duration;
            this.longTasks.maxMs = Math.max(this.longTasks.maxMs, entry.duration);
          }
        });
        observer.observe({ entryTypes });
      }
    } catch { /* Unsupported diagnostics must not affect gameplay. */ }
    setInterval(() => { if (!this.recordingEnabled) return; this.summarizeDiagnostics(); this.flush(); this.timerTicks++; if (this.timerTicks % 2 === 0) this.sendPing(); }, 5000);
  }

  start(metadata: unknown): void {
    this.finishCardWindows('new-recording');
    this.finishBotGame('abandoned');
    this.summarizeDiagnostics(); this.flush(true); this.attachRoom(null);
    this.recorder = new DebugRecorder({ maxBytes: CLIENT_BYTES, source: 'client' });
    this.recorder.reset({ game: metadata, client: { userAgent: navigator.userAgent, language: navigator.language,
      hardwareConcurrency: navigator.hardwareConcurrency, devicePixelRatio: window.devicePixelRatio,
      viewport: [window.innerWidth, window.innerHeight], online: navigator.onLine, hidden: document.hidden } });
    this.started = true;
    this.epoch = this.observerSince = performance.now();
    this.session = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    this.sequence = this.chunkNumber = this.indexOmitted = 0;
    this.index = []; this.lastFrame = undefined; this.lastSample = -Infinity; this.previousSample = undefined;
    this.pauseCount = this.isPaused ? 1 : 0;
    this.sampleAnomalous = false;
    this.repeatedErrors.clear(); this.longTasks = { count: 0, totalMs: 0, maxMs: 0 };
    this.frames.reset(); this.trace = new FrameTrace(); this.pendingTraces.length = 0;
    this.cardPlays.clear(); this.completedCards.length = 0;
    this.traceBytes = this.omittedCards = this.recorderMs = this.maxStateMs = this.maxSampleMs = 0;
    this.resources = { count: 0, transferBytes: 0, slowest: [] };
    this.persistenceStarted = false;
    const participants = botParticipants(metadata);
    this.botWriter = participants ? new BotHistoryWriter(this.recorder, this.session, participants) : undefined;
    if (this.botWriter) {
      this.botRetries.push(this.botWriter);
      const keep = new Set(retainedBotGames(this.botRetries.map(writer => writer.history)).map(game => game.id));
      this.botRetries = this.botRetries.filter(writer => keep.has(writer.history.id));
    }
    if (!this.isPaused || this.botWriter) this.beginPersistence();
  }
  private record(kind: string, data?: unknown, telemetry = false, force = false): number | undefined {
    if (!this.started || (!force && !this.recordingEnabled)) return;
    try {
      const before = this.recorder.eventCount;
      const n = this.recorder.record(kind, data, telemetry ? 'telemetry' : 'critical');
      if (this.recorder.eventCount === before) return;
      if (/issue|error|reject|context-lost|frame-gap|anomaly|network\.(drop|reconnect|leave|left|offline|connect-fail)/.test(kind)) {
        if (this.index.length < 256) this.index.push({ source: 'client', n, k: kind, t: this.recorder.elapsedMs });
        else this.indexOmitted++;
      }
      return n;
    } catch { this.exportStatus = 'Diagnostic event failed'; }
  }
  event(kind: string, data?: unknown): void {
    if (!this.recordingEnabled) return;
    if (!/^(runtime\.(error|rejection)|client\.handled-error|asset[.-].*error)$/.test(kind)) { this.record(kind, data); return; }
    try {
      const fingerprint = `${kind}:${JSON.stringify(projectDebugState(data)).slice(0, 8192)}`;
      const repeated = this.repeatedErrors.get(fingerprint), time = Date.now();
      if (repeated) { repeated.repeats++; repeated.lastAt = time; return; }
      if (this.repeatedErrors.size >= 32) this.summarizeRepeatedErrors(true);
      const original = this.record(kind, data);
      if (original !== undefined) this.repeatedErrors.set(fingerprint, { kind, original, repeats: 0, firstAt: time, lastAt: time });
    } catch { this.exportStatus = 'Error diagnostics failed'; }
  }
  state(state: unknown): void {
    if (this.recordingEnabled) try {
      const start = performance.now();
      this.recorder.state(state, this.serverMeta ? { server: this.serverMeta } : undefined);
      this.maxStateMs = Math.max(this.maxStateMs, performance.now() - start);
    }
    catch { this.exportStatus = 'State diagnostics failed'; }
    if (this.botWriter && (state as { phase?: string } | null)?.phase === 'finished') this.finishBotGame('completed');
  }
  finishBotGame(status: 'completed' | 'abandoned'): void {
    if (!this.botWriter || this.botWriter.history.status === 'completed') return;
    this.botWriter.finish(status);
    this.flush(true);
  }
  get paused(): boolean { return this.isPaused; }
  get recordingEnabled(): boolean { return this.started && !this.isPaused; }
  toggleRecording(): void {
    if (!this.isPaused) {
      this.finishCardWindows('paused');
      this.summarizeDiagnostics(); this.record('recording.paused', { scope: 'client', gap: 'Client events are unavailable until resumed; shared server history continues.' });
      this.pauseCount++; this.flush(); this.isPaused = true;
    } else {
      this.isPaused = false;
      this.observerSince = performance.now();
      if (this.started && !this.persistenceStarted) this.beginPersistence();
      this.record('recording.resumed', { scope: 'client', gap: true });
    }
    this.skipFrame(); this.lastSample = -Infinity; this.previousSample = undefined;
    this.sampleAnomalous = false;
  }
  /** Break the timing baseline across loading, lobby, replay UI and tab suspension. */
  skipFrame(): void {
    if (this.lastFrame === undefined && this.cards.length === 0) return;
    this.finishCardWindows('frame-loop-inactive');
    this.lastFrame = undefined;
    this.trace.clear();
  }
  frame(time: number, workMs = 0, metrics?: DebugFrameMetrics, provider?: VisualTraceProvider): void {
    if (!this.recordingEnabled || document.hidden || this.recorder.telemetryFull) { this.skipFrame(); return; }
    const duration = this.lastFrame === undefined ? 0 : time - this.lastFrame;
    if (this.lastFrame !== undefined) {
      this.frames.add(duration, workMs, metrics);
      for (let i = this.cards.length - 1; i >= 0; i--) {
        const card = this.cards[i];
        card.frames.add(duration, workMs, metrics);
        if (time - card.start >= 2000) {
          card.endedAt = time;
          this.completedCards.push(card);
          this.cards.splice(i, 1);
        }
      }
    }
    this.lastFrame = time;
    const signal = this.trace.observe(time, duration, workMs, metrics, provider);
    if (signal) this.captureTrace(signal, true);
  }
  cardVisual(playerId: string, character: string, cardId: string, visualId?: string): void {
    if (!this.recordingEnabled || document.hidden || this.recorder.telemetryFull) return;
    const key = character + '/' + cardId;
    if ((!this.cardPlays.has(key) && this.cardPlays.size >= 256) || this.cards.length + this.completedCards.length >= 12) {
      this.omittedCards++;
      return;
    }
    const play = (this.cardPlays.get(key) ?? 0) + 1;
    this.cardPlays.set(key, play);
    const start = performance.now();
    const startEvent = this.record('animation.card-start', { playerId, character, cardId, visualId, play }, true);
    if (startEvent === undefined) return;
    for (const card of this.cards) card.overlapping = true;
    this.cards.push({ startEvent, start, frames: new FrameWindow(512), overlapping: !!this.cards.length });
  }
  private finishCardWindows(reason: string) {
    for (const card of this.cards) {
      card.incomplete = reason;
      card.endedAt = this.lastFrame;
      this.completedCards.push(card);
    }
    this.cards.length = 0;
  }
  private captureTrace(reason: string, automatic = false) {
    if (!this.recordingEnabled) return;
    if (this.pendingTraces.length >= 2 || automatic && this.traceBytes >= 128 * 1024) { this.trace.suppressed++; return; }
    const capture = this.trace.capture(reason, this.epoch);
    if (!capture) return;
    const afterEvent = this.recorder.snapshot().lastSequence;
    const observedMs = Math.round(performance.now() - this.epoch);
    const emit = () => {
      const before = this.recorder.snapshot().bytes;
      this.record(automatic ? 'performance.trace-anomaly' : 'performance.trace', { observedMs, afterEvent, ...capture() }, true);
      this.traceBytes += this.recorder.snapshot().bytes - before;
    };
    // No JSON encoding, state capture or synchronous storage in the render loop.
    if (automatic) {
      if (!this.pendingTraces.length) setTimeout(() => this.drainTraces(), 0);
      this.pendingTraces.push(emit);
    } else emit();
  }
  private drainTraces() {
    for (const emit of this.pendingTraces) emit();
    this.pendingTraces.length = 0;
  }
  private observeResource(entry: PerformanceResourceTiming) {
    // Same-origin asset basenames only, never paths, parameters or API requests.
    if (!entry.name.startsWith(window.location.origin + '/')) return;
    const path = entry.name.split(/[?#]/, 1)[0];
    if (!/\.(glb|gltf|bin|webp|jpg|jpeg|png|ktx2|avif)$/i.test(path)) return;
    const resource = this.resources;
    resource.count++;
    resource.transferBytes += entry.transferSize;
    if (resource.slowest.length === 3 && entry.duration < resource.slowest[2].durationMs) return;
    resource.slowest.push({ asset: path.slice(path.lastIndexOf('/') + 1).slice(0, 96),
      startMs: Math.round(entry.startTime - this.epoch), durationMs: Math.round(entry.duration), transferBytes: entry.transferSize });
    resource.slowest.sort((a, b) => b.durationMs - a.durationMs);
    if (resource.slowest.length > 3) resource.slowest.pop();
  }
  private summarizeFrames() {
    for (const card of this.completedCards) {
      this.record('performance.card', { startEvent: card.startEvent, overlapping: card.overlapping, incomplete: card.incomplete,
        observedMs: Math.max(0, Math.round((card.endedAt ?? card.start) - card.start)), ...card.frames.summary() }, true);
    }
    this.completedCards.length = 0;
    if (!this.frames.count) return;
    const recorder = this.recorder.snapshot();
    const summary = { ...this.frames.summary(), hidden: document.hidden,
      recorder: { workMs: +(recorder.recordingMs - this.recorderMs).toFixed(2), maxStateMs: +this.maxStateMs.toFixed(2),
        maxSampleMs: +this.maxSampleMs.toFixed(2), maxTraceProviderMs: +this.trace.maxProviderMs.toFixed(2),
        traceBytes: this.traceBytes, traceFailures: this.trace.failures || undefined,
        tracesSuppressed: this.trace.suppressed || undefined, omittedCards: this.omittedCards || undefined } };
    this.record(this.frames.max >= 250 ? 'performance.frame-gap' : 'performance.frames', summary, true);
    this.frames.reset();
    this.recorderMs = recorder.recordingMs;
    this.maxStateMs = this.maxSampleMs = this.trace.maxProviderMs = 0;
  }
  private summarizeRepeatedErrors(clear = false) {
    for (const repeated of this.repeatedErrors.values()) {
      if (repeated.repeats) this.record('runtime.error-repeats', { kind: repeated.kind, originalEvent: repeated.original,
        count: repeated.repeats, firstAt: repeated.firstAt, lastAt: repeated.lastAt });
      repeated.repeats = 0;
    }
    if (clear) this.repeatedErrors.clear();
  }
  private summarizeDiagnostics() {
    if (!this.recordingEnabled) return;
    this.drainTraces();
    this.summarizeFrames(); this.summarizeRepeatedErrors();
    if (this.resources.count) {
      this.record('performance.resources', this.resources, true);
      this.resources = { count: 0, transferBytes: 0, slowest: [] };
    }
    if (this.longTasks.count) {
      this.record('performance.long-tasks', { count: this.longTasks.count,
        totalMs: Math.round(this.longTasks.totalMs), maxMs: Math.round(this.longTasks.maxMs) }, true);
      this.longTasks = { count: 0, totalMs: 0, maxMs: 0 };
    }
  }
  sample(provider: () => unknown, force = false): void {
    if (!this.started || (!force && !this.recordingEnabled)) return;
    const time = performance.now();
    if (!force && time - this.lastSample < 5000) return;
    this.lastSample = time;
    try {
      if (!force && this.recorder.telemetryFull) {
        this.record('performance.sample', undefined, true); return;
      }
      const begin = performance.now(), value = projectDebugState(provider());
      const sampleMs = Math.round((performance.now() - begin) * 100) / 100;
      if (force) this.recorder.record('diagnostic.sample', { value, sampleMs });
      else {
        const changes = this.previousSample === undefined ? undefined : diffDebugValues(this.previousSample, value);
        let remaining = 5000;
        const anomaly = (entry: DebugValue): boolean => {
          if (--remaining < 0 || !entry || typeof entry !== 'object') return false;
          if (!Array.isArray(entry) && (entry.overdue === true || entry.clockNotAdvancing === true)) return true;
          return Object.values(entry).some(anomaly);
        };
        const anomalous = anomaly(value);
        if (anomalous && !this.sampleAnomalous) {
          this.record('performance.sample-anomaly', { sampleMs, note: 'Overdue waits or nonprogressing animation clocks; inspect following diagnostic sample.' }, true);
          this.captureTrace('sample-anomaly', true);
        }
        this.sampleAnomalous = anomalous;
        const before = this.recorder.eventCount;
        if (changes === undefined) this.record('performance.sample', { value, sampleMs }, true);
        else if (changes.length) this.record('performance.sample.delta', { changes, sampleMs }, true);
        if (this.recorder.eventCount > before || changes?.length === 0) this.previousSample = value;
      }
    } catch { this.trace.failures++; }
    finally { this.maxSampleMs = Math.max(this.maxSampleMs, performance.now() - time); }
  }
  attachRoom(room: Room | null): void {
    if (this.room === room) return;
    if (this.pending) this.pending.finish({ status: 'unavailable', error: 'Room changed during export' });
    for (const unsubscribe of this.roomSubscriptions.splice(0)) if (typeof unsubscribe === 'function') unsubscribe();
    this.room = room;
    this.ping = undefined;
    this.serverMeta = undefined;
    if (!room) return;
    this.roomSubscriptions.push(listen(room, 'debug-meta', (value) => {
      if (this.room !== room || !value || typeof value.recordingId !== 'string' || value.recordingId.length > 128 ||
        !Number.isSafeInteger(value.revision) || value.revision < 0 || !Number.isSafeInteger(value.event) || value.event < 0 ||
        !Number.isFinite(value.elapsedMs) || value.elapsedMs < 0) return;
      this.serverMeta = { recordingId: value.recordingId, revision: value.revision, event: value.event, elapsedMs: value.elapsedMs };
      this.record('network.debug-meta', this.serverMeta);
    }));
    this.roomSubscriptions.push(listen(room, 'debug-export-chunk', (value) => {
      const pending = this.pending;
      if (this.room !== room || !pending || value?.requestId !== pending.id) return;
      try { const text = pending.collector.accept(value); if (text !== undefined) pending.finish({ status: 'received', text }); }
      catch (error) { pending.finish({ status: 'invalid', error: shortError(error) }); }
    }));
    this.roomSubscriptions.push(listen(room, 'debug-export-error', (value) => {
      const pending = this.pending;
      if (this.room === room && pending && pending.id === value?.requestId) pending.finish({ status: 'unavailable', error: shortError(value.error) });
    }));
    this.roomSubscriptions.push(listen(room, 'debug-pong', (value) => {
      const ping = this.ping;
      if (this.room !== room || !ping || ping.id !== value?.id) return;
      this.record('network.latency', { rttMs: Math.round(performance.now() - ping.start) }, true); this.ping = undefined;
    }));
  }
  private sendPing() {
    if (!this.recordingEnabled || !this.room || document.hidden) return;
    if (this.ping) this.record('network.ping-timeout', { afterMs: Math.round(performance.now() - this.ping.start) }, true);
    const id = ++this.pingId;
    this.ping = { id, start: performance.now() };
    try { send(this.room, 'debug-ping', { id }); } catch { this.ping = undefined; }
  }
  private serverDump(): Promise<ServerResult> {
    if (!this.room) return Promise.resolve({ status: 'offline' });
    return new Promise((resolve) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const timer = setTimeout(() => finish({ status: 'timeout', error: 'Server diagnostics did not arrive within 20 seconds' }), 20_000);
      const finish = (result: ServerResult) => {
        clearTimeout(timer); if (this.pending?.id === id) this.pending = undefined; resolve(result);
      };
      this.pending = { id, collector: new DebugChunkCollector(), finish };
      try { send(this.room!, 'debug-export', { requestId: id }); } catch (error) { finish({ status: 'unavailable', error: shortError(error) }); }
    });
  }
  async exportDump(state: unknown): Promise<void> {
    if (this.exporting) return;
    this.exporting = true; this.exportStatus = 'Preparing export…';
    try {
      this.finishCardWindows('export');
      this.summarizeDiagnostics();
      this.captureTrace('export');
      this.record('diagnostic.export-request');
      // Capture immediately; gameplay may continue during the server response.
      const client = this.recorder.exportLines(), snapshot = { ...this.recorder.snapshot(), indexOmitted: this.indexOmitted,
        intentionalGaps: this.pauseCount, paused: this.isPaused };
      const current = projectDebugState(state), index = [...this.index];
      this.flush(true);
      const server = await this.serverDump();
      const text = buildDebugBundle(client, snapshot, server, current, index);
      download(text, 'match');
      this.exportStatus = `Exported ${(byteSize(text) / 1024).toFixed(0)} KiB${snapshot.incomplete ? ' · INCOMPLETE history' : ''}${server.status === 'timeout' ? ' · server unavailable' : ''}`;
    } catch (error) { this.exportStatus = `Export failed: ${shortError(error)}`; }
    finally { this.exporting = false; }
  }
  markIssue(state: unknown, comment = ''): boolean {
    if (!this.started) {
      this.exportStatus = 'Start a game or connect online before marking an issue';
      return false;
    }
    try {
      const sequence = this.record('issue', { comment: comment.slice(0, 2000), recordingPaused: this.isPaused }, false, true);
      if (sequence === undefined) {
        this.exportStatus = 'Issue marker not saved: recording capacity reached';
        return false;
      }
      this.recorder.state(state, { diagnostic: 'issue', ...(this.serverMeta ? { server: this.serverMeta } : {}) });
      this.drainTraces();
      this.captureTrace('issue');
      if (this.started && !this.persistenceStarted) this.beginPersistence();
      this.flush(true);
      this.exportStatus = `Issue marker saved (event ${sequence}). Export debug dump to download it.`;
      return true;
    } catch { this.exportStatus = 'Issue marker failed'; return false; }
  }
  status(): string {
    const summary = this.recorder.snapshot();
    return `${this.isPaused ? 'PAUSED client · ' : ''}${(summary.bytes / 1024).toFixed(0)} / ${CLIENT_BYTES / 1024} KiB client${summary.incomplete ? ' · INCOMPLETE history (cap reached)' : ''}` +
      ` · recovery ${this.storageStatus}${this.botWriter ? ` · bot history ${this.botWriter.status}` : ''}${this.exportStatus ? ` · ${this.exportStatus}` : ''}`;
  }
  hasPrevious(): boolean { return !!this.previous; }
  private beginPersistence() {
    if (!this.persistenceAllowed) return;
    this.persistenceStarted = true;
    const id = this.session, recorder = this.recorder, botHistory = this.botWriter ? { ...this.botWriter.history } : undefined;
    this.storage ??= openStorage();
    this.persistence = this.persistence.then(async () => {
      const db = await this.storage!;
      const read = db.transaction('sessions', 'readonly');
      const sessions = (await request<SavedSession[]>(read.objectStore('sessions').getAll())).filter((entry) => entry.tabId === this.tabId);
      const previous = sessions.sort((a, b) => b.startedAt - a.startedAt)[0];
      const retainedBots = new Set(retainedBotGames(sessions.flatMap(entry => entry.botHistory ? [entry.botHistory] : [])).map(game => game.id));
      if (this.session === id) this.previous = previous;
      const transaction = db.transaction(['sessions', 'chunks'], 'readwrite');
      const done = completed(transaction);
      for (const old of sessions.filter((entry) => entry.id !== previous?.id && !retainedBots.has(entry.id))) {
        transaction.objectStore('sessions').delete(old.id);
        const cursor = transaction.objectStore('chunks').index('session').openCursor(IDBKeyRange.only(old.id));
        cursor.onsuccess = () => { const entry = cursor.result; if (entry) { entry.delete(); entry.continue(); } };
      }
      transaction.objectStore('sessions').put({ id, tabId: this.tabId, startedAt: recorder.snapshot().startedAt,
        header: recorder.exportHeaderLine(), summary: recorder.snapshot(), chunks: 0, botHistory } satisfies SavedSession);
      await done; this.storageStatus = 'available (saved every 5s)';
    }).catch((error) => { this.storageStatus = `unavailable: ${shortError(error)}`; });
  }
  private flush(force = false) {
    if (this.started && (force || this.recordingEnabled)) {
      for (const writer of this.botRetries) void writer.flush(writer === this.botWriter ? { intentionalGaps: this.pauseCount,
        paused: this.isPaused } : undefined);
      this.botRetries = this.botRetries.filter(writer => writer === this.botWriter || writer.history.status === 'playing' || !writer.status.startsWith('saved locally'));
    }
    if (!this.started || (!force && !this.recordingEnabled) || !this.storage || this.storageStatus.startsWith('unavailable')) return;
    const recorder = this.recorder, id = this.session;
    const lines = recorder.exportEventLinesAfter(this.sequence);
    const previousSequence = this.sequence;
    this.sequence = recorder.snapshot().lastSequence;
    if (this.sequence === previousSequence && !lines.length && !force) return;
    const number = this.chunkNumber, text = lines.length ? lines.join('\n') + '\n' : '';
    if (lines.length) this.chunkNumber++;
    const saved: SavedSession = { id, tabId: this.tabId, startedAt: recorder.snapshot().startedAt, header: recorder.exportHeaderLine(),
      summary: { ...recorder.snapshot(), intentionalGaps: this.pauseCount, paused: this.isPaused }, chunks: this.chunkNumber,
      botHistory: this.botWriter ? { ...this.botWriter.history } : undefined };
    this.persistence = this.persistence.then(async () => {
      const db = await this.storage!;
      const transaction = db.transaction(['sessions', 'chunks'], 'readwrite'), done = completed(transaction);
      if (text) transaction.objectStore('chunks').put({ session: id, number, text } satisfies SavedChunk);
      transaction.objectStore('sessions').put(saved);
      await done;
    }).catch((error) => { this.storageStatus = `unavailable: ${shortError(error)}`; });
  }
  async exportPrevious(): Promise<void> {
    if (!this.previous || !this.storage || this.exporting) return;
    this.exporting = true;
    try {
      await this.persistence;
      const db = await this.storage, previous = this.previous;
      const transaction = db.transaction(['sessions', 'chunks'], 'readonly');
      const [saved, chunks] = await Promise.all([
        request<SavedSession | undefined>(transaction.objectStore('sessions').get(previous.id)),
        request<SavedChunk[]>(transaction.objectStore('chunks').index('session').getAll(IDBKeyRange.only(previous.id))),
      ]);
      if (!saved) throw new Error('Previous recording no longer available');
      const stream = saved.header + '\n' + chunks.sort((a, b) => a.number - b.number).map((chunk) => chunk.text).join('') +
        JSON.stringify({ k: 'recording.end', ...saved.summary, recovery: 'Last persisted prefix; up to 5 seconds before reload or crash may be missing.' }) + '\n';
      const text = buildDebugBundle(stream, { ...saved.summary, incomplete: true, recovery: true }, { status: 'previous-client-only' }, null);
      download(text, 'previous'); this.exportStatus = 'Previous client recording exported (saved prefix)';
    } catch (error) { this.exportStatus = `Recovery export failed: ${shortError(error)}`; }
    finally { this.exporting = false; }
  }
}

export const debugRecorder = new BrowserDebugRecorder();
