import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { FREMEN_CUES } from '../src/spellEffects/cues.ts';
import { canAdvanceClip } from '../src/animation-playback.ts';
import { applyCharacterHologram } from '../src/characterHologram.ts';
import { FREMEN_ATTACKS, FREMEN_CLIPS, FREMEN_DANCE_FADE, FREMEN_FLIP, FREMEN_GESTURES, FREMEN_MODEL, FREMEN_POWERS, FREMEN_SCALE, FremenRig, fremenAttack, fremenAttackClip } from '../src/fremenAnimation.ts';
import { assetsForScene, GAME_MODEL_PATHS, STARTUP_CHARACTERS } from '../src/game-asset-catalog.ts';
import { IdleAnimationHold } from '../src/idleAnimationHold.ts';
import * as johnMoves from '../src/johnChristLocomotion.ts';
import * as johnSpirit from '../src/johnChristSpirit.ts';
import { attachJohnHealthAnchor } from '../src/johnChristVisuals.ts';
import * as obiAttacks from '../src/obiWanAttackAnimation.ts';
import * as obiDance from '../src/obiWanDanceThroughAnimation.ts';
import * as obiFlip from '../src/obiWanFlipAnimation.ts';
import { OBI_WAN_MODEL_SCALE } from '../src/obiWanMeditation.ts';
import * as pope from '../src/popeAnimation.ts';
import { STARTING_DECKS } from '../shared/game.ts';

// The real figures, their clips and the board's own functions, without a browser. Only the pictures are left out.
const { POPE_ATTACKS, POPE_CLIPS, POPE_GESTURES, POPE_MODEL, POPE_SCALE, PopeRig, popeBlessing } = pope;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);
const file = (path: string) => new URL(`../public/${path}`, import.meta.url);
async function load(path: string) {
  const bytes = readFileSync(file(path));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
}
const [john, obi, johnClassic, obiClassic] = await Promise.all([POPE_MODEL, FREMEN_MODEL, 'models/john-christ.glb', 'models/obi-wan-optimized.glb'].map(load));
const skins = (model: THREE.Object3D) => {
  const found: THREE.SkinnedMesh[] = [];
  model.traverse(part => { if (part instanceof THREE.SkinnedMesh) found.push(part); });
  return found;
};
/** The toe bone of a foot that carries him is about 3 cm up; higher ones are in the air. */
const PLANTED = .045;
const point = new THREE.Vector3();
const top = (model: THREE.Object3D) => {
  let high = -Infinity;
  model.updateMatrixWorld(true);
  for (const part of skins(model)) {
    part.skeleton.update();
    for (let i = 0; i < part.geometry.getAttribute('position').count; i++) high = Math.max(high, part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld).y);
  }
  return high;
};

// The files: one body on one rig, as tall as the classic figure, loaded only when a player picks them.
const summary: string[] = [];
for (const [asset, path, look, bones, clips, scale, classic, classicScale] of [
  [john, POPE_MODEL, 'john-christ-pope', 102, POPE_CLIPS, POPE_SCALE, johnClassic, johnMoves.JOHN_MODEL_SCALE],
  [obi, FREMEN_MODEL, 'shinobi-fremen', 93, FREMEN_CLIPS, FREMEN_SCALE, obiClassic, OBI_WAN_MODEL_SCALE],
] as const) {
  assert.ok(GAME_MODEL_PATHS.includes(path as never));
  assert.deepEqual(assetsForScene(undefined, [look] as never), [path], `${look} brings no other file`);
  assert.ok(!assetsForScene(undefined, STARTUP_CHARACTERS).includes(path as never));
  assert.ok(existsSync(new URL(`../src/assets/character-looks/${look}.webp`, import.meta.url)));
  assert.ok(statSync(file(path)).size < 8 * 1_048_576);
  let triangles = 0;
  asset.scene.traverse(part => {
    assert.ok(!(part instanceof THREE.Mesh) || part instanceof THREE.SkinnedMesh, `${part.name} belongs to the rig`);
    if (part instanceof THREE.SkinnedMesh) triangles += part.geometry.index!.count / 3;
  });
  assert.equal(new Set(skins(asset.scene).flatMap(part => part.skeleton.bones)).size, bones);
  assert.ok(triangles > 150_000 && triangles < 200_000, `${look}: ${triangles} triangles`);
  for (const name of clips) assert.ok(asset.animations.some(clip => clip.name === name && clip.tracks.length > 40), `${look} has ${name}`);
  const idle = (source: typeof asset) => { const mixer = new THREE.AnimationMixer(source.scene); mixer.clipAction(source.animations.find(clip => clip.name === 'Idle')!).play(); mixer.setTime(.5); const high = top(source.scene); mixer.stopAllAction(); return high; };
  const height = idle(asset) * scale, before = idle(classic) * classicScale;
  assert.ok(Math.abs(height - before) < .06, `${look}: ${height.toFixed(3)} tall, the classic ${before.toFixed(3)}`);
  summary.push(`${look}: ${triangles} triangles, ${(statSync(file(path)).size / 1_048_576).toFixed(1)} MiB, ${asset.animations.length} clips, ${height.toFixed(2)} tall`);
}

