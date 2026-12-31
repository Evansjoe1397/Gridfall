import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KAZKA_RELEASE_SECONDS, kazkaCast, type KazkaCast } from '../src/kazkaModel.ts';
import { KazkaSpellVisual, kazkaSpellWarmupRoots } from '../src/kazkaSpells.ts';

assert.deepEqual(['qombucha', 'escalation', 'mockingjay', 'attack-2'].map(kazkaCast), ['Qombucha', 'Escalation', 'Mockingjay', 'Attack']);
const palm = new THREE.Vector3(0, 1.7, .4), target = new THREE.Vector3(3, 1.25, 4);
const finite = (root: THREE.Object3D) => root.traverse(child => {
  assert.ok([...child.position, ...child.scale, ...child.quaternion].every(Number.isFinite), `${child.name || child.type} stays finite`);
  if (child instanceof THREE.InstancedMesh) assert.ok((child.instanceMatrix.array as Float32Array).every(Number.isFinite));
});

for (const spell of Object.keys(KAZKA_RELEASE_SECONDS) as KazkaCast[]) {
  // Smooth frames, slow frames and one long stall must each strike exactly once.
  for (const frame of [16, 90, 1700]) {
    const scene = new THREE.Scene(), caster = new THREE.Group();
    scene.add(caster);
    let hits = 0, hitAt = 0, time = 0;
    const visual = new KazkaSpellVisual(scene, spell, caster, target, 0,
      { seconds: now => now / 1000, palm: out => out.copy(palm) }, () => { hits++; hitAt = time; });
    let alive = true;
    while (alive && time < 30000) { time += frame; alive = visual.update(time); finite(visual.root); }
    assert.equal(alive, false, `${spell} finishes`);
    assert.equal(hits, 1, `${spell} strikes once at ${frame} ms frames`);
    assert.ok(hitAt >= KAZKA_RELEASE_SECONDS[spell] * 1000, `${spell} never strikes before its release`);
    assert.deepEqual(scene.children, [caster], `${spell} cleans up`);
  }
  // Losing the rig releases at once, so combat can never wait forever.
  const scene = new THREE.Scene();
  let hits = 0;
  const visual = new KazkaSpellVisual(scene, spell, new THREE.Group(), target, 0, { seconds: () => undefined, palm: out => out.copy(palm) }, () => hits++);
  visual.update(10); visual.update(900);
  assert.equal(hits, 1);
  visual.dispose(); visual.dispose();
  assert.equal(scene.children.length, 0);
  // Resetting combat inside the impact callback must not revive the effect.
  const reset: KazkaSpellVisual = new KazkaSpellVisual(scene, spell, new THREE.Group(), target, 0, { seconds: () => undefined, palm: out => out.copy(palm) }, () => reset.dispose());
  reset.update(10);
  assert.equal(reset.update(900), false);
  assert.equal(scene.children.length, 0);
}
assert.equal(kazkaSpellWarmupRoots().length, 4);
console.log('Kazka spell checks passed.');
