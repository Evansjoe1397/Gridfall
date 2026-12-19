import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { FYREBANKS_DASH_STEP_MS, FYREBANKS_SHOVED_MS, FYREBANKS_SHOVED_WINDUP_MS, fyrebanksLandingMovementElapsed, fyrebanksShovedDelay } from '../shared/fyrebanks-dash.ts';
import { applyCommand, cardDefinition, createHotseatTestState, effectiveMoveRange, isBurningCard, isBurningSquare, isFyrebanksPiloting, modifySquare, movementCost, summonLens, type GameCommand, type GameState } from '../shared/game.ts';

const cell = (x: number, y = 1) => ({ x, y });
function setup(): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'shinobi');
  Object.assign(state, { phase: 'active', objects: [], elevations: {}, simultaneousCombatStack: true });
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null]; }
  state.players.P1.position = cell(2); state.players.P2.position = cell(7, 5);
  state.players.P1.hp = 10; state.players.P2.hp = 30; state.players.P2.maxHp = 30;
  state.players.P1.hand = [{ instanceId: 'perk', cardId: 'fyrestarter' }, { instanceId: 'attack', cardId: 'attack-2' }, { instanceId: 'cost', cardId: 'defend-1' }];
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command); assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
function use(state: GameState, level: 1 | 2 | 3): GameState {
  if (level === 1) return step(state, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'perk', destination: 'direct' });
  state.players.P1.hand = state.players.P1.hand.filter((card) => card.instanceId !== 'perk');
  state.players.P1.spellEcho[level - 1] = { instanceId: 'perk', cardId: 'fyrestarter' };
  return step(state, { type: 'use-echo-perk', playerId: 'P1', position: level });
}
const choose = (state: GameState, use: boolean) => step(state, { type: 'fyrestarter-dash', playerId: 'P1', use });
const move = (state: GameState, x: number, y = 1) => step(state, { type: 'move', playerId: 'P1', to: cell(x, y) });
const ignite = (state: GameState, x = 2, y = 2) => assert.ok(modifySquare(state, cell(x, y), 'patch-of-flames'));
const burning = (state: GameState, count = 1) => { for (let i = 0; i < count; i++) state.players.P1.hand.push({ instanceId: `burn-${i}`, cardId: 'burning' }); };
const fireCount = (state: GameState) => Object.values(state.squareModifications ?? {}).filter((mods) => mods.includes('patch-of-flames')).length;
const def = cardDefinition({ instanceId: '', cardId: 'fyrestarter' });
assert.equal(def.kind, 'perk'); assert.equal(def.levelEffects?.length, 3);
for (const player of Object.values(createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks').players)) assert.equal([...player.hand, ...player.deck].some((card) => card.cardId === 'fyrestarter'), false, 'fyrestarter is outside the base starting pool.');

for (const level of [1, 2, 3] as const) {
  let state = setup(); ignite(state); state = use(state, level);
  assert.equal(state.phase, 'choosing-fyrestarter-dash'); assert.equal(state.players.P1.pyroCharges, 1);
  assert.equal(state.players.P1.hp, 11); assert.equal(state.players.P1.actionsRemaining, 1);
  assert.equal(state.players.P1.freeMoveUsed, false, 'No unsolicited Free Move/draw is needed to use this Perk.');
  assert.equal(state.players.P1.fyrestarterBurningProtection ?? false, level >= 2);
  assert.equal(applyCommand(state, { type: 'fyrestarter-dash', playerId: 'P2', use: true }).ok, false);
  state = choose(state, false); assert.equal(state.phase, 'active'); assert.equal(state.players.P1.fyrestarter, undefined);
  assert.equal(state.players.P1.pyroCharges, 1); assert.ok(state.players.P1.hand.some(isBurningCard), 'Declining keeps absorption without paying Dash.');

  state = setup(); ignite(state); state = choose(use(state, level), true);
  assert.equal(state.phase, 'active'); assert.equal(state.activePlayerId, 'P1');
  assert.equal(state.players.P1.hp, 11, 'The gained Charge resists one absorbed Burning.');
  assert.equal(state.players.P1.movementRemaining, 3, 'Normal Dash MOV + 1 Burning bonus; Charge is not spent.');
  assert.equal(state.players.P1.pyroCharges, 1); assert.equal(state.players.P1.fyrestarter?.ignorePenalties, true);
  assert.ok(!state.players.P1.discard.some((card) => card.cardId === 'burning'));
  assert.ok(state.players.P1.removedDeck?.some((card) => card.cardId === 'burning'));
  state = move(state, 5); assert.equal(state.activePlayerId, 'P1'); assert.equal(state.phase, 'finishing-fyrebanks-dash');
  assert.equal(state.fyrebanksShovedDelayMs, 2 * FYREBANKS_DASH_STEP_MS);
  assert.equal(state.players.P1.movementRemaining, 0); assert.equal(state.players.P1.fyrestarter, undefined);
  assert.equal(state.players.P1.visualMovement?.fyrebanksDash, true);
  assert.equal(fireCount(state), level === 3 ? 3 : 0);
  state = step(state, { type: 'finish-fyrebanks-dash', playerId: 'P1' });
  assert.equal(state.activePlayerId, 'P2');
}

// Manual Card payment, cancellation, no free Dash/bonus and unchanged normal finishing Dash.
let state = use(setup(), 1); state = choose(state, true); assert.equal(state.phase, 'choosing-dash-discard');
assert.equal(applyCommand(state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'missing' }).ok, false);
state = step(state, { type: 'cancel-dash', playerId: 'P1' }); assert.equal(state.phase, 'active'); assert.equal(state.players.P1.fyrestarter, undefined);
state = choose(use(setup(), 1), true); state = step(state, { type: 'discard-card', playerId: 'P1', cardInstanceId: 'cost' });
assert.equal(state.players.P1.movementRemaining, 2); assert.equal(state.players.P1.fyrestarter?.ignorePenalties, undefined);
let earlyEnd = step(state, { type: 'end-turn', playerId: 'P1' });
assert.equal(earlyEnd.phase, 'finishing-fyrebanks-dash'); assert.equal(earlyEnd.fyrebanksShovedDelayMs, 0);
assert.equal(applyCommand(earlyEnd, { type: 'end-turn', playerId: 'P1' }).ok, false);
assert.equal(applyCommand(earlyEnd, { type: 'finish-fyrebanks-dash', playerId: 'P2' }).ok, false);
earlyEnd = step(earlyEnd, { type: 'finish-fyrebanks-dash', playerId: 'P1' });
assert.equal(earlyEnd.activePlayerId, 'P2');
state = step(state, { type: 'cancel-dash', playerId: 'P1' }); assert.equal(state.players.P1.movementRemaining, 0); assert.ok(state.players.P1.hand.some((card) => card.instanceId === 'cost'));
state = setup(); state.players.P1.hand = [{ instanceId: 'perk', cardId: 'fyrestarter' }]; state = use(state, 1);
assert.equal(applyCommand(state, { type: 'fyrestarter-dash', playerId: 'P1', use: true }).ok, false); state = choose(state, false);

// Ordinary Dash is spent for the turn once Fyrestarter Dash is used.
const ordinaryDash = { type: 'dash', playerId: 'P1' } as const;
state = setup(); state.players.P1.freeMoveUsed = true;
const offer = use(state, 1);
assert.ok(applyCommand(choose(offer, false), ordinaryDash).ok, 'Skipping Fyrestarter Dash keeps ordinary Dash available.');
state = step(choose(offer, true), { type: 'discard-card', playerId: 'P1', cardInstanceId: 'cost' });
assert.equal(applyCommand(state, ordinaryDash).ok, false, 'Ordinary Dash cannot interrupt Fyrestarter Dash.');
const refunded = step(state, { type: 'cancel-dash', playerId: 'P1' });
assert.ok(applyCommand(refunded, ordinaryDash).ok, 'Refunding the cost before moving keeps ordinary Dash available.');
state = choose(move(state, 3), false);
assert.equal(state.players.P1.fyrestarterDashUsedThisTurn, true);
assert.equal(applyCommand(state, ordinaryDash).ok, false, 'Ending Fyrestarter Dash early still spends ordinary Dash.');
state = step(state, { type: 'end-turn', playerId: 'P1' });
state = step(state, { type: 'end-turn', playerId: 'P2' });
assert.equal(state.activePlayerId, 'P1');
assert.equal(state.players.P1.fyrestarterDashUsedThisTurn, undefined);
state.players.P1.freeMoveUsed = true;
assert.ok(applyCommand(state, ordinaryDash).ok, 'Ordinary Dash is available again next turn.');

// This Perk always waits for explicit consent and gives manual route control,
// including zero/missing Charges and a blocked Trait. Bonus MOV keeps its gate.
for (const level of [1, 2, 3] as const) for (const charges of [undefined, 0, 1, 2]) for (const blocked of [false, true]) {
  state = setup(); burning(state); state.players.P1.pyroCharges = charges; state.players.P1.traitBlocked = blocked;
  state = use(state, level);
  assert.equal(state.phase, 'choosing-fyrestarter-dash'); assert.deepEqual(state.players.P1.position, cell(2));
  assert.equal(state.players.P1.movementRemaining, 0); assert.equal(state.players.P1.hp, 10);
  assert.ok(state.players.P1.hand.some(card => card.cardId === 'burning'), 'Using the Perk alone never pays or begins Dash.');
  const skipped = choose(state, false);
  assert.equal(skipped.phase, 'active'); assert.equal(skipped.players.P1.fyrestarter, undefined);
  assert.deepEqual(skipped.players.P1.position, cell(2)); assert.equal(skipped.players.P1.hp, 10);
  assert.ok(skipped.players.P1.hand.some(card => card.cardId === 'burning'));
  state = choose(state, true);
  const movement = !blocked && (charges ?? 0) > 0 ? 3 : 2;
  assert.equal(state.phase, 'active'); assert.equal(state.activePlayerId, 'P1');
  assert.equal(state.players.P1.fyrestarter?.stage, 'active'); assert.deepEqual(state.players.P1.position, cell(2), 'No automatic random movement after accepting Dash.');
  assert.equal(state.players.P1.movementRemaining, movement); assert.equal(state.players.P1.pyroCharges, charges);
  assert.equal(state.players.P1.hp, level >= 2 || !blocked && (charges ?? 0) > 0 ? 10 : 9);
  assert.ok(state.players.P1.removedDeck?.some(card => card.cardId === 'burning'));
  state = move(state, 3); assert.deepEqual(state.players.P1.position, cell(3)); assert.equal(state.activePlayerId, 'P1');
  state = step(state, { type: 'cancel-movement', playerId: 'P1' });
  assert.deepEqual(state.players.P1.position, cell(2)); assert.equal(state.players.P1.movementRemaining, movement);
  assert.ok(!state.players.P1.hand.some(card => card.cardId === 'burning'), 'Movement undo never refunds Burning payment.');
}

// Absorption can trigger a discharge and leave zero Charges before the offer.
state = setup(); state.players.P1.pyroCharges = 2; ignite(state); state = use(state, 1);
assert.equal(state.players.P1.pyroCharges, 0); assert.equal(state.phase, 'choosing-fyrestarter-dash');
assert.deepEqual(state.players.P1.position, cell(2)); state = choose(state, true);
assert.equal(state.players.P1.fyrestarter?.stage, 'active'); assert.equal(state.players.P1.movementRemaining, 2);
state = move(state, 4); assert.deepEqual(state.players.P1.position, cell(4)); assert.equal(state.activePlayerId, 'P1');

// Burning payment ignores stat penalties, Panic and water MOV surcharge only for this Dash.
state = setup(); ignite(state); state.players.P1.hexMovementPenalty = 3; state.players.P1.spiritSiphonedMovement = 2;
state.players.P1.hand.push({ instanceId: 'pin', cardId: 'pinned' }); state.players.P1.pinnedStacks = 1;
state.players.P1.discard.push({ instanceId: 'boom', cardId: 'boomerang' });
assert.equal(effectiveMoveRange(state.players.P1), 0);
state = use(state, 1); state.players.P1.hand.push({ instanceId: 'panic', cardId: 'panic' }); state = choose(state, true);
assert.equal(effectiveMoveRange(state.players.P1), 2); assert.equal(state.players.P1.movementRemaining, 3);
assert.equal(movementCost(state, state.players.P1, [cell(3, 2)]), 1, 'Water surcharge is ignored.');
state = move(state, 3, 2); assert.equal(state.players.P1.movementRemaining, 2);
state = choose(state, false); assert.equal(effectiveMoveRange(state.players.P1), 0);
assert.equal(state.players.P1.pinnedStacks, 1, 'Penalty immunity does not Remove statuses.');
assert.equal(applyCommand(state, { type: 'move', playerId: 'P1', to: cell(4, 2) }).ok, false, 'Panic resumes after Dash.');

// Saved MOV survives, leftover Dash MOV does not; attacking ends immunity before combat.
state = setup(); state.players.P1.movementRemaining = 2; ignite(state); state = choose(use(state, 1), true);
assert.equal(state.players.P1.movementRemaining, 5, '2 unspent MOV + 2 from Dash + 1 from absorbed Burning.');
assert.ok(state.log.some(line => line.includes('2 unspent + 2 for Dash = 4')));
assert.ok(state.log.some(line => line.includes('4 before the bonus + 1 for Burning = 5')));
state = move(state, 3); state.players.P2.position = cell(4);
state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
assert.equal(state.phase, 'defending'); assert.equal(state.players.P1.fyrestarter, undefined); assert.equal(state.players.P1.movementRemaining, 2);
state = setup(); ignite(state); state = choose(use(state, 1), true);
state = step(state, { type: 'free-move', playerId: 'P1' }); assert.equal(state.players.P1.fyrestarter, undefined); assert.equal(state.players.P1.movementRemaining, 2);
assert.equal(applyCommand(state, ordinaryDash).ok, false, 'Free Move cannot unlock ordinary Dash after interrupting Fyrestarter Dash.');

// Invalid Actions and cancelled Lens targeting preserve the active Dash exactly.
state = setup(); ignite(state); state = choose(use(state, 1), true);
const invalid = applyCommand(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'missing', targetId: 'P2' });
assert.equal(invalid.ok, false); assert.deepEqual(invalid.state, state);
assert.ok(summonLens(state, 'P1', cell(3))); const beforeLens = JSON.stringify(state);
state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetKind: 'object', targetId: state.objects[0].id });
assert.equal(state.players.P1.fyrestarter, undefined); state = step(state, { type: 'cancel-targeting', playerId: 'P1' });
assert.equal(JSON.stringify(state), beforeLens);

