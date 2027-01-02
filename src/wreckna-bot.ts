import {
  STARTING_DECKS, applicableCombatCardInstanceIds, availableNecronomiconTombSquares, canDefendInsideTomb, cardDefinition, cellLabel,
  dakkothExtraTombAvailable, distance, effectiveAttackRange, effectiveMoveRange, hasLineOfSight, immortalitySacrificeOptions, isBurningSquare, isFixedWallObject,
  movementCost, movementPath, testPhylacteryTargetEligible, wrecknaPerkTargetInRange, wrecknaTombMoveCost, wrecknaWisdomPaymentAction,
  type BoardObject, type CardInstance, type CardTypeId, type Cell, type GameCommand, type GameState, type PlayerId, type PlayerState,
} from '../shared/game.ts';
import { botArenaCells, createNagrandPlanner, type BotRoute } from './nagrand-bot-core.ts';

const deck = STARTING_DECKS.wreckna;
type PhylacteryType = NonNullable<BoardObject['phylacteryType']>;

/** The Tomb currently sheltering Wreckna, if any. */
function shelter(state: GameState, player: PlayerState): BoardObject | undefined {
  return player.wrecknaInsideTombId
    ? state.objects.find(object => object.id === player.wrecknaInsideTombId && object.kind === 'tomb') : undefined;
}

const ownPhylacteries = (state: GameState, id: PlayerId) => state.objects.filter(object => object.phylacteryOwnerId === id && object.phylacteryType);
const livingEnemies = (state: GameState, id: PlayerId) => Object.values(state.players).filter(player => player.id !== id && player.hp > 0);
const nearestEnemyDistance = (state: GameState, id: PlayerId, cell: Cell) =>
  Math.min(99, ...livingEnemies(state, id).map(enemy => distance(enemy.position, cell)));

/** Walking prices on recent boards. Budget is the MOV an unsuccessful search was allowed. */
const walks = new Map<string, Map<string, { cost: number | null; budget: number }>>();

function walkPrices(state: GameState, player: PlayerState) {
  const key = JSON.stringify([state.boardSize, (state as GameState & { arenaId?: string }).arenaId, state.elevations, state.squareModifications, state.pipeFloodUntil, state.pipeTurnIndex, player.traitBlocked,
    state.objects.map(object => [object.kind, object.position, object.ownerId, object.guardianLevel]),
    Object.values(state.players).filter(other => other.id !== player.id).map(other => [other.position, other.hp > 0])]);
  let prices = walks.get(key);
  if (!prices) {
    if (walks.size >= 256) walks.clear();
    walks.set(key, prices = new Map());
  }
  return prices;
}

/**
 * Every Square the remaining MOV can reach, including walks that pass through
 * linked Tombs: entering has a price, and steps between touching Tombs are free.
 */
