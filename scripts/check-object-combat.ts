import assert from 'node:assert/strict';
import { CARDS, applyCommand, createHotseatTestState, type CardTypeId, type GameCommand, type GameState, type HotseatCharacterId } from '../shared/game.ts';

function setup(cardId: CardTypeId, character: HotseatCharacterId = 'shinobi'): GameState {
  const state = createHotseatTestState(true, character, 2, 'dummy');
  state.phase = 'active';
  state.elevations = {};
  state.players.P1.position = { x: 2, y: 2 };
  state.players.P2.position = { x: 7, y: 6 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId }];
  state.players.P1.deck = [{ instanceId: 'draw', cardId: 'attack-2' }];
  state.players.P1.discard = [];
  state.players.P1.merylinSummonActive = character === 'merylin';
  state.objects = [{ id: 'target', kind: 'wooden-box', name: 'Box', position: { x: 3, y: 2 }, hp: 3, maxHp: 3 }];
  return state;
}
function command(state: GameState, cmd: GameCommand): GameState {
  const result = applyCommand(state, cmd);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}
function attack(state: GameState): GameState {
  return command(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: 'target' });
}

const outOfRangeBlessedMight = setup('blessed-might', 'john-christ');
outOfRangeBlessedMight.objects[0].position = { x: 7, y: 2 };
const rejectedBlessedMight = applyCommand(outOfRangeBlessedMight, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: 'target' });
assert.equal(rejectedBlessedMight.ok, false);
if (!rejectedBlessedMight.ok) assert.equal(rejectedBlessedMight.error, "Object is outside Blessed Might's attack range.");
const rejectedBlessedMightPlayer = applyCommand(outOfRangeBlessedMight, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'player', targetId: 'P2' });
assert.equal(rejectedBlessedMightPlayer.ok, false);
if (!rejectedBlessedMightPlayer.ok) assert.equal(rejectedBlessedMightPlayer.error, "Target is outside Blessed Might's attack range.");

const outOfRangeExcalibur = setup('excalibur', 'merylin');
outOfRangeExcalibur.objects[0].position = { x: 4, y: 3 };
const rejectedExcalibur = applyCommand(outOfRangeExcalibur, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: 'target' });
assert.equal(rejectedExcalibur.ok, false);
if (!rejectedExcalibur.ok) assert.equal(rejectedExcalibur.error, "Object is outside Excalibur's Range 2 or not in a direct line.");

// Box attacks emit one Merylin swing event (boxes break regardless of stored HP).
for (const hp of [1,100]) {
  const initial=setup('attack-2','merylin');
  initial.objects[0].hp=hp; initial.objects[0].maxHp=hp;
  const resolved=attack(initial);
  const swings=resolved.objectPushAnimations.filter(event=>event.attackAnimationPlayerId==='P1');
  assert.equal(swings.length,1);
  assert.equal(swings[0].objectId,'target');
  assert.equal(Boolean(swings[0].destroy),true);
}
const merylinTomb=setup('attack-2','merylin');
merylinTomb.objects[0].kind='tomb';
assert.equal(attack(merylinTomb).objectPushAnimations.some(event=>event.attackAnimationPlayerId==='P1'),true);
for(const card of ['sting','excalibur','moonlight','lightbringer','frostmourne','attack-2'] as const) {
  let result=attack(setup(card,'merylin'));
  if(card==='lightbringer') result=command(result,{type:'lightbringer-swap-decision',playerId:'P1',swap:false});
  const event=result.objectPushAnimations.find(event=>event.attackAnimationPlayerId==='P1');
  assert.equal(event?.attackCardId,card,'Object swing preserves its card for weapon selection');
}

// Every Attack Card must resolve against a destructible Object without requiring
// a nonexistent defender's Hand or transferring effects to the Object's owner.
for (const card of CARDS.filter((entry) => entry.kind === 'attack')) {
  let state = attack(setup(card.id));
  if (card.id === 'lightbringer') state = command(state, { type: 'lightbringer-swap-decision', playerId: 'P1', swap: false });
  assert.equal(state.objects.some((object) => object.id === 'target'), false, card.name);
  assert.equal(state.pendingAttack, null, card.name);
  assert.equal(state.players.P2.hp, state.players.P2.maxHp, `${card.name} must not damage a remote character`);
}
for (const card of CARDS.filter((entry) => entry.kind === 'attack')) {
  const initial = setup(card.id);
  initial.objects[0].kind = 'tomb';
  let state = attack(initial);
  if (card.id === 'lightbringer') state = command(state, { type: 'lightbringer-swap-decision', playerId: 'P1', swap: false });
  assert.equal(state.objects.some((object) => object.id === 'target'), false, `${card.name} must destroy a directly attacked Tomb.`);
}

