import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, Desk, Studio, noise } from './load.mjs';

const { D } = Desk;
const same = (a, b, why) => assert.equal(Babel.countDiff(a, b), 0, why);
/** The promise behind every other one: the picture is what the address says, and nothing else. */
const honest = (why) => {
  same(Babel.decode(D.sp, D.digits), D.px, `${why}: picture ≠ address`);
  same(Babel.encode(D.sp, D.px), D.digits, `${why}: address ≠ picture`);
};
const fresh = (size = 64, bits = 4, predictor = 'mosaic') => {
  Desk.open(Babel.space(size, bits, predictor), new Uint8Array(size * size * 3), false);
  Desk.hold(null); Object.assign(D.dials, { ceiling: D.sp.n, locks: Array(8).fill(false) }); Desk.usePreset('Balanced'); D.level = 3;
};

test('the picture is always the address, after any mix of moves', () => {
  for (const p of Babel.PREDICTORS) {
    fresh(32, 4, p);
    const moves = {
      jump: () => Desk.jump(), jumpOne: () => Desk.jump(2), nudge: () => Desk.nudge(), up: () => Desk.step(1), down: () => Desk.step(-1),
      low: () => Desk.setCeiling(2), high: () => Desk.setCeiling(5), undo: () => Desk.undo(), redo: () => Desk.redo(),
      parent: () => Desk.ascend(), child: () => Desk.descend(Desk.child(Desk.nextLevel(), 0, 4, 9)),
      hold: () => Desk.hold(noise(D.sp.pixels, 2)), free: () => Desk.hold(null), classic: () => Desk.setClassic(!D.classic), swap: () => Desk.swapWorlds(),
      size: () => Desk.setSpace(D.sp.size === 32 ? 64 : 32, D.sp.bits, p, 'address'), depth: () => Desk.setSpace(D.sp.size, 12 - D.sp.bits, p, 'picture'),
    };
    const names = Object.keys(moves);
    for (let t = 0; t < 400; t++) { const m = names[noise(1, 256)[0] % names.length]; moves[m](); honest(`${p} #${t} ${m}`); }
    Desk.setClassic(false);
  }
});

test('undo and redo return to the same address', () => {
  fresh(); Desk.jump();
  const a = D.digits; Desk.jump(); const b = D.digits; Desk.setSpace(128, 4, 'mosaic', 'address'); Desk.setSpace(128, 4, 'facet', 'picture');
  Desk.undo(); Desk.undo(); same(D.digits, b); assert.equal(D.sp.size, 64);
  Desk.undo(); same(D.digits, a); Desk.redo(); same(D.digits, b); honest('redo');
});

test('the ceiling hides detail and gives it back', () => {
  fresh(); Desk.usePreset('Chaos'); Desk.jump();
  const all = D.digits;
  for (const c of [3, 1, 4, 0]) { Desk.setCeiling(c); same(D.digits, Babel.truncate(D.sp, all, c)); honest(`ceiling ${c}`); }
  Desk.step(1); D.level = 0; assert.ok(Desk.step(1)); assert.ok(Desk.step(-1));
  Desk.setCeiling(6); same(D.digits, all);
});

test('held pixels survive every structured move', () => {
  for (const p of Babel.PREDICTORS) {
    fresh(64, 4, p); Desk.jump();
    const mask = Studio.shape(64, 'oval', 10, 12, 50, 40, true, 1), px = D.px.slice();
    Studio.ink(px, mask, [15, 3, 7]); Desk.repaint(px, mask); honest('painted');
    const check = (why) => { honest(why); for (let i = 0; i < 4096; i++) if (mask[i]) assert.deepEqual([...D.px.slice(3 * i, 3 * i + 3)], [15, 3, 7], why); };
    const before = D.px;
    for (let t = 0; t < 12; t++) { Desk.jump(); check('jump'); Desk.nudge(); check('nudge'); assert.ok(Desk.step(1)); check('step'); Desk.descend(Desk.child(4, t, t % 9, 9)); check('child'); }
    Desk.setCeiling(2); check('ceiling'); Desk.ascend(); check('parent');
    assert.ok(Babel.countDiff(before, D.px) > 0);
    assert.equal(D.held, mask.reduce((a, b) => a + b, 0));
    Desk.open(D.sp, D.digits); assert.ok(D.mask, 'an image that keeps them keeps the hold');
    Desk.open(D.sp, noise(D.sp.values, 16)); assert.equal(D.mask, null, 'another image releases it');
  }
});

