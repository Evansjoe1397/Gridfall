import assert from 'node:assert/strict';
import { hudPortraitCondition, hudPortraitFlip } from '../src/hud-portraits.ts';

const fresh = hudPortraitCondition(24, 24);
const bruised = hudPortraitCondition(18, 24);
const hurt = hudPortraitCondition(9, 24);
const critical = hudPortraitCondition(1, 24);
const defeated = hudPortraitCondition(0, 24);

assert.equal(fresh.bruising, 0);
assert.equal(fresh.bleeding, 0);
assert.ok(bruised.bruising > fresh.bruising);
assert.equal(bruised.bleeding, 0);
assert.ok(hurt.bleeding > 0 && hurt.bleeding < critical.bleeding);
assert.ok(bruised.breathSeconds < fresh.breathSeconds);
assert.ok(critical.breathSeconds < hurt.breathSeconds);
assert.ok(critical.breathRise > hurt.breathRise);
assert.equal(critical.defeated, false);
assert.equal(defeated.defeated, true);
assert.deepEqual(hudPortraitCondition(-3, 24), defeated);
assert.deepEqual(hudPortraitCondition(27, 24), fresh);
assert.deepEqual(hudPortraitCondition(6, 16), hurt, 'The same proportion of HP lost gives the same condition.');
assert.deepEqual(hudPortraitCondition(9 + 9, 24), bruised, 'Healing returns the portrait to the corresponding lighter condition.');
assert.deepEqual(hudPortraitCondition(9 + 15, 24), fresh, 'Full healing clears injury effects.');

assert.equal(hudPortraitFlip('orkk', 'left'), true);
assert.equal(hudPortraitFlip('orkk', 'right'), false, 'Mirror matches face toward the center from both seats.');
assert.equal(hudPortraitFlip('magician', 'left'), false);
assert.equal(hudPortraitFlip('magician', 'right'), true);

console.log('HUD portrait damage, recovery, defeat and facing checks passed.');
