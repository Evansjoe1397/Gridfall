import {
  STARTING_DECKS, attackLensesForTarget, burningResistance, cardDefinition, directAttackReaches,
  distance, effectiveAttackRange, flameAbsorptionSources, hasLineOfSight, isBurningCard, isBurningSquare, kykDirectionAllowed,
  lensAttackTargets, lensPushSquareEligible, lensSummonSquareEligible, rayOfFirePath,
  type GameCommand, type GameState, type PlayerId,
} from '../shared/game.ts';
import { botArenaCells, createNagrandPlanner } from './nagrand-bot-core.ts';

const deck = STARTING_DECKS.fyrebanks;
const directions = [-1, 0, 1].flatMap(dx => [-1, 0, 1].filter(dy => dx || dy).map(dy => ({ dx, dy })));

function fyrebanksChoices(state: GameState, playerId: PlayerId): GameCommand[] | undefined {
  switch (state.phase) {
    case 'choosing-lens-square':
      return botArenaCells(state).filter(to => lensSummonSquareEligible(state, playerId, to))
        .map(to => ({ type: 'lens-square', playerId, to }));
    case 'choosing-lens-push':
      return [{ type: 'lens-push', playerId, to: null }, ...botArenaCells(state)
        .filter(to => lensPushSquareEligible(state, playerId, to))
        .map(to => ({ type: 'lens-push' as const, playerId, to }))];
    case 'choosing-lens-target':
      return lensAttackTargets(state).map(target => ({
        type: 'lens-target', playerId, targetKind: target.kind, targetId: target.id,
      }));
    case 'confirming-lens-destruction':
      return [{ type: 'lens-destroy', playerId }];
    case 'choosing-ray-of-fire-square':
      return botArenaCells(state).filter(to => rayOfFirePath(state, playerId, to))
        .map(to => ({ type: 'ray-of-fire-square', playerId, to }));
    case 'choosing-pyrodash-direction':
      return directions.map(direction => ({ type: 'pyrodash-direction', playerId, ...direction }));
    case 'choosing-fyrestarter-dash':
      return [{ type: 'fyrestarter-dash', playerId, use: false }, { type: 'fyrestarter-dash', playerId, use: true }];
    default:
      return undefined;
  }
}

