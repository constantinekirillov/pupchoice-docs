/* =============================================================================
 * metrics.js — HOW WE MEASURE AN IMAGE
 *
 * These numbers rank and describe images. They play no part in the bijection, so
 * ordinary floating point is fine here. Each heuristic returns 0..1, where static
 * scores near 0.
 * ========================================================================== */

/**
 * @typedef {object} Scores
 * @property {number} smooth    spatial autocorrelation of brightness, one pixel apart
 * @property {number} edges     how well neighboring gradients agree on a direction
 * @property {number} symmetry  best of left-right, top-bottom, half-turn, diagonals, rings
 * @property {number} harmony   few colors, hues close together or opposite
 * @property {number} target    shape match with the chosen target, if any
 * @property {number} contrast  spread of brightness; flat images score 0
 * @property {number} detail    share of the image that holds a clear edge
 */

const Metrics = (() => {
  'use strict';
  const { abs, sqrt, min, max, log2, floor, hypot } = Math;
  /** @param {number} v */
  const unit = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // Hue and chroma of each of the 512 coarse colors (3 bits per channel).
  const binA = new Float32Array(512), binB = new Float32Array(512), binS = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    const r = ((i >> 6) + 0.5) / 8, g = (((i >> 3) & 7) + 0.5) / 8, b = ((i & 7) + 0.5) / 8;
    binA[i] = r - (g + b) / 2; binB[i] = (g - b) * 0.8660254; binS[i] = hypot(binA[i], binB[i]);
  }

  /** Reusable buffers for one space. @param {any} sp */
  function workspace(sp) {
    const N = sp.size, ring = new Uint8Array(N * N), mid = (N - 1) / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) ring[y * N + x] = min(N / 2, floor(hypot(x - mid, y - mid)));
    return { sp, ring, Y: new Float32Array(N * N), bins: new Uint32Array(512), small: new Float32Array(1024), edgeMap: new Float32Array(64), sum: new Float64Array(N), sq: new Float64Array(N), cnt: new Float64Array(N) };
  }

  /** Brightness 0..1 into ws.Y. @param {ReturnType<typeof workspace>} ws @param {Uint8Array} px */
  function luma(ws, px) {
    const { Y } = ws, k = 1 / (256 * (ws.sp.C - 1));
    for (let i = 0, p = 0; i < Y.length; i++, p += 3) Y[i] = (54 * px[p] + 183 * px[p + 1] + 19 * px[p + 2]) * k;
  }

  /** Brightness averaged down to at most 32×32, shifted and scaled to mean 0, length 1. @param {ReturnType<typeof workspace>} ws @param {Float32Array} out */
  function silhouette(ws, out) {
    const N = ws.sp.size, S = min(32, N), f = N / S, { Y } = ws;
    let mean = 0, len = 0;
    out.fill(0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[((y / f) | 0) * S + ((x / f) | 0)] += Y[y * N + x];
    for (let i = 0; i < S * S; i++) mean += out[i];
    mean /= S * S;
    for (let i = 0; i < S * S; i++) { out[i] -= mean; len += out[i] * out[i]; }
    len = sqrt(len) || 1;
    for (let i = 0; i < S * S; i++) out[i] /= len;
    return out;
  }

  /** @param {ReturnType<typeof workspace>} ws @param {Uint8Array} px @param {Float32Array|null} [target] @returns {Scores} */
  function score(ws, px, target = null) {
    const { sp, Y, ring, bins, sum, cnt, edgeMap } = ws, N = sp.size, count = N * N, M = N - 1;
    luma(ws, px);
    let mean = 0;
    for (let i = 0; i < count; i++) mean += Y[i];
    mean /= count;
    let energy = 0;
    for (let i = 0; i < count; i++) { const v = Y[i] - mean; Y[i] = v; energy += v * v; }
    const spread = sqrt(energy / count);
    if (spread < 1e-4) return { smooth: 0, edges: 0, symmetry: 0, harmony: 0, target: 0, contrast: 0, detail: 0 };

    // Smoothness: correlation between each pixel and its right and lower neighbor.
    let lag = 0;
    for (let y = 0; y < N; y++) for (let x = 0, i = y * N; x < M; x++, i++) lag += Y[i] * Y[i + 1];
    for (let i = 0; i < count - N; i++) lag += Y[i] * Y[i + N];
    const smooth = unit((lag / (2 * N * M)) / (energy / count));

    // Edge coherence: Sobel gradients pooled over 4×4 tiles into a structure tensor.
    // Its two eigenvalues differ as much as they sum when every gradient in the tile
    // points the same way, and nearly cancel when directions are scattered.
    // The energy per tile also goes into an 8×8 edge map: two images with edges in the
    // same places are the same composition, whatever their colors.
    let aligned = 0, total = 0, tiles = 0, active = 0;
    const clear = max(0.02, 12 * (energy / count));       // faint texture is not detail
    edgeMap.fill(0);
    for (let ty = 1; ty + 4 < N; ty += 4) for (let tx = 1; tx + 4 < N; tx += 4) {
      let xx = 0, yy = 0, xy = 0;
      for (let y = ty; y < ty + 4; y++) for (let x = tx, i = y * N + tx; x < tx + 4; x++, i++) {
        const a = Y[i - N - 1], b = Y[i - N], c = Y[i - N + 1], d = Y[i - 1], e = Y[i + 1], f = Y[i + N - 1], g = Y[i + N], h = Y[i + N + 1];
        const gx = c + 2 * e + h - a - 2 * d - f, gy = f + 2 * g + h - a - 2 * b - c;
        xx += gx * gx; yy += gy * gy; xy += gx * gy;
      }
      aligned += sqrt((xx - yy) * (xx - yy) + 4 * xy * xy); total += xx + yy;
      edgeMap[(((ty * 8) / N) | 0) * 8 + (((tx * 8) / N) | 0)] += sqrt(xx + yy);
      tiles++; if (xx + yy > clear) active++;
    }
    const edges = total > 0 ? unit((aligned / total - 0.3) / 0.65) : 0;   // static averages about 0.3

    // Symmetry: correlation with the mirrored image. Mirrors may run between two
    // pixels (x ↔ N-1-x) or through a pixel column (x ↔ N-x), so both are tried.
    const q = N > 64 ? 2 : 1;
    let lr = 0, lr2 = 0, tb = 0, tb2 = 0, turn = 0, turn2 = 0, d1 = 0, d2 = 0, self = 0;
    for (let y = 0; y < N; y += q) for (let x = 0; x < N; x += q) {
      const v = Y[y * N + x], X = M - x, V = M - y, X2 = (N - x) & M, V2 = (N - y) & M;
      self += v * v;
      lr += v * Y[y * N + X]; lr2 += v * Y[y * N + X2];
      tb += v * Y[V * N + x]; tb2 += v * Y[V2 * N + x];
      turn += v * Y[V * N + X]; turn2 += v * Y[V2 * N + X2];
      d1 += v * Y[x * N + y]; d2 += v * Y[X * N + V];
    }
    self = self || 1;
    // Rings: share of the variance explained by distance from the center alone.
    sum.fill(0); cnt.fill(0);
    for (let i = 0; i < count; i++) { sum[ring[i]] += Y[i]; cnt[ring[i]]++; }
    let radial = 0;
    for (let r = 0; r <= N / 2 && r < N; r++) if (cnt[r]) radial += (sum[r] * sum[r]) / cnt[r];
    const symmetry = unit(max(lr, lr2, tb, tb2, turn, turn2, d1, d2, (radial / energy) * self) / self);

    // Color harmony: how much of the image its six commonest colors cover, and how
    // tightly hues cluster around one direction or one opposite pair.
    bins.fill(0);
    const sh = sp.bits - 3;
    for (let p = 0; p < px.length; p += 3) bins[((px[p] >> sh) << 6) | ((px[p + 1] >> sh) << 3) | (px[p + 2] >> sh)]++;
    let a1 = 0, b1 = 0, a2 = 0, b2 = 0, chroma = 0, t0 = 0, t1 = 0, t2 = 0, t3 = 0, t4 = 0, t5 = 0;
    for (let i = 0; i < 512; i++) {
      const k = bins[i];
      if (!k) continue;
      const a = binA[i], b = binB[i], s = binS[i];
      a1 += k * a; b1 += k * b; chroma += k * s;
      if (s > 0) { a2 += (k * (a * a - b * b)) / s; b2 += (k * 2 * a * b) / s; }
      if (k > t5) {
        if (k > t0) { t5 = t4; t4 = t3; t3 = t2; t2 = t1; t1 = t0; t0 = k; }
        else if (k > t1) { t5 = t4; t4 = t3; t3 = t2; t2 = t1; t1 = k; }
        else if (k > t2) { t5 = t4; t4 = t3; t3 = t2; t2 = k; }
        else if (k > t3) { t5 = t4; t4 = t3; t3 = k; }
        else if (k > t4) { t5 = t4; t4 = k; }
        else t5 = k;
      }
    }
    const hue = chroma > 0.02 * count ? max(hypot(a1, b1), hypot(a2, b2)) / chroma : 1;   // grays always agree
    const harmony = unit(0.5 * ((t0 + t1 + t2 + t3 + t4 + t5) / count) + 0.5 * hue);

    let match = 0;
    if (target) {
      const S = min(32, N), small = silhouette(ws, ws.small);
      for (let i = 0; i < S * S; i++) match += small[i] * target[i];
      match = abs(match);                                  // a light shape on dark is the same silhouette
    }
    return { smooth, edges, symmetry, harmony, target: unit(match), contrast: unit((spread - 0.03) / 0.13), detail: active / tiles };
  }

  /** Weighted mean of the heuristics, scaled down for nearly flat or nearly empty images. @param {Scores} s @param {Record<string, number>} weights @param {boolean} hasTarget */
  function total(s, weights, hasTarget) {
    let sum = 0, by = 0;
    for (const k of /** @type {const} */ (['smooth', 'edges', 'symmetry', 'harmony', 'target'])) {
      if (k === 'target' && !hasTarget) continue;
      const w = weights[k] || 0;
      sum += w * s[k]; by += w;
    }
    return by ? (sum / by) * s.contrast * (0.45 + 0.55 * unit(s.detail / 0.5)) : 0;
  }

  /** Shannon entropy of the color histogram, bits per pixel, and the number of colors. @param {any} sp @param {Uint8Array} px */
  function entropy(sp, px) {
    const keys = new Uint32Array(sp.pixels);
    for (let i = 0, p = 0; i < keys.length; i++, p += 3) keys[i] = (px[p] << 16) | (px[p + 1] << 8) | px[p + 2];
    keys.sort();
    let bits = 0, colors = 0;
    for (let i = 0; i < keys.length;) {
      let j = i;
      while (j < keys.length && keys[j] === keys[i]) j++;
      const p = (j - i) / keys.length;
      bits -= p * log2(p); colors++; i = j;
    }
    return { bits: bits || 0, colors };
  }

  /** Shannon entropy of a byte string read six bits at a time, bits per Base64URL character. @param {Uint8Array} bytes */
  function textEntropy(bytes) {
    const h = new Uint32Array(64);
    let chars = 0;
    for (let i = 0; i + 2 < bytes.length; i += 3) {
      const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      h[v >> 18]++; h[(v >> 12) & 63]++; h[(v >> 6) & 63]++; h[v & 63]++; chars += 4;
    }
    let bits = 0;
    for (const k of h) if (k) bits -= (k / chars) * log2(k / chars);
    return bits || 0;
  }

  return { workspace, luma, silhouette, score, total, entropy, textEntropy };
})();
