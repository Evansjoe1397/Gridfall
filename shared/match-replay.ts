import type { OnlineView } from './online-view.ts';
import { applyDebugChanges, diffDebugValues, type DebugChange, type DebugValue } from './debug-recording.ts';
import { cardDefinition, type CardTypeId, type GameCommand, type GameState, type PerkUseEvent, type PlayerId,
  type OrkkActionEvent, type WizardActionEvent, type ForcePowerActionEvent, type SpectreActionEvent } from './game.ts';

export const REPLAY_VERSION = 1;
export const MAX_REPLAY_CHARS = 8_000_000;
export const REPLAY_CHUNK_CHARS = 24_000;

export type ReplayCue =
  | { kind: 'card'; playerId: PlayerId; cardId: CardTypeId }
  | { kind: 'action'; playerId: PlayerId; name: string }
  | { kind: 'perk'; event: PerkUseEvent }
  | { kind: 'orkk'; event: OrkkActionEvent }
  | { kind: 'wizard'; event: WizardActionEvent }
  | { kind: 'force'; event: ForcePowerActionEvent }
  | { kind: 'spectre'; event: SpectreActionEvent };

export type ReplayCombat = {
  id: string; attacker: PlayerId; defender: PlayerId; attack: CardTypeId; defense: CardTypeId | null;
  modifiers?: Partial<Record<PlayerId, CardTypeId[]>>;
};
export type ReplayBeat = 'state' | 'action' | 'turn' | 'combat-ready' | 'combat-impact' | 'finish';
export type ReplayFrame = { changes: DebugChange[]; beat: ReplayBeat; cues?: ReplayCue[]; combat?: ReplayCombat };
export type ReplaySummary = {
  id: string; endedAt: number; arena: string; mode: 'hotseat' | 'online'; battle?: number;
  players: { id: PlayerId; name: string; character: string }[]; winner: PlayerId | null; rounds: number;
};
export type MatchReplay = { version: typeof REPLAY_VERSION; summary: ReplaySummary; initial: DebugValue; frames: ReplayFrame[] };
export type ReplayChunk = { id: string; index: number; total: number; data: string };

export function* replayChunks(id: string, data: string): Generator<ReplayChunk> {
  const parts: string[] = [];
  for (let start = 0; start < data.length;) {
    let end = Math.min(start + REPLAY_CHUNK_CHARS, data.length);
    const last = data.charCodeAt(end - 1);
    if (end < data.length && last >= 0xd800 && last <= 0xdbff) end--;
    parts.push(data.slice(start, end));
    start = end;
  }
  for (const [index, data] of parts.entries()) yield { id, index, total: parts.length, data };
}

export class ReplayChunkAssembler {
  private chunks = new Map<number, string>();
  private total?: number;

  constructor(private readonly id: string) {}

  receive(chunk: ReplayChunk): MatchReplay | undefined {
    if (chunk?.id !== this.id) return undefined;
    if (!Number.isInteger(chunk.total) || chunk.total < 1 || chunk.total > Math.ceil(MAX_REPLAY_CHARS / REPLAY_CHUNK_CHARS) + 1
      || !Number.isInteger(chunk.index) || chunk.index < 0 || chunk.index >= chunk.total
      || typeof chunk.data !== 'string' || chunk.data.length > REPLAY_CHUNK_CHARS
      || (this.total !== undefined && this.total !== chunk.total)) throw new Error('Invalid replay chunk.');
    this.total = chunk.total;
    this.chunks.set(chunk.index, chunk.data);
    if (this.chunks.size < chunk.total) return undefined;
    const data = Array.from({ length: chunk.total }, (_, index) => this.chunks.get(index)).join('');
    if (data.length > MAX_REPLAY_CHARS + REPLAY_CHUNK_CHARS) throw new Error('Replay exceeds the size limit.');
    const replay: unknown = JSON.parse(data);
    if (!isMatchReplay(replay) || replay.summary.id !== this.id) throw new Error('Invalid replay data.');
    return replay;
  }
}