// Every card has a clip, and each clip is a different one.
const cardsOf = (character: 'john-christ' | 'shinobi') => {
  const { defaults, reserve, attackFocus, defendFocus, perkPhase } = STARTING_DECKS[character] as unknown as { defaults: string[]; reserve: string; attackFocus: string[]; defendFocus: string[]; perkPhase: string[] };
  return [...new Set([...defaults, reserve, ...attackFocus, ...defendFocus, ...perkPhase])];
};
const johnCards: Record<string, string> = { 'blessed-prayer': popeBlessing('blessing-prayer').clip, 'inner-peace': popeBlessing('blessing-faith').clip };
const johnClip = (card: string) => POPE_ATTACKS[card]?.clip ?? POPE_GESTURES[card]?.clip ?? johnCards[card];
const obiCards: Record<string, string> = { 'force-throw': FREMEN_POWERS.throw.clip, 'force-pull': FREMEN_POWERS.pull.clip, 'double-jump': 'Double_Jump' };
const ownAttack = (card: string) => { const name = fremenAttackClip(false, card); return name === 'Fremen_Kick' ? undefined : FREMEN_ATTACKS[name].clip; };
const obiClip = (card: string) => ownAttack(card) ?? FREMEN_GESTURES[card]?.clip ?? obiCards[card];
for (const [character, clip] of [['john-christ', johnClip], ['shinobi', obiClip]] as const) {
  const cards = cardsOf(character);
  assert.equal(cards.length, 15);
  for (const card of cards) assert.ok(clip(card), `${card} has a clip`);
  assert.equal(new Set(cards.map(clip)).size, 15);
}

// No clip drops a figure through the floor or tears it apart.
for (const asset of [john, obi]) {
  const mixer = new THREE.AnimationMixer(asset.scene), surfaces = skins(asset.scene);
  for (const clip of asset.animations) {
    mixer.stopAllAction(); mixer.clipAction(clip).play();
    let low = Infinity, far = 0;
    for (let step = 0; step < 8; step++) {
      mixer.setTime(clip.duration * step / 8.01); asset.scene.updateMatrixWorld(true);
      for (const part of surfaces) {
        part.skeleton.update();
        for (let i = step; i < part.geometry.getAttribute('position').count; i += 29) {
          part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld);
          low = Math.min(low, point.y); far = Math.max(far, Math.hypot(point.x, point.z), point.y);
        }
      }
    }
    assert.ok(low > -.07 && far < 3.6, `${clip.name}: lowest ${low.toFixed(3)}, farthest ${far.toFixed(2)}`);
  }
  mixer.stopAllAction();
}

// The ribbons of the mitre hang outside the collar: seen from behind him, no part of cape, collar or hood covers them.
{
  const body = /^(Hips|Spine|Chest|Neck|(Left|Right)Shoulder)$/, ribbon = /^Ribbon[LR]([2-5])$/;
  const strongest = (part: THREE.SkinnedMesh, i: number) => {
    const weight = part.geometry.getAttribute('skinWeight'), index = part.geometry.getAttribute('skinIndex');
    let best = 0;
    for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, best)) best = k;
    return part.skeleton.bones[index.getComponent(i, best)].name;
  };
  type Cloth = { part: THREE.SkinnedMesh; triangles: number[][] };
  const cloth: Cloth[] = [], silk: { part: THREE.SkinnedMesh; vertices: number[] }[] = [];
  john.scene.updateMatrixWorld(true);
  for (const part of skins(john.scene)) {
    const owner = Array.from({ length: part.geometry.getAttribute('position').count }, (_, i) => strongest(part, i));
    const vertices = owner.flatMap((name, i) => ribbon.test(name) ? [i] : []);
    if (vertices.length) silk.push({ part, vertices: vertices.filter((_, i) => i % 5 === 0) });
    const index = part.geometry.index!, triangles: number[][] = [];
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map(k => index.getX(i + k));
      if (!corners.every(corner => body.test(owner[corner]))) continue;
      if (part.getVertexPosition(corners[0], point).applyMatrix4(part.matrixWorld).y > 1.45) triangles.push(corners);
    }
    if (triangles.length) cloth.push({ part, triangles });
  }
  const count = silk.reduce((sum, { vertices }) => sum + vertices.length, 0);
  assert.ok(count > 60, `${count} ribbon points`);
  const mixer = new THREE.AnimationMixer(john.scene), chest = john.scene.getObjectByName('Chest')!;
  const bind = chest.matrixWorld.clone(), still = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  let worst = 0, worstAt = '';
  for (const clip of john.animations) {
    mixer.stopAllAction(); mixer.clipAction(clip).play();
    let hidden = 0, seen = 0;
    for (let step = 0; step < 7; step++) {
      mixer.setTime(clip.duration * (step + .5) / 7); john.scene.updateMatrixWorld(true);
      // As if his chest had never moved: then away from him is always backwards.
      still.copy(chest.matrixWorld).invert().premultiply(bind);
      const at = (part: THREE.SkinnedMesh, i: number, out: THREE.Vector3) => part.getVertexPosition(i, out).applyMatrix4(part.matrixWorld).applyMatrix4(still);
      for (const part of new Set([...cloth, ...silk].map(item => item.part))) part.skeleton.update();
      const walls = cloth.flatMap(({ part, triangles }) => triangles.map(corners => {
        const [p, q, r] = corners.map(i => at(part, i, new THREE.Vector3()));
        return { p, q, r, left: Math.min(p.x, q.x, r.x), right: Math.max(p.x, q.x, r.x), low: Math.min(p.y, q.y, r.y), high: Math.max(p.y, q.y, r.y), back: Math.min(p.z, q.z, r.z) };
      }));
      for (const { part, vertices } of silk) for (const i of vertices) {
        at(part, i, a); seen++;
        const covered = walls.some(wall => {
          if (a.x < wall.left || a.x > wall.right || a.y < wall.low || a.y > wall.high || wall.back > a.z - .004) return false;
          const ray = new THREE.Ray(a, b.set(0, 0, -1)).intersectTriangle(wall.p, wall.q, wall.r, false, hit);
          return Boolean(ray) && a.z - hit.z > .004 && a.z - hit.z < .3 && c.copy(hit).y > 1.45;
        });
        if (covered) hidden++;
      }
    }
    if (hidden / seen > worst) { worst = hidden / seen; worstAt = clip.name; }
  }
  mixer.stopAllAction();
  assert.ok(worst < .02, `${(worst * 100).toFixed(1)}% of the ribbons lie under his collar in ${worstAt}`);
  summary.push(`ribbons: at most ${(worst * 100).toFixed(1)}% covered${worstAt && ` (${worstAt})`}`);
}

