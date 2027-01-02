import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { canAdvanceClip } from '../src/animation-playback.ts';
import { assetsForScene, GAME_MODEL_PATHS } from '../src/game-asset-catalog.ts';
import * as johnMoves from '../src/johnChristLocomotion.ts';
import * as johnSpirit from '../src/johnChristSpirit.ts';
import * as pope from '../src/popeAnimation.ts';
import * as justice from '../src/spiritOfJustice.ts';

// The real figure, its clips and the board's own functions, without a browser. Only the pictures are left out.
const { SPIRIT_ATTACKS, SPIRIT_BODY, SPIRIT_CLIPS, SPIRIT_MODEL, SPIRIT_OF_JUSTICE, SPIRIT_SCALE, SpiritRig, spiritAttack, spiritGait, spiritGlideDuration } = justice;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);
const file = (path: string) => new URL(`../public/${path}`, import.meta.url);
const load = (path: string) => { const bytes = readFileSync(file(path)); return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, ''); };
const [asset, john] = await Promise.all([load(SPIRIT_MODEL), load('models/john-christ.glb')]);
const skins = (model: THREE.Object3D) => { const found: THREE.SkinnedMesh[] = []; model.traverse(part => { if (part instanceof THREE.SkinnedMesh) found.push(part); }); return found; };
const point = new THREE.Vector3();
function extent(model: THREE.Object3D, stride = 1) {
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  for (const part of skins(model)) { part.skeleton.update(); for (let i = 0; i < part.geometry.getAttribute('position').count; i += stride) box.expandByPoint(part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld)); }
  return box;
}

// The file.
assert.equal(SPIRIT_OF_JUSTICE, true);
assert.ok(GAME_MODEL_PATHS.includes(SPIRIT_MODEL as never));
for (const look of ['john-christ', 'john-christ-pope', 'john-christ-pontiff']) assert.ok(assetsForScene(undefined, ['john-christ', look] as never).includes(SPIRIT_MODEL as never), `${look} can turn into him`);
assert.ok(GAME_MODEL_PATHS.includes('models/john-christ-spirit.glb' as never), 'The earlier Spirit Form is there to stand in for him.');
assert.ok(!assetsForScene(undefined, ['john-christ']).includes('models/john-christ-spirit.glb' as never), 'Nobody downloads it for nothing.');
assert.ok(statSync(file(SPIRIT_MODEL)).size < 7 * 1_048_576);
const bones = new Set(skins(asset.scene).flatMap(part => part.skeleton.bones.map(bone => bone.name)));
assert.ok(![...bones].some(name => /Leg|Foot|Toe|Knee|Thigh/i.test(name)), 'He has no legs to animate.');
for (const name of SPIRIT_CLIPS) assert.ok(asset.animations.some(clip => clip.name === name), `${name} is in the file`);
assert.equal(asset.animations.length, SPIRIT_CLIPS.length, 'No clip is left over.');
let triangles = 0;
for (const part of skins(asset.scene)) {
  triangles += part.geometry.index!.count / 3;
  const colour = part.geometry.getAttribute('color');
  assert.equal(colour?.itemSize, 4, `${part.name} says how see-through it is`);
}
assert.ok(triangles < 230_000, `${triangles} triangles`);

// Size: 25 to 30% taller than John, floating above the square.
const model = asset.scene; model.scale.setScalar(SPIRIT_SCALE);
john.scene.scale.setScalar(johnMoves.JOHN_MODEL_SCALE);
const pose = (source: typeof asset, name: string, at: number) => { const mixer = new THREE.AnimationMixer(source.scene); mixer.clipAction(source.animations.find(clip => clip.name === name)!).play(); mixer.setTime(at); const box = extent(source.scene); mixer.stopAllAction(); return box; };
const his = pose(asset, 'Idle', 0), johns = pose(john, 'Idle', .5), ratio = his.max.y / johns.max.y;
assert.ok(ratio >= 1.25 && ratio <= 1.30, `He is ${ratio.toFixed(2)} times as tall as John`);
assert.ok(his.min.y > .02, `His hem hangs ${his.min.y.toFixed(2)} above the ground`);

