import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { IdleAnimationHold } from '../src/idleAnimationHold.ts';
import { canAdvanceClip } from '../src/animation-playback.ts';
import { ArchmageAnimation } from '../src/archmageAnimation.ts';
import { LoganAnimation } from '../src/loganAnimation.ts';
import { MerylinAnimation } from '../src/merylinAnimation.ts';
import { FyrebanksAnimation, FYREBANKS_RELEASE_SECONDS, type FyrebanksCast } from '../src/fyrebanksAnimation.ts';
import { createWrecknaFigure, disposeWrecknaFigure, wrecknaFigure } from '../src/wrecknaModel.ts';
import { vesperMoves, createKazkaFigure, disposeKazkaFigure, kazkaFigure, kazkaGait, kazkaMovementDuration, KAZKA_RELEASE_SECONDS, KAZKA_STANCE_SPEED, type KazkaCast } from '../src/kazkaModel.ts';
import { tsuruFigure } from '../src/tsuruModel.ts';
import { FYREBANKS_SHOVED_MS } from '../shared/fyrebanks-dash.ts';
import { isFyrebanksPiloting } from '../shared/game.ts';
import * as johnClips from '../src/johnChristLocomotion.ts';
import * as spirit from '../src/johnChristSpirit.ts';
import { groundJohnBlessingClip } from '../src/johnChristGrounding.ts';
import * as attacks from '../src/obiWanAttackAnimation.ts';
import { fremenAttack } from '../src/fremenAnimation.ts';

const loader = new GLTFLoader();
installHeadlessTextures(loader);
async function model(name: string) {
  const bytes = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

// Run the board's actual dispatcher, animation functions and John rig binding
// without creating a DOM, a renderer, network sessions or a second game loop.
const ast = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const functions = ast.statements.filter(ts.isFunctionDeclaration);
const names = new Set([
  'updateSpectreAnimation', 'playSpectreAnimation', 'finishingBlowVisualsActive',
  'playCharacterClip', 'playOrkkAnimation', 'playOrkkOneShot', 'updateOrkkAnimation', 'syncCharacterIdleHold',
  'startObiWanAttack', 'restObiWan', 'popeFallsAsHimself', 'updateObiWanAnimation', 'finishObiWanPowerAnimation', 'startObiWanPowerAnimation',
  'obiWanPowerEffectFinished', 'applyWizardPowerVisualIntent', 'updateWizardAnimation', 'wizardPowerEffectFinished',
  'startJohnCastAnimation', 'updateJohnAnimation', 'advanceJohnAttack', 'johnAttackAnimationActive',
  'updateFyrebanksDash', 'fyrebanksDashPoseActive', 'rootAttachment',
  'playAvailableDeathAnimation', 'playOrkkDeathAnimation', 'updatePendingDeathAnimations', 'updateMatchEndPresentation',
]);
const selected = functions.filter(fn => names.has(fn.name!.text));
let dispatch: ts.ArrowFunction | undefined;
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'dummyGroups.forEach') {
    const callback = node.arguments[0];
    if (ts.isArrowFunction(callback) && callback.getText(ast).includes('updateSpectreShadowFootMist')) dispatch = callback;
  }
  ts.forEachChild(node, visit);
}
visit(ast);
assert.ok(dispatch);
const johnSetup = functions.find(fn => fn.name?.text === 'attachJohnModelImpl')!.body!.statements.find(ts.isTryStatement)!.tryBlock.statements;
const initIndex = (key: string) => johnSetup.findIndex(stmt => ts.isVariableStatement(stmt)
  && stmt.declarationList.declarations.some(decl => decl.name.getText(ast) === key));
