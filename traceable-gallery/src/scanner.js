/* =============================================================================
 * scanner.js — SIGNAL HUNTER
 *
 * Proposes addresses, decodes each one with the same Babel.decode() the canvas
 * uses, scores the picture, and keeps the best few that differ from each other.
 * It runs in a Web Worker built from the page's own script text. If workers are
 * blocked, the page runs the same object in short slices instead.
 *
 * Three ways to propose:
 *   strata    low-entropy addresses drawn from the walk dials, and from nearby dials
 *   uniform   every digit uniform: a fair sample of the whole archive
 *   anchor    small changes to the image on screen
 * "Breeding" lets strata and anchor scans also mutate and cross earlier hits. It
 * never applies to uniform scans, so their result stays an honest blind sample.
 * ========================================================================== */

/**
 * @typedef {object} ScanConfig
 * @property {number} size @property {number} bits @property {any} predictor
 * @property {'strata'|'uniform'|'anchor'} mode
 * @property {any} dials
 * @property {Uint8Array} anchor        digits on screen
 * @property {Uint8Array|null} mask     pixels held fixed (anchor mode)
 * @property {Uint8Array|null} held     the image those pixels come from
 * @property {Float32Array|null} target unit-length silhouette
 * @property {Record<string, number>} weights
 * @property {boolean} breed
 * @property {number} keep              how many hits to keep
 * @property {number} run               tag copied onto every message
 */