// The T: in every clip and at every moment his arms leave his shoulders sideways.
const mixer = new THREE.AnimationMixer(model), rig = new SpiritRig(model, mixer, asset.animations);
const at = (name: string) => model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
let bent = 0, bentAt = '', crooked = 0;
for (const clip of asset.animations) {
  mixer.stopAllAction(); mixer.clipAction(clip).reset().play();
  for (let i = 0; i <= 60; i++) {
    mixer.setTime(clip.duration * i / 60.01); model.updateMatrixWorld(true);
    for (const name of ['Left', 'Right']) {
      const shoulder = at(`${name}Arm`), elbow = at(`${name}ForeArm`), hand = at(`${name}Hand`);
      // Measured against the line from shoulder to shoulder, so that he may lean and turn as he likes.
      const across = at(`${name}Arm`).sub(at(name === 'Left' ? 'RightArm' : 'LeftArm')).normalize();
      const angle = THREE.MathUtils.radToDeg(hand.clone().sub(shoulder).angleTo(across));
      if (angle > bent) { bent = angle; bentAt = `${clip.name} at ${(clip.duration * i / 60).toFixed(2)}`; }
      crooked = Math.max(crooked, THREE.MathUtils.radToDeg(elbow.clone().sub(shoulder).angleTo(hand.clone().sub(elbow))));
    }
  }
}
assert.ok(bent < 32, `An arm leaves the T by ${bent.toFixed(0)} degrees in ${bentAt}`);
assert.ok(crooked < 30, `An elbow bends by ${crooked.toFixed(0)} degrees`);
mixer.stopAllAction();

// What one can see through: a depth and a colour for each surface, in this order, and nothing of it reacts to the pointer twice.
const surfaces = skins(model).length;
rig.dress();
const drawn = skins(model), depth = drawn.filter(part => (part.material as THREE.Material).colorWrite === false), colour = drawn.filter(part => (part.material as THREE.Material).colorWrite);
assert.equal(depth.length, surfaces); assert.equal(colour.length, surfaces);
assert.ok(Math.max(...depth.map(part => part.id)) < Math.min(...colour.map(part => part.id)), 'Every depth is drawn before any colour.');
assert.equal(new Set(drawn.map(part => part.boundingSphere!.center.toArray().join())).size, 1, 'No surface is sorted before another.');
for (const part of drawn) { const material = part.material as THREE.Material; assert.ok(material.transparent && material.forceSinglePass && !part.castShadow); assert.equal(material.depthWrite, depth.includes(part)); }
assert.ok(SPIRIT_BODY >= .92 && SPIRIT_BODY <= .95, 'Only slightly transparent: 5 to 8%.');
const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.8, 9), new THREE.Vector3(0, 0, -1)); ray.camera = new THREE.PerspectiveCamera();
assert.ok(ray.intersectObject(model, true).every(hit => colour.includes(hit.object as THREE.SkinnedMesh)));
// The shader text that carries the ghost is still in this version of three.js.
for (const part of colour) {
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: '', fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  (part.material as THREE.Material).onBeforeCompile(shader as never, undefined as never);
  assert.ok(shader.fragmentShader.includes('uniform float ghostPresence') && shader.fragmentShader.includes('diffuseColor.a *= mix(ghostBody'));
  assert.ok(shader.fragmentShader.indexOf('diffuseColor.a *= mix(ghostBody') < shader.fragmentShader.indexOf('#include <opaque_fragment>'));
}

// He glows gold: every cloth is warmer than it is blue, and his light is drawn before him, so that it never cuts through him.
for (const part of colour) { const { color, name } = part.material as THREE.MeshStandardMaterial; if (!/eyes/i.test(name)) assert.ok(color.r > color.b * 1.1, `${name} is golden`); }
for (const glow of ['aura', 'halo'] as const) { const sprite = (rig as any)[glow] as THREE.Sprite; assert.ok(sprite.renderOrder < 0); rig.show(1); rig.update(.1); assert.ok(sprite.visible, `His ${glow} shines all the time.`); }

// Every blow has its own swing, and the same card always the same one.
assert.deepEqual(['enforce', 'cleanse', 'repent', 'judgement'].map(card => spiritAttack(card).clip), ['Scythe', 'Backhand', 'Hammer', 'Judgement']);
for (const card of ['attack-1', 'attack-2', 'attack-3', 'mind-blast', '']) assert.equal(spiritAttack(card), spiritAttack(card));
assert.equal(new Set(Object.values(SPIRIT_ATTACKS).map(attack => attack.clip)).size, 5);

