import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { FREMEN_ATTACKS, FREMEN_FLIP, FREMEN_GESTURES, FREMEN_MODEL, FREMEN_POWERS, FREMEN_SCALE, FremenRig, fremenAttack } from '../src/fremenAnimation.ts';
import * as johnMoves from '../src/johnChristLocomotion.ts';
import { isLoganSpell, startLoganBoltSequence } from '../src/loganAttackVisuals.ts';
import { LoganAnimation, LOGAN_CASTS, LOGAN_COMET_MODEL, LOGAN_GESTURES, LOGAN_SCALE } from '../src/loganAnimation.ts';
import { obiWanFlipSegment } from '../src/obiWanFlipAnimation.ts';
import { POPE_ATTACKS, POPE_BLESSINGS, POPE_GESTURES, POPE_MODEL, POPE_SCALE, popeAttack, PopeRig } from '../src/popeAnimation.ts';
import { FREMEN_CUES } from '../src/spellEffects/cues.ts';
import { danceStep, forceWake, jumpLand, jumpOff, jumpOnAir } from '../src/spellEffects/fremen.ts';
import { lightningHop, missileDart, shizzlePass, shizzleStart, shizzleStop, shizzleWake } from '../src/spellEffects/logan.ts';
import { guardianArrival } from '../src/spellEffects/pope.ts';
import { castShow, leavingPoint, momentShow, paceOf, prepareSpells, spellOfClip, SpellStage, spellWarmup, wakeShow, type Show, type SpellLook, type SpellRig } from '../src/spellEffects/spellShow.ts';

// The effects take their time from the page's clock; here the check turns it.
let clock = 1_000;
const real = performance.now.bind(performance);
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true });

const loader = new GLTFLoader();
await MeshoptDecoder.ready;
loader.setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);
const figure = async (look: SpellLook, path: string, scale: number) => {
  const bytes = readFileSync(new URL(`../public/${path}`, import.meta.url));
  const asset = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const model = clone(asset.scene) as THREE.Group; model.scale.setScalar(scale);
  const group = new THREE.Group(); group.position.set(3.84, .25, -1.92); group.rotation.y = .7; group.add(model);
  return { look, model, group, source: asset.scene, clips: asset.animations, tint: 0xff5d68 } satisfies SpellRig & { group: THREE.Group };
};
const [logan, pope, fremen] = await Promise.all([figure('comet', LOGAN_COMET_MODEL, LOGAN_SCALE), figure('pope', POPE_MODEL, POPE_SCALE), figure('fremen', FREMEN_MODEL, FREMEN_SCALE)]);
pope.model.rotation.y = Math.PI; pope.group.rotation.y += Math.PI;

// Every card of the three has its light. Only the plain kick goes without.
const clipsOf = {
  comet: [...Object.values(LOGAN_CASTS), ...Object.values(LOGAN_GESTURES)].map(entry => entry.clip).concat('Spellblock'),
  pope: [...Object.values(POPE_ATTACKS), ...Object.values(POPE_GESTURES), ...Object.values(POPE_BLESSINGS)].map(entry => entry.clip),
  fremen: [...Object.values(FREMEN_ATTACKS), ...Object.values(FREMEN_GESTURES), ...Object.values(FREMEN_POWERS)].map(entry => entry.clip).filter(clip => clip !== 'Kick' && clip !== 'Hit'),
};
for (const [look, clips] of Object.entries(clipsOf)) for (const clip of clips) assert.ok(spellOfClip(look as SpellLook, clip), `${look}: ${clip} has no effect`);
assert.equal(spellOfClip('fremen', 'Kick'), undefined);

