import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, Proof } from './load.mjs';

// Not a sample: every address of six whole universes, and every image in them.
for (const p of Babel.PREDICTORS) for (const [size, bits] of [[4, 1], [2, 4]])
  test(`census of all ${size}×${size} images, ${bits}-bit, one channel, ${p}`, () => {
    assert.deepEqual(Proof.census(p, size, bits), { addresses: 65536, images: 65536, missing: 0, repeated: 0, wrong: 0 });
  });