// The functions with which the board drives him.
const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const wanted = ['playCharacterClip', 'startJohnCastAnimation', 'playJohnCast', 'advanceJohnAttack', 'popeFallsAsHimself', 'playPopeGesture', 'blessSpirit', 'updateJohnAnimation', 'spawnEffectMessage', 'spawnHealingVisual', 'spawnStatEffectVisual'];
const production = source.statements.filter(node => ts.isFunctionDeclaration(node) && wanted.includes(node.name?.text ?? ''));
assert.equal(production.length, wanted.length, 'Every function is still in main.ts');
let clock = 1_000;
const player: Record<string, any> = { id: 'P1', character: 'john-christ', hp: 10, spiritForm: true };
const groups = new Map<string, THREE.Group>(), moves = new Map<string, any>(), waits = new Map<string, any>();
const nothing = () => {};
const element = () => ({ className: '', textContent: '', getContext: () => new Proxy({}, { get: () => nothing, set: () => true }) });
const board = runInNewContext(`${ts.transpileModule(production.map(node => node.getText(source)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}\n({ ${wanted.join(', ')} });`, {
  THREE, Math, Number, Boolean, String, console, ...johnMoves, ...johnSpirit, ...pope, ...justice, canAdvanceClip, performance: { now: () => clock }, document: { createElement: element },
  gameState: { players: { P1: player }, activePlayerId: 'P1', phase: 'active' }, dummyGroups: groups, movementAnimations: moves, johnCastWaits: waits, johnBlessedBeams: [], blessingPresentationQueues: new Map(),
  debugRecorder: { event: nothing }, isCharacterSliding: () => false, characterFacingRotation: (_group: unknown, x: number, z: number) => Math.atan2(x, z), updateSpiritFormVisual: nothing,
  pendingSpiritVisualAttack: () => undefined, johnSpiritAttackDefersNormalVisual: () => false, johnRepentRaiseDefersSpiritVisual: () => false, completedCombatVisualAttackId: null, postCombatVisualNotBefore: 0,
  statEffectBubbles: [], damageNumbers: [], overheadStatusLayer: { appendChild: nothing }, overlayMeasurements: { observe: nothing }, floatingNumberOrigin: () => ({ lane: 0, origin: new THREE.Vector3() }), scene: new THREE.Scene(),
}) as Record<string, (...args: any[]) => any>;

const group = new THREE.Group(), body = new THREE.Group(), before = new THREE.Group();
model.rotation.y = Math.PI; group.add(body); body.add(before, model); groups.set('P1', group); model.userData.spiritRig = rig;
const death = mixer.clipAction(asset.animations.find(clip => clip.name === 'Dead')!).setLoop(THREE.LoopOnce, 1); death.clampWhenFinished = true;
rig.actions.Idle.play(); mixer.update(0);
const state: Record<string, any> = { mixer, actions: rig.actions, current: 'Idle', body, model, spirit: true, healthAnchor: rig.healthAnchor, death, ghost: rig, routeDistance: 0 };
const normalMixer = new THREE.AnimationMixer(before), still = () => normalMixer.clipAction(new THREE.AnimationClip('Idle', 1, [new THREE.NumberKeyframeTrack('.position[y]', [0, 1], [0, 0])]));
const normal: Record<string, any> = { mixer: normalMixer, actions: { Idle: still() }, current: 'Idle', body, model: before, spirit: false, routeDistance: 0 };
Object.assign(group.userData, { johnNormalAnimation: normal, johnSpiritAnimation: state, johnAnimation: state, character: 'john-christ', spiritVisualTarget: true, spiritVisualBlend: 1 });
const playing = () => state.actions[state.current].getClip().name as string;
const clips = [...Object.values(rig.clips)];
const weight = () => clips.reduce((sum, action) => sum + (action.isScheduled() && action.enabled ? action.getEffectiveWeight() : 0), 0);
const tick = (seconds: number) => { for (let left = seconds; left > 1e-9; left -= 1 / 60) { const name = playing(); clock += 1000 / 60; board.updateJohnAnimation(group, 'P1', 1 / 60); assert.ok(playing() !== name || weight() > .9 && weight() < 1.1, `${playing()}: weight ${weight().toFixed(2)}`); } };
const until = (done: () => boolean, limit: number) => { const start = clock; while (!done()) { assert.ok(clock - start < limit * 1000, `nothing after ${limit} s in ${playing()}`); tick(1 / 60); } return (clock - start) / 1000; };

tick(.3);
const bar = rig.healthAnchor.getWorldPosition(new THREE.Vector3()).y;
assert.ok(Math.abs(bar - his.max.y) < .15, `health bar at ${bar.toFixed(2)}, hat at ${his.max.y.toFixed(2)}`);
for (const card of ['enforce', 'cleanse', 'repent', 'judgement', 'attack-1', 'attack-2', undefined]) {
  const attack = spiritAttack(card);
  board.playJohnCast('P1', new THREE.Vector3(0, .8, 3), nothing, true, card);
  const wait = waits.get('P1'); assert.ok(wait.spirit && !wait.projectile && !wait.beam, 'All of his attacks are blows.');
  assert.equal(playing(), attack.clip); assert.ok(Math.abs(wait.fallbackReleaseAt - clock - attack.release * 1000) < 1);
  const seconds = until(() => state.attack.releaseReached, 2);
  assert.ok(Math.abs(seconds - attack.release) < .04, `${card}: lands after ${seconds.toFixed(2)} s, not ${attack.release}`);
  waits.delete('P1'); until(() => !state.attack, 3); assert.equal(playing(), 'Idle'); tick(.5);
}
// Two blows without a pause.
board.startJohnCastAnimation(state, 'Attack', 'enforce'); tick(.3); board.startJohnCastAnimation(state, 'Attack', 'repent'); assert.equal(playing(), 'Hammer'); until(() => !state.attack, 3); tick(.5);

