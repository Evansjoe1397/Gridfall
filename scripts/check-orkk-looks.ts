import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { assetsForScene, GAME_MODEL_PATHS, STARTUP_CHARACTERS } from '../src/game-asset-catalog.ts';
import { stabilizeOrkkHeldProps } from '../src/orkkHeldProps.ts';
import { prepareOrkkLook } from '../src/orkkLookModel.ts';
import { installOrkkRageEyes } from '../src/orkkRageEyes.ts';
import { portraitDamageDesign } from '../src/hud-portrait-damage.ts';
import { ORKK_LOOKS, orkkLookFor, type GameStateWithOrkkLooks } from '../shared/orkk-look.ts';
import { applyCommand, createBestOfThreeState, createMultiplayerState, type GameState } from '../shared/game.ts';
import { clientSchemas } from '../shared/protocol.ts';
import { MatchReplayRecorder, ReplayCursor } from '../shared/match-replay.ts';
import { Lobby } from '../server/lobby.ts';
import { onlineView } from '../server/online-view.ts';

const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, fillStyle: '' };
(globalThis as any).document ??= { createElement: () => ({ getContext: () => context }) };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);
async function load(name: string) {
  const bytes = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
}
/** The steps attachDaOrkhModel takes before anything is animated. */
function figure(asset: Awaited<ReturnType<typeof load>>, clips = asset.animations) {
  const model = clone(asset.scene) as THREE.Group;
  model.scale.setScalar(1.6);
  stabilizeOrkkHeldProps(model);
  model.traverse(child => { if (child instanceof THREE.Mesh) child.castShadow = child.receiveShadow = true; });
  prepareOrkkLook(model);
  return { model, mixer: new THREE.AnimationMixer(model), clips };
}
/** Highest posed vertex the health bar is placed above. */
function healthTop(model: THREE.Group) {
  let top = -Infinity;
  const point = new THREE.Vector3();
  model.updateMatrixWorld(true);
  model.traverse(part => {
    if (!(part instanceof THREE.Mesh) || part.userData.ignoreForHealthHeight) return;
    if (part instanceof THREE.SkinnedMesh) part.skeleton.update();
    for (let i = 0; i < part.geometry.getAttribute('position').count; i += 3) top = Math.max(top, part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld).y);
  });
  return top;
}
const looks = ORKK_LOOKS.filter(look => look !== 'classic');
const [classicAsset, ...assets] = await Promise.all(['da-orkh-optimized-skill03', ...looks.map(look => `da-orkh-${look}`)].map(load));
const classic = figure(classicAsset);
const idle = (rig: ReturnType<typeof figure>) => {
  rig.mixer.stopAllAction();
  rig.mixer.clipAction(rig.clips.find(clip => clip.name === 'DaOrkh_Idle_With_Shield')!).play();
  rig.mixer.setTime(0);
};
idle(classic);
const classicTop = healthTop(classic.model);
const tracked = ['Scepter_Core_Socket', 'Shield_Release_Socket', 'Ironbound_Obelisk', 'LeftHand', 'RightHand', 'LeftToeBase', 'Head'];
const summary: string[] = [];

