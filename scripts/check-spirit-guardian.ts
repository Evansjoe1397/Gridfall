import assert from 'node:assert/strict';
import {
  CARDS, applyCommand, createHotseatTestState, hasLineOfSight, isImmovableObject, modifySquare,
  spiritGuardianDefenseBonus, spiritGuardianEnemyPenalty,
  type BoardObject, type CardTypeId, type GameCommand, type GameState, type HotseatCharacterId,
} from '../shared/game.ts';

function setup(character: HotseatCharacterId): GameState {
  const state = createHotseatTestState(true, character, 2, 'john-christ');
  state.phase = 'active';
  state.elevations = {};
  state.objects = [];
  state.players.P1.position = { x: 2, y: 1 };
  state.players.P2.position = { x: 6, y: 1 };
  for (const player of Object.values(state.players)) {
    player.hand = [];
    player.spellEcho = [null, null, null];
  }
  return state;
}

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.error}`);
  return result.state;
}

function echo(state: GameState, cardId: CardTypeId, position: 1 | 2 | 3): GameState {
  state.players.P1.spellEcho[position - 1] = { cardId, instanceId: cardId };
  return step(state, { type: 'use-echo-perk', playerId: 'P1', position });
}

function guardian(level: number): BoardObject {
  return { id: 'guardian', kind: 'spirit-guardian', name: 'Spirit Guardian', guardianLevel: level, heavy: level >= 2,
    hp: 2, maxHp: 2, ownerId: 'P2', position: { x: 3, y: 1 } };
}

const place: GameCommand = { type: 'spirit-guardian-square', playerId: 'P1', to: { x: 4, y: 1 } };
assert.deepEqual(CARDS.find(card => card.id === 'spirit-guardian')?.levelEffects?.slice(0, 2), [
  'Create a Guardian at Range 2. While adjacent, gain +1 DEF and block 1 Perk Damage per Action.',
  'Guardian becomes an immovable Heavy Wall Object.',
]);

for (const level of [1, 2, 3] as const) {
  const initial = setup('john-christ');
  initial.players.P1.attackRange = 4;
  const cast = echo(initial, 'spirit-guardian', level);
  assert.equal(applyCommand(cast, { ...place, to: { x: 5, y: 1 } }).ok, false, 'Attack Range never extends the summon.');
  cast.players.P1.attackRange = 1;
  const summoned = step(cast, place);
  const [created] = summoned.objects;
  assert.equal(created.maxHp, 2);
  assert.equal(created.hp, 2);
  assert.equal(created.heavy, level >= 2);
  assert.equal(isImmovableObject(created), level >= 2);
  assert.equal(hasLineOfSight(summoned, summoned.players.P1.position, summoned.players.P2.position), level === 1);
  assert.equal(spiritGuardianDefenseBonus(summoned, summoned.players.P1), 0);
  summoned.players.P1.position = { x: 3, y: 1 };
  summoned.players.P2.position = { x: 5, y: 1 };
  assert.equal(spiritGuardianDefenseBonus(summoned, summoned.players.P1), 1);
  assert.equal(spiritGuardianEnemyPenalty(summoned, summoned.players.P2), Number(level === 3));

  const enemyTurn = step(summoned, { type: 'end-turn', playerId: 'P1' });
  const ownerTurn = step(enemyTurn, { type: 'end-turn', playerId: 'P2' });
  assert.deepEqual(ownerTurn.objects, [created], 'A Guardian survives the start of its owner’s next turn.');
  assert.equal(spiritGuardianDefenseBonus(ownerTurn, ownerTurn.players.P1), 1);
  assert.ok(modifySquare(enemyTurn, created.position, 'patch-of-flames', 'P2'));
  const burned = step(enemyTurn, { type: 'end-turn', playerId: 'P2' });
  assert.equal(burned.objects.length, 0);
  assert.ok(burned.objectPushAnimations.some(event => event.objectId === created.id && event.destroy));
  assert.equal(burned.players.P2.matchStats?.objectsDestroyed, 1);
}

for (const level of [1, 2, 3]) {
  let state = setup('shinobi');
  const target = { ...guardian(level), position: { x: 5, y: 1 } };
  const legacyHp = level === 1 ? 1 : 999;
  state.objects = [{ ...target, hp: legacyHp, maxHp: legacyHp }];
  state.players.P2.position = { x: 7, y: 3 };
  for (const remainingHp of [1, undefined]) {
    state.objects.push({ id: 'box', name: 'Wooden Box', kind: 'wooden-box', hp: 2, maxHp: 2, position: { x: 3, y: 1 } });
    state = echo(state, 'force-throw', 3);
    state = step(state, { type: 'force-throw-target', playerId: 'P1', targetKind: 'object', targetId: 'box' });
    state = step(state, { type: 'force-throw-direction', playerId: 'P1', to: target.position });
    const struck = state.objects.find(object => object.id === target.id);
    assert.equal(struck?.hp, remainingHp, `Level ${level} loses one stage per collision.`);
    if (struck) {
      assert.equal(struck.maxHp, 2);
      if (level >= 2) assert.deepEqual(struck.position, target.position, 'Transferred momentum cannot move a Heavy Wall Guardian.');
      struck.position = target.position;
    }
    state.objects = state.objects.filter(object => object.id !== 'box');
    state.players.P1.perkUsed = false;
    state.players.P1.actionsRemaining = 2;
  }
  assert.ok(state.objectPushAnimations.some(event => event.objectId === target.id && event.destroy));
}

for (const level of [1, 2, 3]) {
  const object = guardian(level);
  const magician = setup('magician');
  magician.objects = [object];
  const chain = echo(magician, 'chain-lightning', 1);
  const struck = step(chain, { type: 'chain-lightning-target', playerId: 'P1', targetKind: 'object', targetId: object.id });
  assert.equal(struck.objects.length, 0, 'Chain Lightning destroys the directly struck Guardian.');

  const shinobi = setup('shinobi');
  const box: BoardObject = { id: 'box', name: 'Wooden Box', kind: 'wooden-box', hp: 2, maxHp: 2, position: { x: 2, y: 2 } };
  shinobi.objects = [object, box];
  for (const [perk, commandType] of [['force-pull', 'force-pull-target'], ['force-throw', 'force-throw-target']] as const) {
    const armed = echo(structuredClone(shinobi), perk, 1);
    assert.equal(armed.phase, `choosing-${commandType}`);
    const choice = applyCommand(armed, { type: commandType, playerId: 'P1', targetKind: 'object', targetId: object.id });
    assert.equal(choice.ok, level === 1);
  }

  const orkk = setup('orkk');
  orkk.objects = [object, box];
  const kyk = echo(orkk, 'kyk', 1);
  assert.equal(kyk.phase, 'choosing-kyk-target');
  assert.equal(applyCommand(kyk, { type: 'kyk-target', playerId: 'P1', objectId: object.id }).ok, level === 1);

  const logan = setup('logan');
  logan.objects = [object];
  const hand = echo(structuredClone(logan), 'magic-hand', 1);
  assert.equal(applyCommand(hand, { type: 'magic-hand-target', playerId: 'P1', targetKind: 'object', targetId: object.id }).ok, level === 1);
  logan.phase = 'choosing-preparation-teleport';
  logan.preparation = { casterId: 'P1', consume: true, undo: null };
  const swap = applyCommand(logan, { type: 'preparation-teleport', playerId: 'P1', objectId: object.id });
  assert.equal(swap.ok, level === 1);

  const merylin = setup('merylin');
  merylin.objects = [object];
  merylin.players.P1.merylinSummonActive = true;
  merylin.players.P1.hand = [{ instanceId: 'attack', cardId: 'lightbringer' }];
  const attacked = step(merylin, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: object.id });
  assert.equal(attacked.phase, level === 1 ? 'choosing-lightbringer-swap' : 'active');
  if (level >= 2) {
    assert.equal(attacked.objects.length, 0, 'Lightbringer can destroy an immovable Guardian without swapping.');
    assert.deepEqual(attacked.players.P1.position, merylin.players.P1.position);
  }
}

let protectedJohn = setup('shinobi');
protectedJohn.players.P2.position = { x: 4, y: 1 };
protectedJohn.objects = [
  { ...guardian(2), position: { x: 4, y: 2 } },
  { id: 'box', name: 'Wooden Box', kind: 'wooden-box', hp: 2, maxHp: 2, position: { x: 3, y: 1 } },
  { id: 'column', name: 'Column', kind: 'wall-pillar', hp: 999, maxHp: 999, position: { x: 5, y: 1 } },
];
const hp = protectedJohn.players.P2.hp;
for (const damage of [1, 2]) {
  protectedJohn.players.P1.spellsingerExtraPerkUses = 1;
  protectedJohn = echo(protectedJohn, 'force-throw', 3);
  protectedJohn = step(protectedJohn, { type: 'force-throw-target', playerId: 'P1', targetKind: 'object', targetId: 'box' });
  protectedJohn = step(protectedJohn, { type: 'force-throw-direction', playerId: 'P1', to: { x: 4, y: 1 } });
  assert.equal(protectedJohn.players.P2.hp, hp - damage, 'Each Action hits John twice and the Guardian blocks one hit.');
}

console.log('Spirit Guardian range, lifetime, protection, durability, destruction and movement checks passed.');
