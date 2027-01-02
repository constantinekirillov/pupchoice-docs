import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, Studio, Glyphs, noise, ARCHIVES, name } from './load.mjs';

const count = (stencil) => stencil.reduce((a, b) => a + b, 0);

/** A picture as an RGBA file would hold it, each pixel drawn as an f×f square. */
function enlarge(sp, px, f) {
  const N = sp.size, bytes = Studio.toBytes(sp, px), out = new Uint8ClampedArray(N * f * N * f * 4).fill(255);
  for (let y = 0; y < N * f; y++) for (let x = 0; x < N * f; x++) for (let c = 0; c < 3; c++)
    out[(y * N * f + x) * 4 + c] = bytes[3 * (Math.floor(y / f) * N + Math.floor(x / f)) + c];
  return out;
}

test('an exported picture comes back to the same pixels at every enlargement', () => {
  for (const sp of ARCHIVES.filter((s) => s.size <= 64 && s.predictor === 'mosaic')) for (const f of [1, 3, 8]) {
    const px = noise(sp.values, sp.C), side = sp.size * f;
    for (const how of ['crop', 'fit', 'stretch'])
      assert.equal(Babel.countDiff(Studio.toShades(sp, Studio.fit(enlarge(sp, px, f), side, side, sp.size, how)), px), 0, `${name(sp)} ×${f} ${how}`);
  }
});

test('fitting: crop fills, fit adds bars, transparency turns white', () => {
  const w = 40, h = 20, gray = new Uint8ClampedArray(w * h * 4).fill(255).map((v, i) => (i % 4 === 3 ? 255 : 100));
  assert.ok(Studio.fit(gray, w, h, 16, 'crop').every((v) => v === 100));
  assert.ok(Studio.fit(gray, w, h, 16, 'stretch').every((v) => v === 100));
  const bars = Studio.fit(gray, w, h, 16, 'fit');
  assert.equal(bars[0], 0); assert.equal(bars[3 * (8 * 16 + 8)], 100); assert.equal(bars[3 * (15 * 16)], 0);
  const half = gray.slice(); for (let i = 3; i < half.length; i += 4) half[i] = 0;
  assert.ok(Studio.fit(half, w, h, 16, 'crop').every((v) => v === 255));
});

test('tools stay on the grid and cover what they should', () => {
  for (const size of [1, 2, 3, 4, 7, 12]) {
    const dot = count(Studio.stroke(32, 16, 16, 16, 16, size));
    assert.ok(size < 3 ? dot === size * size : Math.abs(dot - (Math.PI * size * size) / 4) < size * 1.5, `dot ${size}: ${dot}`);
    Studio.stroke(32, -9, -9, 40, 50, size);
  }
  assert.equal(count(Studio.stroke(32, 2, 5, 12, 5, 1)), 11);
  assert.equal(count(Studio.shape(32, 'box', 3, 4, 7, 9, true, 1)), 30);
  assert.equal(count(Studio.shape(32, 'box', 7, 9, 3, 4, false, 1)), 18);
  assert.ok(Math.abs(count(Studio.shape(32, 'oval', 2, 2, 25, 25, true, 1)) - Math.PI * 144) < 20);
  assert.equal(count(Studio.shape(32, 'box', -50, -50, 90, 90, true, 1)), 1024);
});

test('flood fills one connected area only', () => {
  const sp = Babel.space(16, 4, 'mosaic'), px = new Uint8Array(sp.values);
  Studio.ink(px, Studio.stroke(16, 8, 0, 8, 15, 1), [9, 9, 9]);
  assert.equal(count(Studio.flood(sp, px, 2, 2)), 8 * 16);
  assert.equal(count(Studio.flood(sp, px, 12, 2)), 7 * 16);
  assert.equal(count(Studio.flood(sp, px, 8, 3)), 16);
});

test('a ramp leaves held pixels alone', () => {
  const sp = Babel.space(16, 4, 'mosaic'), px = new Uint8Array(sp.values).fill(3), held = Studio.shape(16, 'box', 4, 4, 8, 8, true, 1);
  Studio.ramp(sp, px, [0, 0], [15, 0], [0, 0, 0], [15, 15, 15], held);
  for (let i = 0; i < 256; i++) assert.equal(px[3 * i], held[i] ? 3 : i % 16);
});

test('colors survive the trip to #rrggbb and back', () => {
  for (const bits of [4, 8]) {
    const sp = Babel.space(16, bits, 'mosaic');
    for (let t = 0; t < 40; t++) { const c = noise(3, sp.C); assert.deepEqual([...Studio.unhex(sp, Studio.hex(sp, c))], [...c]); }
  }
});

test('stamped text fits every grid', () => {
  for (const N of Babel.SIZES) for (const text of ['A', 'BABEL', 'hello world', 'I am here now']) {
    const s = Glyphs.stencil(text, N);
    assert.ok(count(s) > 10 && count(s) < N * N * 0.7, `${text} on ${N}`);
  }
  assert.ok(Glyphs.covers('Hi!') && !Glyphs.covers('★'));
});