for (const kind of ['wooden-box', 'tomb', 'orkk-shield', 'spirit-guardian'] as const) {
  const initial = setup('light-the-saber');
  initial.objects[0].kind = kind;
  initial.objects[0].ownerId = 'P2';
  const enemyHand = structuredClone(initial.players.P2.hand);
  const result = attack(initial);
  assert.equal(result.players.P1.lightsaberBuff, true, kind);
  assert.equal(result.players.P1.lightsaberStacks, 1, kind);
  assert.equal(result.players.P2.pinnedStacks, 0, 'Object ownership does not transfer the -MOV effect');
  assert.deepEqual(result.players.P2.hand, enemyHand);
}
const cursed = setup('light-the-saber');
cursed.players.P1.traitBlocked = true;
assert.equal(attack(cursed).players.P1.lightsaberStacks, 1, "Light the Saber grants its stack while Curse suppresses the bonuses.");

for (const lightsaberBuff of [false, true]) {
  const obiWanBox = setup('attack-2');
  obiWanBox.players.P1.lightsaberBuff = lightsaberBuff;
  const resolved = attack(obiWanBox);
  const animation = resolved.objectPushAnimations.find((event) => event.objectId === 'target' && event.attackAnimationPlayerId === 'P1');
  assert.ok(animation, `Obi-Wan Box attack emits an animation event with Lightsaber ${lightsaberBuff ? 'active' : 'inactive'}`);
  assert.equal(animation.attackCardId, 'attack-2');
  assert.equal(animation.destroy, true);
}

for (const [cardId, blessing] of [['blessed-light', 'blessing-light'], ['blessed-might', 'blessing-might']] as const) {
  assert.equal(attack(setup(cardId, 'john-christ')).players.P1.hand.some((card) => card.cardId === blessing), true);
}
for (const cardId of ['arch-beam', 'dragon-claws'] as const) {
  for (const kind of ['wooden-box', 'tomb', 'spirit-guardian'] as const) {
    const initial = setup(cardId, 'fyrebanks');
    Object.assign(initial.objects[0], { kind, guardianLevel: kind === 'spirit-guardian' ? 2 : undefined });
    const resolved = attack(initial);
    const animations = resolved.objectPushAnimations.filter((event) => event.objectId === 'target' && event.attackAnimationPlayerId === 'P1');
    assert.equal(animations.length, 1, `${cardId} queues one cast against ${kind}.`);
    assert.equal(animations[0].attackCardId, cardId);
    assert.deepEqual(animations[0].from, initial.objects[0].position);
    assert.equal(animations[0].destroy, true);
  }
}
const normalJohnBoxAttack = attack(setup('attack-2', 'john-christ'));
assert.equal(normalJohnBoxAttack.objectPushAnimations.some((event) => event.objectId === 'target' && event.attackAnimationPlayerId === 'P1'), true, 'Normal-form John emits Cast Overhead for a Box attack.');
for (const cardId of ['cleanse', 'repent'] as const) {
  const resolved = attack(setup(cardId, 'john-christ'));
  const animation = resolved.objectPushAnimations.find((event) => event.objectId === 'target' && event.attackAnimationPlayerId === 'P1');
  assert.equal(animation?.attackCardId, cardId, `${cardId} preserves its dedicated animation for an Object attack.`);
  assert.equal(animation?.attackerWasInSpiritForm, false, `${cardId} preserves John's form from the start of the Object attack.`);
  assert.equal(resolved.spellProjectiles.some((event) => event.style === 'cleanse-immolate' && event.targetId === 'target'), true, `${cardId} emits its target fire presentation on an Object.`);
}
const spiritJohnBoxAttack = setup('attack-2', 'john-christ');
spiritJohnBoxAttack.players.P1.spiritForm = true;
assert.equal(attack(spiritJohnBoxAttack).objectPushAnimations.some((event) => event.objectId === 'target' && event.attackAnimationPlayerId === 'P1'), false, 'Spirit-form John keeps its existing Box attack presentation.');
const judgement = setup('judgement', 'john-christ');
judgement.players.P1.spiritForm = true;
const judged = attack(judgement);
assert.equal(judged.players.P1.stoicShell, true);
assert.equal(judged.players.P1.spiritForm, false);
assert.equal(judged.players.P1.discard.some((card) => card.cardId === 'judgement'), false);

