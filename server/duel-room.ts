import { Room, type Client } from 'colyseus';
import { randomUUID } from 'node:crypto';
import type { HistoryOutbox, buildIdentity } from './history-outbox.ts';
import { finishedMatchRecord } from './match-record.ts';
import { DebugRecorder, projectDebugState } from '../shared/debug-recording.ts';
import { MATCH_LOADING_RETRY_MS, MATCH_LOADING_TIMEOUT_MS } from './match-loading.ts';
import { EventLoopProbe } from './event-loop-probe.ts';
import { RECONNECT_WINDOW_SECONDS } from '../shared/reconnection.ts';
import { FYREBANKS_SHOVED_MS } from '../shared/fyrebanks-dash.ts';
import type { GameState, PlayerId } from '../shared/game.ts';
import { onlineView, publicBattleLog } from './online-view.ts';
import type { OnlineView } from '../shared/online-view.ts';
import { Lobby } from './lobby.ts';
import { MatchSession } from './match-session.ts';
import { MatchReplayRecorder, replayChunks, type ReplayCue, type ReplaySummary } from '../shared/match-replay.ts';
import { clientSchemas, JoinOptionsSchema, type ClientMessages, type ServerMessages } from '../shared/protocol.ts';

export abstract class GridfallRoom extends Room {
  protected abstract readonly historyOutbox: Pick<HistoryOutbox, 'hostId' | 'enqueue' | 'flush'>;
  protected abstract readonly identity: ReturnType<typeof buildIdentity>;
  private historySessionId = randomUUID();
  private savedBattle = 0;
  maxClients = 3;
  private lobby!: Lobby;
  protected readonly session = new MatchSession();
  private password = '';
  private get game() { return this.session.game; }
  private get matchLoading() { return this.session.loading; }
  private get seats() { return this.lobby.seats; }
  // Keep the final current-state checkpoint inside the advertised 2 MiB server allocation.
  private diagnostics = new DebugRecorder({ source: 'server', maxBytes: 2 * 1024 * 1024 - 256 * 1024 - 1024 });
  // The full trace never enters the export path. The public recorder owns
  // the event numbers correlated by clients and by the offline reader.
  private trusted = new DebugRecorder({ source: 'server', maxBytes: 2 * 1024 * 1024 });
  private publicView: OnlineView | null = null;
  private views = new Map<PlayerId, OnlineView>();
  private diagnosticRevision = 0;
  private diagnosticCommandEvent = 0;
  private debugExports = new Set<string>();
  private debugExportTimes = new Map<string, number>();
  private replayRecorder = new MatchReplayRecorder('online', randomUUID);
  private completedReplays = new Map<string, string>();
  private replayRequestTimes = new Map<string, number>();
  private latestReplay: ReplaySummary | undefined;

  private sendTo<K extends keyof ServerMessages>(client: Client, type: K, data: ServerMessages[K]) {
    client.send(type, data);
  }

  private publish<K extends Exclude<keyof ServerMessages, 'state'>>(type: K, data: ServerMessages[K]) {
    this.broadcast(type, data);
  }

  private listenFor<K extends keyof ClientMessages>(type: K, handle: (client: Client, data: ClientMessages[K]) => void) {
    const schema = clientSchemas[type];
    this.onMessage(type, (client, raw: unknown) => {
      if (!this.seats.has(client.sessionId)) return;
      const result = schema.safeParse(raw);
      if (result.success) handle(client, result.data);
      else if (type === 'command') this.handleCommand(client, undefined);
      else if (type === 'select-character') this.sendTo(client, 'error', 'Character selection was rejected.');
    });
  }

