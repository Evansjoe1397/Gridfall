import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import {
  CARDS, applyCommand, cardDefinition, createHotseatTestState, isBurningCard, isNegativeStatusCard, lightsaberStackCount, MAX_LIGHTSABER_STACKS, pinnedCount,
  resolveMultiplayerCombatStack, spiritGuardianEnemyPenalty,
  type CardTypeId, type GameCommand, type GameState, type HotseatCharacterId, type PlayerState,
} from '../shared/game.ts';

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.error ?? ''}`);
  return result.state;
}

function setup(attack: CardTypeId, simultaneousCombatStack: boolean, attacker: HotseatCharacterId = 'shinobi'): GameState {
  const state = createHotseatTestState(true, attacker, 2, 'shinobi');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack });
  const [enemy, shinobi] = [state.players.P1, state.players.P2];
  Object.assign(enemy, { position: { x: 3, y: 3 }, hand: [{ instanceId: 'attack', cardId: attack }], deck: [], discard: [] });
  if (attacker === 'merylin') enemy.merylinSummonActive = true;
  Object.assign(shinobi, { position: { x: 4, y: 3 }, hp: 8, hand: [{ instanceId: 'defense', cardId: 'not-a-shinobi' }], deck: [], discard: [] });
  return state;
}

function reveal(state: GameState, bonus = 0, swap?: boolean): GameState {
  state = step(state, { type: 'attack', playerId: 'P1', targetId: 'P2', cardInstanceId: 'attack' });
  state.pendingAttack!.attackValue += bonus;
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  if (state.phase === 'choosing-lightbringer-swap') {
    assert.notEqual(swap, undefined);
    state = step(state, { type: 'lightbringer-swap-decision', playerId: 'P1', swap: swap! });
  }
  if (state.phase === 'choosing-exhaust') state = step(state, { type: 'exhaust-decision', playerId: 'P2', use: false });
  if (state.phase === 'choosing-combat-stack') {
    const result = resolveMultiplayerCombatStack(state, {});
    assert.ok(result.ok, result.error);
    state = result.state;
  }
  assert.ok(state.combatReveal?.deferredAfterCombatState, `Unexpected phase: ${state.phase}`);
  return state;
}

function acknowledge(state: GameState): GameState {
  return step(step(state, { type: 'ack-combat', playerId: 'P1' }), { type: 'ack-combat', playerId: 'P2' });
}

assert.equal(cardDefinition({ instanceId: '', cardId: 'not-a-shinobi' }).effectText,
  'After combat: remove all negative effects from Shinobi and prevent any effects being applied during this turn. Restore 1 Hit Point if you removed or prevented any effects.');
const negativeCards = CARDS.filter((card) => card.kind === 'status' && card.negative).map((card) => card.id);
assert.ok(negativeCards.includes('burning') && negativeCards.includes('panic') && negativeCards.includes('grave-chill'));

const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const status = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === 'playerStatusIcons')!;
const renderStatuses = runInNewContext(ts.transpile(status.getText(source), { target: ts.ScriptTarget.ES2022 }) + '\nplayerStatusIcons;', {
  gameState: setup('attack-2', false), isBurningCard, pinnedCount, spiritGuardianEnemyPenalty, lightsaberStackCount, MAX_LIGHTSABER_STACKS, graveChillStatusIcon: () => '',
  displayedStoicShell: (_id: string, value: boolean) => value, gameIcon: (name: string) => `<img data-icon="${name}">`,
}) as (player: PlayerState) => string;

const empowered = setup('attack-2', false).players.P2;
Object.assign(empowered, { lightsaberBuff: true, lightsaberStacks: 2 });
assert.match(renderStatuses(empowered), /Lightsaber.*Stacks: 2\/2/);
empowered.traitBlocked = true;
assert.match(renderStatuses(empowered), /Bonuses suppressed.*Stacks: 2\/2/);

for (const stack of [false, true]) {
  const plain = acknowledge(reveal(setup('attack-3', stack), 2));
  assert.equal(plain.players.P2.hp, 6, 'Normal combat Damage stays and cannot qualify for healing.');
  assert.deepEqual(plain.players.P2.shinobiTurnProtection, { rewarded: false }, 'Protection activates even with nothing to remove or prevent yet.');
  assert.match(renderStatuses(plain.players.P2), /shinobi-protection-status.*tabindex="0".*until the next turn starts/);

  let state = setup('attack-2', stack);
  const shinobi = state.players.P2;
  const enemy = state.players.P1;
  for (const pile of ['hand', 'deck', 'discard'] as const) {
    shinobi[pile].push(...negativeCards.map((cardId) => ({ instanceId: `${pile}-${cardId}`, cardId })));
  }
  shinobi.hand.push({ instanceId: 'blessing', cardId: 'blessing-prayer' },
    { instanceId: 'marked-attack', cardId: 'force-disarm', soulStrikeForcedUse: 'attack' });
  Object.assign(shinobi, {
    pinnedStacks: 1, pinnedGainedThisTurn: 1, traitBlocked: true, brainFreezeCombatBlocked: true,
    movementAnnulledByBlessedSwiftness: true, hexMovementPenalty: 1, hexMovementStolenBy: { P1: 1 },
    spiritSiphonedMovement: 1, spectreShadowDefensePenalty: 1, lightsaberBuff: true,
    freeMoveUsed: true, movementRemaining: 0, knownTopCardId: 'burning', knownTopCardIds: ['burning'],
  });
  Object.assign(enemy, { hexMovementBonus: 1, movementRemaining: 2, freeMoveUsed: true });
  const shown = reveal(state);
  assert.ok(shown.players.P2.hand.some(isNegativeStatusCard), 'The cleanse waits for the combat result.');
  assert.equal(shown.players.P2.shinobiTurnProtection, undefined, 'The turn status also waits for the combat result.');
  assert.doesNotMatch(renderStatuses(shown.players.P2), /shinobi-protection-status/);
  state = acknowledge(shown);
  const cleaned = state.players.P2;
  for (const pile of ['hand', 'deck', 'discard'] as const) assert.ok(!cleaned[pile].some(isNegativeStatusCard));
  assert.equal(cleaned.removedDeck?.length, negativeCards.length * 3);
  assert.equal(cleaned.knownTopCardId, null);
  assert.deepEqual(cleaned.knownTopCardIds, []);
  assert.equal(cleaned.pinnedStacks, 0);
  assert.equal(cleaned.pinnedGainedThisTurn, 0);
  assert.equal(cleaned.traitBlocked, false);
  assert.equal(cleaned.brainFreezeCombatBlocked, false);
  assert.equal(cleaned.movementAnnulledByBlessedSwiftness, false);
  assert.equal(cleaned.spectreShadowDefensePenalty, 0);
  assert.equal(cleaned.spiritSiphonedMovement, 0);
  assert.equal(cleaned.hexMovementPenalty, 0);
  assert.equal(state.players.P1.hexMovementBonus, 0);
  assert.equal(state.players.P1.movementRemaining, 1);
  assert.equal(cleaned.movementRemaining, 3, 'Only the restored effective MOV is available.');
  assert.ok(cleaned.lightsaberBuff && cleaned.hand.some((card) => card.instanceId === 'blessing'));
  assert.equal(cleaned.hand.find((card) => card.instanceId === 'marked-attack')?.soulStrikeForcedUse, undefined);
  assert.equal(cleaned.hp, shown.players.P2.hp + 1);
  assert.equal(cleaned.matchStats?.hitPointsHealed, 1);
  assert.deepEqual(cleaned.shinobiTurnProtection, { rewarded: true });

  state = setup('hello-there', stack);
  state.players.P2.hand.push({ instanceId: 'pin', cardId: 'pinned' });
  state.players.P2.pinnedStacks = 1;
  const hello = reveal(state);
  assert.equal(hello.combatReveal?.afterCombatAttackDamage, 0, 'Pinned-based effect Damage is blocked.');
  state = acknowledge(hello);
  assert.equal(state.players.P2.hp, 9, 'Removing Pinned and blocking two effects still restores only 1 HP.');

  const preCombat = acknowledge(reveal(setup('bone-chill', stack, 'wreckna')));
  assert.equal(preCombat.players.P2.hp, 8, 'Bone Chill deals 1 regular Damage and the prevented Grave Chill restores 1 HP.');
  assert.ok(!preCombat.players.P2.discard.some(isNegativeStatusCard));
  assert.ok(!preCombat.players.P2.removedDeck?.some(isNegativeStatusCard), 'Grave Chill was prevented before entering Discard.');

  state = setup('enfeeble', stack, 'wreckna');
  state.players.P2.hand.push({ instanceId: 'keep-attack', cardId: 'force-disarm' });
  state = acknowledge(reveal(state));
  assert.equal(state.players.P2.hp, 9, 'Preventing a new effect qualifies even with no old effects.');
  assert.ok(state.players.P2.hand.some((card) => card.instanceId === 'keep-attack'));
  assert.ok(!state.players.P2.removedDeck?.some(isNegativeStatusCard));

  state = setup('lightbringer', stack, 'merylin');
  const original = state.players.P2.position;
  const declined = acknowledge(reveal(structuredClone(state), 0, false));
  const prevented = acknowledge(reveal(state, 0, true));
  assert.deepEqual(prevented.players.P2.position, original);
  assert.equal(prevented.players.P2.hp, declined.players.P2.hp + 1, 'An attempted swap qualifies. Declining it does not.');

  state = setup('dance-through', stack);
  state.players.P2.hand.push({ instanceId: 'burn', cardId: 'burning' });
  state = acknowledge(reveal(state));
  assert.equal(state.phase, 'dance-through');
  const hpAfterCleanse = state.players.P2.hp;
  state = step(state, { type: 'move', playerId: 'P1', to: { x: 4, y: 3 } });
  state = step(state, { type: 'move', playerId: 'P1', to: { x: 5, y: 3 } });
  assert.equal(state.players.P2.pinnedStacks, 0, 'The Dance Through follow-up cannot apply Pinned.');
  assert.equal(state.players.P2.hp, hpAfterCleanse, 'A delayed prevented effect cannot heal a second time.');

  state = acknowledge(reveal(setup('pyrodash', stack, 'fyrebanks')));
  assert.equal(state.players.P2.hp, 9, 'Blocking Burning from a Pyrodash pass also qualifies.');
  assert.ok(!state.players.P2.hand.some(isNegativeStatusCard));
  assert.ok(state.players.P1.visualMovement?.path.some((cell) => cell.x === 4 && cell.y === 3));

  state = setup('enforce', stack, 'john-christ');
  state.players.P2.hp = state.players.P2.maxHp;
  state = acknowledge(reveal(state));
  assert.equal(state.players.P2.hp, state.players.P2.maxHp, 'Healing is capped at max HP.');
  assert.ok(!state.players.P2.hand.some(isNegativeStatusCard));

  state = setup('feint', stack);
  state.players.P2.hand.push({ instanceId: 'burn', cardId: 'burning' });
  state = acknowledge(reveal(state));
  assert.equal(state.players.P2.hp, 8);
  assert.ok(state.players.P2.hand.some(isNegativeStatusCard), 'Feint cancels the cleanse and the heal.');
  assert.equal(state.players.P2.shinobiTurnProtection, undefined, 'A cancelled card grants no turn protection.');

  state = setup('light-the-saber', stack);
  state.players.P1.hand.push({ instanceId: 'next-attack', cardId: 'cut-them-legs' });
  state = acknowledge(reveal(state));
  assert.ok(state.players.P1.lightsaberBuff, 'The attacker can still gain their own buff.');
  assert.ok(!state.players.P2.hand.some(isNegativeStatusCard));
  state = step(state, { type: 'attack', playerId: 'P1', targetId: 'P2', cardInstanceId: 'next-attack' });
  state = acknowledge(step(state, { type: 'pass-defense', playerId: 'P2' }));
  assert.equal(state.players.P2.pinnedStacks, 0, 'Protection blocks Pinned from a later attack in the same turn.');
  assert.ok(state.players.P2.hp < 9, 'Later normal combat Damage still applies.');
  assert.equal(state.players.P2.matchStats?.hitPointsHealed, 1, 'Later blocked effects do not heal a second time.');
  const round = state.turn;
  state = step(state, { type: 'end-turn', playerId: 'P1' });
  assert.equal(state.activePlayerId, 'P2');
  assert.equal(state.turn, round, 'The next player starts within the same round.');
  assert.equal(state.players.P2.shinobiTurnProtection, undefined);
  assert.doesNotMatch(renderStatuses(state.players.P2), /shinobi-protection-status/);
  state = step(state, { type: 'end-turn', playerId: 'P2' });
  state.players.P1.hand.push({ instanceId: 'after-expiry', cardId: 'cut-them-legs' });
  state = step(state, { type: 'attack', playerId: 'P1', targetId: 'P2', cardInstanceId: 'after-expiry' });
  state = acknowledge(step(state, { type: 'pass-defense', playerId: 'P2' }));
  assert.equal(state.players.P2.pinnedStacks, 1, 'The same effect applies normally after protection expires.');

  state = setup('attack-2', stack, 'wreckna');
  state.players.P1.position = { x: 2, y: 3 };
  state.players.P1.hand.push({ instanceId: 'curse', cardId: 'decay' }, { instanceId: 'boomerang', cardId: 'boomerang' });
  state = acknowledge(reveal(state));
  state = step(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'curse', destination: 'direct' });
  state = step(state, { type: 'decay-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(state.players.P2.hexMovementPenalty ?? 0, 0, 'A later Perk cannot steal MOV or add a debuff.');
  assert.equal(state.players.P1.decayMovementBonus ?? 0, 0);
  assert.equal(state.players.P2.hp, 9, 'The first later prevented effect can trigger the heal.');
  state = step(state, { type: 'play-free-action', playerId: 'P1', cardInstanceId: 'boomerang' });
  state = step(state, { type: 'boomerang-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(state.players.P2.hp, 9, 'The shield prevents later effect Damage, with no additional healing.');
  assert.equal(state.spellProjectiles.find((projectile) => projectile.style === 'boomerang')?.damage, 0);

  state = setup('attack-2', stack);
  state.players.P1.position = { x: 2, y: 3 };
  state.players.P1.attackRange = 2;
  state.players.P1.hand.push({ instanceId: 'pull', cardId: 'force-pull' });
  state = acknowledge(reveal(state));
  state = step(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'pull', destination: 'direct' });
  state = step(state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
  assert.deepEqual(state.players.P2.position, { x: 4, y: 3 }, 'The shield prevents later forced movement.');
  assert.equal(state.players.P2.hp, 9);
}

console.log('Not a Shinobi checks passed in both combat modes.');