// A replay shares the board renderer's state shape. Private piles, action inputs,
// and nested live-rule continuations are unnecessary for presenting an outcome.
function project(state: GameState | OnlineView, finalized: boolean): DebugValue {
  const reveal = finalized ? state.combatReveal : null;
  const publicHand = (hand: GameState['players'][PlayerId]['hand']) => hand.filter(card =>
    card.revealedToOpponent && cardDefinition(card).kind === 'status');
  const extended = state as (GameState | OnlineView) & {
    arenaId?: string; lordaeronPlacement?: unknown; questPhases?: { hotPotato?: unknown; captureTheFlag?: unknown };
    kamelotChanges?: unknown; merylinLooks?: unknown; orkkLooks?: unknown; characterLooks?: unknown; spectreShadow?: unknown; fireball?: { source?: 'fireball' | 'firebolt' } | null;
  };
  const players = Object.fromEntries(Object.entries(state.players).map(([id, player]) => [id, {
    ...player, hand: publicHand(player.hand), deck: [], discard: player.discard.filter(card => card.cardId === 'grave-chill'),
    knownTopCardId: null, knownTopCardIds: [], removedDeck: [], perkMode: undefined, byrningReserve: undefined,
    queuedBlessingCardIds: [],
  }]));
  const view = {
    players, arenaId: extended.arenaId, boardSize: state.boardSize, turn: state.turn, activePlayerId: state.activePlayerId,
    phase: state.phase, objects: state.objects, elevations: state.elevations, winner: state.winner, log: [],
    combatReveal: reveal, pendingAttack: state.pendingAttack,
    appleObjects: state.appleObjects, swampPickups: state.swampPickups, objectPushAnimations: state.objectPushAnimations,
    spellProjectiles: state.spellProjectiles, blessingAnimations: state.blessingAnimations,
    squareModifications: state.squareModifications, pipeTurnIndex: state.pipeTurnIndex, pipeFloodUntil: state.pipeFloodUntil,
    lordaeronPlacement: extended.lordaeronPlacement, kamelotChanges: extended.kamelotChanges,
    merylinLooks: extended.merylinLooks,
    orkkLooks: extended.orkkLooks,
    characterLooks: extended.characterLooks,
    questPhases: extended.questPhases && { hotPotato: extended.questPhases.hotPotato, captureTheFlag: extended.questPhases.captureTheFlag },
    perkUndoRevision: state.perkUndoRevision, danceThrough: state.danceThrough, doubleJump: state.doubleJump,
    forceThrow: state.forceThrow, forcePull: state.forcePull, shizzle: state.shizzle, pyrodash: state.pyrodash,
    fyrebanksShovedDelayMs: state.fyrebanksShovedDelayMs, spectreShadow: extended.spectreShadow,
    fireball: extended.fireball && { source: extended.fireball.source },
  };
  return JSON.parse(JSON.stringify(view, (key, value) => {
    switch (key) {
      case 'stateJson': case 'deferredAfterCombatState': case 'undo': case 'counterflameBefore':
      case 'deck': case 'removedDeck': case 'knownTopCardIds': case 'revealedToPlayerIds':
      case 'privateNotice': case 'soulStrikeResult': case 'revealedInstanceIds':
        return key === 'deck' || key === 'removedDeck' || key === 'knownTopCardIds' ? [] : undefined;
      case 'acknowledged': return [];
      default: return key.endsWith('DefenseCommand') || key === 'defenseCommand' ? undefined : value;
    }
  })) as DebugValue;
}

function finalizedCombat(state: GameState): ReplayCombat | undefined {
  const pending = state.pendingAttack;
  const reveal = state.combatReveal;
  if (!pending || !reveal?.deferredAfterCombatState) return undefined;
  return { id: `${pending.cardInstanceId}:${reveal.expiresAt}`, attacker: pending.attackerId,
    defender: pending.defenderId, attack: reveal.attackCardId, defense: reveal.defendCardId, modifiers: reveal.combatStackApplied };
}

function visibleChange(change: DebugChange) {
  return /^\/(objects|elevations|squareModifications|appleObjects|swampPickups|spellProjectiles|objectPushAnimations|blessingAnimations|pipeFloodUntil|lordaeronPlacement|kamelotChanges|questPhases)(\/|$)/.test(change.p)
    || /^\/players\/[^/]+\/(position|visualMovement|hp|hand|spiritForm|shieldEquipped|wrecknaInsideTombId|pyroCharges|graveChillStacks)(\/|$)/.test(change.p);
}

export function replayCues(previous: GameState, command: GameCommand, next: GameState, events: {
  perk?: PerkUseEvent | null; orkk?: OrkkActionEvent | null; wizard?: WizardActionEvent | null;
  force?: ForcePowerActionEvent | null; spectre?: SpectreActionEvent | null;
}): ReplayCue[] {
  const cues: ReplayCue[] = [];
  if (events.perk) cues.push({ kind: 'perk', event: events.perk });
  if (events.orkk) cues.push({ kind: 'orkk', event: events.orkk });
  if (events.wizard) cues.push({ kind: 'wizard', event: events.wizard });
  if (events.force) cues.push({ kind: 'force', event: events.force });
  if (events.spectre) cues.push({ kind: 'spectre', event: events.spectre });
  const previousPlayer = previous.players[command.playerId];
  const nextPlayer = next.players[command.playerId];
  const action = command.type === 'free-move' ? 'Free Move + Draw'
    : command.type === 'guard' && next.phase !== 'choosing-guard-discard' ? 'Guard'
    : previous.phase === 'choosing-guard-discard' && command.type === 'discard-card' ? 'Guard'
    : previous.phase === 'choosing-dash-discard' && command.type === 'discard-card' ? 'Dash'
    : (command.type === 'dash' && next.phase !== 'choosing-dash-discard') || (command.type === 'fyrestarter-dash' && command.use) ? 'Dash'
    : null;
  if (action && nextPlayer) cues.push({ kind: 'action', playerId: command.playerId, name: action });
  if (command.type === 'boomerang-target') cues.push({ kind: 'card', playerId: command.playerId, cardId: 'boomerang' });
  if ((command.type === 'attack' || command.type === 'spectre-attack' || command.type === 'play-free-action') && !next.pendingAttack && !next.combatReveal) {
    const played = previousPlayer?.hand.find(card => card.instanceId === command.cardInstanceId);
    if (played && !next.players[command.playerId]?.hand.some(card => card.instanceId === played.instanceId)) {
      cues.push({ kind: 'card', playerId: command.playerId, cardId: played.cardId });
    }
  }
  return cues;
}