const repent = setup('repent', 'john-christ');
repent.players.P2.position = { x: 2, y: 3 };
const repented = attack(repent);
assert.equal(repented.players.P1.hp, repent.players.P1.hp - 1);
assert.equal(repented.players.P2.hp, repent.players.P2.hp - 2);
assert.equal(repented.players.P1.matchStats.attackDamage, 2);
assert.equal(repented.spellProjectiles.some((event) => event.style === 'repent-fire'), true);

const barter = attack(setup('shadow-barter', 'wreckna'));
assert.equal(barter.players.P1.hand.some((card) => card.instanceId === 'draw'), true);
assert.equal(barter.phase, 'choosing-shadow-barter-tomb-square');
const barterTomb = command(barter, { type: 'shadow-barter-tomb-square', playerId: 'P1', to: { x: 3, y: 2 } });
assert.equal(barterTomb.phase, 'active');
assert.equal(barterTomb.objects.some((object) => object.kind === 'tomb' && object.ownerId === 'P1' && object.position.x === 3 && object.position.y === 2), true);

const isolated = attack(setup('solitude', 'spectre'));
assert.equal(isolated.log.some((line) => line.includes('resolved Value 5')), true);
const crowded = setup('solitude', 'spectre');
crowded.players.P2.position = { x: 4, y: 2 };
assert.equal(attack(crowded).log.some((line) => line.includes('resolved Value 3')), true);
assert.equal(attack(setup('drain-strength', 'wreckna')).log.some((line) => line.includes('resolved Value 1')), true);

for (const swap of [true, false]) {
  const initial = setup('lightbringer', 'merylin');
  let state = attack(initial);
  assert.equal(state.phase, 'choosing-lightbringer-swap');
  assert.equal(state.players.P1.actionsRemaining, initial.players.P1.actionsRemaining);
  assert.equal(state.objects.some((object) => object.id === 'target'), true);
  assert.equal(applyCommand(state, { type: 'lightbringer-swap-decision', playerId: 'P2', swap }).ok, false);
  state = command(state, { type: 'lightbringer-swap-decision', playerId: 'P1', swap });
  assert.deepEqual(state.players.P1.position, swap ? { x: 3, y: 2 } : { x: 2, y: 2 });
  assert.equal(state.objects.some((object) => object.id === 'target'), false);
  assert.equal(state.players.P1.actionsRemaining, initial.players.P1.actionsRemaining - 1);
  const fastSwap=state.objectPushAnimations.find(event=>event.objectId==='target' && event.fastSwap);
  const attackEvent=state.objectPushAnimations.find(event=>event.objectId==='target' && event.attackAnimationPlayerId==='P1');
  if(swap) {
    assert.equal(state.players.P1.visualMovement?.kind,'lightbringer-swap','Merylin uses a fast swap instead of a walking route');
    assert.ok(fastSwap,'The Box receives a fast visual swap event');
    assert.ok(attackEvent);
    assert.ok(state.objectPushAnimations.indexOf(fastSwap)<state.objectPushAnimations.indexOf(attackEvent),'The visual swap is applied before the Attack animation event');
    assert.equal(attackEvent.waitForAnimationId, fastSwap.id, 'The Attack waits for the fast swap to finish');
  } else {
    assert.equal(state.players.P1.visualMovement?.kind,undefined);
    assert.equal(fastSwap,undefined);
  }
}

