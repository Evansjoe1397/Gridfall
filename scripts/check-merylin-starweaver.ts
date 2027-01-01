import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { assetsForScene, STARTUP_CHARACTERS } from '../src/game-asset-catalog.ts';
import { MerylinAnimation, merylinMovementDuration } from '../src/merylinAnimation.ts';
import { merylinHitDirections } from '../src/merylinAttackFacing.ts';
import { CLASSIC_MERYLIN, fitStarweaverSwords, STARWEAVER_MERYLIN as RIG } from '../src/merylinRig.ts';
import { merylinHitSeconds, MerylinWeapons, type MerylinWeapon } from '../src/merylinWeapons.ts';
import { merylinLookFor, type GameStateWithMerylinLooks } from '../shared/merylin-look.ts';
import { applyCommand, createBestOfThreeState, createMultiplayerState, type GameState } from '../shared/game.ts';
import { clientSchemas } from '../shared/protocol.ts';
import { MatchReplayRecorder, ReplayCursor } from '../shared/match-replay.ts';
import { Lobby } from '../server/lobby.ts';
import { onlineView } from '../server/online-view.ts';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);
async function model(name: string) {
  const bytes = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
}
const [figure, classic, sting, excalibur, moonlight, lightbringer] = await Promise.all(
  ['merylin-starweaver', 'merylin-pendragon', 'sting', 'excalibur', 'moonlight', 'lightbringer'].map(model));

// One skinned body with every clip the rig names, and nothing it does not use.
assert.deepEqual(figure.animations.map(clip => clip.name).sort(), [...RIG.clips].sort());
assert.deepEqual(classic.animations.map(clip => clip.name), [...CLASSIC_MERYLIN.clips]);
const body = clone(figure.scene);
let triangles = 0;
body.traverse(child => { if (child instanceof THREE.Mesh) { assert.ok(child instanceof THREE.SkinnedMesh); triangles += child.geometry.index!.count / 3; } });
assert.ok(triangles < 165_000, `${triangles} triangles`);
const box = new THREE.Box3().setFromObject(body, true);
assert.ok(Math.abs(box.max.y - 2.5) < .08 && Math.abs(box.min.y) < .03, 'She stands on the board at the classic height, so her nameplate still fits.');

const mesh = (source: THREE.Object3D) => { let found!: THREE.Mesh; source.traverse(child => { found ??= child as THREE.Mesh; if (!(found instanceof THREE.Mesh)) found = undefined!; }); return found.clone(); };
const weapons: Record<MerylinWeapon, THREE.Object3D> = {
  frostmourne: classic.scene.getObjectByName('Weapon_Frostmourne')!.clone(true),
  sting: sting.scene.getObjectByName('Sting_Blade')!.clone(true), excalibur: excalibur.scene.getObjectByName('Excalibur_Blade')!.clone(true),
  moonlight: mesh(moonlight.scene), lightbringer: lightbringer.scene.getObjectByName('Lightbringer_Blade')!.clone(true),
};
const hand = body.getObjectByName('RightHand')!;
for (const [name, weapon] of Object.entries(weapons)) {
  if (name !== 'frostmourne') weapon.name = `Weapon_${name[0].toUpperCase()}${name.slice(1)}`;
  hand.add(weapon);
}
fitStarweaverSwords(body, weapons);
new MerylinWeapons(weapons.frostmourne, weapons.sting, weapons.excalibur, weapons.moonlight, weapons.lightbringer);

/** Every vertex of a sword, in the body's space. */
function blade(weapon: THREE.Object3D) {
  const points: THREE.Vector3[] = [];
  weapon.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const position = child.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 7) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld));
  });
  return points;
}
body.updateMatrixWorld(true);
const grip = body.getObjectByName('Grip')!.getWorldPosition(new THREE.Vector3());
const lengths: Record<MerylinWeapon, [number, number]> = { frostmourne: [1.4, 1.75], sting: [.75, 1], excalibur: [1.6, 2], moonlight: [1.55, 1.9], lightbringer: [1.3, 1.65] };
for (const [name, weapon] of Object.entries(weapons) as [MerylinWeapon, THREE.Object3D][]) {
  const points = blade(weapon);
  const size = Math.max(...points.map(p => p.distanceTo(grip))) + Math.max(...points.map(p => -p.clone().sub(grip).dot(new THREE.Vector3().setFromMatrixColumn(body.getObjectByName('Grip')!.matrixWorld, 1).normalize())));
  assert.ok(size > lengths[name][0] && size < lengths[name][1], `${name} is ${size.toFixed(2)} long`);
  // The palm closes around the handle, not beside it.
  const near = points.filter(p => p.distanceTo(grip) < .06);
  assert.ok(near.length > 3, `${name} misses the palm`);
}

