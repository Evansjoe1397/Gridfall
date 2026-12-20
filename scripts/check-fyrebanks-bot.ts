import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STARTING_DECKS, applyCommand, cellLabel, createHotseatTestState, isBurningCard, summonLens, type CardInstance, type GameCommand, type GameState, type PlayerId,
} from '../shared/game.ts';
import { chooseNagrandCommand, DUEL_BOT_CHARACTERS, nagrandDecisionPending } from '../src/nagrand-bot.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';

function card(cardId: CardInstance['cardId'], instanceId: string = cardId): CardInstance {
  return { cardId, instanceId };
}
function choose(state: GameState, id: PlayerId = 'P2'): GameCommand {
  assert.ok(nagrandDecisionPending(state, id), state.phase);
  const before = JSON.stringify(state);
  const random = Math.random;
  Math.random = () => { throw new Error('Bot forecasts must use isolated randomness.'); };
  try {
    const decision = chooseNagrandCommand(observeMerylinMatch(state, id));
    assert.ok(decision, state.phase);
    assert.equal(JSON.stringify(state), before);
    return decision.command;
  } finally {
    Math.random = random;
  }
}
function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}
function setup(rival: 'magician' | 'orkk' | 'merylin' | 'shinobi' = 'magician') {
  const state = createHotseatTestState(true, rival, 2, 'fyrebanks');
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {}, simultaneousCombatStack: false });
  Object.assign(state.players.P2, { position: { x: 4, y: 3 }, actionsRemaining: 1, movementRemaining: 0,
    perkUsed: false, freeMoveUsed: true, hand: [], deck: [], discard: [], spellEcho: [null, null, null] });
  Object.assign(state.players.P1, { position: { x: 7, y: 3 }, hand: [], deck: [], discard: [] });
  return state;
}

assert.ok(DUEL_BOT_CHARACTERS.includes('fyrebanks'));
for (const [rival, focus] of [
  ['magician', 'wall-of-fire'], ['orkk', 'immolate-improved'], ['merylin', 'pocket-lens'], ['shinobi', 'breezy'],
] as const) {
  let state = createHotseatTestState(false, rival, 2, 'fyrebanks');
  state = step(state, { type: 'choose-focus-card', playerId: 'P1', cardId: STARTING_DECKS[rival].attackFocus[0] });
  assert.deepEqual(choose(state), { type: 'choose-focus-card', playerId: 'P2', cardId: focus });
}

const fixtures = JSON.parse(readFileSync(new URL('./fyrebanks-bot-2026-12-20.fixture.json', import.meta.url), 'utf8')) as
  { event: number; recorded: GameCommand; observation: MerylinObservation }[];
function recorded(event: number) {
  const snapshot = fixtures.find(fixture => fixture.event === event);
  assert.ok(snapshot);
  return structuredClone(snapshot);
}

const box = recorded(613);
const boxAttack = choose(box.observation.state, 'P1');
assert.deepEqual(boxAttack, box.recorded, 'Pyrodash through a Box to reposition and spend Burning without damage.');
const acrossPipe = step(box.observation.state, boxAttack);
assert.equal(cellLabel(acrossPipe.players.P1.position), 'G4');
assert.equal(acrossPipe.players.P1.hp, box.observation.state.players.P1.hp);
assert.ok(!acrossPipe.players.P1.hand.some(isBurningCard));

const relay = recorded(1177);
const relayAttack = choose(relay.observation.state, 'P1');
assert.deepEqual(relayAttack, relay.recorded);
const routed = step(relay.observation.state, relayAttack);
assert.equal(cellLabel(routed.pendingAttack!.lensAttack!.entry!.position), 'G7');
assert.equal(cellLabel(routed.pendingAttack!.lensAttack!.position), 'F6');
assert.equal(step(routed, { type: 'pass-defense', playerId: 'P2' }).winner, 'P1');

const retreat = recorded(1321).observation.state;
const escape = step(retreat, choose(retreat, 'P1'));
assert.equal(cellLabel(escape.players.P1.position), 'E5', 'Avoid standing behind a Lens on the exposed Shield recall and Kyk lane.');

const ray = recorded(1424);
const target = choose(ray.observation.state, 'P1');
assert.deepEqual(target, ray.recorded);
const flameSetup = step(ray.observation.state, target);
const immolate = choose(flameSetup, 'P1');
assert.ok(immolate.type === 'attack' && flameSetup.players.P1.hand.some(c => c.instanceId === immolate.cardInstanceId && c.cardId === 'immolate-improved'));
const burningAttack = step(flameSetup, immolate);
const counterspell = card('counterspell');
burningAttack.players.P2.hand = [counterspell];
const resolved = step(burningAttack, { type: 'defend', playerId: 'P2', cardInstanceId: counterspell.instanceId });
assert.equal(resolved.winner, 'P1', 'Absorption discharges the stored Charges before Counterspell can stop combat damage.');