assert.equal(attack(setup('fistbolt', 'orkk')).players.P1.rageStacks, 2, 'Fistbolt grants Rage before and after combat');
assert.equal(attack(setup('shield-bash', 'orkk')).players.P1.rageStacks, 1);
const chain = setup('chain-punchin', 'orkk');
chain.players.P1.shieldEquipped = false;
assert.equal(attack(chain).players.P1.actionsRemaining, chain.players.P1.actionsRemaining);
let danceThroughMove = attack(setup('dance-through'));
assert.equal(danceThroughMove.phase, 'dance-through');
assert.equal(danceThroughMove.danceThrough?.playerId, 'P1');
danceThroughMove = command(danceThroughMove, { type: 'move', playerId: 'P1', to: { x: 2, y: 3 } });
assert.equal(danceThroughMove.players.P1.visualMovement?.sourceCardId, 'dance-through', 'Dance Through marks each one-tile visual movement for its dedicated animation.');
assert.equal(danceThroughMove.danceThrough?.stepsRemaining, 2);
danceThroughMove = command(danceThroughMove, { type: 'end-dance', playerId: 'P1' });
assert.equal(danceThroughMove.phase, 'active');
for (const cardId of ['cut-them-legs', 'snowball-effect', 'deja-vu', 'sting'] as const) {
  const state = attack(setup(cardId));
  assert.equal(state.players.P1.hand.some((card) => card.instanceId === 'attack'), true, cardId);
}
const snowball = setup('snowball-effect', 'magician');
snowball.players.P1.manaMode = 'consume';
assert.equal(attack(snowball).phase, 'choosing-snowball-discard');
for (const mode of ['generate', 'consume'] as const) {
  const bolt = setup('arcane-bolt', 'magician');
  bolt.players.P1.manaMode = mode;
  assert.equal(attack(bolt).players.P1.arcaneBoltAttackBonus, mode === 'consume' ? 2 : 1);
}
let frost = attack(setup('frostmourne', 'merylin'));
assert.equal(frost.phase, 'choosing-frostmourne');
const queuedFrostSwing=frost.objectPushAnimations.find(event=>event.attackAnimationPlayerId==='P1' && event.attackCardId==='frostmourne');
assert.ok(queuedFrostSwing,'Frostmourne Box swing remains queued while the sacrifice popup is open');
const frostHp = frost.players.P1.hp;
frost = command(frost, { type: 'frostmourne-decision', playerId: 'P1', use: true });
assert.equal(frost.players.P1.hp, frostHp - 1);
assert.equal(frost.players.P1.merylinSummonActive, true);
assert.equal(frost.players.P1.deck.at(-1)?.instanceId, 'attack');
assert.equal(frost.phase, 'active');
assert.ok(frost.objectPushAnimations.some(event=>event.id===queuedFrostSwing.id),'The queued swing survives the decision and can start after the popup closes');

frost = command(frost, { type: 'free-move', playerId: 'P1' });
assert.ok(frost.players.P1.hand.some(card => card.instanceId === 'attack'), 'Free Move redraws the sacrificed Frostmourne.');
frost.players.P2.position = { x: 3, y: 2 };
frost = command(frost, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'player', targetId: 'P2' });
frost = command(frost, { type: 'pass-defense', playerId: 'P2' });
frost = command(frost, { type: 'ack-combat', playerId: 'P1' });
frost = command(frost, { type: 'ack-combat', playerId: 'P2' });
assert.equal(frost.phase, 'active', 'A second Frostmourne attack skips the sacrifice offer.');
assert.equal(frost.players.P2.deck.at(-1)?.cardId, 'exhaust', 'Frostmourne still adds Exhaust after the second attack.');
assert.equal(frost.players.P1.hp, frostHp - 1);
assert.equal(frost.players.P1.actionsRemaining, 1);
assert.equal(frost.players.P1.merylinSummonActive, false);
assert.ok(frost.players.P1.discard.some(card => card.instanceId === 'attack'));
frost = command(frost, { type: 'end-turn', playerId: 'P1' });
frost = command(frost, { type: 'end-turn', playerId: 'P2' });
assert.equal(frost.players.P1.frostmourneSacrificedThisTurn, undefined, 'The next turn renews the sacrifice.');

