import { activeWrecknaPhylactery, applicableCombatCardInstanceIds, canUndoLastAction, canUndoMovement, cardDefinition,
  cellLabel, combatAttackBoostApplicable, isCardRevealedToOpponents, movementCancellationPath, type CardInstance, type Cell,
  type GameState, type PlayerId, type PlayerState } from '../shared/game.ts';
import type { OnlineInfo, OnlineSource, OnlineView } from '../shared/online-view.ts';
import type { ReplayCue } from '../shared/match-replay.ts';

type Source = OnlineSource & {
  privateNotice?: { playerId: PlayerId };
};

// Engine extensions are frequently attached outside the GameState declaration.
// New top-level continuations must be reviewed before going on the wire.
const fields = new Set(`
  online boardSize turn activePlayerId phase players objects elevations arenaId roundFirstPlayerId
  simultaneousCombatStack series matchStartedAt matchEndedAt perkMode merylinLooks orkkLooks characterLooks winner log damageLog privateNotice
  objectPushAnimations spellProjectiles blessingAnimations pendingAttack combatReveal perkUndoRevision
  lordaeronPlacement openingSetup questPhases squareModifications flameSquareCreators flameVisits
  appleObjects swampPickups pipeTurnIndex pipeFloodUntil fyrebanksShovedDelayMs fyrebanksControlledBurningDash
  lensPerk pendingLensBurning pyrodash pendingArcaneBarrier pendingCounterflame countaSpell bakDoor
  charge dashCancellation danceThrough doubleJump forceThrow forcePull arkaneArow armDaWiz preparation arcaneMissle
  chainLightning magicHand shizzle mindTricks forceDisarm flurry pendingManaChoice boomerang
  spiritGuardian spiritAttackExitPlayerId yamato objectLightbringer frostmourne kamelotChanges kamelotRemoval
  weaverChoice weaverChoiceLastRound narrativeChoice mockingjayNarrativeSpend onceUponReturn
  wrecknaWisdom wrecknaPhylacteryChoice testPhylactery sacrificeTomb lichdom dakkoth sap necronomicon
  necronomiconExtraTomb decay shadowBarter immortality fireball portal
  spectreReplicaPlacement spectrePerkOrigin spectreShadow spectreStatusChoice pendingAnguish
  pendingSplit sweetPotato innerPeace mindBlast
`.trim().split(/\s+/));

const privateFields = new Set([
  'stateJson', 'deferredAfterCombatState', 'combatStackSelections', 'counterflameBefore', 'counterflameDefenseInstanceId',
  'challengeCards', 'byrningReserve', 'payment', 'preCombatLog',
  'revealedToPlayerIds', 'blessingShieldHeldBeforeBlessedBlock', 'pendingPerkUseEvent',
]);

// Copy only presentation fields. In particular never descend into serialized
// state, targeting rollback, private player copies or defense continuations.
function scrub(value: object, oracle: object | undefined, draw: object | null | undefined, concealedId?: string) {
  for (const [key, entry] of Object.entries(value)) {
    if (key === 'undo') Reflect.set(value, key, null);
    else if (key === 'drawnInstanceIds' && value !== draw) Reflect.deleteProperty(value, key);
    else if (key.startsWith('oracle') && key !== 'oracleValue' && value !== oracle) Reflect.deleteProperty(value, key);
    else if (concealedId && (key === 'combat' || key === 'breezyCombat') && entry?.cardInstanceId === concealedId) Reflect.deleteProperty(value, key);
    else if (privateFields.has(key) || key.endsWith('DefenseCommand') || key === 'defenseCommand') Reflect.deleteProperty(value, key);
    else if (entry && typeof entry === 'object') scrub(entry, oracle, draw, concealedId);
  }
}

function ownDeck(player: PlayerState) {
  // Known tops are legal. The rest is a multiset, including instance IDs
  // needed for Kamelot and Phase Three. Never preserve shuffle order.
  const deck = [...player.deck].sort((a, b) => a.cardId.localeCompare(b.cardId) || a.instanceId.localeCompare(b.instanceId));
  const known = player.knownTopCardIds?.length ? player.knownTopCardIds : player.knownTopCardId ? [player.knownTopCardId] : [];
  const top: CardInstance[] = [];
  for (const cardId of known) {
    const at = deck.findIndex(card => card.cardId === cardId);
    if (at < 0) break;
    top.push(deck.splice(at, 1)[0]);
  }
  return deck.concat(top.reverse());
}

