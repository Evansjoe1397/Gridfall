import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SnowballEffectVisual } from '../src/snowballEffectVisual.ts';

{
  for (const consume of [false, true]) {
    for (const destination of [new THREE.Vector3(3, 1, -2), new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(0, 1, 0)]) {
      const scene = new THREE.Scene();
      let hits = 0;
      const visual = new SnowballEffectVisual(scene, new THREE.Vector3(0, 1, 0), destination, consume, 1000, () => hits++);
      const resources = new Set<THREE.BufferGeometry | THREE.Material>();
      const disposals = new Map<object, number>();
      visual.root.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        resources.add(part.geometry);
        for (const material of Array.isArray(part.material) ? part.material : [part.material]) resources.add(material);
      });
      for (const resource of resources) resource.addEventListener('dispose', () => disposals.set(resource, (disposals.get(resource) ?? 0) + 1));
      const impactAt = 1000 + SnowballEffectVisual.impactMs;
      const bolt = visual.root.getObjectByName('Frostbolt')!;
      const origin = new THREE.Vector3(0, 1, 0);
      const direction = destination.clone().sub(origin).normalize();
      assert.ok(SnowballEffectVisual.impactMs <= 250);
      for (let elapsed = 16; elapsed < SnowballEffectVisual.impactMs; elapsed += 16) {
        visual.update(1000 + elapsed);
        const expected = origin.clone().lerp(destination, elapsed / SnowballEffectVisual.impactMs);
        assert.ok(bolt.position.distanceTo(expected) < 1e-6, 'No pause before launch or mid-flight.');
        visual.root.traverseVisible(part => assert.ok(!(part instanceof THREE.InstancedMesh), 'Shards appear only on impact.'));
      }
      visual.update(1120);
      if (origin.distanceTo(destination) > 0) {
        assert.ok(bolt.getWorldDirection(new THREE.Vector3()).distanceTo(direction) < 1e-6);
        const offset = bolt.position.clone().sub(origin);
        assert.ok(offset.dot(direction) > 0 && offset.length() < origin.distanceTo(destination));
        assert.ok(offset.cross(direction).length() < 1e-6, 'The tip follows the line of fire.');
      }
      visual.update(impactAt - 1);
      assert.ok(bolt.visible && bolt.position.distanceTo(destination) < 0.02);
      assert.equal(hits, 0, 'Damage must wait until the projectile arrives.');
      visual.update(impactAt);
      assert.ok(!bolt.visible && bolt.position.distanceTo(destination) < 1e-6);
      assert.equal(hits, 1, 'Blocked and damaging attacks share one impact callback.');
      for (let time = 1000; time < impactAt + 1150; time += 16) {
        assert.equal(visual.update(time), true);
        visual.root.updateMatrixWorld(true);
        visual.root.traverse(part => {
          assert.ok(part.matrixWorld.elements.every(Number.isFinite));
          if (part instanceof THREE.InstancedMesh) assert.ok(Array.from(part.instanceMatrix.array).every(Number.isFinite));
        });
      }
      assert.equal(visual.update(impactAt + 1150), false);
      visual.dispose();
      assert.equal(visual.update(impactAt + 1200), false);
      assert.equal(hits, 1);
      assert.equal(scene.children.length, 0);
      for (const resource of resources) assert.equal(disposals.get(resource), 1, 'Release each GPU resource exactly once.');
    }
  }
}

// A backgrounded tab may skip directly beyond the full visual lifetime.
const scene = new THREE.Scene();
let lateHits = 0;
const late = new SnowballEffectVisual(scene, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), false, 0, () => lateHits++);
assert.equal(late.update(10000), false);
assert.equal(lateHits, 1, 'A skipped frame must not leave combat waiting forever.');
let cancelledHits = 0;
const cancelled = new SnowballEffectVisual(scene, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), false, 0, () => cancelledHits++);
cancelled.dispose();
cancelled.update(10000);
assert.equal(cancelledHits, 0, 'Resetting a match must discard callbacks from its previous combat.');
assert.equal(scene.children.length, 0);
console.log('Snowball Effect visuals: impact timing, finite transforms, skipped frames, cancellation, and resource cleanup passed.');