export function wrecknaRoutes(state: GameState, id: PlayerId): BotRoute[] {
  const start: BotRoute & { walked: boolean } = { state, commands: [], walked: false };
  const routes = [start];
  if (state.players[id].hand.some(card => card.cardId === 'panic')) return routes;
  const occupied = new Set([...state.objects.map(object => object.position), ...Object.values(state.players).map(player => player.position)].map(cellLabel));
  const nodeKey = (player: PlayerState) => `${cellLabel(player.position)}:${shelter(state, player) ? 1 : 0}`;
  const best = new Map([[nodeKey(state.players[id]), start]]);
  const queue = [start];
  const prices = walkPrices(state, state.players[id]);
  const walkPrice = (from: GameState, player: PlayerState, to: Cell) => {
    const key = `${cellLabel(player.position)}>${cellLabel(to)}`;
    const known = prices.get(key);
    if (known && (known.cost !== null || known.budget >= player.movementRemaining)) return known.cost;
    const path = movementPath(from, player, to, { maximumCost: player.movementRemaining });
    const cost = path.length && !path.some(cell => isBurningSquare(state, cell)) ? movementCost(from, player, path) : null;
    prices.set(key, { cost, budget: player.movementRemaining });
    return cost;
  };
  const tombs = state.objects.filter(object => object.kind === 'tomb');
  while (queue.length) {
    queue.sort((a, b) => b.state.players[id].movementRemaining - a.state.players[id].movementRemaining || a.commands.length - b.commands.length);
    const current = queue.shift()!;
    const player = current.state.players[id];
    if (best.get(nodeKey(player)) !== current) continue;
    const reach = (to: Cell, cost: number, tombId: string | null, walked: boolean) => {
      const next = { walked, commands: [...current.commands, { type: 'move', playerId: id, to } as GameCommand], state: { ...state,
        players: { ...state.players, [id]: { ...player, position: to, wrecknaInsideTombId: tombId, movementRemaining: player.movementRemaining - cost } } } };
      const key = nodeKey(next.state.players[id]), known = best.get(key);
      if (known) {
        const saved = known.state.players[id].movementRemaining - next.state.players[id].movementRemaining;
        if (saved > 0 || saved === 0 && known.commands.length <= next.commands.length) return;
      }
      best.set(key, next);
      queue.push(next);
    };
    for (const tomb of tombs) {
      if (distance(tomb.position, player.position) !== 1) continue;
      const cost = wrecknaTombMoveCost(current.state, player, tomb.position);
      if (cost !== null && cost <= player.movementRemaining) reach(tomb.position, cost, tomb.id, false);
    }
    // One walk already finds the shortest route, so only a Tomb starts another.
    if (current.walked || player.movementRemaining <= 0) continue;
    for (const to of botArenaCells(state)) {
      const away = distance(to, player.position);
      if (!away || away > player.movementRemaining || occupied.has(cellLabel(to))) continue;
      const cost = walkPrice(current.state, player, to);
      if (cost !== null && cost <= player.movementRemaining) reach(to, cost, null, true);
    }
  }
  return [...best.values()];
}

/** How many own Tombs, including this one, touch each other in a chain from a Square. */
function tombChain(state: GameState, from: Cell): BoardObject[] {
  const left = state.objects.filter(object => object.kind === 'tomb');
  const chain: BoardObject[] = [];
  const edge = [from];
  while (edge.length) {
    const cell = edge.pop()!;
    for (let index = left.length - 1; index >= 0; index--) {
      if (distance(left[index].position, cell) > 1) continue;
      const [tomb] = left.splice(index, 1);
      chain.push(tomb);
      edge.push(tomb.position);
    }
  }
  return chain;
}

/** New Tombs should extend the chain: close to a Tomb or to Wreckna, and out of the enemy's first step. */
function tombSquareValue(state: GameState, id: PlayerId, cell: Cell): number {
  const player = state.players[id];
  const touching = state.objects.filter(object => object.kind === 'tomb' && distance(object.position, cell) === 1).length;
  const away = distance(player.position, cell);
  const enemy = nearestEnemyDistance(state, id, cell);
  return Math.min(2, touching) * 3 + (away === 1 ? 3 : 0) - Math.max(0, away - 2)
    + Math.min(4, enemy) * 0.8 - (enemy <= 1 ? 2 : 0)
    // Bridge toward the enemy while healthy, retreat toward the edge when hurt.
    - (player.hp >= 9 ? Math.max(0, enemy - 3) * 0.7 : 0) + ((state.elevations[cellLabel(cell)] ?? 0) > 0 ? -0.6 : 0);
}

function tombSquares(state: GameState, id: PlayerId, range?: number): Cell[] {
  const player = state.players[id];
  const taken = new Set([...state.objects.map(object => object.position), ...Object.values(state.players).filter(other => other.hp > 0).map(other => other.position)].map(cellLabel));
  return botArenaCells(state).filter(cell => !taken.has(cellLabel(cell)) && wrecknaPerkTargetInRange(state, player, cell, range))
    .map(cell => ({ cell, value: tombSquareValue(state, id, cell) })).sort((a, b) => b.value - a.value).slice(0, 4).map(entry => entry.cell);
}

