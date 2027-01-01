import assert from 'node:assert/strict';
import { FIRE_SOUL_DESCRIPTION } from '../shared/game.ts';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { CARDS, CharacterIdSchema, applyCommand, cardDefinition, createHotseatTestState, createPipeTestState, createTrenchTestState, createBestOfThreeState, enablePerkMode, focusLensFyrePoints, FOCUS_LENS_DESCRIPTION, PYRO_CHARGES_DESCRIPTION, type CardTypeId, type GameCommand, type GameState } from '../shared/game.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FyrebanksAnimation, FYREBANKS_SCALE, FYREBANKS_RELEASE_SECONDS, IMMOLATE_CLIP, IMMOLATE_BEAM_END_SECONDS, POCKET_LENS_HAND_YAW, pocketLensSlideStartSeconds, POCKET_LENS_SLIDE_MS, fyrebanksGait, fyrebanksMovementDuration } from '../src/fyrebanksAnimation.ts';
import { FyrebanksFireBeam } from '../src/fyrebanksFireBeam.ts';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { updateFlameWardVisuals, disposeFlameWardVisuals } from '../src/flame-ward-visuals.ts';
import { FyrebanksPlayingFire } from '../src/fyrebanksPlayingFire.ts';
import { handFlameRadius } from '../src/fyrebanksHandFlame.ts';
import { FyrebanksDashFire } from '../src/fyrebanksDashFire.ts';
import { FYREBANKS_PILOT_CLIP, FYREBANKS_SHOVED_CLIP } from '../src/fyrebanksAnimation.ts';
import { FYREBANKS_SHOVED_MS } from '../shared/fyrebanks-dash.ts';
import { assetsForScene } from '../src/game-asset-catalog.ts';
import { characterStatusCards } from '../src/character-status-cards.ts';

function setup(range = 2, distance = 1, stack = true, defense: CardTypeId = 'defend-1'): GameState {
  const state = createHotseatTestState(true, 'fyrebanks', 2, 'shinobi');
  Object.assign(state, { phase: 'active', activePlayerId: 'P1', objects: [], elevations: {}, simultaneousCombatStack: stack });
  for (const player of Object.values(state.players)) { player.hand = []; player.deck = []; player.discard = []; player.spellEcho = [null, null, null]; }
  state.players.P1.attackRange = range; state.players.P1.position = { x: 2, y: 1 };
  state.players.P2.position = { x: 2 + distance, y: 1 };
  state.players.P1.hand = [{ instanceId: 'attack', cardId: 'arch-beam' }];
  state.players.P2.hand = [{ instanceId: 'defense', cardId: defense }];
  return state;
}
function step(state: GameState, command: GameCommand): GameState {
  const result = applyCommand(state, command);
  assert.ok(result.ok, `${command.type}: ${result.ok ? '' : result.error}`);
  return JSON.parse(JSON.stringify(result.state));
}
const attack = (state: GameState) => step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' });
function defend(state: GameState, heated = false): GameState {
  state = step(state, { type: 'defend', playerId: 'P2', cardInstanceId: 'defense' });
  while (state.phase === 'choosing-combat-stack') {
    const selections = (state as any).combatStackSelections ?? {};
    const playerId = selections.P1 === undefined ? 'P1' : 'P2';
    state = step(state, { type: 'combat-stack-choice', playerId, cardInstanceId: heated && playerId === 'P2' ? 'heated' : null });
  }
  return state;
}
function acknowledged(state: GameState): GameState {
  state = step(state, { type: 'ack-combat', playerId: 'P1' });
  return step(state, { type: 'ack-combat', playerId: 'P2' });
}
const burning = (state: GameState) => state.players.P2.hand.filter((card) => card.cardId === 'burning').length;
assert.equal(CharacterIdSchema.safeParse('fyrebanks').success, true, 'Online character selection accepts Fyrebanks.');
assert.equal(cardDefinition({ instanceId: '', cardId: 'arch-beam' }).value, 0);
assert.equal(cardDefinition({ instanceId: '', cardId: 'arch-beam' }).effectText, 'Before combat: +FP to Attack. Apply Burning to target after combat.');
assert.equal(CARDS.filter((card) => card.id === 'arch-beam').length, 1);
assert.deepEqual(characterStatusCards('fyrebanks').map((card) => card.id), ['burning', 'headache']);

