import assert from 'node:assert/strict';
import { applyCommand, cardDefinition, createHotseatTestState, dakkothExtraTombAvailable, effectiveAttackRange, type BoardObject, type GameCommand, type GameState } from '../shared/game.ts';

assert.equal(
  cardDefinition({ instanceId: 'dakkoth-definition', cardId: 'dakkoth' }).levelEffects?.[2],
  'Gain 1 Attack, +1 Attack Range and 1 Movement.',
  'Dakkoth Level 3 describes its additional Attack Range bonus.',
);
assert.equal(cardDefinition({ instanceId: 'dakkoth-definition', cardId: 'dakkoth' }).levelEffects?.[1], 'Sacrifice one of your Tombs, then infuse another Object as a Phylactery. Phylactery of Ritual waives the Tomb sacrifice, but not the sacrifice of an existing Phylactery when replacing it');

const state = createHotseatTestState(true, 'wreckna', 2);
state.objects = [{ id: 'dakkoth-box', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 5, y: 2 } }];
state.players.P1.position = { x: 2, y: 2 };
state.players.P2.position = { x: 8, y: 7 };
state.players.P1.hand = [];
state.players.P1.spellEcho = [null, null, { instanceId: 'dakkoth-three', cardId: 'dakkoth' }];

const activated = applyCommand(state, { type: 'use-echo-perk', playerId: 'P1', position: 3 });
assert.equal(activated.ok, true, 'Dakkoth Level 3 activates.');
assert.equal(activated.state.players.P1.dakkothRangeBonus, 1, 'Dakkoth Level 1 first grants +1 Attack Range.');

const tombCreated = applyCommand(activated.state, { type: 'dakkoth-tomb-square', playerId: 'P1', to: { x: 3, y: 2 } });
assert.equal(tombCreated.ok, true, 'Dakkoth creates a Tomb.');
const tombId = tombCreated.state.objects.find((object) => object.kind === 'tomb')?.id;
assert.ok(tombId, 'Dakkoth created a Tomb that can be sacrificed.');
assert.equal(tombCreated.state.phase, 'choosing-dakkoth-tomb-sacrifice', 'Dakkoth Level 2 must select a Tomb before an infusion target.');
const prematureObject = applyCommand(tombCreated.state, { type: 'dakkoth-phylactery-target', playerId: 'P1', objectId: 'dakkoth-box' });
assert.equal(prematureObject.ok, false, 'A normal Object cannot be selected before the Tomb sacrifice.');
assert.equal(tombCreated.state.objects.some((object) => object.id === tombId), true, 'Rejected selection leaves the Tomb available to sacrifice.');