const code = [
  ...selected.map(fn => fn.getText(ast)),
  ...ast.statements.filter(stmt => ts.isVariableStatement(stmt) && stmt.declarationList.declarations.some(decl =>
    ['ORKK_CHARACTER_ATTACK_IMPACT_FRAME', 'ORKK_CHARACTER_ATTACK_FPS'].includes(decl.name.getText(ast)))).map(stmt => stmt.getText(ast)),
  `function tick(time, deltaSeconds) { dummyGroups.forEach(${dispatch.getText(ast)}) }`,
  // Figures with a rig of their own are in check-pope-fremen.ts.
  `function bindJohn(asset, model, spirit) {
    const own = undefined;
    ${johnSetup.slice(initIndex('mixer'), initIndex('playerId')).map(stmt => stmt.getText(ast)).join('\n')}
    actions.Idle.play();
    return { actions, mixer, model, spirit, current: 'Idle' };
  }`,
].join('\n');
const compiled = ts.transpile(code, { target: ts.ScriptTarget.ES2022 });
function board(character: string) {
  const group = new THREE.Group();
  group.add(new THREE.Group());
  Object.assign(group.userData, { character, playerId: 'P1' });
  const state = { players: { P1: { hp: 10, spiritForm: false } }, phase: 'active', activePlayerId: 'P1' };
  const clock = { now: 100 };
  const waits = new Map();
  const beams: { playerId: string; wait: object }[] = [];
  const moves = new Map();
  const dashes = new Map();
  const death = { phase: 'effects', defeatedId: 'P1', reveals: 0 };
  const pending = new Set<string>();
  const recorded: string[] = [];
  const env = {
    THREE, ...johnClips, ...spirit, ...attacks, fremenAttack, LoganAnimation, startForceShow() {}, groundJohnBlessingClip, IdleAnimationHold, wrecknaFigure, kazkaFigure, tsuruFigure, canAdvanceClip,
    dummyGroups: new Map([['P1', group]]), gameState: state, performance: { now: () => clock.now },
    debugRecorder: { event(kind: string) { recorded.push(kind); } }, movementAnimations: moves, johnCastWaits: waits, johnBlessedBeams: beams, characterIdleHolds: new WeakMap(),
    matchEndPresentation: death, ensureMatchEndPresentation() {}, renderMatchResults() { death.reveals++; }, pendingDeathAnimationIds: pending,
    fyrebanksDashVisuals: dashes, FYREBANKS_SHOVED_MS, isFyrebanksPiloting, updateFyrebanksAnimation() {},
    damageNumbers: [], statEffectBubbles: [], stoicShellHealAnimations: [], manaConsumeAnimations: [], actionMovementAndEffectsActive: () => false,
    updateSpectreShadowCloak() {}, updateSpectreShadowFootMist() {}, proceduralDeathAnimations: new Map(),
    updateObiWanMeditation() {}, obiWanDanceThroughPresentationBlocked: () => false, isCharacterSliding: () => false,
    pendingSpiritVisualAttack: () => undefined, completedCombatVisualAttackId: null, postCombatVisualNotBefore: 0,
    johnSpiritAttackDefersNormalVisual: () => false, johnRepentRaiseDefersSpiritVisual: () => false,
    releaseWizardPowerTarget() {}, liftWizardPowerTarget() {}, wizardTargetGroup: () => undefined, spellblockVisual: null,
    spellProjectileAnimations: [], objectMovementAnimations: new Map(), loganCastingPlayers: new Set(), isShizzleGliding: () => false,
  };
  const api = runInNewContext(`${compiled}\n({ tick, bindJohn, ${selected.map(fn => fn.name!.text).join(',')} })`, env);
  return { group, state, clock, waits, moves, beams, dashes, death, pending, recorded, api };
}

// A position track far from the bind pose makes a zero-weight frame observable.
function rig(idle: string, names: string[]) {
  const body = new THREE.Group();
  const mixer = new THREE.AnimationMixer(body);
  const actions = Object.fromEntries([idle, ...names].map(name => {
    const clip = new THREE.AnimationClip(name, 2, [new THREE.NumberKeyframeTrack('.position[y]', [0, 2], [10, 12])]);
    const action = mixer.clipAction(clip);
    if (name !== idle) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    return [name, action];
  }));
  actions[idle].play();
  mixer.update(0);
  return { body, mixer, actions, current: idle };
}

test('Consume Replica can finish after a lethal update and release the results gate', () => {
  const { group, state, api } = board('spectre');
  const spectre = group.userData.spectreAnimation = { ...rig('Idle', ['Fear']), idlePhaseOffsetSeconds: 0 };
  api.playSpectreAnimation(group, 'Fear');
  api.updateSpectreAnimation(group, 'P1', .25);
  state.players.P1.hp = 0;
  state.phase = 'finished';
  assert.ok(api.finishingBlowVisualsActive(250));
  for (let i = 1; i <= 180; i++) api.tick(250 + i * 1000 / 60, 1 / 60);
  assert.equal(api.finishingBlowVisualsActive(3250), false, 'Defeated Spectre cannot strand the match on Fear');
  assert.equal(spectre.actions.Fear.time, 2);
});

test('Interrupted Spectre one-shots release the results gate and can play again', () => {
  for (const clip of ['Fear', 'Arise']) {
    for (const interruption of ['stopped', 'disabled', 'zero-scale', 'mixer-stopped']) {
      const { group, state, api } = board('spectre');
      const spectre = group.userData.spectreAnimation = { ...rig('Idle', [clip]), idlePhaseOffsetSeconds: 0 };
      const action = spectre.actions[clip];
      api.playSpectreAnimation(group, clip);
      api.updateSpectreAnimation(group, 'P1', .25);
      state.players.P1.hp = 0;
      state.phase = 'finished';
      assert.ok(api.finishingBlowVisualsActive(250));
      if (interruption === 'stopped') action.stop();
      else if (interruption === 'disabled') action.enabled = false;
      else if (interruption === 'zero-scale') action.setEffectiveTimeScale(0);
      else spectre.mixer.timeScale = 0;
      api.tick(350, .1);
      assert.equal(api.finishingBlowVisualsActive(350), false, `${clip} after ${interruption}`);
      spectre.mixer.timeScale = 1;
      api.playSpectreAnimation(group, clip);
      api.tick(600, .25);
      assert.equal(action.time, .25);
      assert.equal(spectre.current, clip);
    }
  }
});

