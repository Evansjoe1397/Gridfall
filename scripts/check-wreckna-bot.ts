import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STARTING_DECKS, applyCommand, cellLabel, createHotseatTestState, distance, simulateGameCommand,
  type BoardObject, type CardInstance, type CardTypeId, type GameCommand, type GameState, type PlayerId,
} from '../shared/game.ts';
import { observeMerylinMatch, type MerylinObservation } from '../src/merylin-bot-observation.ts';
import { merylinCandidates } from '../src/merylin-bot.ts';
import { chooseNagrandCommand, DUEL_BOT_CHARACTERS, nagrandDecisionPending } from '../src/nagrand-bot.ts';
import { wrecknaRoutes } from '../src/wreckna-bot.ts';

// Sanitized turn starts from Mortal Kombat matches that a person played as Wreckna.
type Fixture = { game: string; event: number; recorded: GameCommand; observation: MerylinObservation };
const fixtures = JSON.parse(readFileSync(new URL('./wreckna-bot-2027-01-01.fixture.json', import.meta.url), 'utf8')) as Fixture[];

const card = (cardId: CardTypeId, instanceId: string = cardId): CardInstance => ({ cardId, instanceId });
const other = (id: PlayerId): PlayerId => id === 'P1' ? 'P2' : 'P1';
const souls = (state: GameState, id: PlayerId) => state.objects.filter(object => object.phylacteryType && object.phylacteryOwnerId === id);
const inTomb = (state: GameState, id: PlayerId) => state.objects.some(object => object.kind === 'tomb' && object.id === state.players[id].wrecknaInsideTombId);

function choose(state: GameState, id: PlayerId): GameCommand {
  assert.ok(nagrandDecisionPending(state, id), state.phase);
  const before = JSON.stringify(state);
  const random = Math.random;
  Math.random = () => { throw new Error('Bot forecasts must use isolated randomness.'); };
  try {
    const decision = chooseNagrandCommand(observeMerylinMatch(state, id));
    assert.ok(decision, state.phase);
    assert.equal(JSON.stringify(state), before, 'Planning never changes the match.');
    return decision.command;
  } finally {
    Math.random = random;
  }
}

/** Finish Wreckna's turn against an enemy who never defends. */
function playTurn(start: GameState, id: PlayerId) {
  let state = start;
  const commands: GameCommand[] = [];
  const visited = new Set<string>();
  for (let count = 0; count < 70 && state.activePlayerId === id && !(state.phase === 'finished' && !state.combatReveal); count++) {
    let command: GameCommand;
    if (nagrandDecisionPending(state, id)) {
      command = choose(state, id);
      commands.push(command);
    } else if (state.combatReveal?.deferredAfterCombatState) command = { type: 'ack-combat', playerId: other(id) };
    else if (state.phase === 'defending') command = { type: 'pass-defense', playerId: other(id) };
    else {
      const forced = [{ type: 'combat-stack-choice', playerId: other(id), cardInstanceId: null } as GameCommand, ...merylinCandidates(state, other(id))]
        .find(reply => simulateGameCommand(state, reply, count + 1).ok);
      assert.ok(forced, `The enemy has no reply in ${state.phase}`);
      command = forced;
    }
    const result = simulateGameCommand(state, command, count + 1);
    assert.ok(result.ok, result.ok ? '' : `${command.type} in ${state.phase}: ${result.error}`);
    state = result.state;
    if (command.type === 'move' && state.activePlayerId === id) {
      const player = state.players[id];
      const spot = JSON.stringify([state.phase, player.position, player.movementRemaining, player.actionsRemaining, player.hand.length, player.perkUsed, state.objects.length, state.players[other(id)].hp]);
      assert.ok(!visited.has(spot), `Free Tomb steps must not go in circles: ${cellLabel(player.position)}`);
      visited.add(spot);
    }
  }
  assert.ok(state.activePlayerId !== id || state.phase === 'finished', 'The turn has to end.');
  return { state, commands };
}

assert.ok(DUEL_BOT_CHARACTERS.includes('wreckna'));

const tomb = (id: string, x: number, y: number, fields: Partial<BoardObject> = {}): BoardObject =>
  ({ id, kind: 'tomb', ownerId: 'P2', hp: 2, maxHp: 2, position: { x, y }, ...fields }) as BoardObject;
