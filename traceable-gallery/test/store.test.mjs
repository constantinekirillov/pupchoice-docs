import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, Walk, Store, noise, dialsFor } from './load.mjs';

const sp = Babel.space(32, 4, 'facet'), calm = Walk.jump(sp, new Uint8Array(sp.values), dialsFor(sp), Walk.rng(5)), wild = noise(sp.values, 16);

test('an entry leads back to the same image, whichever world it was saved from', () => {
  for (const digits of [calm, wild]) for (const classic of [false, true]) {
    const e = Store.entry(sp, digits, classic, 'T', 'n'), got = Store.open(e);
    assert.equal(e.topology, classic ? 'classic' : 'structured');
    assert.equal(got.sp, sp); assert.equal(got.classic, classic);
    assert.equal(Babel.countDiff(got.digits, digits), 0);
  }
  assert.match(Store.entry(sp, calm, false, '', '').address, / \| Z:/);
  assert.match(Store.entry(sp, wild, false, '', '').address, / \| L0:/);
});

test('export then import: nothing lost, nothing doubled, damage reported', () => {
  const a = Store.entry(sp, calm, false, 'Calm', 'first'), b = Store.entry(sp, wild, true, 'Wild', '');
  const file = Store.toJson([a, b]);
  assert.deepEqual(Store.fromJson(file, []).added, [a, b]);
  assert.deepEqual(Store.fromJson(file, [a, b]), { added: [], same: 2, bad: 0, reason: '' });
  const broken = JSON.parse(file); broken.entries[0].address = broken.entries[0].address.replace('Z:', 'Z:x'); broken.entries.push({ title: 'none' });
  const got = Store.fromJson(JSON.stringify(broken), []);
  assert.equal(got.added.length, 1); assert.equal(got.bad, 2); assert.match(got.reason, /check characters/);
  assert.throws(() => Store.fromJson('{', []), /not JSON/);
  assert.throws(() => Store.fromJson('{"a":1}', []), /no Atlas entries/);
});

test('imported entries keep only known fields, as plain text', () => {
  const raw = { ...Store.entry(sp, calm, false, 'x'.repeat(500), 'n'), resolution: '9x9', evil: 1, savedAt: 'never', title: 7 };
  const e = Store.check(raw);
  assert.equal(e.title, 'Untitled'); assert.equal(e.resolution, '32x32'); assert.ok(!('evil' in e)); assert.ok(Date.parse(e.savedAt));
});

test('blocked storage is reported, not thrown', () => {
  assert.match(Store.write('k', 1), /blocks storage/);
  assert.equal(Store.read('k'), null);
});