let declinedFrost = setup('frostmourne', 'merylin');
declinedFrost.players.P1.hand.push({ instanceId: 'second-frost', cardId: 'frostmourne' });
declinedFrost.objects.push({ ...declinedFrost.objects[0], id: 'second-target', position: { x: 2, y: 3 } });
declinedFrost = attack(declinedFrost);
declinedFrost = command(declinedFrost, { type: 'frostmourne-decision', playerId: 'P1', use: false });
declinedFrost.players.P1.merylinSummonActive = true;
declinedFrost = command(declinedFrost, { type: 'attack', playerId: 'P1', cardInstanceId: 'second-frost', targetKind: 'object', targetId: 'second-target' });
assert.equal(declinedFrost.phase, 'choosing-frostmourne', 'Declining an offer leaves the sacrifice available to a second copy.');
declinedFrost = command(declinedFrost, { type: 'frostmourne-decision', playerId: 'P1', use: true });
assert.equal(declinedFrost.players.P1.deck.at(-1)?.instanceId, 'second-frost');

const echo = setup('echo-strike', 'spectre');
echo.players.P2.position = { x: 6, y: 5 };
echo.objects.push({ id: 'replica', name: 'Replica', kind: 'spectre-replica', ownerId: 'P1', position: { x: 6, y: 4 }, hp: 999, maxHp: 999 });
assert.equal(attack(echo).players.P2.hp, echo.players.P2.hp - 1);
const moonlight = setup('moonlight', 'merylin');
moonlight.players.P2.position = { x: 5, y: 2 };
moonlight.objects.push({ id: 'wave-box', name: 'Wave Box', kind: 'wooden-box', position: { x: 4, y: 2 }, hp: 3, maxHp: 3 });
const wave = attack(moonlight);
assert.equal(wave.players.P2.hp, moonlight.players.P2.hp - 2);
assert.equal(wave.objects.some((object) => object.id === 'wave-box'), false);
const waveProjectile=wave.spellProjectiles.find(event=>event.style==='moonwave')!;
const waveDamage=wave.objectPushAnimations.find(event=>event.damage?.playerId==='P2')!.damage!;
assert.equal(waveDamage.triggerAnimationId,waveProjectile.id);
assert.equal(waveDamage.triggerRouteProgress,1,'Second wave square hits at the end of the route');
const waveDestruction=wave.objectPushAnimations.find(event=>event.objectId==='wave-box' && event.destroy)! as { triggerAnimationId?: string; triggerRouteProgress?: number };
assert.equal(waveDestruction.triggerAnimationId,waveProjectile.id);
assert.equal(waveDestruction.triggerRouteProgress,.5);

const shieldTarget = setup('moonlight', 'merylin');
shieldTarget.players.P1.position = { x: 8, y: 1 };
shieldTarget.players.P2.position = { x: 5, y: 1 };
shieldTarget.objects = [
  { id: 'target', kind: 'orkk-shield', name: "Da Orkk's Iron Shield", ownerId: 'P2', position: { x: 7, y: 1 }, hp: 3, maxHp: 3, heavy: true },
  { id: 'wave-box', kind: 'wooden-box', name: 'Wooden Box', position: { x: 6, y: 1 }, hp: 2, maxHp: 2 },
];
const shieldAttack = attack(shieldTarget);
assert.ok(!shieldAttack.objects.some(object => object.id === 'target'), 'Moonlight destroys the Iron Shield on a direct hit.');
const shieldImpact = shieldAttack.objectPushAnimations.find(event => event.objectId === 'target' && event.destroy);
assert.equal(shieldImpact?.attackAnimationPlayerId, 'P1');
assert.equal(shieldImpact?.triggerAnimationId, undefined);
const shieldWave = shieldAttack.spellProjectiles.find(event => event.style === 'moonwave');
assert.deepEqual(shieldWave?.path, [{ x: 6, y: 1 }, { x: 5, y: 1 }]);
assert.equal(shieldAttack.objectPushAnimations.find(event => event.objectId === 'wave-box' && event.destroy)?.triggerAnimationId, shieldWave?.id);
assert.equal(shieldAttack.players.P2.hp, shieldTarget.players.P2.hp - 2);