function setup(rival: 'magician' | 'orkk' = 'magician') {
  const state = createHotseatTestState(true, rival, 2, 'wreckna');
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', turn: 6, objects: [], elevations: {}, simultaneousCombatStack: true });
  Object.assign(state.players.P2, { position: { x: 7, y: 6 }, actionsRemaining: 2, movementRemaining: 0, perkUsed: false, freeMoveUsed: false,
    hand: [], deck: [card('hex', 'deck-1'), card('graveyard', 'deck-2')], discard: [], spellEcho: [null, null, null] });
  Object.assign(state.players.P1, { position: { x: 2, y: 2 }, hand: [], deck: [], discard: [] });
  return state;
}

const focuses = { merylin: 'bone-chill', orkk: 'bone-chill', shinobi: 'graveyard', magician: 'graveyard', 'john-christ': 'finger-of-death', fyrebanks: 'bone-chill' } as const;
for (const [rival, focus] of Object.entries(focuses) as [keyof typeof focuses, CardTypeId][]) {
  let state = createHotseatTestState(false, rival, 2, 'wreckna');
  const first = applyCommand(state, { type: 'choose-focus-card', playerId: 'P1', cardId: STARTING_DECKS[rival].attackFocus[0] });
  assert.ok(first.ok);
  state = first.state;
  assert.deepEqual(choose(state, 'P2'), { type: 'choose-focus-card', playerId: 'P2', cardId: focus });
}

function recorded(event: number) {
  const fixture = fixtures.find(entry => entry.event === event);
  assert.ok(fixture, `Missing event ${event}`);
  const { state, playerId: id } = structuredClone(fixture.observation);
  const turn = playTurn(state, id);
  const rival = other(id);
  return { ...turn, id, attacks: turn.commands.filter(command => command.type === 'attack').length, moves: turn.commands.filter(command => command.type === 'move').length,
    damage: state.players[rival].hp - turn.state.players[rival].hp, before: souls(state, id).length, after: souls(turn.state, id).length };
}

// Step out of the Tombs, attack and be back inside before the enemy's turn.
for (const event of [1201, 994, 2045, 2298]) {
  const raid = recorded(event);
  assert.ok(raid.attacks > 0 && raid.damage >= 2, `${event}: attack from the Tombs`);
  assert.ok(inTomb(raid.state, raid.id), `${event}: finish inside a Tomb`);
  assert.ok(raid.after > 0 && raid.after >= raid.before, `${event}: keep a Phylactery standing`);
  if (event === 2298) assert.ok(raid.moves >= 6, 'The recorded G1-F2-E3 chain carries Wreckna to the enemy and back.');
}
// At 10 HP with two Phylacteries up, a stronger hit may replace the shelter, but not within the enemy's Range.
const strike = recorded(1388);
assert.ok(strike.damage >= 4 && strike.after > strike.before, '1388: hit hard and raise a second Phylactery');
const pursuer = strike.state.players[other(strike.id)];
assert.ok(inTomb(strike.state, strike.id) || distance(pursuer.position, strike.state.players[strike.id].position) > pursuer.attackRange, '1388: finish out of Range');

// Total Damage decides a match that reaches the last Action Quest, so late hits are worth more.
const late = setup();
Object.assign(late, { turn: 24 });
late.players.P1.position = { x: 5, y: 6 };
late.players.P1.hp = 9;
late.players.P2.hp = 12;
late.players.P2.freeMoveUsed = true;
late.players.P2.hand = [card('hex'), card('graveyard')];
late.players.P2.matchStats!.totalDamage = 8;
late.players.P1.matchStats!.totalDamage = 9;
assert.equal(choose(late, 'P2').type, 'attack', 'Behind on Total Damage with the match about to end, attack.');

// With only Defend Cards in Hand, raise another Phylactery and take shelter.
for (const event of [755, 1073]) {
  const retreat = recorded(event);
  assert.equal(retreat.attacks, 0);
  assert.ok(retreat.after > retreat.before, `${event}: raise a Phylactery`);
  assert.ok(inTomb(retreat.state, retreat.id), `${event}: end the turn inside a Tomb`);
}
for (const event of [2089, 2470]) {
  const finish = recorded(event);
  assert.equal(finish.state.winner, finish.id, `${event}: take the win an undefended Attack offers`);
}

