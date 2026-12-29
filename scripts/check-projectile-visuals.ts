import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHAIN_LIGHTNING_TRAVEL_MS, updateChainLightning } from '../src/chainLightningVisuals.ts';
import { clearArcaneImpacts, spawnArcaneImpact, updateArcaneImpacts, updateArcaneMissile } from '../src/arcaneMissileVisuals.ts';
import { arcaneBarriersActive, clearArcaneBarriers, spawnArcaneBarrier, updateArcaneBarriers } from '../src/arcaneBarrierVisuals.ts';
import { updateMindBlast } from '../src/mindBlastVisuals.ts';
import { updateMoonlightWave } from '../src/moonlightVisuals.ts';
import { withCombatVisualsForWarmup } from '../src/combat-visual-pool.ts';
import { acquireArcaneMissile, acquireChainLightning, acquireMindBlast, acquireMoonlightWave,
  releaseProjectileVisual, reserveProjectileVisuals } from '../src/projectile-visuals.ts';

const scene = new THREE.Scene();
const origin = new THREE.Vector3(0, 1.25, 0);
const target = new THREE.Vector3(5.76, 1.25, 0);
const fork = new THREE.Vector3(5.76, 1.25, 3.84);
const route = [origin, target, fork, target, fork, target];

function chain() {
  return route.slice(1).map((end, i) => {
    const root = acquireChainLightning(route[i], end);
    scene.add(root);
    return root;
  });
}

function volley() {
  return Array.from({ length: 3 }, () => {
    const missile = acquireArcaneMissile();
    scene.add(missile);
    return missile;
  });
}

function inspect(roots: THREE.Object3D[]) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  let meshes = 0, visibleMeshes = 0, visibleInstances = 0;
  for (const root of roots) {
    root.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      meshes++;
      geometries.add(child.geometry);
      materials.add(child.material);
    });
    root.traverseVisible(child => {
      if (!(child instanceof THREE.Mesh) || !child.material.visible) return;
      visibleMeshes++;
      visibleInstances += child instanceof THREE.InstancedMesh ? child.count : 1;
    });
  }
  return { meshes, visibleMeshes, visibleInstances, geometries: geometries.size, materials: materials.size };
}

// CPU time for constructing/acquiring effects and attaching them to a real
// Three.js Scene. Timing is informational; tests assert counts and behavior.
function runBench(make: () => THREE.Mesh[]) {
  const times: number[] = [];
  for (let iteration = 0; iteration < 101; iteration++) {
    const start = performance.now();
    const effects = make();
    times.push(performance.now() - start);
    for (const effect of effects) releaseProjectileVisual(effect);
  }
  const first = times.shift()!;
  times.sort((a, b) => a - b);
  const ms = (value: number) => +value.toFixed(4);
  return { first: ms(first), p50: ms(times[49]), p95: ms(times[94]), p99: ms(times[98]), max: ms(times[99]) };
}

const setupMs = { chain: runBench(chain), missiles: runBench(volley) };
const chainRoots = chain();
const bolts = chainRoots[0];
updateChainLightning(bolts, CHAIN_LIGHTNING_TRAVEL_MS);
const firstHop = inspect([bolts]);
const allHops = inspect(chainRoots);
const missiles = volley();
const path = [origin, target, fork];
const original = THREE.Matrix4.prototype.invert;
let inversions = 0;
try {
  THREE.Matrix4.prototype.invert = function () { inversions++; return original.call(this); };
  for (const missile of missiles) {
    assert.equal(missile.visible, false, 'A scheduled missile cannot emit light early');
    missile.visible = true;
    missile.position.set(5.76, 1.3, 2.8);
    updateArcaneMissile(missile, path, .87, 1);
  }
} finally {
  THREE.Matrix4.prototype.invert = original;
}
console.log(JSON.stringify({ nodeSetupMs: setupMs, firstHop, allHops, volley: inspect(missiles), inversions }));
assert.equal(firstHop.visibleInstances, 113, 'Original tube, glow, flash and spark count');
assert.ok(firstHop.visibleMeshes <= 13, 'Full discharge should batch segments and sparks');
assert.equal(allHops.geometries, 25);
assert.equal(allHops.materials, 40);
assert.equal(inspect(missiles).visibleInstances, 78);
assert.equal(inspect(missiles).visibleMeshes, 15);
assert.equal(inversions, 3, 'All wake motes share one world-to-local transform per missile');