// Each cut lands straight ahead at the moment the rules' presentation expects.
const measured: string[] = [];
const directions = merylinHitDirections(body, figure.animations, RIG);
for (const [name, angle] of Object.entries(directions)) {
  measured.push(`${name} lands ${THREE.MathUtils.radToDeg(angle).toFixed(0)} deg off centre`);
  assert.ok(Math.abs(angle) < .35, `${name} lands ${THREE.MathUtils.radToDeg(angle).toFixed(0)}° off`);
}
for (const weapon of Object.keys(weapons) as MerylinWeapon[]) {
  const state = new MerylinAnimation(clone(figure.scene), figure.animations, () => 0, RIG);
  state.attack(weapon);
  assert.equal(state.current, RIG.attackClip[weapon]);
  let time = 0;
  while (!state.hasSwingImpact && time < 3) { state.update(1 / 60); time += 1 / 60; }
  assert.ok(Math.abs(time - merylinHitSeconds(weapon)) < .035, `${weapon} hits at ${time}`);
  assert.ok(state.isAttacking);
  while (state.isAttacking && time < 4) { state.update(1 / 60); time += 1 / 60; }
  assert.ok(time < 2.6);
  state.update(1 / 60);
  assert.equal(state.current, 'Idle');
}

// Blades, boots and coat stay above the board throughout every clip.
const mixer = new THREE.AnimationMixer(body);
const feet = ['LeftFoot', 'RightFoot'].map(name => body.getObjectByName(name)!);
const point = new THREE.Vector3();
for (const clip of figure.animations) {
  mixer.stopAllAction();
  mixer.clipAction(clip).play();
  const held = Object.entries(weapons).filter(([name]) => clip.name === RIG.attackClip[name as MerylinWeapon] || /Wielding/.test(clip.name));
  for (let t = 0; t < clip.duration; t += clip.duration / 24) {
    mixer.setTime(t);
    body.updateMatrixWorld(true);
    for (const foot of feet) assert.ok(foot.getWorldPosition(point).y > .05, `${clip.name} sinks a foot at ${t.toFixed(2)}`);
    for (const [name, weapon] of held) {
      const low = Math.min(...blade(weapon).filter((_, i) => i % 9 === 0).map(p => p.y));
      assert.ok(low > -.02, `${clip.name} drives ${name} into the board at ${t.toFixed(2)} (${low.toFixed(2)})`);
    }
  }
}
// A planted foot moves backward at the speed the board carries her forward.
for (const [name, speed] of [['Casual_Walk', RIG.stanceSpeed.Casual_Walk], ['Walk_Wielding', RIG.stanceSpeed.Casual_Walk], ['Running', RIG.stanceSpeed.Running], ['Run_Wielding', RIG.stanceSpeed.Running]] as const) {
  mixer.stopAllAction();
  const clip = figure.animations.find(candidate => candidate.name === name)!;
  mixer.clipAction(clip).play();
  const z = [.06, .14].map(share => { mixer.setTime(clip.duration * share); body.updateMatrixWorld(true); return feet[0].getWorldPosition(new THREE.Vector3()).z; });
  const actual = (z[0] - z[1]) / (clip.duration * .08);
  measured.push(`${name} foot ${actual.toFixed(2)}/${speed.toFixed(2)}`);
  assert.ok(Math.abs(actual / speed - 1) < .16, `${name}: foot ${actual.toFixed(2)}, board ${speed.toFixed(2)}`);
}
for (const [squares, fast] of [[1, false], [1, true], [4, false]] as const) {
  const ratio = merylinMovementDuration(squares, fast, RIG) / merylinMovementDuration(squares, fast);
  assert.ok(ratio > .6 && ratio < 1.6, `Pace differs too much from the classic model: ${ratio.toFixed(2)}`);
}

