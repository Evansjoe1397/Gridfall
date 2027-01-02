import {
  STARTING_DECKS, activeWrecknaPhylactery, attackLensesForTarget, flameAbsorptionSources, isBurningCard, isFyrebanksPiloting, applicableCombatCardInstanceIds, bakDoorDestinations, arenaForState, baseSquareAt, arkaneArowPath, blinkDestinationValid, blinkHandCostEligible, canRevealWithOracle, requiredOracleDefenses, attackCardTargetInRange, canDefendInsideTomb, canAttackTargetSquare, canDrawSquareBonus, cardBaseValue, cardDefinition, defenseCardValueBonus, cellLabel, directAttackReaches, effectiveAttackRange, effectiveMoveRange, finalChampionCombatBonus, hasLineOfSight, isCardRevealedToOpponents, lightsaberStackCount, isImmovableObject, isShallowWater, movementCost, movementPath, pinnedCount,
  immortalitySacrificeOptions, phaseCardCandidates, prepareOracleDefense, simulateGameCommand, type CardInstance, type CardTypeId, type GameCommand,
  type GameState, type GameStateWithCombatStack, type GameStateWithQuestPhases, type PlayerId,
} from '../shared/game.ts';
import { interactionPlayer } from './interaction-player.ts';
import type { MerylinObservation as NagrandObservation } from './merylin-bot-observation.ts';