test('A late Logan model cannot recreate a resolved Magic Hand hold', async () => {
  const { group, api, clock } = board('magician');
  api.applyWizardPowerVisualIntent({ kind: 'cast', playerId: 'P1', target: new THREE.Vector3(0, 0, 1), hold: true, targetKind: 'object', targetId: 'box' });
  api.applyWizardPowerVisualIntent({ kind: 'resolve', playerId: 'P1' });
  const asset = await model('celestial-archmage');
  const rig = group.userData.wizardAnimation = new ArchmageAnimation(asset.scene, asset.animations, .4);
  if (group.userData.pendingWizardPowerVisualIntent) api.applyWizardPowerVisualIntent(group.userData.pendingWizardPowerVisualIntent);
  for (let i = 0; i < 60; ++i) { clock.now += 1000 / 30; api.updateWizardAnimation(group, false, 1 / 30); }
  assert.equal(rig.current, 'Idle');
  assert.equal(api.finishingBlowVisualsActive(clock.now), false);
});

for (const finished of [true, false]) test(`An unsettled optional rig does not block ${finished ? 'match results' : 'an elimination'}`, () => {
  const { group, state, death, pending, recorded, api } = board('orkk');
  group.userData.characterModelLoadSettled = false;
  state.players.P1.hp = 0;
  pending.add('P1');
  if (finished) {
    state.phase = 'finished';
    api.updateMatchEndPresentation(100);
    assert.equal(death.phase, 'death');
  } else {
    api.updatePendingDeathAnimations(100);
    assert.equal(pending.size, 0);
  }
  api.tick(450, .35);
  assert.ok(group.rotation.z > 0 && group.rotation.z < Math.PI / 2);
  api.tick(801, .351);
  assert.equal(group.rotation.z, Math.PI / 2);
  const actor = group.userData.orkkAnimation = rig('IdleNoShield', ['Dead']);
  group.userData.characterModelLoadSettled = true;
  group.userData.deathAnimationAvailable = true;
  assert.equal(api.playAvailableDeathAnimation('P1', 900), 800);
  assert.equal(actor.actions.Dead.isScheduled(), false, 'A late rig cannot replay a completed procedural fall');
  assert.equal(recorded.filter(name => name === 'animation.death-fallback').length, 1);
  if (finished) {
    api.updateMatchEndPresentation(900);
    api.updateMatchEndPresentation(1900);
    api.updateMatchEndPresentation(2200);
    assert.equal(death.reveals, 1);
  }
});

test('A delayed defeat cannot strand an in-progress Fyrebanks landing and its queued casts', () => {
  const { state, dashes, api } = board('fyrebanks');
  const landing = { shovedAt: 100, finished: false };
  let landings = 0;
  dashes.set('P1', { fire: { emit() {}, extinguish() { landings++; }, stop() {} }, landing });
  state.players.P1.hp = 0;
  state.phase = 'finished';
  assert.ok(api.fyrebanksDashPoseActive('P1'));
  api.tick(200, .1);
  assert.equal(landing.finished, false);
  api.tick(100 + FYREBANKS_SHOVED_MS + 1, 2.5);
  api.tick(60000, 57);
  assert.equal(api.fyrebanksDashPoseActive('P1'), false);
  assert.equal(landings, 1);
});

test('A held Force Throw survives a long selection but resolves when a replacement state ends targeting', () => {
  const { group, state, clock, api } = board('shinobi');
  const shinobi = group.userData.obiWanAnimation = rig('Idle', ['Power']);
  Object.assign(state, { forceThrow: { casterId: 'P1' }, phase: 'choosing-force-throw-target' });
  api.startObiWanPowerAnimation(shinobi);
  api.updateObiWanAnimation(group, 'P1', false, 120, clock.now += 120000);
  assert.equal(shinobi.current, 'Power');
  assert.equal(shinobi.actions.Power.paused, true);
  Object.assign(state, { forceThrow: null, phase: 'active' });
  for (let i = 0; i < 20; i++) api.updateObiWanAnimation(group, 'P1', false, .02, clock.now += 20);
  assert.equal(shinobi.current, 'Idle');
  assert.equal(api.finishingBlowVisualsActive(clock.now), false);
});