// Steps between linked Tombs are free, so a chain reaches further than the MOV alone.
const chain = setup();
chain.objects = [tomb('near', 6, 5), tomb('middle', 5, 4), tomb('far', 4, 3)];
chain.players.P2.movementRemaining = 2;
const reached = new Map(wrecknaRoutes(chain, 'P2').map(route => [cellLabel(route.state.players.P2.position), route]));
assert.ok(reached.has('D4'), 'Walk through three linked Tombs on one entry fee.');
assert.ok(distance(chain.players.P2.position, { x: 4, y: 3 }) > 2);
for (const route of reached.values()) {
  let state = chain;
  for (const move of route.commands) {
    const result = applyCommand(state, move);
    assert.ok(result.ok, result.ok ? '' : `${route.commands.length} steps: ${result.error}`);
    state = result.state;
  }
  assert.deepEqual(state.players.P2.position, route.state.players.P2.position);
  assert.equal(state.players.P2.movementRemaining, route.state.players.P2.movementRemaining, 'Route prices match the rules.');
}

// A wounded Lich takes the Phylactery that Lichdom offers.
const wounded = setup('orkk');
wounded.players.P2.hp = 5;
wounded.players.P2.hand = [card('graveyard'), card('hex')];
wounded.players.P2.spellEcho = [null, card('lichdom'), null];
wounded.objects = [tomb('shelter', 7, 5), tomb('vessel', 8, 7)];
const shielded = playTurn(wounded, 'P2');
assert.ok(souls(shielded.state, 'P2').length > 0, 'Raise a Phylactery before the enemy can finish the match.');
assert.ok(inTomb(shielded.state, 'P2'), 'Spend the rest of the turn getting into the Tomb.');

// Phylactery of Wisdom asks its question before the enemy's Attack Card is revealed.
let wisdom = setup();
wisdom.activePlayerId = 'P1';
wisdom.objects = [tomb('wise', 8, 7, { phylacteryType: 'wisdom', phylacteryOwnerId: 'P2' } as Partial<BoardObject>)];
Object.assign(wisdom.players.P1, { position: { x: 6, y: 5 }, hand: [card('arcane-bolt')], actionsRemaining: 2 });
wisdom.players.P2.hand = [card('graveyard'), card('burning'), card('hex')];
const declared = applyCommand(wisdom, { type: 'attack', playerId: 'P1', cardInstanceId: 'arcane-bolt', targetId: 'P2', targetKind: 'player' });
assert.ok(declared.ok);
wisdom = declared.state;
for (let step = 0; step < 6 && wisdom.phase !== 'wreckna-wisdom-offer'; step++) {
  const reply = merylinCandidates(wisdom, 'P1').find(command => simulateGameCommand(wisdom, command, 1).ok);
  assert.ok(reply, `No way from ${wisdom.phase} to the Wisdom offer`);
  const next = applyCommand(wisdom, reply);
  assert.ok(next.ok);
  wisdom = next.state;
}
assert.equal(wisdom.phase, 'wreckna-wisdom-offer');
assert.ok(observeMerylinMatch(wisdom, 'P2').hiddenAttack);
assert.notEqual(observeMerylinMatch(wisdom, 'P2').state.pendingAttack?.cardId, 'arcane-bolt');
const offer = choose(wisdom, 'P2');
assert.deepEqual(offer, { type: 'wreckna-wisdom-choice', playerId: 'P2', use: true });
const drawn = applyCommand(wisdom, offer);
assert.ok(drawn.ok);
assert.equal(drawn.state.phase, 'wreckna-wisdom-discard');
const discard = choose(drawn.state, 'P2');
assert.deepEqual(discard, { type: 'wreckna-wisdom-discard', playerId: 'P2', cardInstanceId: 'burning' }, 'Dispel Burning and keep the Card that answers the Attack.');
const dispelled = applyCommand(drawn.state, discard);
assert.ok(dispelled.ok && dispelled.state.players.P2.removedDeck?.some(card => card.cardId === 'burning'));

console.log(`Wreckna bot checks passed: Focus choices, ${fixtures.length} recorded turns, Tomb routes, Phylactery defense and hidden Wisdom Attacks.`);
