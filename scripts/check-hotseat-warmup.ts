import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { withCombatVisualsForWarmup } from '../src/combat-visual-pool.ts';
import { JohnRepentFire } from '../src/johnRepentFire.ts';
import { setJohnSpiritTransparency } from '../src/johnChristSpirit.ts';
import { prewarmPointLightVariants } from '../src/shader-warmup.ts';
import { fakeRenderer } from './fake-webgl-renderer.ts';

// Regression: Cleanse destroyed a Spirit Guardian, a third point light compiled 16
// programs in one 1140 ms frame, and the 900 ms destruction expired undrawn.
const text = readFileSync('src/main.ts', 'utf8');
const source = ts.createSourceFile('src/main.ts', text, ts.ScriptTarget.Latest, true);
const extract = (name: string) => {
  const node = source.statements.find(item => ts.isFunctionDeclaration(item) && item.name?.text === name);
  assert.ok(node, name);
  return node.getText(source);
};
const load = (names: string[], context: Record<string, unknown>) => {
  runInNewContext(ts.transpile(names.map(extract).join('\n'), { target: ts.ScriptTarget.ES2022 }), context);
  return context as any;
};

// Every Hotseat start must request the loading screen, whose reveal warms the shaders.
for (const inlineLoading of [true, false]) {
  const calls: string[] = [];
  const context = load(['startHotseatState'], {
    botChallengeSession: null, mortalKombatSession: null, restartHotseat: null, returnToHotseatSetup: null,
    prepareGameResources: async () => {}, setAssetPreparationStatus() {},
    preferredMerylinLook: () => 'classic', firstHotseatMerylinLook: undefined, preferredOrkkLook: () => 'classic', firstHotseatOrkkLook: undefined, preferredCharacterLooks: () => ({}), firstHotseatCharacterLooks: undefined, matchCharacters: () => [],
    trackGameAssetPreparation(promise: Promise<unknown>, blocking = false) { calls.push(`track:${blocking}`); return promise; },
    enterHotseatState() { calls.push('enter'); }, reportDiagnosticError(_: string, error: unknown) { throw error; },
  });
  const state = { players: { P1: { character: 'john-christ' }, P2: { character: 'john-christ' } } };
  assert.equal(await context.startHotseatState(() => state, false, false, { inlineLoading }), true);
  assert.deepEqual(calls, inlineLoading ? ['track:false', 'enter', 'track:true'] : ['track:true', 'enter']);
  calls.length = 0;
  assert.equal(await context.startHotseatState(() => state, false, false, { inlineLoading, beforeStart: () => false }), false);
  assert.equal(calls.length, 1, 'Cancelled setup never opens the loading screen');
}
assert.match(extract('prepareArenaGraphics'), /johnFireWarmup \?\?= createJohnFireImpact/);
const fire = load(['createJohnFireImpact'], { THREE }).createJohnFireImpact(true);
assert.equal(fire.flames.length, 7);
assert.equal(fire.group.children.length, 9, 'Flames, ring and light');

const destruction = { startedAt: 1000, destroy: true }, push = { startedAt: 1000 }, flames = { startedAt: 1000 };
const late = { startedAt: 2100, destroy: true };
const { resumeImpactEffectsAfterStall } = load(['resumeImpactEffectsAfterStall'], {
  objectMovementAnimations: new Map(Object.entries({ destruction, push, late })), holyFireAnimations: [flames],
});
resumeImpactEffectsAfterStall(1017, 17);
assert.equal(destruction.startedAt, 1000, 'Normal frames keep real time');
resumeImpactEffectsAfterStall(2142, 1133);
assert.equal(2142 - destruction.startedAt, 59, 'Destruction resumes where it was last drawn');
assert.equal(2142 - flames.startedAt, 59);
assert.equal(late.startedAt, 2142, 'An effect queued during the stall is not pushed into the future');
assert.equal(push.startedAt, 1000);
// Regression: the first cast projectile stalled 499 ms on two unprepared programs, and
// entering Spirit Form another 194 ms. Count the programs the real renderer creates.
for (const prepared of [false, true]) {
  const { createJohnCastProjectile } = load(['createJohnCastProjectile'], { THREE });
  const renderer = fakeRenderer();
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), zero = new THREE.Vector3();
  camera.position.z = 5;
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  const texture = () => new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const board = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: texture() }));
  const geometry = new THREE.BoxGeometry(), count = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
  const robe = new THREE.MeshStandardMaterial({ map: texture() });
  const john = new THREE.SkinnedMesh(geometry, robe), bone = new THREE.Bone();
  john.add(bone); john.bind(new THREE.Skeleton([bone]));
  setJohnSpiritTransparency(robe, false);
  board.castShadow = john.castShadow = true;
  scene.add(sun, new THREE.HemisphereLight(), board, john);
  const draw = () => renderer.render(scene, camera);
  const roots = prepared ? [createJohnCastProjectile(new THREE.Vector3(0, 0, 1)), new JohnRepentFire(0, zero, [zero]).group] : [];
  // compileAsync polls link status with timers; submission is what matters here.
  const compiler = { async compileAsync(...args: Parameters<typeof renderer.compile>) { return renderer.compile(...args); } };
  await withCombatVisualsForWarmup(scene, roots, () =>
    prewarmPointLightVariants(compiler as never, scene, camera, 3, prepared ? draw : undefined));
  draw();
  const known = new Set(renderer.info.programs!.map(program => (program as any).cacheKey));
  const added = () => renderer.info.programs!.filter(program => !known.has((program as any).cacheKey)).length;
  const projectile = createJohnCastProjectile(new THREE.Vector3(1, 0, 0));
  scene.add(projectile); draw(); draw();
  const castPrograms = added();
  setJohnSpiritTransparency(robe, true); draw(); draw();
  projectile.removeFromParent(); draw(); draw();
  const fire = new JohnRepentFire(0, zero, [zero]);
  scene.add(fire.group); draw();
  if (prepared) assert.equal(added(), 0, 'Casting, Spirit Form and Repent! reuse warmed programs');
  else {
    assert.ok(castPrograms >= 1, 'The fixture reproduces the unprepared projectile');
    assert.ok(added() > castPrograms, 'The fixture reproduces the unprepared shadow and fire programs');
  }
}
console.log('Hotseat warmup checks passed: inline starts warm shaders, Cleanse flames are prepared, impact effects survive a stalled frame.');
