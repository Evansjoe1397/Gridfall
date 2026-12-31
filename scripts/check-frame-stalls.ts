import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js';
import { OverlayMeasurements, positionOverlay, statusOverlayBounds } from '../src/overlay-layout.ts';
import { combatLightVariants, isScenePrewarming, prewarmPointLightVariants, scheduleCombatShaders, visiblePointLightCount } from '../src/shader-warmup.ts';
import { assign, createActor, setup } from 'xstate';
import { FrameWorkProfiler } from '../src/frame-work.ts';
import { CombatVisualPool, withCombatVisualsForWarmup } from '../src/combat-visual-pool.ts';
import { JohnBlessedBeam } from '../src/johnBlessedBeam.ts';
import { DragonClawsFire } from '../src/dragonClawsFire.ts';
import { FyrebanksFireBeam } from '../src/fyrebanksFireBeam.ts';
import { FireboltVisual } from '../src/fireboltVisuals.ts';
import { createFlameWardShield, disposeFlameWardShield } from '../src/flame-ward-visuals.ts';

// Geometry getters deliberately fail: the animation-facing cache must never use them.
const element = { getBoundingClientRect() { throw new Error('Forced layout'); },
  get clientWidth() { throw new Error('Forced layout'); }, get offsetWidth() { throw new Error('Forced layout'); } } as unknown as HTMLElement;