for (const [index, look] of looks.entries()) {
  const asset = assets[index], rig = figure(asset, classic.clips);
  // The classic file holds the only copy of every clip, so a new one reaches all looks.
  assert.equal(asset.animations.length, 0, `${look} must not carry its own clips`);
  for (const clip of classic.clips) for (const track of clip.tracks) {
    assert.ok(rig.model.getObjectByName(track.name.split('.')[0]), `${look} has the bone ${track.name}`);
  }
  // The Rage core, shield release and hands stay where the effects expect them.
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  rig.clips.forEach((clip, i) => {
    for (const one of [rig, classic]) { one.mixer.stopAllAction(); one.mixer.clipAction(one.clips[i]).play(); }
    for (let t = 0; t < clip.duration; t += clip.duration / 12) {
      for (const one of [rig, classic]) { one.mixer.setTime(t); one.model.updateMatrixWorld(true); }
      for (const name of tracked) {
        const here = rig.model.getObjectByName(name), there = classic.model.getObjectByName(name);
        assert.ok(here && there, `${look} keeps ${name}`);
        assert.ok(here.getWorldPosition(a).distanceTo(there.getWorldPosition(b)) < 1e-4, `${look}: ${name} in ${clip.name}`);
      }
    }
  });
  // Glass must not shade his eyes, and every look is a wizard with spectacles.
  assert.ok(rig.model.getObjectByName('Orkk_Spectacles'));
  let glass = 0, triangles = 0;
  rig.model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    triangles += child.geometry.index!.count / 3;
    if ((child.material as THREE.Material).transparent) { glass++; assert.equal(child.castShadow, false); }
    if (child instanceof THREE.SkinnedMesh) assert.equal(child.frustumCulled, child.name === 'Da_Orkh');
  });
  assert.ok(glass > 0);
  assert.ok(triangles < 100_000, `${look}: ${triangles} triangles`);
  // Rage lights both eyes.
  const eyes = installOrkkRageEyes(rig.model);
  assert.equal(rig.model.getObjectByName('OrkkRageEyeGlow')!.children.length, 2);
  eyes.setRage(8);
  idle(rig);
  eyes.update(0);
  const head = rig.model.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
  for (const halo of rig.model.getObjectByName('OrkkRageEyeGlow')!.children) assert.ok(halo.getWorldPosition(a).distanceTo(head) < .6, `${look}: eye glow stays on his face`);
  const top = healthTop(rig.model);
  assert.ok(Math.abs(top - classicTop) < .15, `${look}: health bar would move by ${(top - classicTop).toFixed(2)}`);
  // Loaded only when a player picks it.
  assert.ok(GAME_MODEL_PATHS.includes(`models/da-orkh-${look}.glb`));
  assert.deepEqual(assetsForScene(undefined, [`orkk-${look}`]), [`models/da-orkh-${look}.glb`]);
  assert.ok(!assetsForScene(undefined, STARTUP_CHARACTERS).includes(`models/da-orkh-${look}.glb`));
  summary.push(`${look} ${Math.round(triangles)} triangles, top ${top.toFixed(2)} (classic ${classicTop.toFixed(2)})`);
}
for (const look of ORKK_LOOKS) {
  assert.ok(existsSync(new URL(`../src/assets/orkk-looks/${look}.webp`, import.meta.url)));
  // Missing artwork would silently show the classic portrait.
  const art = look === 'classic' ? 'orkk' : `orkk-${look}`;
  for (const file of [`character-profiles/${art}`, ...['attack', 'attack.shield', 'defend', 'defend.shield'].map(pose => `combat-portraits/${art}.${pose}`)]) {
    assert.ok(existsSync(new URL(`../src/assets/${file}.webp`, import.meta.url)), file);
  }
  assert.equal(clientSchemas['set-orkk-look'].safeParse(look).success, true);
}
// HUD injuries leave the hat alone: lenses crack, and open cuts sit on the cheek below the glasses.
assert.equal(portraitDamageDesign('orkk', 'classic'), portraitDamageDesign('orkk'));
for (const look of looks) {
  const damage = portraitDamageDesign('orkk', look);
  for (const { marks = [], stains = [], flow } of [damage.wear, damage.injury, damage.critical]) {
    for (const mark of [...marks, ...flow ? [flow] : []]) {
      const top = Math.min(...mark.path.map(([, y]) => y));
      assert.ok(mark.surface === 'glass' ? top > 28 && Math.max(...mark.path.map(([, y]) => y)) < 41 : top > 42, `${look} ${mark.surface ?? 'cut'}`);
    }
    for (const [, y, , height] of stains) assert.ok(y - height > 40);
  }
}
assert.equal(clientSchemas['set-orkk-look'].safeParse('archmage').success, false);

// Online, the choice travels with the match and never alters it.
const lobby = new Lobby({ format: 'bo3', seriesMode: 'duel' });
lobby.join('a'); lobby.join('b');
assert.equal(lobby.setOrkkLook('P1', 'classic'), false, 'Classic is already the default.');
assert.equal(lobby.setOrkkLook('P1', 'runebinder'), true);
assert.equal(lobby.setOrkkLook('P2', 'professor'), true);
assert.deepEqual(lobby.snapshot().orkkLooks, { P1: 'runebinder', P2: 'professor' });
lobby.confirm('P1', 'orkk');
const started = lobby.confirm('P2', 'orkk');
assert.ok('game' in started && started.game);
const match = started.game;
assert.equal(lobby.setOrkkLook('P2', 'stargazer'), false, 'The choice is fixed once the match starts.');
for (const seat of ['P1', 'P2', undefined] as const) {
  assert.equal(orkkLookFor(onlineView(match, seat), 'P1'), 'runebinder', 'Opponents and replays see it.');
  assert.equal(orkkLookFor(onlineView(match, seat), 'P2'), 'professor');
}
const series = createBestOfThreeState('duel', { P1: ['orkk', 'orkk'], P2: ['merylin', 'merylin'] }, true) as GameState & GameStateWithOrkkLooks;
series.series!.orkkLooks = { P1: 'stargazer' };
series.phase = 'finished'; series.winner = 'P1';
let next: GameState = series;
// The first command records the victory; both players then confirm.
for (const playerId of ['P1', 'P2', 'P1'] as const) {
  const result = applyCommand(next, { type: 'ready-series-match', playerId } as unknown as Parameters<typeof applyCommand>[1]);
  assert.ok(result.ok, result.ok ? '' : result.error);
  next = result.state;
}
assert.equal(next.series!.match, 2);
assert.equal(orkkLookFor(next, 'P1'), 'stargazer', 'Later series matches keep the model.');
assert.equal(orkkLookFor(createMultiplayerState({ P1: 'orkk', P2: 'orkk', P3: 'orkk' }), 'P1'), 'classic');
assert.equal(orkkLookFor({ orkkLooks: { P1: 'unknown' } }, 'P1'), 'classic', 'An unknown name falls back to the classic model.');
const recorder = new MatchReplayRecorder('hotseat', () => 'orkk-looks-check');
recorder.capture(match);
const finished = structuredClone(match);
finished.phase = 'finished'; finished.winner = 'P1'; finished.combatReveal = null;
const replay = recorder.capture(finished);
assert.ok(replay);
assert.equal(orkkLookFor(new ReplayCursor(replay).state, 'P2'), 'professor', 'Replays show the model that played.');
console.log(`Da Orkk looks: shared clips, matching sockets, portraits, spectacles, Rage eyes, syncing and defaults passed.\n${summary.join('\n')}`);