const tombSacrificed = applyCommand(tombCreated.state, { type: 'dakkoth-tomb-sacrifice', playerId: 'P1', objectId: tombId });
assert.equal(tombSacrificed.ok, true, 'Dakkoth sacrifices its Tomb.');
const objectTargeted = applyCommand(tombSacrificed.state, { type: 'dakkoth-phylactery-target', playerId: 'P1', objectId: 'dakkoth-box' });
assert.equal(objectTargeted.ok, true, 'Dakkoth targets an Object for its Phylactery.');
const completed = applyCommand(objectTargeted.state, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' });
assert.equal(completed.ok, true, 'Dakkoth Level 3 completes.');

assert.equal(completed.state.players.P1.actionsRemaining, 1, 'Dakkoth Level 3 does not grant a general Action.');
assert.equal(completed.state.players.P1.spellsingerExtraAttacks, 1, 'Dakkoth Level 3 grants 1 Attack-only Action.');
assert.equal(completed.state.players.P1.movementRemaining, 3, 'Dakkoth Level 3 grants 1 MOV.');
assert.equal(completed.state.players.P1.dakkothRangeBonus, 2, 'Dakkoth Level 3 adds +1 Attack Range to its Level 1 bonus.');
assert.equal(effectiveAttackRange(completed.state, completed.state.players.P1), 4, 'Wreckna has +2 total Attack Range from Dakkoth Level 3.');

const attackOnly = structuredClone(completed.state);
attackOnly.players.P1.actionsRemaining = 0;
attackOnly.players.P1.hand = [{ instanceId: 'bonus-attack', cardId: 'attack-2' }, { instanceId: 'status-cost', cardId: 'pinned' }];
assert.equal(applyCommand(attackOnly, { type: 'remove-status', playerId: 'P1', cardInstanceId: 'status-cost' }).ok, false, 'The extra Attack cannot pay for a status removal Action.');
const bonusAttack = applyCommand(attackOnly, { type: 'attack', playerId: 'P1', cardInstanceId: 'bonus-attack', targetId: 'dakkoth-box', targetKind: 'object' });
assert.equal(bonusAttack.ok, true, 'The extra Attack allows an Attack when general Actions are exhausted.');
assert.equal(bonusAttack.state.players.P1.spellsingerExtraAttacks, 0, 'Playing the Attack spends the extra Attack allowance.');
assert.equal(bonusAttack.state.players.P1.actionsRemaining, 0, 'The extra Attack does not create general Actions.');

const ended = applyCommand(completed.state, { type: 'end-turn', playerId: 'P1' });
assert.equal(ended.ok, true, 'Wreckna can end the turn after Dakkoth resolves.');
assert.equal(ended.state.players.P1.spellsingerExtraAttacks, 0, 'The extra Attack expires at turn end.');
assert.equal(ended.state.players.P1.dakkothRangeBonus, 2, 'Dakkoth Attack Range remains active through the enemy turn.');
const enemyEnded = applyCommand(ended.state, { type: 'end-turn', playerId: 'P2' });
assert.equal(enemyEnded.ok, true, 'The enemy can end their turn.');
assert.equal(enemyEnded.state.activePlayerId, 'P1', 'Wreckna begins the next turn.');
assert.equal(enemyEnded.state.players.P1.dakkothRangeBonus, 0, 'All temporary Dakkoth Attack Range expires at the start of Wreckna\'s next turn.');

const ritual = createHotseatTestState(true, 'wreckna', 2);
ritual.objects = [
  { id: 'ritual-source', name: 'Ritual Reliquary', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 4, y: 4 }, phylacteryType: 'ritual', phylacteryOwnerId: 'P1' },
  { id: 'ritual-target', name: 'Wooden Box', kind: 'wooden-box', hp: 3, maxHp: 3, position: { x: 3, y: 3 } },
];
ritual.players.P1.position = { x: 2, y: 2 };
ritual.players.P2.position = { x: 8, y: 7 };
ritual.players.P1.hand = [];
ritual.players.P1.spellEcho = [null, { instanceId: 'dakkoth-two', cardId: 'dakkoth' }, null];
const ritualActivated = applyCommand(ritual, { type: 'use-echo-perk', playerId: 'P1', position: 2 });
assert.equal(ritualActivated.ok, true);
const ritualTomb = applyCommand(ritualActivated.state, { type: 'dakkoth-tomb-square', playerId: 'P1', to: { x: 3, y: 2 } });
assert.equal(ritualTomb.ok, true);
assert.equal(ritualTomb.state.phase, 'choosing-dakkoth-phylactery-target', 'Ritual alone waives the Tomb sacrifice.');
const ritualInfusion = applyCommand(ritualTomb.state, { type: 'dakkoth-phylactery-target', playerId: 'P1', objectId: 'ritual-target' });
assert.equal(ritualInfusion.ok, true);
assert.equal(ritualInfusion.state.objects.some((object) => object.kind === 'tomb'), true, 'The waived Tomb sacrifice preserves the created Tomb.');

// Level 2 creates another Tomb when nothing can be infused, or by choice with two Phylacteries.
const box = (id: string, x: number, y: number, phylacteryType?: BoardObject['phylacteryType']): BoardObject => ({
  id, name: id, kind: 'wooden-box', hp: 3, maxHp: 3, position: { x, y }, ...(phylacteryType ? { phylacteryType, phylacteryOwnerId: 'P1' as const } : {}),
});
const step = (current: GameState, command: GameCommand) => {
  const result = applyCommand(current, command);
  assert.equal(result.ok, true, `${command.type}: ${result.ok ? '' : result.error}`);
  return result.state;
};
const reject = (current: GameState, command: GameCommand, message: string) => assert.equal(applyCommand(current, command).ok, false, message);
const tombs = (current: GameState) => current.objects.filter((object) => object.kind === 'tomb');
const powers = (current: GameState) => Object.fromEntries(current.objects.filter((object) => object.phylacteryType).map((object) => [object.id, object.phylacteryType]));
const square = (x: number, y: number): GameCommand => ({ type: 'dakkoth-tomb-square', playerId: 'P1', to: { x, y } });
/** Activates Dakkoth and places its level 1 Tomb beside Wreckna. */
function begin(objects: BoardObject[], level = 2): GameState {
  const current = createHotseatTestState(true, 'wreckna', 2);
  current.objects = objects;
  current.players.P1.position = { x: 2, y: 2 };
  current.players.P2.position = { x: 8, y: 7 };
  current.players.P1.hand = [];
  current.players.P1.spellEcho = [null, null, null];
  current.players.P1.spellEcho[level - 1] = { instanceId: 'extra-tomb', cardId: 'dakkoth' };
  return step(step(current, { type: 'use-echo-perk', playerId: 'P1', position: level as 2 | 3 }), square(3, 2));
}