function returnSquare(state: GameState, seat: PlayerId): Cell | undefined {
  if (state.players[seat].character !== 'shinobi' || state.movementUndo?.playerId !== seat) return;
  try {
    const { x, y } = JSON.parse(state.movementUndo.stateJson).players[seat].position;
    if (Number.isInteger(x) && Number.isInteger(y)) return { x, y };
  } catch { /* Old undo data without a visual origin. */ }
}

function permissions(state: GameState, seat?: PlayerId): OnlineInfo {
  const attacker = state.pendingAttack;
  const stack = state.phase === 'choosing-combat-stack';
  const actor = seat && state.players[seat];
  const movement = !!seat && canUndoMovement(state, seat);
  const origin = movement ? returnSquare(state, seat) : undefined;
  return {
    zones: {},
    canUndo: !!seat && canUndoLastAction(state, seat),
    canUndoMovement: movement,
    returnSquare: origin,
    returnPath: seat && origin ? movementCancellationPath(state, seat, origin) : undefined,
    combatCards: seat && stack ? applicableCombatCardInstanceIds(state, seat) : [],
    might: !!(stack && attacker && seat && attacker.attackerId === seat && !attacker.heatedDebateStackOnly
      && actor?.character === 'wreckna' && !actor.brainFreezeCombatBlocked && actor.movementRemaining > 0 && combatAttackBoostApplicable(state)
      && activeWrecknaPhylactery(state, seat, 'might')),
  };
}

function visiblePlayer(player: PlayerState, seat: PlayerId | undefined, hiddenAttack?: string): PlayerState {
  const own = player.id === seat;
  const visible = (card: CardInstance) => card.instanceId !== hiddenAttack;
  const publicZone = (cards: CardInstance[], zone: string) => cards.filter(visible).map((card, i) => own ? card
    : { ...card, instanceId: `public-${player.id}-${zone}-${i}` });
  const hand = own ? player.hand : player.hand.filter(card => visible(card) &&
    (cardDefinition(card).kind === 'status' || isCardRevealedToOpponents(player, card, seat)))
    .map((card, i) => ({ ...card, revealedToOpponent: true,
      instanceId: seat ? card.instanceId : `public-${player.id}-hand-${i}` }));
  // Only the public counters used by the status strip survive for other seats.
  const deck = own ? ownDeck(player) : player.deck.filter(c => ['exhaust', 'grave-chill', 'boomerang', 'boomerang-draw'].includes(c.cardId))
    .map(c => c.cardId).sort().map((cardId, i) => ({ cardId, instanceId: 'counter-' + i }));
  return {
    ...player, hand, deck, discard: publicZone(player.discard, 'discard'), queuedBlessingCardIds: [],
    removedDeck: player.removedDeck && publicZone(player.removedDeck, 'removed'),
    knownTopCardId: own ? player.knownTopCardId : null, knownTopCardIds: own ? player.knownTopCardIds : [],
    perkMode: player.perkMode && { pendingChoices: player.perkMode.pendingChoices, remaining: own ? player.perkMode.remaining : [] },
  };
}

// Engine text includes unrevealed cards. Build recent activity once, only from
// board changes, public animation cues and revealed combat values.
export function publicBattleLog(state: OnlineSource, previous?: OnlineView | null, cues: ReplayCue[] = []) {
  const lines: string[] = [];
  const player = (id: PlayerId) => state.players[id].name;
  const card = (cardId: CardInstance['cardId']) => cardDefinition({ cardId, instanceId: '' }).name;
  if (previous?.activePlayerId !== state.activePlayerId || previous.turn !== state.turn)
    lines.push(`Round ${state.turn} · ${player(state.activePlayerId)} is active.`);
  if (previous && (previous.perkUndoRevision ?? 0) !== (state.perkUndoRevision ?? 0))
    lines.push(`${player(state.activePlayerId)} undid an action.`);
  for (const cue of cues) {
    if (cue.kind === 'action') lines.push(`${player(cue.playerId)} used ${cue.name}.`);
    if (cue.kind === 'card') lines.push(`${player(cue.playerId)} played ${card(cue.cardId)}.`);
    if (cue.kind === 'perk') lines.push(`${player(cue.event.playerId)} used ${cue.event.name}.`);
  }
  for (const current of Object.values(state.players)) {
    const from = previous?.players[current.id]?.position;
    if (from && (from.x !== current.position.x || from.y !== current.position.y))
      lines.push(`${current.name} moved from ${cellLabel(from)} to ${cellLabel(current.position)}.`);
  }
  const combat = state.combatReveal;
  if (combat && state.pendingAttack && (!previous?.combatReveal || previous.combatReveal.attackTotal !== combat.attackTotal
    || previous.combatReveal.defendTotal !== combat.defendTotal)) {
    const { attackerId, defenderId } = state.pendingAttack;
    const defense = combat.defendCardId ? card(combat.defendCardId) : 'No defense';
    lines.push(`${player(attackerId)} · ${card(combat.attackCardId)} (${combat.attackTotal} ATT) vs ${player(defenderId)} · ${defense} (${combat.defendTotal} DEF).`);
  }
  for (const entry of state.damageLog?.slice(previous?.damageLog?.length ?? 0) ?? [])
    lines.push(`Round ${entry.turn} · ${player(entry.targetId)} ${entry.eventType === 'damage' ? 'lost' : 'recovered'} ${entry.amount} HP (${entry.hpAfter} HP).`);
  if (state.phase === 'finished' && previous?.phase !== 'finished')
    lines.push(state.winner ? `${player(state.winner)} won the battle.` : 'The battle ended in a draw.');
  return lines.reverse().concat(previous?.log ?? []).slice(0, 100);
}