// Sample the original segment prefix and deterministic noise at boundaries
// before/after the first fork and around the 130ms impact.
const matrix = new THREE.Matrix4();
for (const [time, instances] of [[0, 0], [11, 6], [28, 12], [29, 16], [45, 30], [74, 56], [110, 92], [129, 100], [130, 113], [145, 113]]) {
  updateChainLightning(bolts, time);
  assert.equal(inspect([bolts]).visibleInstances, instances);
  if (time === 74 || time === 145) {
    const main = time === 74;
    const part = bolts.children.find(child => child instanceof THREE.InstancedMesh
      && child.material.color.getHex() === (main ? 0xebfaff : 0xb597ff)) as THREE.InstancedMesh;
    part.getMatrixAt(0, matrix);
    const expected = main
      ? new THREE.Vector3(.1066666667, -.000493644, -.009235296)
      : new THREE.Vector3(5.62072687, -.084746424, .044319883);
    assert.ok(expected.distanceTo(new THREE.Vector3().setFromMatrixPosition(matrix)) < 1e-6);
  }
}
const wake = missiles[0].getObjectByName('ArcaneWake') as THREE.InstancedMesh;
assert.equal(wake.count, 22);
const colors = wake.geometry.getAttribute('color');
assert.ok(colors instanceof THREE.InstancedBufferAttribute && colors.itemSize === 4);
for (let i = 0; i < wake.count; i++) {
  const color = new THREE.Color().fromBufferAttribute(colors, i);
  assert.equal(color.getHex(), i % 3 ? 0x9860ff : 0xb8dcff);
  assert.ok(Math.abs(colors.getW(i) - .6 * (1 - i / 23)) < 1e-6);
  wake.getMatrixAt(i, matrix);
  const position = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(missiles[0].matrixWorld);
  const distance = .87 * 2 - (i + 1) * .045;
  const expected = new THREE.Vector3().lerpVectors(path[Math.floor(distance)], path[Math.ceil(distance)], distance % 1);
  expected.x += Math.cos(9 - (i + 1) * .6) * .045;
  expected.y += Math.sin(9 - (i + 1) * .6) * .075;
  assert.ok(expected.distanceTo(position) < 1e-6, 'The world-space wake still turns at the waypoint');
}
updateArcaneMissile(missiles[0], path, 0, 2);
assert.equal(wake.visible, false);
assert.equal(wake.count, 0);
assert.equal(new Set([...chainRoots, ...missiles]).size, 8, 'Delayed hops hold distinct leases');
for (const effect of [...chainRoots, ...missiles]) releaseProjectileVisual(effect);
assert.equal(scene.children.length, 0);

const roster = ['magician', 'john-christ', 'merylin'].map(character => ({ character }));
assert.deepEqual(reserveProjectileVisuals([{ character: 'orkk' }]), []);
const prepared = reserveProjectileVisuals(roster);
assert.equal(prepared.length, 13);
assert.ok([...chainRoots, ...missiles].every(effect => prepared.includes(effect)));
await withCombatVisualsForWarmup(scene, prepared, async () => {
  scene.traverseVisible(part => assert.ok(!(part instanceof THREE.Light)));
  assert.equal(scene.children.length, prepared.length);
});
assert.equal(scene.children.length, 0);

