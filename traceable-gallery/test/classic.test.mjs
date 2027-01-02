import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, noise, Metrics } from './load.mjs';

test('the Feistel network inverts exactly, both ways round, at every size', () => {
  for (const N of Babel.SIZES) for (const bits of Babel.DEPTHS) {
    const sp = Babel.space(N, bits, 'mosaic'), a = noise(sp.bytes, 256);
    assert.equal(Babel.countDiff(Babel.feistel(Babel.feistel(a, true), false), a), 0);
    assert.equal(Babel.countDiff(Babel.feistel(Babel.feistel(a, false), true), a), 0);
  }
});

test('one flipped address bit changes about half of the image, wherever it is', () => {
  const sp = Babel.space(64, 4, 'mosaic'), a = noise(sp.bytes, 256), base = Babel.feistel(a, true);
  for (let t = 0; t < 120; t++) {
    const b = a.slice(), bit = Math.floor((t * sp.totalBits) / 120);
    b[bit >> 3] ^= 1 << (bit & 7);
    const other = Babel.feistel(b, true);
    let flips = 0;
    for (let i = 0; i < base.length; i++) for (let v = base[i] ^ other[i]; v; v &= v - 1) flips++;
    assert.ok(Math.abs(flips / sp.totalBits - 0.5) < 0.02, `bit ${bit}: ${flips / sp.totalBits}`);
  }
});

test('even an orderly picture has a classic address that looks random', () => {
  const sp = Babel.space(64, 4, 'mosaic'), flat = new Uint8Array(sp.values);
  assert.ok(Metrics.textEntropy(Babel.classicEncode(sp, flat)) > 5.95);
  assert.equal(Metrics.textEntropy(Babel.pack(sp, Babel.encode(sp, flat))), 0);
});

test('address ± 1 carries across the whole number and wraps at both ends', () => {
  const top = new Uint8Array(9).fill(255), zero = new Uint8Array(9), a = noise(9, 256);
  assert.deepEqual(Babel.addOne(top, 1), zero);
  assert.deepEqual(Babel.addOne(zero, -1), top);
  assert.deepEqual(Babel.addOne(Babel.addOne(a, 1), -1), a);
  assert.deepEqual([...Babel.addOne(Uint8Array.of(1, 255, 255), 1)], [2, 0, 0]);
});