// Something good: his eyes light up, whatever he is doing.
const dark = () => { until(() => rig.zeal === 0, 5); tick(.5); };
for (const [what, good] of [['healing', () => board.spawnHealingVisual('P1', 1)], ['a stat', () => board.spawnStatEffectVisual('P1', 1, 'ATT')], ['a Blessing', () => board.spawnEffectMessage('P1', 'Blessing', 'blessing')]] as const) {
  assert.equal(rig.zeal, 0); good(); assert.equal(playing(), 'Zeal', what); tick(.9); assert.ok(rig.zeal > .99, `${what}: ${rig.zeal}`);
  good(); tick(.1); assert.ok(rig.zeal > .99 && playing() === 'Zeal', 'A second one does not start him over.');
  until(() => state.current === 'Idle', 3); dark();
}
board.spawnStatEffectVisual('P1', -1, 'DEF'); tick(.8); assert.equal(rig.zeal, 0, 'Nothing good in that.');
board.startJohnCastAnimation(state, 'Attack', 'judgement'); tick(.2); board.spawnHealingVisual('P1', 1); assert.equal(playing(), 'Judgement'); tick(.3); assert.ok(rig.zeal > .99); until(() => !state.attack, 3); dark();
group.userData.spiritVisualTarget = false; board.blessSpirit('P1'); assert.equal(state.current, 'Idle'); group.userData.spiritVisualTarget = true;

board.playPopeGesture('P1', 'hit'); assert.equal(playing(), 'Hit'); until(() => state.current === 'Idle', 2); tick(.5);
board.playPopeGesture('P1', 'repent'); assert.equal(state.current, 'Idle');

// He glides, and nothing of it is tied to the ground.
for (const squares of [1, 2, 4]) {
  const duration = spiritGlideDuration(squares);
  assert.ok(duration > 700 && duration < 3000);
  moves.set('P1', { from: new THREE.Vector3(), to: new THREE.Vector3(0, 0, 1.92 * squares), startedAt: clock, duration, travelSquares: squares });
  tick(duration / 1000); assert.equal(playing(), squares === 1 ? 'Glide' : 'Rush'); assert.equal(state.current, spiritGait(squares)); assert.ok(!state.actions[state.current].paused);
  board.spawnHealingVisual('P1', 1); assert.equal(state.current, spiritGait(squares)); tick(.3); assert.ok(rig.zeal > .9, 'On his way only his eyes answer.');
  moves.delete('P1'); tick(.4); assert.equal(state.current, 'Idle'); dark();
}

// Struck down he sinks into the ground with his arms out, and what is left of him fades.
player.hp = 0; mixer.stopAllAction(); death.reset().play(); state.deathEndsAt = clock + 3200;
const high = at('Head').y; for (let i = 0; i < 240; i++) { clock += 1000 / 60; board.updateJohnAnimation(group, 'P1', 1 / 60); }
model.updateMatrixWorld(true); assert.ok(at('Head').y < high - .8, `His head is at ${at('Head').y.toFixed(2)}`);
assert.ok((rig as any).uniforms.ghostPresence.value < .6);
player.hp = 10; tick(.3); assert.equal(state.current, 'Idle'); assert.equal(state.deathEndsAt, undefined); assert.equal((rig as any).uniforms.ghostPresence.value, 1);

// Turning back into John hides him and leaves no gesture behind.
board.spawnHealingVisual('P1', 1); player.spiritForm = false; group.userData.spiritVisualTarget = false; group.userData.johnAnimation = normal;
for (let i = 0; i < 120; i++) { clock += 1000 / 60; board.updateJohnAnimation(group, 'P1', 1 / 60); }
assert.equal(model.visible, false); assert.equal(before.visible, true); assert.equal(state.current, 'Idle');

console.log(`Spirit of Justice: ${triangles} triangles, ${(statSync(file(SPIRIT_MODEL)).size / 1_048_576).toFixed(1)} MiB, ${asset.animations.length} clips, ${his.max.y.toFixed(2)} tall (${ratio.toFixed(2)} times John), arms at most ${bent.toFixed(0)} degrees from a T.`);
