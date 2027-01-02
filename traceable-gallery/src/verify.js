/* =============================================================================
 * verify.js — THE SELF-TEST BEHIND "VERIFY BIJECTION"
 *
 * Nothing here is a canned answer: every number is counted when the button is
 * pressed, by running the same functions the rest of the app uses.
 * ========================================================================== */

const Proof = (() => {
  'use strict';

  /** The four synthetic images named in the brief. Random static comes from the browser's CSPRNG. @param {any} sp */
  function samples(sp) {
    const { size: N, C, values } = sp, top = C - 1;
    /** @param {(x: number, y: number) => number[]} f */
    const draw = (f) => {
      const px = new Uint8Array(values);
      for (let y = 0, p = 0; y < N; y++) for (let x = 0; x < N; x++) for (const v of f(x, y)) px[p++] = v;
      return px;
    };
    const noise = new Uint8Array(values);
    for (let i = 0; i < values; i += 65536) crypto.getRandomValues(noise.subarray(i, i + 65536));
    const pick = noise.slice(0, 3).map((v) => v & top);
    return [
      { name: 'Random static', px: noise.map((v) => v & top) },
      { name: 'Flat color', px: draw(() => [pick[0], pick[1], pick[2]]) },
      { name: 'Gradient', px: draw((x, y) => [Math.round((x * top) / (N - 1)), Math.round((y * top) / (N - 1)), Math.round(((x + y) * top) / (2 * N - 2))]) },
      { name: 'Checkerboard', px: draw((x, y) => ((x + y) & 1 ? [top, top, top] : [0, 0, 0])) },
    ];
  }

  /** Pixels that differ in any channel. @param {Uint8Array} a @param {Uint8Array} b */
  function pixelErrors(a, b) {
    let d = Math.abs(a.length - b.length) / 3;
    for (let p = 0; p < a.length; p += 3) if (a[p] !== b[p] || a[p + 1] !== b[p + 1] || a[p + 2] !== b[p + 2]) d++;
    return d;
  }

  /**
   * One image through every representation and back. Each figure is the number of
   * pixels that came back different; each must be 0.
   * @param {any} sp @param {Uint8Array} px
   */
  function roundTrip(sp, px) {
    const t0 = performance.now();
    const digits = Babel.encode(sp, px);
    const structured = pixelErrors(Babel.decode(sp, digits), px);
    const bytes = Babel.classicEncode(sp, px);
    const classic = pixelErrors(Babel.classicDecode(sp, bytes), px);
    const spelled = Address.parse(Babel.structuredAddress(sp, digits), sp.predictor);
    const text = pixelErrors(Babel.decode(spelled.sp, spelled.digits), px);
    const code = Squeeze.pack(sp, digits).bytes;
    const compressed = pixelErrors(Babel.decode(sp, Squeeze.unpack(sp, code)), px);
    return { structured, classic, text, compressed, ms: performance.now() - t0 };
  }

  /** Address → image → address for a uniformly random address, in both worlds. @param {any} sp */
  function reverseTrip(sp) {
    const raw = new Uint8Array(sp.bytes);
    for (let i = 0; i < raw.length; i += 65536) crypto.getRandomValues(raw.subarray(i, i + 65536));
    const digits = Babel.unpack(sp, raw);
    return {
      structured: Babel.countDiff(Babel.encode(sp, Babel.decode(sp, digits)), digits),
      classic: Babel.countDiff(Babel.classicEncode(sp, Babel.classicDecode(sp, raw)), raw),
    };
  }

  /** Step 3 of the proof, checked for every prediction and every value: value → digit → value, and no digit used twice. @param {number} C */
  function digitTable(C) {
    let bad = 0;
    for (let pred = 0; pred < C; pred++) {
      const used = new Uint8Array(C);
      for (let v = 0; v < C; v++) {
        const k = Babel.digitOf(v, pred, C);
        if (k < 0 || k >= C || used[k]++ || Babel.valueOf(k, pred, C) !== v) bad++;
      }
    }
    return { pairs: C * C, bad };
  }

  /**
   * Steps 1 and 2 of the proof. The buffers start full of 255, which is not a 4-bit
   * value: whatever still holds 255 was never visited. N² nodes that reach N² pixels
   * and N² digit slots reach each exactly once. Decoding over two kinds of junk must
   * give one result, or some prediction read a pixel before it was settled.
   * @param {any} sp
   */
  function traversal(sp) {
    const probe = Babel.space(sp.size, 4, sp.predictor), zero = new Uint8Array(probe.values);
    const px = new Uint8Array(probe.values).fill(255), digits = new Uint8Array(probe.values).fill(255);
    Babel.decode(probe, zero, px);
    Babel.encode(probe, zero, digits);
    let missed = 0;
    for (let i = 0; i < probe.values; i++) missed += (px[i] === 255 ? 1 : 0) + (digits[i] === 255 ? 1 : 0);
    const random = samples(probe)[0].px;
    const a = Babel.decode(probe, random, new Uint8Array(probe.values).fill(0));
    const b = Babel.decode(probe, random, new Uint8Array(probe.values).fill(15));
    const nodes = new Uint8Array(probe.pixels);
    for (let y = 0; y < sp.size; y++) for (let x = 0; x < sp.size; x++) nodes[Babel.locate(probe, x, y).node]++;
    return { pixels: probe.pixels, missed, early: Babel.countDiff(a, b), misplaced: nodes.filter((v) => v !== 1).length };
  }

  /**
   * The whole claim, with nothing left to trust: visit every address of a universe
   * small enough to finish, and tick off the image found there.
   * @param {any} predictor @param {number} size @param {number} bits  one channel
   */
  function census(predictor, size, bits) {
    const sp = Babel.space(size, bits, predictor, 1), total = 2 ** sp.totalBits, seen = new Uint8Array(total);
    const digits = new Uint8Array(sp.values), px = new Uint8Array(sp.values), back = new Uint8Array(sp.values);
    let wrong = 0;
    for (let a = 0; a < total; a++) {
      for (let i = 0; i < sp.values; i++) digits[i] = (a >> (bits * i)) & (sp.C - 1);
      Babel.decode(sp, digits, px);
      let image = 0;
      for (let i = 0; i < sp.values; i++) image |= px[i] << (bits * i);
      seen[image]++;
      Babel.encode(sp, px, back);
      for (let i = 0; i < sp.values; i++) if (back[i] !== digits[i]) { wrong++; break; }
    }
    let missing = 0, repeated = 0;
    for (const v of seen) { if (v === 0) missing++; if (v > 1) repeated++; }
    return { addresses: total, images: total - missing, missing, repeated, wrong };
  }

  return { samples, pixelErrors, roundTrip, reverseTrip, digitTable, traversal, census };
})();
