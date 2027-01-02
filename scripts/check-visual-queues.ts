import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as THREE from 'three';
import ts from 'typescript';
import * as john from '../src/johnChristLocomotion.ts';
import * as justice from '../src/spiritOfJustice.ts';
import { JohnBlessedBeam } from '../src/johnBlessedBeam.ts';
import { ARCHMAGE_RAISE_SECONDS, ArchmageAnimation } from '../src/archmageAnimation.ts';
import { LoganAnimation, LOGAN_CASTS } from '../src/loganAnimation.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import * as fyre from '../src/fyrebanksAnimation.ts';
import { FrameTrace } from '../src/frame-diagnostics.ts';
import { isLoganSpell, startLoganBoltSequence } from '../src/loganAttackVisuals.ts';
import { placeOrkkShieldAtRest } from '../src/orkk-shield-rest.ts';

// Run the production handlers without bootstrapping a canvas or connecting to a room.
const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const names = new Set([
  'playJohnCast', 'launchJohnCastProjectile', 'johnBeamOrigin', 'johnBeamTarget', 'updateJohnCastProjectiles',
  'startJohnCastAnimation', 'playLoganSpell', 'beginLoganSpell', 'updateLoganPowerWaits', 'queueTriggeredDamageVisual',
  'releaseCompletedEffectDamageVisuals', 'startImpactTriggeredCharacterMovement', 'updateObjectMovement',
  'updateCharacterMovement', 'characterMovementElapsed', 'moveAlongAnimationRoute', 'finishObjectMotion',
  'interruptObjectMotion', 'setCharacterMotion', 'releaseRouteDamage', 'syncPocketLensCasts', 'updateFyrebanksCasts',
  'clearTransientVisuals', 'resetPerkUndoVisuals', 'collectVisualTrace', 'rootAttachment', 'finishMissingObjectEvent',
  'teleportBoardObject', 'settleOrkkShieldAtRest',
]);
const code = ast.statements.filter(fn => ts.isFunctionDeclaration(fn) && names.has(fn.name!.text))
  .map(fn => fn.getText(ast)).join('\n');