/** Hide Phylacteries beyond the enemy's reach and away from each other. */
function vesselValue(state: GameState, id: PlayerId, object: BoardObject): number {
  const enemies = livingEnemies(state, id);
  const danger = enemies.reduce((total, enemy) => total + Math.max(0, effectiveMoveRange(enemy) + effectiveAttackRange(state, enemy) + 1 - distance(enemy.position, object.position)), 0);
  const covered = enemies.every(enemy => !hasLineOfSight(state, enemy.position, object.position));
  const others = ownPhylacteries(state, id).filter(other => other.id !== object.id);
  const spread = Math.min(4, ...others.map(other => distance(other.position, object.position)));
  return -danger * 1.2 + (covered ? 1 : 0) + (others.length ? spread * 0.4 : 0)
    // A Box breaks on the first collision. Infusing a damaged Tomb repairs it.
    + (object.kind === 'tomb' ? 1 + (object.hp < object.maxHp ? 0.6 : 0) : 0);
}

const canHoldSoul = (object: BoardObject) => !object.phylacteryType && !isFixedWallObject(object) && object.kind !== 'spirit-guardian' && object.kind !== 'orkk-shield';

function vessels(state: GameState, id: PlayerId, limit = 3): BoardObject[] {
  const player = state.players[id];
  return state.objects.filter(object => canHoldSoul(object) && wrecknaPerkTargetInRange(state, player, object.position))
    .sort((a, b) => vesselValue(state, id, b) - vesselValue(state, id, a)).slice(0, limit);
}

/** Spend the Tomb that protects Wreckna or the chain least. */
function sacrifices(state: GameState, id: PlayerId): BoardObject[] {
  const player = state.players[id];
  const keep = (tomb: BoardObject) => (tomb.phylacteryType ? 20 : 0) + (tomb.id === player.wrecknaInsideTombId ? 9 : 0)
    + (distance(player.position, tomb.position) === 1 ? 2 : 0) + tomb.hp
    + state.objects.filter(other => other.kind === 'tomb' && distance(other.position, tomb.position) === 1).length;
  return state.objects.filter(object => object.kind === 'tomb' && object.ownerId === id && wrecknaPerkTargetInRange(state, player, object.position))
    .sort((a, b) => keep(a) - keep(b)).slice(0, 2);
}

/** The Card this Hand can best do without, keeping one answer for the coming defense. */
function wisdomPayments(state: GameState, id: PlayerId): CardInstance[] {
  const player = state.players[id], inside = shelter(state, player);
  const usable = player.hand.filter(card => cardDefinition(card).kind === 'defend' && (!inside || canDefendInsideTomb(player, card)));
  const need = (card: CardInstance) => {
    const definition = cardDefinition(card);
    if (definition.kind === 'status') return definition.negative ? -5 : 7;
    return (priorities[card.cardId] ?? 2) + (usable.includes(card) ? 2 + (usable.length === 1 ? 6 : 0) : 0);
  };
  return player.hand.filter(card => wrecknaWisdomPaymentAction(player.hand, card)).sort((a, b) => need(a) - need(b));
}