// Level 3 cap, departure placement, action interruption and exact movement undo.
state = setup(); ignite(state); state.players.P1.moveRange = 5; state = choose(use(state, 3), true);
const before = JSON.stringify(state); state = move(state, 6);
assert.equal(fireCount(state), 3); assert.ok(isBurningSquare(state, cell(2))); assert.ok(!isBurningSquare(state, cell(6)), 'Trail is left behind, not under the destination.');
assert.equal(state.players.P1.fyrestarter?.patchesCreated, 3);
state = step(state, { type: 'cancel-movement', playerId: 'P1' });
assert.deepEqual(state.players.P1.position, JSON.parse(before).players.P1.position); assert.equal(fireCount(state), 0);
assert.equal(state.players.P1.fyrestarter?.patchesCreated, 0); state = move(state, 6); state = choose(state, false);
state.players.P1.movementRemaining = 1; state = move(state, 7); assert.equal(fireCount(state), 3, 'Trail stops when this Dash ends.');
state = setup(); state.players.P1.position = cell(3, 2); burning(state); state.players.P1.pyroCharges = 1;
state = choose(use(state, 3), true); state = move(state, 2, 2);
assert.equal(fireCount(state), 0); assert.equal(state.players.P1.fyrestarter?.patchesCreated, 0, 'Water blocks creation without spending a successful Patch slot.');
state = move(state, 2); assert.ok(isBurningSquare(state, cell(2, 2))); assert.equal(fireCount(state), 1);

