import { applyCommand, forcePowerActionEventForCommand, hasPendingPerkChoice, orkkActionEventForCommand,
  immortalitySacrificeOptions, perkUseEventForTransition, resolveMultiplayerCombatStack, spectreActionEventForCommand, wizardActionEventForCommand,
  type CombatStackSelection, type GameCommand, type GameState, type GameStateWithCombatStack, type PlayerId } from '../shared/game.ts';
import { replayCues, type ReplayCue } from '../shared/match-replay.ts';
import type { OnlineCommand, ServerMessages } from '../shared/protocol.ts';
import { MatchLoading } from './match-loading.ts';

type LiveKind = 'character-activity' | 'orkk-action' | 'wizard-action' | 'spectre-action' | 'perk-used' | 'force-power-action';
type LiveEvent = { [K in LiveKind]: [K, ServerMessages[K]] }[LiveKind];
type Transition =
  | { ok: false; error: string; retry?: boolean }
  | { ok: true; events: LiveEvent[]; cues: ReplayCue[]; changed: boolean; resolved?: boolean };

function transition(before: GameState, command: GameCommand, after: GameState): Transition {
  const orkk = orkkActionEventForCommand(before, command);
  const wizard = wizardActionEventForCommand(before, command);
  const spectre = spectreActionEventForCommand(before, command);
  const perk = perkUseEventForTransition(before, command, after);
  const power = forcePowerActionEventForCommand(before, command);
  const force = power?.action === 'power-started' && !(power.perk === 'force-throw' ? after.forceThrow : after.forcePull) ? null : power;
  const events: LiveEvent[] = [['character-activity', { playerId: command.playerId }]];
  if (orkk) events.push(['orkk-action', orkk]);
  if (wizard) events.push(['wizard-action', wizard]);
  if (spectre) events.push(['spectre-action', spectre]);
  if (perk) events.push(['perk-used', perk]);
  if (force) events.push(['force-power-action', force]);
  return { ok: true, changed: true, events, cues: replayCues(before, command, after, { orkk, wizard, spectre, perk, force }) };
}

const unavailable = 'No Combat Stack selection is available.';

export class MatchSession {
  readonly loading = new MatchLoading();
  private current: GameStateWithCombatStack | null = null;
  private selections = new Map<PlayerId, CombatStackSelection>();
  private might?: GameState;
  private battle = 0;
  get game() { return this.current; }
  get battleNumber() { return this.battle; }

  start(game: GameState) {
    this.battle++;
    this.current = game;
    this.restoreAutomatic();
  }

  prepareLoading(seats: Iterable<PlayerId>) {
    return this.loading.prepare(String(this.battle), seats);
  }

  private restoreAutomatic() {
    this.might = undefined;
    this.selections.clear();
    if (this.game?.phase !== 'choosing-combat-stack') return;
    for (const id of this.combatants()) {
      const choice = this.game.combatStackSelections?.[id];
      if (choice) this.selections.set(id, choice);
    }
  }

  private combatants() {
    const attack = this.game?.pendingAttack;
    return attack ? [attack.attackerId, attack.defenderId] : [];
  }

  combatStatus(revision: number) {
    return { revision, submittedPlayerIds: this.combatants().filter(id => this.selections.has(id)) };
  }

  execute(seat: PlayerId, command: OnlineCommand): Transition {
    if (this.loading.blocked) return { ok: false, error: 'Waiting for all Players to finish loading.' };
    const game = this.game;
    if (!game) return { ok: false, error: 'The battle has not started yet.' };
    if (command.type === 'combat-stack-submit') return this.submit(game, seat, command.cardInstanceIds);
    if (command.playerId !== seat || command.type === 'combat-stack-choice')
      return { ok: false, error: 'Rejected invalid or unauthorized command.' };
    if (command.type === 'finish-fyrebanks-dash') return { ok: false, error: 'Dash completion is handled by the room.' };
    if (command.type === 'wreckna-might-choice') {
      if (!command.use) return { ok: false, error: unavailable };
      return this.submit(game, seat, [], command);
    }
    if (command.type === 'immortality-phylactery-choice' && game.phase === 'choosing-combat-stack') {
      if (!immortalitySacrificeOptions(game, seat).some((object) => object.id === command.objectId)) {
        return { ok: false, error: 'That Phylactery is not available to sacrifice.' };
      }
      return this.submit(game, seat, { immortalityPhylacteryId: command.objectId });
    }

    const result = applyCommand(game, command);
    if (!result.ok) return { ok: false, error: result.error };
    const next = result.state;
    if (game.phase === 'finished' && next.phase !== 'finished') this.start(next); // Includes a drawn BO3 rematch.
    else {
      this.current = next;
      if (game.phase !== 'choosing-combat-stack' || next.phase !== game.phase) this.restoreAutomatic();
    }
    return transition(game, command, next);
  }

  // Only the room's timer can present the exact state that scheduled this action.
  finishDash(expected: GameState): Transition | undefined {
    if (this.game !== expected || expected.phase !== 'finishing-fyrebanks-dash') return;
    const result = applyCommand(expected, { type: 'finish-fyrebanks-dash', playerId: expected.activePlayerId });
    if (!result.ok) return { ok: false, error: result.error };
    this.current = result.state;
    this.restoreAutomatic();
    return { ok: true, changed: true, events: [], cues: [] };
  }

  private submit(game: GameState, seat: PlayerId, choice: CombatStackSelection, might?: GameCommand): Transition {
    const combatants = this.combatants();
    if (game.phase !== 'choosing-combat-stack' || !combatants.includes(seat)) return { ok: false, error: unavailable };
    if (hasPendingPerkChoice(game)) return { ok: false, error: 'Resolve the drawn PERK Card choice before continuing.' };
    if (this.selections.has(seat)) return { ok: false, error: 'Your Combat Stack selection is already locked.' };
    const events: LiveEvent[] = [['character-activity', { playerId: seat }]];
    if (might) {
      // Keep the paid MOV and modifier private until both players have submitted.
      const result = applyCommand(game, might);
      if (!result.ok) return { ok: false, error: result.error };
      if (result.state.phase !== 'choosing-combat-stack') {
        this.current = result.state;
        this.restoreAutomatic();
        return { ok: true, changed: true, resolved: true, events, cues: [] };
      }
      this.might = result.state;
    }
    this.selections.set(seat, choice);
    if (!combatants.every(id => this.selections.has(id))) return { ok: true, changed: false, events, cues: [] };
    // Resolution removes selections and mutates the combat even on certain failures.
    const result = resolveMultiplayerCombatStack(structuredClone(this.might ?? game), Object.fromEntries(this.selections));
    if (!result.ok) {
      this.restoreAutomatic();
      return { ok: false, retry: true, error: 'Combat Stack could not be resolved. Please choose again.' };
    }
    this.current = result.state;
    this.restoreAutomatic();
    return { ok: true, changed: true, resolved: true, events, cues: [] };
  }
}