function wrecknaChoices(state: GameState, playerId: PlayerId): GameCommand[] | undefined {
  const player = state.players[playerId];
  const phase = state.phase as string;
  const make = (type: string, fields: Record<string, unknown> = {}) => ({ type, playerId, ...fields }) as GameCommand;
  const decline = make('wreckna-phylactery-decline');
  const enemies = () => [
    ...livingEnemies(state, playerId).map(enemy => ({ targetId: enemy.id, targetKind: 'player' })),
    ...state.objects.filter(object => object.kind === 'spectre-replica' && object.ownerId && object.ownerId !== playerId).map(object => ({ targetId: object.id, targetKind: 'replica' })),
  ];
  switch (phase) {
    case 'choosing-combat-stack': return [
      make('combat-stack-choice', { cardInstanceId: null }),
      ...applicableCombatCardInstanceIds(state, playerId).map(cardInstanceId => make('combat-stack-choice', { cardInstanceId })),
      ...immortalitySacrificeOptions(state, playerId).map(object => make('immortality-phylactery-choice', { objectId: object.id })),
      // The rules reject it without Phylactery of Might and 1 MOV.
      ...(state.pendingAttack?.attackerId === playerId ? [make('wreckna-might-choice', { use: true })] : []),
    ];
    // Drawing first never shrinks the Hand, and the discard buys +1 DEF.
    case 'wreckna-wisdom-offer': return [make('wreckna-wisdom-choice', { use: player.deck.length + player.discard.length > 0 })];
    case 'wreckna-wisdom-discard': return wisdomPayments(state, playerId).slice(0, 1).map(card => make('wreckna-wisdom-discard', { cardInstanceId: card.instanceId }));
    case 'choosing-lichdom-target': return [make('lichdom-decline-phylactery'),
      ...vessels(state, playerId, 6).map(object => make('lichdom-target', { objectId: object.id }))];
    case 'choosing-lichdom-copy': {
      const copies = new Map(player.hand.filter(card => cardDefinition(card).kind !== 'status').map(card => [card.cardId, card]));
      return [...(copies.size ? copies.values() : player.hand)].map(card => make('lichdom-copy-choice', { cardInstanceId: card.instanceId }));
    }
    case 'choosing-wreckna-phylactery': {
      const choice = (state as GameState & { wrecknaPhylacteryChoice?: { availableTypes: PhylacteryType[]; replacementRequired?: boolean } | null }).wrecknaPhylacteryChoice;
      return [...(choice?.availableTypes ?? []).map(phylacteryType => make('wreckna-phylactery-choice', { phylacteryType })), ...(choice?.replacementRequired ? [decline] : [])];
    }
    case 'choosing-wreckna-phylactery-replace': return [decline,
      ...ownPhylacteries(state, playerId).map(object => make('wreckna-phylactery-replace', { objectId: object.id }))];
    case 'choosing-dakkoth-tomb-square': return tombSquares(state, playerId).map(to => make('dakkoth-tomb-square', { to }));
    case 'choosing-dakkoth-tomb-sacrifice': return sacrifices(state, playerId).map(object => make('dakkoth-tomb-sacrifice', { objectId: object.id }));
    case 'choosing-dakkoth-phylactery-target': return [
      ...vessels(state, playerId).map(object => make('dakkoth-phylactery-target', { objectId: object.id })),
      ...(dakkothExtraTombAvailable(state) ? tombSquares(state, playerId).slice(0, 3).map(to => make('dakkoth-tomb-square', { to })) : []),
      decline,
    ];
    case 'choosing-necronomicon-tomb': return state.objects.filter(object => object.kind === 'tomb' && !object.phylacteryType
      && wrecknaPerkTargetInRange(state, player, object.position)).map(object => make('necronomicon-tomb-target', { objectId: object.id }));
    case 'choosing-necronomicon-extra-tomb': return [
      ...availableNecronomiconTombSquares(state).map(to => ({ to, value: tombSquareValue(state, playerId, to) })).sort((a, b) => b.value - a.value)
        .slice(0, 4).map(({ to }) => make('necronomicon-extra-tomb-square', { to })),
      make('necronomicon-extra-tomb-square', { to: null }),
    ];
    case 'choosing-sap-target': return enemies().map(target => make('sap-target', target));
    case 'choosing-decay-target': return enemies().map(target => make('decay-target', target));
    case 'choosing-shadow-barter-tomb-square':
    case 'shadow-barter-tomb-offer': return tombSquares(state, playerId).map(to => make('shadow-barter-tomb-square', { to }));
    case 'choosing-sacrifice-tomb-square': return tombSquares(state, playerId).map(to => make('sacrifice-tomb-square', { to }));
    case 'choosing-test-phylactery-target': {
      const targets = state.objects.filter(object => testPhylacteryTargetEligible(state, player, object))
        .sort((a, b) => vesselValue(state, playerId, b) - vesselValue(state, playerId, a)).slice(0, 5);
      return targets.length ? targets.map(object => make('test-phylactery-target', { objectId: object.id })) : [make('cancel-targeting')];
    }
    case 'choosing-immortality-phylactery': return ownPhylacteries(state, playerId).map(object => make('immortality-phylactery-choice', { objectId: object.id }));
    default: return undefined;
  }
}

