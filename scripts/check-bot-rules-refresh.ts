import assert from 'node:assert/strict';
import { STARTING_DECKS, cellLabel, createHotseatTestState, simulateGameCommand, type CardTypeId, type GameCommand, type GameState,
  type HotseatCharacterId } from '../shared/game.ts';
import { chooseNagrandCommand, DUEL_BOT_CHARACTERS } from '../src/nagrand-bot.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';

const card = (cardId: CardTypeId, instanceId = cardId as string) => ({ cardId, instanceId });

function setup(bot: HotseatCharacterId, rival: HotseatCharacterId = 'shinobi') {
  const state = createHotseatTestState(true, rival, 2, bot);
  Object.assign(state, { phase: 'active', activePlayerId: 'P2', objects: [], elevations: {} });
  Object.assign(state.players.P1, { position: { x: 3, y: 3 }, hand: [], deck: [], discard: [], spellEcho: [null, null, null] });
  Object.assign(state.players.P2, { position: { x: 5, y: 3 }, hand: [], deck: [], discard: [], spellEcho: [null, null, null],
    actionsRemaining: 2, freeMoveUsed: true, movementRemaining: 0 });
  return state;
}

function choose(state: GameState, type: GameCommand['type']) {
  const snapshot = JSON.stringify(state);
  const result = chooseNagrandCommand(observeMerylinMatch(state));
  assert.ok(result, state.phase);
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.command.type, type, result.explanation);
  return result.command;
}

function step(state: GameState, command: GameCommand) {
  const result = simulateGameCommand(state, command);
  assert.ok(result.ok, result.ok ? '' : result.error);
  return result.state;
}

const focusMatchups = [
  ['shinobi', 'shinobi', 'not-a-shinobi'],
  ['shinobi', 'fyrebanks', 'not-a-shinobi'],
  ['shinobi', 'wreckna', 'not-a-shinobi'],
  ['shinobi', 'orkk', 'cut-them-legs'],
  ['orkk', 'merylin', 'mana-baryer'],
  ['orkk', 'orkk', 'knee-blast'],
  ['merylin', 'orkk', 'yamato'],
  ['merylin', 'merylin', 'frostmourne'],
  ['magician', 'orkk', 'mana-barrage'],
  ['magician', 'john-christ', 'grimoire-cleanse'],
  ['john-christ', 'magician', 'blessed-might'],
  ['john-christ', 'john-christ', 'enforce'],
] as const;
for (const [bot, rival, expected] of focusMatchups) {
  const startingDeck = STARTING_DECKS[rival];
  // The same matchup applies regardless of the opposing deck's hidden Focus.
  for (const rivalCard of [startingDeck.attackFocus[0], startingDeck.defendFocus[0]]) {
    const start = createHotseatTestState(false, rival, 2, bot);
    const opening = step(start, { type: 'choose-focus-card', playerId: 'P1', cardId: rivalCard });
    const choice = choose(opening, 'choose-focus-card');
    assert.equal(choice.cardId, expected, bot + ' opening Focus against ' + rival);
    const ready = step(opening, choice);
    assert.equal(ready.players.P2.knownTopCardId, expected);
  }
}

for (const bot of DUEL_BOT_CHARACTERS) {
  const state = setup(bot);
  state.players.P1.hp = 2;
  state.players.P2.hand = [card('fireball'), card('defend-1')];
  const aimed = step(state, choose(state, 'play-perk'));
  const fired = step(aimed, choose(aimed, 'fireball-target'));
  assert.equal(fired.winner, 'P2', bot + ' recognizes an Action Reward that can finish the duel.');

  state.players.P1.position = { x: 1, y: 3 };
  const decision = chooseNagrandCommand(observeMerylinMatch(state))?.command;
  assert.ok(decision && decision.type !== 'play-perk', bot + ' holds Fireball when the opponent is out of range.');
  const stale = step(state, { type: 'play-perk', playerId: 'P2', cardInstanceId: 'fireball', destination: 'direct' });
  assert.ok(step(stale, choose(stale, 'cancel-targeting')).players.P2.hand.some(held => held.cardId === 'fireball'));
}

for (const bot of DUEL_BOT_CHARACTERS) {
  const arena = setup(bot, 'spectre');
  Object.assign(arena.players.P1, { hp: 1, position: { x: 1, y: 7 } });
  arena.objects.push({ id: 'replica', kind: 'spectre-replica', ownerId: 'P1', name: 'Replica', hp: 999, maxHp: 999, position: { x: 5, y: 2 } });
  arena.players.P2.hand = [card('attack-3')];
  arena.players.P2.merylinSummonActive = true;
  const shot = step(arena, choose(arena, 'spectre-attack'));
  assert.equal(shot.pendingAttack?.defenderReplicaId, 'replica');
  assert.equal(shot.pendingAttack?.defenderId, 'P1');
  assert.equal(step(shot, { type: 'pass-defense', playerId: 'P1' }).players.P1.hp, 0);
  if (bot === 'merylin') {
    arena.players.P2.merylinSummonActive = false;
    assert.notEqual(chooseNagrandCommand(observeMerylinMatch(arena))?.command.type, 'spectre-attack', 'A Replica requires Summon too.');
  }
}