for (const create of [() => createHotseatTestState(true, 'fyrebanks', 2, 'fyrebanks'), () => createHotseatTestState(true, 'fyrebanks', 3), () => createPipeTestState(true, 'fyrebanks', 'fyrebanks'), () => createTrenchTestState(true, 'fyrebanks', 'fyrebanks')]) {
  const state = create(); const player = state.players.P1;
  assert.equal(player.name, 'Fyrebanks'); assert.equal(player.maxHp, 16); assert.equal(player.hp, 16);
  assert.equal(player.moveRange, 2); assert.equal(player.attackRange, 2);
  for (const fighter of Object.values(state.players).filter((entry) => entry.character === 'fyrebanks')) {
    assert.equal(fighter.hand.length, 3, 'Normal opening Hand: the base Perk plus two random Cards.');
    assert.equal(fighter.hand[0].cardId, 'evocation', 'Evocation is always the base Perk in Hand.');
    assert.equal(fighter.deck.length, 6);
    const pool = [...fighter.hand, ...fighter.deck];
    assert.deepEqual(pool.map((card) => card.cardId).sort(), ['dragon-claws', 'pyrodash', 'arch-beam', 'block-with-flames', 'fire-shield', 'counterflame', 'evocation', 'flame-ward', 'lens'].sort(), 'Exactly the nine specified base Cards, once each.');
    for (const kind of ['attack', 'defend', 'perk']) assert.equal(pool.filter((card) => cardDefinition(card).kind === kind).length, 3);
    assert.equal(new Set(pool.map((card) => card.instanceId)).size, 9);
  }
  enablePerkMode(state); assert.equal(player.perkMode?.remaining.length, 8, 'Perk Mode includes the two sidelined base Perks and six phase Cards.');
}
const series = createBestOfThreeState('duel', { P1: ['fyrebanks', 'fyrebanks'], P2: ['fyrebanks', 'fyrebanks'] }, true);
assert.equal(series.players.P1.character, 'fyrebanks');
assert.equal(series.phase, 'choosing-focus', 'Completed Fyrebanks enters normal Focus setup in series.');