// Immunity survives declining Dash and end-turn hand-limit choices, then expires.
state = setup(); burning(state); state = choose(use(state, 2), false); const hp = state.players.P1.hp;
state.players.P1.freeMoveUsed = true; state = step(state, { type: 'end-turn', playerId: 'P1' });
assert.equal(state.players.P1.hp, hp); assert.equal(state.players.P1.fyrestarterBurningProtection, undefined);
state.players.P2.freeMoveUsed = true; state = step(state, { type: 'end-turn', playerId: 'P2' });
state.players.P1.freeMoveUsed = true; state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.players.P1.hp, hp - 1);
state = setup(); burning(state); state = choose(use(state, 2), false);
for (let i = 0; i < 6; i++) state.players.P1.hand.push({ instanceId: `extra-${i}`, cardId: 'attack-2' });
state.players.P1.freeMoveUsed = true; state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.phase, 'choosing-end-discard');
assert.equal(state.players.P1.fyrestarterBurningProtection, true); assert.equal(state.players.P1.hp, 10);
while (state.players.P1.hand.length > 5) state = step(state, { type: 'discard-card', playerId: 'P1', cardInstanceId: state.players.P1.hand.find((card) => card.cardId === 'attack-2')!.instanceId });
state = step(state, { type: 'end-turn', playerId: 'P1' }); assert.equal(state.players.P1.hp, 10); assert.equal(state.players.P1.fyrestarterBurningProtection, undefined);