  onCreate(raw: unknown) {
    const options = JoinOptionsSchema.parse(raw);
    this.password = options.password ?? '';
    this.lobby = new Lobby(options);
    this.maxClients = this.lobby.capacity;
    this.diagnostics.reset({ recordingId: this.historySessionId, roomId: this.roomId, ...this.identity,
      format: this.lobby.format, arena: this.lobby.arena, seriesMode: this.lobby.seriesMode });
    this.trusted.reset({ recordingId: this.historySessionId, roomId: this.roomId, ...this.identity });
    this.diagnostics.record('room.created');
    const loopProbe = new EventLoopProbe(performance.now());
    // Colyseus clears room clock timers on disposal.
    this.clock.setInterval(() => {
      const delayMs = loopProbe.sample(performance.now());
      if (delayMs !== undefined && this.game && !this.matchLoading.blocked) {
        this.diagnostics.record('server.event-loop-stall', { delayMs, revision: this.diagnosticRevision }, 'telemetry');
      }
    }, loopProbe.intervalMs);
    this.setPrivate(true);
    this.listenFor('command', (client, raw) => this.handleCommand(client, raw));
    this.listenFor('hover-character', (client, character) => {
      const seat = this.seats.get(client.sessionId)!;
      if (!this.lobby.preview(seat, character)) return;
      this.diagnostics.record('character.preview', { seat, character }, 'telemetry');
      this.broadcastLobby();
    });
    this.listenFor('select-character', (client, choice) => {
      const seat = this.seats.get(client.sessionId)!;
      const result = this.lobby.confirm(seat, choice);
      if ('error' in result) {
        this.diagnostics.record('character.rejected', { seat, reason: result.error });
        return this.sendTo(client, 'error', result.error);
      }
      this.diagnostics.record('character.selected', { seat, character: result.character, pair: Array.isArray(choice) ? choice : undefined });
      if (result.game) this.session.start(result.game);
      this.broadcastLobby();
      if (result.game) this.broadcastState();
    });
    this.listenFor('set-perk-mode', (client, enabled) => {
      if (!this.lobby.setPerkMode(this.seats.get(client.sessionId)!, enabled)) return;
      this.diagnostics.record('lobby.perk-mode', { enabled });
      this.broadcastLobby();
    });
    this.listenFor('set-merylin-look', (client, look) => {
      const seat = this.seats.get(client.sessionId)!;
      if (!this.lobby.setMerylinLook(seat, look)) return;
      this.diagnostics.record('lobby.merylin-look', { seat, look }, 'telemetry');
      this.broadcastLobby();
    });
    this.listenFor('set-orkk-look', (client, look) => {
      const seat = this.seats.get(client.sessionId)!;
      if (!this.lobby.setOrkkLook(seat, look)) return;
      this.diagnostics.record('lobby.orkk-look', { seat, look }, 'telemetry');
      this.broadcastLobby();
    });
    this.listenFor('set-character-look', (client, choice) => {
      const seat = this.seats.get(client.sessionId)!;
      if (!this.lobby.setCharacterLook(seat, choice)) return;
      this.diagnostics.record('lobby.character-look', { seat, ...choice }, 'telemetry');
      this.broadcastLobby();
    });
    this.listenFor('ready', (client) => { this.diagnostics.record('client.ready', { seat: this.seats.get(client.sessionId) }); this.sendSnapshot(client); });
    this.listenFor('debug-export', (client, raw) => this.exportDiagnostics(client, raw));
    this.listenFor('match-replay-request', (client, id) => {
      const now = performance.now();
      if (now - (this.replayRequestTimes.get(client.sessionId) ?? -Infinity) < 1000) {
        this.sendTo(client, 'match-replay-unavailable', { id });
        return;
      }
      this.replayRequestTimes.set(client.sessionId, now);
      const replay = this.completedReplays.get(id);
      if (!replay) { this.sendTo(client, 'match-replay-unavailable', { id }); return; }
      const chunks = replayChunks(id, replay);
      const send = () => {
        if (!this.clients.includes(client) || this.replayRequestTimes.get(client.sessionId) !== now) return;
        const next = chunks.next();
        if (next.done) return;
        this.sendTo(client, 'match-replay-chunk', next.value);
        this.clock.setTimeout(send, 5);
      };
      send();
    });
    this.listenFor('assets-ready', (client, raw) => {
      const seat = this.seats.get(client.sessionId);
      if (!seat || !this.game || !this.matchLoading.acknowledge(raw.token, seat)) return;
      this.diagnostics.record('match-loading.ready', { token: raw.token, seat });
      this.publishMatchLoading();
    });
    this.listenFor('debug-ping', (client, raw) => {
      this.sendTo(client, 'debug-pong', { id: raw.id, serverTime: Date.now() });
    });
  }

