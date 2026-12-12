import {
  STARTING_DECKS, arenaForState, attackCardTargetInRange, canAttackTargetSquare, cardBaseValue, cardDefinition, cellLabel, effectiveAttackRange, effectiveMoveRange, hasLineOfSight, isBonusDrawSquare, isShallowWater, movementCost, movementPath,
  phaseCardCandidates, simulateGameCommand, type CardInstance, type CardTypeId, type GameCommand,
  type GameState, type GameStateWithQuestPhases, type PlayerId,
} from '../shared/game.ts';
import { interactionPlayer } from './interaction-player.ts';
import type { MerylinObservation as NagrandObservation } from './merylin-bot-observation.ts';

export type NagrandDecision = { command: GameCommand; explanation: string; evaluated: number };
export type NagrandBotProfile = {
  character: 'merylin' | 'orkk' | 'shinobi'; name: string; focus: CardTypeId[];
  priorities?: Partial<Record<CardTypeId, number>>;
  resources?: (state: GameState, id: PlayerId) => number;
  commandValue?: (before: GameState, after: GameState, command: GameCommand, id: PlayerId) => number;
  position?: (state: GameState, id: PlayerId) => number;
  candidates?: (state: GameState, id: PlayerId) => GameCommand[] | undefined;
  forecastPhases?: string[];
  forecastFinishingMoves?: boolean;
  forecastAttackingMoves?: boolean;
  forecastDashMovement?: boolean;
  forecastUnknownDraws?: boolean;
  contextualDiscards?: boolean;
  turnAwarePositioning?: boolean;
  questValue?: (state: GameState, id: PlayerId) => number;
  forecastCombatPressure?: boolean;
  settleSpentTurnMovement?: boolean;
  forecastEnemyApproach?: boolean;
  pressReadyHand?: boolean;
};

const boardCells = new Map<string, readonly { x: number; y: number }[]>();

export function botArenaCells(state: GameState) {
  const { width } = arenaForState(state);
  const key = `${width}x${state.boardSize}`;
  let cells = boardCells.get(key);
  if (!cells) {
    cells = Array.from({ length: width * state.boardSize }, (_, index) => ({ x: index % width + 1, y: Math.floor(index / width) }));
    boardCells.set(key, cells);
  }
  return cells;
}