const script = ts.transpile(code, { target: ts.ScriptTarget.ES2022 });
function setup() {
  const group = new THREE.Group();
  group.add(new THREE.Group());
  const events: string[] = [];
  const hits: unknown[][] = [];
  const clock = { now: 0 };
  const context: any = {
    THREE, ...john, ...justice, ...fyre, ARCHMAGE_RAISE_SECONDS, ATTACK_IMPACT_TIMEOUT_MS: 8000,
    performance: { now: () => clock.now }, scene: new THREE.Scene(),
    gameState: { phase: 'active', objectPushAnimations: [], players: { P1: { character: 'john-christ', hp: 10 } } },
    characterFacingRotation: () => 0, debugRecorder: { event: (name: string) => events.push(name) },
    dummyGroups: new Map([['P1', group]]), johnCastWaits: new Map(), johnBlessedBeams: [], johnCastProjectiles: [],
    johnBlessedBeamPools: { light: { acquire: () => new JohnBlessedBeam('light') } },
    loganCastingPlayers: new Map(), loganPowerWaits: new Map(), loganAttackVisuals: [], startLoganBoltSequence,
    loganBoltPool: { acquire: () => ({ start(_scene: unknown, _a: unknown, _b: unknown, _spell: string, _consume: boolean, _t: number, hit: () => void) {
      Object.assign(this, { hit });
    } }) },
    spellStage: { blocking: false, clear() {} }, shizzleShows: new Map(), shownFireEvents: new Set(), LoganAnimation, LOGAN_CASTS, isLoganSpell, startSpellShow() {}, startLoganPerkShow() {},
    applyWizardPowerVisualIntent() {}, syncBoard() {}, swampPickups: { update() {} },
    objectMovementAnimations: new Map(), objectGroups: new Map(), completedObjectMovementAnimationIds: new Set(),
    completedAttackEffectAnimations: new Set(), pendingDamageVisuals: new Map(), deferredOrkkCombatAttack: null,
    movementAnimations: new Map(), impactTriggeredCharacterMovements: new Map(), processedObjectPushAnimations: new Set(),
    processedSpellProjectiles: new Set(), pendingPocketLens: new Set(), fyrebanksCastCues: new Map(),
    fyrebanksFireBeams: [], dragonClawsEffects: new Set(), fyrebanksDashPoseActive: () => false,
    destructionRouteProgress: new Map(), dashWindTrails: { update() {} }, portalTeleports: new Map(),
    characterMovementDirection: new THREE.Vector3(), dashPreviousPosition: new THREE.Vector3(),
    pipeWater: null, spawnDamageVisual: (...args: unknown[]) => hits.push(args),
  };
  for (const name of ['fireboltAnimations', 'spellProjectileAnimations', 'moonwaveAnimations', 'holyFireAnimations',
    'stoicShellHealAnimations', 'manaConsumeAnimations', 'replicatePullAnimations', 'spectreRelocateTethers', 'damageNumbers',
    'statEffectBubbles', 'characterCalloutBubbles', 'objectCalloutBubbles']) context[name] = [];
  for (const name of ['impactAnimations', 'blessingPresentationQueues', 'wizardLiftedTargets', 'shizzleVisuals', 'weaverHolograms',
    'proceduralDeathAnimations', 'merylinImpactWaits', 'obiWanAttackImpactWaits', 'orkkAttackImpactWaits']) context[name] = new Map();
  for (const name of ['processedBlessingAnimations', 'processedStoicShellHeals', 'processedManaConsumeEvents', 'preCombatFire',
    'pendingMovementCancellationTargets', 'pendingDeathAnimationIds', 'heldAbsorptionTiles']) context[name] = new Set();
  Object.assign(context, { patchOfFlamesVisuals: { clear() {} }, clearPerkUseLabels() {}, resetDiagnosticObservations() {},
    overlayMeasurements: { forget() {} }, wrecknaFigure() {}, kazkaFigure() {}, tsuruFigure() {}, postCombatVisualNotBefore: 0, matchEndPresentation: null,
    activeCombatVisualAttackId: null, pendingFlurryAttack: null, burningTransitionsPending: true,
    combatTraceOwner: { playerId: 'P1', cardId: 'arcane-bolt', visualId: 'attack-1' },
    merylinCombatImpactPending: false, obiWanCombatImpactPending: false, orkkCombatImpactPending: false,
    loganCombatImpactPending: true,
    characterIdleSlots: ['johnNormalAnimation', 'wizardAnimation'] });
  runInNewContext(script, context);
  return { context, group, clock, events, hits };
}
const failures: string[] = [];
function check(label: string, run: () => void) {
  try { run(); } catch (error) { failures.push(label + ' — ' + String(error)); }
}

check('Bak Door grounds and reveals a shield as soon as it swaps cells', () => {
  const { context: c } = setup();
  const from = { x: 2, y: 1 };
  const to = { x: 4, y: 3 };
  const destination = new THREE.Vector3(4, 1.4, 3);
  const shield = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1.8, 0.2));
  mesh.position.set(0.6, -1.2, -0.3);
  shield.add(mesh);
  shield.userData.objectKind = 'orkk-shield';
  const objectId = 'iron-shield';
  const event = { id: '1-bak-door-2', objectId, from, to, teleport: true };
  const throwId = '1-arkane-arow-1';
  c.objectGroups.set(objectId, shield);
  c.objectMovementAnimations.set(objectId, { animationId: throwId, startedAt: 0, delay: 500, releaseSource: new THREE.Group() });
  Object.assign(c, {
    placeOrkkShieldAtRest, spawnTeleportSquareVisual() {}, worldPosition: () => destination,
    lastObjectVisualCells: new Map(), cellLabel: () => 'D4',
  });
  c.updateObjectMovement(100);
  assert.equal(shield.visible, false, 'The previous throw is waiting for release');

  c.teleportBoardObject(event);

  assert.equal(shield.visible, true);
  assert.equal(c.objectMovementAnimations.has(objectId), false);
  assert.equal(c.completedObjectMovementAnimationIds.has(throwId), true);
  assert.equal(c.completedObjectMovementAnimationIds.has(event.id), true);
  assert.equal(c.lastObjectVisualCells.get(objectId), 'D4');
  const bounds = new THREE.Box3().setFromObject(shield);
  const center = bounds.getCenter(new THREE.Vector3());
  assert.ok(Math.abs(bounds.min.y - destination.y - 0.025) < 0.00001);
  assert.ok(Math.abs(center.x - destination.x) < 0.00001);
  assert.ok(Math.abs(center.z - destination.z) < 0.00001);
  const teleportedPosition = shield.position.clone();
  c.settleOrkkShieldAtRest(shield);
  assert.ok(shield.position.distanceTo(teleportedPosition) < 0.00001, 'A late model update keeps the new resting cell');
});