  onAuth(_client: Client, raw: unknown) {
    const result = JoinOptionsSchema.safeParse(raw);
    return result.success && (result.data.password ?? '') === this.password;
  }

  onJoin(client: Client) {
    const seat = this.lobby.join(client.sessionId);
    this.diagnostics.record('network.join', { seat });
    this.sendTo(client, 'seat', seat);
    this.broadcastLobby();
  }

  onDrop(client: Client) {
    this.diagnostics.record('network.drop', { seat: this.seats.get(client.sessionId), reconnectWindowSeconds: RECONNECT_WINDOW_SECONDS });
    this.publish('notice', 'A player lost connection. Waiting for them to reconnect.');
    this.allowReconnection(client, RECONNECT_WINDOW_SECONDS);
  }

  onReconnect(client: Client) {
    this.diagnostics.record('network.reconnect', { seat: this.seats.get(client.sessionId) });
    this.publish('notice', 'A player reconnected.');
    this.sendSnapshot(client);
  }

  onLeave(client: Client) {
    const seat = this.seats.get(client.sessionId);
    this.diagnostics.record('network.leave', { seat });
    this.debugExportTimes.delete(client.sessionId);
    this.replayRequestTimes.delete(client.sessionId);
    this.lobby.leave(client.sessionId);
    if (seat && this.matchLoading.remove(seat)) this.publishMatchLoading();
    this.publish('notice', 'A player left the room.');
    this.broadcastLobby();
  }

  private handleCommand(client: Client, command: ClientMessages['command'] | undefined) {
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    const started = performance.now();
    const type = command?.type === 'wreckna-might-choice' || (command?.type === 'immortality-phylactery-choice' && this.session.game?.phase === 'choosing-combat-stack')
      ? 'combat-stack-submit' : command?.type;
    const commandEvent = this.diagnosticCommandEvent = this.diagnostics.record('command.submitted', { seat, command: { type: type ?? 'invalid' } });
    this.trusted.record('command.submitted', { commandEvent, seat, command });
    const duration = () => Math.round((performance.now() - started) * 100) / 100;
    try {
      const result = command ? this.session.execute(seat, command) : { ok: false, error: 'Rejected invalid or unauthorized command.', retry: false } as const;
      if (!result.ok) {
        this.trusted.record('command.rejected', { commandEvent, seat, error: result.error });
        this.diagnostics.record('command.rejected', { commandEvent, seat, durationMs: duration() });
        if (result.retry) {
          this.publish('combat-stack-status', this.session.combatStatus(this.diagnosticRevision));
          this.publish('error', result.error);
        } else this.sendTo(client, 'error', this.matchLoading.blocked || command?.type === 'combat-stack-submit'
          ? result.error : 'That action is not available. Check the current turn and selection.');
        return;
      }
      this.diagnostics.record('command.accepted', { commandEvent, seat, durationMs: duration() });
      for (const [kind, event] of result.events) this.publish(kind, event);
      if (result.resolved) this.diagnostics.record('combat-stack.resolved', { commandEvent });
      if (result.changed) this.broadcastState(result.cues);
      else this.publish('combat-stack-status', this.session.combatStatus(this.diagnosticRevision));
    } finally {
      this.diagnostics.record('command.completed', { commandEvent, revision: this.diagnosticRevision, durationMs: duration() }, 'telemetry');
    }
  }

