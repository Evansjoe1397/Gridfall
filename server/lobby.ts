import { DUEL_ARENAS, LORDAERON_ARENA, type ArenaId } from '../shared/arenas.ts';
import { createBestOfThreeState, createLordaeronMultiplayerState, createMultiplayerState, enablePerkMode,
  type BestOfThreeMode, type CharacterId, type GameState, type PlayerId } from '../shared/game.ts';
import type { GameStateWithMerylinLooks, MerylinLook, MerylinLooks } from '../shared/merylin-look.ts';
import type { GameStateWithOrkkLooks, OrkkLook, OrkkLooks } from '../shared/orkk-look.ts';
import type { CharacterLooks, GameStateWithCharacterLooks } from '../shared/character-look.ts';
import type { ClientMessages, GameFormat, JoinOptions, OnlineLobbyState } from '../shared/protocol.ts';

export class Lobby {
  readonly format: GameFormat;
  readonly seriesMode: BestOfThreeMode;
  readonly arena: ArenaId;
  readonly capacity: 2 | 3;
  readonly seats = new Map<string, PlayerId>();
  private perkMode = false;
  private selections: OnlineLobbyState['selections'] = {};
  private characters: OnlineLobbyState['characters'] = {};
  private pairs: OnlineLobbyState['seriesCharacters'] = {};
  private looks: MerylinLooks = {};
  private orkkLooks: OrkkLooks = {};
  private characterLooks: CharacterLooks = {};
  private started = false;

  constructor(options: JoinOptions) {
    this.format = options.format === 'ffa' || options.format === 'bo3' ? options.format : 'duel';
    this.seriesMode = options.seriesMode === 'tournament' ? 'tournament' : 'duel';
    this.capacity = this.format === 'ffa' ? 3 : 2;
    this.arena = this.format === 'ffa' ? 'lordaeron'
      : options.arena === 'swamp' || options.arena === 'trench' || options.arena === 'pipe' ? options.arena : 'nagrand';
  }

  join(sessionId: string) {
    const occupied = new Set(this.seats.values());
    const seat = (['P1', 'P2', 'P3'] as const).slice(0, this.capacity).find(id => !occupied.has(id));
    if (!seat) throw Error('Room is full.');
    this.seats.set(sessionId, seat);
    return seat;
  }

  // A drop does not reach this method until the reservation expires. A
  // replacement inherits the character only if a battle is already running.
  leave(sessionId: string) {
    const seat = this.seats.get(sessionId);
    this.seats.delete(sessionId);
    if (seat && !this.started) {
      delete this.selections[seat];
      delete this.characters[seat];
      delete this.pairs[seat];
      delete this.looks[seat];
      delete this.orkkLooks[seat];
      delete this.characterLooks[seat];
    }
    return seat;
  }

  setPerkMode(seat: PlayerId, enabled: boolean) {
    if (seat !== 'P1' || this.started || Object.keys(this.characters).length) return false;
    this.perkMode = enabled;
    return true;
  }

  // A model is presentation only, so it may still change after a character is confirmed.
  setMerylinLook(seat: PlayerId, look: MerylinLook) {
    if (this.started || (this.looks[seat] ?? 'classic') === look) return false;
    this.looks[seat] = look;
    return true;
  }

  setOrkkLook(seat: PlayerId, look: OrkkLook) {
    if (this.started || (this.orkkLooks[seat] ?? 'classic') === look) return false;
    this.orkkLooks[seat] = look;
    return true;
  }

  setCharacterLook(seat: PlayerId, { character, look }: ClientMessages['set-character-look']) {
    if (this.started || (this.characterLooks[seat]?.[character] ?? 'classic') === look) return false;
    this.characterLooks[seat] = { ...this.characterLooks[seat], [character]: look };
    return true;
  }

  preview(seat: PlayerId, character: CharacterId | null) {
    if (this.started || this.characters[seat] || (this.selections[seat] ?? null) === character) return false;
    if (character) this.selections[seat] = character;
    else delete this.selections[seat];
    return true;
  }

  confirm(seat: PlayerId, choice: ClientMessages['select-character']): { error: string } | { character: CharacterId; game?: GameState } {
    const tournament = this.format === 'bo3' && this.seriesMode === 'tournament';
    if (this.started || this.characters[seat] || tournament !== Array.isArray(choice)
      || Array.isArray(choice) && choice[0] === choice[1]) return { error: 'Character selection was rejected.' };
    const missing = this.capacity - this.seats.size;
    if (missing) return { error: `Wait for ${missing} more Player${missing === 1 ? '' : 's'} to join.` };
    const character = Array.isArray(choice) ? choice[0] : choice;
    this.selections[seat] = this.characters[seat] = character;
    if (Array.isArray(choice)) this.pairs[seat] = choice;
    if (![...this.seats.values()].every(id => this.characters[id])) return { character };
    const { P1, P2, P3 } = this.characters;
    const game = this.format === 'bo3' ? createBestOfThreeState(this.seriesMode, {
      P1: this.pairs.P1 ?? [P1!, P1!], P2: this.pairs.P2 ?? [P2!, P2!],
    }, false, this.perkMode) : this.arena === 'lordaeron'
      ? createLordaeronMultiplayerState({ P1: P1!, P2: P2!, P3: P3! })
      : createMultiplayerState({ P1: P1!, P2: P2!, P3: P3! }, this.arena);
    if (this.perkMode && !game.perkMode) enablePerkMode(game);
    (game as GameState & GameStateWithMerylinLooks).merylinLooks = { ...this.looks };
    if (game.series) game.series.merylinLooks = { ...this.looks };
    (game as GameState & GameStateWithOrkkLooks).orkkLooks = { ...this.orkkLooks };
    if (game.series) game.series.orkkLooks = { ...this.orkkLooks };
    (game as GameState & GameStateWithCharacterLooks).characterLooks = { ...this.characterLooks };
    if (game.series) game.series.characterLooks = { ...this.characterLooks };
    this.started = true;
    return { character, game };
  }

  snapshot(): OnlineLobbyState {
    const series = this.format === 'bo3';
    return {
      perkMode: this.perkMode, playerCount: this.seats.size, requiredPlayerCount: this.capacity,
      selections: { ...this.selections }, characters: { ...this.characters }, seriesCharacters: { ...this.pairs }, merylinLooks: { ...this.looks }, orkkLooks: { ...this.orkkLooks },
      characterLooks: { ...this.characterLooks },
      seriesMode: series ? this.seriesMode : null, started: this.started,
      arena: series ? 'Nagrand, Trench, Pipe (random order)' : this.arena === 'lordaeron' ? LORDAERON_ARENA.name : DUEL_ARENAS[this.arena].name,
      mode: this.format === 'ffa' ? 'Free For All' : series ? `Best-of-Three · ${this.seriesMode === 'tournament' ? 'The Tournament' : '1 versus 1'}` : '1 versus 1',
    };
  }
}