const firstSquare=setup('moonlight','merylin');
firstSquare.players.P2.position={x:4,y:2};
const firstWave=attack(firstSquare);
const firstDamage=firstWave.objectPushAnimations.find(event=>event.damage?.playerId==='P2')!.damage!;
assert.equal(firstDamage.amount,1);
assert.equal(firstDamage.triggerRouteProgress,.5);
const column=setup('moonlight','merylin');
column.objects[0].kind='wall-pillar';
const columnWave=attack(column);
assert.ok(columnWave.objects.some(object=>object.id==='target'),'Column remains intact');
assert.equal(columnWave.objectPushAnimations.filter(event=>event.attackAnimationPlayerId==='P1').length,1,'Column triggers exactly one swing');
assert.ok(columnWave.spellProjectiles.some(event=>event.style==='moonwave' && event.casterId==='P1'));
column.players.P1.position={x:7,y:2};
column.objects[0].position={x:8,y:2};
const edgeColumn=attack(column);
assert.ok(edgeColumn.objectPushAnimations.some(event=>event.attackAnimationPlayerId==='P1'),'Column swing does not depend on space for a wave');
const sting = setup('sting', 'merylin');
sting.players.P2.position = { x: 2, y: 4 };
Object.assign(sting.players.P1, { freeMoveUsed: true, movementRemaining: 1, movementSpentThisTurn: 2 });
const stung = attack(sting);
assert.equal(stung.players.P1.movementRemaining, 2, 'Sting also restores MOV when attacking an Object.');
assert.equal(stung.players.P1.merylinSummonActive, true);
assert.equal(stung.players.P1.hand.some((card) => card.instanceId === 'draw'), true);
const distantEnemy = setup('sting', 'merylin');
distantEnemy.players.P1.movementRemaining = 1;
const returnedSting = attack(distantEnemy);
assert.equal(returnedSting.players.P1.movementRemaining, 2);
assert.ok(returnedSting.players.P1.hand.some((card) => card.instanceId === 'attack'));
assert.ok(!returnedSting.players.P1.hand.some((card) => card.instanceId === 'draw'));
const guardian = setup('light-the-saber');
Object.assign(guardian.objects[0], { kind: 'spirit-guardian', guardianLevel: 2, ownerId: 'P2', heavy: true, hp: 2, maxHp: 2 });
const destroyedGuardian = attack(guardian);
assert.equal(destroyedGuardian.objects.some((object) => object.id === 'target'), false);
assert.equal(destroyedGuardian.players.P1.lightsaberBuff, true, 'Destroying a Guardian still applies self effects');
const entombed = setup('hex', 'wreckna');
entombed.players.P1.wrecknaInsideTombId = 'occupied-tomb';
entombed.players.P2.position = { x: 2, y: 3 };
entombed.objects.push(
  { id: 'occupied-tomb', name: 'Tomb', kind: 'tomb', position: { x: 2, y: 2 }, ownerId: 'P1', hp: 1, maxHp: 1 },
  { id: 'enemy-replica', name: 'Replica', kind: 'spectre-replica', position: { x: 3, y: 3 }, ownerId: 'P2', hp: 999, maxHp: 999 },
);
const tombAttackCommands: GameCommand[] = [
  { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2', targetKind: 'player' },
  { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'target', targetKind: 'object' },
  { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'attack', origin: 'spectre', targetId: 'P2', targetKind: 'player' },
  { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'attack', origin: 'spectre', targetId: 'target', targetKind: 'object' },
  { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'attack', origin: 'spectre', targetId: 'enemy-replica', targetKind: 'replica' },
];
for (const cmd of tombAttackCommands) {
  const before = structuredClone(entombed);
  const blocked = applyCommand(entombed, cmd);
  assert.equal(blocked.ok, false, `${cmd.type}/${cmd.targetKind} must reject an entombed attacker`);
  if (!blocked.ok) assert.match(blocked.error, /inside a Tomb/);
  assert.deepEqual(entombed, before, 'Rejected attacks leave Cards, Actions, and board state unchanged');
  const exposed = structuredClone(entombed);
  exposed.players.P1.wrecknaInsideTombId = null;
  exposed.objects = exposed.objects.filter((object) => object.id !== 'occupied-tomb');
  assert.equal(applyCommand(exposed, cmd).ok, true, 'Wreckna may attack again once outside the Tomb');
}
console.log('Object combat checks passed.');
