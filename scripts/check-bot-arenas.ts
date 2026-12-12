import assert from 'node:assert/strict';
import { applyCommand, arenaForState, cellLabel, createHotseatTestState, createPipeTestState, createTrenchTestState,
  isBonusDrawSquare, isShallowWater, movementCost, movementPath, type GameCommand, type GameState, type GameStateWithKamelot } from '../shared/game.ts';
import { DUEL_BOT_CHARACTERS, chooseNagrandCommand, nagrandDecisionPending } from '../src/nagrand-bot.ts';
import { merylinCandidates } from '../src/merylin-bot.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';

type DuelArena = 'nagrand' | 'trench' | 'pipe';
type Bot = (typeof DUEL_BOT_CHARACTERS)[number];

function setup(arena: DuelArena, bot: Bot) {
  const state = arena === 'trench' ? createTrenchTestState(true, 'shinobi', bot)
    : arena === 'pipe' ? createPipeTestState(true, 'shinobi', bot) : createHotseatTestState(true, 'shinobi', 2, bot);
  state.phase = 'active';
  state.activePlayerId = 'P2';
  state.turn = 2;
  state.objects = state.objects.filter(object => object.kind !== 'wooden-box');
  state.players.P1.position = { x: 8, y: 6 };
  state.players.P1.hand = [];
  state.players.P2.actionsRemaining = 0;
  state.players.P2.freeMoveUsed = true;
  state.players.P2.hand = [{ instanceId: 'guard-reserve', cardId: 'defend-1' }];
  state.players.P2.deck = [{ instanceId: 'bonus-draw', cardId: 'attack-3' }];
  state.players.P2.discard = [];
  state.players.P2.movementRemaining = 1;
  return state;
}

function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, !result.ok ? result.error : '');
  return result.state;
}

function choose(state: GameState) {
  const observation = observeMerylinMatch(state);
  assert.ok(nagrandDecisionPending(state, 'P2'));
  const decision = chooseNagrandCommand(observation);
  assert.ok(decision, arenaForState(state).name + ' returned no bot decision.');
  return decision.command;
}

for (const bot of DUEL_BOT_CHARACTERS) {
  for (const arena of ['nagrand', 'trench', 'pipe'] as const) {
    const state = setup(arena, bot);
    state.players.P2.position = arena === 'trench' ? { x: 2, y: 3 }
      : arena === 'pipe' ? { x: 2, y: 6 } : { x: 4, y: 1 };
    const cmd = choose(state);
    assert.equal(cmd.type, 'move', `${bot} should use its last MOV to reach Yellow on ${arena}`);
    let next = step(state, cmd);
    assert.ok(isBonusDrawSquare(next, next.players.P2.position));
    assert.equal(next.players.P2.movementRemaining, 0);
    next = step(next, { type: 'end-turn', playerId: 'P2' });
    next = step(next, { type: 'end-turn', playerId: 'P1' });
    assert.ok(next.players.P2.hand.some(card => card.instanceId === 'bonus-draw'), 'The actual next turn delivered the Yellow draw.');

    const dash = structuredClone(state);
    dash.phase = 'dashing';
    const dashed = step(dash, choose(dash));
    assert.equal(dashed.activePlayerId, 'P1', 'Using the last Dash MOV completes the turn.');
    assert.ok(isBonusDrawSquare(dashed, dashed.players.P2.position), 'Finishing Dash should secure the Yellow draw too.');
  }

  const flooded = setup('pipe', bot);
  flooded.players.P2.position = { x: 2, y: 6 };
  flooded.pipeFloodUntil = { 1: 3 };
  const yellow = { x: 2, y: 7 };
  assert.ok(isShallowWater(flooded, yellow));
  assert.equal(movementCost(flooded, flooded.players.P2, movementPath(flooded, flooded.players.P2, yellow)), 2);
  assert.ok(['end-turn', 'guard'].includes(choose(flooded).type), '1 MOV cannot enter the flooded Yellow Square.');
  flooded.players.P2.movementRemaining = 2;
  const swim = choose(flooded);
  assert.equal(swim.type, 'move');
  const landed = step(flooded, swim);
  assert.ok(isBonusDrawSquare(landed, landed.players.P2.position), 'The bot uses Yellow once it can afford the flooded route.');

  const sliding = setup('pipe', bot);
  sliding.players.P2.position = { x: 5, y: 7 };
  sliding.pipeFloodUntil = { 1: 3 };
  const slide = choose(sliding);
  assert.equal(slide.type, 'move');
  assert.equal(cellLabel(slide.to), 'D8', 'Selects the entry ramp for the free slide across flooded squares.');
  assert.equal(cellLabel(step(sliding, slide).players.P2.position), 'A8', 'The actual slide lands on Yellow beyond the ordinary MOV budget.');

  const floodButton = setup('pipe', bot);
  floodButton.players.P1.position = { x: 1, y: 7 };
  floodButton.players.P2.position = { x: 4, y: 2 };
  floodButton.players.P2.movementRemaining = 0;
  floodButton.players.P2.actionsRemaining = 1;
  floodButton.players.P2.deck = [];
  const flood = choose(floodButton);
  assert.equal(flood.type, 'press-pipe-button');
  const pressed = step(floodButton, flood);
  assert.ok(isShallowWater(pressed, pressed.players.P1.position));
  assert.ok(!isShallowWater(pressed, pressed.players.P2.position));
}

const lowGround = setup('trench', 'merylin');
lowGround.players.P2.position = { x: 4, y: 3 };
const moveUp = { x: 4, y: 2 };
assert.equal(lowGround.elevations[cellLabel(moveUp)], 1);
assert.ok(!merylinCandidates(lowGround, 'P2').some(cmd => cmd.type === 'move' && cellLabel(cmd.to) === 'D3'));
assert.equal(applyCommand(lowGround, { type: 'move', playerId: 'P2', to: moveUp }).ok, false);

const covered: GameStateWithKamelot = setup('nagrand', 'merylin');
covered.players.P2.position = { x: 3, y: 1 };
covered.kamelotChanges = [{ label: 'D1', ownerId: 'P2', value: 1, ready: true }];
assert.ok(isBonusDrawSquare(covered, { x: 4, y: 0 }), 'Kamelot retains the Yellow bonus.');
assert.equal(cellLabel(step(covered, choose(covered)).players.P2.position), 'D1', 'The bot still uses the painted Yellow Square.');

for (const bot of DUEL_BOT_CHARACTERS) {
  const rivalPaint: GameStateWithKamelot = setup('nagrand', bot);
  rivalPaint.players.P1.character = 'merylin';
  rivalPaint.players.P2.position = { x: 4, y: 1 };
  rivalPaint.kamelotChanges = [{ label: 'D1', ownerId: 'P1', value: 1, ready: true }];
  assert.equal(cellLabel(step(rivalPaint, choose(rivalPaint)).players.P2.position), 'E1',
    `${bot} should take the available Yellow draw instead of relying on the opponent's Base.`);
}

console.log('Tactical bots use Yellow draws, respect Trench ascents and Pipe MOV costs, land slides, and can use the Flood Button.');