// The functions with which the board drives them.
const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const wanted = ['playCharacterClip', 'startJohnCastAnimation', 'advanceJohnAttack', 'popeFallsAsHimself', 'playPopeGesture', 'updateJohnAnimation', 'startJohnBlessingAnimation', 'finishBlessingPresentation',
  'fremenAnimationState', 'obiWanAttackFor', 'obiWanHitDelay', 'restObiWan', 'playFremenGesture', 'startObiWanAttack', 'startObiWanPowerAnimation', 'obiWanPowerEffectFinished', 'finishObiWanPowerAnimation',
  'setObiWanDanceThroughGroundOffset', 'sampleDanceThrough', 'poseObiWanForDanceThrough', 'finishObiWanDanceThrough', 'obiWanDanceThroughPresentationBlocked', 'syncObiWanLightsaberVisual', 'updateObiWanLightsaberAnimation', 'updateObiWanAnimation', 'updateFremenStance',
  'playObiWanDeathAnimation'];
const production = source.statements.filter(node => ts.isFunctionDeclaration(node) && wanted.includes(node.name?.text ?? ''));
assert.equal(production.length, wanted.length, 'Every function is still in main.ts');
let clock = 1_000;
const player: Record<string, any> = { id: 'P1', character: 'shinobi', hp: 10, spiritForm: false, lightsaberBuff: false };
const gameState: Record<string, any> = { players: { P1: player }, activePlayerId: 'P1', phase: 'active', objectPushAnimations: [] };
const groups = new Map<string, THREE.Group>(), moves = new Map<string, any>(), johnWaits = new Map<string, any>(), obiWaits = new Map<string, any>(), released: string[] = [], beams: any[] = [];
const nothing = () => {}, shows: string[] = [];
const board = runInNewContext(`${ts.transpileModule(production.map(node => node.getText(source)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}\n({ ${wanted.join(', ')} });`, {
  THREE, Math, Number, Boolean, console, ...johnMoves, ...johnSpirit, ...obiAttacks, ...obiDance, ...obiFlip, ...pope,
  FREMEN_DANCE_FADE, FREMEN_GESTURES, FremenRig, fremenAttack, fremenAttackClip, canAdvanceClip, performance: { now: () => clock }, OBI_WAN_DANCE_THROUGH_MODEL_Y_OFFSET: -.08,
  gameState, dummyGroups: groups, movementAnimations: moves, johnCastWaits: johnWaits, obiWanAttackImpactWaits: obiWaits, johnBlessedBeams: beams, blessingPresentationQueues: new Map(), objectMovementAnimations: new Map(), processedObjectPushAnimations: new Set(),
  FREMEN_CUES, startForceShow: nothing, startJumpShow: nothing, trailForce: nothing, spellRigOf: () => undefined,
  startSpellShow: (_id: string, clip: string) => { shows.push(clip); },
  characterLookFor: () => 'fremen', debugRecorder: { event: nothing }, isCharacterSliding: () => false, updateObiWanMeditation: nothing, renderUI: nothing, wizardTargetGroup: () => undefined,
  characterFacingRotation: (_group: unknown, x: number, z: number) => Math.atan2(x, z), makeObiWanBladeMaterial: () => Object.assign(new THREE.MeshStandardMaterial(), { userData: { reveal: { value: 0 } } }),
  releaseBlessingPresentation: (presentation: any) => { if (!presentation.released) released.push(presentation.cardId); presentation.released = true; },
}) as Record<string, (...args: any[]) => any>;