const scene = new THREE.Scene();
const lights = () => scene.children.filter(child => (child as THREE.PointLight).isPointLight && child.visible).length;
/** No part may leave the board or lose its numbers. */
function sound(stage: SpellStage, name: string, at: THREE.Vector3) {
  for (const root of scene.children) {
    root.updateMatrixWorld(true);
    root.traverse(part => {
      if (!part.visible) return;
      assert.ok(part.matrixWorld.elements.every(Number.isFinite), `${name}: a part is nowhere`);
      const mesh = part as THREE.Mesh, material = mesh.material as THREE.ShaderMaterial | undefined;
      for (const uniform of Object.values(material?.uniforms ?? {})) {
        const value = uniform.value as unknown;
        if (typeof value === 'number') assert.ok(Number.isFinite(value), `${name}: a uniform is not a number`);
        else if (value instanceof THREE.Vector3 || value instanceof THREE.Color) assert.ok(value.toArray().every(Number.isFinite), `${name}: a uniform is not a number`);
      }
      const positions = mesh.geometry?.getAttribute('position')?.array;
      if (positions) for (let i = 0; i < positions.length; i += 7) assert.ok(Number.isFinite(positions[i]!), `${name}: a point is not a number`);
    });
    if ((root as THREE.PointLight).isPointLight && root.visible) assert.ok(root.position.distanceTo(at) < 14, `${name}: the light is far away`);
  }
  assert.ok(lights() <= 1, `${name}: more than one light`);
}

const stage = new SpellStage(scene);
const empty = scene.children.length;
let built = 0, buildMs = 0, slowestBuild = ['', 0] as [string, number], frames = 0, frameMs = 0, slowestFrame = ['', 0] as [string, number], mostParts = ['', 0] as [string, number];
const summary: string[] = [];
const wait = (seconds: number, frame?: () => void) => { for (let left = seconds; left > 1e-9; left -= 1 / 60) { clock += 1000 / 60; frame?.(); stage.update(clock); } };

for (const rig of [logan, pope, fremen]) {
  const started = real(); const next = prepareSpells(rig); let steps = 0, longest = 0;
  for (let more = true; more; steps++) { const from = real(); more = next(); longest = Math.max(longest, real() - from); }
  summary.push(`${rig.look}: ready in ${steps} steps and ${(real() - started).toFixed(0)} ms, ${longest.toFixed(0)} ms at most`);
  const mixer = new THREE.AnimationMixer(rig.model);
  for (const clipName of new Set(clipsOf[rig.look])) {
    const clip = rig.clips.find(candidate => candidate.name === clipName)!;
    rig.group.updateMatrixWorld(true);
    // Beside him, far away, and from high ground down.
    for (const [x, y, z] of [[1.92, 0, 0], [-7.68, 0, 5.76], [1.92, -1.1, 1.92]] as const) {
      const name = `${clipName} at ${Math.hypot(x, z).toFixed(1)}`, target = rig.group.position.clone().add(new THREE.Vector3(x, y, z));
      mixer.stopAllAction(); const action = mixer.clipAction(clip).reset().setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play(); mixer.update(0);
      const beats: [number, boolean][] = [];
      const begun = real();
      const show = stage.add(castShow(rig, clipName, paceOf(action), 0, { target, foe: () => target, away: target, bonus: true, burns: true, onBeat: (index, last) => beats.push([index, last]) }));
      assert.ok(show, name);
      const took = real() - begun; built++; buildMs += took; if (took > slowestBuild[1]) slowestBuild = [clipName, took];
      let parts = 0; show.effect.group.traverse(() => parts++); if (parts > mostParts[1]) mostParts = [clipName, parts];
      assert.ok(show.blocking, `${name}: the game waits for the blow`);
      let seen = 0;
      for (let t = 0; show.alive; t += 1 / 60) {
        assert.ok(t < clip.duration + 4, `${name} never ends`);
        clock += 1000 / 60; mixer.update(1 / 60);
        const from = real(); stage.update(clock); const spent = real() - from; frames++; frameMs += spent; if (spent > slowestFrame[1]) slowestFrame = [clipName, spent];
        if (Math.round(t * 60) % 9 === 0) { sound(stage, name, rig.group.position); seen = Math.max(seen, show.effect.group.children.filter(child => child.visible).length); }
      }
      const due = show.effect.beats?.length ?? 1;
      assert.deepEqual(beats, Array.from({ length: due }, (_, index) => [index, index === due - 1]), `${name}: every blow counts once`);
      assert.ok(seen > 0, `${name}: nothing was shown`);
      assert.equal(stage.size, 0, name); assert.equal(scene.children.length, empty, `${name} leaves something behind`);
    }
  }
  mixer.stopAllAction(); mixer.uncacheRoot(rig.model);
}

