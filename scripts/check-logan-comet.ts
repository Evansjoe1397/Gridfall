import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { ARCHMAGE_SCALE, ArchmageAnimation } from '../src/archmageAnimation.ts';
import { applyCharacterHologram } from '../src/characterHologram.ts';
import { assetsForScene, GAME_MODEL_PATHS, STARTUP_CHARACTERS } from '../src/game-asset-catalog.ts';
import { IdleAnimationHold } from '../src/idleAnimationHold.ts';
import { LOGAN_CASTS, LOGAN_CLIPS, LOGAN_COMET_MODEL, LOGAN_GESTURES, LOGAN_SCALE, LoganAnimation, loganGait, loganMovementDuration } from '../src/loganAnimation.ts';
import { ManaComets } from '../src/manaComets.ts';
import { ShizzleVisual } from '../src/shizzleVisual.ts';
import { STARTING_DECKS } from '../shared/game.ts';

// The real figure, its clips and its controller, without a browser. Only the pictures are left out.
const loader = new GLTFLoader();
installHeadlessTextures(loader);
const file = (path: string) => new URL(`../public/${path}`, import.meta.url);
async function load(path: string) {
  const bytes = readFileSync(file(path));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
}
const [asset, classicAsset] = await Promise.all([load(LOGAN_COMET_MODEL), load('models/celestial-archmage.glb')]);

// The file: one body on one rig, loaded only when a player picks it.
assert.ok(GAME_MODEL_PATHS.includes(LOGAN_COMET_MODEL));
assert.deepEqual(assetsForScene(undefined, ['magician-comet']), [LOGAN_COMET_MODEL]);
assert.ok(!assetsForScene(undefined, STARTUP_CHARACTERS).includes(LOGAN_COMET_MODEL));
assert.ok(existsSync(new URL('../src/assets/character-looks/magician-comet.webp', import.meta.url)));
assert.ok(statSync(file(LOGAN_COMET_MODEL)).size < 8 * 1_048_576);
const surfaces: THREE.SkinnedMesh[] = [];
let triangles = 0;
asset.scene.traverse(part => {
  assert.ok(!(part instanceof THREE.Mesh) || part instanceof THREE.SkinnedMesh, `${part.name} belongs to the rig`);
  if (part instanceof THREE.SkinnedMesh) { surfaces.push(part); triangles += part.geometry.index!.count / 3; }
});
assert.equal(new Set(surfaces.flatMap(part => part.skeleton.bones)).size, 122);
assert.ok(triangles > 150_000 && triangles < 195_000, `${triangles} triangles`);
const hair = surfaces.map(part => part.material as THREE.MeshStandardMaterial).find(material => /hair/i.test(material.name))!;
assert.ok(hair.alphaTest > 0 && !hair.transparent && hair.side === THREE.DoubleSide, 'Strands are cut out, so they need no sorting.');

const model = clone(asset.scene) as THREE.Group;
model.name = 'LongHatLoganImportedModel';
model.scale.setScalar(LOGAN_SCALE);
const root = new THREE.Group(), body = new THREE.Group();
root.add(body); body.add(model);
const rig = new LoganAnimation(model, asset.animations);
const at = (name: string) => { root.updateMatrixWorld(true); return model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()); };
const advance = (seconds: number, effectFinished = false, glide = false) => {
  for (let left = seconds; left > 1e-9; left -= 1 / 60) rig.update(Math.min(1 / 60, left), undefined, false, effectFinished, undefined, glide);
};
const until = (done: () => boolean, limit: number, effectFinished = false) => {
  let seconds = 0;
  for (; !done(); seconds += 1 / 60) { assert.ok(seconds < limit, `nothing after ${limit} s in ${rig.current}`); rig.update(1 / 60, undefined, false, effectFinished); }
  return seconds;
};
/** Full weight on the current clip alone, back in the idle pose. */
const settle = () => { rig.reset(); root.position.set(0, 0, 0); };