let cases = 0;
for (const stack of [false, true]) for (const range of [1, 2, 3, 4, 5]) for (let distance = 1; distance <= range; distance++) {
  const expected = Math.min(3, range - distance + 1);
  let state = setup(range, distance, stack);
  assert.equal(focusLensFyrePoints(state, state.players.P1, state.players.P2.position), expected);
  state = attack(state);
  assert.equal(state.pendingAttack?.fyrePoints, expected);
  assert.equal(state.pendingAttack?.attackValue, 0, 'The bonus belongs to the before-combat effect.');
  state = defend(state);
  assert.equal(state.combatReveal?.attackTotal, expected);
  assert.ok(state.combatReveal?.attackModifiers?.some((modifier) => modifier.value === expected && modifier.source === 'Arch Beam · Focus Lens FP'));
  assert.equal(burning(state), 0, 'After-combat Burning waits for acknowledgement.');
  state = acknowledged(state);
  assert.equal(burning(state), 1, 'Burning applies whether the Attack wins, ties, or loses.');
  assert.equal(state.pendingAttack, null, 'FP ends with this combat.');
  assert.equal((state.players.P1 as any).fyrePoints, undefined, 'There is no stored FP resource.');
  cases++;
}
for (const stack of [false, true]) {
  for (const defense of ['block', 'spellblock', 'decisive-block', 'tomb-block', 'da-blokk', 'blessed-block'] as CardTypeId[]) {
    const state = acknowledged(defend(attack(setup(3, 1, stack, defense))));
    assert.equal(burning(state), 0, `${defense} cancels Arch Beam's after-combat Burning.`);
    assert.ok(!state.log.some((entry) => entry.includes('Focus Lens applied')), `${defense} cancels Arch Beam's +FP effect.`);
  }
  let state = setup(3, 1, stack);
  state.players.P1.traitBlocked = true;
  state = defend(attack(state)); assert.equal(state.combatReveal?.attackTotal, 0);
  state = acknowledged(state); assert.equal(burning(state), 1, 'Blocking the Trait does not cancel the Card Burning effect.');

  state = setup(3, 1, stack);
  state.players.P1.hand.push({ instanceId: 'negative', cardId: 'exhaust' });
  state = defend(attack(state)); assert.equal(state.combatReveal?.attackTotal, 2, 'Exhaust still reduces the upgraded Attack.');

  state = attack(setup(2, 1, stack)); state.players.P1.attackRange = 5;
  state = defend(state); assert.equal(state.combatReveal?.attackTotal, 2, 'FP uses the maximum Range captured at declaration.');

  state = setup(3, 1, stack, 'defend-1');
  state.players.P1.hand.push({ instanceId: 'next', cardId: 'arch-beam' });
  state = acknowledged(defend(attack(state)));
  state.players.P2.position = { x: 5, y: 1 }; state.players.P2.hand.push({ instanceId: 'defense', cardId: 'defend-1' });
  state = step(state, { type: 'attack', playerId: 'P1', cardInstanceId: 'next', targetId: 'P2' });
  assert.equal(state.pendingAttack?.fyrePoints, 1, 'The next Attack recalculates FP with no carryover.');

  state = setup(3, 1, stack); state.players.P2.hand.push({ instanceId: 'heated', cardId: 'heated-debate' });
  state = defend(attack(state), true);
  assert.equal(state.combatReveal?.attackTotal, 3, 'Post-combat cancellation preserves the earlier FP bonus.');
  assert.equal(burning(acknowledged(state)), 0, 'Heated Debate cancels after-combat Burning.');
}
let invalid = setup(2, 3);
assert.equal(applyCommand(invalid, { type: 'attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'P2' }).ok, false);
assert.equal(focusLensFyrePoints(invalid, invalid.players.P1, invalid.players.P2.position), 0);
invalid = setup(); invalid.players.P1.onceUponRangeBonus = 1;
assert.equal(focusLensFyrePoints(invalid, invalid.players.P1, invalid.players.P2.position), 3, 'Effective maximum Range upgrades boost FP.');

const replica = setup(3, 3);
replica.players.P2.character = 'spectre';
replica.objects = [{ id: 'replica', kind: 'spectre-replica', name: 'Replica', hp: 999, maxHp: 999, ownerId: 'P2', position: { x: 3, y: 1 } }];
const declaredReplica = step(replica, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'replica', targetKind: 'replica', origin: 'spectre' });
assert.equal(declaredReplica.pendingAttack?.fyrePoints, 3, 'FP uses the targeted body, not the distant replica owner.');
assert.equal(defend(declaredReplica).combatReveal?.attackTotal, 3);
replica.players.P1.hand.push({ instanceId: 'exhaust', cardId: 'exhaust' });
const exhaustedReplica = step(replica, { type: 'spectre-attack', playerId: 'P1', cardInstanceId: 'attack', targetId: 'replica', targetKind: 'replica', origin: 'spectre' });
assert.equal(defend(exhaustedReplica).combatReveal?.attackTotal, 2, 'Exhaust applies before deferred FP on replica-targeted Attacks too.');

const modelPath = 'models/crimson-archmage.glb';
const blockPath = 'models/fyrebanks-block.glb';
const immolatePath = 'models/fyrebanks-cast-2.glb';
const dashPaths = ['models/fyrebanks-pilot.glb', 'models/fyrebanks-shoved.glb'];
assert.deepEqual(assetsForScene(undefined, ['fyrebanks']), [modelPath, blockPath, immolatePath, ...dashPaths]);
const bytes = readFileSync(new URL(`../public/${modelPath}`, import.meta.url));
assert.ok(bytes.length < 5 * 1048576);
const loader = new GLTFLoader();
installHeadlessTextures(loader);
const asset = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
assert.ok(!asset.animations.some(clip => clip.name === 'Alert'), 'The game model excludes Alert.');
const model = asset.scene;
model.scale.setScalar(FYREBANKS_SCALE);
const blockBytes = readFileSync(new URL(`../public/${blockPath}`, import.meta.url));
const block = await loader.parseAsync(blockBytes.buffer.slice(blockBytes.byteOffset, blockBytes.byteOffset + blockBytes.byteLength), '');
const immolateBytes = readFileSync(new URL(`../public/${immolatePath}`, import.meta.url));
const immolate = await loader.parseAsync(immolateBytes.buffer.slice(immolateBytes.byteOffset, immolateBytes.byteOffset + immolateBytes.byteLength), '');
const [immolateClip] = immolate.animations;
assert.equal(immolateClip.name, IMMOLATE_CLIP);
assert.ok(Math.abs(immolateClip.duration - 100 / 30) < 1e-6);
assert.ok(immolateClip.tracks.every(track => track.times[0] === 0 && model.getObjectByName(track.name.split('.')[0])));
const [pilot, shoved] = await Promise.all(dashPaths.map(async path => {
  const data = readFileSync(new URL(`../public/${path}`, import.meta.url));
  const gltf = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  assert.ok(gltf.animations[0].tracks.every(track => model.getObjectByName(track.name.split('.')[0])));
  assert.equal(gltf.scene.getObjectsByProperty('isMesh', true).length, 0);
  return gltf.animations[0];
}));
assert.equal(pilot.name, FYREBANKS_PILOT_CLIP);
assert.equal(shoved.name, FYREBANKS_SHOVED_CLIP);
assert.ok(shoved.tracks.every(track => track.times[0] === 0));
assert.equal(Math.max(...shoved.tracks.map(track => track.times.length)), 77, 'Shoved drops the first 20 authored samples.');
assert.ok(Math.abs(shoved.duration * 1000 - FYREBANKS_SHOVED_MS) < .001);
const animation = new FyrebanksAnimation(model, [...asset.animations, ...block.animations, ...immolate.animations, pilot, shoved]);
const dashHips = animation.dashHips!;
const idleHips = dashHips.position.clone();
animation.updateDash(.2);
const pilotHips = dashHips.position.clone();
assert.ok(idleHips.distanceTo(pilotHips) > .1);
animation.updateDash(pilot.duration);
assert.ok(dashHips.position.distanceTo(pilotHips) < 1e-5, 'Pilot loops at the authored duration.');
animation.updateDash(0, shoved.duration);
const shovedPosition = dashHips.position.clone();
assert.ok(shovedPosition.distanceTo(pilotHips) > .01, 'Shoved samples its own pose.');
animation.update(0, false);
assert.ok(dashHips.position.distanceTo(idleHips) < 1e-5, 'Returning from Dash restores Idle.');
const head = model.getObjectByName('mixamorigHead')!;
animation.update(.2, false, undefined, false, true, true);
const stillHead = head.quaternion.clone();
for (let i = 0; i < 100; i++) animation.update(.1, false, undefined, false, true, true);
assert.ok(head.quaternion.angleTo(stillHead) < 1e-4, 'The head stays still during combat.');

const trailScene = new THREE.Scene();
const dashFire = new FyrebanksDashFire(trailScene);
const dasher = new THREE.Group();
dashFire.emit(dasher, 0);
dasher.position.z = 2;
dashFire.emit(dasher, 120);
dashFire.update(120);
const particles = trailScene.children[0] as THREE.InstancedMesh;
assert.ok(particles.count >= 8, 'A dash leaves multiple world-space flames along the route.');
dashFire.extinguish(dasher, 125);
dashFire.update(400);
assert.equal(particles.count, 10, 'Only the smoke puff remains when the flame dies.');
dashFire.update(1400);
assert.equal(particles.count, 0);
dashFire.dispose();
assert.equal(trailScene.children.length, 0);
const blockClip = block.animations.find(clip => clip.name === 'Fyrebanks Block')!;
assert.ok(blockClip.duration > 0);
assert.ok(blockClip.tracks.every(track => model.getObjectByName(track.name.split('.')[0])));
animation.startCast('Fyrebanks Block');
assert.ok(animation.reachedRelease('Fyrebanks Block'));
assert.equal(animation.castTime, 0);
animation.cancelCast();
assert.deepEqual([1, 2, 3, 5].map(squares => fyrebanksGait(squares)), ['Look_around_walk', 'Look_around_walk', 'Running', 'Running']);
for (const squares of [1, 2]) {
  assert.equal(fyrebanksGait(squares, true), 'Running', 'Short Dash routes must run.');
  assert.equal(fyrebanksMovementDuration(squares, undefined, true), squares * 350);
}
animation.update(.8, false, { squares: 1, travelledDistance: 1.92 });
const hips = model.getObjectByName('mixamorigHips')!;
assert.ok(Math.abs(hips.getWorldPosition(new THREE.Vector3()).z) < .3, 'Walking must not add its authored root travel to board movement.');
assert.ok(Math.abs(fyrebanksMovementDuration(1, Math.SQRT2 * 1.92) / fyrebanksMovementDuration(1) - Math.SQRT2) < 1e-10);
assert.equal(fyrebanksMovementDuration(3), 1050);

const walkTrack = asset.animations.find(clip => clip.name === 'Look_around_walk')!.tracks.find(track => track.name === 'mixamorigHips.position')!;
const worldWalkDistance = (frame: number) => (walkTrack.values[3 * frame + 2] - walkTrack.values[2]) * FYREBANKS_SCALE;
const walker = new THREE.Group();
walker.add(model);
for (const [toeName, firstFrame, lastFrame] of [
  ['LeftToeBase', 2, 12], ['RightToeBase', 18, 30], ['LeftToeBase', 35, 44],
] as const) {
  const toe = model.getObjectByName(`mixamorig${toeName}`)!;
  const firstPosition = new THREE.Vector3();
  for (let frame = firstFrame; frame <= lastFrame; frame++) {
    const travelledDistance = worldWalkDistance(frame);
    walker.position.z = travelledDistance;
    animation.update(frame % 2 ? .05 : .001, false, { squares: 2, travelledDistance });
    const position = toe.getWorldPosition(new THREE.Vector3());
    if (frame === firstFrame) firstPosition.copy(position);
    assert.ok(Math.abs(position.z - firstPosition.z) < .09, `${toeName} should stay planted at walking frame ${frame}`);
  }
}
walker.position.z = 0;
for (const squares of [1, 2]) {
  animation.update(.15, false, { squares, travelledDistance: 0, fastRun: true });
  assert.equal(animation['current']?.getClip().name, 'Running', 'Dash must play the running clip even on short routes.');
}
animation.update(.1, false, { squares: 1, travelledDistance: .2 });
assert.equal(animation['current']?.getClip().name, 'Look_around_walk', 'Ordinary short movement still walks after Dash.');
const immolateRelease = FYREBANKS_RELEASE_SECONDS[IMMOLATE_CLIP];
assert.equal(immolateRelease, 34 / 30);
assert.equal(IMMOLATE_BEAM_END_SECONDS, 79 / 30);
animation.startCast(IMMOLATE_CLIP);
animation.update(33 / 30, false);
assert.ok(!animation.reachedRelease(IMMOLATE_CLIP));
animation.update(.2, false);
assert.ok(animation.reachedRelease(IMMOLATE_CLIP));
assert.ok(Math.abs(animation.castTime - immolateRelease) < 1e-8, 'A long tick samples the exact release pose.');
const immolateBeam = new FyrebanksFireBeam();
const immolateTarget = new THREE.Vector3(0, 1.25, 4);
immolateBeam.start(0, () => animation.immolateMuzzle(), [immolateTarget], {
  durationMs: (IMMOLATE_BEAM_END_SECONDS - immolateRelease) * 1000,
  elapsedMs: () => (animation.castTime - immolateRelease) * 1000,
});
const firstOrigin = immolateBeam.group.children[0].position.clone();
for (const frame of [35, 80]) {
  animation.update((frame - 1) / 30 - animation.castTime, false);
  assert.ok(immolateBeam.update(frame * 1000), `Beam is active at animation frame ${frame}.`);
  const palms = ['Left', 'Right'].map(side => model.getObjectByName(`mixamorig${side}Hand`)!.getWorldPosition(new THREE.Vector3())
    .lerp(model.getObjectByName(`mixamorig${side}HandMiddle4`)!.getWorldPosition(new THREE.Vector3()), .5));
  const origin = immolateBeam.group.children[0];
  assert.ok(origin.position.distanceTo(palms[0].lerp(palms[1], .5)) < 1e-6);
  assert.ok(origin.position.z > 1, 'The beam starts in front of the caster, between the extended hands.');
  assert.ok(new THREE.Vector3(0, origin.scale.y, 0).applyQuaternion(origin.quaternion).add(origin.position).distanceTo(immolateTarget) < 1e-6);
}
assert.ok(firstOrigin.distanceTo(immolateBeam.group.children[0].position) > .01, 'The beam follows the hands through the cast.');
animation.update(1 / 30, false);
assert.ok(!immolateBeam.update(81000), 'The sustained beam ends after frame 80.');
immolateBeam.stop();
animation.cancelCast();

const handFire = new FyrebanksPlayingFire(model);
handFire.update(.4, 2);
for (const [index, side] of ['Left', 'Right'].entries()) {
  const wrist = model.getObjectByName(`mixamorig${side}Hand`)!.getWorldPosition(new THREE.Vector3());
  const tip = model.getObjectByName(`mixamorig${side}HandMiddle4`)!.getWorldPosition(new THREE.Vector3());
  const center = handFire.group.children[index].getWorldPosition(new THREE.Vector3());
  assert.ok(center.distanceTo(wrist.lerp(tip, .6)) < 1e-6);
  assert.ok(handFire.group.children[index].scale.x > .1);
}
walker.position.x = .25;
handFire.update(.45, 2);
const trail = handFire.group.children[2] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
assert.equal(trail.geometry.drawRange.count, 12, 'Each hand leaves one ribbon segment.');
assert.equal(trail.material.blending, THREE.NormalBlending, 'Overlaps must not add brightness.');
const profile = trail.geometry.getAttribute('profile');
const widthAtHand = Math.abs(profile.getX(0));
assert.ok(Math.abs(widthAtHand / (handFlameRadius * handFire.group.children[0].scale.x) - 1) < .05,
  'The trail starts at the full visible width of the ball.');
const fresh = profile.getZ(0);
handFire.update(.78, 2);
assert.equal(trail.geometry.drawRange.count, 12, 'The path remains visible after the old .24-second lifetime.');
assert.ok(profile.getZ(0) > 0 && profile.getZ(0) < fresh, 'The path dims while the hands are stationary.');
handFire.update(1.11, 2);
assert.equal(trail.geometry.drawRange.count, 0, 'Old path samples expire.');
walker.position.x = .35;
handFire.update(1.16, 2);
walker.position.x = .45;
handFire.update(1.21, 2);
assert.equal(trail.geometry.drawRange.count, 24);
assert.deepEqual(Array.from(trail.geometry.index!.array.slice(0, 12)), [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5],
  'Consecutive segments share both edges at the joint.');
assert.ok(profile.getZ(0) > profile.getZ(2) && profile.getZ(2) > profile.getZ(4));
handFire.dispose();
walker.position.x = 0;
const playing = asset.animations.find(clip => clip.name === 'Fyrebanks Playing');
assert.ok(playing);
animation.updatePreview(.4);
const previewFire = model.getObjectByName('FyrebanksPlayingFire');
assert.ok(previewFire && previewFire.children[0].scale.x > .1, 'The preview starts Playing with hand fire.');
animation.updatePreview(.05);
assert.ok((previewFire.children[2] as THREE.Mesh).geometry.drawRange.count > 0, 'Animated hands leave fire trails.');
animation.updatePreview(playing.duration);
animation.updatePreview(.4);
const loopFire = model.getObjectByName('FyrebanksPlayingFire');
assert.equal(previewFire.parent, null, 'The next loop clears the previous trails.');
assert.ok(loopFire && loopFire.children[0].scale.x > .1, 'The preview restarts the clip and its fire.');
for (const [clip, release] of [['Fyrebanks Cast', 1.2], ['Finger', 36 / 30], ['Cast_6', 40 / 30], ['Low_cut', 29 / 30], ['Fyrebanks Dragon Claws', 64 / 30], ['Fyrebanks Evocation', 22 / 30]] as const) {
  animation.startCast(clip);
  animation.update(release - .001, false);
  assert.equal(animation.reachedRelease(clip), false);
  animation.update(.001, false);
  assert.equal(animation.reachedRelease(clip), true);
  if (clip === 'Fyrebanks Cast') {
    const fire = model.getObjectByName('FyrebanksPlayingFire');
    assert.ok(fire && fire.children.slice(0, 2).every(palm => palm.scale.x > .1), 'Evocation lights both palms at release.');
  }
  if (clip === 'Low_cut') {
    assert.equal(POCKET_LENS_SLIDE_MS, 1000);
    for (const [targetYaw, length] of [[Math.PI / 2, 1.92], [Math.PI / 4, 1.92 * Math.SQRT2], [Math.PI / 4, 3 * 1.92 * Math.SQRT2]]) {
      walker.rotation.y = targetYaw - POCKET_LENS_HAND_YAW;
      const start = pocketLensSlideStartSeconds(length);
      assert.ok(start > 0 && start < release);
      const distance = length * (release - start) * 1000 / POCKET_LENS_SLIDE_MS;
      walker.position.set(-Math.sin(targetYaw) * distance, 0, -Math.cos(targetYaw) * distance);
      const tip = model.getObjectByName('mixamorigRightHandMiddle4')!.getWorldPosition(new THREE.Vector3());
      assert.ok(Math.hypot(tip.x, tip.z) < .01, 'The hand is over the vacated Lens square at frame 30.');
    }
    walker.position.set(0, 0, 0);
    walker.rotation.y = 0;
    animation.startCast('Low_cut');
    let previousHip: THREE.Vector3 | undefined;
    for (let frame = 1; frame <= 65; frame++) {
      animation.update(1 / 30, false);
      walker.position.z = -(1.92 * frame / 30);
      const currentHip = hips.getWorldPosition(new THREE.Vector3());
      if (previousHip && frame > 5) {
        assert.ok(Math.abs(currentHip.x - previousHip.x) < .001);
        assert.ok(Math.abs(previousHip.z - currentHip.z - 1.92 / 30) < .001,
          `The visible mage slides at constant speed through release, frame ${frame}.`);
      }
      previousHip = currentHip;
    }
    walker.position.z = 0;
  }
  if (clip === 'Finger') {
    const index = model.getObjectByName('mixamorigRightHandIndex4')!.getWorldPosition(new THREE.Vector3());
    const middle = model.getObjectByName('mixamorigRightHandMiddle4')!.getWorldPosition(new THREE.Vector3());
    assert.ok(animation.muzzle().distanceTo(index.clone().lerp(middle, .5)) < 1e-6);
    assert.ok(animation.muzzle().z > 1, 'Frame 36 extends the casting hand forward.');
  }
  if (clip === 'Fyrebanks Evocation') {
    const anchor = animation.wardAnchor;
    assert.ok(anchor);
    updateFlameWardVisuals(walker, 3, release * 1000, anchor);
    const shield = walker.getObjectByName('FlameWardShield')!;
    const relative = shield.getWorldPosition(new THREE.Vector3()).sub(anchor.getWorldPosition(new THREE.Vector3()));
    assert.ok(Math.hypot(relative.x, relative.z) < 1e-6 && relative.y > .6, 'The ward floats over the animated hat at frame 23.');
    disposeFlameWardVisuals(walker);
  }
}
assert.ok(animation.die(1000) > 3900);
animation.update(3, true);
assert.ok(hips.getWorldPosition(new THREE.Vector3()).y < .5, 'Dead reaches and holds the authored ground pose.');

// Run the production trait composer to verify the badge, tooltip and combat-only FP display.
const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('main.ts', main, ts.ScriptTarget.Latest, true);
const browserFunction = parsed.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === 'characterBrowserCards')!;
const browserCode = ts.transpileModule(browserFunction.getText(parsed), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const browserCards = runInNewContext(browserCode + '\ncharacterBrowserCards;', { CARDS, characterStatusCards }) as (character: string, kind: string) => typeof CARDS;
const uniqueIds = ['arch-beam', 'dragon-claws', 'evocation', 'flame-ward', 'pyrodash', 'block-with-flames', 'fire-shield', 'lens', 'counterflame', 'pocket-lens', 'wall-of-fire', 'breezy', 'immolate-improved', 'fyrestarter', 'ray-of-fire'].sort();
assert.deepEqual(['attack', 'defend', 'perk', 'combat'].flatMap((kind) => Array.from(browserCards('fyrebanks', kind), (card) => card.id)).sort(), uniqueIds, 'Character browser retains all authored Cards, including Cards outside the base deck, without default or unrelated Cards.');
const composer = parsed.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === 'playerAbilityIcon')!;
const gameState = attack(setup(3));
const code = ts.transpileModule(composer.getText(parsed), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const render = runInNewContext(code + '\nplayerAbilityIcon;', { gameState, CHARACTER_SELECT_INFO: { fyrebanks: { trait: 'Fire Points' } }, FOCUS_LENS_DESCRIPTION, PYRO_CHARGES_DESCRIPTION, FIRE_SOUL_DESCRIPTION, gameIcon: (name: string) => `<img data-icon="${name}">`, escapeHtml: (value: string) => value }) as (player: GameState['players']['P1']) => string;
const traitHtml = render(gameState.players.P1);
assert.match(traitHtml, /data-icon="fire-points"/); assert.match(traitHtml, /Fire Points · 3 FP/);
assert.match(traitHtml, /data-icon="pyro-charges"/); assert.match(traitHtml, /data-icon="fire-soul"/);
assert.equal((traitHtml.match(/class="trait-icon /g) ?? []).length, 3);
for (const description of [FOCUS_LENS_DESCRIPTION, PYRO_CHARGES_DESCRIPTION, FIRE_SOUL_DESCRIPTION]) assert.ok(traitHtml.includes(description));
const blockedHtml = render({ ...gameState.players.P1, traitBlocked: true });
assert.match(blockedHtml, /Fire Points · Trait Blocked/); assert.match(blockedHtml, /Fire Soul · Trait Blocked/);
gameState.pendingAttack = null; assert.match(render(gameState.players.P1), /No FP is stored/);
console.log(`Fyrebanks checks passed: Hotseat setup, ${cases} Range/distance combats, FP timing/cancellation, Burning, replicas, model and HUD.`);