test('A normal-form Blessed Beam reaches release and recovery even if John changes form', () => {
  const { group, state, waits, beams, api } = board('john-christ');
  const normal = { ...rig('Idle', ['BlessedBeam']), model: new THREE.Group(), spirit: false };
  const ghost = { ...rig('Idle', ['Attack']), model: new THREE.Group(), spirit: true };
  Object.assign(group.userData, { johnNormalAnimation: normal, johnSpiritAnimation: ghost, johnAnimation: ghost, spiritVisualTarget: true });
  state.players.P1.spiritForm = true;
  api.startJohnCastAnimation(normal, 'BlessedBeam');
  waits.set('P1', { spirit: false, released: false });
  for (let i = 0; i < 120; i++) api.updateJohnAnimation(group, 'P1', 1 / 60);
  assert.ok(group.userData.johnNormalAnimation.attack?.releaseReached, 'The waiting beam still needs the outgoing hand pose');
  assert.equal(normal.actions.BlessedBeam.time, johnClips.JOHN_BLESSED_BEAM_HOLD_SECONDS);
  beams.push({ playerId: 'P1', wait: waits.get('P1') });
  waits.clear();
  api.updateJohnAnimation(group, 'P1', .4);
  assert.equal(normal.actions.BlessedBeam.time, johnClips.JOHN_BLESSED_BEAM_HOLD_SECONDS, 'The beam remains attached through its visible tail');
  api.startJohnCastAnimation(normal, 'BlessedBeam');
  waits.set('P1', { spirit: false, released: false });
  api.updateJohnAnimation(group, 'P1', .1);
  assert.equal(normal.actions.BlessedBeam.time, .2, 'A new beam can supersede a previous tail');
  beams.pop();
  api.updateJohnAnimation(group, 'P1', .5);
  assert.ok(group.userData.johnNormalAnimation.attack.releaseReached);
  assert.equal(normal.actions.BlessedBeam.time, johnClips.JOHN_BLESSED_BEAM_HOLD_SECONDS);
  waits.clear();
  for (let i = 0; i < 60; i++) api.updateJohnAnimation(group, 'P1', 1 / 60);
  assert.equal(normal.current, 'Idle');
  assert.equal(api.johnAttackAnimationActive('P1'), false);
});

test('A stopped Force Pull wind-up waits for the real target motion, then yields the pose', () => {
  const { group, state, clock, moves, api } = board('shinobi');
  const shinobi = group.userData.obiWanAnimation = rig('Idle', ['Power']);
  Object.assign(state, { forcePull: { casterId: 'P1' }, phase: 'choosing-force-pull-target' });
  api.startObiWanPowerAnimation(shinobi);
  api.updateObiWanAnimation(group, 'P1', false, .05, clock.now += 50);
  shinobi.actions.Power.stop();
  Object.assign(shinobi.power, { targetKind: 'player', targetId: 'P2' });
  Object.assign(state, { forcePull: null, phase: 'active' });
  moves.set('P2', {});
  for (let i = 0; i < 100; ++i) api.updateObiWanAnimation(group, 'P1', false, .05, clock.now += 50);
  assert.equal(shinobi.power.phase, 'resolving');
  moves.clear();
  api.updateObiWanAnimation(group, 'P1', false, .05, clock.now += 50);
  assert.equal(api.finishingBlowVisualsActive(clock.now), false);
  assert.equal(shinobi.current, 'Idle');
});

test('Stopped Magic Hand raise and lower do not latch a resolved power', async () => {
  const asset = await model('celestial-archmage');
  const actor = new ArchmageAnimation(asset.scene, asset.animations, .4);
  for (const phase of ['Power', 'PowerLower'] as const) {
    actor.startPower({ phase: 'resolving', holdAtEnd: false, targetKind: 'object', targetId: 'box' });
    actor.update(phase === 'Power' ? .05 : .5, undefined, false, phase === 'PowerLower');
    assert.equal(actor.current, phase);
    actor.actions[phase].stop();
    actor.update(.05, undefined, false, false);
    if (phase === 'Power') assert.equal(actor.power?.phase, 'resolving');
    actor.update(.05, undefined, false, true);
    assert.equal(actor.power, undefined);
    assert.equal(actor.current, 'Idle');
  }
});

test('A frozen mixer retires a combat action without inventing a hit', () => {
  const { group, api, clock } = board('orkk');
  const orkk = group.userData.orkkAnimation = rig('IdleNoShield', ['CharacterAttack']);
  api.playOrkkOneShot('P1', 'CharacterAttack');
  orkk.mixer.timeScale = 0;
  api.updateOrkkAnimation(group, 'P1', false, .1);
  assert.equal(orkk.oneShotUntil, undefined);
  assert.equal(orkk.characterAttack.impactReached, false);
  const shinobi = group.userData.obiWanAnimation = rig('Idle', ['Leg_Kick']);
  api.startObiWanAttack(shinobi, 'Leg_Kick');
  shinobi.mixer.timeScale = 0;
  api.updateObiWanAnimation(group, 'P1', false, .05, clock.now += 50);
  assert.equal(shinobi.attack.finished, true);
  assert.equal(shinobi.attack.impactReached, false);
});