const target = new THREE.Vector3(3, 0, 0);
for (const step of [1000 / 30, 1000 / 60, 1000 / 120, 1000 / 144]) {
  check('Second John attack during the fading beam, ' + Math.round(1000 / step) + ' fps', () => {
    const { context: c, clock } = setup();
    const order: number[] = [];
    c.playJohnCast('P1', target, () => order.push(1), false, 'blessed-light');
    for (const delta of [2000, 100, 200, 500, 60000, ...Array(20).fill(step)]) {
      clock.now += delta;
      c.updateJohnCastProjectiles(clock.now, delta);
      if (order.length) break;
    }
    assert.deepEqual(order, [1]);
    assert.equal(c.johnBlessedBeams.length, 1, 'Beam should still have a visible tail');
    c.playJohnCast('P1', target, () => order.push(2), false, 'blessed-light');
    for (let i = 0; i < 5000 / step; i++) c.updateJohnCastProjectiles(clock.now += step, step);
    assert.deepEqual(order, [1, 2], 'An already delivered beam must not swallow the next impact');
    assert.equal(c.johnCastWaits.size + c.johnBlessedBeams.length + c.scene.children.length, 0);
  });
}
for (const spirit of [false, true]) check('No rig on John release, spirit=' + spirit, () => {
  const { context: c, group } = setup();
  let hits = 0;
  c.playJohnCast('P1', target, () => hits++, spirit, 'repent');
  for (const t of [100, 350, 550, 1500, 2000, 10000]) c.updateJohnCastProjectiles(t, 50);
  assert.equal(hits, 1);
  assert.equal(Object.keys(group.userData).filter(key => key.startsWith('pendingJohn')).length, 0, 'A late rig must not replay the cast');
});

check('Overlapping Logan attacks and reverse update order of a volley', () => {
  const { context: c, clock, group } = setup();
  c.gameState.players.P1.character = 'magician';
  group.userData.wizardAnimation = { current: 'Power', powerRaised: true };
  const sequence: string[] = [];
  c.playLoganSpell('P1', 'mana-barrage', target, true, (i: number) => sequence.push('barrage' + i), true);
  c.playLoganSpell('P1', 'arcane-bolt', target, false, () => sequence.push('bolt'));
  for (let i = 0; i < 4; i++) {
    c.updateLoganPowerWaits(clock.now += 400);
    for (const shot of c.loganAttackVisuals.splice(0).reverse()) shot.hit();
  }
  assert.deepEqual(sequence, ['barrage0', 'barrage1', 'bolt']);
  assert.equal(c.loganCastingPlayers.size + c.loganPowerWaits.size, 0);
});