const planner = createNagrandPlanner({
  character: 'fyrebanks', name: 'Fyrebanks',
  focus: [...deck.attackFocus, ...deck.defendFocus],
  focusAgainst: { magician: 'wall-of-fire', merylin: 'pocket-lens', shinobi: 'breezy', fyrebanks: 'breezy', orkk: 'immolate-improved' },
  priorities: {
    'dragon-claws': 4.4, 'arch-beam': 3.7, pyrodash: 4.6, 'pocket-lens': 5.1, 'immolate-improved': 5.8,
    'block-with-flames': 4.5, 'fire-shield': 5.1, counterflame: 4.4, 'wall-of-fire': 5.3, breezy: 5.4,
    lens: 4.9, evocation: 5, 'flame-ward': 4.6, 'ray-of-fire': 5.2, fyrestarter: 4.6,
  },
  candidates: fyrebanksChoices,
  forecastPhases: ['choosing-lens-square', 'choosing-lens-push', 'choosing-ray-of-fire-square',
    'choosing-fyrestarter-dash', 'choosing-pyrodash-direction'],
  forecastFinishingMoves: true,
  forecastAttackingMoves: true,
  forecastDashMovement: true,
  forecastUnknownDraws: true,
  contextualDiscards: true,
  turnAwarePositioning: true,
  forecastCombatPressure: true,
  settleSpentTurnMovement: true,
  forecastEnemyApproach: true,
  pressReadyHand: true,
  resources(state, id) {
    const player = state.players[id];
    const burning = player.hand.filter(isBurningCard).length;
    const charges = player.traitBlocked ? 0 : player.pyroCharges ?? 0;
    const defenders = player.hand.filter(card => cardDefinition(card).kind === 'defend');
    const attacks = player.hand.filter(card => cardDefinition(card).kind === 'attack');
    const burnTools = !player.traitBlocked && player.hand.some(card => ['pyrodash', 'fire-shield', 'breezy'].includes(card.cardId));
    const burnCost = player.fyrestarterBurningProtection ? 0 : Math.max(0, burning - burningResistance(player));
    const echoCount = player.spellEcho.filter(Boolean).length;
    const echo = player.spellEcho.reduce((value, card, index) => value + (card ? index * 2 : 0), 0);
    const ward = player.flameWard;
    const wardValue = ward && !ward.triggered
      && Object.values(state.players).some(enemy => enemy.id !== id && enemy.hp > 0 && distance(player.position, enemy.position) <= effectiveAttackRange(state, player) + 1)
      ? 1.5 + ward.level : 0;
    const liveFlames = charges === 2 && attacks.some(card => ['immolate-improved', 'dragon-claws'].includes(card.cardId))
      && flameAbsorptionSources(state, id).length > 0;
    return charges * 3 + (burnTools ? Math.min(burning, 2) * 2.5 : 0) - burnCost * 7
      + (defenders.length ? 4 + Math.min(2, defenders.length - 1) : 0) + (attacks.length ? 2.5 : 0)
      + echo + Math.max(0, echoCount - 1) * 4 + wardValue + (liveFlames ? 1.5 : 0)
      + (player.evocationNextAttackDraws ?? 0) * 1.5 + (player.lensBurningReady ? 1.5 : 0);
  },
  position(state, id) {
    const player = state.players[id];
    const enemies = Object.values(state.players).filter(enemy => enemy.id !== id && enemy.hp > 0);
    const lenses = state.objects.filter(object => object.kind === 'lens' && object.ownerId === id);
    const attacks = player.hand.filter(card => cardDefinition(card).kind === 'attack');
    const lensAttack = lenses.length > 0 && enemies.some(enemy => attacks.some(card =>
      !directAttackReaches(state, player, card.cardId, enemy.position)
      && attackLensesForTarget(state, player, card.cardId, enemy.position).length > 0));
    const threatenedLens = player.hp <= 3 && enemies.some(enemy => enemy.character === 'orkk'
      && lenses.some(lens => distance(enemy.position, lens.position) === 1
        && distance(lens.position, player.position) <= 3 && kykDirectionAllowed(enemy.position, lens.position, player.position)));
    const dischargeReach = (player.pyroCharges ?? 0) === 2 && enemies.some(enemy =>
      distance(player.position, enemy.position) <= 3 && hasLineOfSight(state, player.position, enemy.position));
    const threateningFire = enemies.some(enemy => isBurningSquare(state, enemy.position));
    return lenses.length * 0.8 + (lensAttack ? 4.5 : 0) + (dischargeReach ? 1.8 : 0)
      + (threateningFire ? 1.5 : 0) - (threatenedLens ? 6 : 0);
  },
  commandValue(before, after, command, id) {
    if (command.type === 'attack' && command.targetKind === 'object') {
      const object = before.objects.find(target => target.id === command.targetId);
      const card = before.players[id].hand.find(entry => entry.instanceId === command.cardInstanceId);
      // A Box can buy a useful Pyrodash route. Ordinary object hits must earn
      // their cost through a real change to the board or a better follow-up.
      if (card?.cardId === 'pyrodash') return -0.75;
      if (object?.kind === 'wooden-box') return -2.5;
    }
    if (command.type === 'fyrestarter-dash' && command.use) return -0.8;
    if (before.players[id].pyroCharges === 2 && after.players[id].pyroCharges === 0
      && !after.spellProjectiles.some(projectile => projectile.casterId === id && projectile.style === 'pyro-discharge')) return -2;
    return 0;
  },
});

export const chooseFyrebanksCommand = planner.choose;
export const fyrebanksDecisionPending = planner.decisionPending;