/** Shared fair search machinery; each character supplies its own economy and tactics. */
export function createNagrandPlanner(profile: NagrandBotProfile) {
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const negative = new Set<CardTypeId>(['pinned', 'headache', 'grave-chill', 'exhaust', 'burning', 'byrning', 'panic']);
  const completionPhases = ['choosing-boomerang-target', ...(profile.forecastPhases ?? [])];
  const approachThreatCache = new Map<string, number>();
  let pressingTurn = false;

  function readyHand(state: GameState, id: PlayerId): boolean {
    const player = state.players[id];
    const minimum = state.phase === 'dashing' ? 4 : 5;
    return player.hp > 6 && player.hand.length >= minimum && player.hand.some(card => cardDefinition(card).kind === 'attack')
      && !player.hand.some(card => negative.has(card.cardId)) && !player.traitBlocked;
  }
  type LocalState = GameState & {
    combatStackSelections?: Partial<Record<PlayerId, string[]>>;
    openingSetup?: { pendingPlayerIds: PlayerId[]; focusByPlayer: Partial<Record<PlayerId, 'attack' | 'defend'>> };
  };

  function decisionPending(state: GameState, playerId: PlayerId): boolean {
    const requestedArena = (state as GameState & { arenaId?: string }).arenaId;
    if (Object.keys(state.players).length !== 2 || state.perkMode || state.series || arenaForState(state).playerCount !== 2
      || requestedArena !== undefined && requestedArena !== arenaForState(state).id) return false;
    if (state.players[playerId]?.character !== profile.character) return false;
    if (state.combatReveal && !state.phase.startsWith('choosing-') && state.pendingAttack?.combatResolutionCommitted) return !state.combatReveal.acknowledged.includes(playerId);
    if (state.phase === 'finished') return false;
    const local = state as LocalState;
    if (state.phase === 'choosing-combat-stack') return Boolean(state.pendingAttack && [state.pendingAttack.attackerId, state.pendingAttack.defenderId].includes(playerId) && local.combatStackSelections?.[playerId] === undefined);
    if (['choosing-phase-card', 'choosing-phase-three-card', 'choosing-phase-destination'].includes(state.phase)) {
      return Boolean((state as GameStateWithQuestPhases).questPhases?.phaseReward?.pendingPlayerIds.includes(playerId));
    }
    return interactionPlayer(state) === playerId;
  }

  /** Value in this character's economy, never knowledge of an enemy's hidden Cards. */
  function cardWorth(card: CardInstance): number {
    if (negative.has(card.cardId)) return -2.5;
    const definition = cardDefinition(card);
    const priorities: Partial<Record<CardTypeId, number>> = {
      'carian-stance': 5, 'windwalker-stance': 4.5, 'kamelot-stance': 4, 'spellsinger-stance': 5,
      excalibur: 5, sting: 4.5, moonlight: 4, 'decisive-block': 4.5, tactician: 3.5, redirect: 3.5,
      lightbringer: 5, frostmourne: 5.5, yamato: 4.5, oracle: 4,
    };
    return (profile.priorities ?? priorities)[card.cardId] ?? (definition.kind === 'defend' ? 2 + cardBaseValue(card) * 0.5 : definition.kind === 'attack' ? 2 + definition.value * 0.4 : 2);
  }

  /** Public movement/terrain and plausible Cards, never an enemy's private Hand.
   * Fraction of plausible Attack types that can reach after next turn's MOV. */
  function approachThreat(state: GameState, id: PlayerId): number {
    const target = state.players[id], enemy = Object.values(state.players).find(p => p.id !== id && p.hp > 0);
    if (!enemy) return 0;
    const unknown = enemy.hand.some(card => card.instanceId.startsWith('unknown-'));
    const known = enemy.hand.filter(card => !card.instanceId.startsWith('unknown-') && cardDefinition(card).kind === 'attack').map(card => card.cardId);
    const draws = enemy.deck.length ? possibleCards(state, enemy.id, 'attack')
      : enemy.discard.filter(card => cardDefinition(card).kind === 'attack').map(card => card.cardId);
    const types = [...new Set([...known, ...draws, ...(unknown ? possibleCards(state, enemy.id, 'attack') : [])])];
    if (!types.length) return 0;
    // Visible Windwalker development can extend Merylin's ordinary Free Move.
    const windwalker = enemy.character === 'merylin' ? enemy.spellEcho.findIndex(card => card?.cardId === 'windwalker-stance') : -1;
    const extra = windwalker >= 1 ? Math.max(0, 2 - (enemy.windwalkerMoveBonus ?? 0)) : windwalker === 0 && effectiveMoveRange(enemy) > 0 ? 1 : 0;
    const mobility = { ...enemy, ...(windwalker === 2 ? { windwalkerUnrestrictedMovement: true } : {}) };
    const mover = { ...mobility, movementRemaining: effectiveMoveRange(mobility) + extra };
    const key = JSON.stringify([id, arenaForState(state).id, target.position, state.elevations, state.objects, state.squareModifications,
      state.pipeFloodUntil, state.pipeTurnIndex,
      enemy, mover.movementRemaining, types]);
    const cached = approachThreatCache.get(key);
    if (cached !== undefined) return cached;
    const origins = [enemy.position, ...botArenaCells(state).filter(cell => distance(cell, enemy.position) > 0 && distance(cell, enemy.position) <= mover.movementRemaining)]
      .sort((a, b) => distance(a, enemy.position) - distance(b, enemy.position));
    const routes = new Map<string, boolean>();
    let reachable = 0;
    for (const cardId of types) {
      if (origins.some(origin => {
        if (!attackCardTargetInRange(state, mover, cardId, target.position, origin)
          || !canAttackTargetSquare(state, origin, target.position) || !hasLineOfSight(state, origin, target.position)) return false;
        const square = cellLabel(origin);
        if (!routes.has(square)) {
          const path = movementPath(state, mover, origin);
          routes.set(square, distance(origin, enemy.position) === 0 || path.length > 0 && movementCost(state, mover, path) <= mover.movementRemaining);
        }
        return routes.get(square);
      })) reachable++;
    }
    const threat = reachable / types.length;
    if (approachThreatCache.size < 512) approachThreatCache.set(key, threat);
    return threat;
  }

  function positionValue(state: GameState, id: PlayerId): number {
    const player = state.players[id]; const enemy = Object.values(state.players).find((entry) => entry.id !== id && entry.hp > 0)!;
    if (!enemy) return 0;
    const arena = arenaForState(state);
    const d = distance(player.position, enemy.position);
    const canAct = !profile.turnAwarePositioning || state.activePlayerId === id && state.phase === 'active';
    const canAttack = canAct && player.hand.some((card) => cardDefinition(card).kind === 'attack') && (player.actionsRemaining > 0 || (player.spellsingerExtraAttacks ?? 0) > 0);
    const loadedPosture = pressingTurn && player.hp > 6 && !player.traitBlocked && !player.hand.some(card => negative.has(card.cardId));
    const pursue = loadedPosture && player.hand.some(card => cardDefinition(card).kind === 'attack');
    const ideal = canAttack || pursue ? profile.character === 'merylin' && player.hand.some((card) => card.cardId === 'excalibur') ? 2 : 1 : player.hp < 8 ? effectiveAttackRange(state, enemy) + 2 : 2;
    let value = -Math.abs(d - ideal) * (pursue ? 2.2 : canAttack ? 1.3 : 0.4);
    const square = cellLabel(player.position);
    const fightingPosition = pursue && player.hand.some(card => cardDefinition(card).kind === 'attack'
      && attackCardTargetInRange(state, player, card.cardId, enemy.position)
      && hasLineOfSight(state, player.position, enemy.position) && canAttackTargetSquare(state, player.position, enemy.position));
    // A loaded, healthy Hand should buy access to combat rather than another
    // cycle of draws. Value a real attack lane, not simply standing on a hill.
    if (fightingPosition) value += 8;
    if ((state.elevations[square] ?? 0) > 0) {
      value += loadedPosture && !fightingPosition ? 0.45 : 2.3;
    }
    if (arena.bases[id].includes(square)) value += 0.7;
    // Score the future draw at a completed turn. The opportunity should not
    // displace an attack or a combat setup just because a Yellow Square is nearby.
    if (state.activePlayerId !== id && hasUsefulBonusDraw(state, id)) value += player.hand.length >= 5 ? 0.9 : 1.6;
    if (arena.id === 'pipe') {
      // Flooding costs MOV both entering and leaving water. Favor trapping the
      // enemy in a basin over spending an Action to slow ourselves.
      if (isShallowWater(state, player.position) && !player.windwalkerUnrestrictedMovement) value -= 1.7;
      if (isShallowWater(state, enemy.position) && !enemy.windwalkerUnrestrictedMovement) value += 2.4;
    }
    if (player.hp < 7 && d <= effectiveAttackRange(state, enemy)) value -= 4;
    if (profile.forecastEnemyApproach) {
      const defenders = player.hand.filter(card => cardDefinition(card).kind === 'defend').length;
      // Retreat is an option to recover a Hand, not a ban on attacking. Real
      // damage and immediate wins still come from simulated legal commands.
      const exposure = defenders === 0 ? player.hp <= 6 ? 28 : pursue ? 4 : 12 : player.hp <= 4 ? 12 / defenders : 0;
      if (exposure) value -= approachThreat(state, id) * exposure;
    }
    if (player.hand.some((card) => card.cardId === 'tactician') && botArenaCells(state).some((cell) => Math.abs(cell.x - player.position.x) + Math.abs(cell.y - player.position.y) === 1
      && (state.objects.some((object) => object.kind === 'wall-pillar' && distance(object.position, cell) === 0) || !(state.elevations[square] > 0) && state.elevations[cellLabel(cell)] > 0))) value += 1.5;
    if (player.hand.some((card) => card.cardId === 'redirect') && state.objects.some((object) => distance(player.position, object.position) === 1)) value += 0.8;
    const quest = (state as GameStateWithQuestPhases).questPhases?.currentQuest;
    if (quest?.id === 'provocateur' && state.elevations[square] > 0) value += 2;
    if (quest?.id === 'the-spy' && arena.bases[enemy.id].includes(square)) value += 2;
    if (quest?.id === 'capture-the-flag') {
      const flags = (state as GameStateWithQuestPhases).questPhases?.captureTheFlag?.flags ?? [];
      const carrying = flags.some((flag) => flag.carrierId === id);
      const goal = carrying ? arena.bases[id] : arena.bases[enemy.id];
      const goalDistance = Math.min(...goal.map((entry) => distance(player.position, { x: entry.charCodeAt(0) - 64, y: Number(entry.slice(1)) - 1 })));
      value += (carrying ? 8 : 2) - goalDistance * (carrying ? 1.5 : 0.35);
    }
    return value + (profile.position?.(state, id) ?? 0);
  }

  function hasUsefulBonusDraw(state: GameState, id: PlayerId) {
    const player = state.players[id];
    const pool = player.deck.length ? player.deck : player.discard;
    return isBonusDrawSquare(state, player.position) && pool.some(card => !negative.has(card.cardId));
  }

  function evaluate(state: GameState, id: PlayerId): number {
    const player = state.players[id]; const enemy = Object.values(state.players).find((entry) => entry.id !== id)!;
    if (player.hp <= 0 || state.phase === 'finished' && state.winner !== id) return -10000;
    if (enemy.hp <= 0 || state.phase === 'finished' && state.winner === id) return 10000;
    const quests = (state as GameStateWithQuestPhases).questPhases;
    return player.hp * 9 - enemy.hp * 8 - Math.max(0, 7 - player.hp) ** 2
      + player.hand.reduce((total, card) => total + cardWorth(card) * 0.65, 0)
      - Math.max(0, player.hand.length - 5) * 2
      + player.spellEcho.reduce((total, card, index) => total + (card ? cardWorth(card) * (0.65 + index * 0.2) : 0), 0)
      + (player.merylinSummonActive ? 3 : 0) + (player.merylinSummonedDefenseBonus ?? 0)
      + (player.barbarianNextAttackBonus ?? 0) * 1.1 + (player.spellsingerExtraAttacks ?? 0)
      + positionValue(state, id) + Math.min(6, player.movementRemaining) * 0.12
      + (profile.questValue?.(state, id) ?? (quests?.currentQuest?.progress[id] ?? 0) * 1.4)
      + (player.matchStats?.objectsDestroyed ?? 0) * (quests?.currentQuest?.id === 'the-elephant' ? 2 : 0.15)
      + enemy.hand.filter((card) => negative.has(card.cardId)).length * 0.7
      + (profile.resources?.(state, id) ?? 0);
  }

  function command(type: string, playerId: PlayerId, fields: Record<string, unknown> = {}): GameCommand {
    return { type, playerId, ...fields } as GameCommand;
  }

  /** Candidates use ONLY the sanitized observation. The rules engine rejects illegal hypotheses. */
  function candidates(state: GameState, id: PlayerId): GameCommand[] {
    const player = state.players[id]; const phase: string = state.phase;
    const make = (type: string, fields: Record<string, unknown> = {}) => command(type, id, fields);
    const specific = profile.candidates?.(state, id);
    if (specific) return specific;
    const ownCards = [...player.hand, ...player.deck, ...player.discard];
    const reward = (state as GameStateWithQuestPhases).questPhases?.phaseReward;
    if (['choosing-phase-card', 'choosing-phase-three-card', 'choosing-phase-destination'].includes(phase)
      && (reward?.playerProgress?.[id]?.selectedCardId || reward?.pendingPlayerIds[0] === id && reward?.selectedCardId)) {
      return [make('phase-card-destination', { destination: player.hand.length < 5 ? 'hand' : 'shuffle' })];
    }
    const enemies = [...Object.values(state.players).filter((entry) => entry.id !== id && entry.hp > 0).map((entry) => ({ id: entry.id, kind: 'player' })),
      ...state.objects.filter((object) => object.kind === 'spectre-replica' && object.ownerId !== id).map((object) => ({ id: object.id, kind: 'object' }))];
    if (state.combatReveal && !phase.startsWith('choosing-') && state.pendingAttack?.combatResolutionCommitted) return [make('ack-combat')];
    if (phase === 'choosing-focus' || phase === 'choosing-focus-card') return profile.focus.map((cardId) => make('choose-focus-card', { cardId }));
    if (phase === 'choosing-phase-card') return phaseCardCandidates(state, id).map((cardId) => make('phase-card-choice', { cardId }));
    if (phase === 'choosing-phase-destination') return [make('phase-card-destination', { destination: player.hand.length < 5 ? 'hand' : 'shuffle' })];
    if (phase === 'choosing-phase-three-card') return [
      ...ownCards.filter((card) => negative.has(card.cardId)).map((card) => make('phase-three-operation', { cardInstanceId: card.instanceId, operation: 'remove' })),
      ...ownCards.filter((card) => cardWorth(card) >= 4.5).map((card) => make('phase-three-operation', { cardInstanceId: card.instanceId, operation: 'duplicate' })), make('phase-three-finish'),
    ];
    if (phase === 'defending') return [
      ...player.hand.filter((card) => cardDefinition(card).kind === 'defend').map((card) => make('defend', { cardInstanceId: card.instanceId })),
      ...(player.hand.some((card) => card.cardId === 'oracle' && cardBaseValue(card) > 1)
        && player.hand.some((card) => card.cardId !== 'oracle' && cardDefinition(card).kind === 'defend') ? [make('oracle-reveal')] : []), make('pass-defense'),
    ];
    if (phase === 'choosing-combat-stack') return [make('combat-stack-choice', { cardInstanceId: null }), ...player.hand.map((card) => make('combat-stack-choice', { cardInstanceId: card.instanceId }))];
    if (phase === 'choosing-yamato-move') return [make('yamato-move', { to: null }), ...botArenaCells(state).filter((cell) => distance(cell, player.position) === 1).map((to) => make('yamato-move', { to }))];
    if (phase === 'choosing-lightbringer-swap') return [make('lightbringer-swap-decision', { swap: false }), make('lightbringer-swap-decision', { swap: true })];
    if (phase === 'choosing-frostmourne') return [make('frostmourne-decision', { use: player.hp > 4 })];
    if (phase === 'choosing-kamelot-removal') return [
      ...ownCards.filter((card) => negative.has(card.cardId)).map((card) => make('kamelot-remove', { cardInstanceId: card.instanceId })), make('kamelot-remove', { cardInstanceId: null }),
    ];
    if (phase === 'choosing-spellsinger-discard') return player.discard.map((card) => make('spellsinger-discard', { cardInstanceId: card.instanceId }));
    if (phase === 'choosing-sweet-potato') return ['heal', 'cleanse'].map((choice) => make('sweet-potato-choice', { choice }));
    if (phase === 'choosing-blessed-prayer-discard') return [
      ...player.hand.filter((card) => negative.has(card.cardId)).map((card) => make('spectre-status-choice', { cardInstanceId: card.instanceId })),
      make('spectre-status-choice', { cardInstanceId: null }),
    ];
    if (phase === 'choosing-boomerang-target') {
      const targets = enemies.map((target) => make('boomerang-target', { targetId: target.id, targetKind: target.kind === 'player' ? 'player' : 'replica' }))
        .filter(cmd => simulate(state, cmd) !== null);
      return targets.length ? targets : [make('cancel-targeting')];
    }
    if (phase === 'choosing-fireball-target') return enemies.map((target) => make('fireball-target', { targetId: target.id, targetKind: target.kind === 'player' ? 'player' : 'replica' }));
    if (phase === 'choosing-portal-target') return botArenaCells(state).map((to) => make('portal-teleport', { to }));
    if (phase === 'choosing-weaver-story') return [make('weaver-choice', { choice: 'draw' }), ...player.hand.map((card) => make('weaver-choice', { choice: 'discard', cardInstanceId: card.instanceId }))];
    if (phase === 'mana-blast-offer') return state.pendingAttack?.feedSpiritOffered
      ? [make('feed-spirit-decision', { cardInstanceId: null }), ...player.hand.map((card) => make('feed-spirit-decision', { cardInstanceId: card.instanceId }))]
      : [make('mana-blast-refuse'), ...player.hand.map((card) => make('mana-blast-discard', { cardInstanceId: card.instanceId }))];
    if (phase === 'choosing-mockingjay-defense') return [make('mockingjay-defense-choice', { choice: 'draw' }), make('mockingjay-defense-choice', { choice: 'discard' })];
    const discards: Record<string, string> = {
      'choosing-end-discard': 'discard-card', 'choosing-guard-discard': 'discard-card', 'choosing-dash-discard': 'discard-card',
      'choosing-hot-potato-discard': 'discard-card', 'choosing-force-disarm-discard': 'force-disarm-discard',
      'choosing-flurry-enemy-discard': 'flurry-enemy-discard', 'choosing-grimoire-discard': 'grimoire-discard',
      'choosing-mind-tricks-enemy-discard': 'mind-tricks-enemy-discard', 'choosing-shadow-barter-discard': 'shadow-barter-discard',
      'choosing-decay-discard': 'decay-discard', 'choosing-sap-defend': 'sap-defend-reveal',
    };
    if (discards[phase]) return [...player.hand.map((card) => make(discards[phase], { cardInstanceId: card.instanceId })), ...(phase === 'choosing-end-discard' ? [make('end-turn')] : [])];
    const decisions: Record<string, string> = {
      'choosing-exhaust': 'exhaust-decision', 'choosing-vicious-mockery': 'vicious-mockery-decision',
      'choosing-mythril-helmet': state.pendingAttack?.blessingShieldApplied === undefined ? 'blessing-shield-decision' : 'mythril-helmet-decision',
      'choosing-blessing-faith': 'blessing-faith-decision',
    };
    if (decisions[phase]) return [make(decisions[phase], { use: false }), make(decisions[phase], { use: true })];
    if (!['active', 'dashing'].includes(phase)) return [];
    const moves = player.movementRemaining > 0 ? botArenaCells(state).filter((cell) => distance(cell, player.position) > 0 && distance(cell, player.position) <= player.movementRemaining)
      .filter((cell) => {
        const route = movementPath(state, player, cell);
        return route.length > 0 && movementCost(state, player, route) <= player.movementRemaining;
      }).map((to) => make('move', { to })) : [];
    if (phase === 'dashing') return [...moves, make('end-turn')];
    return [
      ...(!player.freeMoveUsed ? [make('free-move')] : []),
      ...player.hand.flatMap((card): GameCommand[] => {
        const definition = cardDefinition(card);
        if (definition.kind === 'attack') return [...enemies, ...state.objects.filter((object) => object.kind !== 'spectre-replica').map((object) => ({ id: object.id, kind: 'object' }))]
          .map((target) => make('attack', { cardInstanceId: card.instanceId, targetId: target.id, targetKind: target.kind }));
        if (definition.kind === 'perk') return [make('play-perk', { cardInstanceId: card.instanceId, destination: 'direct' }), ...[1, 2, 3].map((echoPosition) => make('play-perk', { cardInstanceId: card.instanceId, destination: 'echo', echoPosition, replaceExisting: true }))];
        if (definition.kind === 'free-action') return [make('play-free-action', { cardInstanceId: card.instanceId })];
        if (negative.has(card.cardId)) return [make('remove-status', { cardInstanceId: card.instanceId })];
        return [];
      }),
      ...player.spellEcho.flatMap((card, index) => card ? [make('use-echo-perk', { position: index + 1 })] : []),
      ...state.objects.filter(object => object.kind === 'pipe-button' && distance(player.position, object.position) === 1)
        .map(button => make('press-pipe-button', { buttonId: button.id })),
      ...moves, make('guard'), make('dash'), make('end-turn'),
    ];
  }

  function simulate(state: GameState, cmd: GameCommand): GameState | null {
    const result = simulateGameCommand(state, cmd);
    return result.ok ? result.state : null;
  }

  function hasShinobiTraversal(state: GameState, id: PlayerId): boolean {
    return profile.character === 'shinobi' && (state.phase === 'dance-through' || state.phase === 'double-jump')
      && interactionPlayer(state) === id;
  }

  function finishShinobiTraversal(state: GameState, id: PlayerId): GameState {
    const moves = candidates(state, id).flatMap(cmd => {
      const next = simulate(state, cmd);
      return next ? [{ next, score: evaluate(next, id) + (next.danceThrough?.enemyUnderfoot || next.doubleJump?.enemyUnderfoot ? 4 : 0) }] : [];
    }).sort((a, b) => b.score - a.score);
    let best = state;
    let score = -Infinity;
    let continued = 0;
    for (const { next } of moves) {
      const continuing = hasShinobiTraversal(next, id);
      if (continuing && continued >= 3) continue;
      const complete = continuing ? finishShinobiTraversal(next, id) : next;
      if (hasShinobiTraversal(complete, id)) continue;
      if (continuing) continued++;
      const value = evaluate(complete, id);
      if (value > score) { best = complete; score = value; }
    }
    return best;
  }

  /** Forecast only a hypothesis. Live hidden Cards never enter this function. */
  function resolveForecast(state: GameState, id: PlayerId, depth = 0): GameState {
    let current = state;
    for (let count = 0; count < 16; count++) {
      if (current.combatReveal?.deferredAfterCombatState) {
        const resolved = JSON.parse(current.combatReveal.deferredAfterCombatState) as GameState;
        return hasShinobiTraversal(resolved, id) ? finishShinobiTraversal(resolved, id) : resolved;
      }
      if (hasShinobiTraversal(current, id)) return finishShinobiTraversal(current, id);
      // A Guard draw is provisional: pay its discard and resolve the actual
      // turn end before comparing it with Dash or simply ending the turn.
      if (profile.forecastFinishingMoves && current.activePlayerId === id
        && ['choosing-guard-discard', 'choosing-dash-discard', 'choosing-end-discard', 'choosing-hot-potato-discard'].includes(current.phase)) {
        const player = current.players[id];
        const payments = current.phase === 'choosing-end-discard' && player.hand.length <= 5
          ? [command('end-turn', id)]
          : [...player.hand].sort((a, b) => {
            if (!profile.contextualDiscards) return cardWorth(a) - cardWorth(b);
            const without = (instanceId: string) => evaluate({ ...current, players: { ...current.players,
              [id]: { ...player, hand: player.hand.filter(card => card.instanceId !== instanceId) } } }, id);
            return without(b.instanceId) - without(a.instanceId);
          })
            .map((card) => command('discard-card', id, { cardInstanceId: card.instanceId }));
        const next = payments.map((cmd) => simulate(current, cmd)).find((result) => result !== null);
        if (!next) break;
        current = next; continue;
      }
      // Compare completed Dash relocations with simply waiting for turn-end
      // cleanup, rather than treating extra unspent Dash MOV as a reward.
      if (profile.forecastDashMovement && current.activePlayerId === id && current.phase === 'dashing' && depth < 3) {
        const routes = candidates(current, id).flatMap((cmd) => {
          const moved = simulate(current, cmd);
          if (!moved) return [];
          const finished = moved.phase === 'dashing' ? simulate(moved, command('end-turn', id)) : moved;
          return finished ? [resolveForecast(finished, id, depth + 1)] : [];
        });
        const best = routes.sort((a, b) => evaluate(b, id) - evaluate(a, id))[0];
        if (!best) break;
        current = best; continue;
      }
      if (current.phase === 'choosing-combat-stack' && current.pendingAttack) {
        const local = current as LocalState;
        const actor = [current.pendingAttack.attackerId, current.pendingAttack.defenderId].find((actorId) => local.combatStackSelections?.[actorId] === undefined);
        if (!actor) break;
        const next = simulate(current, command('combat-stack-choice', actor, { cardInstanceId: null }));
        if (!next) break; current = next; continue;
      }
      // Resolve bounded positional choices so their actual Card effects influence scoring.
      if (['choosing-yamato-move', 'choosing-lightbringer-swap', 'choosing-frostmourne', ...completionPhases].includes(current.phase as string) && interactionPlayer(current) === id) {
        // Cancellation recovers an already-open prompt, but is not a successful
        // completion when deciding whether to play that Card in the first place.
        const choices = candidates(current, id).filter(cmd => cmd.type !== 'cancel-targeting')
          .map((cmd) => simulate(current, cmd)).filter((next): next is GameState => Boolean(next))
          .map((next) => depth < 3 && completionPhases.includes(next.phase) ? resolveForecast(next, id, depth + 1) : next)
          .filter(next => profile.character !== 'shinobi' || !completionPhases.includes(next.phase) || interactionPlayer(next) !== id);
        const next = choices.sort((a, b) => evaluate(b, id) - evaluate(a, id))[0];
        if (!next) break; current = next; continue;
      }
      break;
    }
    return current;
  }

  function possibleCards(state: GameState, enemyId: PlayerId, kind: 'attack' | 'defend'): CardTypeId[] {
    const definition = STARTING_DECKS[state.players[enemyId].character as keyof typeof STARTING_DECKS];
    const ids = definition ? [...definition.defaults, ...definition.attackFocus, ...definition.defendFocus] : ['attack-2', 'attack-3', 'defend-1'] as CardTypeId[];
    const available = [...new Set(ids)].filter((cardId) => cardDefinition({ cardId, instanceId: '' }).kind === kind);
    return available.sort((a, b) => cardDefinition({ cardId: a, instanceId: '' }).value - cardDefinition({ cardId: b, instanceId: '' }).value);
  }

  function pressureApproaches(state: GameState, id: PlayerId): GameState[] {
    const player = state.players[id], enemy = Object.values(state.players).find(p => p.id !== id && p.hp > 0);
    if (!enemy || player.actionsRemaining <= 0) return [];
    return candidates(state, id).filter((cmd): cmd is Extract<GameCommand, { type: 'move' }> => cmd.type === 'move'
      && distance(cmd.to, enemy.position) <= effectiveAttackRange(state, player))
      .map(cmd => simulate(state, cmd)).filter((next): next is GameState => Boolean(next && next.activePlayerId === id && next.phase === 'active'))
      .sort((a, b) => b.players[id].movementRemaining - a.players[id].movementRemaining || positionValue(b, id) - positionValue(a, id)).slice(0, 3);
  }

  function pressureWindow(state: GameState, id: PlayerId): boolean {
    // Two Attacks can threaten more than six HP when Orkk already has Rage.
    // Keep the expensive continuation bounded to a plausible finishing window.
    const reach = Math.max(6, state.players[id].rageStacks + 5);
    return Boolean(profile.forecastCombatPressure && (pressingTurn || Object.values(state.players).some(p => p.id !== id && p.hp > 0 && p.hp <= reach)));
  }

  /** Complete a defensive sidestep and one further Attack using only public
   * hypotheses. The defender chooses the Yamato route least useful to us. */
  function pressureAttackValue(declared: GameState, id: PlayerId, followups: number): number {
    const pending = declared.pendingAttack;
    if (!pending) return evaluate(resolveForecast(declared, id), id);
    const defenderId = pending.defenderId, defender = declared.players[defenderId];
    const unknown = defender.hand.filter(card => card.instanceId.startsWith('unknown-'));
    const known = defender.hand.filter(card => !card.instanceId.startsWith('unknown-') && cardDefinition(card).kind === 'defend');
    const types = possibleCards(declared, defenderId, 'defend');
    const sampled = new Set<CardTypeId>([types[Math.floor(types.length / 2)], types.at(-1)!]);
    if (defender.character === 'merylin') sampled.add('yamato');
    // A hypothetical defense spends one unknown slot; do not invent another
    // copy of that same sampled Card after it has gone to Discard.
    const consumed = new Set(defender.discard.filter(card => card.instanceId.startsWith('pressure-defense-')).map(card => card.cardId));
    const defenses: (string | CardTypeId | null)[] = [null, ...known.map(card => card.instanceId),
      ...(unknown.length ? [...sampled].filter(cardId => cardId && !consumed.has(cardId) && !known.some(card => card.cardId === cardId)) : [])];
    const continuation = (state: GameState): number => {
      const complete = resolveForecast(state, id);
      let best = evaluate(complete, id);
      if (followups <= 0 || complete.phase !== 'active' || complete.activePlayerId !== id
        || complete.players[id].hp <= 0 || complete.players[defenderId].hp <= 0 || complete.players[id].actionsRemaining <= 0) return best;
      for (const position of [complete, ...pressureApproaches(complete, id)]) {
        const attacks = position.players[id].hand.filter(card => cardDefinition(card).kind === 'attack')
          .sort((a, b) => cardWorth(b) - cardWorth(a)).slice(0, 3);
        for (const card of attacks) {
          const next = simulate(position, command('attack', id, { cardInstanceId: card.instanceId, targetId: defenderId, targetKind: 'player' }));
          if (next) best = Math.max(best, pressureAttackValue(resolveForecast(next, id), id, followups - 1) - 0.35);
        }
      }
      return best;
    };
    const values: number[] = [];
    for (const defense of defenses) {
      const hypothesis = structuredClone(declared);
      let instanceId = defense;
      if (defense && !known.some(card => card.instanceId === defense)) {
        const slot = hypothesis.players[defenderId].hand.findIndex(card => card.instanceId === unknown[0]?.instanceId);
        if (slot < 0) continue;
        instanceId = `pressure-defense-${defenderId}-${hypothesis.players[defenderId].discard.length}`;
        hypothesis.players[defenderId].hand[slot] = { instanceId, cardId: defense as CardTypeId };
      }
      const result = simulate(hypothesis, instanceId ? command('defend', defenderId, { cardInstanceId: instanceId }) : command('pass-defense', defenderId));
      if (!result) continue;
      if ((result.phase as string) === 'choosing-yamato-move') {
        const routes = candidates(result, defenderId).map(cmd => simulate(result, cmd)).filter((next): next is GameState => Boolean(next));
        if (routes.length) values.push(Math.min(...routes.map(continuation)));
      } else values.push(continuation(result));
    }
    // Revealed defenses are available decisions, not random hidden draws.
    return values.length ? known.length ? Math.min(...values) : values.reduce((sum, value) => sum + value, 0) / values.length : evaluate(declared, id);
  }

  function scoredTransition(observation: NagrandObservation, cmd: GameCommand, allowFollowup = true): { state: GameState; score: number; speculativeDraw?: boolean } | null {
    const { state, playerId: id } = observation;
    const simulated = simulate(state, cmd);
    if (!simulated) return null;
    // Never enter a mandatory targeting sequence with no completable legal choice
    // (for example, a diagonal Kyk target already at the board corner).
    let completedChoice: GameState | undefined;
    if (completionPhases.includes(simulated.phase) || hasShinobiTraversal(simulated, id)) {
      completedChoice = resolveForecast(simulated, id);
      if (hasShinobiTraversal(completedChoice, id) || completionPhases.includes(completedChoice.phase) && interactionPlayer(completedChoice) === id) return null;
    }
    let score: number;
    const player = state.players[id];
    // Canonical sorting hides draw order, but its last Card is not a prediction.
    // Average public Deck composition for one-Card draw decisions, then replan
    // from the actual Hand instead of extending one invented draw in the beam.
    const usedPerk = cmd.type === 'use-echo-perk' ? player.spellEcho[cmd.position - 1]
      : cmd.type === 'play-perk' && cmd.destination === 'direct' ? player.hand.find(card => card.instanceId === cmd.cardInstanceId) : undefined;
    const unknownDraw = profile.forecastUnknownDraws && (['free-move', 'guard'].includes(cmd.type) || usedPerk?.cardId === 'higround-advantage')
      && !player.knownTopCardId && !player.knownTopCardIds?.length;
    const drawTypes = unknownDraw ? [...new Set(player.deck.map(card => card.cardId))].sort() : [];
    const speculativeDraw = drawTypes.length > 1;
    const drawValue = (result: GameState) => {
      const actor = result.players[id];
      const finishMove = profile.forecastFinishingMoves && cmd.type === 'move' && result.activePlayerId === id
        && (result.phase === 'dashing' || (!profile.settleSpentTurnMovement && result.phase === 'active' && actor.freeMoveUsed && actor.actionsRemaining === 0));
      if (finishMove) {
        const ended = simulate(result, command('end-turn', id));
        return evaluate(resolveForecast(ended ?? result, id), id);
      }
      if (profile.settleSpentTurnMovement && cmd.type === 'move' && result.phase === 'active'
        && result.activePlayerId === id && result.players[id].actionsRemaining <= 0) {
        // A move with no Actions left must be worth its eventual turn end.
        // Otherwise retaining Rage/Echo for one more transient state makes
        // moving out and back look better than paying unavoidable cleanup.
        const finishes = ['end-turn', 'guard'].map(type => scoredTransition(
          { state: result, playerId: id, hiddenAttack: false }, command(type, id), false));
        const scores = finishes.filter((next): next is NonNullable<typeof next> => Boolean(next)).map(next => next.score);
        if (scores.length) return Math.max(...scores);
      }
      const immediate = evaluate(resolveForecast(result, id), id);
      if (!profile.forecastUnknownDraws || cmd.type !== 'free-move' || result.activePlayerId !== id || result.phase !== 'active') return immediate;
      // Drawing does not forfeit the option to finish and advance Echo. Compare
      // both real outcomes instead of crediting that development only to End.
      const ended = simulate(result, command('end-turn', id));
      let best = ended ? Math.max(immediate, evaluate(resolveForecast(ended, id), id)) : immediate;
      if (actor.actionsRemaining > 0 && actor.hand.some(card => cardDefinition(card).kind === 'attack')) {
        const enemy = Object.values(result.players).find(p => p.id !== id && p.hp > 0);
        if (enemy) {
          // Free Move -> approach -> Attack needs one more decision than the
          // ordinary beam. Bound that option to three legal melee approaches.
          const approaches = profile.forecastCombatPressure ? pressureApproaches(result, id) : candidates(result, id).filter((candidate): candidate is Extract<GameCommand, { type: 'move' }> => candidate.type === 'move'
            && distance(candidate.to, enemy.position) <= effectiveAttackRange(result, actor))
            .map(candidate => simulate(result, candidate)).filter((next): next is GameState => Boolean(next))
            .sort((a, b) => positionValue(b, id) - positionValue(a, id)).slice(0, 3);
          for (const next of [result, ...approaches]) {
            for (const card of next.players[id].hand.filter(card => cardDefinition(card).kind === 'attack')) {
              const attack = scoredTransition({ state: next, playerId: id, hiddenAttack: false },
                command('attack', id, { cardInstanceId: card.instanceId, targetId: enemy.id, targetKind: 'player' }), false);
              if (attack) best = Math.max(best, attack.score - (next === result ? 0.2 : 0.35));
            }
            if (profile.forecastCombatPressure && !next.players[id].perkUsed) {
              for (let slot = 1; slot <= 3; slot++) {
                const card = next.players[id].spellEcho[slot - 1];
                if (!card || !['kyk', 'arkane-arow'].includes(card.cardId)) continue;
                const perk = scoredTransition({ state: next, playerId: id, hiddenAttack: false }, command('use-echo-perk', id, { position: slot }), false);
                if (perk) best = Math.max(best, perk.score - 0.35);
              }
            }
          }
        }
      }
      return best;
    };
    if (speculativeDraw) {
      let total = 0, weight = 0;
      for (const cardId of drawTypes) {
        const cards = player.deck.filter(card => card.cardId === cardId), top = cards[0];
        const hypothesis = { ...state, players: { ...state.players,
          [id]: { ...player, deck: [...player.deck.filter(card => card.instanceId !== top.instanceId), top] } } };
        const result = simulate(hypothesis, cmd);
        if (result) { total += drawValue(result) * cards.length; weight += cards.length; }
      }
      score = weight ? total / weight : evaluate(resolveForecast(simulated, id), id);
    } else if (cmd.type === 'attack' && simulated.pendingAttack && !simulated.combatReveal) {
      const declared = resolveForecast(simulated, id);
      const defenderId = declared.pendingAttack?.defenderId ?? simulated.pendingAttack.defenderId;
      if (pressureWindow(state, id) && (!cmd.targetKind || cmd.targetKind === 'player')) {
        score = pressureAttackValue(declared, id, allowFollowup ? 1 : 0);
      } else {
      const defenses = possibleCards(state, defenderId, 'defend');
      const scenarios: (CardTypeId | null)[] = [null];
      if (state.players[defenderId].hand.length) scenarios.push(defenses[Math.floor(defenses.length / 2)] ?? 'defend-1', defenses.at(-1) ?? 'defend-1');
      const scores = scenarios.map((cardId) => {
        const copy = structuredClone(declared);
        if (cardId) copy.players[defenderId].hand.push({ instanceId: 'hypothesis-defense', cardId });
        const result = simulate(copy, cardId ? command('defend', defenderId, { cardInstanceId: 'hypothesis-defense' }) : command('pass-defense', defenderId));
        return evaluate(result ? resolveForecast(result, id) : copy, id);
      });
      score = scores.reduce((sum, value) => sum + value, 0) / scores.length;
      }
    } else if (observation.hiddenAttack && ['defend', 'pass-defense', 'oracle-reveal', 'yamato-move', 'flurry-pay', 'flurry-decline'].includes(cmd.type) && state.pendingAttack) {
      const attacks = possibleCards(state, state.pendingAttack.attackerId, 'attack');
      const scenarios = [attacks[0], attacks[Math.floor(attacks.length / 2)], attacks.at(-1)].filter((cardId): cardId is CardTypeId => Boolean(cardId));
      const scores = scenarios.map((cardId) => {
        const copy = structuredClone(state); const pending = copy.pendingAttack!;
        pending.cardId = cardId;
        const attacker = copy.players[pending.attackerId];
        pending.attackValue = cardDefinition({ cardId, instanceId: '' }).value + (attacker.character === 'orkk' ? attacker.rageStacks : 0)
          + Number(attacker.character === 'shinobi' && attacker.lightsaberBuff && !attacker.traitBlocked)
          + (copy.elevations[cellLabel(attacker.position)] > 0 && !(copy.elevations[cellLabel(copy.players[id].position)] > 0) ? 1 : 0);
        const result = simulate(copy, cmd);
        return evaluate(result ? resolveForecast(result, id) : copy, id);
      });
      score = scores.reduce((sum, value) => sum + value, 0) / Math.max(1, scores.length);
      if (cmd.type === 'oracle-reveal') score -= 0.5; // Information has value, but revealing is not free defense.
    } else score = drawValue(completedChoice ?? simulated);
    // Choices that add Cards to the Deck have value even before the next draw.
    if (cmd.type === 'choose-focus-card' || cmd.type === 'phase-card-choice') score += cardWorth({ instanceId: '', cardId: cmd.cardId }) * 2;
    if (cmd.type === 'phase-three-operation') score += cmd.operation === 'remove' ? 4 : 2;
    if (cmd.type === 'dash') score -= 0.6;
    if (cmd.type === 'press-pipe-button') score -= 0.7; // A Flood is worth an Action only when it changes the position.
    if (cmd.type === 'move') {
      score -= 0.15;
      if (pressingTurn && state.phase === 'dashing') {
        const enemy = Object.values(state.players).find(p => p.id !== id && p.hp > 0);
        // Completed Dash forecasts can tie despite a pointless intermediate
        // detour. Prefer immediate progress toward the same combat lane.
        if (enemy) score += (distance(player.position, enemy.position) - distance(simulated.players[id].position, enemy.position)) * 0.04;
      }
    }
    score += profile.commandValue?.(state, simulated, cmd, id) ?? 0;
    return { state: profile.character === 'shinobi' && completedChoice ? completedChoice : simulated, score, speculativeDraw };
  }

  /** Receding-horizon beam search: execute only its first command, then observe again. */
  function choose(observation: NagrandObservation): NagrandDecision | null {
    const { state, playerId } = observation;
    if (!decisionPending(state, playerId)) return null;
    approachThreatCache.clear();
    pressingTurn = Boolean(profile.pressReadyHand && ['active', 'dashing', 'choosing-dash-discard'].includes(state.phase) && readyHand(state, playerId));
    let evaluated = 0;
    const choices = candidates(state, playerId).flatMap((cmd) => {
      evaluated++;
      const result = scoredTransition(observation, cmd);
      return result ? [{ ...result, command: cmd }] : [];
    }).sort((a, b) => b.score - a.score);
    if (!choices.length) return observation.canCancelForceTargeting ? {
      command: command('cancel-targeting', playerId), explanation: `${profile.name} · no legal Force target`, evaluated,
    } : null;
    const beam = choices.slice(0, 5);
    // An approach can look worse in isolation, especially at low HP. Check
    // player attacks from outside the beam before discarding those moves.
    // Keep the local critical-HP retreat policy unless a finishing window is
    // open; retain upstream's wider Attack search for ordinary pressure.
    const searchAttackingMoves = profile.forecastAttackingMoves
      && (!profile.forecastEnemyApproach || state.players[playerId].hp > 4 || pressureWindow(state, playerId));
    const attackingMoves = searchAttackingMoves ? choices.slice(5).filter((choice) => choice.command.type === 'move'
      && choice.state.phase === 'active' && choice.state.players[playerId].actionsRemaining > 0) : [];
    const tacticalMoves = new Set(attackingMoves);
    // Search one further decision only while we still control this ordinary turn.
    if (pressureWindow(state, playerId) && state.phase === 'active') {
      const approaches = pressureApproaches(state, playerId);
      for (const approach of approaches) {
        const choice = choices.find(c => c.command.type === 'move' && distance(c.command.to, approach.players[playerId].position) === 0);
        if (choice && !beam.includes(choice)) beam.push(choice);
      }
    }
    for (const choice of new Set([...beam, ...attackingMoves])) {
      if (choice.speculativeDraw) continue;
      if (!['active', 'dashing'].includes(choice.state.phase) || choice.state.activePlayerId !== playerId || choice.state.combatReveal) continue;
      const nextObservation = { state: choice.state, playerId, hiddenAttack: false };
      let best = choice.score;
      const firstCommandValue = profile.commandValue?.(state, choice.state, choice.command, playerId) ?? 0;
      for (const cmd of candidates(choice.state, playerId)) {
        if (cmd.type === 'move' && choice.command.type === 'move') continue;
        if (tacticalMoves.has(choice) && (cmd.type !== 'attack' || cmd.targetKind !== 'player')) continue;
        evaluated++;
        const next = scoredTransition(nextObservation, cmd);
        if (next) best = Math.max(best, next.score + firstCommandValue - 0.2);
      }
      choice.score = best;
    }
    choices.sort((a, b) => b.score - a.score);
    const first = choices[0];
    let best = first;
    const player = state.players[playerId];
    const finishInPlace = (position: GameState) => {
      const ended = position.activePlayerId === playerId && ['active', 'dashing'].includes(position.phase)
        ? simulate(position, command('end-turn', playerId)) : null;
      return resolveForecast(ended ?? position, playerId);
    };
    const onYellow = hasUsefulBonusDraw(state, playerId);
    const finalMove = first.command.type === 'move' && (state.phase === 'dashing'
      || player.freeMoveUsed && player.actionsRemaining <= 0 && !player.spellsingerExtraAttacks)
      && Object.values(state.players).every(enemy => enemy.id === playerId || first.state.players[enemy.id].hp >= enemy.hp);
    const closing = (['guard', 'end-turn'].includes(first.command.type) || finalMove)
      && ['active', 'dashing'].includes(state.phase);
    const yellowMoves = closing && !onYellow && best.state.winner !== playerId
      ? choices.filter(choice => choice.command.type === 'move' && hasUsefulBonusDraw(choice.state, playerId)) : [];
    if (yellowMoves.length) {
      const closingPlayer = finishInPlace(best.state).players[playerId];
      const vulnerable = player.hp <= 6;
      const closingThreat = vulnerable ? approachThreat(finishInPlace(first.state), playerId) : 0;
      const safeYellow = yellowMoves.find(choice => {
        if (finalMove && first.score - choice.score > 5) return false;
        const moved = choice.state.players[playerId];
        const baseline = choice.state.activePlayerId === playerId ? player : closingPlayer;
        if (moved.hp <= 0 || moved.hp < baseline.hp) return false;
        if (moved.hand.filter(card => negative.has(card.cardId)).length > baseline.hand.filter(card => negative.has(card.cardId)).length) return false;
        return !vulnerable || approachThreat(finishInPlace(choice.state), playerId) <= closingThreat;
      });
      if (safeYellow) best = safeYellow;
    }
    // Apply the same Yellow preference to staying put. Otherwise one decision
    // can step onto Yellow and the next can spend Dash MOV undoing that move.
    const paidDash = first.command.type === 'dash' && !player.hand.some(card => negative.has(card.cardId));
    if (onYellow && (finalMove || paidDash) && best.state.winner !== playerId) {
      const finishing = choices.find(choice => (choice.command.type === 'end-turn' || choice.command.type === 'guard') && first.score - choice.score <= 5);
      if (finishing) {
        const stayed = finishInPlace(finishing.state);
        const betterRoute = player.hp <= 6 && approachThreat(stayed, playerId) > approachThreat(finishInPlace(first.state), playerId);
        if (!betterRoute && stayed.players[playerId].hp >= player.hp) best = finishing;
      }
    }
    const reason = best !== first ? 'Yellow Square for the next-turn draw' : `tactical score ${best.score.toFixed(1)}`;
    return { command: best.command, explanation: `${profile.name} · ${best.command.type.replaceAll('-', ' ')} · ${reason}`, evaluated };
  }
  return { choose, decisionPending, candidates };
}