const damage = () => ({ playerId: 'P1', amount: 2, collision: true, fatal: true, effect: true });
check('Missing shield with one completed and one pending hit', () => {
  const { context: c, hits } = setup();
  c.objectMovementAnimations.set('shield', { animationId: 'recall', impactDamage: [{ ...damage(), triggered: true }, damage()] });
  c.impactTriggeredCharacterMovements.set('recall', [{ playerId: 'P1', from: new THREE.Vector3(), to: target, duration: 100 }]);
  c.updateObjectMovement(50); c.updateObjectMovement(200);
  assert.deepEqual(hits, [['P1', 2, true, true, true]]);
  assert.equal(c.movementAnimations.get('P1')?.to, target);
  assert.equal(c.impactTriggeredCharacterMovements.size, 0);
  c.queueTriggeredDamageVisual('recall', damage());
  assert.equal(hits.length, 2);
});
check('Damage delivered after the end of a Pyrodash', () => {
  const { context: c, hits } = setup();
  c.movementAnimations.set('P1', { pyrodash: true, animationId: 'dash', from: new THREE.Vector3(), to: target, duration: 200, startedAt: 0 });
  c.updateCharacterMovement(350);
  c.queueTriggeredDamageVisual('dash', damage());
  c.releaseCompletedEffectDamageVisuals(); c.releaseCompletedEffectDamageVisuals();
  assert.equal(hits.length, 1, 'Late Pyrodash damage must drain once');
});
const loader = new GLTFLoader();
installHeadlessTextures(loader);
const figures = await Promise.all((['celestial-archmage', 'long-hat-logan-comet'] as const).map(async name => {
  const glb = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
  const { scene, animations } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  return { name, scene, rig: () => name === 'celestial-archmage' ? new ArchmageAnimation(scene, animations, .4) : new LoganAnimation(scene, animations) };
}));
const intentHandlers = ast.statements.filter(fn => ts.isFunctionDeclaration(fn) &&
  ['applyWizardPowerVisualIntent', 'finishWizardPowerAnimation', 'releaseWizardPowerTarget'].includes(fn.name!.text));
for (const logan of figures) for (const interruption of ['stop', 'paused', 'disabled', 'zero-scale']) check(`Interrupted Power ${interruption}: ${logan.name}`, () => {
  const { context: c, group, clock } = setup();
  runInNewContext(ts.transpile(intentHandlers.map(fn => fn.getText(ast)).join('\n'), { target: ts.ScriptTarget.ES2022 }), c);
  c.gameState.players.P1.character = 'magician';
  group.userData.playerId = 'P1';
  const rig = group.userData.wizardAnimation = logan.rig();
  let hits = 0;
  c.playLoganSpell('P1', 'arcane-bolt', target, false, () => hits++);
  rig.update(.05);
  const power = rig.actions[rig.current];
  assert.ok(rig.casting);
  if (interruption === 'stop') power.stop();
  if (interruption === 'paused') power.paused = true;
  if (interruption === 'disabled') power.enabled = false;
  if (interruption === 'zero-scale') power.setEffectiveTimeScale(0);
  for (let i = 0; i < 600; i++) {
    c.updateLoganPowerWaits(clock.now += 1000 / 60);
    for (const shot of c.loganAttackVisuals.splice(0)) shot.hit();
    rig.update(1 / 60, undefined, false, true);
  }
  assert.equal(hits, 1);
  assert.equal(rig.power, undefined);
  assert.equal(c.loganPowerWaits.size + c.loganCastingPlayers.size, 0);
  rig.mixer.stopAllAction();
  rig.mixer.uncacheRoot(logan.scene);
});

for (const reason of ['rig-replaced', 'new-cast', 'missing-lens']) check('Pocket Lens recoil ' + reason, () => {
  const { context: c, group } = setup();
  c.impactTriggeredCharacterMovements.set('lens', [{ playerId: 'P1', from: new THREE.Vector3(), to: target, duration: 1000 }]);
  let hits = 0;
  if (reason === 'missing-lens') {
    c.gameState.spellProjectiles = [{ id: 'lens', style: 'pocket-lens', targetId: 'stale' }];
    c.gameState.objects = [];
    c.syncPocketLensCasts();
  } else {
    const rig = { castTime: .04, reachedRelease: () => false, ownsCast: () => false };
    group.userData.fyrebanksAnimation = reason === 'new-cast' ? rig : {};
    c.fyrebanksCastCues.set('P1', [{ rig, startedAt: 0, queuedAt: 0, clip: 'Low_cut', pocketLensId: 'lens', points: [], impact: () => hits++ }]);
    c.updateFyrebanksCasts(100);
    assert.equal(c.movementAnimations.size, 0);
    c.updateFyrebanksCasts(1000);
    c.updateFyrebanksCasts(2000);
    assert.equal(hits, 1);
    assert.equal(c.fyrebanksCastCues.size, 0);
    assert.ok(c.movementAnimations.get('P1').startedAt < 950, 'Keep the lead time of the recoil');
  }
  assert.equal(c.impactTriggeredCharacterMovements.size, 0);
  assert.equal(c.movementAnimations.get('P1')?.to, target);
});