// No seat means common knowledge only, for the diagnostic timeline and replay.
export function onlineView(source: Source, seat?: PlayerId, log = publicBattleLog(source)): OnlineView {
  const online = permissions(source, seat);
  const attack = source.pendingAttack;
  const defender = !!attack && attack.defenderId === seat;
  const hidden = attack && attack.attackerId !== seat && !source.combatReveal && !attack.combatResolutionCommitted
    && !(defender && attack.oracleAttackRevealed);
  if (hidden) {
    const { attackerId, defenderId, attackerPosition, defenderPosition, attackerBody, defenderBody,
      attackerReplicaId, defenderReplicaId, defenderTombId, wisdomDefenseBonus } = attack;
    online.concealedAttack = { attackerId, defenderId, attackerPosition, defenderPosition, attackerBody, defenderBody,
      attackerReplicaId, defenderReplicaId, defenderTombId, wisdomDefenseBonus,
      oracleInstanceId: defender ? attack.oracleInstanceId : undefined,
      oracleRequiredInstanceIds: defender ? attack.oracleRequiredInstanceIds : undefined };
  }
  const players = { ...source.players };
  for (const player of Object.values(source.players)) {
    online.zones[player.id] = { hand: player.hand.length, deck: player.deck.length,
      queuedBlessings: player.queuedBlessingCardIds?.length || undefined };
    players[player.id] = visiblePlayer(player, seat, hidden ? attack.cardInstanceId : undefined);
  }

  const pendingAttack = !hidden && attack ? { ...attack } : null;
  const quests = source.questPhases;
  const reward = quests?.phaseReward ?? null;
  const opening = source.openingSetup;
  const series = source.series;
  const mind = source.mindTricks;
  const view: OnlineView = {
    ...source, online, players, pendingAttack,
    onceUponReturn: seat && source.onceUponReturn?.playerId === seat ? source.onceUponReturn : undefined,
    narrativeChoice: seat && source.narrativeChoice?.kazkaId === seat ? source.narrativeChoice : undefined,
    mockingjayNarrativeSpend: seat && source.mockingjayNarrativeSpend?.playerId === seat ? source.mockingjayNarrativeSpend : undefined,
    series: series && { mode: series.mode, hotseat: series.hotseat, match: series.match, characters: series.characters,
      wins: series.wins, ready: series.ready, results: series.results, startedAt: series.startedAt, endedAt: series.endedAt, perkMode: series.perkMode },
    openingSetup: opening && { ...opening, focusByPlayer: seat ? { [seat]: opening.focusByPlayer[seat] } : {} },
    questPhases: quests && { ...quests, progression: seat ? { [seat]: quests.progression[seat] } : {},
      phaseReward: reward && { phase: reward.phase, pendingPlayerIds: reward.pendingPlayerIds, completedPlayerIds: reward.completedPlayerIds,
        playerProgress: seat ? { [seat]: reward.playerProgress?.[seat] } : {} } },
    mindTricks: mind && { ...mind, revealedInstanceIds: seat === mind.casterId || seat === mind.enemyId ? mind.revealedInstanceIds : [] },
    dashCancellation: null,
    log,
  };
  for (const key of Object.keys(view)) if (!fields.has(key)) Reflect.deleteProperty(view, key);
  if (!seat || source.privateNotice?.playerId !== seat) Reflect.deleteProperty(view, 'privateNotice');
  const copy = structuredClone(view);
  const oracle = defender ? copy.pendingAttack ?? copy.online.concealedAttack : undefined;
  scrub(copy, oracle, copy.onceUponReturn, hidden ? attack.cardInstanceId : undefined);
  return copy;
}
