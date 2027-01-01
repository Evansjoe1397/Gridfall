import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardBaseValue, cardDefinition, cellLabel, createHotseatTestState, simulateGameCommand, type GameCommand, type GameState } from '../shared/game.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';
import { merylinCandidates } from '../src/merylin-bot.ts';
import { chooseNagrandCommand, nagrandDecisionPending } from '../src/nagrand-bot.ts';

// Sanitized bot turns from six Mortal Kombat matches against a human Wreckna.
type Fixture = { game: string; event: number; recorded: GameCommand; observation: { state: GameState } };
const fixtures = JSON.parse(readFileSync(new URL('./bot-matches-2027-01-01-wreckna.fixture.json', import.meta.url), 'utf8')) as Fixture[];

const phylacteries = (state: GameState) => state.objects.filter(object => object.phylacteryType);

function position(event: number): GameState {
  const fixture = fixtures.find(entry => entry.event === event);
  assert.ok(fixture, `Missing client event ${event}`);
  return structuredClone(fixture.observation.state);
}

function choose(state: GameState): GameCommand {
  const before = JSON.stringify(state);
  const decision = chooseNagrandCommand(observeMerylinMatch(state, 'P2'));
  assert.ok(decision, state.phase);
  assert.equal(JSON.stringify(state), before, 'Planning never changes the match.');
  return decision.command;
}

/** Wreckna blocks with the best visible Card, otherwise passes, and declines every optional effect. */
function wrecknaReply(state: GameState): GameCommand[] {
  const make = (type: string, fields: Record<string, unknown> = {}) => ({ type, playerId: 'P1', ...fields }) as GameCommand;
  if (state.combatReveal?.deferredAfterCombatState) return [make('ack-combat')];
  if (state.phase === 'defending') return [
    ...state.players.P1.hand.filter(card => cardDefinition(card).kind === 'defend')
      .sort((a, b) => cardBaseValue(b) - cardBaseValue(a)).map(card => make('defend', { cardInstanceId: card.instanceId })),
    make('pass-defense'),
  ];
  if (state.phase === 'wreckna-wisdom-offer') return [make('wreckna-wisdom-choice', { use: false })];
  return [make('combat-stack-choice', { cardInstanceId: null }), ...merylinCandidates(state, 'P1')];
}

function playBotTurn(start: GameState) {
  let state = start;
  const turn = state.turn;
  const commands: GameCommand[] = [];
  for (let count = 0; count < 60 && state.turn === turn && state.activePlayerId === 'P2' && !(state.phase === 'finished' && !state.combatReveal); count++) {
    if (nagrandDecisionPending(state, 'P2')) {
      const command = choose(state);
      const result = simulateGameCommand(state, command, count + 1);
      assert.ok(result.ok, result.ok ? '' : `${command.type}: ${result.error}`);
      commands.push(command);
      state = result.state;
    } else {
      const next = wrecknaReply(state).map(reply => simulateGameCommand(state, reply, count + 1)).find(result => result.ok);
      assert.ok(next?.ok, `Wreckna stalled in ${state.phase}`);
      state = next.state;
    }
  }
  return { state, commands };
}

function destroyed(start: GameState, end: GameState): number {
  return phylacteries(start).filter(object => !phylacteries(end).some(other => other.id === object.id)).length;
}

// Da Orkk, client event 1706: beside an infused Object with The Lich at 3 HP,
// the recorded bot kept its Attacks and walked away.
const besidePhylactery = position(1706);
assert.equal(besidePhylactery.players.P1.hp, 3);
const firstStrike = choose(besidePhylactery);
assert.ok(firstStrike.type === 'attack' && phylacteries(besidePhylactery).some(object => object.id === firstStrike.targetId),
  'Break the adjacent Phylactery before leaving it.');

// The same Objects without a Phylactery are not worth the Attack.
const ordinary = position(1706);
for (const object of ordinary.objects) { delete object.phylacteryType; delete object.phylacteryOwnerId; }
const ordinaryChoice = choose(ordinary);
assert.ok(ordinaryChoice.type !== 'attack' || ordinaryChoice.targetKind !== 'object',
  'Without a Phylactery the bot keeps its Attack Card.');

for (const [event, name, expected] of [
  [1434, 'Da Orkk walks into reach', 1],
  [1495, 'Fyrebanks reaches a Phylactery with The Lich at 1 HP', 1],
  [571, 'John Christ breaks both Phylacteries in one turn', 2],
  [2439, 'Long Hat Logan clears a Phylactery with Snowball', 1],
] as const) {
  const start = position(event);
  const { state } = playBotTurn(start);
  assert.ok(destroyed(start, state) >= expected, `${name}: destroyed ${destroyed(start, state)} of ${phylacteries(start).length}`);
}

// Shinobi, client event 2195: The Lich survives at 1 HP only through the Phylactery at G5.
const guarded = position(2195);
assert.equal(guarded.players.P1.hp, 1);
assert.deepEqual(phylacteries(guarded).map(object => cellLabel(object.position)), ['G5']);
assert.equal(destroyed(guarded, playBotTurn(guarded).state), 1, 'Break the last guard whatever Free Move draws.');
// The match drew Cut Them Legs. Sanitizing sorts the Deck, so put that draw back on top.
// The planner still sees only the sorted Deck.
const deck = guarded.players.P2.deck;
const drawn = deck.findIndex(card => card.cardId === 'cut-them-legs');
assert.ok(drawn >= 0);
deck.push(...deck.splice(drawn, 1));
const finish = playBotTurn(guarded).state;
assert.equal(phylacteries(finish).length, 0);
assert.equal(finish.winner, 'P2', 'Break the last Phylactery, then deal the final Damage in the same turn.');

// Merylin had no recorded match against Wreckna. She shares the same planner.
const merylin = createHotseatTestState(false, 'wreckna', 2, 'merylin') as GameState;
merylin.phase = 'active'; merylin.activePlayerId = 'P2'; merylin.turn = 6;
Object.assign(merylin.players.P1, { hp: 3, position: { x: 1, y: 0 } });
Object.assign(merylin.players.P2, {
  position: { x: 5, y: 4 }, actionsRemaining: 2, movementRemaining: 0, freeMoveUsed: false, merylinSummonActive: true,
  hand: [{ instanceId: 'P2-sting', cardId: 'sting' }, { instanceId: 'P2-block', cardId: 'decisive-block' }],
});
merylin.objects.push({ id: 'P1-tomb-test', name: 'Tomb', kind: 'tomb', ownerId: 'P1', hp: 2, maxHp: 2, position: { x: 5, y: 5 }, phylacteryType: 'might', phylacteryOwnerId: 'P1' } as GameState['objects'][number]);
assert.equal(destroyed(merylin, playBotTurn(merylin).state), 1, 'Summoned Merylin spends a spare Attack on the adjacent Phylactery.');

console.log('Wreckna counterplay passed: bots break exposed Phylacteries, reach them with Free Move, finish The Lich after the last one, and still ignore ordinary Objects.');