  private scheduleDash(finishing: GameState) {
    this.clock.setTimeout(() => {
      if (this.game !== finishing) return;
      const started = performance.now();
      const command = { type: 'finish-fyrebanks-dash', playerId: finishing.activePlayerId };
      const commandEvent = this.diagnosticCommandEvent = this.diagnostics.record('command.submitted', { command });
      try {
        const result = this.session.finishDash(finishing);
        if (!result) return;
        if (!result.ok) {
          this.trusted.record('command.rejected', { commandEvent, error: result.error });
          this.diagnostics.record('command.rejected', { commandEvent });
          return;
        }
        this.diagnostics.record('command.accepted', { commandEvent });
        this.broadcastState();
      } finally {
        this.diagnostics.record('command.completed', { commandEvent, revision: this.diagnosticRevision,
          durationMs: Math.round((performance.now() - started) * 100) / 100 }, 'telemetry');
      }
    }, Math.ceil((finishing.fyrebanksShovedDelayMs ?? 0) + FYREBANKS_SHOVED_MS));
  }

  private publishMatchLoading() {
    this.publish('match-loading', this.matchLoading.snapshot());
    if (!this.matchLoading.blocked && this.game) {
      this.game.matchStartedAt = Date.now();
      if (this.game.series && this.session.battleNumber === 1) this.game.series.startedAt = this.game.matchStartedAt;
      this.broadcastState();
    }
  }

  protected broadcastState(replayEvents: ReplayCue[] = []) {
    const started = performance.now();
    const newBattle = this.game && this.session.prepareLoading(this.seats.values());
    if (this.game) {
      if (this.game.phase !== 'finished') this.latestReplay = undefined;
      this.views.clear();
      const log = publicBattleLog(this.game, newBattle ? null : this.publicView, replayEvents);
      this.publicView = onlineView(this.game, undefined, log);
      const replay = this.replayRecorder.capture(this.game, replayEvents, this.publicView);
      if (replay) {
        this.latestReplay = replay.summary;
        this.completedReplays.set(replay.summary.id, JSON.stringify(replay));
        if (this.completedReplays.size > 4) this.completedReplays.delete(this.completedReplays.keys().next().value!);
        this.publish('match-replay-ready', replay.summary);
      }
    }
    if (this.game?.phase === 'finishing-fyrebanks-dash') this.scheduleDash(this.game);
    if (newBattle) {
      const loading = this.matchLoading.snapshot();
      this.diagnostics.record('match-loading.started', loading);
      this.publish('match-loading', loading);
      this.clock.setTimeout(() => {
        const current = this.matchLoading.snapshot();
        if (current.token !== loading.token || current.pendingSeats.length === 0) return;
        const waitingClients = this.clients.filter(client => {
          const seat = this.seats.get(client.sessionId);
          return seat && current.pendingSeats.includes(seat);
        });
        this.diagnostics.record('match-loading.retry', { ...current, connectedClients: waitingClients.length });
        for (const client of waitingClients) this.sendSnapshot(client);
      }, MATCH_LOADING_RETRY_MS);
      this.clock.setTimeout(() => {
        const pendingSeats = this.matchLoading.expire(loading.token);
        if (pendingSeats.length === 0) return;
        this.diagnostics.record('match-loading.timeout', { token: loading.token, pendingSeats });
        this.publishMatchLoading();
      }, MATCH_LOADING_TIMEOUT_MS);
    }
    const diagnosticStarted = performance.now();
    if (this.game) {
      this.diagnosticRevision++;
      const correlation = { revision: this.diagnosticRevision, commandEvent: this.diagnosticCommandEvent };
      this.trusted.state(this.game, correlation);
      this.diagnostics.state(this.publicView, correlation);
      this.publish('debug-meta', this.diagnosticMeta());
    }
    const diagnosticMs = performance.now() - diagnosticStarted;
    if (this.game?.phase === 'finished' && this.savedBattle !== this.session.battleNumber) {
      try {
        const record = finishedMatchRecord(this.game, { sessionId: this.historySessionId, hostId: this.historyOutbox.hostId,
          battleNumber: this.session.battleNumber,
          ...this.identity, arena: this.lobby.arena, mode: this.lobby.format === 'bo3' ? this.lobby.seriesMode === 'tournament' ? 'tournament' : 'series' : this.lobby.format });
        if (record) {
          this.historyOutbox.enqueue(record);
          this.savedBattle = this.session.battleNumber;
          void this.historyOutbox.flush();
        }
      } catch (error) { console.error('Could not queue the completed match history.', error instanceof Error ? error.message : 'Unknown error'); }
    }
    const broadcastStarted = performance.now();
    if (this.game?.phase === 'choosing-combat-stack') this.publish('combat-stack-status', this.session.combatStatus(this.diagnosticRevision));
    for (const client of this.clients) this.sendState(client);
    this.diagnostics.record('state.published', { revision: this.diagnosticRevision,
      commandEvent: this.diagnosticCommandEvent, diagnosticMs: Math.round(diagnosticMs * 100) / 100,
      broadcastMs: Math.round((performance.now() - broadcastStarted) * 100) / 100,
      totalMs: Math.round((performance.now() - started) * 100) / 100 }, 'telemetry');
  }

