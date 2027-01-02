/* =============================================================================
 * core.js — THE BIJECTION
 *
 * This file alone decides which image lives at which address. Every other file
 * only proposes addresses, measures images, or draws them.
 *
 * WHAT IS CLAIMED
 *   Fix a space: an N×N grid (N a power of two), C values per RGB channel, and a
 *   predictor. An image is 3·N² numbers in 0..C-1. An address is also 3·N²
 *   numbers in 0..C-1, called digits. sweep() below maps one to the other, both
 *   ways, with no image missing and no image appearing twice.
 *
 * WHY IT IS TRUE
 *   1. Coverage.  Pixels are visited level by level. Level 0 is pixel (0,0).
 *      Level L (spacing h = N / 2^L) visits exactly the pixels whose x and y are
 *      both multiples of h but not both multiples of 2h. Those sets partition the
 *      grid: 1 + 3·(1 + 4 + … + 4^(n-1)) = 4^n = N².
 *   2. Causality. The prediction for a pixel reads only pixels settled earlier,
 *      so the encoder and the decoder always compute the same prediction.
 *   3. Per digit. For any fixed prediction, value → digit is a permutation of
 *      0..C-1 (proved at digitOf, and checked exhaustively by the self-test).
 *   Take two different digit arrays and the first node where they differ. Every
 *   earlier pixel agrees, so the prediction there agrees, so by (3) the pixels
 *   there differ. Hence the map is one-to-one; both sides have C^(3·N²) members,
 *   so it is also onto. Nothing is hashed, rounded away, or looked up.
 *
 * ARITHMETIC
 *   Every quantity in the map is a small integer (the largest is below 2^14), so
 *   nothing ever approaches the 2^53 limit of a JavaScript Number. Addresses are
 *   arrays of digits, never one big Number.
 * ========================================================================== */

/**
 * @typedef {'mosaic'|'smooth'|'facet'} Predictor
 *
 * @typedef {object} Space  One archive: every image of one size and depth.
 * @property {number} size        N, a power of two
 * @property {number} bits        bits per channel
 * @property {number} C           2^bits, values per channel
 * @property {number} ch          channels (3 everywhere except the micro census)
 * @property {Predictor} predictor
 * @property {number} n           log2(N): the finest level
 * @property {number} pixels      N²
 * @property {number} values      ch·N² digits, and ch·N² channel values
 * @property {number} totalBits   the archive holds exactly 2^totalBits images
 * @property {number} bytes       totalBits / 8
 * @property {number} chars       Base64URL characters per node (2 or 4)
 * @property {Uint8Array} enc     enc[pred·C + value] = digit
 * @property {Uint8Array} dec     dec[pred·C + digit] = value
 * @property {Uint8Array} all     N² ones: "every pixel is locked"
 */