for (const [label, objects] of [
  ['an empty board', []],
  ['only an out-of-range Object', [box('far', 8, 6)]],
  ['only an active Phylactery in range', [box('infused', 3, 3, 'might')]],
  ['only Objects that can never be infused', [{ ...box('column', 3, 3), kind: 'wall-pillar' as const }, { ...box('shield', 2, 3), kind: 'orkk-shield' as const }]],
] as [string, BoardObject[]][]) {
  const created = begin(objects);
  assert.equal(created.phase, 'choosing-dakkoth-tomb-sacrifice', `The Tomb is still sacrificed first with ${label}.`);
  const sacrificed = step(created, { type: 'dakkoth-tomb-sacrifice', playerId: 'P1', objectId: tombs(created)[0].id });
  assert.equal(dakkothExtraTombAvailable(sacrificed), true, `Another Tomb replaces the infusion with ${label}.`);
  reject(sacrificed, square(2, 2), 'Wreckna\'s own Square is not empty.');
  reject(sacrificed, square(8, 2), 'The other Tomb must be in range.');
  reject(sacrificed, { type: 'wreckna-phylactery-decline', playerId: 'P1' }, 'Creating the replacement Tomb is not optional.');
  const finished = step(sacrificed, square(2, 1));
  assert.equal(finished.phase, 'active');
  assert.deepEqual(tombs(finished).map((tomb) => tomb.position), [{ x: 2, y: 1 }]);
  assert.deepEqual(powers(finished), powers(created), 'No Phylactery is created or lost.');
}

const spareTarget = begin([box('spare', 3, 3)]);
const mustInfuse = step(spareTarget, { type: 'dakkoth-tomb-sacrifice', playerId: 'P1', objectId: tombs(spareTarget)[0].id });
assert.equal(dakkothExtraTombAvailable(mustInfuse), false);
reject(mustInfuse, square(2, 1), 'With an Object to infuse and a free Phylactery slot there is no other Tomb.');

const pair = () => [box('old-might', 8, 6, 'might'), box('old-wisdom', 7, 6, 'wisdom'), box('fresh', 3, 3)];
const full = begin(pair(), 3);
assert.equal(dakkothExtraTombAvailable(full), true, 'Two Phylacteries offer another Tomb even with an Object in range.');
reject(full, square(3, 2), 'An occupied Square cannot hold another Tomb.');
const second = step(full, square(2, 1));
assert.equal(second.phase, 'active');
assert.equal(tombs(second).length, 2, 'The first Tomb is not sacrificed because nothing is infused.');
assert.deepEqual(powers(second), { 'old-might': 'might', 'old-wisdom': 'wisdom' });
assert.equal(second.players.P1.spellsingerExtraAttacks, 1, 'Level 3 still resolves after another Tomb.');
assert.equal(second.players.P1.dakkothRangeBonus, 2);

const picked = step(full, { type: 'dakkoth-phylactery-target', playerId: 'P1', objectId: 'fresh' });
const transferring = step(picked, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' });
assert.equal(transferring.phase, 'choosing-dakkoth-tomb-sacrifice', 'An infusion by transfer keeps the Tomb cost.');
const transferred = step(transferring, { type: 'dakkoth-tomb-sacrifice', playerId: 'P1', objectId: tombs(transferring)[0].id });
assert.equal(transferred.phase, 'active');
assert.deepEqual(powers(transferred), { 'old-wisdom': 'wisdom', fresh: 'might' });
assert.ok(transferred.objects.some((object) => object.id === 'old-might'), 'The old Object stays without its power.');

const onlyTomb = step(full, { type: 'dakkoth-phylactery-target', playerId: 'P1', objectId: tombs(full)[0].id });
reject(onlyTomb, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' }, 'The infused Tomb cannot also pay the cost.');

const blocked = structuredClone(picked);
blocked.players.P1.traitBlocked = true;
assert.equal(step(blocked, { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'might' }).objects.find((object) => object.id === 'old-might')?.phylacteryType, undefined, 'A blocked Trait cannot duplicate a type.');

const ritualPair = begin([box('old-ritual', 8, 6, 'ritual'), box('old-wisdom', 7, 6, 'wisdom'), box('fresh', 3, 3)]);
const ritualMoved = step(step(ritualPair, { type: 'dakkoth-phylactery-target', playerId: 'P1', objectId: 'fresh' }), { type: 'wreckna-phylactery-choice', playerId: 'P1', phylacteryType: 'ritual' });
assert.equal(ritualMoved.phase, 'active', 'Ritual waives the Tomb cost of its own transfer.');
assert.deepEqual(powers(ritualMoved), { 'old-wisdom': 'wisdom', fresh: 'ritual' });
assert.equal(tombs(ritualMoved).length, 1);

console.log('Dakkoth checks passed.');