// Refusing and undoing the deterministic Perk restores Charge/heal/terrain and all choices.
state = setup(); ignite(state); state = use(state, 3); state = choose(state, false);
state = step(state, { type: 'undo-last-action', playerId: 'P1' }); assert.equal(state.players.P1.hp, 10); assert.equal(state.players.P1.pyroCharges ?? 0, 0);
assert.equal(state.players.P1.fyrestarterBurningProtection, undefined); assert.equal(fireCount(state), 1);
state = setup(); state.players.P1.traitBlocked = true; ignite(state); state = use(state, 3);
assert.equal(state.players.P1.pyroCharges ?? 0, 0); state = choose(state, false); assert.equal(state.players.P1.fyrestarterBurningProtection, true, 'Card effects remain enabled when absorption Trait is blocked.');
// Execute the real choice renderer with DOM fakes: rendering cannot consent to
// Dash, and each button submits only the explicit choice made by the player.
const mainSource = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('main.ts', mainSource, ts.ScriptTarget.Latest, true);
const renderer = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'renderFlurryModal');
assert.ok(renderer);
const callbacks = new Map<string, () => void>(), submitted: GameCommand[] = [];
const modal = { innerHTML: '', classList: { toggle() {} }, querySelector: (id: string) => ({ addEventListener: (_type: string, callback: () => void) => callbacks.set(id, callback) }) };
state = setup(); burning(state); state = use(state, 1);
const context: Record<string, any> = { gameState: state, manaBlastOfferDeferred: false, byId: () => modal, canLocalAct: () => true, cardDefinition, isBurningCard,
  dispatch: (command: GameCommand) => submitted.push(command) };
