import assert from 'node:assert/strict';
import { hudPortraitDamage, type PortraitCharacter } from '../src/hud-portrait-damage.ts';
import { hudPortraitCondition, hudPortraitFlip } from '../src/hud-portraits.ts';

for (const character of Object.keys(hudPortraitDamage) as PortraitCharacter[]) {
  const healthy = hudPortraitCondition(character, 100, 100);
  const scuffed = hudPortraitCondition(character, 75, 100);
  const injured = hudPortraitCondition(character, 45, 100);
  const critical = hudPortraitCondition(character, 3, 100);

  assert.deepEqual([healthy.wear, healthy.injury, healthy.critical], [0, 0, 0], character);
  assert.ok(scuffed.wear > 0 && scuffed.injury === 0 && scuffed.critical === 0, character);
  assert.ok(injured.injury > 0 && injured.injury < critical.injury, character);
  assert.ok(critical.critical >= .99 && !critical.defeated, character);
  assert.ok(critical.breathRise >= scuffed.breathRise && critical.breathSeconds <= scuffed.breathSeconds, character);
  assert.deepEqual(hudPortraitCondition(character, 150, 200), scuffed, 'HP recovery to the same ratio restores the same condition.');
  assert.deepEqual(hudPortraitCondition(character, 200, 200), healthy, 'Full healing clears all layers.');
  assert.deepEqual(hudPortraitCondition(character, 120, 100), healthy);
  assert.equal(hudPortraitCondition(character, 0, 100).defeated, true);
  assert.equal(hudPortraitCondition(character, -3, 100).defeated, true);
  assert.notEqual(hudPortraitFlip(character, 'left'), hudPortraitFlip(character, 'right'));
}

const orkk = hudPortraitDamage.orkk;
assert.ok(hudPortraitCondition('orkk', 21, 24).wear >= .25, 'Da Orkk shows bruising after the first few HP lost.');
assert.ok(hudPortraitCondition('orkk', 14, 24).injury >= .5, 'His cuts are visible before half HP.');
assert.ok(hudPortraitCondition('orkk', 4, 24).critical >= .99, 'His bleeding is clearly visible at critical HP.');
const orkkCuts = [...orkk.injury.marks, ...orkk.critical.marks, orkk.critical.flow!];
for (const mark of orkkCuts) {
  assert.ok(mark.path.every(([x, y]) => x + mark.width < 37 || x - mark.width > 55 || y + mark.width < 38 || y - mark.width > 51),
    'Orkk’s cuts and runoff stay clear of his mouth and tusks.');
}
assert.equal(hudPortraitDamage.spectre.material, 'spectral');
assert.ok(hudPortraitDamage.spectre.critical.flow, 'Spectre leaks blue essence.');
assert.equal(hudPortraitDamage.wreckna.material, 'bone');
assert.equal(hudPortraitDamage.wreckna.critical.flow, undefined, 'Wreckna’s damage fractures bone.');
assert.equal(hudPortraitDamage.dummy.critical.flow, undefined, 'A training dummy scuffs and dents.');
assert.ok(hudPortraitCondition('spectre', 5, 100).breathRise < hudPortraitCondition('merylin', 5, 100).breathRise);
assert.equal(hudPortraitFlip('orkk', 'left'), true);
assert.equal(hudPortraitFlip('magician', 'left'), false);

console.log('Per-character portrait layers, injury placement, recovery, defeat and facing checks passed.');