const priorities: Partial<Record<CardTypeId, number>> = {
  'finger-of-death': 5.2, 'bone-chill': 5.3, hex: 4.6, enfeeble: 4.6, 'shadow-barter': 4.8,
  graveyard: 5.8, 'tomb-block': 5, 'brain-freeze': 4.3, sacrifice: 3.8, immortality: 5,
  lichdom: 5.2, dakkoth: 5.3, necronomicon: 5.1, sap: 3.5, decay: 3.9,
};

/** Share of the danger that remains once an enemy has to break the Phylactery first. */
function exposedPhylactery(state: GameState, id: PlayerId, object: BoardObject): boolean {
  return livingEnemies(state, id).some(enemy => distance(enemy.position, object.position) <= effectiveMoveRange(enemy) + effectiveAttackRange(state, enemy));
}

const planner = createNagrandPlanner({
  character: 'wreckna', name: 'Wreckna',
  focus: [...deck.attackFocus, ...deck.defendFocus],
  focusAgainst: { orkk: 'bone-chill', merylin: 'bone-chill', shinobi: 'graveyard', magician: 'graveyard', 'john-christ': 'finger-of-death', fyrebanks: 'bone-chill' },
  priorities,
  candidates: wrecknaChoices,
  routes: wrecknaRoutes,
  forecastPhases: ['choosing-lichdom-target', 'choosing-lichdom-copy', 'choosing-wreckna-phylactery', 'choosing-wreckna-phylactery-replace',
    'choosing-dakkoth-tomb-square', 'choosing-dakkoth-tomb-sacrifice', 'choosing-dakkoth-phylactery-target', 'choosing-necronomicon-tomb',
    'choosing-necronomicon-extra-tomb', 'choosing-sap-target', 'choosing-decay-target', 'choosing-shadow-barter-tomb-square',
    'choosing-sacrifice-tomb-square', 'choosing-test-phylactery-target'],
  forecastFinishingMoves: true,
  forecastAttackingMoves: true,
  forecastDashMovement: true,
  forecastUnknownDraws: true,
  contextualDiscards: true,
  turnAwarePositioning: true,
  forecastCombatPressure: true,
  settleSpentTurnMovement: true,
  resources(state, id) {
    const player = state.players[id];
    const souls = ownPhylacteries(state, id);
    const wounded = Math.max(0, Math.min(1, (12 - player.hp) / 9));
    const attacks = player.hand.filter(card => cardDefinition(card).kind === 'attack').length;
    const defenders = player.hand.filter(card => cardDefinition(card).kind === 'defend').length;
    const might = attacks ? 9 + (player.hand.some(card => card.cardId === 'finger-of-death') ? 2 : 0) : 7.5;
    const worth: Record<PhylacteryType, number> = { might, ritual: 8 + (player.spellEcho.some(card => card?.cardId === 'lichdom' || card?.cardId === 'dakkoth') ? 1.5 : 0),
      wisdom: 7.5 + wounded * 2 };
    let value = 0;
    // Any surviving Phylactery holds Wreckna at 1 HP. Two in different places survive one enemy turn.
    const guards = souls.map(object => (worth[object.phylacteryType!] + vesselValue(state, id, object) * 0.5)
      * (exposedPhylactery(state, id, object) ? 0.7 : 1) * (object.hp < object.maxHp ? 0.9 : 1));
    for (const guard of guards) value += guard;
    if (souls.length && !player.traitBlocked) {
      value += wounded * 12 + Math.max(0, 7 - player.hp) ** 2 * 0.45;
      if (souls.some(object => !exposedPhylactery(state, id, object))) value += wounded * 8;
      if (souls.length > 1) value += wounded * 4;
    }
    // Lichdom and Dakkoth are the two dependable ways to a Phylactery. Keep them in reach of the Echo.
    const makers = [...player.hand, ...player.spellEcho].filter(card => card?.cardId === 'lichdom' || card?.cardId === 'dakkoth').length;
    value += Math.min(2, makers) * (souls.length < 2 ? 3.5 : 1.5);
    const tombs = state.objects.filter(object => object.kind === 'tomb' && object.ownerId === id).length;
    const echo = player.spellEcho.reduce((total, card, index) => total + (card ? index * 1.6 : 0), 0);
    // Once the last Action Quest ends, the most Total Damage wins whatever the HP.
    // Healing in a Tomb does not catch up, so a long match has to be won by hitting.
    const late = Math.max(0, Math.min(1, (state.turn - 10) / 12));
    const lead = (player.matchStats?.totalDamage ?? 0) - Math.max(0, ...livingEnemies(state, id).map(enemy => enemy.matchStats?.totalDamage ?? 0));
    value += lead * late * 9;
    // Keep an answer for the enemy's turn and an Attack for the next one.
    return value + Math.min(3, tombs) * 1.7 + Math.min(6, Math.max(0, tombs - 3)) * 0.25 + echo + (defenders ? 4 + Math.min(2, defenders - 1) * 1.5 : 0)
      + (attacks ? 2.5 : 0) + (player.dakkothRangeBonus ?? 0) * 0.8;
  },
  position(state, id, { threat }) {
    const player = state.players[id];
    const inside = shelter(state, player);
    const enemies = livingEnemies(state, id);
    const answers = player.hand.filter(card => cardDefinition(card).kind === 'defend' && (!inside || canDefendInsideTomb(player, card))).length;
    const guarded = ownPhylacteries(state, id).length > 0 && !player.traitBlocked;
    let value = 0;
    for (const enemy of enemies) {
      const danger = threat(state, id, enemy);
      // A revealed Defend Card cannot hit anyone.
      const hits = Math.min(2, enemy.hand.filter(card => card.instanceId.startsWith('unknown-') || cardDefinition(card).kind !== 'defend').length);
      const blocked = Math.min(hits, answers);
      // Two to three HP through an open Hand, and about one through a block.
      const damage = (blocked * 0.9 + (hits - blocked) * 2.7 + (inside ? 0 : 0.5)) * danger;
      value -= Math.min(player.hp, damage) * (player.hp <= 7 ? 5 : 3.2);
      if (damage >= player.hp - 0.5) value -= (guarded ? 8 : 34) * danger;
    }
    if (inside && !player.traitBlocked) value += player.hp < player.maxHp ? 6.5 : 1.5;
    const chain = tombChain(state, player.position);
    value += Math.min(3, chain.length) * 0.9;
    // From here, can next turn's Free Move through the chain open an Attack again?
    const gates = [player.position, ...chain.map(tomb => tomb.position)];
    const reach = effectiveAttackRange(state, player) + effectiveMoveRange(player);
    const gap = Math.min(...enemies.flatMap(enemy => gates.map(gate => distance(gate, enemy.position))), 99) - reach;
    return value - (gap > 0 && enemies.length ? Math.min(6, gap) * (player.hp >= 8 ? 2.2 : 0.8) : 0);
  },
  commandValue(before, after, command, id) {
    // Using a Perk sends it back to the first Echo slot. Wait for the level that raises a Phylactery.
    if (command.type === 'use-echo-perk') return command.position === 1 ? -4.5 : command.position === 2 ? -1 : 0;
    if (command.type !== 'attack' || command.targetKind !== 'object') return 0;
    const card = before.players[id].hand.find(entry => entry.instanceId === command.cardInstanceId);
    // Shadow Barter still draws and raises a Tomb. Other Attacks waste their effect on a Box.
    if (before.objects.some(object => object.id === command.targetId && object.kind === 'tomb' && object.ownerId === id)) return -14;
    return card?.cardId === 'shadow-barter' ? 0 : -3.5;
  },
});

export const chooseWrecknaCommand = planner.choose;
export const wrecknaDecisionPending = planner.decisionPending;
