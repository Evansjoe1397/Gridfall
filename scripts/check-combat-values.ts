import assert from 'node:assert/strict';
import { applicableCombatCardInstanceIds, applyCommand, cellLabel, createHotseatTestState, handCardValueBonus, resolveMultiplayerCombatStack, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.error);
  return result.state;
}
function setup(attack: CardTypeId, defense: CardTypeId, stack = true): GameState {
  const state = createHotseatTestState(true, 'shinobi', 2, 'dummy');
  state.phase = 'active'; state.objects = []; state.elevations = {};
  (state as GameState & { simultaneousCombatStack: boolean }).simultaneousCombatStack = stack;
  for (const player of Object.values(state.players)) {
    player.hp = player.maxHp = 20; player.hand = []; player.deck = []; player.discard = [];
  }
  state.players.P1.position = { x: 2, y: 2 }; state.players.P2.position = { x: 3, y: 2 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId: attack }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId: defense }];
  return state;
}
function reveal(state: GameState): GameState {
  return step(step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' }), { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
}

for (const stack of [true, false]) {
  for (const attack of ['attack-2', 'attack-3'] as const) {
    const initial = setup(attack, 'decisive-block', stack);
    initial.players.P1.hand.push({ instanceId: 'light', cardId: 'blessing-light' });
    const state = reveal(initial);
    if (attack === 'attack-2') {
      assert.ok(state.combatReveal?.deferredAfterCombatState, 'A reduction that only turns a blocked hit into a tie is skipped');
      assert.ok(state.players.P1.hand.some((card) => card.instanceId === 'light'));
    } else assert.equal(state.phase, stack ? 'choosing-combat-stack' : 'choosing-blessing-light', 'A reduction that allows Damage remains available');
  }
  const zero = setup('attack-2', 'feed-the-spirit', stack);
  zero.players.P1.hand.push({ instanceId: 'light', cardId: 'blessing-light' });
  assert.ok(reveal(zero).combatReveal?.deferredAfterCombatState, 'A zero Defend Value cannot be usefully reduced');

  const excessive = setup('attack-2', 'decisive-block', stack);
  excessive.players.P2.hand.push({ instanceId: 'mockery', cardId: 'vicious-mockery' });
  assert.ok(reveal(excessive).combatReveal?.deferredAfterCombatState, 'Already sufficient Defense does not offer a bonus');
  const useful = setup('attack-3', 'defend-1', stack);
  useful.players.P2.hand.push({ instanceId: 'mockery', cardId: 'vicious-mockery-1' });
  assert.equal(reveal(useful).phase, stack ? 'choosing-combat-stack' : 'choosing-vicious-mockery', 'Partial Damage prevention is still useful');

  const negated = setup('attack-3', 'calmness', stack);
  negated.players.P1.hand.push({ instanceId: 'pinned', cardId: 'pinned' }, { instanceId: 'light', cardId: 'blessing-light' });
  negated.players.P1.pinnedStacks = 1;
  negated.players.P2.hand.push({ instanceId: 'mockery', cardId: 'vicious-mockery' });
  assert.ok(reveal(negated).combatReveal?.deferredAfterCombatState, 'Active damage negation skips both Defense boosts and reductions');

  const possible = setup('attack-2', 'decisive-block', stack);
  possible.players.P1.hand.push({ instanceId: 'enemy-boost', cardId: 'vicious-mockery' });
  possible.players.P2.hand.push({ instanceId: 'defense-boost', cardId: 'vicious-mockery' });
  const choices = reveal(possible);
  if (stack) assert.ok(applicableCombatCardInstanceIds(choices, 'P2').includes('defense-boost'), 'Defense remains available against a possible private Attack boost');
  else assert.ok(choices.combatReveal?.viciousMockery?.eligible.includes('P2'), 'Local Defense remains available while an Attack boost is undecided');
}

for (const cardId of ['banner', 'helmet', 'vicious-mockery', 'vicious-mockery-1'] as const) {
  const safe = setup('attack-2', 'decisive-block');
  safe.players.P2.hand.push({ instanceId: 'bonus', cardId });
  assert.ok(reveal(safe).combatReveal?.deferredAfterCombatState, `${cardId}: useless Defense bonus is skipped`);
  const hit = setup('attack-3', 'defend-1');
  hit.players.P2.hand.push({ instanceId: 'bonus', cardId });
  assert.ok(applicableCombatCardInstanceIds(reveal(hit), 'P2').includes('bonus'), `${cardId}: meaningful Defense bonus remains selectable`);
}

for (const stack of [true, false]) {
  for (const terrain of ['column', 'high-ground', 'both', 'diagonal', 'on-high-ground', 'none'] as const) {
    const initial = setup('attack-3', 'tactician', stack);
    initial.players.P1.character = 'dummy';
    initial.players.P2.character = 'merylin';
    if (terrain === 'column' || terrain === 'both' || terrain === 'diagonal') {
      initial.objects = [{ id: 'column', name: 'Column', kind: 'wall-pillar', position: { x: 3, y: terrain === 'diagonal' ? 3 : 1 }, hp: 999, maxHp: 999 }];
      if (terrain === 'diagonal') initial.objects[0].position.x = 4;
    }
    if (terrain === 'high-ground' || terrain === 'both' || terrain === 'on-high-ground') initial.elevations[cellLabel({ x: 3, y: 3 })] = 1;
    if (terrain === 'on-high-ground') initial.elevations[cellLabel({ x: 3, y: 2 })] = 1;
    const empowered = ['column', 'high-ground', 'both'].includes(terrain);
    const expected = empowered ? [{ value: 2, source: `Tactician · adjacent ${terrain === 'both' ? 'Column and High Ground' : terrain === 'column' ? 'Column' : 'High Ground'}` }] : [];
    assert.equal(handCardValueBonus(initial, initial.players.P2, initial.players.P2.hand[0]), empowered ? 2 : 0, `${terrain}: the Hand uses the same Tactician terrain check`);
    let state = reveal(initial);
    if (stack && state.phase === 'choosing-combat-stack') {
      assert.deepEqual(state.combatReveal?.defendModifiers, expected, `${terrain}: preview identifies the terrain bonus`);
      const result = resolveMultiplayerCombatStack(state, { P1: [], P2: [] });
      assert.ok(result.ok, result.error);
      state = result.state;
    }
    assert.equal(state.combatReveal?.defendTotal, empowered ? 3 : 1, `${terrain}: Tactician gets at most one +2 bonus`);
    assert.deepEqual(state.combatReveal?.defendModifiers, expected, `${terrain}: Defend Value sources identify the terrain bonus`);
  }
}

const buffed = setup('mana-blast', 'mana-baryer');
const logan = buffed.players.P1;
logan.character = 'magician';
logan.manaMode = 'consume';
logan.arcaneBoltAttackBonus = 2;
logan.mortalKombatChampion = true;
logan.hand.push({ instanceId: 'optional-banner', cardId: 'banner' });
buffed.elevations[cellLabel(logan.position)] = 1;
assert.equal(handCardValueBonus(buffed, logan, logan.hand[0]), 5, 'Consume, Arcane Bolt and Champion add together without High Ground or an optional Banner.');
assert.equal(handCardValueBonus(buffed, logan, { instanceId: 'ordinary-attack', cardId: 'attack-2' }), 3, 'Only Mana Blast gains its Consume Attack Value.');
logan.arcaneBoltAttackBonus = 0;
assert.equal(handCardValueBonus(buffed, logan, logan.hand[0]), 3, 'An expired Attack buff leaves the other bonuses.');

const orkk = buffed.players.P2;
orkk.character = 'orkk';
orkk.shieldEquipped = true;
assert.equal(handCardValueBonus(buffed, orkk, orkk.hand[0]), 3, 'Mana Baryer uses its equipped-Shield value.');
assert.equal(handCardValueBonus(buffed, orkk, { instanceId: 'ordinary-defense', cardId: 'defend-1' }), 1, 'Other Defend Cards get the standard Shield bonus.');
orkk.shieldEquipped = false;
assert.equal(handCardValueBonus(buffed, orkk, orkk.hand[0]), 0, 'Removing the Shield removes the upgraded value.');
orkk.rageStacks = 3;
const rageAttack = { instanceId: 'rage-attack', cardId: 'attack-2' } as const;
assert.equal(handCardValueBonus(buffed, orkk, rageAttack), 3, 'Stored Rage is automatic for ordinary Attacks.');
logan.character = 'wreckna';
logan.wrecknaInsideTombId = 'occupied';
buffed.elevations = {};
buffed.objects.push({ id: 'occupied', name: 'Tomb', kind: 'tomb', ownerId: logan.id, position: logan.position, hp: 1, maxHp: 1 });
assert.equal(handCardValueBonus(buffed, orkk, rageAttack), 0, 'A targetable occupied Tomb makes the Rage bonus conditional.');
logan.position = { x: 7, y: 6 };
buffed.objects[0].position = logan.position;
assert.equal(handCardValueBonus(buffed, orkk, rageAttack), 3, 'An out-of-range Tomb does not suppress guaranteed Rage.');

console.log('Combat Value checks passed: excessive Defense, useful reductions, zero Values, partial prevention, negation, undecided Attack boosts, Tactician terrain sources and guaranteed Hand bonuses.');