const Babel = (() => {
  'use strict';
  const { abs, imul, min, clz32 } = Math;

  const SIZES = [16, 32, 64, 128];
  const DEPTHS = [4, 8];
  /** @type {Predictor[]} */
  const PREDICTORS = ['mosaic', 'smooth', 'facet'];

  /* ---------------------------------------------------------------------------
   * 1. ONE DIGIT: the outward-from-prediction bijection
   *
   * Number the values by how far they are from the prediction:
   *      digit  0      1       2       3       4     …
   *      value  pred   pred+1  pred-1  pred+2  pred-2 …
   * This zig-zag works until one side hits black (0) or white (C-1), which
   * happens after dMax = min(pred, C-1-pred) steps, using digits 0..2·dMax.
   * From there only the longer side is left. Its values, nearest first, take the
   * remaining digits 2·dMax+1..C-1, and the formulas collapse:
   *      room above (pred ≤ C-1-pred):  value = digit
   *      room below:                    value = (C-1) - digit
   * Check: with room above, dMax = pred, and the first unused value is 2·pred+1 =
   * 2·dMax+1, exactly the first unused digit. The other case is its mirror image.
   * So each digit is used once, there is no black-to-white wraparound, and a
   * smaller digit never means a bigger jump.
   * ------------------------------------------------------------------------- */

  /** value → digit. @param {number} value @param {number} pred @param {number} C */
  function digitOf(value, pred, C) {
    const dMax = min(pred, C - 1 - pred);
    const diff = value - pred, dist = abs(diff);
    if (dist <= dMax) return diff === 0 ? 0 : diff > 0 ? 2 * diff - 1 : 2 * dist;
    return value > pred ? value : C - 1 - value;
  }

  /** digit → value. @param {number} digit @param {number} pred @param {number} C */
  function valueOf(digit, pred, C) {
    const dMax = min(pred, C - 1 - pred);
    if (digit <= 2 * dMax) return digit === 0 ? pred : digit & 1 ? pred + ((digit + 1) >> 1) : pred - (digit >> 1);
    return pred <= C - 1 - pred ? digit : C - 1 - digit;
  }

  /* ---------------------------------------------------------------------------
   * 2. SPACES
   * digitOf/valueOf are O(1), but the live canvas calls them millions of times a
   * second, so each depth tabulates them once (256 entries at 4-bit, 65,536 at
   * 8-bit). The tables hold nothing that the two formulas above do not say.
   * ------------------------------------------------------------------------- */

  /** @type {Map<number, {enc: Uint8Array, dec: Uint8Array}>} */
  const tables = new Map();
  /** @param {number} C */
  function tablesFor(C) {
    let t = tables.get(C);
    if (!t) {
      t = { enc: new Uint8Array(C * C), dec: new Uint8Array(C * C) };
      for (let pred = 0; pred < C; pred++) for (let v = 0; v < C; v++) {
        t.enc[pred * C + v] = digitOf(v, pred, C);
        t.dec[pred * C + v] = valueOf(v, pred, C);
      }
      tables.set(C, t);
    }
    return t;
  }

  /** @type {Map<string, Space>} */
  const spaces = new Map();
  /** @param {number} size @param {number} bits @param {Predictor} predictor @param {number} [ch] @returns {Space} */
  function space(size, bits, predictor, ch = 3) {
    const key = `${size}.${bits}.${predictor}.${ch}`;
    let sp = spaces.get(key);
    if (!sp) {
      const n = 31 - clz32(size), pixels = size * size, values = pixels * ch, C = 1 << bits;
      if (size < 2 || 1 << n !== size) throw new Error(`Grid size must be a power of two, got ${size}`);
      if (!PREDICTORS.includes(predictor)) throw new Error(`Unknown predictor "${predictor}"`);
      sp = Object.freeze({
        size, bits, C, ch, predictor, n, pixels, values,
        totalBits: values * bits, bytes: (values * bits) >> 3, chars: (bits * 3) / 6,
        ...tablesFor(C), all: new Uint8Array(pixels).fill(1),
      });
      spaces.set(key, sp);
    }
    return sp;
  }

  /** First node of a level: 0, 1, 4, 16, 64 … @param {number} level */
  const levelStart = (level) => (level === 0 ? 0 : 1 << (2 * (level - 1)));
  /** Number of nodes in a level: 1, 3, 12, 48, 192 … @param {number} level */
  const levelNodes = (level) => (level === 0 ? 1 : 3 << (2 * (level - 1)));

  /* ---------------------------------------------------------------------------
   * 3. THE SWEEP: encode, decode and "hold these pixels" in one loop
   *
   * LAYOUT  digits[] is level-major. Level L starts at node 4^(L-1). Inside a
   * level, blocks run in raster order and each block lists its three new corners
   * TR, BL, BR. Inside a node, digits run R, G, B. The fourth corner, TL, is the
   * parent's own pixel and was settled at a coarser level.
   *
   *        x      x+h                 block side s = N / 2^(L-1), h = s / 2
   *   y    TL ─── TR ─── (next TL)    so x+h ≤ N-h and y+h ≤ N-h: the three new
   *        │      │                   pixels are always inside the grid.
   *   y+h  BL ─── BR
   *        │                          Neighbor reads wrap with & (N-1), so they
   *      (next TL)                    are inside the grid too, with no edge cases.
   *
   * ORDER  Pass A settles TR and BL of every block, pass B settles BR. Pass A
   * reads only the coarser lattice; pass B also reads pass A. Nothing reads a
   * pixel that is not settled yet.
   *
   * ONE LOOP, TWO DIRECTIONS  At each node the prediction comes first, from
   * settled pixels. Then either the pixel is given and the digit follows, or the
   * digit is given and the pixel follows:
   *      locked = sp.all   every pixel given        → encode
   *      locked = null     every digit given        → decode
   *      locked = a mask   some pixels held fixed   → masked neighborhood
   * Encoder and decoder cannot disagree about a prediction because they are the
   * same line of code.
   *
   * PREDICTORS  Any deterministic function of settled pixels keeps the proof
   * intact. It only changes which images get small digits.
   *   mosaic  TR, BL ← TL;  BR ← round((TL+TR+BL)/3). Zero digits copy the parent
   *           down, so a zeroed level paints flat squares: pixel art.
   *   smooth  four-point cubic (-1, 9, 9, -1)/16 through the coarser lattice.
   *           Zero digits interpolate, so a zeroed level paints gradients.
   *   facet   copies whichever neighbor is closest to the local mean. It never
   *           blends, so a zeroed level paints hard-edged silhouettes.
   * ------------------------------------------------------------------------- */

  /**
   * @param {Space} sp
   * @param {Uint8Array} px      channel values, raster order (read where locked, written elsewhere)
   * @param {Uint8Array} digits  the address (written where locked, read elsewhere)
   * @param {Uint8Array|null} locked  per pixel: non-zero means the pixel is given
   * @param {Uint8Array} [preds] if supplied, receives the prediction behind every digit
   */
  function sweep(sp, px, digits, locked, preds) {
    const { size: N, C, n, ch, enc, dec } = sp, M = N - 1, top = C - 1;
    const kind = PREDICTORS.indexOf(sp.predictor);

    /** The only place where a pixel and a digit meet.
     *  @param {number} p pixel index @param {number} i node index @param {number} c channel @param {number} pred */
    const settle = (p, i, c, pred) => {
      const v = p * ch + c, k = i * ch + c;
      if (preds) preds[k] = pred;
      if (locked !== null && locked[p]) digits[k] = enc[pred * C + px[v]];
      else px[v] = dec[pred * C + digits[k]];
    };

    // Level 0. No pixel is settled yet, so there is nothing to predict from:
    // the digit IS the value (a prediction of 0 would say the same: digit = value).
    for (let c = 0; c < ch; c++) settle(0, 0, c, 0);

    for (let level = 1; level <= n; level++) {
      const s = N >> (level - 1), h = s >> 1, first = levelStart(level);

      // Pass A: TR (between TL and the next block's TL) and BL (same, downwards).
      let node = first;
      for (let y = 0; y < N; y += s) for (let x = 0; x < N; x += s, node += 3) {
        const pTL = y * N + x, pTR = pTL + h, pBL = pTL + h * N, a = pTL * ch;
        if (kind === 0) {
          for (let c = 0; c < ch; c++) {
            settle(pTR, node, c, px[a + c]);
            settle(pBL, node + 1, c, px[a + c]);
          }
          continue;
        }
        const row = y * N, rowD = ((y + s) & M) * N, rowU = ((y - s) & M) * N;
        const xr = (x + s) & M, xl = (x - s) & M;
        const r = (row + xr) * ch, d = (rowD + x) * ch, l = (row + xl) * ch, u = (rowU + x) * ch;
        if (kind === 1) {
          const rr = (row + ((x + 2 * s) & M)) * ch, dd = (((y + 2 * s) & M) * N + x) * ch;
          for (let c = 0; c < ch; c++) {
            const pr = (9 * (px[a + c] + px[r + c]) - px[l + c] - px[rr + c] + 8) >> 4;
            const pb = (9 * (px[a + c] + px[d + c]) - px[u + c] - px[dd + c] + 8) >> 4;
            settle(pTR, node, c, pr < 0 ? 0 : pr > top ? top : pr);
            settle(pBL, node + 1, c, pb < 0 ? 0 : pb > top ? top : pb);
          }
        } else {
          const dr = (rowD + xr) * ch, ur = (rowU + xr) * ch, dl = (rowD + xl) * ch;
          let a1 = 0, r1 = 0, a2 = 0, d2 = 0; // total distance to the local mean (×8)
          for (let c = 0; c < ch; c++) {
            const A = px[a + c], R = px[r + c], D = px[d + c], X = px[dr + c];
            const m1 = 2 * (A + R) + px[u + c] + px[ur + c] + D + X;
            const m2 = 2 * (A + D) + px[l + c] + px[dl + c] + R + X;
            a1 += abs(8 * A - m1); r1 += abs(8 * R - m1);
            a2 += abs(8 * A - m2); d2 += abs(8 * D - m2);
          }
          const f1 = a1 <= r1 ? a : r, f2 = a2 <= d2 ? a : d; // ties go to TL
          for (let c = 0; c < ch; c++) {
            settle(pTR, node, c, px[f1 + c]);
            settle(pBL, node + 1, c, px[f2 + c]);
          }
        }
      }

      // Pass B: BR, the block center, surrounded by four pixels from pass A.
      node = first + 2;
      for (let y = 0; y < N; y += s) for (let x = 0; x < N; x += s, node += 3) {
        const pBR = (y + h) * N + x + h;
        const t = (y * N + x + h) * ch, l = ((y + h) * N + x) * ch;
        if (kind === 0) {
          const a = (y * N + x) * ch;
          // round(sum/3) in pure integers: ⌊(sum+1)/3⌋ = ((sum+1)·21846) >>> 16,
          // exact for every sum up to 765 (the self-test checks all of them).
          for (let c = 0; c < ch; c++) settle(pBR, node, c, ((px[a + c] + px[t + c] + px[l + c] + 1) * 21846) >>> 16);
          continue;
        }
        const rowH = (y + h) * N, xh = x + h;
        const r = (rowH + ((x + s) & M)) * ch, d = (((y + s) & M) * N + xh) * ch;
        if (kind === 1) {
          const ll = (rowH + ((x - s) & M)) * ch, rr = (rowH + ((x + 2 * s) & M)) * ch;
          const uu = (((y - s) & M) * N + xh) * ch, dd = (((y + 2 * s) & M) * N + xh) * ch;
          for (let c = 0; c < ch; c++) {
            const p = (9 * (px[t + c] + px[d + c] + px[l + c] + px[r + c]) - px[uu + c] - px[dd + c] - px[ll + c] - px[rr + c] + 16) >> 5;
            settle(pBR, node, c, p < 0 ? 0 : p > top ? top : p);
          }
        } else {
          let et = 0, el = 0, er = 0, ed = 0;
          for (let c = 0; c < ch; c++) {
            const T = px[t + c], L = px[l + c], R = px[r + c], D = px[d + c], m = T + L + R + D;
            et += abs(4 * T - m); el += abs(4 * L - m); er += abs(4 * R - m); ed += abs(4 * D - m);
          }
          let f = t, e = et;
          if (el < e) { f = l; e = el; }
          if (er < e) { f = r; e = er; }
          if (ed < e) { f = d; }
          for (let c = 0; c < ch; c++) settle(pBR, node, c, px[f + c]);
        }
      }
    }
  }

  /** image → address. @param {Space} sp @param {Uint8Array} px @param {Uint8Array} [out] */
  function encode(sp, px, out = new Uint8Array(sp.values)) { sweep(sp, px, out, sp.all); return out; }

  /** address → image. @param {Space} sp @param {Uint8Array} digits @param {Uint8Array} [out] */
  function decode(sp, digits, out = new Uint8Array(sp.values)) { sweep(sp, out, digits, null); return out; }

  /** Where a pixel sits in the tree, in closed form. @param {Space} sp @param {number} x @param {number} y */
  function locate(sp, x, y) {
    if (x === 0 && y === 0) return { level: 0, node: 0, child: 0, h: sp.size };
    const h = (x | y) & -(x | y);                 // lowest set bit = spacing of the pixel's own level
    const level = sp.n - (31 - clz32(h)), shift = 32 - clz32(h);
    const child = (x & h ? 1 : 0) + (y & h ? 2 : 0) - 1;            // 0 TR, 1 BL, 2 BR
    const block = (y >> shift) * (1 << (level - 1)) + (x >> shift);
    return { level, node: levelStart(level) + 3 * block + child, child, h };
  }

  /** The address with every level below the ceiling set to zero. @param {Space} sp @param {Uint8Array} digits @param {number} ceiling */
  function truncate(sp, digits, ceiling) {
    const out = digits.slice();
    if (ceiling < sp.n) out.fill(0, levelStart(ceiling + 1) * sp.ch);
    return out;
  }

  /* ---------------------------------------------------------------------------
   * 4. ADDRESS TEXT
   *
   * One node is three digits: 12 bits at 4-bit depth, 24 bits at 8-bit depth.
   * That is exactly 2 or 4 Base64URL characters. No level needs padding, so there
   * are no spare bits and no second spelling: every string of the right length is
   * an address, every address is one string, and 64^(2·N²) = 2^(12·N²) = the
   * number of images. The checksum is not part of the coordinate. It is two
   * derived characters that catch typing mistakes, and may be left off.
   * ------------------------------------------------------------------------- */

  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const B64_CODES = Uint8Array.from(B64, (c) => c.charCodeAt(0));
  const B64_VALUE = new Int8Array(128).fill(-1);
  for (let i = 0; i < 64; i++) B64_VALUE[B64_CODES[i]] = i;
  const ascii = new TextDecoder('latin1');

  /** Channel values → bytes, most significant first. @param {Space} sp @param {Uint8Array} values */
  function pack(sp, values) {
    if (sp.bits === 8) return values.slice();
    const out = new Uint8Array(sp.bytes);
    for (let i = 0, j = 0; i < out.length; i++, j += 2) out[i] = (values[j] << 4) | values[j + 1];
    return out;
  }
  /** Inverse of pack. @param {Space} sp @param {Uint8Array} bytes */
  function unpack(sp, bytes) {
    if (sp.bits === 8) return bytes.slice();
    const out = new Uint8Array(sp.values);
    for (let i = 0, j = 0; i < bytes.length; i++, j += 2) { out[j] = bytes[i] >> 4; out[j + 1] = bytes[i] & 15; }
    return out;
  }

  /** @param {Uint8Array} bytes @returns {string} unpadded Base64URL */
  function toText(bytes) {
    const out = new Uint8Array(Math.ceil((bytes.length * 4) / 3));
    let o = 0;
    for (let i = 0; i < bytes.length; i += 3) {
      const left = bytes.length - i;
      const v = (bytes[i] << 16) | ((left > 1 ? bytes[i + 1] : 0) << 8) | (left > 2 ? bytes[i + 2] : 0);
      out[o++] = B64_CODES[v >> 18];
      out[o++] = B64_CODES[(v >> 12) & 63];
      if (left > 1) out[o++] = B64_CODES[(v >> 6) & 63];
      if (left > 2) out[o++] = B64_CODES[v & 63];
    }
    return ascii.decode(out);
  }
  /** Strict inverse of toText: rejects foreign characters and non-zero spare bits. @param {string} text */
  function fromText(text) {
    const len = text.length, out = new Uint8Array(Math.floor((len * 3) / 4));
    if (len % 4 === 1) throw new Error('This text is one character short or long');
    for (let i = 0, o = 0; i < len; i += 4) {
      let v = 0;
      const have = min(4, len - i);
      for (let j = 0; j < 4; j++) {
        const code = j < have ? text.charCodeAt(i + j) : 65;
        const d = code < 128 ? B64_VALUE[code] : -1;
        if (d < 0) throw new Error(`"${text[i + j]}" at position ${i + j + 1} is not a Base64URL character`);
        v = (v << 6) | d;
      }
      if (have === 2 && v & 0xffff) throw new Error('This text has stray bits at the end');
      if (have === 3 && v & 0xff) throw new Error('This text has stray bits at the end');
      out[o++] = (v >> 16) & 255;
      if (have > 2) out[o++] = (v >> 8) & 255;
      if (have > 3) out[o++] = v & 255;
    }
    return out;
  }

  /** Two check characters over a text: a polynomial modulo the prime 4093. @param {string} text */
  function checksum(text) {
    let v = 7;
    for (let i = 0; i < text.length; i++) v = (v * 67 + text.charCodeAt(i)) % 4093;
    return B64[v >> 6] + B64[v & 63];
  }

  /** The address split into its scales: ['f3', 'AAAAAA', …]. @param {Space} sp @param {Uint8Array} digits */
  function segments(sp, digits) {
    const text = toText(pack(sp, digits)), out = [];
    for (let l = 0; l <= sp.n; l++) out.push(text.slice(levelStart(l) * sp.chars, (levelStart(l) + levelNodes(l)) * sp.chars));
    return out;
  }

  /** @param {Space} sp */
  const structuredTag = (sp) => `${sp.size}x${sp.size}.${sp.bits}bit.${sp.predictor}`;
  /** @param {Space} sp */
  const classicTag = (sp) => `${sp.size}x${sp.size}.${sp.bits}bit.classic`;
  /** @param {string} tag @param {string[]} parts */
  const sealed = (tag, parts) => `${[tag, ...parts].join(' | ')} | ~${checksum(tag + parts.join(''))}`;

  /** Canonical per-scale address. @param {Space} sp @param {Uint8Array} digits */
  const structuredAddress = (sp, digits) => sealed(structuredTag(sp), segments(sp, digits).map((t, l) => `L${l}:${t}`));
  /** Canonical classic address. @param {Space} sp @param {Uint8Array} bytes */
  const classicAddress = (sp, bytes) => sealed(classicTag(sp), [`C:${toText(bytes)}`]);

  /* ---------------------------------------------------------------------------
   * 5. CLASSIC CHAOS: the same images, shelved by a Feistel network
   *
   * The packed image is cut into two equal halves, L and R. One round is
   *      (L, R)  →  (R, L ⊕ F(R))
   * and it can always be undone, WHATEVER F is, because R is still there to
   * recompute F(R):
   *      (L', R') →  (R' ⊕ F(L'), L')
   * So the network is a permutation of all 2^totalBits images by construction. F
   * itself needs no inverse and none is ever taken. It only has to stir: pass 1
   * runs a 32-bit state over every word of the half, pass 2 runs it over again and
   * emits one word per position, so every output word depends on every input word.
   * Three rounds are enough for one changed address digit to reach every pixel;
   * six are used.
   * ------------------------------------------------------------------------- */

  const ROUNDS = 6;

  /** dst ^= F(src). @param {Uint32Array} src @param {Uint32Array} dst @param {number} round */
  function stir(src, dst, round) {
    const len = src.length;
    let s = imul(round + 1, 0x9e3779b9);
    for (let i = 0; i < len; i++) { s = imul(s ^ src[i], 0x9e3779b1); s ^= s >>> 15; }
    for (let i = 0; i < len; i++) { s = imul(s ^ src[i] ^ i, 0x85ebca77); s ^= s >>> 13; dst[i] ^= s; }
  }

  /** @param {Uint8Array} bytes @param {boolean} forward */
  function feistel(bytes, forward) {
    const H = bytes.length >> 3;                      // 32-bit words per half
    // Words are assembled by hand so the result does not depend on the machine's byte order.
    const word = (/** @type {number} */ i) => bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24);
    let L = new Uint32Array(H), R = new Uint32Array(H);
    for (let i = 0; i < H; i++) { L[i] = word(4 * i); R[i] = word(4 * (H + i)); }
    if (forward) for (let r = 0; r < ROUNDS; r++) { stir(R, L, r); [L, R] = [R, L]; }
    else for (let r = ROUNDS - 1; r >= 0; r--) { [L, R] = [R, L]; stir(R, L, r); }
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < H; i++) for (let b = 0; b < 4; b++) {
      out[4 * i + b] = L[i] >>> (8 * b);
      out[4 * (H + i) + b] = R[i] >>> (8 * b);
    }
    return out;
  }

  /** classic address → image. @param {Space} sp @param {Uint8Array} bytes */
  const classicDecode = (sp, bytes) => unpack(sp, feistel(bytes, true));
  /** image → classic address. @param {Space} sp @param {Uint8Array} px */
  const classicEncode = (sp, px) => feistel(pack(sp, px), false);

  /** address ± 1, as one big-endian integer modulo 2^totalBits. @param {Uint8Array} bytes @param {number} dir */
  function addOne(bytes, dir) {
    const out = bytes.slice();
    for (let i = out.length - 1; i >= 0; i--) {
      const v = out[i] + dir;
      out[i] = v & 255;
      if (v >= 0 && v <= 255) break;                  // no carry or borrow left
    }
    return out;
  }

  /* ---------------------------------------------------------------------------
   * 6. SIZES, by logarithms only
   * ------------------------------------------------------------------------- */

  /** 2^bits as a power of ten: {exponent, mantissa}. @param {number} bits */
  function tenPower(bits) {
    const log = bits * Math.LOG10E * Math.LN2, exponent = Math.floor(log + 1e-9);
    return { exponent, mantissa: Math.pow(10, log - exponent) };
  }

  /** @param {Uint8Array} a @param {Uint8Array} b how many entries differ */
  function countDiff(a, b) {
    if (a.length !== b.length) return Math.max(a.length, b.length);
    let d = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
    return d;
  }

  return {
    SIZES, DEPTHS, PREDICTORS, B64,
    digitOf, valueOf, space, levelStart, levelNodes,
    sweep, encode, decode, locate, truncate,
    pack, unpack, toText, fromText, checksum, segments,
    structuredTag, classicTag, structuredAddress, classicAddress,
    feistel, classicEncode, classicDecode, addOne,
    tenPower, countDiff,
  };
})();
