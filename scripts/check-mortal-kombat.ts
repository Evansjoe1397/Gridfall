import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BotChallenge } from '../shared/bot-challenge.ts';
import { applyCommand, arenaForState, FINAL_CHAMPION_STATUS, type GameCommand, type GameState, type HotseatCharacterId } from '../shared/game.ts';
import { createMortalKombatDuel, MortalKombatRun } from '../shared/mortal-kombat.ts';
import { arenaSelectMarkup } from '../src/arena-select.ts';
import { createChallengeDuel } from '../src/bot-challenge-client.ts';
import { mortalKombatLadderMarkup } from '../src/mortal-kombat-ladder.ts';
import { DUEL_BOT_CHARACTERS, chooseNagrandCommand } from '../src/nagrand-bot.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';

const roster = DUEL_BOT_CHARACTERS;
const human = 'merylin';
const run = new MortalKombatRun(human, roster, () => 0);
assert.deepEqual(new Set(run.duels.map(duel => duel.bot)), new Set(roster));
assert.equal(run.duels.length, roster.length, 'Every Tactical Bot appears once, including the mirror.');
assert.notDeepEqual(run.duels.map(duel => duel.bot), new MortalKombatRun(human, roster, () => 0.99).duels.map(duel => duel.bot));
assert.equal(new Set(run.duels.slice(0, 3).map(duel => duel.arena)).size, 3);
assert.deepEqual(run.duels.map(duel => duel.final), roster.map((_, index) => index === roster.length - 1));