let kamelot = setup('merylin');
kamelot.players.P1.position = { x: 8, y: 7 };
Object.assign(kamelot.players.P2, { position: { x: 4, y: 0 }, hp: 3, actionsRemaining: 1,
  hand: [card('burning', 'fire-one'), card('burning', 'fire-two'), card('headache'), card('redirect')],
  spellEcho: [null, null, card('kamelot-stance')], discard: [card('excalibur'), card('defend-1')] });
kamelot = step(kamelot, choose(kamelot, 'use-echo-perk'));
kamelot = step(kamelot, choose(kamelot, 'kamelot-remove'));
kamelot = step(kamelot, choose(kamelot, 'kamelot-remove'));
assert.ok(!kamelot.players.P2.hand.some(held => held.cardId === 'burning'));
assert.ok(kamelot.players.P2.merylinSummonActive);

let recovery = setup('merylin');
recovery.players.P1.hp = 2;
Object.assign(recovery.players.P2, { hand: [card('decisive-block')], spellEcho: [null, null, card('spellsinger-stance')],
  discard: [card('excalibur'), card('headache')] });
recovery = step(recovery, choose(recovery, 'use-echo-perk'));
recovery = step(recovery, choose(recovery, 'spellsinger-discard'));
assert.ok(recovery.players.P2.merylinSummonActive);
const finisher = choose(recovery, 'attack');
assert.ok(finisher.type === 'attack' && finisher.cardInstanceId === 'excalibur' && finisher.targetId === 'P1');

let shield = setup('john-christ', 'magician');
Object.assign(shield.players.P1, { hp: 2, manaShieldAbsorption: 3 });
Object.assign(shield.players.P2, { hand: [card('blessed-might'), card('blessed-block'), card('mind-blast', 'spare-mind-blast')],
  spellEcho: [null, card('mind-blast'), null] });
const blast = choose(shield, 'use-echo-perk');
assert.ok(blast.type === 'use-echo-perk' && blast.position === 2);
shield = step(shield, blast);
shield = step(shield, choose(shield, 'arcane-missle-target'));
assert.equal(shield.players.P1.hp, 2);
assert.equal(shield.players.P1.manaShieldAbsorption, 0, 'One point breaks the three-Mana Shield.');
shield = step(shield, choose(shield, 'attack'));
shield = step(shield, { type: 'pass-defense', playerId: 'P1' });
assert.equal(shield.players.P1.hp, 0);

let tomb = setup('orkk', 'wreckna');
Object.assign(tomb.players.P1, { hp: 1, position: { x: 4, y: 3 }, wrecknaInsideTombId: 'occupied',
  hand: [{ ...card('immortality'), revealedToOpponent: true }] });
tomb.objects = [{ id: 'occupied', name: 'Tomb', kind: 'tomb', ownerId: 'P1', hp: 3, maxHp: 3, heavy: true, position: { x: 4, y: 3 } }];
Object.assign(tomb.players.P2, { rageStacks: 4, hand: [card('knee-blast'), card('fistbolt'), card('double')] });
tomb = step(tomb, choose(tomb, 'attack'));
assert.equal(tomb.pendingAttack?.defenderTombId, 'occupied');
tomb = step(tomb, { type: 'pass-defense', playerId: 'P1' });
tomb = step(tomb, { type: 'ack-combat', playerId: 'P1' });
tomb = step(tomb, choose(tomb, 'ack-combat'));
assert.ok(!tomb.objects.some(object => object.id === 'occupied'));
assert.equal(tomb.players.P1.hp, 1);
assert.equal(tomb.players.P2.rageStacks, 4);
assert.equal(step(tomb, choose(tomb, 'attack')).pendingAttack?.defenderId, 'P1');

const lens = setup('john-christ', 'fyrebanks');
lens.activePlayerId = 'P1';
Object.assign(lens.players.P1, { position: { x: 1, y: 3 }, pyroCharges: 2, pyroChargesGainedThisTurn: 2 });
Object.assign(lens.players.P2, { position: { x: 5, y: 3 }, hp: 7, hand: ['thorns', 'feed-the-spirit', 'resurrection'].map(id => card(id as CardTypeId)) });
lens.objects = [2, 4].map(x => ({ id: 'lens-' + x, name: 'Lens', kind: 'lens', ownerId: 'P1', position: { x, y: 3 }, hp: 1, maxHp: 1 }));
for (const cardId of ['immolate-improved', 'arch-beam'] as const) {
  lens.players.P1.hand = [card(cardId)];
  let attack = step(lens, { type: 'attack', playerId: 'P1', cardInstanceId: cardId, targetId: 'P2' });
  assert.equal(attack.pendingAttack?.fyrePoints, 3);
  assert.ok(attack.pendingAttack?.lensAttack?.entry, 'Both lenses are needed to reach John.');
  const defense = choose(attack, 'defend');
  assert.ok(defense.type === 'defend' && defense.cardInstanceId === 'resurrection',
    'A public two-Lens lane warrants the same escape for either hidden Card.');
  attack = step(attack, defense);
  attack = step(attack, { type: 'ack-combat', playerId: 'P1' });
  attack = step(attack, choose(attack, 'ack-combat'));
  assert.equal(attack.players.P2.hp, 7);
  assert.notEqual(cellLabel(attack.players.P2.position), 'E4');
}