// Every card of his has a clip, and each clip is a different one.
const { defaults, reserve, attackFocus, defendFocus, perkPhase } = STARTING_DECKS.magician as unknown as { defaults: string[]; reserve: string; attackFocus: string[]; defendFocus: string[]; perkPhase: string[] };
const cards = [...new Set([...defaults, reserve, ...attackFocus, ...defendFocus, ...perkPhase])];
assert.equal(cards.length, 15);
const clipFor = (card: string) => LOGAN_CASTS[card]?.clip ?? LOGAN_GESTURES[card]?.clip ?? { shizzle: 'Shizzle', spellblock: 'Spellblock' }[card];
for (const card of cards) assert.ok(clipFor(card), `${card} has a clip`);
assert.equal(new Set(cards.map(clipFor)).size, 15);
assert.equal(new Set(asset.animations.map(clip => clip.name)).size, 23);
for (const name of LOGAN_CLIPS) assert.ok(rig.actions[name].getClip().tracks.length > 40, name);

// He is as tall as the classic figure, so the health bar stays where it was.
const classic = clone(classicAsset.scene); classic.scale.setScalar(ARCHMAGE_SCALE);
const classicRig = new ArchmageAnimation(classic, classicAsset.animations, .4);
classic.updateMatrixWorld(true); root.updateMatrixWorld(true);
const tip = () => rig.hatTip!.getWorldPosition(new THREE.Vector3()).y;
assert.ok(Math.abs(tip() - classicRig.hatTip!.getWorldPosition(new THREE.Vector3()).y) < .12, 'Hat height');

// No clip drops him through the floor or tears him apart.
const point = new THREE.Vector3(), mixer = new THREE.AnimationMixer(asset.scene), ranges: string[] = [];
for (const clip of asset.animations) {
  mixer.stopAllAction(); mixer.clipAction(clip).play();
  let low = Infinity, far = 0;
  for (let step = 0; step < 10; step++) {
    mixer.setTime(clip.duration * step / 10.01); asset.scene.updateMatrixWorld(true);
    for (const part of surfaces) {
      part.skeleton.update();
      for (let i = step; i < part.geometry.getAttribute('position').count; i += 23) {
        part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld);
        low = Math.min(low, point.y); far = Math.max(far, Math.hypot(point.x, point.z), point.y);
      }
    }
  }
  assert.ok(low > -.035 && far < 3.4, `${clip.name}: lowest ${low.toFixed(3)}, farthest ${far.toFixed(2)}`);
  ranges.push(`${clip.name} ${clip.duration.toFixed(2)}s`);
}
mixer.stopAllAction();

// Each spell leaves the right hand at its cue, and nothing keeps the board waiting afterwards.
for (const [spell, cast] of Object.entries(LOGAN_CASTS)) {
  settle();
  const other = new THREE.Vector3().copy(at(`${cast.hand}Palm`));
  rig.startPower({ phase: 'playing', holdAtEnd: true, spell });
  assert.equal(rig.current, cast.clip); assert.ok(rig.casting && rig.raising && !rig.powerRaised);
  if (spell === 'magic-hand') continue;
  rig.resolvePower(0);
  const seconds = until(() => rig.powerRaised, 2);
  assert.ok(Math.abs(seconds - cast.release) < .035, `${spell}: released after ${seconds.toFixed(2)} s`);
  assert.equal(rig.castPoint, model.getObjectByName(`${cast.hand}Palm`));
  const palm = at(`${cast.hand}Palm`);
  assert.ok(palm.distanceTo(other) > .25 && palm.y > .9, `${spell}: his hand is raised`);
  advance(.05); assert.ok(rig.power, 'The spell in flight still belongs to this cast.');
  advance(.05, true); assert.equal(rig.power, undefined); assert.equal(rig.current, cast.clip, 'He finishes the movement.');
  until(() => rig.current === 'Idle', 3);
  // Perk projectiles leave at once: most of the wind-up is skipped.
  settle(); rig.startPower({ phase: 'resolving', holdAtEnd: false, spell });
  assert.ok(until(() => rig.powerRaised, 1) <= rig.castSeconds + .02, `${spell}: quick cast`);
}
// A spell without a clip of its own, or a second cast right after the first, still works.
settle(); rig.startPower({ phase: 'resolving', holdAtEnd: true }); until(() => rig.powerRaised, 1); advance(.02, true);
rig.startPower({ phase: 'resolving', holdAtEnd: true, spell: 'mana-blast' }); assert.ok(!rig.powerRaised); until(() => rig.powerRaised, 1);
rig.startPower({ phase: 'resolving', holdAtEnd: true, spell: 'mana-blast' }); assert.ok(!rig.powerRaised, 'The same spell again starts over.');