check('Repeated match resets drain effects and undo retains restored event ids', () => {
  const { context: c } = setup();
  let disposed = 0;
  for (let i = 0; i < 100; i++) {
    c.pendingDeathAnimationIds.add('P1');
    c.pendingDamageVisuals.set('dash', [damage()]);
    c.blessingPresentationQueues.set('P1', [{}]);
    c.impactTriggeredCharacterMovements.set('dash', [{}]);
    c.processedSpellProjectiles.add('projectile');
    c.preCombatFire.add('projectile');
    c.shizzleVisuals.set('P1', { dispose() { disposed++; } });
    c.objectCalloutBubbles.push({ element: { remove() { disposed++; } } });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.Texture() }));
    sprite.material.map!.addEventListener('dispose', () => disposed++);
    sprite.material.addEventListener('dispose', () => disposed++);
    c.scene.add(sprite);
    c.damageNumbers.push({ sprite });
    c.clearTransientVisuals(); c.clearTransientVisuals();
    assert.equal(c.scene.children.length + c.objectCalloutBubbles.length + c.preCombatFire.size + c.processedSpellProjectiles.size
      + c.pendingDeathAnimationIds.size + c.pendingDamageVisuals.size + c.blessingPresentationQueues.size + c.impactTriggeredCharacterMovements.size, 0);
  }
  assert.equal(disposed, 400);
  c.gameState.players.P1.manaConsumeEventId = 'mana';
  c.gameState.players.P1.stoicShellHealEventId = 'heal';
  c.gameState.spellProjectiles = [{ id: 'restored' }];
  c.resetSeriesMatchVisuals = c.clearTransientVisuals;
  c.lastCombatSummaryHtml = 'summary';
  c.resetPerkUndoVisuals();
  assert.ok(c.processedSpellProjectiles.has('restored') && c.processedManaConsumeEvents.has('mana') && c.processedStoicShellHeals.has('heal'));
});

check('Visual trace links the stalled action to queued movement and damage', () => {
  const { context: c, group } = setup();
  const trace = new FrameTrace();
  const mixer = new THREE.AnimationMixer(group);
  const clip = mixer.clipAction(new THREE.AnimationClip('Power', 5, [])).setLoop(THREE.LoopOnce, 1).play();
  group.userData.wizardAnimation = { mixer, actions: { Power: clip }, current: 'Power', power: { phase: 'playing' } };
  c.impactTriggeredCharacterMovements.set('hit-1', [{ playerId: 'P1' }]);
  c.pendingDamageVisuals.set('hit-1', [damage()]);
  c.loganPowerWaits.set('P1', { cardId: 'arcane-bolt', fallbackAt: 1000 });
  let signal;
  for (let i = 0; i <= 80; i++) signal ??= trace.observe(i * 20, 20, 1, {}, c.collectVisualTrace);
  assert.equal(trace.failures, 0);
  assert.equal(signal, 'mixer-stationary');
  const latest = trace.capture(signal, 0)!().windows.at(-1)!;
  assert.equal(latest.clips[0][2], 'Power');
  assert.deepEqual(latest.waits.map(row => row.slice(0, 3)), [['P1', 'power-raise', 'attack-1'], ['P1', 'movement-trigger', 'hit-1'], ['P1', 'damage-trigger', 'hit-1']]);
  c.loganPowerWaits.clear();
  c.characterIdleSlots = ['spectreAnimation'];
  group.userData.spectreAnimation = { mixer, actions: { Idle: clip }, current: 'Idle' };
  c.gameState.players.P1.hp = 0;
  trace.clear();
  for (let i = 0; i < 100; i++) assert.equal(trace.observe(i * 20, 20, 1, {}, c.collectVisualTrace), undefined);
  assert.equal(trace.failures, 0);
  assert.equal(trace.capture('review', 0)!().windows.at(-1)!.clips[0][10], 'hold');
});