export type NagrandDecision = { command: GameCommand; explanation: string; evaluated: number };
/** A Square this turn's MOV can reach, with every move that leads there. */
export type BotRoute = { state: GameState; commands: GameCommand[] };
export type BotTools = { threat: (state: GameState, id: PlayerId, enemy: GameState['players'][PlayerId]) => number };
export type NagrandBotProfile = {
  character: 'merylin' | 'orkk' | 'shinobi' | 'magician' | 'john-christ' | 'fyrebanks' | 'wreckna'; name: string; focus: CardTypeId[];
  priorities?: Partial<Record<CardTypeId, number>>;
  focusAgainst?: Partial<Record<GameState['players'][PlayerId]['character'], CardTypeId>>;
  resources?: (state: GameState, id: PlayerId) => number;
  commandValue?: (before: GameState, after: GameState, command: GameCommand, id: PlayerId) => number;
  position?: (state: GameState, id: PlayerId, tools: BotTools) => number;
  /** Multi-step movement the ordinary walk cannot express, such as free steps through linked Tombs. */
  routes?: (state: GameState, id: PlayerId) => BotRoute[];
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

const plausibleCards = new Map<string, CardTypeId[]>();
const boardCells = new Map<string, readonly { x: number; y: number }[]>();
const winScore = 10_000;

/** Free steps still take time to watch, so each one has to earn its place. */
const routeStep = 0.5;

/** Long turns can fill a cache. Start over instead of computing everything again for the rest of the decision. */
function remember<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.size >= 4096) cache.clear();
  cache.set(key, value);
}
function highest<T>(options: T[], score: (option: T) => number): T | undefined {
  let best: T | undefined, bestScore = -Infinity;
  for (const option of options) {
    const value = score(option);
    if (best === undefined || value > bestScore) { best = option; bestScore = value; }
  }
  return best;
}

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
  const completionPhases = ['choosing-boomerang-target', 'choosing-portal-target', 'choosing-sweet-potato', 'choosing-fireball-target', ...(profile.forecastPhases ?? [])];
  const approachThreatCache = new Map<string, number>();
  const enemyWalks = new Map<string, Map<string, boolean>>();
  const objectKeys = new WeakMap<object, string>();
  const elevationKeys = new WeakMap<object, string>();
  const routeCache = new Map<string, BotRoute[]>();
  const settleCache = new Map<string, number>();
  // Steps between linked Tombs are free, so remember the positions already left this turn.
  const departed = new Set<string>();
  let departedTurn = '';
  const standing = (state: GameState, id: PlayerId) => {
    const player = state.players[id];
    return JSON.stringify([state.phase, player.position, player.wrecknaInsideTombId, player.movementRemaining, player.actionsRemaining, player.spellsingerExtraAttacks,
      player.freeMoveUsed, player.perkUsed, player.hp, player.hand.map(card => card.instanceId), state.objects.map(object => [object.id, object.position, object.hp, object.phylacteryType]),
      Object.values(state.players).filter(other => other.id !== id).map(other => [other.position, other.hp])]);
  };
  const tools: BotTools = { threat: (state, id, enemy) => approachThreat(state, id, enemy) };
  let pressingTurn = false;
  let rivalHitPointWeight = 8;
  // Fixed for one decision, so wounding Wreckna never looks worse for raising the stakes.
  const lichUrgency = new Map<PlayerId, number>();

  function readyHand(state: GameState, id: PlayerId): boolean {
    const player = state.players[id];
    const minimum = state.phase === 'dashing' ? 4 : 5;
    return player.hp > 6 && player.hand.length >= minimum && player.hand.some(card => cardDefinition(card).kind === 'attack')
      && !player.hand.some(card => negative.has(card.cardId)) && !player.traitBlocked;
  }
  type LocalState = GameStateWithCombatStack & {
    openingSetup?: { pendingPlayerIds: PlayerId[]; focusByPlayer: Partial<Record<PlayerId, 'attack' | 'defend'>> };
  };

  function awaitingCombatAck(state: GameState) {
    // A Yamato escape skips combat resolution, but the result still has to
    // close before another action can survive the deferred state transition.
    const { combatReveal, pendingAttack, phase } = state;
    return combatReveal && pendingAttack && !phase.startsWith('choosing-')
      && (pendingAttack.combatResolutionCommitted || 'forfeitReason' in combatReveal)
      ? { combatReveal, pendingAttack } : null;
  }

  function decisionPending(state: GameState, playerId: PlayerId): boolean {
    const requestedArena = (state as GameState & { arenaId?: string }).arenaId;
    const arena = arenaForState(state);
    if (Object.keys(state.players).length !== arena.playerCount || state.perkMode || state.series
      || arena.playerCount === 3 && profile.character !== 'magician'
      || requestedArena !== undefined && requestedArena !== arenaForState(state).id) return false;
    if (state.players[playerId]?.character !== profile.character) return false;
    const combat = awaitingCombatAck(state);
    if (combat) {
      const { attackerId, defenderId } = combat.pendingAttack;
      return [attackerId, defenderId].includes(playerId) && !combat.combatReveal.acknowledged.includes(playerId);
    }
    if (state.phase === 'finished' || state.phase === 'finishing-fyrebanks-dash') return false;
    const local = state as LocalState;
    if (state.phase === 'choosing-combat-stack') return Boolean(state.pendingAttack && [state.pendingAttack.attackerId, state.pendingAttack.defenderId].includes(playerId) && local.combatStackSelections?.[playerId] === undefined);
    if (['choosing-phase-card', 'choosing-phase-three-card', 'choosing-phase-destination'].includes(state.phase)) {
      return Boolean((state as GameStateWithQuestPhases).questPhases?.phaseReward?.pendingPlayerIds.includes(playerId));
    }
    return interactionPlayer(state) === playerId;
  }

  function nearestRival(state: GameState, id: PlayerId) {
    const origin = state.players[id].position;
    return Object.values(state.players).filter(player => player.id !== id && player.hp > 0)
      .sort((a, b) => distance(origin, a.position) - distance(origin, b.position))[0];
  }

  /** Value in this character's economy, never knowledge of an enemy's hidden Cards. */
  function cardWorth(card: CardInstance): number {
    if (negative.has(card.cardId)) return -2.5;
    // A one-use teleport is worth holding for a new attack lane or escape.
    if (card.cardId === 'portal') return 8;
    const definition = cardDefinition(card);
    const priorities: Partial<Record<CardTypeId, number>> = {
      'carian-stance': 5, 'windwalker-stance': 4.5, 'kamelot-stance': 4, 'spellsinger-stance': 5,
      excalibur: 5, sting: 4.5, moonlight: 4, 'decisive-block': 4.5, tactician: 3.5, redirect: 3.5,
      lightbringer: 5, frostmourne: 5.5, yamato: 4.5, oracle: 4,
    };
    if (card.cardId === 'oracle') return ((profile.priorities ?? priorities).oracle ?? 4) + (cardBaseValue(card) - 1) * 0.75;
    return (profile.priorities ?? priorities)[card.cardId] ?? (definition.kind === 'defend' ? 2 + cardBaseValue(card) * 0.5 : definition.kind === 'attack' ? 2 + definition.value * 0.4 : 2);
  }

  /** Public movement/terrain and plausible Cards, never an enemy's private Hand.
   * Fraction of plausible Attack types that can reach after next turn's MOV. */
  function approachThreat(state: GameState, id: PlayerId, enemy = nearestRival(state, id), allowApproach = true): number {
    const target = state.players[id];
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
    const mover = { ...mobility, movementRemaining: allowApproach ? effectiveMoveRange(mobility) + extra : 0 };
    // Lens relays read more of Fyrebanks than movement and reach do.
    const key = JSON.stringify([id, target.position, terrainKey(state), enemy.character === 'fyrebanks' ? [enemy, state.objects] : 0,
      walkerKey(mover), state.activePlayerId === enemy.id, types]);
    const cached = approachThreatCache.get(key);
    if (cached !== undefined) return cached;
    const origins = [enemy.position, ...botArenaCells(state).filter(cell => distance(cell, enemy.position) > 0 && distance(cell, enemy.position) <= mover.movementRemaining)]
      .sort((a, b) => distance(a, enemy.position) - distance(b, enemy.position));
    // The same enemy walks are checked for every Square we might finish on.
    // Our own position only blocks their way when it is close enough to matter.
    const walkKey = JSON.stringify([terrainKey(state), walkerKey(mover), Object.values(state.players).filter(player => player.id !== enemy.id && (player.id !== id || distance(player.position, enemy.position) <= mover.movementRemaining + 1))
        .map(player => [player.position, player.hp > 0])]);
    let routes = enemyWalks.get(walkKey);
    if (!routes) {
      routes = new Map();
      remember(enemyWalks, walkKey, routes);
    }
    const walks = routes;
    const lensThreat = enemy.character === 'fyrebanks' && state.objects.some(object =>
      object.kind === 'lens' && object.ownerId === enemy.id && distance(object.position, target.position) <= 2);
    let reachable = 0;
    for (const cardId of types) {
      if (origins.some(origin => {
        const direct = attackCardTargetInRange(state, mover, cardId, target.position, origin)
          && canAttackTargetSquare(state, origin, target.position) && hasLineOfSight(state, origin, target.position);
        if (!direct && (!lensThreat || !attackLensesForTarget(state, { ...mover, position: origin }, cardId, target.position).length)) return false;
        const square = cellLabel(origin);
        if (!walks.has(square)) {
          const path = movementPath(state, mover, origin, { maximumCost: mover.movementRemaining });
          walks.set(square, distance(origin, enemy.position) === 0 || path.length > 0 && movementCost(state, mover, path) <= mover.movementRemaining);
        }
        return walks.get(square);
      })) reachable++;
    }
    const threat = reachable / types.length;
    remember(approachThreatCache, key, threat);
    return threat;
  }

  /** Objects that hold a living rival Wreckna's Phylacteries. Their type and owner are public. */
  function rivalPhylacteries(state: GameState, id: PlayerId) {
    return state.objects.filter(object => object.phylacteryType && object.phylacteryOwnerId
      && object.phylacteryOwnerId !== id && (state.players[object.phylacteryOwnerId]?.hp ?? 0) > 0);
  }

  /**
   * Any surviving Phylactery keeps The Lich at 1 HP, fuels its bonus every turn
   * and can be sacrificed to Immortality. Price each one above an ordinary hit,
   * and the last guard higher still once Wreckna is wounded.
   */
  function phylacteryHold(state: GameState, id: PlayerId): number {
    const guarded = new Set<PlayerId>();
    let hold = 0;
    for (const object of rivalPhylacteries(state, id)) {
      const urgency = lichUrgency.get(object.phylacteryOwnerId!) ?? 0;
      const worth = 12 + urgency * 14;
      // One more collision breaks a damaged Tomb or Box.
      hold += object.hp < object.maxHp ? worth * 0.75 : worth;
      if (!guarded.has(object.phylacteryOwnerId!) && !state.players[object.phylacteryOwnerId!].traitBlocked) hold += urgency * 14;
      guarded.add(object.phylacteryOwnerId!);
    }
    return hold;
  }

  /** Walk toward the closest Phylactery even when no attack on it fits this turn. */
  function phylacteryApproach(state: GameState, id: PlayerId): number {
    const player = state.players[id], range = effectiveAttackRange(state, player);
    const gaps = rivalPhylacteries(state, id).map(object => {
      const pull = 0.35 + (lichUrgency.get(object.phylacteryOwnerId!) ?? 0) * 1.1;
      const open = hasLineOfSight(state, player.position, object.position) && canAttackTargetSquare(state, player.position, object.position);
      return Math.max(open ? 0 : 1, distance(player.position, object.position) - range) * pull;
    });
    return gaps.length ? -Math.min(...gaps) : 0;
  }

  const attacksPhylactery = (state: GameState, cmd: GameCommand, id: PlayerId) => cmd.type === 'attack' && cmd.targetKind === 'object'
    && rivalPhylacteries(state, id).some(object => object.id === cmd.targetId);

  /** Profiles discourage spending Attacks on Boxes. An infused Box is a real target. */
  const commandValue = (before: GameState, after: GameState, cmd: GameCommand, id: PlayerId) =>
    attacksPhylactery(before, cmd, id) ? 0 : profile.commandValue?.(before, after, cmd, id) ?? 0;

  /** The two cheapest Attacks on each Phylactery from here: any hit breaks it. The rules engine still checks each one. */
  function phylacteryAttacks(state: GameState, id: PlayerId): GameCommand[] {
    const player = state.players[id];
    if (state.phase !== 'active' || state.activePlayerId !== id || player.actionsRemaining <= 0 && !player.spellsingerExtraAttacks) return [];
    return rivalPhylacteries(state, id).flatMap(object => player.hand
      .filter(card => cardDefinition(card).kind === 'attack' && directAttackReaches(state, player, card.cardId, object.position))
      .sort((a, b) => cardWorth(a) - cardWorth(b)).slice(0, 2)
      .map(card => command('attack', id, { cardInstanceId: card.instanceId, targetId: object.id, targetKind: 'object' })));
  }

  function fortifiedThreat(state: GameState, id: PlayerId, enemy: GameState['players'][PlayerId]): number {
    if (profile.character !== 'merylin') return 0;
    const base = baseSquareAt(state, cellLabel(enemy.position));
    return base?.ownerId === enemy.id && base.value > 1
      ? (base.value - 1) * approachThreat(state, id, enemy, false) : 0;
  }

  /** Everything on the board that can change a walk. Hands, HP and card effects cannot. */
  // Simulated states share untouched boards, so each board is written out once.
  const terrainKey = (state: GameState) => {
    let objects = objectKeys.get(state.objects);
    if (objects === undefined) {
      objects = JSON.stringify(state.objects.map(object => [object.kind, object.position, object.ownerId, object.guardianLevel]));
      objectKeys.set(state.objects, objects);
    }
    let heights = elevationKeys.get(state.elevations);
    if (heights === undefined) {
      heights = JSON.stringify(state.elevations);
      elevationKeys.set(state.elevations, heights);
    }
    return [arenaForState(state).id, heights, state.squareModifications, state.pipeFloodUntil, state.pipeTurnIndex, objects];
  };
  const walkerKey = (player: GameState['players'][PlayerId]) => {
    const { hand, deck, discard, removedDeck, spellEcho, hp, actionsRemaining, perkUsed, matchStats, visualMovement, visualMovementCause,
      turnStartRecord, freeMoveUsed, turnEndPinnedRemoved, damagedDuringEnemyTurn, movementSpentThisTurn, ...rest } = player as typeof player & Record<'visualMovementCause' | 'movementSpentThisTurn', unknown>;
    return rest;
  };

  const inTomb = (state: GameState, player: GameState['players'][PlayerId]) => Boolean(player.wrecknaInsideTombId
    && state.objects.some(object => object.id === player.wrecknaInsideTombId && object.kind === 'tomb'));

  function boardKey(state: GameState, id: PlayerId): string {
    return JSON.stringify([id, state.players[id].traitBlocked, state.players[id].hand, state.objects, state.elevations, state.squareModifications,
      state.pipeFloodUntil, state.pipeTurnIndex, state.players[id].position, state.players[id].wrecknaInsideTombId, state.players[id].movementRemaining,
      // Only the enemy's reach, Hand size and possible Attacks matter to a position, not the rest of their piles.
      Object.values(state.players).filter(player => player.id !== id).map(player => [walkerKey(player), player.hp > 0, player.actionsRemaining, player.spellEcho,
        player.hand, player.deck.length ? 0 : player.discard.map(card => card.cardId)])]);
  }

  function routes(state: GameState, id: PlayerId): BotRoute[] {
    if (!profile.routes) return [];
    const own = state.players[id];
    const key = JSON.stringify([id, terrainKey(state), own.position, own.wrecknaInsideTombId, own.movementRemaining, own.traitBlocked, own.hand.some(card => card.cardId === 'panic'),
      state.objects.map(object => [object.id, object.phylacteryOwnerId === id]),
      Object.values(state.players).filter(player => player.id !== id).map(player => [player.position, player.hp > 0])]);
    let found = routeCache.get(key);
    if (!found) {
      found = profile.routes(state, id);
      remember(routeCache, key, found);
    }
    // Only the mover changes along a route, so restore every other live field.
    return found.map(route => {
      const { position, wrecknaInsideTombId, movementRemaining } = route.state.players[id];
      return { commands: route.commands, state: { ...state, players: { ...state.players,
        [id]: { ...state.players[id], position, wrecknaInsideTombId, movementRemaining } } } };
    });
  }

  /** The most useful final Squares: every reachable Tomb, plus the best few open ones. */
  function landings(state: GameState, id: PlayerId): BotRoute[] {
    const enemies = Object.values(state.players).filter(player => player.id !== id && player.hp > 0);
    const appeal = (route: BotRoute) => {
      const { position } = route.state.players[id];
      return Math.min(5, ...enemies.map(enemy => distance(enemy.position, position)))
        + (enemies.every(enemy => !hasLineOfSight(state, enemy.position, position)) ? 2 : 0)
        + (hasUsefulBonusDraw(route.state, id) ? 1.5 : 0) + (state.elevations[cellLabel(position)] > 0 ? 1 : 0);
    };
    const all = routes(state, id).filter(route => route.commands.length > 0);
    return [...all.filter(route => inTomb(state, route.state.players[id])),
      ...all.filter(route => !inTomb(state, route.state.players[id])).sort((a, b) => appeal(b) - appeal(a)).slice(0, 4)];
  }

  /** Worth of the position after spending the remaining MOV on the best place to finish. */
  function settledPositionValue(state: GameState, id: PlayerId): number {
    const own = state.players[id];
    if (!profile.routes || state.activePlayerId !== id || !['active', 'dashing'].includes(state.phase)) return positionValue(state, id);
    const key = boardKey(state, id) + own.hp + own.actionsRemaining + state.phase;
    const cached = settleCache.get(key);
    if (cached !== undefined) return cached;
    let best = positionValue(state, id, true);
    for (const route of landings(state, id)) best = Math.max(best, positionValue(route.state, id, true) - route.commands.length * routeStep);
    remember(settleCache, key, best);
    return best;
  }

  function positionValue(state: GameState, id: PlayerId, settled = false): number {
    const player = state.players[id]; const enemy = nearestRival(state, id);
    if (!enemy) return 0;
    const arena = arenaForState(state);
    const d = distance(player.position, enemy.position);
    const canAct = !settled && (!profile.turnAwarePositioning || state.activePlayerId === id && state.phase === 'active');
    const canAttack = canAct && player.hand.some((card) => cardDefinition(card).kind === 'attack') && (player.actionsRemaining > 0 || (player.spellsingerExtraAttacks ?? 0) > 0);
    const loadedPosture = pressingTurn && player.hp > 6 && !player.traitBlocked && !player.hand.some(card => negative.has(card.cardId));
    const pursue = loadedPosture && player.hand.some(card => cardDefinition(card).kind === 'attack');
    const attackDistance = ['magician', 'john-christ', 'fyrebanks', 'wreckna'].includes(profile.character) ? effectiveAttackRange(state, player)
      : profile.character === 'merylin' && player.hand.some(card => card.cardId === 'excalibur') ? 2 : 1;
    const ideal = canAttack || pursue ? attackDistance : player.hp < 8 ? effectiveAttackRange(state, enemy) + 2 : attackDistance === 1 ? 2 : attackDistance;
    let value = -Math.abs(d - ideal) * (pursue ? 2.2 : canAttack ? 1.3 : 0.4);
    const square = cellLabel(player.position);
    const fightingPosition = pursue && player.hand.some(card => cardDefinition(card).kind === 'attack'
      && (directAttackReaches(state, player, card.cardId, enemy.position)
        || profile.character === 'fyrebanks' && attackLensesForTarget(state, player, card.cardId, enemy.position).length > 0));
    // A loaded, healthy Hand should buy access to combat rather than another
    // cycle of draws. Value a real attack lane, not simply standing on a hill.
    if (fightingPosition) value += 8;
    if ((state.elevations[square] ?? 0) > 0) {
      value += loadedPosture && !fightingPosition ? 0.45 : 2.3;
    }
    if (profile.character === 'merylin') {
      const ownedBase = baseSquareAt(state, square);
      if (ownedBase?.ownerId === id) value += 0.7 + (ownedBase.value - 1) * 1.5;
    } else if (arena.bases[id].includes(square)) value += 0.7;
    // Score the future draw at a completed turn. The opportunity should not
    // displace an attack or a combat setup just because a Yellow Square is nearby.
    if ((settled || state.activePlayerId !== id) && hasUsefulBonusDraw(state, id)) value += player.hand.length >= 5 ? 0.9 : 1.6;
    if (arena.id === 'pipe') {
      // Flooding costs MOV both entering and leaving water. Favor trapping the
      // enemy in a basin over spending an Action to slow ourselves.
      if (isShallowWater(state, player.position) && !player.windwalkerUnrestrictedMovement) value -= 1.7;
      if (isShallowWater(state, enemy.position) && !enemy.windwalkerUnrestrictedMovement) value += 2.4;
    }
    if (player.hp < 7 && d <= effectiveAttackRange(state, enemy) && !inTomb(state, player)) value -= 4;
    if (profile.forecastEnemyApproach) {
      const defenders = player.hand.map(cardDefinition).filter(card => card.kind === 'defend'
        && !(profile.character === 'john-christ' && player.spiritForm && /bless/i.test(card.name))).length;
      // John can use Range 3 without offering Orkk a turn of close-range attacks.
      const exposedAdvance = pursue && !(profile.character === 'john-christ' && enemy.character === 'orkk');
      const exposure = defenders === 0 ? player.hp <= 6 ? 28 : exposedAdvance ? 4 : 12 : player.hp <= 4 ? 12 / defenders : 0;
      for (const rival of Object.values(state.players)) {
        if (rival.id === id || rival.hp <= 0) continue;
        const canThreaten = state.activePlayerId !== rival.id || rival.actionsRemaining > 0 || (rival.spellsingerExtraAttacks ?? 0) > 0;
        if (exposure && canThreaten) value -= approachThreat(state, id, rival) * exposure;
        // Fight outside the rival's reach from a strengthened base. Pursuit
        // then costs them their defense bonus, even if they can still reach us.
        if (canThreaten) value -= fortifiedThreat(state, id, rival) * 8;
        if (canThreaten && rival.character === 'shinobi' && (profile.character === 'magician' || profile.character === 'shinobi')) {
          const damage = incomingForcePullDamage(state, id, rival);
          value -= damage >= player.hp ? 40 : damage * 10;
        }
        if (player.hp <= 4) {
          value -= forceThrowExposure(state, id, rival.id);
          if (rival.character === 'orkk' && (player.hp <= 3 || profile.character === 'john-christ')) {
            // A visible Shield throw can finish the match before ordinary combat.
            value -= incomingArkaneArowExposure(state, id, rival);
          }
        }
      }
    }
    if (player.hand.some((card) => card.cardId === 'tactician') && botArenaCells(state).some((cell) => Math.abs(cell.x - player.position.x) + Math.abs(cell.y - player.position.y) === 1
      && (state.objects.some((object) => object.kind === 'wall-pillar' && distance(object.position, cell) === 0) || !(state.elevations[square] > 0) && state.elevations[cellLabel(cell)] > 0))) value += 1.5;
    if (player.hand.some(card => card.cardId === 'oracle')) {
      // Painted Squares improve the next block without overriding a productive attack lane.
      value += (defenseCardValueBonus(player, 'oracle', false, state) - finalChampionCombatBonus(player)) * 1.25;
    }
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
    return value + phylacteryApproach(state, id) + (profile.position?.(state, id, tools) ?? 0);
  }

  /** Check visible Spell Echo and straight object lanes when a collision could decide the match. */
  function forceThrowExposure(state: GameState, id: PlayerId, enemyId: PlayerId): number {
    const player = state.players[id], enemy = state.players[enemyId];
    const level = enemy.spellEcho.findIndex(card => card?.cardId === 'force-throw') + 1;
    const enemyTurn = state.activePlayerId === enemyId;
    if (!level || enemyTurn && (enemy.actionsRemaining <= 0 || enemy.perkUsed)) return 0;
    const lineObjects = state.objects.filter(object => {
      if (isImmovableObject(object) || distance(enemy.position, object.position) > 4) return false;
      const dx = player.position.x - object.position.x, dy = player.position.y - object.position.y;
      const range = object.heavy || object.kind === 'orkk-shield' ? 1 : level >= 2 ? 4 : 3;
      const length = Math.max(Math.abs(dx), Math.abs(dy));
      return length > 0 && length <= range && (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy));
    });
    if (!lineObjects.length) return 0;
    const turn = { ...state, activePlayerId: enemyId, phase: 'active' as const, pendingAttack: null, combatReveal: null,
      players: { ...state.players, [enemyId]: enemyTurn ? enemy : { ...enemy, actionsRemaining: 2, perkUsed: false } } };
    const armed = simulate(turn, command('use-echo-perk', enemyId, { position: level }));
    if (!armed || armed.phase !== 'choosing-force-throw-target') return 0;
    let damage = 0;
    for (const object of lineObjects) {
      const selected = simulate(armed, command('force-throw-target', enemyId, { targetKind: 'object', targetId: object.id }));
      if (!selected) continue;
      const thrown = simulate(selected, command('force-throw-direction', enemyId, { to: player.position }));
      if (thrown) damage = Math.max(damage, player.hp - thrown.players[id].hp);
    }
    return damage >= player.hp ? 40 : damage * 12;
  }

  function incomingArkaneArowExposure(state: GameState, id: PlayerId, enemy: GameState['players'][PlayerId]): number {
    const target = state.players[id];
    const slot = enemy.spellEcho.findIndex(card => card?.cardId === 'arkane-arow') + 1;
    const enemyTurn = state.activePlayerId === enemy.id;
    if (!enemy.shieldEquipped || !slot || (enemyTurn && (enemy.perkUsed || state.phase === 'dashing'))) return 0;
    const turn = { ...state, activePlayerId: enemy.id, phase: 'active' as const, pendingAttack: null, combatReveal: null,
      players: { ...state.players, [enemy.id]: enemyTurn ? enemy : { ...enemy, actionsRemaining: 2, perkUsed: false,
        freeMoveUsed: false, movementRemaining: 0 } } };
    const key = JSON.stringify(['arkane-arow', arenaForState(state).id, target.position, target.hp, target.manaShieldAbsorption,
      enemyTurn, enemy, state.elevations, state.objects, state.squareModifications, state.pipeFloodUntil, state.pipeTurnIndex, state.appleObjects]);
    const cached = approachThreatCache.get(key);
    if (cached !== undefined) return cached;
    let lethalAfterClearing = false;
    const hitFrom = (position: GameState) => {
      const archer = position.players[enemy.id];
      if (distance(archer.position, target.position) > 3) return 0;
      const path = arkaneArowPath(position, archer, target.position, 3);
      if (!path.length) return 0;
      const approach = path.slice(0, -1);
      const blockers = position.objects.filter(object => approach.some(cell => distance(object.position, cell) === 0));
      if (!blockers.length) return arkaneArowDamage(position, enemy.id, id, slot);
      // At lethal HP, a single Box can be removed before the throw. Test a
      // visible Attack or sample one ordinary Orkk Attack in an unknown slot.
      if (archer.actionsRemaining < 2 || blockers.length !== 1 || blockers[0].kind !== 'wooden-box') return 0;
      const box = blockers[0];
      const attacks = archer.hand.filter(card => !card.instanceId.startsWith('unknown-') && cardDefinition(card).kind === 'attack');
      const unknown = archer.hand.find(card => card.instanceId.startsWith('unknown-'));
      if (unknown) attacks.push({ ...unknown, cardId: 'fistbolt' });
      for (const card of attacks) {
        if (!directAttackReaches(position, archer, card.cardId, box.position)) continue;
        const attempt = unknown?.instanceId === card.instanceId ? { ...position, players: { ...position.players,
          [archer.id]: { ...archer, hand: archer.hand.map(held => held.instanceId === card.instanceId ? card : held) } } } : position;
        const cleared = simulate(attempt, command('attack', archer.id, { cardInstanceId: card.instanceId, targetId: box.id, targetKind: 'object' }));
        if (cleared && !cleared.objects.some(object => object.id === box.id)
          && arkaneArowDamage(cleared, archer.id, id, slot) >= target.hp) {
          lethalAfterClearing = true;
          break;
        }
      }
      return 0;
    };
    // Free Move supplies ordinary approach movement and clears Panic.
    const ready = simulate(turn, command('free-move', enemy.id)) ?? turn;
    let damage = hitFrom(ready);
    const mover = ready.players[enemy.id];
    if (damage < target.hp && mover.movementRemaining > 0) {
      for (const to of botArenaCells(ready)) {
        if (distance(mover.position, to) > mover.movementRemaining || distance(mover.position, to) === 0) continue;
        const moved = simulate(ready, command('move', enemy.id, { to }));
        if (moved) damage = Math.max(damage, hitFrom(moved));
        if (damage >= target.hp) break;
      }
    }
    // A blocked lane requires a second Action and an Attack, so it carries
    // less risk than standing where Orkk can land a direct finishing throw.
    const exposure = damage >= target.hp ? 40
      : Math.max(lethalAfterClearing ? 24 : 0, profile.character === 'john-christ' ? damage * 7 : 0);
    remember(approachThreatCache, key, exposure);
    return exposure;
  }

  function arkaneArowDamage(state: GameState, archerId: PlayerId, targetId: PlayerId, slot: number): number {
    const target = state.players[targetId];
    if (distance(state.players[archerId].position, target.position) > 3) return 0;
    const armed = simulate(state, command('use-echo-perk', archerId, { position: slot }));
    const hit = armed && simulate(armed, command('arkane-arow-target', archerId, { to: target.position }));
    return hit ? target.hp - hit.players[targetId].hp : 0;
  }

  /** A visible Force Pull can take a ranged fighter off High Ground before combat. */
  function incomingForcePullDamage(state: GameState, id: PlayerId, enemy: GameState['players'][PlayerId]): number {
    const target = state.players[id];
    if (!(state.elevations[cellLabel(target.position)] > 0)) return 0;
    const slot = enemy.spellEcho.findIndex(card => card?.cardId === 'force-pull') + 1;
    const enemyTurn = state.activePlayerId === enemy.id;
    if (!slot || enemyTurn && (enemy.perkUsed || enemy.actionsRemaining <= 0)
      || distance(enemy.position, target.position) > (slot === 1 ? 3 : 4)
      || !hasLineOfSight(state, enemy.position, target.position)) return 0;
    const key = JSON.stringify(['force-pull', slot, target.hp, target.manaShieldAbsorption,
      state.elevations, state.objects, state.squareModifications, state.pipeTurnIndex, state.pipeFloodUntil,
      Object.values(state.players).map(player => [player.id, player.position, player.hp > 0])]);
    const cached = approachThreatCache.get(key);
    if (cached !== undefined) return cached;
    const turn: GameState = { ...state, activePlayerId: enemy.id, phase: 'active', pendingAttack: null, combatReveal: null,
      players: { ...state.players, [enemy.id]: enemyTurn ? enemy : { ...enemy, actionsRemaining: 2, perkUsed: false } } };
    const armed = simulate(turn, command('use-echo-perk', enemy.id, { position: slot }));
    const pulled = armed && simulate(armed, command('force-pull-target', enemy.id, { targetId: id, targetKind: 'player' }));
    const damage = pulled ? target.hp - pulled.players[id].hp : 0;
    remember(approachThreatCache, key, damage);
    return damage;
  }

  function hasUsefulBonusDraw(state: GameState, id: PlayerId) {
    const player = state.players[id];
    const pool = player.deck.length ? player.deck : player.discard;
    return canDrawSquareBonus(state, player) && pool.some(card => !negative.has(card.cardId));
  }

  function evaluate(state: GameState, id: PlayerId): number {
    const player = state.players[id];
    const rivals = Object.values(state.players).filter(entry => entry.id !== id);
    if (player.hp <= 0 || state.phase === 'finished' && state.winner !== id) return -winScore;
    if (rivals.every(enemy => enemy.hp <= 0) || state.phase === 'finished' && state.winner === id) return winScore;
    const rivalHealth = rivals.reduce((total, enemy) => total + (enemy.hp > 0 ? enemy.hp * rivalHitPointWeight + (rivals.length > 1 ? 14 : 0) : 0), 0);
    const quests = (state as GameStateWithQuestPhases).questPhases;
    // One hit can remove the entire Shield. Value its absorbed damage below HP
    // and recognize the opening created when an enemy loses their Shield.
    const knownOracleValue = rivals.reduce((total, enemy) => total + (enemy.hp > 0
      ? enemy.hand.filter(card => card.cardId === 'oracle' && isCardRevealedToOpponents(enemy, card, id))
        .reduce((value, card) => value + 1 + cardBaseValue(card) * 0.75, 0)
      : 0), 0);
    const shields = (player.manaShieldAbsorption ?? 0)
      - rivals.reduce((total, enemy) => total + (enemy.hp > 0 ? enemy.manaShieldAbsorption ?? 0 : 0), 0);
    return shields * 3.5 + player.hp * 9 - rivalHealth - phylacteryHold(state, id) - knownOracleValue - Math.max(0, 7 - player.hp) ** 2
      + player.hand.reduce((total, card) => total + cardWorth(card) * 0.65, 0)
      - Math.max(0, player.hand.length - 5) * 2
      + player.spellEcho.reduce((total, card, index) => total + (card ? cardWorth(card) * (0.65 + index * 0.2) : 0), 0)
      + (player.merylinSummonActive ? 3 : 0) + (player.merylinSummonedDefenseBonus ?? 0)
      + (player.barbarianNextAttackBonus ?? 0) * 1.1 + (player.spellsingerExtraAttacks ?? 0)
      + settledPositionValue(state, id) + Math.min(6, player.movementRemaining) * 0.12
      + (profile.questValue?.(state, id) ?? (quests?.currentQuest?.progress[id] ?? 0) * 1.4)
      + (player.matchStats?.objectsDestroyed ?? 0) * (quests?.currentQuest?.id === 'the-elephant' ? 2 : 0.15)
      + rivals.reduce((total, enemy) => total + (enemy.hp > 0 ? enemy.hand.filter(card => negative.has(card.cardId)).length : 0), 0) * 0.7
      + (profile.resources?.(state, id) ?? 0);
  }

  function command(type: string, playerId: PlayerId, fields: Record<string, unknown> = {}): GameCommand {
    return { type, playerId, ...fields } as GameCommand;
  }

  /** Candidates use ONLY the sanitized observation. The rules engine rejects illegal hypotheses. */
  function candidates(state: GameState, id: PlayerId): GameCommand[] {
    const player = state.players[id]; const phase: string = state.phase;
    const make = (type: string, fields: Record<string, unknown> = {}) => command(type, id, fields);
    if (awaitingCombatAck(state)) return [make('ack-combat')];
    const specific = profile.candidates?.(state, id);
    if (specific) return specific;
    const ownCards = [...player.hand, ...player.deck, ...player.discard];
    const reward = (state as GameStateWithQuestPhases).questPhases?.phaseReward;
    if (['choosing-phase-card', 'choosing-phase-three-card', 'choosing-phase-destination'].includes(phase)
      && (reward?.playerProgress?.[id]?.selectedCardId || reward?.pendingPlayerIds[0] === id && reward?.selectedCardId)) {
      return [make('phase-card-destination', { destination: player.hand.length < 5 ? 'hand' : 'shuffle' })];
    }
    const replicas = state.objects.filter(object => object.kind === 'spectre-replica' && object.ownerId
      && object.ownerId !== id && (state.players[object.ownerId]?.hp ?? 0) > 0);
    const enemies = [
      ...Object.values(state.players).filter(entry => entry.id !== id && entry.hp > 0).map(entry => ({ id: entry.id, kind: 'player' as const })),
      ...replicas.map(object => ({ id: object.id, kind: 'replica' as const })),
    ];
    if (phase === 'choosing-focus' || phase === 'choosing-focus-card') return profile.focus.map((cardId) => make('choose-focus-card', { cardId }));
    if (phase === 'choosing-phase-card') return phaseCardCandidates(state, id).map((cardId) => make('phase-card-choice', { cardId }));
    if (phase === 'choosing-phase-destination') return [make('phase-card-destination', { destination: player.hand.length < 5 ? 'hand' : 'shuffle' })];
    if (phase === 'choosing-phase-three-card') return [
      ...ownCards.filter((card) => negative.has(card.cardId)).map((card) => make('phase-three-operation', { cardInstanceId: card.instanceId, operation: 'remove' })),
      ...ownCards.filter((card) => cardWorth(card) >= 4.5).map((card) => make('phase-three-operation', { cardInstanceId: card.instanceId, operation: 'duplicate' })), make('phase-three-finish'),
    ];
    if (phase === 'defending') {
      const requiredOracles = requiredOracleDefenses(state);
      if (requiredOracles.length) return requiredOracles.map((cardInstanceId) => make('defend', { cardInstanceId }));
      const pending = state.pendingAttack;
      return [
        ...player.hand.filter((card) => cardDefinition(card).kind === 'defend'
          && !(pending?.oracleAttackRevealed && pending.oracleInstanceId === card.instanceId))
          .map((card) => make('defend', { cardInstanceId: card.instanceId })),
        ...(canRevealWithOracle(state, id) ? [make('oracle-reveal')] : []),
        make('pass-defense'),
      ];
    }
    if (phase === 'choosing-combat-stack') return [make('combat-stack-choice', { cardInstanceId: null }),
      ...player.hand.map((card) => make('combat-stack-choice', { cardInstanceId: card.instanceId })),
      ...immortalitySacrificeOptions(state, id).map((object) => make('immortality-phylactery-choice', { objectId: object.id }))];
    if (phase === 'choosing-bak-door') return [make('bak-door-choice', { to: null }), ...bakDoorDestinations(state).map(to => make('bak-door-choice', { to }))];
    if (phase === 'choosing-yamato-move') return [make('yamato-move', { to: null }), ...botArenaCells(state).filter((cell) => distance(cell, player.position) === 1).map((to) => make('yamato-move', { to }))];
    if (phase === 'flurry-offer') return [make('flurry-decline'), make('flurry-pay', { cardInstanceId: '' })];
    if (phase === 'choosing-blink-discard') return player.hand.filter(card => blinkHandCostEligible(state, card))
      .map(card => make('blink-discard', { cardInstanceId: card.instanceId }));
    if (phase === 'choosing-blink-teleport') return botArenaCells(state).filter(to => blinkDestinationValid(state, player, to))
      .map(to => make('blink-teleport', { to }));
    if (phase === 'choosing-lightbringer-swap') return [make('lightbringer-swap-decision', { swap: false }), make('lightbringer-swap-decision', { swap: true })];
    if (phase === 'choosing-frostmourne') return [make('frostmourne-decision', { use: false }), make('frostmourne-decision', { use: true })];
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
    if (phase === 'choosing-grimoire-discard') return player.hand.filter(card => !cardDefinition(card).cannotBeDiscarded)
      .map(card => make('grimoire-discard', { cardInstanceId: card.instanceId }));
    const discards: Record<string, string> = {
      'choosing-end-discard': 'discard-card', 'choosing-guard-discard': 'discard-card', 'choosing-dash-discard': 'discard-card',
      'choosing-hot-potato-discard': 'discard-card', 'choosing-force-disarm-discard': 'force-disarm-discard',
      'choosing-flurry-enemy-discard': 'flurry-enemy-discard',
      'choosing-mind-tricks-enemy-discard': 'mind-tricks-enemy-discard', 'choosing-shadow-barter-discard': 'shadow-barter-discard',
      'choosing-decay-discard': 'decay-discard', 'choosing-sap-defend': 'sap-defend-reveal',
    };
    if (discards[phase]) return [...player.hand.map((card) => make(discards[phase], { cardInstanceId: card.instanceId })), ...(phase === 'choosing-end-discard' ? [make('end-turn')] : [])];
    const decisions: Record<string, string> = {
      'choosing-exhaust': 'exhaust-decision', 'choosing-vicious-mockery': 'vicious-mockery-decision',
      'choosing-mythril-helmet': state.pendingAttack?.blessingShieldApplied === undefined ? 'blessing-shield-decision' : 'mythril-helmet-decision',
      'choosing-blessing-light': 'blessing-light-decision', 'choosing-blessing-might': 'blessing-might-decision',
      'choosing-blessing-faith': 'blessing-faith-decision',
    };
    if (decisions[phase]) return [make(decisions[phase], { use: false }), make(decisions[phase], { use: true })];
    if (!['active', 'dashing'].includes(phase)) return [];
    const moves = profile.routes ? routes(state, id).filter(route => route.commands.length === 1).map(route => route.commands[0])
      : player.movementRemaining > 0 ? botArenaCells(state).filter((cell) => distance(cell, player.position) > 0 && distance(cell, player.position) <= player.movementRemaining)
      .filter((cell) => {
        const route = movementPath(state, player, cell);
        return route.length > 0 && movementCost(state, player, route) <= player.movementRemaining;
      }).map((to) => make('move', { to })) : [];
    if (phase === 'dashing') return [...moves, make('end-turn')];
    return [
      ...(!player.freeMoveUsed ? [make('free-move')] : []),
      ...player.hand.flatMap((card): GameCommand[] => {
        const definition = cardDefinition(card);
        if (definition.kind === 'attack') {
          const targets = [...enemies.filter(target => target.kind === 'player'), ...state.objects
            .filter(object => object.kind !== 'spectre-replica'
              && !(profile.character === 'fyrebanks' && object.kind === 'lens' && object.ownerId === id))
            .map(object => ({ id: object.id, kind: 'object' }))];
          const attacks = targets.map(target => make('attack', { cardInstanceId: card.instanceId, targetId: target.id, targetKind: target.kind }));
          const canAttackReplica = player.character !== 'merylin' || player.merylinSummonActive && !player.traitBlocked;
          if (canAttackReplica) {
            for (const replica of replicas.filter(object => directAttackReaches(state, player, card.cardId, object.position))) {
              attacks.push(make('spectre-attack', { cardInstanceId: card.instanceId, origin: 'spectre', targetId: replica.id, targetKind: 'replica' }));
            }
          }
          return attacks;
        }
        if (definition.kind === 'perk') return [make('play-perk', { cardInstanceId: card.instanceId, destination: 'direct' }), ...[1, 2, 3].map((echoPosition) => make('play-perk', { cardInstanceId: card.instanceId, destination: 'echo', echoPosition, replaceExisting: true }))];
        if (definition.kind === 'free-action' || (profile.character === 'john-christ' && card.cardId === 'blessing-prayer')) return [make('play-free-action', { cardInstanceId: card.instanceId })];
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

  function isSpiritTransit(state: GameState, id: PlayerId): boolean {
    const player = state.players[id];
    return profile.character === 'john-christ' && state.activePlayerId === id
      && Boolean(player.spiritEnemyUnderfoot || player.spiritObjectUnderfoot);
  }

  // Find the shortest legal exit from occupied Squares, using tactical value
  // to choose among exits at the same distance. Each committed step gets closer
  // to an empty Square even when movement refunds let John continue indefinitely.
  function forecastSpiritExit(state: GameState, id: PlayerId) {
    const visited = new Set([cellLabel(state.players[id].position)]);
    const queue: { state: GameState; firstMove?: GameCommand; steps: number }[] = [{ state, steps: 0 }];
    let best: { state: GameState; firstMove: GameCommand; steps: number; score: number } | undefined;
    for (const current of queue) {
      if (best && current.steps >= best.steps) break;
      for (const move of candidates(current.state, id)) {
        if (move.type !== 'move') continue;
        const next = simulate(current.state, move);
        if (!next || next.players[id].hp <= 0) continue;
        const firstMove = current.firstMove ?? move;
        const steps = current.steps + 1;
        if (isSpiritTransit(next, id)) {
          const square = cellLabel(next.players[id].position);
          if (!visited.has(square)) {
            visited.add(square);
            queue.push({ state: next, firstMove, steps });
          }
          continue;
        }
        const score = evaluate(next, id) - steps * 0.35;
        if (!best || score > best.score) best = { state: next, firstMove, steps, score };
      }
    }
    return best;
  }

  function hasTraversal(state: GameState, id: PlayerId): boolean {
    return (profile.character === 'shinobi' && (state.phase === 'dance-through' || state.phase === 'double-jump')
      || profile.character === 'magician' && state.phase === 'shizzle-move') && interactionPlayer(state) === id;
  }

  function finishTraversal(state: GameState, id: PlayerId): GameState {
    const moves = candidates(state, id).flatMap(cmd => {
      const next = simulate(state, cmd);
      return next ? [{ next, score: evaluate(next, id) + (next.danceThrough?.enemyUnderfoot || next.doubleJump?.enemyUnderfoot || next.shizzle?.enemyUnderfoot ? 4 : 0) }] : [];
    }).sort((a, b) => b.score - a.score);
    let best = state;
    let score = -Infinity;
    let continued = 0;
    for (const { next } of moves) {
      const continuing = hasTraversal(next, id);
      if (continuing && continued >= 3) continue;
      const complete = continuing ? finishTraversal(next, id) : next;
      if (hasTraversal(complete, id)) continue;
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
        if (profile.character === 'john-christ' && current.pendingAttack?.attackerId === id
          && current.pendingAttack.attackerWasInSpiritForm) {
          // Spirit Form ends in the rules pipeline after both acknowledgments.
          const { defenderId } = current.pendingAttack;
          const actor = [id, defenderId].find(playerId => !current.combatReveal!.acknowledged.includes(playerId));
          const next = actor && simulate(current, command('ack-combat', actor));
          if (next) { current = next; continue; }
        }
        const resolved = JSON.parse(current.combatReveal.deferredAfterCombatState) as GameState;
        if ((resolved.bakDoor || profile.character === 'fyrebanks' && resolved.pyrodash?.playerId === id) && current.pendingAttack) {
          const actor = [current.pendingAttack.attackerId, id].find(playerId => !current.combatReveal!.acknowledged.includes(playerId));
          const next = actor && simulate(current, command('ack-combat', actor));
          if (next) { current = next; continue; }
        }
        if (hasTraversal(resolved, id)) return finishTraversal(resolved, id);
        if (!['magician', 'john-christ', 'wreckna'].includes(profile.character)) return resolved;
        current = resolved;
        continue;
      }
      if (hasTraversal(current, id)) return finishTraversal(current, id);
      if (profile.character === 'magician' && current.phase === 'mana-blast-offer'
        && current.pendingAttack?.cardId === 'mana-blast' && current.pendingAttack.attackerId === id
        && !current.pendingAttack.feedSpiritOffered) {
        // A rival can deny the Mana by giving up a card. Forecast their best
        // reply using public cards and one representative of the unknown slots.
        const defender = current.players[current.pendingAttack.defenderId];
        const payments = new Map(defender.hand.map(card => [card.instanceId.startsWith('unknown-') ? 'unknown' : card.cardId, card.instanceId]));
        const replies = [command('mana-blast-refuse', defender.id), ...Array.from(payments.values(),
          cardInstanceId => command('mana-blast-discard', defender.id, { cardInstanceId }))];
        const outcomes = replies.flatMap(reply => {
          const next = simulate(current, reply);
          return next ? [{ next, score: evaluate(next, id) }] : [];
        });
        const reply = outcomes.sort((a, b) => a.score - b.score)[0];
        if (reply) { current = reply.next; continue; }
      }
      // A Guard draw is provisional: pay its discard and resolve the actual
      // turn end before comparing it with Dash or simply ending the turn.
      if (profile.forecastFinishingMoves && current.activePlayerId === id
        && ['choosing-guard-discard', 'choosing-dash-discard', 'choosing-end-discard', 'choosing-hot-potato-discard'].includes(current.phase)) {
        const player = current.players[id];
        const payments = current.phase === 'choosing-end-discard' && player.hand.length <= 5
          ? [command('end-turn', id)]
          : player.hand.map(card => ({ ...card, keep: !profile.contextualDiscards ? cardWorth(card)
            : -evaluate({ ...current, players: { ...current.players,
              [id]: { ...player, hand: player.hand.filter(held => held.instanceId !== card.instanceId) } } }, id) })).sort((a, b) => a.keep - b.keep)
            .map((card) => command('discard-card', id, { cardInstanceId: card.instanceId }));
        const comparePinned = profile.character === 'magician' && !player.turnEndPinnedRemoved
          && pinnedCount(player) - (player.pinnedGainedThisTurn ?? 0) === 1;
        let spendPinned: GameState | null = null;
        let keepPinned: GameState | null = null;
        for (const payment of payments) {
          const spendsPin = comparePinned && payment.type === 'discard-card'
            && player.hand.some(card => card.instanceId === payment.cardInstanceId && card.cardId === 'pinned');
          if (spendsPin) spendPinned ??= simulate(current, payment);
          else keepPinned ??= simulate(current, payment);
          if (keepPinned && (!comparePinned || spendPinned)) break;
        }
        if (keepPinned && spendPinned) {
          const keep = resolveForecast(keepPinned, id, depth);
          const spend = resolveForecast(spendPinned, id, depth);
          return evaluate(keep, id) >= evaluate(spend, id) ? keep : spend;
        }
        const next = keepPinned ?? spendPinned;
        if (!next) break;
        current = next; continue;
      }
      // Compare completed Dash relocations with simply waiting for turn-end
      // cleanup, rather than treating extra unspent Dash MOV as a reward.
      if (profile.forecastDashMovement && current.activePlayerId === id
        && (current.phase === 'dashing' || isFyrebanksPiloting(current, id)) && depth < 3) {
        const dashes = profile.routes ? [{ state: current, commands: [] }, ...landings(current, id)]
          .map(route => ({ ...route, value: positionValue(route.state, id, true) - route.commands.length * routeStep }))
          .sort((a, b) => b.value - a.value).slice(0, 2).map(route => route.state)
          : candidates(current, id).filter(cmd => cmd.type === 'move' || cmd.type === 'end-turn').map(cmd => simulate(current, cmd));
        const finishes = dashes.flatMap((moved) => {
          if (!moved) return [];
          const finished = moved.phase === 'dashing' || isFyrebanksPiloting(moved, id) ? simulate(moved, command('end-turn', id)) : moved;
          return finished ? [resolveForecast(finished, id, depth + 1)] : [];
        });
        const best = highest(finishes, finish => evaluate(finish, id));
        if (!best) break;
        current = best; continue;
      }
      const disarmTarget = profile.character === 'john-christ' && current.phase === 'choosing-force-disarm-discard'
        && current.forceDisarm && 'mindBlastCasterId' in current.forceDisarm && current.forceDisarm.mindBlastCasterId === id
        ? current.forceDisarm.targetId : undefined;
      const mindTricksTarget = profile.character === 'shinobi' && current.phase === 'choosing-mind-tricks-enemy-discard'
        && current.mindTricks?.casterId === id ? current.mindTricks.enemyId : undefined;
      const lichTarget = profile.character === 'wreckna' && ['choosing-shadow-barter-discard', 'choosing-sap-defend'].includes(current.phase)
        && interactionPlayer(current) !== id ? interactionPlayer(current) : undefined;
      const forcedDiscardTarget = disarmTarget ?? mindTricksTarget ?? lichTarget;
      if (forcedDiscardTarget) {
        const options = candidates(current, forcedDiscardTarget);
        // Copies and unknown Cards lead to the same outcome, so the Lich tries each kind once.
        const kinds = new Map(options.map(reply => {
          const card = 'cardInstanceId' in reply && current.players[forcedDiscardTarget].hand.find(held => held.instanceId === reply.cardInstanceId);
          return [card ? card.instanceId.startsWith('unknown-') ? 'unknown' : card.cardId : JSON.stringify(reply), reply];
        }));
        const replies = (lichTarget ? [...kinds.values()] : options).map(reply => simulate(current, reply))
          .filter((next): next is GameState => Boolean(next));
        const reply = highest(replies, outcome => -evaluate(outcome, id));
        if (!reply) break;
        current = reply; continue;
      }
      if (current.phase === 'choosing-combat-stack' && current.pendingAttack) {
        const local = current as LocalState;
        const actor = [current.pendingAttack.attackerId, current.pendingAttack.defenderId].find((actorId) => local.combatStackSelections?.[actorId] === undefined);
        if (!actor) break;
        const choosingOwnBoost = actor === id && ['magician', 'john-christ', 'wreckna'].includes(profile.character);
        const ownSacrifice = actor === id && profile.character === 'wreckna';
        if ((current.pendingAttack.attackerId === id || ownSacrifice) && depth < 3 && (actor !== id || choosingOwnBoost)) {
          // Unrevealed opponent slots contain placeholders that cannot be played here.
          const extras = applicableCombatCardInstanceIds(current, actor);
          const sacrifices = immortalitySacrificeOptions(current, actor);
          const might = ownSacrifice && current.pendingAttack.attackerId === id && activeWrecknaPhylactery(current, id, 'might')
            ? [command('wreckna-might-choice', id, { use: true })] : [];
          if (extras.length || sacrifices.length || might.length) {
            const choices = [
              ...[null, ...extras].map(cardInstanceId => command('combat-stack-choice', actor, { cardInstanceId })),
              ...sacrifices.map(object => command('immortality-phylactery-choice', actor, { objectId: object.id })), ...might,
            ];
            const outcomes = choices.flatMap(choice => {
              const next = simulate(current, choice);
              return next ? [resolveForecast(next, id, depth + 1)] : [];
            });
            const sign = actor === id ? 1 : -1;
            const best = highest(outcomes, outcome => sign * evaluate(outcome, id));
            if (best) return best;
          }
        }
        const next = simulate(current, command('combat-stack-choice', actor, { cardInstanceId: null }));
        if (!next) break; current = next; continue;
      }
      // Resolve bounded positional choices so their actual Card effects influence scoring.
      if (['choosing-yamato-move', 'choosing-lightbringer-swap', ...completionPhases].includes(current.phase as string) && interactionPlayer(current) === id) {
        // Cancellation recovers an already-open prompt, but is not a successful
        // completion when deciding whether to play that Card in the first place.
        const options = candidates(current, id).filter(cmd => cmd.type !== 'cancel-targeting');
        // The Lich lists its best Tomb Squares first. The real prompt compares all of them.
        const choices = (profile.routes && current.phase.endsWith('tomb-square') ? options.slice(0, 2) : options)
          .map((cmd) => simulate(current, cmd)).filter((next): next is GameState => Boolean(next))
          .map(next => depth < 3 && (completionPhases.includes(next.phase)
            || profile.character === 'fyrebanks' && (isFyrebanksPiloting(next, id) || next.players[id].fyrestarter?.stage === 'paying'))
            ? resolveForecast(next, id, depth + 1) : next)
          .filter(next => !['shinobi', 'magician', 'john-christ'].includes(profile.character) || !completionPhases.includes(next.phase) || interactionPlayer(next) !== id);
        const next = highest(choices, choice => evaluate(choice, id));
        if (!next) break; current = next; continue;
      }
      break;
    }
    return current;
  }

  function possibleCards(state: GameState, enemyId: PlayerId, kind: 'attack' | 'defend'): CardTypeId[] {
    const key = state.players[enemyId].character + kind;
    const cached = plausibleCards.get(key);
    if (cached) return [...cached];
    const definition = STARTING_DECKS[state.players[enemyId].character as keyof typeof STARTING_DECKS];
    const ids = definition ? [...definition.defaults, ...definition.attackFocus, ...definition.defendFocus] : ['attack-2', 'attack-3', 'defend-1'] as CardTypeId[];
    const available = [...new Set(ids)].filter((cardId) => cardDefinition({ cardId, instanceId: '' }).kind === kind);
    available.sort((a, b) => cardDefinition({ cardId: a, instanceId: '' }).value - cardDefinition({ cardId: b, instanceId: '' }).value);
    plausibleCards.set(key, available);
    return [...available];
  }

  function pressureApproaches(state: GameState, id: PlayerId): GameState[] {
    const player = state.players[id], enemy = Object.values(state.players).find(p => p.id !== id && p.hp > 0);
    if (!enemy || player.actionsRemaining <= 0) return [];
    if (profile.routes) return routes(state, id).filter(route => route.commands.length > 0 && !inTomb(state, route.state.players[id])
      && distance(route.state.players[id].position, enemy.position) <= effectiveAttackRange(state, player)
      && hasLineOfSight(state, route.state.players[id].position, enemy.position)).map(route => route.state)
      .sort((a, b) => b.players[id].movementRemaining - a.players[id].movementRemaining || positionValue(b, id, true) - positionValue(a, id, true)).slice(0, 3);
    return candidates(state, id).filter((cmd): cmd is Extract<GameCommand, { type: 'move' }> => cmd.type === 'move'
      && (distance(cmd.to, enemy.position) <= effectiveAttackRange(state, player)
        || profile.character === 'fyrebanks' && player.hand.some(card => cardDefinition(card).kind === 'attack'
          && attackLensesForTarget(state, { ...player, position: cmd.to }, card.cardId, enemy.position).length > 0)))
      .map(cmd => simulate(state, cmd)).filter((next): next is GameState => Boolean(next && next.activePlayerId === id && next.phase === 'active'))
      .sort((a, b) => b.players[id].movementRemaining - a.players[id].movementRemaining || positionValue(b, id) - positionValue(a, id)).slice(0, 3);
  }

  function pressureWindow(state: GameState, id: PlayerId): boolean {
    const player = state.players[id];
    if (profile.character === 'shinobi') {
      // Compare both attack orders when Light the Saber can empower the second hit.
      return player.actionsRemaining > 1 && !player.lightsaberBuff && !player.traitBlocked
        && player.hand.some(card => card.cardId === 'light-the-saber')
        && player.hand.filter(card => cardDefinition(card).kind === 'attack').length > 1;
    }
    if (!profile.forecastCombatPressure) return false;
    const rivals = Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0);
    if (profile.character === 'magician') {
      const attacks = player.hand.filter(card => cardDefinition(card).kind === 'attack');
      const boltSetup = player.actionsRemaining > 1 && attacks.length > 1 && attacks.some(card => card.cardId === 'arcane-bolt');
      return boltSetup || rivals.some(enemy => enemy.hp <= 6 || enemy.character === 'shinobi' && pinnedCount(player) > 0);
    }
    if (profile.character === 'john-christ') {
      const hasFollowup = player.actionsRemaining > 1
        && player.hand.filter(card => cardDefinition(card).kind === 'attack').length > 1;
      return rivals.some(enemy => enemy.hp <= 5 || hasFollowup && distance(player.position, enemy.position) <= effectiveAttackRange(state, player));
    }
    // Two Attacks in one turn is the Lich's normal raid from the Tombs.
    if (profile.character === 'wreckna') return player.actionsRemaining > 1 && player.hand.filter(card => cardDefinition(card).kind === 'attack').length > 1
      && rivals.some(enemy => distance(player.position, enemy.position) <= effectiveAttackRange(state, player) + player.movementRemaining);
    if (profile.character === 'fyrebanks') {
      // Compare which of two hits starts Burning and which spends it.
      const attacks = player.hand.filter(card => cardDefinition(card).kind === 'attack');
      return player.actionsRemaining > 1 && attacks.length > 1 && rivals.some(enemy => attacks.some(card =>
        directAttackReaches(state, player, card.cardId, enemy.position)
        || attackLensesForTarget(state, player, card.cardId, enemy.position).length > 0));
    }
    // Two Attacks can threaten more than six HP when Orkk already has Rage.
    // Keep the expensive continuation bounded to a plausible finishing window.
    const reach = Math.max(6, player.rageStacks + 5);
    return pressingTurn || rivals.some(enemy => enemy.hp <= reach);
  }

  function damagePerks(state: GameState, id: PlayerId): GameCommand[] {
    const player = state.players[id];
    if (player.perkUsed || player.actionsRemaining <= 0) return [];
    const dealsDamage = (card?: CardInstance | null, level = 1) => profile.character === 'shinobi' ? card?.cardId === 'force-pull'
      : profile.character === 'john-christ' ? card?.cardId === 'mind-blast'
        : profile.character === 'orkk' ? player.shieldEquipped && card?.cardId === 'arkane-arow'
          : profile.character === 'magician' ? card?.cardId === 'arcane-missle' || card?.cardId === 'chain-lightning'
            : profile.character === 'fyrebanks' && fyrebanksPerkCanDamage(card?.cardId, level, player.pyroCharges === 2);
    function fyrebanksPerkCanDamage(cardId: CardTypeId | undefined, level: number, canDischarge: boolean) {
      switch (cardId) {
        case 'lens': return level >= 2;
        case 'ray-of-fire': return level >= 3 || level >= 2 && canDischarge;
        case 'evocation': return level >= 2 && canDischarge;
        case 'fyrestarter': return canDischarge;
        default: return false;
      }
    }
    return [
      ...player.spellEcho.flatMap((card, index) => dealsDamage(card, index + 1) ? [command('use-echo-perk', id, { position: index + 1 })] : []),
      ...player.hand.filter(card => dealsDamage(card)).map(card => command('play-perk', id, { cardInstanceId: card.instanceId, destination: 'direct' })),
    ];
  }

  function finishingPerks(state: GameState, id: PlayerId): GameCommand[] {
    // Resolve the actual targets so range alone never counts as a win.
    const limit = ['shinobi', 'john-christ'].includes(profile.character) ? 1
      : ['magician', 'orkk', 'fyrebanks'].includes(profile.character) ? 3 : 0;
    if (!limit || state.phase !== 'active' || state.activePlayerId !== id
      || Object.values(state.players).some(rival => rival.id !== id && rival.hp > limit)) return [];
    return damagePerks(state, id);
  }

  function perkWins(state: GameState, id: PlayerId, perks = finishingPerks(state, id)): boolean {
    if (['orkk', 'fyrebanks'].includes(profile.character) && !Object.values(state.players).some(rival => rival.id !== id && rival.hp > 0
      && distance(state.players[id].position, rival.position) <= 3)) return false;
    return perks.some(perk => {
      const armed = simulate(state, perk);
      return armed && resolveForecast(armed, id).winner === id;
    });
  }

  function spentTurn(state: GameState, id: PlayerId): boolean {
    const player = state.players[id];
    if (player.actionsRemaining <= 0) return true;
    // A defense-only Hand cannot spend its remaining Actions once its Perk
    // and Free Move are used. Compare the position after actually ending turn.
    return profile.character === 'magician' && player.freeMoveUsed && player.perkUsed && !player.spellsingerExtraPerkUses
      && !state.objects.some(object => object.kind === 'pipe-button' && distance(object.position, player.position) <= player.movementRemaining + 1)
      && !player.hand.some(card => {
        const definition = cardDefinition(card);
        return definition.kind === 'attack' || ['free-action', 'perk'].includes(definition.kind) || definition.canRemoveAsAction;
      });
  }

  /** Score public replies and sample possible defenses only in unknown Hand slots. */
  function forecastAttackValue(declared: GameState, id: PlayerId, followups: number | null): number {
    const pending = declared.pendingAttack;
    if (!pending) return evaluate(resolveForecast(declared, id), id);
    if (declared.phase === 'wreckna-wisdom-offer') {
      // Assume Wreckna takes it: the Hand size stays the same and the Defend Card gains 1 DEF.
      const rival = declared.players[pending.defenderId];
      return forecastAttackValue({ ...declared, phase: 'defending', wrecknaWisdom: null,
        pendingAttack: { ...pending, wisdomDefenseBonus: Number(rival.deck.length + rival.discard.length > 0) } } as GameState, id, followups);
    }
    const defenderId = pending.defenderId, defender = declared.players[defenderId];
    const unknown = defender.hand.filter(card => card.instanceId.startsWith('unknown-'));
    const legalDefense = (card: CardInstance) => cardDefinition(card).kind === 'defend'
      && (!pending.defenderTombId || canDefendInsideTomb(defender, card));
    const known = defender.hand.filter(card => !card.instanceId.startsWith('unknown-') && legalDefense(card));
    const continuation = (state: GameState): number => {
      const complete = resolveForecast(state, id);
      const forceDisarm = profile.character === 'shinobi' && complete.phase === 'choosing-force-disarm-discard';
      if (forceDisarm || ['choosing-yamato-move', 'flurry-offer', 'choosing-flurry-enemy-discard',
        'choosing-blink-discard', 'choosing-blink-teleport', 'choosing-mythril-helmet', 'choosing-blessing-faith',
        'choosing-bak-door', 'choosing-grimoire-discard', 'choosing-frostmourne'].includes(complete.phase)) {
        const actor = interactionPlayer(complete);
        let unknownPaymentSeen = false;
        const outcomes = candidates(complete, actor).filter(reply => {
          // All unknown slots contain the same placeholder. One representative suffices.
          if ((reply.type !== 'grimoire-discard' && reply.type !== 'force-disarm-discard') || !reply.cardInstanceId.startsWith('unknown-')) return true;
          if (unknownPaymentSeen) return false;
          unknownPaymentSeen = true;
          return true;
        }).flatMap(reply => {
          const next = simulate(complete, reply);
          return next ? [next] : [];
        });
        // Yamato has a dozen landings or more. Follow the Lich's plan only from the four that hurt it most.
        const replies = (profile.routes && actor !== id && outcomes.length > 4
          ? outcomes.map(next => ({ next, score: evaluate(next, id) })).sort((a, b) => a.score - b.score).slice(0, 4).map(({ next }) => next)
          : outcomes).map(continuation);
        if (replies.length) return actor === id ? Math.max(...replies) : Math.min(...replies);
      }
      let best = evaluate(complete, id);
      const player = complete.players[id];
      if (profile.routes && complete.phase === 'active' && complete.activePlayerId === id && player.actionsRemaining > 0) {
        // The next Action can carry Wreckna back to shelter, so a raid need not end where it attacked.
        const dash = simulate(complete, command('dash', id));
        if (dash) best = Math.max(best, evaluate(resolveForecast(dash, id), id) - 0.6);
      }
      if (profile.character === 'john-christ' && pending.attackerWasInSpiritForm && !player.spiritForm
        && player.hp <= 6 && player.hp > 0 && complete.phase === 'active' && complete.activePlayerId === id) {
        // A Spirit Attack can return regular MOV in time to leave the melee lane.
        for (const move of candidates(complete, id)) {
          if (move.type !== 'move') continue;
          const moved = simulate(complete, move);
          if (moved) best = Math.max(best, evaluate(moved, id) - 0.2);
        }
      }
      const followWithGuard = profile.character === 'shinobi' && pending.cardId === 'force-disarm'
        && player.actionsRemaining === 0 && player.freeMoveUsed && player.movementRemaining === 0;
      if ((followups !== null && profile.character === 'magician' || followWithGuard) && complete.phase === 'active' && complete.activePlayerId === id) {
        // Compare the full Attack and Guard sequence before giving up the Attack.
        for (const type of ['end-turn', 'guard']) {
          const finish = scoredTransition({ state: complete, playerId: id, hiddenAttack: false }, command(type, id), false);
          if (finish) best = Math.max(best, finish.score);
        }
        if (profile.character === 'magician' && player.hp <= 6 && player.actionsRemaining === 0 && player.movementRemaining > 0) {
          // A finishing Attack can already be in range. Check where Logan can
          // land after the rival blocks before spending MOV to set it up.
          for (const move of candidates(complete, id)) {
            if (move.type !== 'move') continue;
            const landing = scoredTransition({ state: complete, playerId: id, hiddenAttack: false }, move, false);
            if (landing) best = Math.max(best, landing.score);
          }
        }
      }
      if (!followups || complete.phase !== 'active' || complete.activePlayerId !== id
        || complete.players[id].hp <= 0 || complete.players[defenderId].hp <= 0 || complete.players[id].actionsRemaining <= 0) return best;
      if (pending.cardId === 'mana-blast' && declared.players[id].manaMode === 'consume') {
        for (const perk of damagePerks(complete, id)) {
          const next = simulate(complete, perk);
          if (next) best = Math.max(best, evaluate(resolveForecast(next, id), id) - 0.35);
        }
      }
      // Most Logan follow-ups use the same range and lane as Arcane Bolt.
      const positions = ['magician', 'john-christ', 'fyrebanks', 'wreckna'].includes(profile.character) ? [complete] : [complete, ...pressureApproaches(complete, id)];
      for (const position of positions) {
        const attacks = position.players[id].hand.filter(card => cardDefinition(card).kind === 'attack')
          .sort((a, b) => cardWorth(b) - cardWorth(a)).slice(0, 3);
        for (const card of attacks) {
          const next = simulate(position, command('attack', id, { cardInstanceId: card.instanceId, targetId: defenderId, targetKind: 'player' }));
          if (next) best = Math.max(best, forecastAttackValue(resolveForecast(next, id), id, followups - 1) - 0.35);
        }
      }
      return best;
    };
    const defenseValue = (state: GameState, cardInstanceId: string | null) => {
      const reply = cardInstanceId ? command('defend', defenderId, { cardInstanceId }) : command('pass-defense', defenderId);
      const result = simulate(state, reply);
      return result ? [continuation(result)] : [];
    };
    const bestDefense = (state: GameState, available: string[]): number | undefined => {
      const required = requiredOracleDefenses(state);
      const values = required.length
        ? required.flatMap(instanceId => defenseValue(state, instanceId))
        : [null, ...available].flatMap(instanceId => defenseValue(state, instanceId));
      if (canRevealWithOracle(state, defenderId)) {
        const revealed = simulate(state, command('oracle-reveal', defenderId));
        if (revealed) {
          values.push(...[null, ...available.filter(instanceId => instanceId !== state.pendingAttack?.oracleInstanceId)]
            .flatMap(instanceId => defenseValue(revealed, instanceId)));
        }
      }
      return values.length ? Math.min(...values) : undefined;
    };
    const knownIds = known.map(card => card.instanceId);
    const publicValue = bestDefense(declared, knownIds) ?? evaluate(declared, id);
    if (!unknown.length || requiredOracleDefenses(declared).length > 0) return publicValue;

    const types = possibleCards(declared, defenderId, 'defend').filter(cardId => legalDefense({ cardId, instanceId: '' }));
    const samples = new Set([types[Math.floor(types.length / 2)], types.at(-1)]);
    if (defender.character === 'merylin' && !pending.defenderTombId) samples.add('oracle');
    if (defender.character === 'fyrebanks') {
      // Printed DEF misses both Cards' conditional bonuses and a possible Pyro discharge.
      const canDischarge = !defender.traitBlocked && (defender.pyroCharges ?? 0) === 2;
      if (defender.hand.some(isBurningCard) || canDischarge && flameAbsorptionSources(declared, defenderId).length) samples.add('fire-shield');
      if (!defender.pyroCharges || declared.players[id].hand.some(isBurningCard)) samples.add('block-with-flames');
    }
    if (followups !== null && !pending.defenderTombId) {
      // Every Yamato landing of a second Attack multiplies the Lich's longer forecast.
      if (defender.character === 'merylin' && !(profile.routes && followups === 0)) samples.add('yamato');
      if (profile.character === 'magician' && defender.character === 'shinobi' && pinnedCount(declared.players[id]) > 0) samples.add('calmness');
    }
    const consumed = new Set(defender.discard.filter(card => card.instanceId.startsWith('forecast-defense-')).map(card => card.cardId));
    const slot = defender.hand.indexOf(unknown[0]);
    const values = [publicValue];
    for (const cardId of samples) {
      if (!cardId || consumed.has(cardId) || known.some(card => card.cardId === cardId)) continue;
      const instanceId = ['forecast-defense', defenderId, defender.discard.length].join('-');
      const hand = [...defender.hand];
      hand[slot] = { instanceId, cardId };
      const hypothesis = { ...declared, pendingAttack: { ...pending }, players: { ...declared.players, [defenderId]: { ...defender, hand } } };
      if (cardId === 'oracle') {
        prepareOracleDefense(hypothesis, hypothesis.pendingAttack);
        const value = bestDefense(hypothesis, [...knownIds, instanceId]);
        if (value !== undefined) values.push(value);
      } else {
        const valuesForCard = defenseValue(hypothesis, instanceId);
        if (valuesForCard.length) values.push(Math.min(publicValue, ...valuesForCard));
      }
    }
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    const base = baseSquareAt(declared, cellLabel(pending.defenderPosition ?? defender.position));
    // On a stacked base, weigh the risk that a plausible Block blanks the Attack.
    // Real displacement, direct damage and lethal hits still score through the rules.
    if (profile.character === 'merylin' && base?.ownerId === defenderId && base.value > 1 && unknown.length >= 2) {
      return (average + Math.min(...values)) / 2;
    }
    return average;
  }

  // Re-declare each plausible Fyrebanks Card from public board state. The
  // rules choose a legal Lens route and initialize the intrinsic value once.
  function forecastFyrebanksDeclaration(state: GameState, cardId: CardTypeId): GameState | null {
    const hidden = state.pendingAttack!;
    const attacker = state.players[hidden.attackerId];
    const ready: GameState = {
      ...state, phase: 'active', pendingAttack: null, combatReveal: null,
      players: { ...state.players, [attacker.id]: {
        ...attacker, actionsRemaining: attacker.actionsRemaining + 1,
        hand: [...attacker.hand, { cardId, instanceId: hidden.cardInstanceId }],
      } },
    };
    const sampled = simulate(ready, hidden.defenderReplicaId
      ? command('spectre-attack', attacker.id, { cardInstanceId: hidden.cardInstanceId, origin: 'spectre',
        targetId: hidden.defenderReplicaId, targetKind: 'replica' })
      : command('attack', attacker.id, { cardInstanceId: hidden.cardInstanceId, targetId: hidden.defenderId, targetKind: 'player' }));
    if (!sampled?.pendingAttack) return null;
    return { ...sampled, phase: state.phase, pendingAttack: { ...hidden, ...sampled.pendingAttack } };
  }

  function scoredTransition(observation: NagrandObservation, cmd: GameCommand, allowFollowup = true): { state: GameState; score: number; speculativeDraw?: boolean } | null {
    const { state, playerId: id } = observation;
    const simulated = simulate(state, cmd);
    if (!simulated) return null;
    // Never enter a mandatory targeting sequence with no completable legal choice
    // (for example, a diagonal Kyk target already at the board corner).
    const needsSpiritExit = isSpiritTransit(simulated, id);
    const spiritExit = needsSpiritExit ? forecastSpiritExit(simulated, id) : undefined;
    if (needsSpiritExit && !spiritExit) return null;
    let completedChoice = spiritExit?.state;
    if (completionPhases.includes(simulated.phase) || hasTraversal(simulated, id)) {
      completedChoice = resolveForecast(simulated, id);
      if (hasTraversal(completedChoice, id) || completionPhases.includes(completedChoice.phase) && interactionPlayer(completedChoice) === id) return null;
    }
    let score: number;
    const player = state.players[id];
    // Canonical sorting hides draw order, but its last Card is not a prediction.
    // Average public Deck composition for one-Card draw decisions, then replan
    // from the actual Hand instead of extending one invented draw in the beam.
    const usedPerk = cmd.type === 'use-echo-perk' ? player.spellEcho[cmd.position - 1]
      : cmd.type === 'play-perk' && (cmd.destination === 'direct' || profile.character === 'fyrebanks')
        ? player.hand.find(card => card.instanceId === cmd.cardInstanceId) : undefined;
    const prays = cmd.type === 'play-free-action' && player.hand.some(card => card.instanceId === cmd.cardInstanceId && card.cardId === 'blessing-prayer');
    const unknownDraw = profile.forecastUnknownDraws && (['free-move', 'guard'].includes(cmd.type) || prays || usedPerk?.cardId === 'higround-advantage' || usedPerk?.cardId === 'evocation')
      && !player.knownTopCardId && !player.knownTopCardIds?.length;
    const drawTypes = unknownDraw ? [...new Set(player.deck.map(card => card.cardId))].sort() : [];
    const speculativeDraw = drawTypes.length > 1;
    const drawValue = (result: GameState) => {
      const actor = result.players[id];
      const finishers = cmd.type === 'move' || cmd.type === 'free-move' ? finishingPerks(result, id) : [];
      if (finishers.length) {
        // Reserve the Action and Perk when ordinary movement opens the lethal
        // spell. Free Move can lead to this route even with no Attack in Hand.
        if (perkWins(result, id, finishers)) return winScore - 0.2;
        if (cmd.type === 'free-move' && candidates(result, id).some(next => {
          if (next.type !== 'move') return false;
          const moved = simulate(result, next);
          return moved && perkWins(moved, id);
        })) return winScore - 0.35;
      }
      const finishMove = profile.forecastFinishingMoves && cmd.type === 'move' && result.activePlayerId === id
        && (result.phase === 'dashing' || isFyrebanksPiloting(result, id) || (!profile.settleSpentTurnMovement && result.phase === 'active' && actor.freeMoveUsed && actor.actionsRemaining === 0));
      if (profile.routes && cmd.type === 'move' && result.activePlayerId === id && ['active', 'dashing'].includes(result.phase)
        && (finishMove || spentTurn(result, id))) {
        // A step through the Tombs is worth the best place the remaining steps can finish.
        return Math.max(...[{ state: result, commands: [] }, ...landings(result, id)].map(route => {
          const ended = simulate(route.state, command('end-turn', id));
          return ended ? evaluate(resolveForecast(ended, id), id) - route.commands.length * routeStep : -winScore;
        }));
      }
      if (finishMove) {
        const ended = simulate(result, command('end-turn', id));
        return evaluate(resolveForecast(ended ?? result, id), id);
      }
      if (profile.settleSpentTurnMovement && cmd.type === 'move' && result.phase === 'active'
        && result.activePlayerId === id && spentTurn(result, id)) {
        // A move with no productive Action left must be worth its eventual turn end.
        // Otherwise retaining Rage/Echo for one more transient state makes
        // moving out and back look better than paying unavoidable cleanup.
        const finishes = ['end-turn', 'guard'].map(type => scoredTransition(
          { state: result, playerId: id, hiddenAttack: false }, command(type, id), false));
        const scores = finishes.filter((next): next is NonNullable<typeof next> => Boolean(next)).map(next => next.score);
        if (scores.length) return Math.max(...scores);
      }
      const immediate = evaluate(resolveForecast(result, id), id);
      const freeMoveForecast = profile.forecastUnknownDraws && cmd.type === 'free-move';
      const swiftformForecast = profile.character === 'shinobi' && usedPerk?.cardId === 'swiftform' && actor.swiftformLightsaberAtTurnEnd;
      if ((!freeMoveForecast && !swiftformForecast) || result.activePlayerId !== id || result.phase !== 'active') return immediate;
      // Free Move keeps the option to end and advance Echo. Swiftform can
      // instead open an attack after movement while restoring Lightsaber at turn end.
      const ended = freeMoveForecast ? simulate(result, command('end-turn', id)) : null;
      let best = ended ? Math.max(immediate, evaluate(resolveForecast(ended, id), id)) : immediate;
      if (actor.actionsRemaining > 0 && actor.hand.some(card => cardDefinition(card).kind === 'attack')) {
        const enemy = nearestRival(result, id);
        if (freeMoveForecast) {
          // The same route can end beside a Phylactery instead of the rival.
          const range = effectiveAttackRange(result, actor), phylacteries = rivalPhylacteries(result, id);
          const lanes = (phylacteries.length ? botArenaCells(result) : []).flatMap(to => {
            const walk = distance(to, actor.position);
            if (!walk || walk > actor.movementRemaining || !phylacteries.some(object => distance(to, object.position) <= range
              && hasLineOfSight(result, to, object.position) && canAttackTargetSquare(result, to, object.position))) return [];
            const moved = simulate(result, command('move', id, { to }));
            return moved && phylacteryAttacks(moved, id).length ? [moved] : [];
          }).sort((a, b) => positionValue(b, id) - positionValue(a, id)).slice(0, 2);
          for (const lane of [result, ...lanes]) for (const attack of phylacteryAttacks(lane, id)) {
            const hit = scoredTransition({ state: lane, playerId: id, hiddenAttack: false }, attack, false);
            if (hit) best = Math.max(best, hit.score - (lane === result ? 0.2 : 0.35));
          }
        }
        if (enemy) {
          // Free Move -> approach -> Attack needs one more decision than the
          // ordinary beam. Bound that option to three legal melee approaches.
          const approaches = profile.forecastCombatPressure || swiftformForecast ? pressureApproaches(result, id) : candidates(result, id).filter((candidate): candidate is Extract<GameCommand, { type: 'move' }> => candidate.type === 'move'
            && distance(candidate.to, enemy.position) <= effectiveAttackRange(result, actor))
            .map(candidate => simulate(result, candidate)).filter((next): next is GameState => Boolean(next))
            .sort((a, b) => positionValue(b, id) - positionValue(a, id)).slice(0, 3);
          for (const next of [result, ...approaches]) {
            // Swiftform can trigger Free Move and a draw. Its attack plan
            // should rely on cards Shinobi already has when choosing the Perk.
            const attacks = next.players[id].hand.filter(card => cardDefinition(card).kind === 'attack'
              && (!swiftformForecast || player.hand.some(held => held.instanceId === card.instanceId)));
            for (const card of attacks) {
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
    } else if ((cmd.type === 'attack' || cmd.type === 'spectre-attack') && simulated.pendingAttack && !simulated.combatReveal) {
      const declared = resolveForecast(simulated, id);
      const manaBlastSequence = simulated.pendingAttack.cardId === 'mana-blast' && player.manaMode === 'consume'
        && player.actionsRemaining > 1 && damagePerks(simulated, id).length > 0;
      const canBaitOracle = requiredOracleDefenses(declared).length > 0 && player.actionsRemaining > 1
        && player.hand.filter(card => cardDefinition(card).kind === 'attack').length > 1;
      const forecastFollowup = canBaitOracle || Boolean(declared.pendingAttack?.defenderTombId)
        || (pressureWindow(state, id) || manaBlastSequence) && cmd.targetKind !== 'object';
      score = forecastAttackValue(declared, id, forecastFollowup ? Number(allowFollowup) : null);
    } else if (observation.hiddenAttack && ['defend', 'pass-defense', 'oracle-reveal', 'yamato-move', 'flurry-pay', 'flurry-decline', 'blink-discard', 'blink-teleport'].includes(cmd.type) && state.pendingAttack) {
      const { attackerId } = state.pendingAttack;
      const fireAttack = state.players[attackerId].character === 'fyrebanks';
      const attacks = possibleCards(state, attackerId, 'attack');
      const scenarios = fireAttack ? attacks : [attacks[0], attacks[Math.floor(attacks.length / 2)], attacks.at(-1)]
        .filter((cardId): cardId is CardTypeId => Boolean(cardId));
      const responseScore = (result: GameState) => {
        if (cmd.type !== 'oracle-reveal') return evaluate(resolveForecast(result, id), id);
        const replies = candidates(result, id).flatMap((response) => {
          const next = simulate(result, response);
          return next ? [evaluate(resolveForecast(next, id), id)] : [];
        });
        return replies.length ? Math.max(...replies) : -winScore;
      };
      const scores = scenarios.flatMap((cardId) => {
        if (fireAttack) {
          const declared = forecastFyrebanksDeclaration(state, cardId);
          if (!declared) return [];
          const result = simulate(declared, cmd);
          return result ? [responseScore(result)] : [];
        }
        const copy = structuredClone(state); const pending = copy.pendingAttack!;
        pending.cardId = cardId;
        const attacker = copy.players[pending.attackerId];
        if (attacker.character === 'orkk') {
          pending.rageSpent = attacker.traitBlocked ? 0 : attacker.rageStacks;
          pending.shieldEquippedAtStart = attacker.shieldEquipped;
        }
        pending.attackValue = cardDefinition({ cardId, instanceId: '' }).value + (pending.rageSpent ?? 0) + finalChampionCombatBonus(attacker)
          + Number(attacker.character === 'shinobi' && attacker.lightsaberBuff && !attacker.traitBlocked)
          + (attacker.character === 'john-christ' && attacker.spiritForm && !attacker.traitBlocked ? 2 : 0)
          + (copy.elevations[cellLabel(attacker.position)] > 0 && !(copy.elevations[cellLabel(copy.players[id].position)] > 0) ? 1 : 0);
        if (attacker.character === 'magician') {
          pending.attackerUsedManaConsume = attacker.manaMode === 'consume';
          pending.attackValue += attacker.arcaneBoltAttackBonus + (cardId === 'mana-blast' && pending.attackerUsedManaConsume ? 2 : 0);
        }
        const result = simulate(copy, cmd);
        return result ? responseScore(result) : evaluate(copy, id);
      });
      score = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : responseScore(simulated);
    } else if (cmd.type === 'frostmourne-decision' && cmd.use) {
      score = drawValue(simulated) + 3; // The known 5 ATT draw has value even when the turn is almost over.
      const summoned = simulated.players[id];
      if (simulated.phase === 'active') {
        const ready = !summoned.freeMoveUsed ? simulate(simulated, command('free-move', id)) : null;
        // Buying Frostmourne can enable another Attack immediately via Free Move.
        for (const position of ready ? [simulated, ready] : [simulated]) {
          for (const approach of [position, ...pressureApproaches(position, id)]) {
            for (const attack of candidates(approach, id)) {
              if (attack.type !== 'attack' && attack.type !== 'spectre-attack') continue;
              const hit = scoredTransition({ state: approach, playerId: id, hiddenAttack: false }, attack, false);
              if (hit) score = Math.max(score, hit.score - 0.4);
            }
          }
        }
      }
    } else score = drawValue(completedChoice ?? simulated);
    if (profile.character === 'orkk' && cmd.type === 'attack' && cmd.targetKind === 'object'
      && state.objects.some(object => object.id === cmd.targetId && object.kind === 'wooden-box')
      && !simulated.objects.some(object => object.id === cmd.targetId)
      && simulated.players[id].actionsRemaining > 0 && !simulated.players[id].perkUsed) {
      const archer = simulated.players[id];
      const slot = archer.spellEcho.findIndex(card => card?.cardId === 'arkane-arow') + 1;
      const rival = nearestRival(simulated, id);
      // Reserve one Action for the throw when clearing a Box opens a finish.
      if (archer.shieldEquipped && slot && rival && rival.hp <= 4
        && arkaneArowDamage(simulated, id, rival.id, slot) >= rival.hp) score = winScore - 0.2;
    }
    // Choices that add Cards to the Deck have value even before the next draw.
    if (cmd.type === 'choose-focus-card' || cmd.type === 'phase-card-choice') score += cardWorth({ instanceId: '', cardId: cmd.cardId }) * 2;
    if (cmd.type === 'choose-focus-card' && profile.focusAgainst) {
      // Use public opponents and scale the preference down in a mixed lineup.
      const opponents = Object.values(state.players).filter(rival => rival.id !== id && rival.hp > 0);
      const favorable = opponents.filter(rival => profile.focusAgainst?.[rival.character] === cmd.cardId);
      if (opponents.length) score += 4 * favorable.length / opponents.length;
    }
    if (cmd.type === 'phase-three-operation') score += cmd.operation === 'remove' ? 4 : 2;
    if (cmd.type === 'dash') {
      // At critical HP against Fyrebanks, a random landing can open a Lens
      // attack lane. Compare several legal landings before giving up this square.
      if (simulated.activePlayerId !== id && simulated.players[id].hp <= 2
        && player.hand.some(isBurningCard) && nearestRival(state, id)?.character === 'fyrebanks') {
        for (const seed of [0x92831a5b, 0x7b718ccc, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35]) {
          const landing = simulateGameCommand(state, cmd, seed);
          if (landing.ok) score = Math.min(score, drawValue(landing.state));
        }
      }
      score -= 0.6;
    }
    if (cmd.type === 'press-pipe-button') score -= 0.7; // A Flood is worth an Action only when it changes the position.
    if (cmd.type === 'move') {
      score -= profile.routes ? routeStep : 0.15;
      if (pressingTurn && state.phase === 'dashing') {
        const enemy = Object.values(state.players).find(p => p.id !== id && p.hp > 0);
        // Completed Dash forecasts can tie despite a pointless intermediate
        // detour. Prefer immediate progress toward the same combat lane.
        if (enemy) score += (distance(player.position, enemy.position) - distance(simulated.players[id].position, enemy.position)) * 0.04;
      }
    }
    score += commandValue(state, simulated, cmd, id);
    if (spiritExit) score -= spiritExit.steps * 0.35;
    // Orkk can still use spare MOV or another Action after the Shield lands
    // or Kyk finishes. Keep that position available to the next search step.
    const orkkDamagePerk = profile.character === 'orkk'
      && ['choosing-arkane-arow-target', 'choosing-kyk-target', 'choosing-kyk-direction'].includes(simulated.phase)
      && Object.values(state.players).some(enemy => enemy.id !== id && (completedChoice?.players[enemy.id].hp ?? enemy.hp) < enemy.hp);
    const forecastPosition = ['shinobi', 'magician', 'john-christ', 'fyrebanks', 'wreckna'].includes(profile.character) || orkkDamagePerk
      || ['choosing-portal-target', 'choosing-kamelot-removal', 'choosing-spellsinger-discard'].includes(simulated.phase);
    return { state: forecastPosition && completedChoice ? completedChoice : simulated, score, speculativeDraw };
  }

  /** Receding-horizon beam search: execute only its first command, then observe again. */
  function choose(observation: NagrandObservation): NagrandDecision | null {
    const { state, playerId } = observation;
    if (!decisionPending(state, playerId)) return null;
    const player = state.players[playerId];
    approachThreatCache.clear();
    enemyWalks.clear();
    routeCache.clear();
    settleCache.clear();
    lichUrgency.clear();
    for (const rival of Object.values(state.players)) {
      if (rival.id !== playerId && rival.character === 'wreckna') lichUrgency.set(rival.id, Math.max(0, Math.min(1, (12 - rival.hp) / 9)));
    }
    // Value outgoing damage more while Logan can afford to sustain pressure.
    rivalHitPointWeight = profile.character === 'magician' && state.activePlayerId === playerId && player.hp > 6
      && player.hand.some(card => cardDefinition(card).kind === 'defend') ? 12 : 8;
    // Keep the same posture for a spent turn and its Portal landing forecast.
    // An attack lane is speculative once the last Attack Action is gone.
    const spentPortalTurn = player.actionsRemaining === 0 && !player.spellsingerExtraAttacks
      && player.hand.some(card => card.cardId === 'portal');
    pressingTurn = Boolean(profile.pressReadyHand && !spentPortalTurn
      && ['active', 'dashing', 'choosing-dash-discard'].includes(state.phase) && readyHand(state, playerId));
    if (isSpiritTransit(state, playerId)) {
      const exit = forecastSpiritExit(state, playerId);
      return exit ? { command: exit.firstMove, explanation: 'John Christ: leave the occupied Square', evaluated: exit.steps } : null;
    }
    let evaluated = 0;
    if (profile.routes) {
      const turn = JSON.stringify([state.turn, state.activePlayerId, playerId]);
      if (turn !== departedTurn) { departed.clear(); departedTurn = turn; }
      departed.add(standing(state, playerId));
    }
    const choices = candidates(state, playerId).flatMap((cmd) => {
      evaluated++;
      const result = scoredTransition(observation, cmd);
      if (result && profile.routes && cmd.type === 'move' && departed.has(standing(simulate(state, cmd)!, playerId))) return [];
      return result ? [{ ...result, command: cmd }] : [];
    });
    // Offer whole routes through the Tombs. Only their first step is played now.
    if (profile.routes && ['active', 'dashing'].includes(state.phase)) {
      const enemies = Object.values(state.players).filter(enemy => enemy.id !== playerId && enemy.hp > 0);
      const souls = rivalPhylacteries(state, playerId);
      const raids = routes(state, playerId).filter(route => {
        const scout = route.state.players[playerId], range = effectiveAttackRange(route.state, scout);
        return route.commands.length > 1 && !inTomb(state, scout) && [...enemies, ...souls].some(target =>
          distance(target.position, scout.position) <= range && hasLineOfSight(state, scout.position, target.position));
      }).sort((a, b) => positionValue(b.state, playerId) - positionValue(a.state, playerId)).slice(0, 6);
      if (player.actionsRemaining > 0 || player.spellsingerExtraAttacks) for (const route of raids) {
        evaluated++;
        // Replay the walk through the rules before planning from its end.
        const arrived = route.commands.reduce<GameState | null>((at, step) => at && simulate(at, step), state);
        const first = simulate(state, route.commands[0]);
        if (!first || departed.has(standing(first, playerId))) continue;
        if (arrived?.phase === 'active' && arrived.activePlayerId === playerId) choices.push({ command: route.commands[0], state: arrived,
          score: evaluate(arrived, playerId) - route.commands.length * routeStep });
      }
    }
    choices.sort((a, b) => b.score - a.score);
    if (!choices.length) return observation.canCancelForceTargeting ? {
      command: command('cancel-targeting', playerId), explanation: `${profile.name} · no legal Force target`, evaluated,
    } : null;
    const beam = choices.slice(0, 5);
    // Snowball can charge Mana and return to Hand even when there is no enemy
    // attack lane. Compare that setup through the remaining turn before Dashing.
    if (profile.character === 'magician' && player.manaMode === 'generate' && player.manaPoints < 3
      && !choices.some(choice => choice.command.type === 'attack' && choice.command.targetKind === 'player')) {
      const snowballs = new Set(player.hand.filter(card => card.cardId === 'snowball-effect').map(card => card.instanceId));
      const charges = choices.filter(({ command, state: after }) => command.type === 'attack' && command.targetKind === 'object'
        && snowballs.has(command.cardInstanceId) && after.players[playerId].manaPoints > player.manaPoints
        && state.objects.some(object => object.id === command.targetId && object.kind === 'wooden-box'));
      beam.push(...charges.slice(0, 3));
    }
    // An approach can look worse in isolation, especially at low HP. Check
    // player attacks from outside the beam before discarding those moves.
    // A Summoned Merylin can still finish with a melee Attack at critical
    // HP, even if the approach itself scores poorly for enemy exposure.
    // A move can be worth making before the first Lightsaber stack is granted.
    const saberEchoIndex = profile.character === 'shinobi' && lightsaberStackCount(player) === 0
      && (!player.perkUsed || player.spellsingerExtraPerkUses)
      ? player.spellEcho.findIndex((card, index) => index > 0 && card?.cardId === 'higround-advantage') : -1;
    const searchAttackingMoves = profile.forecastAttackingMoves
      && (!profile.forecastEnemyApproach || player.hp > 4 || pressureWindow(state, playerId)
        || profile.character === 'merylin' && player.merylinSummonActive || saberEchoIndex > 0);
    const attackingMoves = searchAttackingMoves ? choices.slice(5).filter((choice) => choice.command.type === 'move'
      && choice.state.phase === 'active' && choice.state.players[playerId].actionsRemaining > 0) : [];
    const tacticalMoves = new Set(attackingMoves);
    const appleMoves = new Set(profile.character === 'magician' && state.appleObjects?.length
      ? choices.filter(choice => choice.command.type === 'move' && choice.state.phase === 'active'
        && (choice.state.appleObjects?.length ?? 0) < state.appleObjects!.length
        && choice.state.players[playerId].actionsRemaining > 0 && choice.state.players[playerId].movementRemaining > 0)
      : []);
    // Search one further decision only while we still control this ordinary turn.
    if (pressureWindow(state, playerId) && state.phase === 'active') {
      const approaches = pressureApproaches(state, playerId);
      for (const approach of approaches) {
        const choice = choices.find(c => c.command.type === 'move' && distance(c.command.to, approach.players[playerId].position) === 0);
        if (choice && !beam.includes(choice)) beam.push(choice);
      }
    }
    // Likewise check any walk that opens a hit on a Phylactery.
    const phylacteryMoves = new Set(choices.slice(5).filter(choice => choice.command.type === 'move'
      && phylacteryAttacks(choice.state, playerId).length > 0).slice(0, 4));
    for (const choice of new Set([...beam, ...attackingMoves, ...appleMoves, ...phylacteryMoves])) {
      if (choice.speculativeDraw) continue;
      if (!['active', 'dashing'].includes(choice.state.phase) || choice.state.activePlayerId !== playerId || choice.state.combatReveal) continue;
      const nextObservation = { state: choice.state, playerId, hiddenAttack: false };
      let best = choice.score;
      const firstCommandValue = commandValue(state, choice.state, choice.command, playerId);
      for (const cmd of candidates(choice.state, playerId)) {
        if (cmd.type === 'move' && choice.command.type === 'move') {
          // An Apple can fund a second leg that could not be selected from
          // the original square. Only extend that route to an immediate Attack.
          if (appleMoves.has(choice)) {
            const advanced = simulate(choice.state, cmd);
            if (advanced?.phase === 'active' && advanced.activePlayerId === playerId) {
              for (const attack of candidates(advanced, playerId)) {
                if (attack.type !== 'attack' || attack.targetKind !== 'player') continue;
                evaluated++;
                const next = scoredTransition({ state: advanced, playerId, hiddenAttack: false }, attack, false);
                if (next) best = Math.max(best, next.score + firstCommandValue - 0.35);
              }
            }
          }
          continue;
        }
        const gainsSaber = saberEchoIndex > 0 && cmd.type === 'use-echo-perk' && cmd.position === saberEchoIndex + 1;
        const breaksPhylactery = attacksPhylactery(choice.state, cmd, playerId);
        if (phylacteryMoves.has(choice) && !tacticalMoves.has(choice) && !breaksPhylactery) continue;
        if (tacticalMoves.has(choice) && !gainsSaber && !breaksPhylactery && cmd.type !== 'spectre-attack'
          && (cmd.type !== 'attack' || cmd.targetKind !== 'player')) continue;
        evaluated++;
        const next = scoredTransition(nextObservation, cmd);
        if (next) best = Math.max(best, next.score + firstCommandValue - 0.2);
      }
      choice.score = best;
    }
    choices.sort((a, b) => b.score - a.score);
    const first = choices[0];
    let best = first;
    const finishInPlace = (position: GameState) => {
      const ended = position.activePlayerId === playerId && ['active', 'dashing'].includes(position.phase)
        ? simulate(position, command('end-turn', playerId)) : null;
      return resolveForecast(ended ?? position, playerId);
    };
    const strongerBaseThreat = (candidate: GameState, baseline: GameState) =>
      Object.values(candidate.players).some(rival => rival.id !== playerId && rival.hp > 0
        && fortifiedThreat(candidate, playerId, rival) > fortifiedThreat(baseline, playerId, baseline.players[rival.id]));
    const onYellow = hasUsefulBonusDraw(state, playerId);
    const finalMove = first.command.type === 'move' && (state.phase === 'dashing' || isFyrebanksPiloting(state, playerId)
      || player.freeMoveUsed && spentTurn(state, playerId) && !player.spellsingerExtraAttacks)
      && Object.values(state.players).every(enemy => enemy.id === playerId || first.state.players[enemy.id].hp >= enemy.hp);
    const closing = (['guard', 'end-turn'].includes(first.command.type) || finalMove)
      && ['active', 'dashing'].includes(state.phase);
    // The shelter of a Tomb is worth more than a Yellow draw.
    const settledFinish = profile.routes && (closing || first.command.type === 'dash') ? finishInPlace(first.state) : null;
    const sheltered = Boolean(settledFinish && (inTomb(state, player) || inTomb(settledFinish, settledFinish.players[playerId])));
    const yellowMoves = closing && !sheltered && !onYellow && best.state.winner !== playerId
      ? choices.filter(choice => choice.command.type === 'move' && hasUsefulBonusDraw(choice.state, playerId)) : [];
    // A Yellow draw arrives only after the enemy's turn. An undefended
    // Merylin should not give up a safe Dash landing to collect it.
    const vulnerable = player.hp <= 6 || profile.character === 'merylin' && !player.hand.some(card => cardDefinition(card).kind === 'defend');
    if (yellowMoves.length) {
      const closingPlayer = finishInPlace(best.state).players[playerId];
      const finished = finishInPlace(first.state);
      const closingThreat = vulnerable ? approachThreat(finished, playerId) : 0;
      const safeYellow = yellowMoves.find(choice => {
        const scoreGap = first.score - choice.score;
        if (finalMove && scoreGap > 5 || profile.routes && scoreGap > 10) return false;
        // Preserve a ready Level 3 Attack return when a Yellow detour scores worse.
        if (player.highgroundAdvantageBuff && player.actionsRemaining > 0 && scoreGap > 2.5) return false;
        const moved = choice.state.players[playerId];
        const baseline = choice.state.activePlayerId === playerId ? player : closingPlayer;
        if (moved.hp <= 0 || moved.hp < baseline.hp) return false;
        if (moved.hand.filter(card => negative.has(card.cardId)).length > baseline.hand.filter(card => negative.has(card.cardId)).length) return false;
        const landing = finishInPlace(choice.state);
        return !strongerBaseThreat(landing, finished)
          && (!vulnerable || approachThreat(landing, playerId) <= closingThreat);
      });
      if (safeYellow) best = safeYellow;
    }
    // Apply the same Yellow preference to staying put. Otherwise one decision
    // can step onto Yellow and the next can spend Dash MOV undoing that move.
    const paidDash = first.command.type === 'dash' && !player.hand.some(card => negative.has(card.cardId));
    if (onYellow && !sheltered && (finalMove || paidDash) && best.state.winner !== playerId) {
      const finishing = choices.find(choice => (choice.command.type === 'end-turn' || choice.command.type === 'guard') && first.score - choice.score <= 5);
      if (finishing) {
        const stayed = finishInPlace(finishing.state);
        const landing = finishInPlace(first.state);
        const betterRoute = strongerBaseThreat(stayed, landing)
          || vulnerable && approachThreat(stayed, playerId) > approachThreat(landing, playerId);
        if (!betterRoute && stayed.players[playerId].hp >= player.hp) best = finishing;
      }
    }
    const reason = best !== first ? 'Yellow Square for the next-turn draw' : `tactical score ${best.score.toFixed(1)}`;
    return { command: best.command, explanation: `${profile.name} · ${best.command.type.replaceAll('-', ' ')} · ${reason}`, evaluated };
  }
  return { choose, decisionPending, candidates };
}