function disposals(root: THREE.Object3D) {
  const counts = new Map<THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh, number>();
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    counts.set(child.geometry, 0);
    counts.set(child.material, 0);
    if (child instanceof THREE.InstancedMesh) counts.set(child, 0);
  });
  for (const resource of counts.keys()) {
    resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource)! + 1));
  }
  return () => [...counts.values()];
}
const warmDisposals = prepared.map(disposals);
for (let match = 0; match < 50; match++) {
  const active = [...chain(), ...volley()];
  const blast = acquireMindBlast(), wave = acquireMoonlightWave();
  scene.add(blast, wave);
  active.push(blast, wave);
  for (const root of active) assert.ok(prepared.includes(root));
  assert.equal((blast.material as THREE.ShaderMaterial).uniforms.strength.value, 0);
  assert.equal(wave.visible, false);
  wave.visible = true;
  updateMoonlightWave(wave, .4, match);
  updateMindBlast(blast, 200);
  assert.equal((blast.material as THREE.ShaderMaterial).uniforms.strength.value, 1);
  for (const effect of [acquireChainLightning(target, origin), acquireArcaneMissile(), acquireMindBlast(), acquireMoonlightWave()]) {
    scene.add(effect);
    assert.ok(!prepared.includes(effect), 'Overlapping spells do not steal an active mesh');
    const disposed = disposals(effect);
    releaseProjectileVisual(effect);
    assert.ok(disposed().every(n => n === 1), 'Dispose overflow resources exactly once, including shared geometry');
  }
  for (const effect of active) releaseProjectileVisual(effect);
  const reversed = acquireChainLightning(target, origin);
  assert.equal(reversed, bolts);
  updateChainLightning(reversed, 145);
  assert.ok(reversed.position.equals(target));
  const light = reversed.children.find(child => child instanceof THREE.PointLight)!;
  assert.ok(light.getWorldPosition(new THREE.Vector3()).equals(origin));
  releaseProjectileVisual(reversed);

  for (let i = 0; i < 4; i++) spawnArcaneImpact(scene, origin);
  assert.ok(scene.children.slice(0, 3).every(effect => prepared.includes(effect)));
  const overflow = disposals(scene.children[3]);
  updateArcaneImpacts(match % 2 ? .4 : .1);
  clearArcaneImpacts();
  assert.ok(overflow().every(n => n === 1));
  spawnArcaneBarrier(scene, origin, target, fork, match % 2 === 0);
  assert.ok(arcaneBarriersActive());
  if (match % 2) updateArcaneBarriers(performance.now() + 1400);
  clearArcaneBarriers();
  assert.equal(arcaneBarriersActive(), false);
  assert.equal(scene.children.length, 0);
  assert.deepEqual(reserveProjectileVisuals(roster), prepared, 'Pool stays bounded across matches');
}
assert.ok(warmDisposals.every(counts => counts().every(n => n === 0)), 'Releasing a warmed root preserves its resources');
console.log('Projectile visual checks passed for flight, impact, re-aim, overlapping casts and 50 resets.');

// Synthetic main-thread work only. Simulated 60 Hz timing, no WebGL or DOM.
// Sample heap only when explicitly run with Node's --expose-gc, between runs.
const samples: number[] = [];
const memory: { sequence: number; heapUsed: number; arrayBuffers: number }[] = [];
for (let sequence = 0; sequence <= 100; sequence++) {
  let hops: THREE.Mesh[] = [], shots: THREE.Mesh[] = [];
  for (let frame = 0; frame < 100; frame++) {
    const start = performance.now(), t = frame * 1000 / 60;
    if (!frame) { hops = chain(); shots = volley(); }
    for (let i = 0; i < hops.length; i++) {
      const mesh = hops[i], elapsed = t - i * 320;
      if (!mesh.parent) continue;
      mesh.visible = elapsed >= 0;
      if (!mesh.visible) continue;
      updateChainLightning(mesh, Math.min(elapsed, 320));
      if (elapsed >= 320) releaseProjectileVisual(mesh);
    }
    for (let i = 0; i < shots.length; i++) {
      const mesh = shots[i], elapsed = t - i * 280;
      if (!mesh.parent) continue;
      mesh.visible = elapsed >= 0;
      if (!mesh.visible) continue;
      const p = Math.min(elapsed / 960, 1), segment = Math.min(1, Math.floor(p * 2));
      mesh.position.lerpVectors(path[segment], path[segment + 1], p * 2 - segment);
      updateArcaneMissile(mesh, path, p, t / 1000);
      if (p === 1) releaseProjectileVisual(mesh);
    }
    scene.updateMatrixWorld();
    if (sequence) samples.push(performance.now() - start);
  }
  assert.equal(scene.children.length, 0);
  if (global.gc && [0, 10, 50, 100].includes(sequence)) {
    global.gc();
    const { heapUsed, arrayBuffers } = process.memoryUsage();
    memory.push({ sequence, heapUsed, arrayBuffers });
  }
}
samples.sort((a, b) => a - b);
const cpuMs = (q: number) => +samples[Math.ceil(q * samples.length) - 1].toFixed(4);
console.log(JSON.stringify({ nodeEffectSteps: samples.length, p50: cpuMs(.5), p95: cpuMs(.95), p99: cpuMs(.99), max: cpuMs(1),
  overMs: Object.fromEntries([16.67, 33, 50, 100, 250, 500].map(limit => [limit, samples.filter(t => t > limit).length])), memory }));
