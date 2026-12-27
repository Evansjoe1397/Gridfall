import assert from 'node:assert/strict';
import { applyCommand, arcaneMisslePath, cardDefinition, createPipeTestState, type GameCommand, type GameState } from '../shared/game.ts';

function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.error}`);
  return result.state;
}
function setup(level: number): GameState {
  const state = createPipeTestState(true, 'magician', 2, 'merylin');
  state.phase = 'active'; state.activePlayerId = 'P1'; state.objects = [];
  state.players.P1.position = { x: 7, y: 0 };
  state.players.P2.position = { x: level === 1 ? 5 : 4, y: 0 };
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; }
  state.players.P1.manaPoints = 2;
  state.players.P1.spellEcho = [null, null, null];
  state.players.P1.spellEcho[level - 1] = { instanceId: 'missile', cardId: 'arcane-missle' };
  return state;
}
const missile = cardDefinition({ instanceId: 'missile', cardId: 'arcane-missle' });
assert.equal(missile.levelEffects?.[0], 'Deal 1 Damage to an enemy within Range and line of sight');
assert.equal(missile.effectText, 'Consume: +1 Damage.');

for (const level of [1, 2, 3]) {
  let state = setup(level);
  assert.ok(arcaneMisslePath(state, state.players.P1, state.players.P2, level), 'An enemy in range and line of sight is an eligible target.');
  const hp = state.players.P2.hp;
  state = step(state, { type: 'use-echo-perk', playerId: 'P1', position: level });
  state = step(state, { type: 'arcane-missle-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(state.players.P2.hp, hp - 1);
  assert.equal(state.spellProjectiles.at(-1)?.count, level);
  assert.equal(state.phase, 'active');
  assert.equal(state.players.P1.manaPoints, 3);
}

let direct = setup(1);
direct.players.P2.position = { x: 4, y: 0 };
direct = step(direct, { type: 'use-echo-perk', playerId: 'P1', position: 1 });
const tooFar = applyCommand(direct, { type: 'arcane-missle-target', playerId: 'P1', targetId: 'P2' });
assert.equal(tooFar.ok, false);
assert.match(tooFar.error ?? '', /Range 2/);
direct.players.P1.onceUponRangeBonus = 1;
assert.ok(arcaneMisslePath(direct, direct.players.P1, direct.players.P2, 1), 'Level 1 follows a temporary Range bonus.');

const obstacle = setup(2);
obstacle.players.P1.attackRange = 6;
obstacle.objects = [0, 1].map((y) => ({ id: `wall-${y}`, name: 'Column', kind: 'wall-pillar', position: { x: 6, y }, hp: 999, maxHp: 999 }));
assert.equal(arcaneMisslePath(obstacle, obstacle.players.P1, obstacle.players.P2, 1), null, 'Level 1 still requires direct line of sight.');
const route = arcaneMisslePath(obstacle, obstacle.players.P1, obstacle.players.P2, 2);
assert.ok(route);
assert.equal(route.length - 1, 4, 'Level 2 can take a four-step detour to a target three squares away.');
assert.ok(!route.some((cell) => cell.x === 6 && cell.y < 2), 'Level 2 maneuvers around the Columns.');
obstacle.players.P2.position = { x: 3, y: 0 };
assert.equal(arcaneMisslePath(obstacle, obstacle.players.P1, obstacle.players.P2, 2), null, 'A target four squares away is out of range if the detour takes five steps.');
obstacle.players.P2.position = { x: 2, y: 0 };
assert.equal(arcaneMisslePath(obstacle, obstacle.players.P1, obstacle.players.P2, 2), null, 'Level 2 retains Range 4 even with a larger Attack Range.');
const global = setup(3);
global.players.P2.position = { x: 1, y: 7 };
assert.ok(arcaneMisslePath(global, global.players.P1, global.players.P2, 3), 'Level 3 retains Global Range.');
for (const level of [1, 2, 3]) {
  let consume = setup(level);
  consume.players.P2.position = level === 1 ? { x: 4, y: 0 } : level === 2 ? { x: 3, y: 0 } : { x: 1, y: 7 };
  if (level === 2) consume.objects = obstacle.objects.slice(0, 1);
  consume.phase = 'choosing-mana-mode';
  consume.pendingManaChoice = 'P1';
  consume.players.P1.manaPoints = 3;
  consume = step(consume, { type: 'mana-choice', playerId: 'P1', consume: true });
  if (level === 1) {
    const farther = { ...consume.players.P2, position: { x: 3, y: 0 } };
    assert.equal(arcaneMisslePath(consume, consume.players.P1, farther, 1), null, 'Consume extends Level 1 only to Range 3.');
  }
  const hp = consume.players.P2.hp;
  consume = step(consume, { type: 'use-echo-perk', playerId: 'P1', position: level });
  consume = step(consume, { type: 'arcane-missle-target', playerId: 'P1', targetId: 'P2' });
  assert.equal(consume.players.P2.hp, hp - 2, 'Consume adds 1 Damage at each level.');
  assert.match(consume.log[0], /for 2 Damage with Consume/);
  assert.equal(consume.players.P1.manaPoints, 0);
  if (level === 2) assert.equal(consume.spellProjectiles.at(-1)?.path.length, 5);
}
console.log('Arcane Missile Range, line of sight, and Consume checks passed.');
