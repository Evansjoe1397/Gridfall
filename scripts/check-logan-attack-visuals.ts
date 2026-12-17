import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LoganAttackVisual, startLoganBoltSequence, type LoganSpell } from '../src/loganAttackVisuals.ts';
import { CombatVisualPool } from '../src/combat-visual-pool.ts';

for (const spell of ['arcane-bolt', 'mana-blast', 'mana-barrage'] as LoganSpell[]) {
  for (const consume of [false, true]) {
    for (const destination of [new THREE.Vector3(3, 1, -2), new THREE.Vector3(0, 1, 0)]) {
      const scene = new THREE.Scene();
      let hits = 0;
      const visual = new LoganAttackVisual(scene, new THREE.Vector3(0, 1, 0), destination, spell, consume, 1000, () => hits++);
      const resources = new Set<THREE.BufferGeometry | THREE.Material>();
      const disposals = new Map<object, number>();
      visual.root.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        resources.add(part.geometry);
        for (const material of Array.isArray(part.material) ? part.material : [part.material]) resources.add(material);
      });
      for (const resource of resources) resource.addEventListener('dispose', () => disposals.set(resource, (disposals.get(resource) ?? 0) + 1));
      const impactAt = 1000 + (spell === 'mana-blast' ? 390 : spell === 'mana-barrage' ? 340 : 270);
      visual.update(impactAt - 1);
      assert.equal(hits, 0, 'Damage must wait until the projectile arrives.');
      visual.update(impactAt);
      assert.equal(hits, 1, 'Blocked and damaging attacks share one impact callback.');
      const end = impactAt + (spell === 'mana-barrage' ? 420 : 850);
      for (let time = 1000; time < end; time += 16) {
        assert.equal(visual.update(time), true);
        visual.root.updateMatrixWorld(true);
        visual.root.traverse(part => {
          assert.ok(part.matrixWorld.elements.every(Number.isFinite));
          if (part instanceof THREE.InstancedMesh) assert.ok(Array.from(part.instanceMatrix.array).every(Number.isFinite));
        });
      }
      assert.equal(visual.update(end), false);
      visual.dispose();
      assert.equal(visual.update(impactAt + 900), false);
      assert.equal(hits, 1);
      assert.equal(scene.children.length, 0);
      for (const resource of resources) assert.equal(disposals.get(resource), 1, 'Release each GPU resource exactly once.');
    }
  }
}

// A backgrounded tab may skip directly beyond the full visual lifetime.
const scene = new THREE.Scene();
let lateHits = 0;
const late = new LoganAttackVisual(scene, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 'mana-blast', false, 0, () => lateHits++);
assert.equal(late.update(10000), false);
assert.equal(lateHits, 1, 'A skipped frame must not leave combat waiting forever.');
let cancelledHits = 0;
const cancelled = new LoganAttackVisual(scene, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 'arcane-bolt', false, 0, () => cancelledHits++);
cancelled.dispose();
cancelled.update(10000);
assert.equal(cancelledHits, 0, 'Resetting a match must discard callbacks from its previous combat.');
assert.equal(scene.children.length, 0);
console.log('Logan spell visuals: impact timing, finite transforms, skipped frames, cancellation, and resource cleanup passed.');

const origin = new THREE.Vector3();
const target = new THREE.Vector3(3, 0, 0);
const prepared: LoganAttackVisual[] = [];
const pool = new CombatVisualPool(() => {
  const visual = new LoganAttackVisual(scene, origin, target, 'arcane-bolt', false, 0, () => {}, true);
  visual.stop();
  prepared.push(visual);
  return visual;
}, visual => visual.root);
const roots = pool.reserve(2);
for (const mode of ['normal', 'spend', 'consume']) {
  const bonus = mode !== 'normal';
  for (const skip of [false, true]) {
    const hits: Array<[number, boolean]> = [];
    const volley: LoganAttackVisual[] = [];
    startLoganBoltSequence('mana-barrage', bonus, (hit, shot) => {
      const visual = pool.acquire();
      visual.start(scene, origin, target, 'mana-barrage', mode === 'consume', 0, hit, shot);
      assert.equal(visual.root, roots[shot]);
      volley.push(visual);
    }, (index, last) => hits.push([index, last]));
    const update = (time: number) => {
      for (let i = volley.length - 1; i >= 0; i--) volley[i].update(time);
    };
    assert.equal(volley.length, bonus ? 2 : 1);
    if (!skip) {
      if (bonus) {
        update(299);
        assert.equal(volley[1].root.visible, false);
        update(300);
        assert.equal(volley[1].root.visible, true);
      }
      update(339);
      assert.equal(hits.length, 0);
      update(340);
      assert.deepEqual(hits, [[0, !bonus]], 'First impact releases regular combat damage.');
      if (bonus) {
        update(639);
        assert.deepEqual(hits, [[0, false]]);
        update(640);
        assert.deepEqual(hits, [[0, false], [1, true]], 'Only the second impact releases bonus damage.');
      }
    }
    update(5000);
    assert.deepEqual(hits, bonus ? [[0, false], [1, true]] : [[0, true]]);
    assert.equal(scene.children.length, 0);
  }
}
const reused = pool.acquire();
let blastHits = 0;
reused.start(scene, target, origin, 'mana-blast', false, 2000, () => blastHits++);
reused.update(2389);
assert.equal(blastHits, 0);
reused.update(2390);
assert.equal(blastHits, 1);
for (const visual of prepared) visual.dispose();
console.log('Mana Barrage cadence, skipped frames, damage order and pooled reuse passed.');