// The Pope.
{
  const model = clone(john.scene) as THREE.Group, group = new THREE.Group(), body = new THREE.Group();
  model.scale.setScalar(POPE_SCALE); model.rotation.y = Math.PI; group.add(body); body.add(model); groups.set('P1', group);
  const mixer = new THREE.AnimationMixer(model), rig = new PopeRig(model, mixer, john.animations);
  const death = mixer.clipAction(john.animations.find(clip => clip.name === 'Dead')!).setLoop(THREE.LoopOnce, 1); death.clampWhenFinished = true;
  rig.actions.Idle.play(); mixer.update(0);
  const state: Record<string, any> = { mixer, actions: rig.actions, current: 'Idle', body, model, spirit: false, healthAnchor: rig.healthAnchor, death, pope: rig, routeDistance: 0 };
  Object.assign(group.userData, { johnNormalAnimation: state, johnAnimation: state, character: 'john-christ' });
  player.character = 'john-christ';
  const playing = () => state.actions[state.current].getClip().name as string;
  const weight = () => Object.values(rig.clips).reduce((sum, action) => sum + (action.isScheduled() && action.enabled ? action.getEffectiveWeight() : 0), 0);
  const tick = (seconds: number, check?: () => void) => { for (let left = seconds; left > 1e-9; left -= 1 / 60) { const before = playing(); clock += 1000 / 60; board.updateJohnAnimation(group, 'P1', 1 / 60); assert.ok(playing() !== before || weight() > .9 && weight() < 1.1,
      `${playing()}: weight ${weight().toFixed(2)}`); check?.(); } };
  const until = (done: () => boolean, limit: number) => { const start = clock; while (!done()) { assert.ok(clock - start < limit * 1000, `nothing after ${limit} s in ${playing()}`); tick(1 / 60); } return (clock - start) / 1000; };
  const at = (name: string) => { group.updateMatrixWorld(true); return model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()); };

  const classic = clone(johnClassic.scene) as THREE.Group; classic.scale.setScalar(johnMoves.JOHN_MODEL_SCALE); classic.updateMatrixWorld(true);
  group.updateMatrixWorld(true);
  const bar = rig.healthAnchor.getWorldPosition(new THREE.Vector3()).y;
  assert.ok(Math.abs(bar - attachJohnHealthAnchor(classic).getWorldPosition(new THREE.Vector3()).y) < .08, `health bar at ${bar.toFixed(2)}`);

  for (const [card, attack] of Object.entries(POPE_ATTACKS)) {
    const slot = johnMoves.johnAttackAnimation(card as never), wait = { spirit: false, released: false };
    johnWaits.set('P1', wait);
    assert.ok(board.startJohnCastAnimation(state, slot, card)); assert.equal(playing(), attack.clip, card);
    const seconds = until(() => state.attack.releaseReached, 2);
    assert.ok(Math.abs(seconds - attack.release) < .04, `${card}: released after ${seconds.toFixed(2)} s, not ${attack.release}`);
    const origin = rig.castPoint.getWorldPosition(new THREE.Vector3());
    assert.ok(origin.y > .9 && origin.y < 3.2, `${card} leaves him at ${origin.y.toFixed(2)}`);
    if (slot === 'BlessedBeam') {
      // The pose is held for as long as the beam burns.
      tick(2); assert.ok(Math.abs(state.actions[slot].time - attack.hold) < .02, `${card} holds at ${state.actions[slot].time}`);
      const hand = at('LeftPalm'); tick(1); assert.ok(at('LeftPalm').distanceTo(hand) < 1e-4);
    }
    wait.released = true; johnWaits.delete('P1');
    until(() => !state.attack, 3); assert.equal(state.current, 'Idle'); tick(.4);
  }
  // The same slot twice in a row with different cards, without a pause in between.
  board.startJohnCastAnimation(state, 'Attack', 'enforce'); tick(.3); board.startJohnCastAnimation(state, 'Attack', 'blessed-might'); assert.equal(playing(), 'Blessed_Might'); until(() => !state.attack, 4); tick(.4);

  for (const card of ['blessing-prayer', 'blessing-faith', 'blessing-swiftness', 'blessing-might']) {
    const presentation: Record<string, any> = { playerId: 'P1', cardId: card, released: false }, own = popeBlessing(card);
    assert.ok(board.startJohnBlessingAnimation(state, presentation, clock)); assert.equal(playing(), own.clip);
    const seconds = until(() => presentation.released, 3);
    assert.ok(Math.abs(seconds - (own.release - own.from)) < .04, `${card} after ${seconds.toFixed(2)} s`);
    until(() => !state.blessing, 3); assert.ok(clock < presentation.finishBy, 'Before the fallback'); tick(.4);
  }
  assert.equal(released.length, 4);

  for (const [card, gesture] of Object.entries(POPE_GESTURES)) {
    board.playPopeGesture('P1', card, new THREE.Vector3(3, 0, 0)); assert.equal(playing(), gesture.clip, card);
    assert.equal(shows.pop(), gesture.clip, `${card} has its light`);
    assert.ok(Math.abs(group.rotation.y - Math.PI / 2) < 1e-6);
    board.playPopeGesture('P1', 'hit'); assert.equal(playing(), gesture.clip, 'A hit does not cut a defence short.');
    until(() => state.current === 'Idle', 4); tick(.3);
    board.playPopeGesture('P1', card); tick(.2); board.startJohnCastAnimation(state, 'Attack', 'enforce'); assert.equal(playing(), 'Enforce');
    board.playPopeGesture('P1', card); assert.equal(playing(), 'Enforce', 'An attack goes first.'); until(() => !state.attack, 3); tick(.3);
  }
  board.playPopeGesture('P1', 'hit'); assert.equal(playing(), 'Hit'); until(() => state.current === 'Idle', 2);
  board.playPopeGesture('P1', 'attack-2'); assert.equal(state.current, 'Idle');

  // His feet stay planted.
  group.rotation.y = 0;
  for (const [squares, fastRun] of [[1, false], [1, true], [2, false], [4, false]] as const) {
    tick(.5);
    const distance = 1.92 * squares, duration = pope.popeMovementDuration(squares, fastRun);
    assert.ok(duration > 250 && duration < 1900, `${squares} squares in ${duration.toFixed(0)} ms`);
    const move = { from: new THREE.Vector3(), to: new THREE.Vector3(0, 0, -distance), startedAt: clock, duration, travelSquares: squares, fastRun };
    moves.set('P1', move);
    let slip = 0, travelled = 0, last: THREE.Vector3[] | undefined;
    for (let i = 1; i <= Math.ceil(duration / 1000 * 120); i++) {
      clock += 1000 / 120;
      group.position.z = -distance * Math.min(1, (clock - move.startedAt) / duration);
      board.updateJohnAnimation(group, 'P1', 1 / 120);
      const feet = ['LeftToes', 'RightToes'].map(at);
      if (last && i > 30) { const low = feet[0].y < feet[1].y ? 0 : 1; if (feet[low].y < PLANTED) { slip += Math.abs(feet[low].z - last[low].z); travelled += distance * 1000 / 120 / duration; } }
      last = feet;
    }
    assert.equal(playing(), squares === 1 && !fastRun ? 'Walk' : 'Running');
    if (travelled) assert.ok(slip / travelled < .35, `The Pope, ${squares} squares: feet slide ${(slip / travelled * 100).toFixed(0)}%`);
    moves.delete('P1'); group.position.z = 0;
  }

  // Waiting, and standing still when the players ask for it.
  tick(.5); const seen = new Set<string>(); tick(50, () => seen.add(playing())); assert.deepEqual([...seen].sort(), ['Idle', 'Idle_Blessing', 'Idle_Scepter']);
  until(() => state.current === 'Ambient', 20);
  const hold = new IdleAnimationHold(); hold.sync(state as never, true); group.userData.holdIdle = true;
  tick(25); hold.sync(state as never, true); assert.equal(state.current, 'Idle'); hold.sync(state as never, false); delete group.userData.holdIdle; tick(.3);

  // Struck down in his own shape he dies in it; as a spirit he does not.
  player.hp = 0;
  assert.equal(board.popeFallsAsHimself(group, 'P1'), true);
  group.userData.spiritVisualTarget = true; assert.equal(board.popeFallsAsHimself(group, 'P1'), false); delete group.userData.spiritVisualTarget;
  mixer.stopAllAction(); death.reset().play(); state.deathEndsAt = clock + 4500;
  for (let i = 0; i < 360; i++) board.updateJohnAnimation(group, 'P1', 1 / 60);
  assert.ok(at('Head').y < .8 && at('Hips').y < .6, 'He lies down.');
  player.hp = 10; tick(.3); assert.equal(state.deathEndsAt, undefined); assert.equal(state.current, 'Idle'); assert.ok(at('Head').y > 1.8);
  const mine = skins(model), materials = mine.map(part => part.material), ghost = new THREE.MeshBasicMaterial();
  applyCharacterHologram(model, true, () => ghost); assert.ok(mine.every(part => part.material === ghost)); applyCharacterHologram(model, false, () => ghost);
  assert.deepEqual(mine.map(part => part.material), materials);
}