let deliver!: ResizeObserverCallback;
const observed = new Set<Element>();
const sizes = new OverlayMeasurements(callback => {
  deliver = callback;
  return { observe: target => { observed.add(target); }, unobserve: target => { observed.delete(target); } };
});
sizes.observe(element); sizes.observe(element);
assert.equal(observed.size, 1);
assert.equal(sizes.statusBounds(element, 100, 200, 0.5), undefined);
deliver([{ target: element, borderBoxSize: [{ inlineSize: 216, blockSize: 64 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
assert.equal(sizes.width(element), 216);
assert.deepEqual(sizes.statusBounds(element, 100, 200, 0.5), { left: 46, right: 154, top: 159, bottom: 191, width: 108, height: 32 });
deliver([{ target: element, borderBoxSize: [{ inlineSize: 0, blockSize: 0 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
assert.equal(sizes.width(element), 216, 'Hiding an element retains its last intrinsic size');
sizes.forget(element);
assert.equal(observed.size, 0);
assert.equal(sizes.width(element), 0);
deliver([{ target: element, borderBoxSize: [{ inlineSize: 300, blockSize: 64 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
assert.equal(sizes.width(element), 0, 'Late resize notifications cannot revive an unobserved element');

// Compare analytical bounds against the CSS transform matrix, including transform-origin.
for (const scale of [0.28, 0.5, 1.15]) {
  const width = 216, height = 64, x = 713.25, y = 288.75;
  const transform = new THREE.Matrix4().makeTranslation(width / 2, height, 0)
    .multiply(new THREE.Matrix4().makeTranslation(x, y, 0))
    .multiply(new THREE.Matrix4().makeTranslation(-width / 2, -height - 9, 0))
    .multiply(new THREE.Matrix4().makeScale(scale, scale, 1))
    .multiply(new THREE.Matrix4().makeTranslation(-width / 2, -height, 0));
  const corners = [new THREE.Vector3(), new THREE.Vector3(width, height, 0)].map(point => point.applyMatrix4(transform));
  const bounds = statusOverlayBounds(x, y, scale, width, height);
  assert.ok(Math.abs(bounds.left - corners[0].x) < 1e-9);
  assert.ok(Math.abs(bounds.top - corners[0].y) < 1e-9);
  assert.ok(Math.abs(bounds.right - corners[1].x) < 1e-9);
  assert.ok(Math.abs(bounds.bottom - corners[1].y) < 1e-9);
}
const properties = new Map<string, string>();
positionOverlay({ style: { setProperty: (key: string, value: string) => properties.set(key, value) } } as unknown as HTMLElement, 12.5, 29.75);
assert.deepEqual([...properties], [['--overlay-x', '12.5px'], ['--overlay-y', '29.75px']]);

// Guard the actual frame functions against reintroducing read/write layout loops.
const source = ts.createSourceFile('src/main.ts', readFileSync('src/main.ts', 'utf8'), ts.ScriptTarget.Latest, true);
const hotFunctions = ['updateCharacterHealthBars', 'updateOverheadStatusRows', 'updateDamageVisuals', 'updatePerkUseLabels', 'updateCharacterCalloutBubbles', 'updateObjectCalloutBubbles'];
for (const name of hotFunctions) {
  const declaration = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name)!;
  assert.ok(declaration, name);
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAccessExpression(node)) {
      assert.ok(!['getBoundingClientRect', 'clientWidth', 'clientHeight', 'offsetWidth', 'offsetHeight'].includes(node.name.text), `${name} reads layout: ${node.name.text}`);
      if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'style') {
        assert.ok(!['left', 'top'].includes(node.name.text), `${name} must move overlays with transforms`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(declaration);
}

const arenaLoop = source.statements.find(node => ts.isExpressionStatement(node)
  && node.expression.getText(source).startsWith('renderer.setAnimationLoop('));
assert.ok(arenaLoop);
// Register the actual callback in a Node context. No WebGL or DOM is bootstrapped.
let tick!: (time: number) => void;
let blocked = '', skipped = 0;
const enteredGame = new Error('Reached playback');
const loopContext = {
  previousFrameTime: 0, scene: {}, camera: {},
  renderer: { setAnimationLoop(cb: typeof tick) { tick = cb; }, render() { assert.fail('Rendered a suspended frame'); } },
  document: { get hidden() { return blocked === 'background'; } },
  assetLoading: { get hidden() { return blocked !== 'loading'; } },
  game: { classList: { contains: (key: string) => key === 'hidden' && blocked === 'lobby' } },
  isScenePrewarming: () => blocked === 'prewarming',
  replayLibrary: { get active() { return blocked === 'library'; } },
  debugRecorder: { recordingEnabled: false, skipFrame() { skipped++; } },
  developerPanel: { visible: false }, isReplayViewer: true,
  updateReplayPlayback() { throw enteredGame; },
};
runInNewContext(ts.transpile(arenaLoop.getText(source), { target: ts.ScriptTarget.ES2022 }), loopContext);
for (const reason of ['background', 'loading', 'lobby', 'prewarming', 'library']) {
  blocked = reason;
  const previous = skipped;
  const now = loopContext.previousFrameTime + 60_000;
  tick(now);
  assert.equal(skipped, previous + 1, reason + ' must break the recorder frame baseline');
  assert.equal(loopContext.previousFrameTime, now, reason + ' must rebase the animation delta');
}
blocked = '';
assert.throws(() => tick(loopContext.previousFrameTime + 16), error => error === enteredGame, 'Resume gameplay after loading');

// Production XState notifications are synchronous. A state application must
// publish the hand once, after latching and synchronizing the scene.
{
  const names = new Set(['selectionMachine', 'selection', 'fullRenderPending', 'diagnosticSelectionKey']);
  const logic = source.statements.filter(node =>
    ts.isVariableStatement(node) && node.declarationList.declarations.some(d => names.has(d.name.getText(source)))
    || ts.isFunctionDeclaration(node) && ['clearSelectionForRender', 'renderAll'].includes(node.name!.text)
    || ts.isExpressionStatement(node) && node.getText(source).startsWith('selection.subscribe('));
  const events: string[] = [];
  const state: any = {
    assign, createActor, setup, performance, debugRecorder: { event() {} }, quickAttackEligibilityCache: null,
    pendingObjectAttackConfirmation: null, pendingQuickAttackTargetId: null, byId: () => ({ classList: { contains: () => true } }),
    renderCombatReveal() { events.push('reveal'); }, syncBoard() { events.push('board'); },
    updateCharacterHealthBars() {}, scheduleMerylinBot() {},
    renderUI(already = false) { if (!already) events.push('reveal'); events.push('ui'); },
  };
  runInNewContext(ts.transpile(logic.map(n => n.getText(source)).join('\n') + '\nglobalThis.actor=selection;', { target: ts.ScriptTarget.ES2022 }), state);
  state.actor.send({ type: 'SELECT_MOVE' });
  assert.deepEqual(events.splice(0), ['reveal', 'ui']);
  for (let i = 0; i < 100; i++) {
    state.clearSelectionForRender();
    assert.equal(state.actor.getSnapshot().context.selection.kind, 'none');
    state.renderAll();
    assert.deepEqual(events.splice(0), ['reveal', 'board', 'ui']);
  }
  state.actor.send({ type: 'SELECT_ATTACK', cardInstanceId: 'c1' });
  assert.deepEqual(events, ['reveal', 'ui']);
  state.actor.stop();
}
const prepareGraphics = source.statements.find(node => ts.isFunctionDeclaration(node)
  && node.name?.text === 'prepareArenaGraphics');
assert.ok(prepareGraphics);
assert.match(prepareGraphics.getText(source), /resize\(\);[\s\S]*prewarmPointLightVariants\(renderer, scene, camera, extraLightVariants, \(\) => renderer\.render\(scene, camera\)\)[\s\S]*renderer\.render\(scene, camera\)/,
  'Loading sizes the arena and warms its shaders before submitting the first frame.');

// Exercise Three's actual program-key implementation, without a WebGL context.
const programs = WebGLPrograms({ outputColorSpace: THREE.SRGBColorSpace }, {}, {}, { precision: 'highp', logarithmicDepthBuffer: false }, {}, {});
const keyFor = (count: number) => programs.getProgramCacheKey({ shaderID: 'physical', isRawShaderMaterial: false, numPointLights: count, customProgramCacheKey: '' });
assert.notEqual(keyFor(1), keyFor(2), 'A spell light changes the real Three shader key');
{
  const world = new THREE.Scene(), eye = new THREE.PerspectiveCamera();
  const skin = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
  world.add(skin);
  for (let i = 0; i < 16; i++) world.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()));
  world.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()));
  const original = [...world.children];
  const prepared = new Set<string>();
  let pending: IdleRequestCallback | undefined, playing = true, completed = 0, submitted = 0;
  const idle = {
    requestIdleCallback(cb: IdleRequestCallback) { assert.equal(pending, undefined); pending = cb; return 1; },
    cancelIdleCallback() { pending = undefined; },
  };
  function runIdle(budget = 10) {
    assert.ok(pending);
    const work = pending; pending = undefined;
    work({ timeRemaining: () => budget, didTimeout: false });
    assert.equal(isScenePrewarming(world), false);
    assert.equal(visiblePointLightCount(world, eye), 0);
  }
  const compiler = { compile(batch: THREE.Object3D, camera: THREE.Camera, target?: THREE.Scene | null) {
    assert.equal(camera, eye);
    assert.equal(target, world);
    let lights = 0;
    batch.traverseVisible(node => { if (node instanceof THREE.PointLight) lights++; });
    const materials = new Set<THREE.Material>();
    batch.traverse(node => {
      assert.ok(node instanceof THREE.Mesh && node.parent === world);
      assert.ok(node.material instanceof THREE.MeshStandardMaterial);
      materials.add(node.material);
      if (node === skin) prepared.add(keyFor(lights));
    });
    assert.ok(materials.size <= 8);
    submitted++;
    return materials;
  } };
  const schedule = () => scheduleCombatShaders(compiler, world, eye, combatLightVariants(false, true), idle,
    () => !playing, stats => { completed++; assert.equal(stats.meshes, 17); }, e => { throw e; });
  const cancel = schedule();
  runIdle();
  playing = false;
  runIdle(.5);
  assert.equal(submitted, 0);
  runIdle();
  cancel();
  assert.equal(pending, undefined);
  assert.deepEqual(world.children, original);
  const stop = schedule();
  runIdle();
  world.remove(original[9]); // A later state has retired this object.
  for (let i = 0; i < 20 && !completed; i++) runIdle();
  assert.equal(completed, 1);
  assert.deepEqual([...prepared], [1, 2, 3, 4].map(keyFor));
  assert.equal(pending, undefined);
  assert.equal(combatLightVariants(true, true), 5);
  stop();
}
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
const original = new THREE.PointLight(0xffaa00, 0, 5);
const hidden = new THREE.Group(); hidden.visible = false; hidden.add(new THREE.PointLight());
const otherLayer = new THREE.PointLight(); otherLayer.layers.set(2);
scene.add(original, hidden, otherLayer);
const children = [...scene.children];
const warmed = new Set<string>(), counts: number[] = [];
const compiler = { async compileAsync() {
  const count = visiblePointLightCount(scene, camera);
  counts.push(count); warmed.add(keyFor(count));
  return new Set<THREE.Material>();
} };
await prewarmPointLightVariants(compiler, scene, camera);
assert.deepEqual(counts, [1, 2, 3, 4], 'Zero-intensity visible lights must prewarm additional variants');
assert.deepEqual(scene.children, children, 'Warmup must not retain extra scene lights');
assert.equal(isScenePrewarming(scene), false);
for (const count of [2, 3, 4, 1, 2]) assert.ok(warmed.has(keyFor(count)), 'Common spell-light keys were prepared before gameplay');
assert.equal(original.intensity, 0);
for (const failAt of [1, 3]) {
  let calls = 0;
  await assert.rejects(prewarmPointLightVariants({ async compileAsync() {
    if (++calls === failAt) throw new Error('compile failure');
    return new Set<THREE.Material>();
  } }, scene, camera), /compile failure/);
  assert.deepEqual(scene.children, children, 'Failed compilation must clean up temporary lights');
  assert.equal(isScenePrewarming(scene), false);
}
let release!: () => void, calls = 0;
const concurrent = { async compileAsync() {
  if (++calls === 1) await new Promise<void>(resolve => { release = resolve; });
  return new Set<THREE.Material>();
} };
const first = prewarmPointLightVariants(concurrent, scene, camera);
const second = prewarmPointLightVariants(concurrent, scene, camera);
assert.equal(first, second, 'Concurrent preparation must share one warmup');
assert.ok(isScenePrewarming(scene));
release(); await first;
assert.equal(calls, 4);
assert.deepEqual(scene.children, children);

const beamPool = new CombatVisualPool(() => new JohnBlessedBeam('light'), beam => beam.group);
const beam = beamPool.acquire();
const impact = beam.group.getObjectByName('BlessedBeamImpact')!;
assert.equal(impact.visible, false);
counts.length = 0;
await withCombatVisualsForWarmup(scene, beamPool.reserve(1), async () => {
  assert.equal(beam.group.parent, scene);
  assert.equal(impact.visible, true, 'One draw must cover geometry that appears only on impact');
  await prewarmPointLightVariants(compiler, scene, camera, 5);
  assert.equal(visiblePointLightCount(scene, camera), 1, 'Warmup roots contribute no extra lights');
});
assert.deepEqual(counts, [1, 2, 3, 4, 5, 6], 'Cover two Blessed beam lights on top of existing spell effects');
assert.equal(beamPool.acquire(), beam, 'The next cast uses the same object that was warmed');
assert.equal(impact.visible, false);
await assert.rejects(withCombatVisualsForWarmup(scene, beamPool.reserve(1), async () => {
  throw new Error('warm draw failed');
}), /warm draw failed/);
assert.deepEqual(scene.children, children);
assert.equal(impact.visible, false);
beam.dispose();

const from = new THREE.Vector3();
const to = new THREE.Vector3(2, 1, 0);
const firebolt = new FireboltVisual(from, to, 0);
const castWard = firebolt.group.getObjectByName('FlameWardShield')!;
const persistentWard = createFlameWardShield(true);
assert.equal((castWard.children[0] as THREE.Mesh).material, (persistentWard.children[0] as THREE.Mesh).material);
disposeFlameWardShield(persistentWard);
firebolt.start(from, to, 1000, 1, 3);
assert.equal(castWard.visible, true);
assert.equal(castWard.getObjectByName('FlameWardBlueAura')!.visible, true);
assert.equal(firebolt.update(firebolt.impactAt + 700), true);
firebolt.stop();
firebolt.start(from, to, 3000);
assert.equal(castWard.visible, false, 'A reused firebolt clears the previous Ward');
assert.equal(firebolt.update(3020), false);
firebolt.dispose();

const fireBeam = new FyrebanksFireBeam();
const [direct, bent] = fireBeam.group.children;
fireBeam.start(0, () => from, [to, new THREE.Vector3(3, 1, 1)]);
assert.equal(bent.visible, true);
assert.equal(fireBeam.update(480), false);
fireBeam.stop();
fireBeam.start(1000, () => from, [to]);
assert.equal(fireBeam.group.children[0], direct);
assert.equal(bent.visible, false, 'A direct cast clears the reflected segment');
assert.equal(fireBeam.update(1050), true);
fireBeam.stop();

const claws = new DragonClawsFire();
const clawsResources = [...claws.group.children];
for (const time of [100, 1200]) {
  claws.start([to]);
  claws.charge(time, .4, Array.from({ length: 6 }, () => from.clone()));
  claws.release(time + 100);
  assert.equal(claws.update(time + 200), true);
  assert.equal(claws.update(time + 901), false);
  claws.stop();
  assert.deepEqual(claws.group.children, clawsResources);
}

const profiler = new FrameWorkProfiler();
for (let i = 0; i < 1000; i++) profiler.record(i === 0 ? 55 : 1, i === 1 ? 70 : 2, i === 2 ? 3 : 4, 4);
const snapshot = profiler.snapshot();
assert.equal(snapshot.sampleCount, 600, 'Diagnostics retain a bounded timing window');
assert.deepEqual(snapshot.hud, { p95Ms: 1, maxMs: 1 });
assert.equal(snapshot.peakHudMs, 55, 'Old spikes survive between diagnostic samples');
assert.equal(snapshot.peakRenderSubmissionMs, 70);
assert.equal(snapshot.growthFrames, 1);
assert.equal(profiler.record(1, 2, 4, 3).programGrowth, 0, 'Removing programs is not shader growth');
assert.deepEqual(profiler.recordLongFrame({ duration: 120.1, scripts: [
  { forcedStyleAndLayoutDuration: 5 }, { forcedStyleAndLayoutDuration: 7.25, sourceFunctionName: 'updateHUD' },
] }), { durationMs: 120.1, forcedStyleAndLayoutMs: 12.25, sourceFunction: 'updateHUD' });
profiler.recordLongFrame({ duration: 80 });
assert.equal(profiler.snapshot().longFrames.maxForcedStyleLayoutMs, 12.25);
assert.equal(profiler.snapshot().longFrames.count, 2);
profiler.reset();
assert.equal(profiler.snapshot().sampleCount, 0);
assert.equal(profiler.snapshot().peakHudMs, 0);
assert.equal(profiler.snapshot().longFrames.count, 0);

// Exercise optional browser-observer wiring without starting a browser.
const originalObserver = Object.getOwnPropertyDescriptor(globalThis, 'PerformanceObserver');
let notify!: PerformanceObserverCallback;
let enabled = true, reported = 0, didObserve = false;
class FakePerformanceObserver {
  static supportedEntryTypes = ['long-animation-frame'];
  constructor(callback: PerformanceObserverCallback) { notify = callback; }
  observe(options: PerformanceObserverInit) { assert.equal(options.type, 'long-animation-frame'); didObserve = true; }
  disconnect() {}
}
try {
  Object.defineProperty(globalThis, 'PerformanceObserver', { value: FakePerformanceObserver, configurable: true });
  profiler.observeLongFrames(() => enabled, () => reported++);
  assert.ok(didObserve);
  assert.ok(profiler.snapshot().longFrames.supported);
  const deliverFrame = (startTime: number) => notify({ getEntries: () => [{ startTime, duration: 75, scripts: [{ forcedStyleAndLayoutDuration: 9 }] }] } as unknown as PerformanceObserverEntryList, {} as PerformanceObserver);
  deliverFrame(0);
  assert.equal(reported, 0, 'Entries from before the match/reset must be excluded');
  enabled = false; deliverFrame(performance.now());
  assert.equal(reported, 0, 'Paused/hidden/preparing frames must not be reported');
  enabled = true; deliverFrame(performance.now());
  assert.equal(reported, 1);
  assert.equal(profiler.snapshot().longFrames.maxForcedStyleLayoutMs, 9);
  FakePerformanceObserver.supportedEntryTypes = [];
  const unsupported = new FrameWorkProfiler();
  unsupported.observeLongFrames(() => true, () => assert.fail('Unsupported API must remain inactive'));
  assert.equal(unsupported.snapshot().longFrames.supported, false);
} finally {
  if (originalObserver) Object.defineProperty(globalThis, 'PerformanceObserver', originalObserver);
  else Reflect.deleteProperty(globalThis, 'PerformanceObserver');
}
console.log(JSON.stringify({ result: 'PASS', hudFunctionsWithoutLayoutReads: hotFunctions.length, preparedShaderLightCounts: counts,
  checks: ['resize cache', 'CSS matrix alignment', 'shader keys', 'warmup cleanup/failure/concurrency', 'bounded CPU timings', 'forced-layout attribution'] }));