// Magic Hand grips for as long as the choice takes, then throws.
settle(); rig.startPower({ phase: 'playing', holdAtEnd: true, spell: 'magic-hand' });
advance(1); assert.equal(rig.power?.phase, 'holding');
const grip = at('LeftPalm');
let drift = 0;
for (let i = 0; i < 20; i++) { advance(1); drift = Math.max(drift, at('LeftPalm').distanceTo(grip)); }
assert.equal(rig.current, 'Magic_Hand'); assert.ok(drift < .2, `The held hand drifts ${drift.toFixed(2)}`);
rig.resolvePower(1); advance(.9); assert.ok(at('LeftPalm').distanceTo(grip) > .15, 'He throws.');
assert.ok(rig.power); advance(.05, true); assert.equal(rig.power, undefined); until(() => rig.current === 'Idle', 2);
rig.startPower({ phase: 'playing', holdAtEnd: true, spell: 'magic-hand' }); advance(2);
rig.cancelPower(); assert.equal(rig.current, 'Idle'); advance(.5); assert.equal(rig.power, undefined);
assert.ok(rig.actions.Idle.getEffectiveWeight() > .99);

// Spellblock stands with the wall and lets go when it falls.
settle(); rig.update(.02, undefined, true, false, .4); assert.equal(rig.actions.Spellblock.time, .4);
for (const age of [1.5, 4]) { rig.update(.5, undefined, true, false, age); assert.equal(rig.actions.Spellblock.time, 1.2); }
assert.equal(rig.perform('counterspell'), false, 'The wall goes first.');
rig.update(.02); assert.equal(rig.wall, false); assert.equal(rig.current, 'Spellblock');
until(() => rig.current === 'Idle', 1);

// Defences and Preparation play once and give way to anything.
for (const [card, gesture] of Object.entries(LOGAN_GESTURES)) {
  settle(); assert.equal(rig.perform(card), true); assert.equal(rig.current, gesture.clip);
  until(() => rig.current === 'Idle', 3);
  rig.perform(card); advance(.1); rig.startPower({ phase: 'resolving', holdAtEnd: true, spell: 'arcane-bolt' });
  assert.equal(rig.current, 'Arcane_Bolt'); assert.equal(rig.perform(card), false, 'A spell goes first.');
}
assert.equal(rig.perform('arcane-bolt'), false);
settle(); rig.flinch(); assert.equal(rig.current, 'Hit'); until(() => rig.current === 'Idle', 1);
rig.perform('mana-shield'); rig.flinch(); assert.equal(rig.current, 'Mana_Shield', 'A hit does not cut a defence short.');

// His feet stay planted: the clip follows the distance covered, in one step and in long runs.
for (const [squares, fastRun] of [[1, false], [1, true], [2, false], [3, false], [5, false]] as const) {
  settle();
  const duration = loganMovementDuration(squares, fastRun), distance = 1.92 * squares;
  assert.ok(duration > 250 && duration < 1700, `${squares} squares in ${duration.toFixed(0)} ms`);
  const gait = loganGait(squares, fastRun), steps = Math.ceil(duration / 1000 * 120);
  let slip = 0, count = 0, last: THREE.Vector3[] | undefined;
  for (let i = 0; i <= steps; i++) {
    const travelledDistance = distance * i / steps;
    root.position.z = travelledDistance;
    rig.update(1 / 120, { squares, travelledDistance, bodyScale: 1, fastRun });
    assert.equal(rig.current, gait);
    const feet = ['LeftToes', 'RightToes'].map(at);
    if (last && i > 30) {
      const low = feet[0].y < feet[1].y ? 0 : 1;
      if (feet[low].y < .09) { slip += Math.abs(feet[low].z - last[low].z); count += distance / steps; }
    }
    last = feet;
  }
  if (count) assert.ok(slip / count < .3, `${squares} squares, ${gait}: feet slide ${(slip / count * 100).toFixed(0)}%`);
}
settle();

