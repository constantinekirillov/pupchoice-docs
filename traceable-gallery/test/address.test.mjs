import test from 'node:test';
import assert from 'node:assert/strict';
import { Babel, Walk, Squeeze, Address, Proof, ARCHIVES, name, noise, dialsFor } from './load.mjs';

const same = (a, b) => assert.equal(Babel.countDiff(a, b), 0);

test('every spelling reads back to the same address, in every archive', () => {
  for (const sp of ARCHIVES) {
    const walk = Walk.jump(sp, new Uint8Array(sp.values), dialsFor(sp), Walk.rng(7, sp.size, sp.bits));
    for (const digits of [walk, noise(sp.values, sp.C), new Uint8Array(sp.values)]) {
      const code = Squeeze.pack(sp, digits).bytes, token = Address.toToken(sp, code, false);
      assert.match(token, /^[A-Za-z0-9-]+$/);
      const classic = Babel.classicAddress(sp, Babel.classicEncode(sp, Babel.decode(sp, digits)));
      for (const text of [Babel.structuredAddress(sp, digits), Squeeze.text(sp, code), token, `https://example.org/g/?a=b#${token}`, classic]) {
        const got = Address.parse(text, sp.predictor);
        assert.equal(got.sp, sp, name(sp));
        same(got.digits, digits);
      }
    }
  }
});

test('the raw address has no spare bits: characters × 6 = bits in the image', () => {
  for (const sp of ARCHIVES) {
    const parts = Babel.segments(sp, noise(sp.values, sp.C));
    parts.forEach((p, l) => assert.equal(p.length, Babel.levelNodes(l) * sp.chars));
    assert.equal(parts.join('').length * 6, sp.totalBits);
  }
});

test('any string of the right length is an address, and it is the only spelling of its image', () => {
  const sp = Babel.space(16, 4, 'facet');
  for (let t = 0; t < 50; t++) {
    const text = Array.from(noise(512, 64), (v) => Babel.B64[v]).join('');
    const digits = Babel.unpack(sp, Babel.fromText(text));
    assert.equal(Babel.segments(sp, Babel.encode(sp, Babel.decode(sp, digits))).join(''), text);
  }
});

test('damage is refused with a reason', () => {
  const sp = Babel.space(16, 4, 'mosaic'), digits = noise(sp.values, 16), good = Babel.structuredAddress(sp, digits);
  const at = good.indexOf('L3:') + 5, swap = good[at] === 'x' ? 'y' : 'x';
  assert.throws(() => Address.parse(good.slice(0, at) + swap + good.slice(at + 1), 'mosaic'), /check characters/);
  const bare = good.slice(0, good.lastIndexOf(' | ~'));
  same(Address.parse(bare, 'mosaic').digits, digits);
  assert.throws(() => Address.parse(bare.slice(0, -1), 'mosaic'), /L4 needs 384 characters and has 383/);
  assert.throws(() => Address.parse(bare.replace('L2:', 'L9:'), 'mosaic'), /Expected L2:/);
  assert.throws(() => Address.parse(bare.slice(0, -1) + '!', 'mosaic'), /not a Base64URL character/);
  assert.throws(() => Address.parse('', 'mosaic'), /Paste an address/);
  assert.throws(() => Address.parse('hello', 'mosaic'), /starts with its archive/);
  assert.throws(() => Address.parse('48x48.4bit.mosaic | L0:AA', 'mosaic'), /no 48×48 archive/);
  assert.throws(() => Address.parse('#s-64-4-m-AAAA', 'mosaic'), /damaged/);
});

test('a compressed address has one spelling: altered ones are refused or are some other image', () => {
  const sp = Babel.space(16, 4, 'smooth'), digits = Walk.jump(sp, new Uint8Array(sp.values), dialsFor(sp), Walk.rng(3));
  const code = Squeeze.pack(sp, digits).bytes;
  assert.throws(() => Squeeze.unpack(sp, Uint8Array.of(...code, 0)), /re-encode/);
  for (let t = 0; t < 300; t++) {
    const bad = code.slice(); bad[t % bad.length] ^= 1 << (t % 7);
    let got = null;
    try { got = Squeeze.unpack(sp, bad); } catch { continue; }
    assert.deepEqual(Squeeze.pack(sp, got).bytes, bad);
    assert.ok(Babel.countDiff(got, digits) > 0);
  }
});

test('simple images get short addresses and static does not', () => {
  const sp = Babel.space(64, 4, 'mosaic'), [stat, flat, , board] = Proof.samples(sp).map((s) => Squeeze.pack(sp, Babel.encode(sp, s.px)).bytes.length);
  assert.ok(flat <= 4 && board <= 6, `flat ${flat}, checkerboard ${board}`);
  assert.ok(stat > sp.bytes && stat < sp.bytes * 1.03, `static ${stat}`);
});