for (const bot of DUEL_BOT_CHARACTERS) {
  const state = setup(bot);
  state.elevations.D4 = 1;
  Object.assign(state.players.P1, { hp: 16 });
  Object.assign(state.players.P2, { position: { x: 4, y: 3 }, hp: 10, actionsRemaining: 1, perkUsed: true,
    merylinSummonActive: bot === 'merylin', hand: [card('attack-2'), card('defend-1'), card('headache')] });
  const rival = state.players.P1;
  rival.hand = [card('headache', 'rival-headache-1'), card('headache', 'rival-headache-2')];
  const attack = choose(state, 'attack');
  assert.ok(attack.type === 'attack' && attack.targetId === 'P1', bot + ' attacks a rival holding two Headaches.');

  rival.hand = [{ ...card('hello-there'), revealedToOpponent: true }, { ...card('force-pull'), revealedToPlayerIds: ['P2'] }];
  assert.deepEqual(choose(state, 'attack'), attack, bot + ' treats revealed Attacks and Perks as non-defenses.');

  rival.hand = [{ ...card('defend-1', 'rival-defense'), revealedToPlayerIds: ['P2'] }];
  assert.deepEqual(choose(state, 'attack'), attack, bot + ' can still attack through a weak revealed defense.');
  rival.hand.push(card('mythril-helmet'));
  choose(state, 'remove-status');

  const strong = card('not-a-shinobi', 'rival-defense');
  rival.hand = [{ ...strong, revealedToPlayerIds: ['P2'] }, card('hello-there', 'unknown-rival-card')];
  choose(state, 'remove-status');

  rival.hand = [{ ...strong, revealedToPlayerIds: ['P3'] }];
  const privateDefense = observeMerylinMatch(state);
  const privateDecision = chooseNagrandCommand(privateDefense);
  rival.hand = [card('hello-there', strong.instanceId)];
  assert.deepEqual(observeMerylinMatch(state), privateDefense);
  assert.deepEqual(chooseNagrandCommand(observeMerylinMatch(state)), privateDecision, bot + ' cannot see a private defense.');
}

function acknowledgeCombat(state: GameState) {
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  return step(state, { type: 'ack-combat', playerId: 'P2' });
}
const frost = setup('merylin');
Object.assign(frost.players.P1, { position: { x: 4, y: 3 }, hp: 8 });
Object.assign(frost.players.P2, { hp: 3, merylinSummonActive: true, freeMoveUsed: false, hand: [card('frostmourne')] });
const frostAttack = { type: 'attack', playerId: 'P2', cardInstanceId: 'frostmourne', targetId: 'P1' } as const;
let offer = step(frost, frostAttack);
offer = acknowledgeCombat(step(offer, { type: 'pass-defense', playerId: 'P1' }));
assert.equal(offer.phase, 'choosing-frostmourne');
const noDraw = structuredClone(offer);
noDraw.players.P2.freeMoveUsed = true;
assert.deepEqual(choose(noDraw, 'frostmourne-decision'), { type: 'frostmourne-decision', playerId: 'P2', use: false });
const sacrifice = choose(offer, 'frostmourne-decision');
assert.deepEqual(sacrifice, { type: 'frostmourne-decision', playerId: 'P2', use: true });
const redraw = step(step(offer, sacrifice), { type: 'free-move', playerId: 'P2' });
assert.equal(redraw.players.P2.hand.at(-1)?.cardId, 'frostmourne');
assert.equal(step(step(redraw, frostAttack), { type: 'pass-defense', playerId: 'P1' }).combatReveal?.attackCardId, 'frostmourne');

let blink = setup('magician', 'orkk');
blink.activePlayerId = 'P1';
Object.assign(blink.players.P1, { position: { x: 4, y: 3 }, rageStacks: 5, hand: [card('fistbolt')] });
Object.assign(blink.players.P2, { hp: 2, manaPoints: 2, blinkRangeBoosted: true, hand: [card('blink')] });
blink = step(blink, { type: 'attack', playerId: 'P1', cardInstanceId: 'fistbolt', targetId: 'P2' });
blink = step(blink, choose(blink, 'defend'));
assert.equal(blink.phase, 'choosing-blink-teleport');
assert.equal(blink.players.P2.manaPoints, 1, 'Blink spends exactly one Mana.');
blink = acknowledgeCombat(step(blink, choose(blink, 'blink-teleport')));
assert.equal(blink.players.P2.hp, 2);
assert.equal(blink.players.P2.manaPoints, 1);

console.log('Bot rules audit checks passed: matchup-specific starting Focus, public hand information, arena tactics, tactical Frostmourne redraw, and paid Blink.');