  private broadcastLobby() {
    this.publish('lobby-state', this.lobby.snapshot());
  }

  private sendState(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat || !this.game) return;
    let view = this.views.get(seat);
    if (!view) {
      view = onlineView(this.game, seat, this.publicView?.log);
      this.views.set(seat, view);
    }
    this.sendTo(client, 'state', view);
  }

  private sendSnapshot(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    this.sendTo(client, 'seat', seat);
    this.sendTo(client, 'lobby-state', this.lobby.snapshot());
    this.sendTo(client, 'debug-meta', this.diagnosticMeta());
    if (this.game) this.sendTo(client, 'match-loading', this.matchLoading.snapshot());
    if (this.latestReplay) this.sendTo(client, 'match-replay-ready', this.latestReplay);
    if (this.game?.phase === 'choosing-combat-stack') this.sendTo(client, 'combat-stack-status', this.session.combatStatus(this.diagnosticRevision));
    this.sendState(client);
  }

  private diagnosticMeta() {
    const stats = this.diagnostics.snapshot();
    return { recordingId: this.historySessionId, revision: this.diagnosticRevision, event: stats.lastSequence, elapsedMs: Date.now() - stats.startedAt };
  }

  private exportDiagnostics(client: Client, { requestId }: ClientMessages['debug-export']) {
    const previous = this.debugExportTimes.get(client.sessionId);
    if (this.debugExports.has(client.sessionId) || previous !== undefined && Date.now() - previous < 5000) {
      this.sendTo(client, 'debug-export-error', { requestId, error: 'Wait five seconds between debug exports.' }); return;
    }
    this.debugExportTimes.set(client.sessionId, Date.now());
    this.debugExports.add(client.sessionId);
    // Export-only work: exact current projected state also survives an exhausted timeline budget.
    let current = JSON.stringify({ k: 'server.current', revision: this.diagnosticRevision, value: projectDebugState(this.publicView),
      combatStackStatus: this.session.combatStatus(this.diagnosticRevision) });
    if (Buffer.byteLength(current) > 256 * 1024) current = JSON.stringify({ k: 'server.current', omitted: 'Current state exceeds the 256 KiB export reserve.' });
    const text = `${this.diagnostics.exportLines()}${current}\n`;
    // UTF-16 slices use <=24 KiB UTF-8 even for non-ASCII text, and never split a surrogate pair.
    const chunks: string[] = [];
    for (let index = 0; index < text.length;) {
      let end = Math.min(index + 6000, text.length);
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
      chunks.push(text.slice(index, end)); index = end;
    }
    let index = 0;
    const send = () => {
      if (!this.clients.includes(client)) { this.debugExports.delete(client.sessionId); return; }
      try { this.sendTo(client, 'debug-export-chunk', { requestId, index, total: chunks.length, text: chunks[index] }); }
      catch { this.debugExports.delete(client.sessionId); return; }
      if (++index < chunks.length) this.clock.setTimeout(send, 5);
      else this.debugExports.delete(client.sessionId);
    };
    send();
  }
}