for (const reason of ['paused', 'disabled', 'stopped', 'zero-scale']) test(`Interrupted Blessed Beam clears its pose after ${reason} playback`, () => {
  const { group, waits, recorded, api } = board('john-christ');
  const normal = { ...rig('Idle', ['BlessedBeam']), spirit: false };
  group.userData.johnNormalAnimation = group.userData.johnAnimation = normal;
  api.startJohnCastAnimation(normal, 'BlessedBeam');
  const action = normal.actions.BlessedBeam;
  const wait = { spirit: false, released: false };
  waits.set('P1', wait);
  api.updateJohnAnimation(group, 'P1', .2);
  assert.equal(action.time, .4);
  if (reason === 'stopped') action.stop();
  else if (reason === 'paused') action.paused = true;
  else if (reason === 'disabled') action.enabled = false;
  else action.setEffectiveTimeScale(0);
  api.updateJohnAnimation(group, 'P1', .1);
  assert.equal(waits.get('P1'), wait, 'Only the effect queue can consume the impact callback');
  waits.clear();
  for (let i = 0; i < 600; ++i) api.updateJohnAnimation(group, 'P1', 1 / 60);
  assert.equal(normal.current, 'Idle');
  assert.equal(api.johnAttackAnimationActive('P1'), false);
  assert.equal(recorded.filter(name => name === 'animation.attack-interrupted').length, 1);
  api.startJohnCastAnimation(normal, 'BlessedBeam');
  api.updateJohnAnimation(group, 'P1', .2);
  assert.equal(action.time, .4, 'The next cast resumes from its own start');
});

test('Spirit locomotion survives a clip boundary and uses one mixer sample per frame', async () => {
  const { group, api, moves, clock } = board('john-christ');
  const asset = await model('john-christ-spirit');
  const actor = group.userData.johnAnimation = api.bindJohn(asset, asset.scene, true);
  actor.body = group.children[0];
  const walk = actor.actions.Walk;
  let samples = 0;
  const update = actor.mixer.update.bind(actor.mixer);
  actor.mixer.update = (delta: number) => { samples++; return update(delta); };
  const distance = 1.92 * 3;
  const duration = johnClips.johnSpiritMovementDuration(3);
  moves.set('P1', { startedAt: 0, from: new THREE.Vector3(), to: new THREE.Vector3(0, 0, distance), duration });
  for (let i = 1; i <= 120; ++i) {
    clock.now = i * duration / 121;
    api.updateJohnAnimation(group, 'P1', duration / 121000);
    assert.equal(walk.enabled, true, 'Configuring unavailable normal-form casts must not disable the shared Walk action');
    assert.ok(Math.abs(walk.time - (clock.now / 1000) % walk.getClip().duration) < 1e-5);
  }
  assert.equal(samples, 120);
});

test('John one-shots keep the final pose during the fade to Idle across dropped frames', async () => {
  const { group, api } = board('john-christ');
  const asset = await model('john-christ');
  const normal = group.userData.johnAnimation = api.bindJohn(asset, asset.scene, false);
  for (const name of ['Attack', 'Cleanse', 'MindBlast', 'BlessedBeam'] as const) {
    api.startJohnCastAnimation(normal, name);
    if (name === 'BlessedBeam') api.updateJohnAnimation(group, 'P1', .7);
    api.updateJohnAnimation(group, 'P1', 3);
    assert.equal(normal.current, 'Idle');
    assert.equal(normal.actions[name].getEffectiveWeight(), 1, name);
    api.updateJohnAnimation(group, 'P1', .12);
    assert.equal(normal.actions[name].getEffectiveWeight(), 0);
  }
});

for (const character of ['orkk', 'shinobi', 'spectre', 'john-christ']) test(`Immediate ${character} replay keeps an animated pose`, () => {
  const { group, api } = board(character);
  const name = { orkk: 'CharacterAttack', shinobi: 'Double_Swing', spectre: 'Fear', 'john-christ': 'Cleanse' }[character]!;
  const actor = rig(character === 'orkk' ? 'IdleNoShield' : 'Idle', [name]);
  Object.assign(group.userData, { orkkAnimation: actor, obiWanAnimation: actor, spectreAnimation: actor, johnAnimation: actor });
  const start = () => {
    if (character === 'orkk') api.playOrkkOneShot('P1', name);
    if (character === 'shinobi') api.startObiWanAttack(actor, name);
    if (character === 'spectre') api.playSpectreAnimation(group, name);
    if (character === 'john-christ') api.startJohnCastAnimation(actor, name);
  };
  for (let i = 0; i < 64; ++i) {
    start();
    actor.mixer.update(1 / 144);
    assert.ok(actor.body.position.y >= 9.99, 'A replay must not fade up from the bind pose');
    actor.mixer.update(.2);
    assert.equal(actor.actions[name].getEffectiveWeight(), 1);
    assert.equal(actor.actions[name].isRunning(), true);
  }
});

const steps = [
  ...[30, 60, 120, 144].map(fps => [1 / fps]),
  [1 / 144, .1, 1 / 30, .25, .5, 1, 2], [2], [120],
];
function advance(schedule: number[], tick: (delta: number) => boolean) {
  for (let i = 0; i < 1440; ++i) if (tick(schedule[i % schedule.length])) return;
  assert.fail(`Clip did not finish at steps ${schedule}`);
}