runInNewContext(ts.transpile(renderer.getText(parsed), { target: ts.ScriptTarget.ES2022 }), context);
context.renderFlurryModal(); assert.equal(submitted.length, 0);
callbacks.get('#fyrestarterSkip')!(); assert.deepEqual(JSON.parse(JSON.stringify(submitted.pop())), { type: 'fyrestarter-dash', playerId: 'P1', use: false });
callbacks.get('#fyrestarterDash')!(); assert.deepEqual(JSON.parse(JSON.stringify(submitted.pop())), { type: 'fyrestarter-dash', playerId: 'P1', use: true });
context.canLocalAct = () => false; callbacks.clear(); context.renderFlurryModal();
assert.equal(callbacks.size, 0); assert.equal(modal.innerHTML, '', 'Other seats cannot accept the offer.');

const updateDash = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'updateFyrebanksDash');
assert.ok(updateDash);
const samples: string[] = [];
const fire = { emit: () => samples.push('fire'), extinguish: () => samples.push('smoke'), stop() {} };
const presentation: { fire: typeof fire; landing?: { shovedAt: number; finished: boolean } } = { fire };
const actor = { userData: { fyrebanksAnimation: { updateDash: (_delta: number, elapsed?: number) => samples.push(elapsed === undefined ? 'pilot' : 'shoved') } } };
const playback = runInNewContext(ts.transpile(`${updateDash.getText(parsed)}\nupdateFyrebanksDash;`), {
  get gameState() { return state; },
  fyrebanksDashVisuals: new Map([['P1', presentation]]), isFyrebanksPiloting, FYREBANKS_SHOVED_MS,
}) as (id: string, group: typeof actor, time: number, delta: number) => boolean;
state = setup(); ignite(state); state = choose(use(state, 1), true);
assert.ok(playback('P1', actor, 0, .016), 'Pilot takes precedence immediately after payment.');
state = move(state, 3);
assert.ok(playback('P1', actor, 120, .016), 'A partial move keeps Pilot and fire active.');
state = move(state, 5);
const shovedAt = 360 + state.fyrebanksShovedDelayMs!;
presentation.landing = { shovedAt, finished: false };
assert.ok(playback('P1', actor, shovedAt - 1, .016), 'Pilot stays active before the final route segment.');
assert.ok(playback('P1', actor, shovedAt, .016), 'Shoved takes over on the penultimate square.');
assert.equal(playback('P1', actor, shovedAt + FYREBANKS_SHOVED_MS + 1, .016), false, 'Idle resumes at the end of landing.');
assert.deepEqual(samples, ['pilot', 'fire', 'pilot', 'fire', 'pilot', 'fire', 'shoved', 'fire', 'shoved', 'smoke']);
for (const squares of [1, 3]) {
  const approach = fyrebanksShovedDelay(squares);
  const finalStepStartsAt = approach + FYREBANKS_SHOVED_WINDUP_MS;
  assert.equal(fyrebanksLandingMovementElapsed(approach, squares), (squares - 1) * FYREBANKS_DASH_STEP_MS);
  assert.equal(fyrebanksLandingMovementElapsed(finalStepStartsAt, squares), approach, 'The last step waits on the penultimate square during the opening of Shoved.');
  assert.equal(fyrebanksLandingMovementElapsed(finalStepStartsAt + FYREBANKS_DASH_STEP_MS, squares), squares * FYREBANKS_DASH_STEP_MS);
}
console.log('Fyrestarter checks passed: explicit rules/UI opt-in, all levels/Charges/blocked-Trait manual routes, post-discharge control, costs/bonus gates, movement immunity, interruption, trail cap, protection/expiry, cancellation and undo.');
