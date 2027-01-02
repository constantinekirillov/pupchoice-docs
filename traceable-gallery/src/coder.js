/* =============================================================================
 * coder.js — THE COMPRESSED ADDRESS VIEW
 *
 * The canonical address is as long as the image, always. This file writes the same
 * address in fewer characters when its digits are mostly small, zero or repeated.
 * It is a second spelling of the coordinate, not a second coordinate: unpack()
 * returns the identical digits, and rejects any text that pack() would not write.
 *
 * It is an adaptive binary arithmetic coder. Each yes/no decision narrows an
 * interval [lo, hi] of 32-bit integers in proportion to how likely the answer
 * was; the bytes the two ends agree on are the output. Probabilities are 16-bit
 * integers and every update is an integer shift or multiply below 2^53, so every
 * browser produces the same text. There is no floating point in the coded path.
 *
 * By counting, no such code can shorten most images: there are fewer than 2^(m+1)
 * texts of at most m bits, so at most one image in 2^(Y-m-1) of the 2^Y in the
 * archive fits in m bits. The inspector reports that bound for the current image.
 * ========================================================================== */

const Squeeze = (() => {
  'use strict';
  const { min, clz32 } = Math;

  /** 65536 / (seen + 1.6), the learning rate after `seen` answers; integers only. */
  const RATE = Uint16Array.from({ length: 48 }, (_, seen) => Math.floor(655360 / (10 * seen + 16)));

  /** Adaptive probabilities, one per context. @param {number} contexts */
  function odds(contexts) {
    const p = new Uint16Array(contexts).fill(32768), seen = new Uint8Array(contexts);
    return {
      p,
      /** @param {number} ctx @param {number} bit */
      learn(ctx, bit) {
        const r = RATE[seen[ctx]];
        if (bit) p[ctx] = min(65472, p[ctx] + (((65536 - p[ctx]) * r) >>> 16));
        else p[ctx] = Math.max(64, p[ctx] - ((p[ctx] * r) >>> 16));
        if (seen[ctx] < RATE.length - 1) seen[ctx]++;
      },
    };
  }

  /** The split point of [lo, hi] for a 16-bit probability of "1". @param {number} lo @param {number} hi @param {number} p */
  const split = (lo, hi, p) => { const r = hi - lo; return lo + (r >>> 16) * p + (((r & 65535) * p) >>> 16); };

  /* ---------------------------------------------------------------------------
   * The model: one walk over the digits, shared by both directions. `code(a, b, bit)`
   * writes the bit when packing and ignores it when unpacking; either way it
   * returns the true bit, and only returned bits are used. Packing and unpacking
   * therefore always see the same contexts.
   *
   * Per node, in order:
   *   1. Is it the same triple as the node one block to the left (or above)?
   *   2. Is it gray, that is, do R, G and B carry the same digit?
   *   3. Each remaining digit: zero or not, its length in bits, its bits.
   * A bit's probability is the average of two contexts, a and b: one that knows the
   * level, one that knows the neighborhood in more detail.
   * ------------------------------------------------------------------------- */
  const SAME = 0, GRAY = 36, Z1 = GRAY + 27, Z2 = Z1 + 810, U1 = Z2 + 192, U2 = U1 + 108, M1 = U2 + 405, EMPTY = M1 + 72;
  const CONTEXTS = EMPTY + 9;
  /** Bits needed to write v. @param {number} v */
  const len = (v) => 32 - clz32(v);

  /**
   * @param {any} sp @param {Uint8Array} digits
   * @param {(a: number, b: number, bit: number) => number} code
   * @param {(level: number) => void} done called after each level
   */
  function model(sp, digits, code, done) {
    const { ch, n, bits } = sp;
    let live = 1;                                         // was the coarser level non-empty?
    for (let level = 0; level <= n; level++) {
      const first = Babel.levelStart(level) * ch, end = first + Babel.levelNodes(level) * ch;
      let some = 0;
      for (let i = first; i < end && !some; i++) some = digits[i];
      // One bit per level: does it hold any deviation at all? Empty levels end here.
      const e = EMPTY + (live ? level : 0);
      live = code(e, e, some ? 1 : 0);
      if (!live) { digits.fill(0, first, end); done(level); continue; }

      const side = level ? 1 << (level - 1) : 1, block = 3 * ch, row = side * block;
      let same = 0, gray = 0;
      for (let at = first, j = 0; at < end; at += ch, j++) {
        const q = (j / 3) | 0, left = q % side ? at - block : -1, up = q >= side ? at - row : -1;
        const ref = left >= 0 ? left : up;
        if (ref >= 0) {
          let eq = 1;
          for (let c = 0; c < ch; c++) if (digits[at + c] !== digits[ref + c]) eq = 0;
          const s = SAME + level * 4 + (left >= 0 && up >= 0 && digits[left] === digits[up] ? 2 : 0) + same;
          same = code(s, s, eq);
          if (same) { for (let c = 0; c < ch; c++) digits[at + c] = digits[ref + c]; continue; }
        }
        let tied = 1;
        for (let c = 1; c < ch; c++) if (digits[at + c] !== digits[at]) tied = 0;
        const g = GRAY + level * 3 + gray;
        tied = ch > 1 ? code(g, g, tied) : 1;
        gray = 1 + tied;
        for (let c = 0; c < (tied ? 1 : ch); c++) {
          // What is nearby: same channel in the left block, the upper block and the previous sibling.
          const i = at + c, l = left >= 0 ? digits[left + c] : 0, u = up >= 0 ? digits[up + c] : 0, b = j % 3 ? digits[i - ch] : 0;
          const k = (left >= 0 ? 1 : 0) + (up >= 0 ? 1 : 0) + (j % 3 ? 1 : 0);
          const near = k ? min(5, len(((2 * (l + u + b)) / k) | 0)) : 0, prev = c ? min(4, 1 + len(digits[i - 1])) : 0;
          const z1 = Z1 + ((level * 3 + c) * 5 + prev) * 6 + near;
          const z2 = Z2 + ((c * 4 + min(3, len(l))) * 4 + min(3, len(u))) * 4 + min(3, len(b));
          const v = digits[i], size = len(v);
          if (!code(z1, z2, v ? 1 : 0)) { digits[i] = 0; continue; }
          let s = 1;
          while (s < bits && code(U1 + ((c ? 6 : 0) + near) * 9 + s, U2 + (level * 5 + prev) * 9 + s, size > s ? 1 : 0)) s++;
          let out = 1;
          for (let t = s - 2; t >= 0; t--) { const m = M1 + s * 8 + t; out = (out << 1) | code(m, m, (v >> t) & 1); }
          digits[i] = out;
        }
        if (tied) for (let c = 1; c < ch; c++) digits[at + c] = digits[at];
      }
      done(level);
    }
  }

  /**
   * address → bytes, plus how many bits each level cost.
   * @param {any} sp @param {Uint8Array} digits @returns {{bytes: Uint8Array, levels: number[]}}
   */
  function pack(sp, digits) {
    const { p, learn } = odds(CONTEXTS);
    let lo = 0, hi = 0xffffffff, out = new Uint8Array(512), used = 0, cost = 0;
    /** @type {number[]} */
    const levels = [];
    const work = digits.slice();
    model(sp, work, (a, b, bit) => {
      const one = (p[a] + p[b]) >>> 1, mid = split(lo, hi, one);
      cost -= Math.log2((bit ? one : 65536 - one) / 65536);   // statistics only, never coded
      if (bit) hi = mid; else lo = mid + 1;
      learn(a, bit); if (b !== a) learn(b, bit);
      while (((lo ^ hi) >>> 24) === 0) {
        if (used === out.length) { const bigger = new Uint8Array(used * 2); bigger.set(out); out = bigger; }
        out[used++] = hi >>> 24;
        lo = (lo << 8) >>> 0; hi = ((hi << 8) | 255) >>> 0;
      }
      return bit;
    }, () => { levels.push(cost); cost = 0; });
    // Finish with the shortest tail inside [lo, hi]. The reader supplies zeros past
    // the end, so trailing zero bytes say nothing and are dropped.
    const bytes = new Uint8Array(used + 1);
    bytes.set(out.subarray(0, used));
    if (lo > 0) bytes[used++] = (lo >>> 24) + 1;
    while (used > 0 && bytes[used - 1] === 0) used--;
    return { bytes: bytes.slice(0, used), levels };
  }

  /** bytes → address. Throws unless these are exactly the bytes pack() writes. @param {any} sp @param {Uint8Array} bytes */
  function unpack(sp, bytes) {
    const { p, learn } = odds(CONTEXTS);
    let lo = 0, hi = 0xffffffff, x = 0, pos = 0;
    const byte = () => (pos < bytes.length ? bytes[pos++] : (pos++, 0));
    for (let i = 0; i < 4; i++) x = ((x << 8) | byte()) >>> 0;
    const digits = new Uint8Array(sp.values).fill(1);     // overwritten in order; 1 keeps the "any?" scan short
    model(sp, digits, (a, b) => {
      const mid = split(lo, hi, (p[a] + p[b]) >>> 1), bit = x <= mid ? 1 : 0;
      if (bit) hi = mid; else lo = mid + 1;
      learn(a, bit); if (b !== a) learn(b, bit);
      while (((lo ^ hi) >>> 24) === 0) {
        lo = (lo << 8) >>> 0; hi = ((hi << 8) | 255) >>> 0; x = ((x << 8) | byte()) >>> 0;
      }
      return bit;
    }, () => {});
    const again = pack(sp, digits).bytes;
    if (again.length !== bytes.length || Babel.countDiff(again, bytes)) throw new Error('This is not a compressed address (it does not re-encode to itself)');
    return digits;
  }

  /** @param {any} sp @param {Uint8Array} bytes */
  const text = (sp, bytes) => {
    const tag = Babel.structuredTag(sp), body = `Z:${Babel.toText(bytes)}`;
    return `${tag} | ${body} | ~${Babel.checksum(tag + body)}`;
  };

  return { pack, unpack, text };
})();