// He holds the Hand for as long as the choice takes; called off, it goes out; let go, it throws.
for (const ending of ['called off', 'thrown'] as const) {
  const mixer = new THREE.AnimationMixer(logan.model), action = mixer.clipAction(logan.clips.find(clip => clip.name === 'Magic_Hand')!).setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play(); mixer.update(0);
  const crate = logan.group.position.clone().add(new THREE.Vector3(3.84, 0, 0));
  const show = stage.add(castShow(logan, 'Magic_Hand', paceOf(action, true), 0, { target: crate, foe: () => crate, holds: { until: 1.5 } }))!;
  wait(.8, () => mixer.update(1 / 60)); action.paused = true; wait(20, () => mixer.update(1 / 60));
  assert.ok(show.alive && Math.abs(show.time - .8) < .03, `The hand waits at ${show.time.toFixed(2)}`);
  assert.equal(show.blocking, false, 'A held hand never blocks the game.');
  if (ending === 'called off') { action.stop(); wait(.1); assert.equal(show.alive, false, 'A spell called off goes out.'); }
  else { action.paused = false; wait(3, () => mixer.update(1 / 60)); assert.equal(show.alive, false); assert.ok(show.time > 1.5); }
  mixer.stopAllAction(); mixer.uncacheRoot(logan.model);
}

// What happens at a place, and the light behind a body that the game moves.
{
  const at = new THREE.Vector3(1, .2, 2), to = new THREE.Vector3(4, 1.4, 2);
  const moments: [string, Show][] = [['guardian', momentShow(guardianArrival, at, 1)], ['jump', momentShow(jumpOff, at)], ['air', momentShow(jumpOnAir, at)], ['landing', momentShow(jumpLand, at, 0, { delayMs: 300 })], ['dance', momentShow(danceStep, at, 2, { tint: 0x22ff88 })],
    ['start', momentShow(shizzleStart, at)], ['pass', momentShow(shizzlePass, at)], ['stop', momentShow(shizzleStop, at)], ['hop', momentShow(lightningHop, to.clone().setY(.2), 0, { route: [at, to], index: 1, delayMs: 200 })],
    ['dart', momentShow(missileDart, at, .4, { target: to, route: [at, new THREE.Vector3(2, 1.4, 5), to], index: 2, count: 3 })]];
  for (const [name, show] of moments) {
    stage.add(show); let t = 0;
    for (; show.alive; t += 1 / 60) { assert.ok(t < 6, `${name} never ends`); clock += 1000 / 60; stage.update(clock); if (Math.round(t * 60) % 9 === 0) sound(stage, name, at); }
    assert.ok(t > .3, `${name} is over at once`); assert.equal(scene.children.length, empty, name);
  }
  for (const [rig, bones, wake] of [[logan, ['Chest', 'Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Head'], shizzleWake], [fremen, ['Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'], forceWake]] as const) {
    for (const bone of bones) assert.ok(rig.model.getObjectByName(bone), `${rig.look}: no ${bone}`);
    let running = true; const show = stage.add(wakeShow(rig.model, [...bones], wake, () => running)), home = rig.group.position.clone();
    for (let i = 0; i < 90; i++) { rig.group.position.x += .06; rig.group.updateMatrixWorld(true); wait(1 / 60); if (i % 9 === 0) sound(stage, 'wake', rig.group.position); }
    assert.ok(show.alive); running = false; wait(.5); assert.equal(show.alive, false); rig.group.position.copy(home); rig.group.updateMatrixWorld(true);
  }
  const palm = leavingPoint(logan, 'Arcane_Missile', 'Right', to);
  assert.ok(palm.y > logan.group.position.y + .8 && palm.distanceTo(logan.group.position) < 2.4, 'The missiles leave his hand.');
  let kinds = 0; spellWarmup().traverse(part => { if ((part as THREE.Mesh).isMesh) kinds++; }); assert.ok(kinds >= 9, 'Everything the effects are drawn with is warmed up.');
}

