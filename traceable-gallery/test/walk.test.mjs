import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, Walk, Scanner, Metrics, Squeeze, noise, dialsFor } from './load.mjs';

const sp = Babel.space(32, 4, 'mosaic');
const level = (digits, l) => digits.slice(Babel.levelStart(l) * 3, (Babel.levelStart(l) + Babel.levelNodes(l)) * 3);

test('+1 then -1 returns to the same address, whatever the digits and budget', () => {
  const digits = noise(sp.values, 16);
  for (let l = 0; l <= sp.n; l++) for (const b of [0, 1, 5, 15]) {
    const up = Walk.step(sp, digits, l, 1, b);
    assert.equal(Babel.countDiff(Walk.step(sp, up, l, -1, b), digits), 0);
    for (let m = 0; m <= sp.n; m++) if (m !== l) assert.deepEqual(level(up, m), level(digits, m));
  }
});

test('steps skip held nodes and still return', () => {
  const digits = noise(sp.values, 16), stuck = noise(sp.pixels, 2);
  stuck[Babel.levelStart(4) - 1] = 1;                               // the fastest wheel of L3 is held
  const up = Walk.step(sp, digits, 3, 1, 15, stuck);
  assert.ok(Babel.countDiff(up, digits) > 0);
  for (let i = 0; i < digits.length; i++) if (stuck[(i / 3) | 0]) assert.equal(up[i], digits[i]);
  assert.equal(Babel.countDiff(Walk.step(sp, up, 3, -1, 15, stuck), digits), 0);
});

test('stepping a level runs through all of its addresses in order', () => {
  let d = new Uint8Array(sp.values);
  const seen = new Set();
  for (let i = 0; i < 4096; i++) { seen.add(level(d, 0).join()); d = Walk.step(sp, d, 0, 1, 15); }
  assert.equal(seen.size, 4096);
  assert.deepEqual(level(d, 0), new Uint8Array(3));
});

test('jumps and nudges respect ceiling, budgets and locks', () => {
  const start = noise(sp.values, 16), dials = dialsFor(sp, { ceiling: 4, density: 1, freedom: 1 });
  dials.budgets = [15, 15, 9, 3, 1, 15]; dials.locks[2] = true;
  for (let t = 0; t < 20; t++) {
    const d = Walk.jump(sp, start, dials, Walk.rng(t));
    assert.deepEqual(level(d, 2), level(start, 2));
    assert.ok(Math.max(...level(d, 3)) <= 3 && Math.max(...level(d, 4)) <= 1 && Math.max(...level(d, 5)) === 0);
    const px = new Uint8Array(sp.values), preds = new Uint8Array(sp.values);
    Babel.sweep(sp, px, d, null, preds);
    const e = Walk.nudge(sp, d, preds, dials, Walk.rng(t, 1), 0.3);
    assert.deepEqual(level(e, 2), level(start, 2));
    assert.ok(Babel.countDiff(d, e) > 0 && Math.max(...level(e, 3)) <= 3 && Math.max(...level(e, 4)) <= 1 && Math.max(...level(e, 5)) === 0);
  }
});

test('children are reproducible, differ from each other, and change one level only', () => {
  const parent = Walk.jump(sp, new Uint8Array(sp.values), dialsFor(sp, { ceiling: 2 }), Walk.rng(1)), dials = dialsFor(sp);
  const kids = Array.from({ length: 16 }, (_, j) => Walk.child(sp, parent, 3, dials, 0, j, 16));
  kids.forEach((k, j) => {
    assert.deepEqual(k, Walk.child(sp, parent, 3, dials, 0, j, 16));
    for (const l of [0, 1, 2, 4, 5]) assert.deepEqual(level(k, l), level(parent, l));
  });
  assert.equal(new Set(kids.map((k) => k.join())).size, 16);
});

test('stratum size counts exactly the addresses the dials allow', () => {
  const dials = dialsFor(sp, { ceiling: 2 }); dials.budgets = [15, 3, 1, 9, 9, 9];
  assert.equal(Walk.stratumBits(sp, dials), 3 * 4 + 9 * 2 + 36 * 1);
});

for (const mode of ['strata', 'uniform', 'anchor']) test(`scanner (${mode}): every hit is its address, scored as shown`, () => {
  const anchor = Walk.jump(sp, new Uint8Array(sp.values), dialsFor(sp), Walk.rng(9)), held = Babel.decode(sp, anchor);
  const mask = new Uint8Array(sp.pixels).fill(1, 0, 200), weights = { smooth: 1, edges: 1, symmetry: 1, harmony: 1 }, hits = new Map();
  let last = null;
  const hunter = Scanner.create((m) => { last = m; for (const h of m.hits || []) if (h.digits) hits.set(h.id, h); });
  hunter.start({ size: 32, bits: 4, predictor: 'mosaic', mode, dials: dialsFor(sp), anchor, mask: mode === 'anchor' ? mask : null, held, target: null, weights, breed: true, keep: 12, run: 1 });
  for (let i = 0; i < 20; i++) hunter.slice(20);
  hunter.stop();
  assert.ok(last.scanned > 100 && hits.size > 0);
  const ws = Metrics.workspace(sp);
  for (const h of hits.values()) {
    const px = Babel.decode(sp, h.digits);
    assert.ok(Math.abs(Metrics.total(Metrics.score(ws, px), weights, false) - h.score) < 1e-6);
    assert.equal(Squeeze.pack(sp, h.digits).bytes.length, h.coded);
    if (mode === 'anchor') assert.equal(Babel.countDiff(px.slice(0, 600), held.slice(0, 600)), 0, 'held pixels stay put');
    if (mode === 'uniform') assert.ok(h.score < 0.3, 'blind samples are static');
  }
});

test('a hunt with a target closes in on its shape', () => {
  const sp = Babel.space(16, 4, 'mosaic'), px = new Uint8Array(sp.values), ws = Metrics.workspace(sp);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 7.5, y - 7.5) < 5.5) px.fill(15, (y * 16 + x) * 3, (y * 16 + x) * 3 + 3);
  Metrics.luma(ws, px);
  const target = Metrics.silhouette(ws, new Float32Array(1024)).slice();
  let last = null, hits = null;
  const hunter = Scanner.create((m) => { last = m; if (m.hits) hits = m.hits; });
  hunter.start({ size: 16, bits: 4, predictor: 'mosaic', mode: 'strata', dials: dialsFor(sp), anchor: new Uint8Array(sp.values), mask: null, held: null, target, weights: { smooth: 0.2, edges: 0.2, symmetry: 0.2, harmony: 0.2, target: 1 }, breed: true, keep: 12, run: 1 });
  while (!last || last.scanned < 12000) hunter.slice(300);
  hunter.stop();
  assert.ok(hits[0].parts.target > 0.75, `best match ${hits[0].parts.target}`);
});