export class MatchReplayRecorder {
  private initial: DebugValue | undefined;
  private previous: DebugValue | undefined;
  private frames: ReplayFrame[] = [];
  private lastCombat: ReplayCombat | undefined;
  private chars = 0;
  private finished = false;
  private lastTurn = 0;
  private lastPlayer: PlayerId | undefined;
  private id = '';
  constructor(private readonly mode: ReplaySummary['mode'], private readonly newId: () => string) {}

  capture(state: GameState, cues: ReplayCue[] = [], visible: GameState | OnlineView = state): MatchReplay | undefined {
    if (this.finished && state.phase === 'finished') return undefined;
    // Series advances and replays of tied battles can reuse the same match number.
    if (this.finished) this.reset();
    if (this.chars > MAX_REPLAY_CHARS) {
      this.finished = state.phase === 'finished' && !state.combatReveal;
      return undefined;
    }
    const next = project(visible, Boolean(state.combatReveal?.deferredAfterCombatState));
    const combat = finalizedCombat(state);
    const final = state.phase === 'finished' && !state.combatReveal;
    if (this.previous === undefined) {
      this.initial = next;
      this.id = this.newId();
      this.chars = JSON.stringify(next).length;
    } else {
      const changes = diffDebugValues(this.previous, next);
      const changedTurn = this.lastTurn !== state.turn || this.lastPlayer !== state.activePlayerId;
      const beat: ReplayBeat = this.lastCombat && !combat ? 'combat-impact' : combat && combat.id !== this.lastCombat?.id ? 'combat-ready'
        : final ? 'finish' : changedTurn ? 'turn' : cues.length || changes.some(visibleChange) ? 'action' : 'state';
      if (changes.length || cues.length || final) {
        const frame: ReplayFrame = { changes, beat };
        if (cues.length) frame.cues = cues;
        if (beat === 'combat-impact' || beat === 'combat-ready') frame.combat = combat ?? this.lastCombat;
        this.frames.push(frame);
        this.chars += JSON.stringify(frame).length;
      }
    }
    this.previous = next;
    this.lastCombat = combat;
    this.lastTurn = state.turn;
    this.lastPlayer = state.activePlayerId;
    if (!final) return undefined;
    this.finished = true;
    if (this.chars + this.frames.length > MAX_REPLAY_CHARS || !this.frames.length) return undefined;
    return { version: REPLAY_VERSION, initial: this.initial!, frames: this.frames, summary: {
      id: this.id, endedAt: state.matchEndedAt ?? Date.now(),
      arena: (state as GameState & { arenaId?: string }).arenaId ?? (Object.keys(state.players).length > 2 ? 'lordaeron' : 'nagrand'),
      mode: this.mode, battle: state.series?.match, rounds: state.turn, winner: state.winner,
      players: Object.entries(state.players).map(([id, p]) => ({ id: id as PlayerId, name: p.name, character: p.character })),
    } };
  }

  reset() {
    this.initial = undefined;
    this.previous = undefined;
    this.frames = [];
    this.lastCombat = undefined;
    this.finished = false;
    this.chars = 0;
  }
}

export class ReplayCursor {
  private current: DebugValue;
  private offset = 0;
  constructor(private readonly replay: MatchReplay) { this.current = structuredClone(replay.initial); }
  get position() { return this.offset; }
  get state() { return structuredClone(this.current) as unknown as GameState; }
  next(): { frame: ReplayFrame; state: GameState } | undefined {
    const frame = this.replay.frames[this.offset];
    if (!frame) return undefined;
    this.offset++;
    this.current = applyDebugChanges(this.current, structuredClone(frame.changes));
    return { frame, state: this.state };
  }
}

export function isMatchReplay(value: unknown): value is MatchReplay {
  if (!value || typeof value !== 'object') return false;
  const replay = value as Partial<MatchReplay>;
  return replay.version === REPLAY_VERSION && Boolean(replay.summary && typeof replay.summary.id === 'string'
    && Array.isArray(replay.summary.players) && replay.initial && Array.isArray(replay.frames) && replay.frames.length);
}
