import assert from 'node:assert/strict';
import { addForcedStatusCard, applyCommand, createHotseatTestState, createTrenchTestState, dealDamage, type BoardObject, type Cell, type GameState } from '../shared/game.ts';

const cell = (label: string): Cell => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
const step = (state: GameState, command: Parameters<typeof applyCommand>[1]): GameState => {
  const result = applyCommand(state, command);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
  return result.state;
};
const tomb = (label: string): BoardObject => ({ id: 'occupied-tomb', name: "Wreckna's Tomb", kind: 'tomb', ownerId: 'P2', hp: 3, maxHp: 3, heavy: true, position: cell(label) });
const box = (label: string): BoardObject => ({ id: 'thrown-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: cell(label) });
const isDamaged = (state: GameState, id = 'occupied-tomb') => { const object = state.objects.find((entry) => entry.id === id); return Boolean(object && object.hp < object.maxHp); };
/** Run once against a healthy Tomb and once against a Tomb with one collision behind it. */
const twice = (initial: GameState, command: Parameters<typeof applyCommand>[1]) => {
  const worn = structuredClone(initial);
  Object.assign(worn.objects.find((object) => object.id === 'occupied-tomb')!, { hp: 1, maxHp: 2 });
  const first = step(initial, command), second = step(worn, command);
  assert.ok(isDamaged(first), 'One collision damages a Tomb and leaves it standing.');
  assert.equal(first.objectPushAnimations.filter((event) => event.boxDamaged && event.objectId === 'occupied-tomb').length, 1, 'One impact costs exactly one stage.');
  assert.equal(second.objects.some((object) => object.id === 'occupied-tomb'), false, 'The second collision destroys it.');
  return [first, second] as const;
};
const setup = (character: 'magician' | 'orkk' | 'shinobi' | 'john-christ' = 'magician'): GameState => {
  const state = createHotseatTestState(true, character, 2, 'wreckna');
  state.phase = 'active'; state.activePlayerId = 'P1';
  state.players.P1.position = cell('B2');
  state.players.P2.position = cell('D2');
  state.players.P2.wrecknaInsideTombId = 'occupied-tomb';
  state.objects = [tomb('D2')];
  return state;
};

const magic = setup();
magic.phase = 'choosing-magic-hand-direction';
magic.magicHand = { casterId: 'P1', level: 1, distance: 2, consume: false, targetKind: 'object', targetId: 'occupied-tomb', undo: null };
const pushed = step(magic, { type: 'magic-hand-direction', playerId: 'P1', to: cell('E2') });
assert.deepEqual(pushed.objects.find((object) => object.id === 'occupied-tomb')?.position, cell('E2'), 'A Heavy Tomb moves one Square.');
assert.deepEqual(pushed.players.P2.position, cell('E2'), 'Wreckna moves with his Tomb.');
assert.equal(pushed.players.P2.wrecknaInsideTombId, 'occupied-tomb');

const pull = setup();
pull.phase = 'choosing-force-pull-target';
pull.forcePull = { casterId: 'P1', level: 1, distance: 2, targetRange: 4, undo: null };
const pulled = step(pull, { type: 'force-pull-target', playerId: 'P1', targetKind: 'player', targetId: 'P2' });
assert.deepEqual(pulled.objects.find((object) => object.id === 'occupied-tomb')?.position, cell('C2'), 'Pulling entombed Wreckna pulls the Heavy Tomb one Square.');
assert.deepEqual(pulled.players.P2.position, cell('C2'));
assert.equal(pulled.players.P2.wrecknaInsideTombId, 'occupied-tomb');

const force = setup('shinobi');
force.objects.push(box('C2'));
force.phase = 'choosing-force-throw-direction';
force.forceThrow = { casterId: 'P1', level: 3, distance: 2, targetRange: 3, targetKind: 'object', targetId: 'thrown-box', undo: null };
const forceHp = force.players.P2.hp;
const [forceFirst, forceHit] = twice(force, { type: 'force-throw-direction', playerId: 'P1', to: cell('E2') });
assert.equal(forceFirst.players.P2.hp, forceHp);
assert.equal(forceFirst.players.P2.wrecknaInsideTombId, 'occupied-tomb', 'A damaged Tomb still shelters Wreckna.');
assert.equal(forceHit.players.P2.hp, forceHp, 'The Tomb absorbs collision Damage before Wreckna.');
assert.equal(forceHit.players.P2.wrecknaInsideTombId, null);
assert.deepEqual(forceHit.players.P2.position, cell('D2'), 'Wreckna is exposed on the destroyed Tomb Square.');

const kyk = setup('orkk');
kyk.objects.push(box('C2'));
kyk.phase = 'choosing-kyk-direction';
kyk.forceThrow = { casterId: 'P1', level: 1, distance: 2, targetRange: 1, targetKind: 'object', targetId: 'thrown-box', undo: null };
const kykHp = kyk.players.P2.hp;
const [kykFirst, kykHit] = twice(kyk, { type: 'kyk-direction', playerId: 'P1', to: cell('D2') });
assert.equal(kykFirst.players.P2.hp, kykHp);
assert.equal(kykFirst.players.P2.wrecknaInsideTombId, 'occupied-tomb');
assert.equal(kykHit.players.P2.hp, kykHp, 'Kyk does not damage Wreckna inside the Tomb.');
assert.deepEqual(kykHit.players.P2.position, cell('D2'));

const protectedStatus = setup();
assert.equal(addForcedStatusCard(protectedStatus, protectedStatus.players.P2, 'headache', 'hand', 'P1'), false);
assert.equal(protectedStatus.players.P2.hand.some((card) => card.cardId === 'headache'), false);
const protectedHp = protectedStatus.players.P2.hp;
assert.equal(dealDamage(protectedStatus, protectedStatus.players.P2, 2, false, 'P1', 'perk'), 0, 'A Tomb prevents direct enemy Damage to Wreckna.');
assert.equal(protectedStatus.players.P2.hp, protectedHp);

for (const kind of ['dance-through', 'double-jump'] as const) {
  const transit = setup('shinobi');
  transit.players.P1.position = cell('C2');
  transit.phase = kind;
  if (kind === 'dance-through') transit.danceThrough = { stepsRemaining: 2, enemyUnderfoot: null, damagePrevented: false };
  else transit.doubleJump = { playerId: 'P1', stepsRemaining: 2, enemyUnderfoot: null, resumePhase: 'active' };
  const entered = step(transit, { type: 'move', playerId: 'P1', to: cell('D2') });
  const exited = step(entered, { type: 'move', playerId: 'P1', to: cell('E2') });
  assert.equal(exited.players.P2.hand.some((card) => card.cardId === 'pinned'), false, `${kind} cannot Pin Wreckna inside a Tomb.`);
}

const spirit = setup('john-christ');
spirit.players.P1.position = cell('C2');
spirit.players.P1.spiritForm = true;
spirit.players.P1.freeMoveUsed = true;
spirit.players.P1.movementRemaining = 2;
let crossed = step(spirit, { type: 'move', playerId: 'P1', to: cell('D2') });
crossed = step(crossed, { type: 'move', playerId: 'P1', to: cell('E2') });
assert.equal(crossed.players.P2.spiritSiphonedMovement, 0, 'Spirit Form cannot siphon MOV from entombed Wreckna.');

const repent = setup('john-christ');
repent.players.P1.position = cell('C2');
repent.objects.push(box('C3'));
repent.players.P1.hand = [{ instanceId: 'repent-tomb-exception', cardId: 'repent' }];
const repentHp = repent.players.P2.hp;
const burned = step(repent, { type: 'attack', playerId: 'P1', cardInstanceId: 'repent-tomb-exception', targetId: 'thrown-box', targetKind: 'object' });
assert.equal(burned.players.P2.hp, repentHp - 2, 'Repent AoE still burns Wreckna inside a Tomb.');
assert.equal(burned.players.P2.wrecknaInsideTombId, 'occupied-tomb');

for (const occupied of [true, false]) {
  const slide = createTrenchTestState(true, 'magician', 'wreckna');
  slide.players.P1.position = cell('D3');
  slide.players.P1.movementRemaining = 1;
  slide.players.P2.position = cell(occupied ? 'B5' : 'H8');
  slide.players.P2.wrecknaInsideTombId = occupied ? 'occupied-tomb' : null;
  slide.objects = [tomb('B5')];
  const hp = slide.players.P2.hp;
  const [first, hit] = twice(slide, { type: 'move', playerId: 'P1', to: cell('C4') });
  assert.equal(first.players.P2.wrecknaInsideTombId, slide.players.P2.wrecknaInsideTombId);
  assert.equal(first.players.P2.hp, hp);
  assert.deepEqual(first.players.P1.position, cell('C4'), 'The Slide stops at the damaged Tomb.');
  assert.equal(hit.players.P2.wrecknaInsideTombId, null, 'A destroyed Tomb releases its occupant.');
  assert.equal(hit.players.P2.hp, hp, 'The Tomb absorbs the Slide collision without damaging Wreckna.');
  assert.deepEqual(hit.players.P2.position, slide.players.P2.position, 'The collision leaves Wreckna on his Square.');
  assert.deepEqual(hit.players.P1.position, cell('C4'), 'The Slide stops at the Tomb without entering its occupied Square.');
  assert.equal(hit.objectPushAnimations.some((event) => event.objectId === 'occupied-tomb' && event.destroy), true, 'The collision emits the Tomb destruction animation.');
}

// A Tomb takes part in every collision, whether it is the moving Object or the one that is struck.
const pair = (character: 'magician' | 'orkk' | 'shinobi', ...others: BoardObject[]) => {
  const state = setup(character);
  state.objects.push(...others);
  return state;
};
const other = (label: string): BoardObject => ({ ...tomb(label), id: 'other-tomb' });
const throwTomb = (state: GameState, to: string, level = 1) => {
  state.phase = 'choosing-force-throw-direction';
  state.forceThrow = { casterId: 'P1', level, distance: 2, targetRange: 3, targetKind: 'object', targetId: 'occupied-tomb', undo: null };
  return step(state, { type: 'force-throw-direction', playerId: 'P1', to: cell(to) });
};
for (const level of [1, 3]) {
  let state = throwTomb(pair('shinobi', other('E2')), 'E2', level);
  assert.ok(isDamaged(state) && isDamaged(state, 'other-tomb'), 'Two Tombs pushed together both lose one stage.');
  assert.deepEqual(state.objects.find((object) => object.id === 'occupied-tomb')?.position, cell('D2'));
  const push = state.objectPushAnimations.find((event) => event.collided && !event.boxDamaged)!;
  assert.ok(state.objectPushAnimations.filter((event) => event.boxDamaged).every((event) => event.waitForAnimationId === push.id), 'Both models change when the impact lands.');
  state.objectPushAnimations = [];
  state = throwTomb(state, 'E2', level);
  assert.equal(state.objects.length, 0, 'A second collision breaks both.');
  assert.equal(state.players.P2.wrecknaInsideTombId, null);
}
const againstBox = throwTomb(pair('shinobi', box('E2')), 'E2');
assert.ok(isDamaged(againstBox) && isDamaged(againstBox, 'thrown-box'));
const free = throwTomb(setup('shinobi'), 'E2');
assert.deepEqual([isDamaged(free), free.objects[0].position], [false, cell('E2')], 'Moving without an impact leaves a Tomb healthy.');

const magicHit = pair('magician', other('E2'));
magicHit.phase = 'choosing-magic-hand-direction';
magicHit.magicHand = { casterId: 'P1', level: 1, distance: 2, consume: false, targetKind: 'object', targetId: 'occupied-tomb', undo: null };
const magicFirst = step(magicHit, { type: 'magic-hand-direction', playerId: 'P1', to: cell('E2') });
assert.ok(isDamaged(magicFirst) && isDamaged(magicFirst, 'other-tomb'), 'Magic Hand collisions count too.');

const drag = (state: GameState, level = 1) => {
  state.phase = 'choosing-force-pull-target';
  state.forcePull = { casterId: 'P1', level, distance: level, targetRange: 4, undo: null };
  return step(state, { type: 'force-pull-target', playerId: 'P1', targetKind: 'object', targetId: 'occupied-tomb' });
};
for (const level of [1, 3]) for (const obstacle of [other('C2'), box('C2')]) {
  let state = drag(pair('magician', obstacle), level);
  assert.ok(isDamaged(state) && isDamaged(state, obstacle.id), 'Pulling a Tomb into an Object damages both.');
  assert.deepEqual(state.objects.find((object) => object.id === 'occupied-tomb')?.position, cell('D2'), 'It is not steered around the obstacle.');
  assert.equal(state.players.P2.wrecknaInsideTombId, 'occupied-tomb');
  state.objectPushAnimations = [];
  state = drag(state, level);
  assert.equal(state.objects.length, 0);
  assert.deepEqual([state.players.P2.wrecknaInsideTombId, state.players.P2.position], [null, cell('D2')]);
}
const beside = setup();
beside.objects[0].position = beside.players.P2.position = cell('C2');
beside.objects.push(other('D2'));
assert.equal(drag(beside).objects.some((object) => object.hp < object.maxHp), false, 'A Tomb already next to the caster is not pulled into anything.');

console.log('Tomb transit and protection checks passed.');