// The board's own functions: the blow counts when the light lands, whatever happens to the clip.
const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const wanted = ['playCharacterClip', 'startJohnCastAnimation', 'advanceJohnAttack', 'playJohnCast', 'startPopeCastShow', 'deliverJohnCast', 'updateJohnCastProjectiles', 'spellRigOf', 'sharedSpellScene', 'startSpellShow',
  'playLoganSpell', 'beginLoganSpell', 'updateLoganPowerWaits', 'applyWizardPowerVisualIntent', 'finishWizardPowerAnimation', 'startLoganPerkShow',
  'startLightningShow', 'startMissileShow', 'startSpellblockShow', 'leadShizzleShow', 'startFremenAttackShow', 'startForceShow', 'trailForce', 'startJumpShow'];
const production = source.statements.filter(node => ts.isFunctionDeclaration(node) && wanted.includes(node.name?.text ?? ''));
assert.equal(production.length, wanted.length, 'Every function is still in main.ts');
const groups = new Map<string, THREE.Group>([['P1', pope.group], ['P2', logan.group]]), johnWaits = new Map<string, any>(), queue = new Map<string, any>(), powers = new Map<string, any>();
const fires = new Set<string>(), shizzleShows = new Map(), moves = new Map<string, any>();
let gliding = true;
const gameState: Record<string, any> = { players: { P1: { id: 'P1', character: 'john-christ', hp: 10, spiritForm: false, position: { x: 0, y: 0 } }, P2: { id: 'P2', character: 'magician', hp: 10, position: { x: 1, y: 1 } } }, spellProjectiles: [] };
const board = runInNewContext(`const LOGAN_PERK_LEAD_MS = 200, MISSILE_DART_MS = 520, MISSILE_GAP_MS = 70, CHAIN_LIGHTNING_STRIKE_MS = 320;
${ts.transpileModule(production.map(node => node.getText(source)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}\n({ ${wanted.join(', ')} });`, {
  THREE, Math, Number, Boolean, performance, ...johnMoves, popeAttack, spiritAttack: () => undefined, SPIRIT_OF_JUSTICE: true, LoganAnimation, LOGAN_CASTS, isLoganSpell, startLoganBoltSequence, castShow, paceOf, spellStage: stage, scene,
  gameState, dummyGroups: groups, johnCastWaits: johnWaits, johnBlessedBeams: [], johnCastProjectiles: [], loganCastingPlayers: queue, loganPowerWaits: powers, loganAttackVisuals: [], processedSpellProjectiles: new Set(), shownFireEvents: fires,
  fremenAttack, FREMEN_CUES, leavingPoint, momentShow, wakeShow, lightningHop, missileDart, shizzlePass, shizzleStart, shizzleWake, forceWake, jumpLand, jumpOff, jumpOnAir,
  shizzleShows, movementAnimations: moves, isShizzleGliding: () => gliding, spellblockVisual: null,
  ATTACK_IMPACT_TIMEOUT_MS: 8000, ARCHMAGE_RAISE_SECONDS: .5, characterFacingRotation: (_group: unknown, x: number, z: number) => Math.atan2(x, z) + Math.PI, debugRecorder: { event() {} }, syncBoard() {}, releaseWizardPowerTarget() {}, wizardTargetGroup: () => undefined,
  canAdvanceClip: (action: THREE.AnimationAction) => action.isRunning() && action.getMixer().timeScale > 0 && action.getEffectiveTimeScale() > 0,
}) as Record<string, (...args: any[]) => any>;
Object.assign(pope.group.userData, { spellRig: pope }); Object.assign(logan.group.userData, { spellRig: logan });
{
  const mixer = new THREE.AnimationMixer(pope.model), rig = new PopeRig(pope.model, mixer, pope.clips); rig.actions.Idle.play(); mixer.update(0);
  const state: Record<string, any> = { mixer, actions: rig.actions, current: 'Idle', model: pope.model, spirit: false, pope: rig, routeDistance: 0 }; pope.group.userData.johnNormalAnimation = state;
  const target = pope.group.position.clone().add(new THREE.Vector3(3.84, 1.25, 0));
  const tick = () => { clock += 1000 / 60; if (state.attack) board.advanceJohnAttack(state, 'P1', 1 / 60); else mixer.update(1 / 60); board.updateJohnCastProjectiles(clock, 1000 / 60); stage.update(clock); };
  for (const card of Object.keys(POPE_ATTACKS)) for (const trouble of ['none', 'interrupted', 'swept away'] as const) {
    gameState.spellProjectiles = [{ id: `${card}-${trouble}`, casterId: 'P1', style: 'cleanse-immolate' }]; fires.clear();
    let hits = 0; const begun = clock; let landed = 0;
    board.playJohnCast('P1', target, () => { hits++; landed = (clock - begun) / 1000; }, false, card);
    const show = johnWaits.get('P1').show as Show; assert.ok(show, `${card} has its own light`);
    assert.equal(fires.size, card === 'cleanse' || card === 'repent' ? 1 : 0, `${card}: only its own fire is taken over`);
    for (let i = 0; i < 480; i++) { if (i === 12 && trouble === 'interrupted') state.actions[state.current].stop(); if (i === 12 && trouble === 'swept away') show.dispose(); tick(); }
    assert.equal(hits, 1, `${card}, ${trouble}: ${hits} blows`); assert.equal(johnWaits.size, 0); assert.equal(state.attack, undefined, `${card}, ${trouble}: he stands again`);
    if (trouble === 'none') { const due = show.effect.hits[0]!; assert.ok(Math.abs(landed - due) < .05, `${card} counts at ${landed.toFixed(2)} s, not ${due.toFixed(2)}`); summary.push(`${card} ${landed.toFixed(2)} s`); }
  }
  assert.equal(board.sharedSpellScene('P1'), stage.offstage); pope.group.userData.spiritVisualTarget = true; assert.equal(board.sharedSpellScene('P1'), scene, 'His Spirit Form keeps its own effects.'); delete pope.group.userData.spiritVisualTarget;
}
{
  const rig = new LoganAnimation(logan.model, logan.clips); logan.group.userData.wizardAnimation = rig;
  const target = logan.group.position.clone().add(new THREE.Vector3(-3.84, 0, 1.92));
  const tick = () => { clock += 1000 / 60; rig.update(1 / 60, undefined, false, !queue.has('P2')); board.updateLoganPowerWaits(clock); stage.update(clock); };
  for (const trouble of [false, true]) for (const card of Object.keys(LOGAN_CASTS).filter(isLoganSpell)) {
    const blows: string[] = [], bonus = card === 'mana-barrage';
    board.playLoganSpell('P2', card, target, true, (index: number, last: boolean) => blows.push(`${index}${last ? ' last' : ''}`), bonus);
    board.playLoganSpell('P2', 'arcane-bolt', target, false, (index: number, last: boolean) => blows.push(`next ${index}${last ? ' last' : ''}`));
    for (let i = 0; i < 480; i++) { if (i === 10 && trouble) rig.actions[rig.current]!.stop(); tick(); }
    assert.deepEqual(blows, [...(bonus ? ['0', '1 last'] : ['0 last']), 'next 0 last'], `${card}${trouble ? ', interrupted' : ''}`);
    assert.equal(queue.size + powers.size, 0, card); assert.equal(rig.power, undefined, `${card}: his hands are free again`);
  }
  // A perk's cast is light only: nothing waits for it.
  board.applyWizardPowerVisualIntent({ kind: 'cast', playerId: 'P2', target, hold: false, spell: 'chain-lightning' }); assert.equal(stage.size, 1); assert.equal(stage.blocking, false);
  for (let i = 0; i < 300; i++) tick(); assert.equal(stage.size, 0);
}
{
  // What leaves Logan's hand, and his run through everyone in the way.
  const from = logan.group.position.clone().add(new THREE.Vector3(0, 1.25, 0)), to = from.clone().add(new THREE.Vector3(5.76, 0, 0)), third = to.clone().add(new THREE.Vector3(0, 0, 3.84));
  const start = (id: string) => [board.startLightningShow(id, from, to, 0), board.startLightningShow(id, to, third, 1), board.startMissileShow(id, [from, to], 3)];
  assert.ok(start('P2').every(Boolean)); assert.equal(stage.size, 5); wait(4); assert.equal(stage.size, 0);
  assert.ok(start('P1').every(shown => !shown), 'The others keep the shared bolts.'); assert.equal(stage.size, 0);
  logan.group.userData.playerId = 'P2'; moves.set('P2', { shizzle: true }); pope.group.position.copy(logan.group.position).add(new THREE.Vector3(.5, 0, 0));
  for (let i = 0; i < 60; i++) { board.leadShizzleShow('P2', logan.group); wait(1 / 60); }
  assert.equal(shizzleShows.get(logan.group).passed.size, 1, 'He goes through an enemy once.'); gliding = false; wait(2); assert.equal(stage.size, 0);
}
{
  const group = fremen.group; groups.set('P3', group); gameState.players.P3 = { id: 'P3', character: 'shinobi', hp: 10 }; Object.assign(group.userData, { spellRig: fremen });
  const mixer = new THREE.AnimationMixer(fremen.model), rig = new FremenRig(fremen.model, mixer, fremen.clips, () => new THREE.MeshStandardMaterial(), 0xffffff);
  const state: Record<string, any> = { mixer, actions: rig.actions, current: 'Idle', fremen: rig }, target = group.position.clone().add(new THREE.Vector3(0, 0, 1.92));
  for (const armed of [false, true]) for (const clip of Object.keys(FREMEN_ATTACKS)) {
    rig.armed = armed; state.attack = { clip, impactReached: false }; const own = fremenAttack(clip)!, action = board.playCharacterClip(state, clip, 0) as THREE.AnimationAction; action.time = own.from;
    board.startFremenAttackShow('P3', state, target); assert.equal(stage.size, clip === 'Fremen_Kick' ? 0 : 1, clip);
    wait(5, () => mixer.update(1 / 60)); assert.equal(stage.size, 0, clip); assert.equal(stage.blocking, false);
  }
  for (const power of Object.values(FREMEN_POWERS)) {
    rig.power = power; state.actions.Power = rig.actions[power.clip]; state.power = { phase: 'playing' }; const action = board.playCharacterClip(state, 'Power', 0) as THREE.AnimationAction;
    board.startForceShow('P3', state); wait(power.hold, () => mixer.update(1 / 60)); action.paused = true; wait(5); assert.equal(stage.size, 1, 'He holds the Force while the target is chosen.');
    board.startForceShow('P3', state, target, () => target); assert.ok(state.power.show.alive); action.paused = false; wait(.1, () => mixer.update(1 / 60)); assert.equal(stage.size, 1, 'One light reaches on from the other.'); wait(5, () => mixer.update(1 / 60)); assert.equal(stage.size, 0);
    board.playCharacterClip(state, 'Idle', 0); board.playCharacterClip(state, 'Power', 0); board.startForceShow('P3', state); wait(.1, () => mixer.update(1 / 60)); assert.equal(stage.size, 1); action.stop(); wait(.1); assert.equal(stage.size, 0, 'A power called off goes out.');
  }
  for (const step of [1, 2] as const) { state.flip = { from: group.position.clone(), to: target, startedAt: clock, flip: obiWanFlipSegment(step, FREMEN_FLIP) }; board.startJumpShow('P3', state, state.flip); assert.equal(stage.size, step === 1 ? 2 : 3); wait(3); assert.equal(stage.size, 1, 'The wake goes on until he stands.'); }
  state.flip = undefined; wait(1); assert.equal(stage.size, 0);
}
stage.clear(); assert.equal(scene.children.length, empty);
console.log(`PASS: ${built} casts of 45 effects, ${frames} frames. Building ${(buildMs / built).toFixed(1)} ms on average, at most ${slowestBuild[1].toFixed(0)} ms (${slowestBuild[0]}); a frame ${(frameMs / frames).toFixed(2)} ms, at most ${slowestFrame[1].toFixed(1)} ms (${slowestFrame[0]}); at most ${mostParts[1]} parts (${mostParts[0]}).\n${summary.join(' · ')}`);
