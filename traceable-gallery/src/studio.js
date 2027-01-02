/* =============================================================================
 * studio.js — PICTURES BROUGHT FROM OUTSIDE
 *
 * Fits an uploaded picture to the grid and draws sketches. Nothing here knows
 * about addresses: the result is a plain array of channel values, and
 * Babel.encode() then finds where that picture already is.
 *
 * A "stencil" is N² bytes, 1 where a tool touches the grid.
 * ========================================================================== */

const Studio = (() => {
  'use strict';
  const { abs, round, floor, ceil, min, max, hypot } = Math;

  /* --- shades ---------------------------------------------------------------
   * 4-bit shade v is drawn as 17·v, so 0 is black, 15 is white, and a picture
   * exported from here comes back to exactly the same shades.
   * ------------------------------------------------------------------------ */
  /** Screen bytes 0..255 → channel values. @param {any} sp @param {ArrayLike<number>} bytes */
  const toShades = (sp, bytes) => Uint8Array.from(bytes, sp.bits === 8 ? (v) => v : (v) => round(v / 17));
  /** Channel values → screen bytes. @param {any} sp @param {ArrayLike<number>} values */
  const toBytes = (sp, values) => Uint8Array.from(values, sp.bits === 8 ? (v) => v : (v) => v * 17);

  /** @param {any} sp @param {Uint8Array} px @param {Uint8ClampedArray} rgba */
  function paint(sp, px, rgba) {
    const k = sp.bits === 8 ? 1 : 17;
    for (let p = 0, o = 0; p < px.length; p += 3, o += 4) { rgba[o] = px[p] * k; rgba[o + 1] = px[p + 1] * k; rgba[o + 2] = px[p + 2] * k; rgba[o + 3] = 255; }
  }

  /**
   * Shrink or enlarge a picture to N×N by exact area averaging: each grid pixel is
   * the mean of everything it covers. A picture enlarged by a whole number averages
   * equal values, so it returns to the original without any error.
   * @param {ArrayLike<number>} rgba @param {number} w @param {number} h @param {number} N
   * @param {'crop'|'fit'|'stretch'} how
   * @returns {Uint8Array} 3·N² bytes, 0..255
   */
  function fit(rgba, w, h, N, how) {
    const side = how === 'crop' ? min(w, h) : max(w, h);
    const ww = how === 'stretch' ? w : side, hh = how === 'stretch' ? h : side, x0 = (w - ww) / 2, y0 = (h - hh) / 2;
    let clear = false;
    for (let i = 3; i < w * h * 4 && !clear; i += 4) clear = rgba[i] < 255;
    const ground = clear ? 255 : 0;                        // white behind transparency, else black bars

    /** For each grid cell along one axis: [source index, overlap] pairs. @param {number} from @param {number} span @param {number} len */
    const cover = (from, span, len) => Array.from({ length: N }, (_, i) => {
      const a = from + (i * span) / N, b = from + ((i + 1) * span) / N, list = [];
      for (let s = max(0, floor(a)); s < min(len, ceil(b)); s++) { const part = min(b, s + 1) - max(a, s); if (part > 0) list.push(s, part); }
      return list;
    });
    const cols = cover(x0, ww, w), rows = cover(y0, hh, h);
    // Sideways first, for the rows that are needed, then down. Color is weighted by alpha.
    const wide = new Float64Array(h * N * 4);
    for (let y = max(0, floor(y0)); y < min(h, ceil(y0 + hh)); y++) for (let i = 0; i < N; i++) {
      const list = cols[i], o = (y * N + i) * 4;
      for (let k = 0; k < list.length; k += 2) {
        const s = (y * w + list[k]) * 4, part = list[k + 1], a = rgba[s + 3] * part;
        wide[o] += rgba[s] * a; wide[o + 1] += rgba[s + 1] * a; wide[o + 2] += rgba[s + 2] * a; wide[o + 3] += a;
      }
    }
    const out = new Uint8Array(3 * N * N), full = ((ww / N) * hh / N) * 255, sum = new Float64Array(4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const list = rows[j];
      sum.fill(0);
      for (let k = 0; k < list.length; k += 2) for (let c = 0; c < 4; c++) sum[c] += wide[(list[k] * N + i) * 4 + c] * list[k + 1];
      for (let c = 0; c < 3; c++) out[3 * (j * N + i) + c] = round((sum[c] + ground * max(0, full - sum[3])) / full);
    }
    return out;
  }

  /* --- tools ----------------------------------------------------------------- */

  /** A round brush dragged from a to b. @param {number} N @param {number} ax @param {number} ay @param {number} bx @param {number} by @param {number} size @param {Uint8Array} [out] */
  function stroke(N, ax, ay, bx, by, size, out = new Uint8Array(N * N)) {
    const steps = max(abs(bx - ax), abs(by - ay), 1), r = size / 2, lo = -floor((size - 1) / 2), hi = floor(size / 2), mid = (size - 1) / 2 + lo;
    for (let t = 0; t <= steps; t++) {
      const cx = round(ax + ((bx - ax) * t) / steps), cy = round(ay + ((by - ay) * t) / steps);
      for (let dy = lo; dy <= hi; dy++) for (let dx = lo; dx <= hi; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= N || y >= N || (size > 2 && hypot(dx - mid, dy - mid) > r)) continue;
        out[y * N + x] = 1;
      }
    }
    return out;
  }

  /** Box or oval between two corners; an outline of the given width unless solid. @param {number} N @param {'box'|'oval'} kind @param {number} ax @param {number} ay @param {number} bx @param {number} by @param {boolean} solid @param {number} width */
  function shape(N, kind, ax, ay, bx, by, solid, width) {
    const out = new Uint8Array(N * N), x0 = min(ax, bx), x1 = max(ax, bx), y0 = min(ay, by), y1 = max(ay, by);
    /** @param {number} x @param {number} y @param {number} inset */
    const inside = (x, y, inset) => {
      const l = x0 + inset, r = x1 - inset, t = y0 + inset, b = y1 - inset;
      if (x < l || x > r || y < t || y > b) return false;
      if (kind === 'box') return true;
      const rx = (r - l + 1) / 2, ry = (b - t + 1) / 2, u = (x - (l + r) / 2) / rx, v = (y - (t + b) / 2) / ry;
      return u * u + v * v <= 1;
    };
    for (let y = max(0, y0); y <= min(N - 1, y1); y++) for (let x = max(0, x0); x <= min(N - 1, x1); x++)
      if (inside(x, y, 0) && (solid || !inside(x, y, width))) out[y * N + x] = 1;
    return out;
  }

  /** The connected area of one color around a pixel. @param {any} sp @param {Uint8Array} px @param {number} x @param {number} y */
  function flood(sp, px, x, y) {
    const N = sp.size, out = new Uint8Array(N * N), at = y * N + x, r = px[3 * at], g = px[3 * at + 1], b = px[3 * at + 2], todo = [at];
    out[at] = 1;
    while (todo.length) {
      const i = /** @type {number} */ (todo.pop()), cx = i % N;
      for (const j of [cx > 0 ? i - 1 : -1, cx < N - 1 ? i + 1 : -1, i - N, i + N])
        if (j >= 0 && j < out.length && !out[j] && px[3 * j] === r && px[3 * j + 1] === g && px[3 * j + 2] === b) { out[j] = 1; todo.push(j); }
    }
    return out;
  }

  /** Put one color everywhere the stencil is set; px changes in place. @param {Uint8Array} px @param {Uint8Array} stencil @param {ArrayLike<number>} color */
  function ink(px, stencil, color) {
    for (let i = 0; i < stencil.length; i++) if (stencil[i]) for (let c = 0; c < 3; c++) px[3 * i + c] = color[c];
  }

  /** A two-color ramp from a to b over every pixel that is not held. @param {any} sp @param {Uint8Array} px @param {number[]} a @param {number[]} b @param {ArrayLike<number>} from @param {ArrayLike<number>} to @param {Uint8Array|null} held */
  function ramp(sp, px, a, b, from, to, held) {
    const N = sp.size, dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy || 1;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      if (held && held[i]) continue;
      const t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len));
      for (let c = 0; c < 3; c++) px[3 * i + c] = round(from[c] + (to[c] - from[c]) * t);
    }
  }

  /** The most common colors, commonest first. @param {any} sp @param {Uint8Array} px @param {number} count */
  function palette(sp, px, count) {
    /** @type {Map<number, number>} */
    const seen = new Map();
    for (let p = 0; p < px.length; p += 3) { const k = (px[p] << 16) | (px[p + 1] << 8) | px[p + 2]; seen.set(k, (seen.get(k) || 0) + 1); }
    return [...seen].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, count).map(([k]) => [k >> 16, (k >> 8) & 255, k & 255]);
  }

  /** '#rrggbb' of a color. @param {any} sp @param {ArrayLike<number>} color */
  const hex = (sp, color) => `#${[...toBytes(sp, color)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  /** Nearest color of the archive. @param {any} sp @param {string} text */
  const unhex = (sp, text) => toShades(sp, [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16)));

  return { toShades, toBytes, paint, fit, stroke, shape, flood, ink, ramp, palette, hex, unhex };
})();