test('Orkk and all Shinobi attacks preserve their impact marker when one frame crosses the entire clip', () => {
  for (const schedule of steps) {
    const { group, api, clock } = board('orkk');
    const orkk = group.userData.orkkAnimation = rig('IdleNoShield', ['CharacterAttack', 'BoxAttack', 'ShieldThrow', 'Encourage']);
    orkk.actions.BoxAttack.timeScale = 1.4;
    for (const clip of ['CharacterAttack', 'BoxAttack', 'ShieldThrow', 'Encourage', 'CharacterAttack']) {
      api.playOrkkOneShot('P1', clip);
      advance(schedule, delta => {
        clock.now += delta * 1000;
        api.updateOrkkAnimation(group, 'P1', false, delta);
        return orkk.current === 'IdleNoShield';
      });
      if (clip === 'CharacterAttack') assert.ok(group.userData.orkkAnimation.characterAttack.impactReached);
      assert.equal(orkk.actions.BoxAttack.timeScale, 1.4);
    }
    const shinobi = group.userData.obiWanAnimation = rig('Idle', Object.keys(attacks.OBI_WAN_ATTACK_HIT_SECONDS));
    for (const clip of Object.keys(attacks.OBI_WAN_ATTACK_HIT_SECONDS)) {
      api.startObiWanAttack(shinobi, clip);
      advance(schedule, delta => {
        api.updateObiWanAnimation(group, 'P1', false, delta, clock.now += delta * 1000);
        return shinobi.current === 'Idle';
      });
      assert.ok(group.userData.obiWanAnimation.attack.impactReached);
    }
  }
});

test('All five Merylin weapons reach their hit, return to Idle and yield to death', async () => {
  const asset = await model('merylin-pendragon');
  const actor = new MerylinAnimation(asset.scene, asset.animations);
  actor.attack('moonlight');
  actor.mixer.timeScale = 0;
  actor.update(.05);
  assert.equal(actor.isAttacking, false);
  assert.equal(actor.hasSwingImpact, false);
  actor.mixer.timeScale = 1;
  for (const schedule of steps) {
    for (const weapon of ['sting', 'moonlight', 'excalibur', 'lightbringer', 'frostmourne'] as const) {
      actor.attack(weapon);
      assert.equal(actor.hasSwingImpact, false);
      advance(schedule, delta => { actor.update(delta); return !actor.isAttacking; });
      assert.equal(actor.hasSwingImpact, true, weapon);
      if (weapon === 'moonlight') assert.ok(actor.hasMoonlightRelease);
      actor.update(.01);
      assert.equal(actor.current, 'Idle');
    }
    actor.attack('sting');
    actor.update(.12);
    actor.die(100);
    actor.attack('excalibur');
    actor.update(60);
    assert.equal(actor.current, 'Dead');
    assert.equal(actor.hasSwingImpact, false);
    actor.reset();
  }
});

test('All Fyrebanks releases use authored poses at steady and unstable FPS, including a defeat before impact', async () => {
  const assets = await Promise.all(['crimson-archmage', 'fyrebanks-block', 'fyrebanks-cast-2', 'fyrebanks-pilot', 'fyrebanks-shoved'].map(model));
  const actor = new FyrebanksAnimation(assets[0].scene, assets.flatMap(asset => asset.animations));
  for (const schedule of steps) {
    for (const clip of Object.keys(FYREBANKS_RELEASE_SECONDS) as FyrebanksCast[]) {
      actor.startCast(clip);
      if (!actor.reachedRelease(clip)) advance(schedule, delta => { actor.update(delta, false); return actor.reachedRelease(clip); });
      assert.ok(Math.abs(actor.castTime - FYREBANKS_RELEASE_SECONDS[clip]) < 1e-6, clip);
      advance(schedule, delta => { actor.update(delta, false, undefined, false, true); return !actor.casting; });
    }
  }
  actor.startCast('Finger');
  actor.update(2, true);
  assert.equal(actor.castTime, FYREBANKS_RELEASE_SECONDS.Finger);
  actor.update(10, true);
  actor.update(.1, true);
  assert.equal(actor.casting, false);
});

test('Fyrebanks settles into a steady pose on Slide and resumes movement afterward', async () => {
  const asset = await model('crimson-archmage');
  const actor = new FyrebanksAnimation(asset.scene, asset.animations);
  const motion = { squares: 2, travelledDistance: 1.5 };
  actor.update(.1, false, motion);
  assert.equal(actor.activeAction?.getClip().name, 'Look_around_walk');

  actor.update(.15, false, undefined, false, true, false, true);
  const slidePose = actor.activeAction;
  assert.ok(slidePose?.paused);
  assert.equal(slidePose.time, 0);
  const head = asset.scene.getObjectByName('mixamorigHead')!;
  const orientation = head.getWorldQuaternion(new THREE.Quaternion());
  actor.update(.1, false, undefined, false, true, false, true);
  assert.equal(actor.activeAction, slidePose);
  assert.ok(head.getWorldQuaternion(new THREE.Quaternion()).equals(orientation));

  actor.update(.05, false, motion);
  assert.equal(actor.activeAction?.getClip().name, 'Look_around_walk');
  assert.ok(slidePose.getEffectiveWeight() > 0 && slidePose.getEffectiveWeight() < 1);
  actor.startCast('Finger');
  actor.update(.1, false, undefined, false, true, false, true);
  assert.equal(actor.activeAction?.getClip().name, 'Finger');
  assert.ok(actor.castTime > 0);
});