// Shizzle: he flies in one pose, lands, and leaves echoes of himself without the glow.
const world = new THREE.Scene(); world.add(root);
const flight = new ShizzleVisual(world, root), route = {};
advance(1.5, false, true); assert.equal(rig.current, 'Shizzle');
const flying = at('LeftPalm'); advance(2, false, true); assert.ok(at('LeftPalm').distanceTo(flying) < 1e-4);
for (let frame = 0; frame < 60; frame++) { root.position.z += .05; flight.update(frame * 16, .016, true, route, []); assert.ok(world.children.length <= 6); }
assert.ok(world.children.some(child => child !== root && child.getObjectByName('Hat')), 'The echo is this figure.');
assert.ok(!world.children.some(child => child !== root && child.getObjectByName('ArchmageConjureGlow')));
flight.dispose(); body.position.y = 0;
advance(.05); assert.equal(rig.current, 'Shizzle', 'He lands first.'); until(() => rig.current === 'Idle', 1.2);

// Waiting: he looks about, kneads a spell between his palms, touches his hat.
settle(); const seen: string[] = [];
let glow = 0;
const light = model.getObjectByName('ArchmageConjureGlow')!;
for (let i = 0; i < 44 * 20; i++) {
  rig.update(.05);
  if (seen.at(-1) !== rig.current) seen.push(rig.current);
  if (rig.current === 'Conjure' && rig.actions.Conjure.time > 2 && rig.actions.Conjure.time < 3.5) {
    root.updateMatrixWorld(true);
    const middle = at('LeftPalm').lerp(at('RightPalm'), .5);
    if (light.visible && light.getWorldPosition(new THREE.Vector3()).distanceTo(middle) < .05) glow++;
  }
}
assert.deepEqual(seen, ['Idle', 'Conjure', 'Idle', 'Brim', 'Idle']); assert.ok(glow > 10, 'The glow sits between his palms.');
const hold = new IdleAnimationHold();
settle(); advance(17); assert.equal(rig.current, 'Conjure');
hold.sync(rig, true); rig.update(5, undefined, false, false, undefined, false, true); hold.sync(rig, true);
assert.equal(rig.current, 'Idle'); assert.equal(rig.actions.Idle.time, 0); hold.sync(rig, false); advance(.5); assert.ok(rig.actions.Idle.time > .4);

// Death: he ends on the floor, stays there, and a new match stands him up again.
settle(); const standing = tip();
rig.startPower({ phase: 'playing', holdAtEnd: true, spell: 'mana-blast' }); advance(.3);
assert.equal(rig.startDeath(1000), 1000 + rig.actions.Dead.getClip().duration * 1000); assert.equal(rig.startDeath(9000), rig.deathEndsAt);
advance(5, false, true); assert.equal(rig.current, 'Dead'); assert.equal(rig.power, undefined);
assert.ok(at('Hips').y < .6 && at('Head').y < .8, 'He lies down.');
rig.flinch(); assert.equal(rig.perform('blink'), false); assert.equal(rig.current, 'Dead');
settle(); assert.equal(rig.deathEndsAt, undefined); assert.ok(Math.abs(tip() - standing) < 1e-3);

// The hologram of a replica covers every surface and comes off again.
const ghost = new THREE.MeshBasicMaterial(), mine: THREE.SkinnedMesh[] = [];
model.traverse(part => { if (part instanceof THREE.SkinnedMesh) mine.push(part); });
const materials = mine.map(part => part.material);
applyCharacterHologram(model, true, () => ghost); assert.ok(mine.every(part => part.material === ghost));
applyCharacterHologram(model, false, () => ghost); assert.deepEqual(mine.map(part => part.material), materials);

// The comets that show his Mana are the old ones, and they circle outside his arms while he waits.
const comets = new ManaComets(ARCHMAGE_SCALE);
const arms = Math.max(...['LeftForeArm', 'RightForeArm', 'LeftPalm', 'RightPalm'].map(name => { const p = at(name); return Math.hypot(p.x, p.z); }));
for (const comet of comets.comets) { const head = comet.children[0].getWorldPosition(new THREE.Vector3()); assert.ok(Math.hypot(head.x, head.z) > arms + .05, `comet ${Math.hypot(head.x, head.z).toFixed(2)}, arms ${arms.toFixed(2)}`); }

console.log(`Comet Chaser: ${triangles} triangles, ${(statSync(file(LOGAN_COMET_MODEL)).size / 1_048_576).toFixed(1)} MiB, 15 cards on 15 clips; casts, holds, gestures, planted feet, flight, idle cycle, death, hologram and comets passed.\n${ranges.join(', ')}`);