// Fremen.
{
  const model = clone(obi.scene) as THREE.Group, group = new THREE.Group(), body = new THREE.Group();
  model.name = 'ObiWanImportedModel'; model.scale.setScalar(FREMEN_SCALE); body.name = 'ObiWanBody'; group.add(body); body.add(model); groups.set('P1', group);
  player.character = 'shinobi'; group.userData.playerId = 'P1';
  const state = board.fremenAnimationState(model, obi.animations, 0x169bd3), rig: FremenRig = state.fremen;
  group.userData.obiWanAnimation = state;
  const playing = () => state.actions[state.current].getClip().name as string;
  const all = new Set(Object.values(rig.actions));
  const weight = () => [...all].reduce((sum, action) => sum + (action.isScheduled() && action.enabled ? action.getEffectiveWeight() : 0), 0);
  const frame = (seconds = 1 / 60) => { clock += seconds * 1000; board.syncObiWanLightsaberVisual(group, player); board.updateObiWanAnimation(group, 'P1', moves.has('P1'), seconds, clock); board.updateObiWanLightsaberAnimation(group, seconds); measureBlade(); };
  const tick = (seconds: number, check?: () => void) => { for (let left = seconds; left > 1e-9; left -= 1 / 60) { const before = playing(); frame(); assert.ok(playing() !== before || weight() > .9 && weight() < 1.1,
      `${playing()}: weight ${weight().toFixed(2)}`); check?.(); } };
  const until = (done: () => boolean, limit: number) => { const start = clock; while (!done()) { assert.ok(clock - start < limit * 1000, `nothing after ${limit} s in ${playing()}`); tick(1 / 60); } return (clock - start) / 1000; };
  const at = (name: string) => { group.updateMatrixWorld(true); return model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()); };
  const inHand = () => model.getObjectByName('Saber')!.scale.y > .5;
  /** How close the lit blade comes to his head, trunk and legs. */
  let nearest = Infinity, nearestAt = '';
  const edge = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), blade = new THREE.Line3(), limb = new THREE.Vector3();
  const measureBlade = () => {
    if (!rig.blade.visible || state.actions[state.current].getEffectiveWeight() < .99) return;
    group.updateMatrixWorld(true);
    blade.set(rig.blade.localToWorld(from.set(0, .1, 0)), rig.blade.localToWorld(to.set(0, Math.max(.1, 1.02 * ((rig.blade.material as THREE.Material).userData.reveal as { value: number }).value), 0)));
    for (const name of ['Head', 'Neck', 'Chest', 'Spine', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) {
      const gap = blade.closestPointToPoint(model.getObjectByName(name)!.getWorldPosition(limb), true, edge).distanceTo(limb);
      if (gap < nearest) { nearest = gap; nearestAt = `${name} in ${playing()} at ${state.actions[state.current].time.toFixed(2)}`; }
    }
  };

  tick(.3); assert.ok(!rig.blade.visible && !inHand(), 'The saber hangs on his belt.');
  for (const card of ['light-the-saber', 'dance-through', 'force-disarm', 'cut-them-legs', 'hello-there', 'attack-2']) {
    const name = board.obiWanAttackFor('P1', card), own = FREMEN_ATTACKS[name as keyof typeof FREMEN_ATTACKS];
    board.startObiWanAttack(state, name); assert.equal(playing(), own.clip);
    const seconds = until(() => state.attack.impactReached, 2);
    assert.ok(Math.abs(seconds - board.obiWanHitDelay(name)) < .04, `${card}: ${seconds.toFixed(2)} s`);
    if (['light-the-saber', 'hello-there'].includes(card)) assert.ok(rig.blade.visible && inHand() && rig.light.intensity > 1, `${card} is struck with a lit saber`);
    if (['force-disarm', 'attack-2'].includes(card)) assert.ok(!rig.blade.visible, `${card} needs no saber`);
    until(() => !state.attack, 3); tick(.5); assert.equal(playing(), 'Idle'); assert.ok(!rig.blade.visible);
  }

  // The Lightsaber status arrives with the blow: the blade then stays lit in his hand.
  board.startObiWanAttack(state, board.obiWanAttackFor('P1', 'light-the-saber')); until(() => state.attack.impactReached, 2);
  player.lightsaberBuff = true;
  tick(3, () => assert.ok(rig.blade.visible && inHand(), `${playing()} at ${state.actions[state.current].time.toFixed(2)}: the blade went out`)); assert.equal(playing(), 'Idle_Saber');
  assert.equal(board.obiWanAttackFor('P1', 'attack-2'), 'Fremen_Saber_Strike');
  board.startObiWanAttack(state, 'Fremen_Saber_Strike'); until(() => !state.attack, 2); tick(.5, () => assert.ok(rig.blade.visible)); assert.equal(playing(), 'Idle_Saber');

  const walk = (squares: number, fastRun = false) => {
    const distance = 1.92 * squares, duration = squares * (squares > 1 || fastRun ? 303 : 1180), name = rig.gait(squares, fastRun);
    const move = { from: new THREE.Vector3(), to: new THREE.Vector3(0, 0, distance), startedAt: clock, duration, travelSquares: squares, fastRun };
    moves.set('P1', move);
    let slip = 0, travelled = 0, last: THREE.Vector3[] | undefined;
    for (let i = 1; i <= Math.ceil(duration / 1000 * 120); i++) {
      group.position.z = distance * Math.min(1, (clock + 1000 / 120 - move.startedAt) / duration);
      frame(1 / 120); assert.equal(playing(), name);
      const feet = ['LeftToes', 'RightToes'].map(at);
      if (last && i > 30) { const low = feet[0].y < feet[1].y ? 0 : 1; if (feet[low].y < PLANTED) { slip += Math.abs(feet[low].z - last[low].z); travelled += distance * 1000 / 120 / duration; } }
      last = feet;
    }
    if (travelled) assert.ok(slip / travelled < .35, `Fremen, ${name}: feet slide ${(slip / travelled * 100).toFixed(0)}%`);
    moves.delete('P1'); group.position.z = 0; tick(.5); assert.equal(playing(), rig.rest);
  };
  walk(1); walk(3); assert.ok(rig.blade.visible); player.lightsaberBuff = false; tick(1); assert.equal(playing(), 'Idle'); assert.ok(!rig.blade.visible && !inHand(), 'The status is gone, and so is the blade.');
  walk(1); walk(1, true); walk(5);

  for (const [card, gesture] of Object.entries(FREMEN_GESTURES)) {
    board.playFremenGesture('P1', card); assert.equal(playing(), gesture.clip); until(() => playing() === 'Idle', 4); tick(.4);
    board.playFremenGesture('P1', card); tick(.15); board.startObiWanAttack(state, 'Fremen_Kick'); board.playFremenGesture('P1', card); assert.equal(playing(), 'Kick'); until(() => !state.attack, 3); tick(.4);
  }

  // He holds the Force until the target is chosen and the effect is over.
  for (const pull of [false, true]) {
    const power = pull ? FREMEN_POWERS.pull : FREMEN_POWERS.throw;
    gameState[pull ? 'forcePull' : 'forceThrow'] = { casterId: 'P1' };
    board.startObiWanPowerAnimation(state, 'P1'); assert.equal(playing(), power.clip);
    tick(5); assert.equal(state.power.phase, 'holding'); assert.ok(Math.abs(state.actions.Power.time - power.hold) < .01);
    delete gameState.forcePull; delete gameState.forceThrow;
    Object.assign(state.power, { phase: 'resolving', resolvedAt: clock }); until(() => !state.power, 2); tick(.4); assert.equal(playing(), 'Idle');
  }

  // Dance Through: a low dance with his left fist on his hip. From the blow on he stays down, goes straight into the steps and rises only after the last.
  const hipHeight = () => at('Hips').y, onHip = () => at('LeftHand').distanceTo(at('Spine')), low = () => {
    assert.ok(hipHeight() < .76, `He stands up to ${hipHeight().toFixed(2)} in ${playing()} at ${state.actions[state.current].time.toFixed(2)}`);
    assert.ok(onHip() < .42, `His fist leaves his hip by ${onHip().toFixed(2)} in ${playing()}`);
  };
  const standing = hipHeight(); let leap = 0;
  const smooth = (run: () => void) => { const names = ['Hips', 'Head', 'LeftHand', 'RightHand'], before = names.map(at); run(); names.forEach((name, i) => { leap = Math.max(leap, at(name).distanceTo(before[i])); }); };
  for (const lit of [false, true]) {
    player.lightsaberBuff = lit; tick(.6);
    const name = board.obiWanAttackFor('P1', 'dance-through'); assert.equal(name, lit ? 'Fremen_Dance_Through_Saber' : 'Fremen_Dance_Through');
    gameState.phase = 'dance-through'; board.startObiWanAttack(state, name);
    obiWaits.set('P1', {}); until(() => state.attack.impactReached, 2); low(); assert.ok(rig.blade.visible && inHand(), 'The blow is struck with a lit saber.');
    // Something the blow set off is still going on: he waits, low and still.
    tick(1.5, low); assert.equal(playing(), 'Dance_Through'); const still = at('RightHand'); tick(.3, low); assert.ok(at('RightHand').distanceTo(still) < 1e-4 && rig.blade.visible);
    obiWaits.delete('P1'); tick(.3, low); assert.equal(playing(), 'Dance_Step'); assert.ok(at('RightHand').distanceTo(still) < .12, 'The dance starts from the stance in which the blow ends.');
    gameState.phase = 'active'; tick(.2); assert.ok(hipHeight() < standing - .1, 'He takes his time to stand up.'); tick(.6); assert.equal(playing(), lit ? 'Idle_Saber' : 'Idle');
    // No step is left to dance: he stands up by himself. And when the steps come late, he sinks again without a jolt.
    board.startObiWanAttack(state, name); until(() => !state.attack, 3); tick(.5); assert.ok(Math.abs(hipHeight() - standing) < .12); assert.equal(rig.blade.visible, lit);
    gameState.phase = 'dance-through'; leap = 0; for (let i = 0; i < 24; i++) smooth(() => frame()); low(); assert.ok(leap < .45, `He jumps ${leap.toFixed(2)} in one frame`);
    gameState.phase = 'active'; leap = 0; for (let i = 0; i < 48; i++) smooth(() => frame()); assert.ok(leap < .2, `He jumps ${leap.toFixed(2)} in one frame as he stands up`);
  }
  player.lightsaberBuff = false; tick(1);
  gameState.phase = 'dance-through'; tick(.4); assert.equal(playing(), 'Dance_Step');
  for (let step = 0; step < 3; step++) {
    const still = at('LeftPalm'); tick(.3, low); assert.ok(at('LeftPalm').distanceTo(still) < 1e-4, 'He waits for the next step.'); assert.ok(rig.blade.visible && inHand());
    const move: Record<string, any> = { from: new THREE.Vector3(), to: new THREE.Vector3(0, 0, 1.92), startedAt: clock, duration: 1000, danceThrough: true };
    moves.set('P1', move); let turned = 0;
    let slide = 0, last: THREE.Vector3[] | undefined;
    for (let i = 0; i < 60; i++) {
      group.position.z = 1.92 * Math.min(1, (clock + 1000 / 60 - move.startedAt) / move.duration); frame(); low(); assert.ok(rig.blade.visible && inHand());
      turned = Math.max(turned, at('RightHand').distanceTo(still));
      const feet = ['LeftToes', 'RightToes'].map(at); if (last) { const planted = feet[0].y < feet[1].y ? 0 : 1; slide += Math.hypot(feet[planted].x - last[planted].x, feet[planted].z - last[planted].z); } last = feet;
    }
    assert.ok(turned > .3, 'The saber sweeps.'); assert.ok(slide < .45, `His feet slide ${slide.toFixed(2)} in step ${step + 1}`); summary.push(`dance step ${step + 1}: planted foot slides ${slide.toFixed(2)} of 1.92`); move.completed = true; frame(); assert.ok(!moves.has('P1')); group.position.z = 0;
  }
  gameState.phase = 'active'; tick(.8); assert.equal(playing(), 'Idle'); tick(.6); assert.ok(!rig.blade.visible);

  // Double Jump: off the ground only while the tiles pass below him, and a pause in the air between the two steps.
  const first = obiFlip.obiWanFlipSegment(1, FREMEN_FLIP), second = obiFlip.obiWanFlipSegment(2, FREMEN_FLIP);
  assert.equal(obiFlip.obiWanFlipTravelProgress(1, second), 1); assert.equal(obiFlip.obiWanFlipTravelProgress(0, first), 0);
  let high = 0;
  for (const flip of [first, second]) {
    const move: Record<string, any> = { from: new THREE.Vector3(), to: new THREE.Vector3(0, 0, 1.92), startedAt: clock, duration: flip.durationMs, flip };
    gameState.phase = flip.holdAfter ? 'double-jump' : 'active'; gameState.doubleJump = { playerId: 'P1' };
    moves.set('P1', move);
    while (clock - move.startedAt < flip.durationMs) { frame(); assert.equal(playing(), 'Double_Jump'); high = Math.max(high, Math.min(at('LeftToes').y, at('RightToes').y)); }
    move.completed = true; frame();
    if (flip.holdAfter) { const air = at('Hips').y; for (let i = 0; i < 120; i++) frame(); assert.ok(Math.abs(at('Hips').y - air) < 1e-4); assert.equal(playing(), 'Double_Jump'); }
  }
  assert.ok(high > .5, `His feet rise to ${high.toFixed(2)}`); tick(.5); assert.equal(playing(), 'Idle');

  assert.ok(nearest > .12, `The blade comes within ${nearest.toFixed(2)} of his ${nearestAt}`);
  summary.push(`saber: never nearer than ${nearest.toFixed(2)} to his ${nearestAt}`);

  const seen = new Set<string>(); tick(50, () => seen.add(playing())); assert.deepEqual([...seen].sort(), ['Idle', 'Idle_Hood', 'Idle_Kata']);
  const hold = new IdleAnimationHold(); until(() => playing() !== 'Idle', 20); hold.sync(state, true); group.userData.holdIdle = true; tick(20); hold.sync(state, true); assert.equal(playing(), 'Idle'); hold.sync(state, false); delete group.userData.holdIdle;
  board.playFremenGesture('P1', 'block'); player.hp = 0; board.playObiWanDeathAnimation('P1', clock);
  assert.equal(state.deathEndsAt, undefined, 'Not before his model is ready'); group.userData.deathAnimationAvailable = true;
  assert.ok(board.playObiWanDeathAnimation('P1', clock) > clock + 4000); tick(6); assert.ok(at('Head').y < .8 && at('Hips').y < .6, 'He lies down.');
  board.playFremenGesture('P1', 'block'); assert.equal(playing(), 'Dead');
}

console.log(`The Pope and Fremen: 30 cards on 30 clips; casts, holds, blessings, gestures, planted feet, saber, Force, dance, jump, waiting and death passed.\n${summary.join('\n')}`);
