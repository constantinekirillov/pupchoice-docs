import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, Proof, ARCHIVES, name, noise } from './load.mjs';

test('each digit map is a permutation with an exact inverse, for every prediction', () => {
  for (const C of [2, 4, 16, 256]) assert.deepEqual(Proof.digitTable(C), { pairs: C * C, bad: 0 });
});

test('digits are ordered by distance: a larger digit never means a smaller jump', () => {
  for (const C of [16, 256]) for (let pred = 0; pred < C; pred++) {
    let last = 0;
    for (let k = 0; k < C; k++) {
      const jump = Math.abs(Babel.valueOf(k, pred, C) - pred);
      assert.ok(jump >= last, `C=${C} pred=${pred} digit=${k}`);
      last = jump;
    }
  }
});

test('the worked formulas in the brief give the same digits', () => {
  const C = 16;
  for (let pred = 0; pred < C; pred++) for (let b = 0; b < C; b++) {
    const dMax = Math.min(pred, C - 1 - pred), diff = b - pred, a = Math.abs(diff);
    const k = a <= dMax ? (diff === 0 ? 0 : diff > 0 ? 2 * diff - 1 : 2 * a) : b > pred ? b : C - 1 - b;
    assert.equal(Babel.digitOf(b, pred, C), k);
  }
});

test('the integer third equals Math.round(sum / 3) for every possible sum', () => {
  for (let s = 0; s <= 765; s++) assert.equal(((s + 1) * 21846) >>> 16, Math.round(s / 3));
});

test('mosaic predicts TL for TR and BL, and the rounded mean for BR', () => {
  const sp = Babel.space(2, 4, 'mosaic', 1), digits = new Uint8Array(4), preds = new Uint8Array(4);
  for (const px of [[3, 9, 4, 7], [15, 0, 0, 15], [0, 15, 1, 2]]) {
    Babel.sweep(sp, Uint8Array.from(px), digits, sp.all, preds);      // pixels: TL TR BL BR, and so are the nodes
    assert.deepEqual([...preds], [0, px[0], px[0], Math.round((px[0] + px[1] + px[2]) / 3)]);
  }
});

for (const sp of ARCHIVES) {
  test(`${name(sp)}: every pixel once, no prediction from the future`, () => {
    assert.deepEqual(Proof.traversal(sp), { pixels: sp.size ** 2, missed: 0, early: 0, misplaced: 0 });
  });
  test(`${name(sp)}: image → address → image and address → image → address`, () => {
    for (const s of Proof.samples(sp)) {
      const { ms, ...errors } = Proof.roundTrip(sp, s.px);
      assert.deepEqual(errors, { structured: 0, classic: 0, text: 0, compressed: 0 }, s.name);
    }
    for (let i = 0; i < 5; i++) assert.deepEqual(Proof.reverseTrip(sp), { structured: 0, classic: 0 });
  });
}

test('holding pixels: a masked sweep keeps them exactly and still returns a true address', () => {
  for (const p of Babel.PREDICTORS) {
    const sp = Babel.space(32, 4, p), picture = noise(sp.values, 16), mask = noise(sp.pixels, 2);
    const px = picture.slice(), digits = noise(sp.values, 16), free = digits.slice();
    Babel.sweep(sp, px, digits, mask);
    assert.equal(Babel.countDiff(Babel.decode(sp, digits), px), 0, 'address decodes to the picture');
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const i = y * 32 + x, node = Babel.locate(sp, x, y).node;
      for (let c = 0; c < 3; c++) {
        if (mask[i]) assert.equal(px[3 * i + c], picture[3 * i + c]);
        else assert.equal(digits[3 * node + c], free[3 * node + c]);
      }
    }
  }
});

test('zeroed fine levels: flat squares in mosaic, no new colors in facet', () => {
  for (const p of ['mosaic', 'facet']) {
    const sp = Babel.space(64, 4, p), px = Babel.decode(sp, Babel.truncate(sp, noise(sp.values, 16), 3));
    const colors = new Set();
    for (let i = 0; i < px.length; i += 3) colors.add((px[i] << 8) | (px[i + 1] << 4) | px[i + 2]);
    assert.ok(colors.size <= 64, `${p} has ${colors.size} colors from 64 coarse nodes`);
    if (p === 'mosaic') for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) for (let c = 0; c < 3; c++)
      assert.equal(px[3 * (y * 64 + x) + c], px[3 * ((y & ~7) * 64 + (x & ~7)) + c]);
  }
});

test('a 64×64 mosaic address is the first part of the 128×128 address of the doubled image', () => {
  const small = Babel.space(64, 4, 'mosaic'), big = Babel.space(128, 4, 'mosaic'), digits = noise(small.values, 16);
  const longer = new Uint8Array(big.values); longer.set(digits);
  const a = Babel.decode(small, digits), b = Babel.decode(big, longer);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) assert.equal(b[3 * (y * 128 + x)], a[3 * ((y >> 1) * 64 + (x >> 1))]);
});