const lethalRay = setup();
lethalRay.players.P2.pyroCharges = 2;
lethalRay.players.P2.spellEcho[1] = card('ray-of-fire');
lethalRay.players.P1.hp = 2;
assert.deepEqual(choose(lethalRay), { type: 'use-echo-perk', playerId: 'P2', position: 2 });
const aimedRay = step(lethalRay, choose(lethalRay));
assert.equal(step(aimedRay, choose(aimedRay)).winner, 'P2');
const dryRay = structuredClone(lethalRay);
dryRay.players.P1.position = { x: 8, y: 3 };
assert.notEqual(choose(dryRay).type, 'use-echo-perk', 'Keep the third Charge for a visible enemy.');

let ward = setup();
ward.activePlayerId = 'P1';
ward.players.P1.position = { x: 6, y: 3 };
ward.players.P1.hand = [card('arcane-bolt'), card('burning')];
ward.players.P1.hp = 2;
ward.players.P2.pyroCharges = 2;
ward.players.P2.hand = [card('fire-shield'), card('counterflame')];
ward = step(ward, { type: 'attack', playerId: 'P1', cardInstanceId: 'arcane-bolt', targetId: 'P2', targetKind: 'player' });
const reply = choose(ward);
assert.deepEqual(reply, { type: 'defend', playerId: 'P2', cardInstanceId: 'fire-shield' });
assert.equal(step(ward, reply).winner, 'P2');
const alternate = setup();
Object.assign(alternate, { activePlayerId: 'P1' });
Object.assign(alternate.players.P1, { position: { x: 6, y: 3 }, hand: [card('mana-blast'), card('burning')], hp: 2 });
Object.assign(alternate.players.P2, { pyroCharges: 2, hand: [card('fire-shield'), card('counterflame')] });
assert.deepEqual(choose(step(alternate, { type: 'attack', playerId: 'P1', cardInstanceId: 'mana-blast', targetId: 'P2', targetKind: 'player' })), reply);

let selecting = setup('orkk');
selecting.players.P2.position = { x: 2, y: 3 };
selecting.players.P2.hand = [card('dragon-claws')];
selecting.players.P1.position = { x: 7, y: 3 };
selecting.players.P1.hp = 2;
assert.ok(summonLens(selecting, 'P2', { x: 3, y: 3 }));
assert.ok(summonLens(selecting, 'P2', { x: 5, y: 3 }));
selecting = step(selecting, { type: 'attack', playerId: 'P2', cardInstanceId: 'dragon-claws',
  targetId: selecting.objects[0].id, targetKind: 'object' });
assert.equal(selecting.phase, 'choosing-lens-target');
for (const targetKind of ['lens', 'player']) {
  const next = choose(selecting);
  assert.ok(next.type === 'lens-target' && next.targetKind === targetKind);
  selecting = step(selecting, next);
}
assert.equal(selecting.phase, 'defending');
assert.ok(selecting.pendingAttack?.lensAttack?.entry);
selecting = step(selecting, { type: 'pass-defense', playerId: 'P1' });
assert.equal(selecting.winner, 'P2');

let dash = setup('orkk');
dash.players.P2.hand = [card('block-with-flames'), card('fyrestarter')];
dash = step(dash, { type: 'play-perk', playerId: 'P2', cardInstanceId: 'fyrestarter', destination: 'direct' });
assert.equal(dash.phase, 'choosing-fyrestarter-dash');
assert.equal(choose(dash).type, 'fyrestarter-dash');
dash = step(dash, { type: 'fyrestarter-dash', playerId: 'P2', use: true });
assert.equal(dash.phase, 'choosing-dash-discard');
dash = step(dash, choose(dash));
assert.equal(dash.players.P2.fyrestarter?.stage, 'active');
for (let attempt = 0; attempt < 4 && nagrandDecisionPending(dash, 'P2'); attempt++) dash = step(dash, choose(dash));
assert.equal(dash.phase, 'finishing-fyrebanks-dash');
assert.ok(!nagrandDecisionPending(dash, 'P2'), 'The presentation code completes the landing once.');
assert.equal(step(dash, { type: 'finish-fyrebanks-dash', playerId: 'P2' }).activePlayerId, 'P1');

console.log('Fyrebanks bot checks passed: matchup Focus, Box Pyrodash, Lens relay, Shield lane, Ray and Immolate, Charge timing, hidden attacks, and Fyrestarter landing.');