const Scanner = (() => {
  'use strict';

  /** @param {(msg: any) => void} post */
  function create(post) {
    /** @type {any} */ let cfg = null;
    /** @type {any} */ let sp = null;
    /** @type {any} */ let ws = null;
    /** @type {any} */ let rand = null;
    /** @type {any[]} */ let pool = [];
    let px = new Uint8Array(0), sig = new Float32Array(64), running = false;
    let scanned = 0, busy = 0, best = 0, serial = 0, dirty = false, lastPost = 0;

    /** @param {ScanConfig} c */
    function start(c) {
      cfg = c; sp = Babel.space(c.size, c.bits, c.predictor); ws = Metrics.workspace(sp); rand = Walk.freshRng();
      px = new Uint8Array(sp.values); pool = []; scanned = 0; busy = 0; best = 0; dirty = false; running = true;
      lastPost = performance.now();
    }

    const uniform = () => {
      const d = new Uint8Array(sp.values);
      for (let i = 0; i < d.length; i += 65536) crypto.getRandomValues(d.subarray(i, i + 65536));
      if (sp.C < 256) for (let i = 0; i < d.length; i++) d[i] &= sp.C - 1;
      return d;
    };

    /** A fresh low-entropy address. Half follow the dials exactly; half try nearby dials. */
    const fresh = () => {
      const dials = { ...cfg.dials, locks: cfg.dials.locks };
      if (rand.chance(0.5)) {
        dials.ceiling = Math.max(1, Math.min(sp.n, cfg.dials.ceiling - rand.below(3)));
        dials.density = [0.25, 0.4, 0.6, 1][rand.below(4)];
        dials.freedom = [0, 0.15, 0.4][rand.below(3)];
        dials.motifs = [0, 0, 1, 2, 3][rand.below(5)];
      }
      return Walk.jump(sp, cfg.anchor, dials, rand);
    };

    /** Change part of one or two open levels, coarse levels more often. @param {Uint8Array} from */
    const mutate = (from) => {
      const open = Walk.openLevels(sp, cfg.dials), out = from.slice();
      if (!open.length) return out;
      for (let t = 1 + rand.below(2); t > 0; t--) {
        const l = open[Math.min(rand.below(open.length), rand.below(open.length))];
        Walk.redraw(sp, out, l, cfg.dials.budgets[l], [0.06, 0.15, 0.35][rand.below(3)], { ...cfg.dials, motifs: 0 }, rand, true);
        if (rand.chance(0.15)) Walk.redraw(sp, out, l, cfg.dials.budgets[l], Walk.shareAt(cfg.dials, l), cfg.dials, rand);
      }
      return out;
    };

    /**
     * Mosaic only: fill one quadtree cell with a color the picture already has, then
     * read the new digits off the exact inverse. Random digits almost never repeat a
     * color, and shapes need repeated colors. Moves that leave the stratum are dropped.
     * @param {Uint8Array} from
     */
    const recolor = (from) => {
      const open = Walk.openLevels(sp, cfg.dials).filter((l) => l > 0), N = sp.size;
      if (!open.length) return mutate(from);
      const image = Babel.decode(sp, from);
      // Matching a shape is a matter of many small corrections: one change at a time, mostly fine ones.
      for (let t = cfg.target ? 1 : 1 + rand.below(3); t > 0; t--) {
        const l = open[cfg.target ? Math.max(rand.below(open.length), rand.below(open.length)) : rand.below(open.length)], side = 1 << l, h = N >> l;
        const x0 = rand.below(side) * h, y0 = rand.below(side) * h, src = (rand.below(side) * h * N + rand.below(side) * h) * 3;
        const r = image[src], g = image[src + 1], b = image[src + 2];
        for (let y = y0; y < y0 + h; y++) for (let x = x0, p = (y * N + x0) * 3; x < x0 + h; x++, p += 3) { image[p] = r; image[p + 1] = g; image[p + 2] = b; }
      }
      const out = Babel.encode(sp, image);
      for (let l = 0; l <= sp.n; l++) {
        const a = Babel.levelStart(l) * 3, z = a + Babel.levelNodes(l) * 3, top = l <= cfg.dials.ceiling ? cfg.dials.budgets[l] : 0;
        for (let i = a; i < z; i++) if (cfg.dials.locks[l] ? out[i] !== from[i] : out[i] > top && out[i] !== from[i]) return mutate(from);
      }
      return out;
    };

    /** One whole level from a second parent. @param {Uint8Array} a @param {Uint8Array} b */
    const cross = (a, b) => {
      const open = Walk.openLevels(sp, cfg.dials), out = a.slice();
      if (!open.length) return out;
      const l = open[rand.below(open.length)], s = Babel.levelStart(l) * 3;
      out.set(b.subarray(s, s + Babel.levelNodes(l) * 3), s);
      return out;
    };

    /** The next candidate, and the family it belongs to: a fresh draw founds a family, its offspring stay in it. */
    const propose = () => {
      if (cfg.mode === 'uniform') return { digits: uniform(), family: scanned };
      const breed = cfg.breed && pool.length > 2;
      if (cfg.mode === 'anchor') return { digits: mutate(breed && rand.chance(0.7) ? pick().digits : cfg.anchor), family: -1 };
      if (breed && rand.chance(cfg.target ? 0.9 : 0.6)) {
        const a = pick();
        return { digits: rand.chance(cfg.target ? 0.05 : 0.2) ? cross(a.digits, pick().digits) : sp.predictor === 'mosaic' && rand.chance(cfg.target ? 0.9 : 0.7) ? recolor(a.digits) : mutate(a.digits), family: a.family };
      }
      return { digits: fresh(), family: scanned };
    };
    /** Tournament of two. */
    const pick = () => { const a = pool[rand.below(pool.length)], b = pool[rand.below(pool.length)]; return a.score > b.score ? a : b; };

    /** Where the edges are, as a unit vector (see Metrics.score). */
    const sign = () => {
      let mean = 0, len = 0;
      for (const v of ws.edgeMap) mean += v / 64;
      for (let i = 0; i < 64; i++) { sig[i] = ws.edgeMap[i] - mean * 0.5; len += sig[i] * sig[i]; }
      len = Math.sqrt(len) || 1;
      for (let i = 0; i < 64; i++) sig[i] /= len;
    };
    /** @param {Float32Array} a */
    const likeness = (a) => { let d = 0; for (let i = 0; i < 64; i++) d += a[i] * sig[i]; return d; };

    function examine() {
      const { digits, family } = propose();
      // A mask turns the same sweep into "hold these pixels, derive their digits".
      if (cfg.mode === 'anchor' && cfg.mask) { px.set(cfg.held); Babel.sweep(sp, px, digits, cfg.mask); }
      else Babel.decode(sp, digits, px);
      const parts = Metrics.score(ws, px, cfg.target), score = Metrics.total(parts, cfg.weights, !!cfg.target);
      scanned++;
      if (score > best) best = score;
      const full = pool.length >= cfg.keep;
      if (score <= 0 || (full && score <= pool[pool.length - 1].score)) return;
      sign();
      // Keep the strip varied. Images with their edges in the same places compete for
      // one seat, and a family may hold two seats. Static has edges everywhere and blind
      // draws have no families, so uniform scans skip both rules.
      let twin = -1, near = cfg.mode === 'anchor' ? 0.995 : 0.95, kin = 0, lastKin = -1;
      if (cfg.mode !== 'uniform') for (let i = 0; i < pool.length; i++) {
        const d = likeness(pool[i].sig);
        if (d > near) { near = d; twin = i; }
        if (family >= 0 && pool[i].family === family) { kin++; lastKin = i; }
      }
      const out = twin >= 0 ? [twin] : [];
      if (kin >= 2 && !(twin >= 0 && pool[twin].family === family)) out.push(lastKin);
      if (!out.length && full) out.push(pool.length - 1);
      // A newcomer has to beat everyone it replaces.
      if (out.some((i) => pool[i].score >= score)) return;
      pool = pool.filter((_, i) => !out.includes(i));
      const hit = { id: ++serial, score, parts, digits, family, sig: sig.slice(), sent: false };
      let at = pool.findIndex((h) => h.score < score);
      if (at < 0) at = pool.length;
      pool.splice(at, 0, hit);
      dirty = true;
    }

    /** Work for about ms milliseconds, then report if it is time to. @param {number} ms */
    function slice(ms) {
      if (!running) return;
      const t0 = performance.now();
      let t = t0;
      while (t - t0 < ms) { for (let i = 0; i < 4; i++) examine(); t = performance.now(); }
      busy += t - t0;
      if (t - lastPost > 250) { lastPost = t; report(); }
    }

    function report() {
      /** @type {any[]} */
      const hits = [];
      if (dirty) for (const h of pool) {
        if (!h.sent) {
          // Exact figures are worked out once, when a hit is first shown.
          const image = Babel.decode(sp, h.digits);
          h.entropy = Metrics.entropy(sp, image).bits;
          h.coded = Squeeze.pack(sp, h.digits).bytes.length;
        }
        hits.push({ id: h.id, score: h.score, parts: h.parts, entropy: h.entropy, coded: h.coded, digits: h.sent ? null : h.digits });
        h.sent = true;
      }
      post({ type: 'report', run: cfg.run, scanned, busy, best, hits: dirty ? hits : null });
      dirty = false;
    }

    function stop() { if (running) { running = false; report(); } }
    /** Carry on with the same settings, pool and count. */
    function resume() { if (cfg && !running) { running = true; lastPost = performance.now(); } }

    return { start, stop, resume, slice, get running() { return running; } };
  }

  /** Worker side: run slices back to back, yielding between them so messages get through. */
  function serve() {
    const scope = /** @type {any} */ (globalThis);
    const hunter = create((msg) => scope.postMessage(msg));
    const channel = new MessageChannel();
    channel.port1.onmessage = () => { if (hunter.running) { hunter.slice(24); channel.port2.postMessage(0); } };
    scope.onmessage = (/** @type {MessageEvent} */ e) => {
      const idle = !hunter.running;
      if (e.data.type === 'start') hunter.start(e.data.config);
      if (e.data.type === 'resume') hunter.resume();
      if (e.data.type === 'stop') hunter.stop();
      if (idle && hunter.running) channel.port2.postMessage(0);
    };
    scope.postMessage({ type: 'ready' });
  }

  return { create, serve };
})();