test('a larger grid keeps the coarse address; going back returns to the same image', () => {
  for (const p of Babel.PREDICTORS) {
    fresh(32, 4, p); Desk.jump(); const small = D.digits;
    Desk.setSpace(128, 4, p, 'address'); same(D.digits.slice(0, small.length), small); assert.ok(D.digits.slice(small.length).every((v) => v === 0));
    Desk.setSpace(32, 4, p, 'address'); same(D.digits, small);
  }
});

test('depth up and back down returns to the same picture', () => {
  fresh(); Desk.jump(); const px = D.px;
  Desk.setSpace(64, 8, 'mosaic', 'picture'); assert.ok(D.px.every((v, i) => v === px[i] * 17));
  Desk.setSpace(64, 4, 'mosaic', 'picture'); same(D.px, px);
});

test('changing predictor keeps the address or the picture, as asked', () => {
  fresh(); Desk.jump(); const { digits, px } = D;
  Desk.setSpace(64, 4, 'facet', 'address'); same(D.digits, digits); assert.ok(Babel.countDiff(D.px, px) > 0);
  Desk.undo(); Desk.setSpace(64, 4, 'smooth', 'picture'); same(D.px, px); assert.ok(Babel.countDiff(D.digits, digits) > 0);
});

test('classic: the image stays when the world changes; the address stays when worlds swap', () => {
  fresh(); Desk.jump(); const { px, digits } = D;
  Desk.setClassic(true); same(D.px, px); const a = Desk.classicBytes();
  Desk.step(1); assert.ok(Babel.countDiff(D.px, px) > 9000); Desk.step(-1); same(D.px, px); same(Desk.classicBytes(), a);
  Desk.setClassic(false); Desk.swapWorlds(); assert.ok(D.classic); same(Desk.classicBytes(), Babel.pack(D.sp, digits));
  Desk.swapWorlds(); assert.ok(!D.classic); same(D.digits, digits); same(D.px, px);
});

test('an untouched upload is sampled again for a new grid; a changed one is not', () => {
  fresh(32); const w = 200, rgba = new Uint8ClampedArray(w * w * 4).fill(255);
  for (let i = 0; i < w * w; i++) { rgba[4 * i] = (i % w) * 1.27; rgba[4 * i + 1] = ((i / w) | 0) * 1.27; rgba[4 * i + 2] = 90; }
  Desk.usePicture({ rgba, w, h: w, how: 'crop', name: 'ramp', stamp: 0 });
  const fine = Studio.toShades(Babel.space(128, 4, 'mosaic'), Studio.fit(rgba, w, w, 128, 'crop'));
  Desk.setSpace(128, 4, 'mosaic', 'address'); same(D.px, fine); honest('resampled');
  Desk.undo(); Desk.nudge(); Desk.setSpace(128, 4, 'mosaic', 'address'); assert.ok(Babel.countDiff(D.px, fine) > 0);
});

test('moves that cannot move say so', () => {
  fresh(); D.dials.budgets = Array(8).fill(0); assert.equal(Desk.jump(), false); assert.equal(Desk.nudge(), false); assert.equal(Desk.step(1), false); assert.equal(Desk.ascend(), false);
  Desk.usePreset('Balanced'); D.dials.locks[3] = true; assert.equal(Desk.step(1), false); assert.equal(Desk.jump(3), false);
  Desk.hold(new Uint8Array(4096).fill(1)); assert.equal(Desk.nudge(), false);
});

test('with every pixel held, nothing claims to have moved', () => {
  Desk.restore({ size: 16, bits: 4, predictor: 'mosaic', dials: { ceiling: 4, budgets: [15, 15, 15, 15, 15, 15, 15, 15], density: 1, freedom: 1, motifs: 0 } });
  Desk.jump();
  Desk.hold(Desk.D.sp.all.slice());
  const { stamp } = Desk.D;
  assert.equal(Desk.nudge(), false);
  assert.equal(Desk.nudge(0.03, true), false);
  assert.equal(Desk.jump(), false);
  assert.equal(Desk.jump(3), false);
  assert.equal(Desk.step(1), false);
  assert.equal(Desk.D.stamp, stamp);
  // One free pixel is enough, and it is the only one that moves.
  const mask = Desk.D.sp.all.slice(); mask[17] = 0;
  Desk.hold(mask);
  const before = Desk.D.px.slice();
  assert.equal(Desk.jump(), true);
  for (let i = 0; i < 256; i++) if (i !== 17) for (let c = 0; c < 3; c++) assert.equal(Desk.D.px[i * 3 + c], before[i * 3 + c]);
  assert.notDeepEqual(Desk.D.px, before);
  Desk.hold(null);
});