// Gait, sword and performance choices.
const state = new MerylinAnimation(clone(figure.scene), figure.animations, () => .9, RIG);
const walk = { squares: 1, distance: 1.92, durationMs: 1600, elapsedMs: 100, bodyScale: 1, travelledDistance: .1 };
state.update(1 / 60, walk); assert.equal(state.current, 'Casual_Walk');
state.update(1 / 60, walk, false, true); assert.equal(state.current, 'Walk_Wielding');
state.update(1 / 60, { ...walk, squares: 3 }, false, true); assert.equal(state.current, 'Run_Wielding');
for (let i = 0; i < 30; i++) state.update(1 / 60, { ...walk, squares: 3 }, false, true);
assert.equal(state.actions.Casual_Walk.getEffectiveWeight(), 0, 'Earlier gaits finish blending out while she travels.');
assert.equal(state.actions.Run_Wielding.getEffectiveWeight(), 1);
state.update(1 / 60); assert.equal(state.current, 'Idle');
const seen = new Set<string>();
for (let i = 0; i < 75 * 10; i++) { state.update(.1); seen.add(state.current); }
assert.ok(seen.has('Alert') && seen.has('Moon_Waltz'));
const end = state.die(1000);
assert.ok(end > 3000 && state.current === 'Dead');
state.reset();
assert.equal(state.current, 'Idle');

// The extra download happens only for players who picked this model.
assert.ok(!assetsForScene(undefined, STARTUP_CHARACTERS).some(path => path.includes('starweaver')));
assert.deepEqual(assetsForScene(undefined, ['merylin-starweaver']), ['models/merylin-starweaver.glb']);

// Online, the choice travels with the match and never alters it.
const lobby = new Lobby({ format: 'bo3', seriesMode: 'duel' });
lobby.join('a'); lobby.join('b');
assert.equal(clientSchemas['set-merylin-look'].safeParse('starweaver').success, true);
assert.equal(clientSchemas['set-merylin-look'].safeParse('anything-else').success, false);
assert.equal(lobby.setMerylinLook('P1', 'classic'), false, 'Classic is already the default.');
assert.equal(lobby.setMerylinLook('P1', 'starweaver'), true);
assert.deepEqual(lobby.snapshot().merylinLooks, { P1: 'starweaver' });
lobby.confirm('P1', 'merylin');
const started = lobby.confirm('P2', 'merylin');
assert.ok('game' in started && started.game);
const match = started.game;
assert.equal(lobby.setMerylinLook('P2', 'starweaver'), false, 'The choice is fixed once the match starts.');
assert.equal(merylinLookFor(match, 'P1'), 'starweaver');
assert.equal(merylinLookFor(match, 'P2'), 'classic');
for (const seat of ['P1', 'P2', undefined] as const) assert.equal(merylinLookFor(onlineView(match, seat), 'P1'), 'starweaver', 'Opponents and replays see it.');
const series = createBestOfThreeState('duel', { P1: ['merylin', 'merylin'], P2: ['orkk', 'orkk'] }, true) as GameState & GameStateWithMerylinLooks;
series.series!.merylinLooks = { P1: 'starweaver' };
series.phase = 'finished'; series.winner = 'P1';
let next: GameState = series;
// The first command records the victory; both players then confirm.
for (const playerId of ['P1', 'P2', 'P1'] as const) {
  const result = applyCommand(next, { type: 'ready-series-match', playerId } as unknown as Parameters<typeof applyCommand>[1]);
  assert.ok(result.ok, result.ok ? '' : result.error);
  next = result.state;
}
assert.equal(next.series!.match, 2);
assert.equal(merylinLookFor(next, 'P1'), 'starweaver', 'Later series matches keep the model.');
const plain = createMultiplayerState({ P1: 'merylin', P2: 'orkk', P3: 'orkk' });
assert.equal(merylinLookFor(plain, 'P1'), 'classic');
const recorder = new MatchReplayRecorder('hotseat', () => 'starweaver-check');
recorder.capture(match);
const finished = structuredClone(match);
finished.phase = 'finished'; finished.winner = 'P1'; finished.combatReveal = null;
const replay = recorder.capture(finished);
assert.ok(replay);
assert.equal(merylinLookFor(new ReplayCursor(replay).state, 'P1'), 'starweaver', 'Replays show the model that played.');
console.log(`Starweaver Merylin: ${Math.round(triangles)} triangles, ${figure.animations.length} clips; swords, impacts, footing, syncing and defaults passed.\n${measured.join(', ')}`);