check('A recovered board cannot wait for missing historical object and Pyrodash routes', () => {
  const { context: c, hits } = setup();
  c.queueTriggeredDamageVisual('7-pyrodash-42', damage());
  c.queueTriggeredDamageVisual('old-object-push', damage());
  c.impactTriggeredCharacterMovements.set('old-object-push', [{ playerId: 'P1', from: new THREE.Vector3(), to: target, duration: 800 }]);
  c.finishMissingObjectEvent('old-object-push', 'old-box', 200);
  c.finishMissingObjectEvent('old-object-push', 'old-box', 400);
  c.releaseCompletedEffectDamageVisuals(); c.releaseCompletedEffectDamageVisuals();
  assert.equal(hits.length, 2);
  assert.equal(c.pendingDamageVisuals.size + c.impactTriggeredCharacterMovements.size, 0);
  assert.equal(c.movementAnimations.get('P1').startedAt, 200);
  c.movementAnimations.set('P1', { pyrodash: true, animationId: '8-pyrodash-43' });
  c.queueTriggeredDamageVisual('8-pyrodash-43', { ...damage(), triggerRouteProgress: .7 });
  c.releaseCompletedEffectDamageVisuals();
  c.releaseRouteDamage('8-pyrodash-43', .699);
  assert.equal(hits.length, 2);
  c.releaseRouteDamage('8-pyrodash-43', .7);
  c.releaseRouteDamage('8-pyrodash-43', 1);
  assert.equal(hits.length, 3);
});

check('Movement route interpolation preserves intermediate contacts and final direction', () => {
  const { context: c } = setup();
  const from = new THREE.Vector3(), mid = new THREE.Vector3(2, 0, 1);
  const pos = new THREE.Vector3(), direction = new THREE.Vector3();
  for (const route of [[mid], [mid, target], [mid, new THREE.Vector3(NaN, 0, 0), target]]) {
    for (const t of [-1, 0, .25, .5, .75, 1, 1.2, NaN]) {
      const x = Number.isFinite(t) ? THREE.MathUtils.clamp(t, 0, 1) : 1;
      const a = x < .5 ? from : mid, b = x < .5 ? mid : target;
      assert.ok(c.moveAlongAnimationRoute(pos, from, target, route, t, direction));
      assert.ok(pos.equals(a.clone().lerp(b, x * 2 - (x >= .5 ? 1 : 0))));
      assert.ok(direction.equals(b.clone().sub(a)));
    }
  }
  assert.equal(c.moveAlongAnimationRoute(pos, from, from, [], .2), false);
});

check('Aura lookup skips deep imported bodies even when attachments are removed', () => {
  const { context: c, group } = setup();
  let visited = 0;
  for (let i = 0; i < 180; i++) {
    const bone = new THREE.Bone();
    bone.getObjectByProperty = () => { visited++; return undefined; };
    group.children[0].add(bone);
  }
  const aura = new THREE.Group(); aura.name = 'ManaOrbAura'; group.add(aura);
  for (let frame = 0; frame < 120; frame++) assert.equal(group.getObjectByName(aura.name), aura);
  assert.equal(visited, 21600);
  visited = 0;
  for (let frame = 0; frame < 120; frame++) assert.equal(c.rootAttachment(group, aura.name), aura);
  group.remove(aura);
  assert.equal(c.rootAttachment(group, aura.name), undefined);
  assert.equal(visited, 0);
});
assert.deepEqual(failures, []);
console.log('Visual queues passed: overlapping and interrupted spells, missing rigs/targets, late damage, recoil, 100 resets, trace and attachment lookup.');