test('Wreckna holds, interrupted casts, death and disposal across matches', async () => {
  const asset = await model('wreckna');
  for (const schedule of steps) {
    const loading: Promise<void>[] = [];
    const root = createWrecknaFigure(0, Promise.resolve(asset), pending => loading.push(pending));
    await Promise.all(loading);
    const actor = wrecknaFigure(root)!;
    let now = 0;
    actor.perform('Hex');
    actor.activeAction!.stop();
    actor.update(.05, 0);
    assert.equal(actor.inCombat, false);
    for (const name of ['Ward', 'Hex', 'Hex', 'Necronomicon'] as const) {
      actor.perform(name);
      assert.ok(actor.inCombat);
      advance(schedule, delta => { actor.update(delta, now += delta * 1000, false, true); return !actor.inCombat; });
    }
    actor.perform('Hex');
    actor.die(now);
    actor.perform('Ward');
    actor.update(2, now + 2000, false, false, true);
    assert.equal(actor.inCombat, false);
    disposeWrecknaFigure(root);
    assert.equal(wrecknaFigure(root), undefined);
  }
});

test('Kazka closes her eyes, plants her feet and starts every clip on time', async () => {
  const { scene, animations } = await model('kazka');
  scene.updateMatrixWorld(true);
  const clip = (name: string) => animations.find(entry => entry.name === name)!;
  const pose = (name: string, seconds: number) => {
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(clip(name)).play();
    mixer.setTime(seconds);
    scene.updateMatrixWorld(true);
    return mixer;
  };
  for (const entry of animations) {
    assert.ok(entry.tracks.every(track => track.times[0] === 0), `${entry.name} starts at zero`);
  }

  // The skin is single-sided, so a lid wound inside out is invisible when it closes.
  for (const side of ['Left', 'Right']) {
    const lid = scene.getObjectByName(`${side}Lid`)!;
    let outward = 0, faces = 0;
    scene.traverse(node => {
      const mesh = node as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const bone = mesh.skeleton.bones.indexOf(lid as THREE.Bone);
      const { skinIndex, skinWeight } = mesh.geometry.attributes, index = mesh.geometry.index!;
      const onLid = (vertex: number) => [0, 1, 2, 3].some(k => skinIndex.getComponent(vertex, k) === bone && skinWeight.getComponent(vertex, k) > .5);
      const centre = lid.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < index.count; i += 3) {
        const corners = [0, 1, 2].map(k => index.getX(i + k));
        if (!corners.every(onLid)) continue;
        const [a, b, c] = corners.map(vertex => mesh.getVertexPosition(vertex, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
        faces += 1;
        if (b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().sub(centre)) > 0) outward += 1;
      }
    });
    assert.ok(faces > 100 && outward === faces, `${side} lid faces outward (${outward}/${faces})`);

    const rest = lid.quaternion.clone();
    for (const name of ['Idle', 'Escalation', 'Fall']) {
      const mixer = pose(name, 0);
      let closed = 0;
      for (let seconds = 0; seconds <= clip(name).duration; seconds += 1 / 60) {
        mixer.setTime(seconds);
        closed = Math.max(closed, THREE.MathUtils.radToDeg(rest.angleTo(lid.quaternion)));
      }
      mixer.stopAllAction();
      assert.ok(closed > 45, `${side} lid closes fully in ${name} (${closed.toFixed(1)} degrees)`);
    }
  }

  // The lowest foot carries her weight: it must travel back at the speed the board moves her forward.
  for (const gait of ['Walk', 'Run'] as const) {
    const feet = ['LeftFoot', 'RightFoot'].map(name => scene.getObjectByName(name)!);
    const mixer = pose(gait, 0), step = 1 / 120, speeds: number[] = [];
    const at = (seconds: number) => { mixer.setTime(seconds); scene.updateMatrixWorld(true); return feet.map(foot => foot.getWorldPosition(new THREE.Vector3())); };
    const floor = Math.min(...Array.from({ length: 60 }, (_, i) => Math.min(...at(clip(gait).duration * i / 60).map(point => point.y))));
    for (let seconds = 0; seconds + step < clip(gait).duration; seconds += step) {
      const before = at(seconds), after = at(seconds + step);
      feet.forEach((_, i) => { if (before[i].y < floor + .004 && after[i].y < floor + .004) speeds.push(before[i].distanceTo(after[i]) / step); });
    }
    mixer.stopAllAction();
    const planted = speeds.sort((a, b) => a - b)[speeds.length >> 1];
    assert.ok(Math.abs(planted / KAZKA_STANCE_SPEED[gait] - 1) < .05, `${gait} foot moves at ${planted.toFixed(3)}`);
  }
  for (const [squares, fast, gait] of [[1, false, 'Walk'], [1, true, 'Run'], [2, false, 'Run'], [4, false, 'Run']] as const) {
    assert.equal(kazkaGait(squares, fast), gait);
    const rate = squares * 1.92 / (kazkaMovementDuration(squares, fast) / 1000) / KAZKA_STANCE_SPEED[gait];
    assert.ok(rate >= 1 && rate <= 1.3, `${squares} squares play her ${gait} at ${rate.toFixed(2)}`);
  }
});

