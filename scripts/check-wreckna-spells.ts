import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WRECKNA_RELEASE_SECONDS, type WrecknaCast } from '../src/wrecknaModel.ts';
import { WrecknaSpellVisual, wrecknaSpellWarmupRoots } from '../src/wrecknaSpells.ts';
import { createPhylacteryVisual, updatePhylacteryVisual } from '../src/phylacteryVisuals.ts';

const target = new THREE.Vector3(3, 1.25, 4);
const anchor = (_name: string, out: THREE.Vector3) => out.set(0, 1.7, .4);
const finite = (root: THREE.Object3D) => root.traverse(child => {
  assert.ok([...child.position, ...child.scale, ...child.quaternion].every(Number.isFinite), `${child.name || child.type} stays finite`);
  if (child instanceof THREE.InstancedMesh) assert.ok((child.instanceMatrix.array as Float32Array).every(Number.isFinite));
});
const programs = (root: THREE.Object3D) => {
  const found = new Set<string>();
  root.traverse(child => { if (child instanceof THREE.Mesh && child.material instanceof THREE.ShaderMaterial) found.add(child.material.fragmentShader); });
  return found;
};
const warmed = new Set(wrecknaSpellWarmupRoots().flatMap(root => [...programs(root)]));

for (const spell of Object.keys(WRECKNA_RELEASE_SECONDS) as WrecknaCast[]) {
  // Smooth frames, slow frames and one long stall must each strike exactly once, with or without a victim.
  for (const frame of [16, 90, 1700]) for (const victim of [target, undefined]) {
    const scene = new THREE.Scene(), caster = new THREE.Group();
    scene.add(caster);
    let hits = 0, hitAt = 0, time = 0;
    const visual = new WrecknaSpellVisual(scene, spell, caster, victim, 0, { seconds: now => now / 1000, anchor }, () => { hits++; hitAt = time; });
    for (const program of programs(visual.root)) assert.ok(warmed.has(program), `${spell} compiles nothing during combat`);
    let alive = true;
    while (alive && time < 30000) { time += frame; alive = visual.update(time); finite(visual.root); }
    assert.equal(alive, false, `${spell} finishes`);
    assert.equal(hits, 1, `${spell} strikes once at ${frame} ms frames`);
    assert.ok(hitAt >= WRECKNA_RELEASE_SECONDS[spell] * 1000, `${spell} never strikes before its release`);
    assert.deepEqual(scene.children, [caster], `${spell} cleans up`);
  }
  // Losing the rig releases at once, so combat can never wait forever.
  const scene = new THREE.Scene();
  let hits = 0;
  const visual = new WrecknaSpellVisual(scene, spell, new THREE.Group(), target, 0, { seconds: () => undefined, anchor }, () => hits++);
  visual.update(10); visual.update(900);
  assert.equal(hits, 1);
  visual.dispose(); visual.dispose();
  assert.equal(scene.children.length, 0);
  // Resetting combat inside the impact callback must not revive the effect.
  const reset: WrecknaSpellVisual = new WrecknaSpellVisual(scene, spell, new THREE.Group(), target, 0, { seconds: () => undefined, anchor }, () => reset.dispose());
  reset.update(10);
  assert.equal(reset.update(900), false);
  assert.equal(scene.children.length, 0);
}

for (const kind of ['might', 'wisdom', 'ritual'] as const) {
  const mark = createPhylacteryVisual(kind, 1.3), hits: THREE.Intersection[] = [];
  for (const time of [500, 700, 1500, 90000]) { updatePhylacteryVisual(mark, time, time > 80000 ? .7 : 0); finite(mark); }
  mark.updateMatrixWorld(true);
  new THREE.Raycaster(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0)).intersectObject(mark, true, hits);
  assert.equal(hits.length, 0, 'a Phylactery mark never intercepts clicks on its Object');
  assert.equal(mark.userData.phylacteryType, kind);
}
console.log('Wreckna spell and Phylactery mark checks passed.');