function step(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.error}`);
  return result.state;
}

for (const [index, duel] of run.duels.entries()) {
  const state = createMortalKombatDuel(duel);
  assert.equal(arenaForState(state).id, duel.arena);
  assert.equal(state.players.P1.character, human);
  assert.equal(state.players.P2.character, duel.bot);
  assert.equal(state.players.P1.mortalKombatChampion, undefined);
  assert.equal(state.players.P2.mortalKombatChampion, duel.final ? true : undefined);
  assert.equal(run.next, duel);
  assert.equal(run.record(duel, state), false, 'The ladder only advances on completed duels.');
  state.phase = 'finished'; state.winner = 'P1';
  assert.equal(run.record(duel, state), true);
  assert.equal(run.record(duel, state), false, 'Re-rendering results cannot advance twice.');
  assert.equal(run.wins, index + 1);
}
assert.equal(run.next, null);
const loss = new MortalKombatRun(human, roster);
const first = loss.next!;
const drawn = createMortalKombatDuel(first);
drawn.phase = 'finished'; drawn.winner = null;
assert.equal(loss.record(first, drawn), true);
assert.equal(loss.wins, 0);
assert.deepEqual(loss.next, first, 'A draw retries the same bot and arena.');
assert.notEqual(loss.next, first, 'A replay gets a new duel identity.');
assert.equal(loss.record(first, drawn), false);
drawn.winner = 'P2';
assert.equal(loss.record(loss.next!, drawn), true);
assert.equal(loss.next, null);

const team = new BotChallenge(crypto.randomUUID(), 'Test', ['merylin', 'orkk'], Date.now());
const teamDuel = createChallengeDuel(team.next!);
assert.equal(teamDuel.players.P2.mortalKombatChampion, undefined);
assert.deepEqual(teamDuel.players.P2.challengeCards, { totals: {} });

const profile = (id: HotseatCharacterId) => ({ name: id, portrait: '/' + id + '.webp' });
const end = run.duels.at(-1)!;
const nextScreen = mortalKombatLadderMarkup(run, end, end.index - 1, profile, 'The Trench');
assert.match(nextScreen, /ladder-player climbing/);
assert.match(nextScreen, /Final Champion/);
assert.ok(nextScreen.includes(`Duel ${roster.length} of ${roster.length}`));
assert.match(nextScreen, /merylin\.webp/);
assert.doesNotMatch(mortalKombatLadderMarkup(run, end, end.index, profile, 'The Trench'), /ladder-player climbing/);
const mainSource = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const formatMenu = mainSource.slice(mainSource.indexOf('function showFormatSelect('), mainSource.indexOf('type OnlineCharacter'));
assert.match(formatMenu, /id="openBotChallenge"[^]*id="openMortalKombat"/);
assert.doesNotMatch(arenaSelectMarkup('hotseat'), /id="openMortalKombat"/);
assert.doesNotMatch(arenaSelectMarkup('online'), /id="openMortalKombat"/);

function combat(bot: HotseatCharacterId, stack = false, final = true): GameState {
  const state = createMortalKombatDuel({ index: final ? 4 : 0, final, human: 'shinobi', bot, arena: 'nagrand' });
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  Object.assign(state.players.P1, { position: { x: 3, y: 3 }, actionsRemaining: 2, hand: [{ instanceId: 'hit', cardId: 'attack-3' }] });
  Object.assign(state.players.P2, { position: { x: 4, y: 3 }, actionsRemaining: 2, hand: [{ instanceId: 'block', cardId: 'defend-1' }] });
  return state;
}
const attack: GameCommand = { type: 'attack', playerId: 'P1', cardInstanceId: 'hit', targetId: 'P2' };
const defend: GameCommand = { type: 'defend', playerId: 'P2', cardInstanceId: 'block' };
for (const stack of [false, true]) {
  for (const final of [false, true]) {
    const source = combat('magician', stack, final);
    const defending = step(source, attack);
    assert.equal(defending.pendingAttack?.attackValue, 3, 'The human does not get the status.');
    const passed = step(defending, { type: 'pass-defense', playerId: 'P2' });
    assert.equal(passed.combatReveal?.defendTotal, 0, 'The status requires a played Defend Card.');
    const result = step(defending, defend);
    assert.equal(result.combatReveal?.defendBase, 1);
    assert.equal(result.combatReveal?.defendTotal, final ? 2 : 1);
    assert.equal(result.combatReveal?.combatDamage, final ? 1 : 2);
    assert.equal(result.combatReveal?.defendModifiers?.filter(bonus => bonus.source === FINAL_CHAMPION_STATUS).length, final ? 1 : 0);

    source.activePlayerId = 'P2';
    source.players.P2.hand = [{ instanceId: 'bot-hit', cardId: 'attack-2' }];
    const botAttack = step(source, { type: 'attack', playerId: 'P2', cardInstanceId: 'bot-hit', targetId: 'P1' });
    assert.equal(botAttack.pendingAttack?.attackValue, final ? 3 : 2);
    assert.equal(botAttack.pendingAttack?.attackModifiers?.filter(bonus => bonus.source === FINAL_CHAMPION_STATUS).length, final ? 1 : 0);
  }
}
const shield = combat('orkk', true);
shield.players.P2.shieldEquipped = true;
shield.players.P2.hand = [{ instanceId: 'block', cardId: 'mana-baryer' }];
shield.players.P1.hand.push({ instanceId: 'banner', cardId: 'banner' });
let shieldResult = step(step(shield, attack), defend);
assert.equal(shieldResult.phase, 'choosing-combat-stack');
assert.equal(shieldResult.combatReveal?.defendTotal, 6, 'The shielded preview adds the status only once.');
shieldResult = step(shieldResult, { type: 'combat-stack-choice', playerId: 'P1', cardInstanceId: null });
assert.equal(shieldResult.combatReveal?.defendTotal, 6);

const objects = combat('shinobi');
objects.activePlayerId = 'P2';
objects.players.P2.hand = [{ instanceId: 'bot-hit', cardId: 'attack-2' }];
objects.objects = [{ id: 'crate', kind: 'wooden-box', name: 'Crate', position: { x: 5, y: 3 }, hp: 3, maxHp: 3 }];
const objectHit = step(objects, { type: 'attack', playerId: 'P2', cardInstanceId: 'bot-hit', targetId: 'crate', targetKind: 'object' });
assert.ok(!objectHit.objects.some(object => object.id === 'crate'));

const lethal = combat('merylin');
lethal.players.P1.hp = 6;
lethal.players.P2.hp = 3;
lethal.players.P2.merylinSummonActive = true;
lethal.players.P2.freeMoveUsed = true;
lethal.players.P2.perkUsed = true;
lethal.players.P2.hand = [{ instanceId: 'finisher', cardId: 'frostmourne' }];
lethal.players.P1.hand = [];
lethal.activePlayerId = 'P2';
const pick = chooseNagrandCommand(observeMerylinMatch(lethal))?.command;
assert.ok(pick?.type === 'attack' && pick.cardInstanceId === 'finisher');
const won = step(step(lethal, pick), { type: 'pass-defense', playerId: 'P1' });
assert.equal(won.winner, 'P2', 'The final bot can plan a lethal hit enabled by the status.');

console.log('Mortal Kombat checks passed: shuffled roster, arena rotation, repeat-safe progression, draws, losses, ladder markup, and final-bot combat.');