test('Kazka casts reach release, yield to death, return to idle and dispose', async () => {
  const asset = await model('kazka');
  for (const schedule of steps) {
    const loading: Promise<void>[] = [];
    const root = createKazkaFigure(Promise.resolve(asset), pending => loading.push(pending));
    await Promise.all(loading);
    const actor = kazkaFigure(root)!;
    let now = 0;
    for (const cast of Object.keys(KAZKA_RELEASE_SECONDS) as KazkaCast[]) {
      actor.perform(cast);
      assert.equal(actor.castTime(cast), 0);
      assert.ok(actor.activeAction!.getClip().duration > KAZKA_RELEASE_SECONDS[cast], `${cast} recovers after its release`);
      advance(schedule, delta => { actor.update(delta, now += delta * 1000); return !actor.inCombat; });
      assert.equal(actor.castTime(cast), undefined);
      assert.equal(actor.activeAction!.getClip().name, 'Idle');
    }
    actor.perform('Ward');
    actor.activeAction!.stop();
    actor.update(.05, now);
    assert.equal(actor.inCombat, false, 'A stopped one-shot cannot hold the rig');
    for (const gait of ['Walk', 'Run'] as const) {
      actor.update(.05, now, gait, false, false, KAZKA_STANCE_SPEED[gait] * 1.5);
      assert.equal(actor.activeAction!.getClip().name, gait);
      assert.ok(Math.abs(actor.activeAction!.getEffectiveTimeScale() - 1.5) < 1e-6, 'Her stride follows her board speed');
    }
    const end = actor.die(now)!;
    assert.ok(end > now);
    actor.perform('Escalation');
    actor.update(3, end + 1, undefined, false, true);
    assert.equal(actor.activeAction!.getClip().name, 'Fall');
    actor.update(.05, end + 60);
    assert.equal(actor.activeAction!.getClip().name, 'Idle', 'Undo revives her');
    disposeKazkaFigure(root);
    assert.equal(kazkaFigure(root), undefined);
  }
});

test('Vesper plays every move on the wing rig and recovers to idle', async () => {
  const asset = await model('vesper');
  const loading: Promise<void>[] = [];
  const root = createKazkaFigure(Promise.resolve(asset), pending => loading.push(pending), true);
  await Promise.all(loading);
  const actor = kazkaFigure(root)!;
  const wing = root.getObjectByName('LeftVane8')!;
  for (const move of vesperMoves) {
    const rest = wing.quaternion.clone();
    actor.perform(move);
    assert.equal(actor.activeAction!.getClip().name, move);
    for (let i = 0; i < 10; i++) actor.update(.033, i * 33);
    assert.ok(rest.angleTo(wing.quaternion) > .05, move);
    for (let i = 10; i < 65; i++) actor.update(.033, i * 33);
    assert.equal(actor.activeAction!.getClip().name, 'Idle');
  }
  disposeKazkaFigure(root);
});

test('Vesper plants his talons without driving them through the board', async () => {
  const { scene, animations } = await model('vesper');
  const mixer = new THREE.AnimationMixer(scene);
  const feet: [THREE.SkinnedMesh, number][] = [];
  scene.traverse(mesh => {
    if (!(mesh instanceof THREE.SkinnedMesh)) return;
    const joints = mesh.geometry.attributes.skinIndex;
    for (let i = 0; i < joints.count; i++) {
      if (mesh.skeleton.bones[joints.getX(i)].name.endsWith('Foot')) feet.push([mesh, i]);
    }
  });
  assert.ok(feet.length);
  const vertex = new THREE.Vector3();
  for (const clip of animations) {
    const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1).play();
    action.clampWhenFinished = true;
    for (let frame = 0; frame <= 30; frame++) {
      action.time = clip.duration * frame / 30;
      mixer.update(0);
      scene.updateMatrixWorld(true);
      let floor = Infinity;
      for (const [mesh, i] of feet) floor = Math.min(floor, mesh.localToWorld(mesh.getVertexPosition(i, vertex)).y);
      assert.ok(floor > -.005 && (clip.name === 'Dive' || floor < .01), clip.name + ' floor ' + floor);
    }
    mixer.stopAllAction();
  }
});
