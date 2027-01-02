/* =============================================================================
 * walk.js — HOW WE MOVE
 *
 * Every function here takes an address and returns another address. None of them
 * touches a pixel: the picture is always computed afterwards by Babel.decode().
 * Random numbers only choose where to look next. They never decide what is there.
 * ========================================================================== */

/**
 * @typedef {object} Rand
 * @property {() => number} next            a 32-bit unsigned integer
 * @property {(n: number) => number} below  an integer in 0..n-1
 * @property {(p: number) => boolean} chance
 *
 * @typedef {object} Dials  Where a walk may go.
 * @property {number} ceiling     levels below this stay at zero
 * @property {number[]} budgets   per level: the largest digit a walk may write
 * @property {boolean[]} locks    per level: true = the walk leaves it alone
 * @property {number} density     0..1, share of nodes that leave their prediction
 * @property {number} freedom     0..1, chance that R, G and B deviate independently
 * @property {number} motifs      0 = every block drawn freely, else distinct motifs per level
 */

const Walk = (() => {
  'use strict';
  const { imul, floor, log2, max, min } = Math;

  /** Seeded 32-bit integer generator (sfc32). The same seeds give the same walk. @param {...number} seeds @returns {Rand} */
  function rng(...seeds) {
    let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = 1;
    const next = () => {
      const t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
      return t >>> 0;
    };
    for (const s of seeds) { a ^= s; b = imul(b ^ s, 0x85ebca77); for (let i = 0; i < 8; i++) next(); }
    return {
      next,
      below: (n) => floor((next() * n) / 4294967296),
      chance: (p) => next() < p * 4294967296,
    };
  }

  /** A generator nobody can predict, for the "surprise me" buttons. */
  const freshRng = () => rng(...crypto.getRandomValues(new Uint32Array(4)));

  /** Finer levels deviate more sparsely: density^((level-1)/2). @param {Dials} dials @param {number} level */
  const shareAt = (dials, level) => (level <= 1 ? 1 : Math.pow(dials.density, (level - 1) / 2));

  /** Levels a walk may write. @param {Space} sp @param {Dials} dials */
  function openLevels(sp, dials) {
    const out = [];
    for (let l = 0; l <= min(sp.n, dials.ceiling); l++) if (!dials.locks[l] && dials.budgets[l] > 0) out.push(l);
    return out;
  }

  /**
   * Redraw one level. Each chosen node gets digits drawn from 0..budget; the
   * others are zeroed, or kept when keep is true.
   * @param {any} sp @param {Uint8Array} digits  changed in place
   * @param {number} level @param {number} budget @param {number} share
   * @param {Dials} dials @param {Rand} rand @param {boolean} [keep]
   */
  function redraw(sp, digits, level, budget, share, dials, rand, keep = false) {
    const ch = sp.ch, first = Babel.levelStart(level), count = Babel.levelNodes(level), top = budget + 1;
    /** @param {number} at */
    const node = (at) => {
      if (level > 0 && share < 1 && !rand.chance(share)) { if (!keep) digits.fill(0, at, at + ch); return; }
      const tied = rand.below(top);
      const free = level <= 1 || dials.freedom >= 1 || rand.chance(dials.freedom);
      for (let c = 0; c < ch; c++) digits[at + c] = free ? rand.below(top) : tied;
    };
    if (level === 0 || !dials.motifs || dials.motifs >= count / 3) {
      for (let i = 0; i < count; i++) node((first + i) * ch);
      return;
    }
    // Motifs: draw a few blocks (three nodes each), then stamp them over the level.
    for (let i = 0; i < 3 * dials.motifs; i++) node((first + i) * ch);
    const src = digits.slice(first * ch, (first + 3 * dials.motifs) * ch), step = 3 * ch;
    for (let b = dials.motifs; b < count / 3; b++) {
      const m = rand.below(dials.motifs) * step;
      digits.set(src.subarray(m, m + step), first * ch + b * step);
    }
  }

  /** Random address inside the current stratum: open levels redrawn, locked ones kept. @param {any} sp @param {Uint8Array} digits @param {Dials} dials @param {Rand} rand */
  function jump(sp, digits, dials, rand) {
    const out = Babel.truncate(sp, digits, dials.ceiling);
    for (let l = 0; l <= min(sp.n, dials.ceiling); l++) if (!dials.locks[l]) redraw(sp, out, l, dials.budgets[l], shareAt(dials, l), dials, rand);
    return out;
  }

  /**
   * A small random step. It moves pixel VALUES by one shade and reads the new digit
   * off the bijection, because neighboring digits alternate sides (+1, -1, +2 …)
   * and stepping them directly would flicker. Sparse walks are pulled back towards
   * their predictions so that drifting does not slowly fill every node.
   * @param {any} sp @param {Uint8Array} digits @param {Uint8Array} preds  from Babel.sweep
   * @param {Dials} dials @param {Rand} rand @param {number} rate  share of nodes moved
   */
  function nudge(sp, digits, preds, dials, rand, rate) {
    const out = digits.slice(), { ch, C } = sp;
    for (const level of openLevels(sp, dials)) {
      const first = Babel.levelStart(level), count = Babel.levelNodes(level), budget = min(dials.budgets[level], C - 1);
      const want = count * rate, picks = floor(want) + (rand.chance(want % 1) ? 1 : 0), pull = (1 - shareAt(dials, level)) * 0.6;
      for (let i = 0; i < picks; i++) {
        const at = (first + rand.below(count)) * ch, together = level > 1 && !rand.chance(dials.freedom);
        const only = rand.below(ch), home = rand.chance(pull);
        let dir = rand.chance(0.5) ? 1 : -1;
        for (let c = 0; c < ch; c++) {
          if (!together && c !== only) continue;
          const k = at + c, pred = preds[k], value = Babel.valueOf(out[k], pred, C);
          if (home) { if (value === pred) continue; dir = value < pred ? 1 : -1; }
          const moved = value + dir;
          if (moved < 0 || moved >= C) continue;
          const digit = Babel.digitOf(moved, pred, C);
          if (digit <= budget || digit < out[k]) out[k] = digit;
        }
      }
    }
    return out;
  }

  /**
   * ±1 on one level, read as an odometer: the last digit turns fastest and carries
   * to the left. With budget b the wheels run 0..b. A digit above the budget (from
   * an upload, say) is a jammed wheel, and so is the digit of a held pixel. Jammed
   * wheels are skipped, so +1 then -1 always returns to the same address.
   * @param {any} sp @param {Uint8Array} digits @param {number} level @param {number} dir @param {number} budget
   * @param {Uint8Array|null} [stuck]  per node: non-zero means its pixel is held
   */
  function step(sp, digits, level, dir, budget, stuck = null) {
    const out = digits.slice(), first = Babel.levelStart(level) * sp.ch;
    for (let i = first + Babel.levelNodes(level) * sp.ch - 1; i >= first; i--) {
      if (out[i] > budget || (stuck && stuck[(i / sp.ch) | 0])) continue;
      const v = out[i] + dir;
      if (v >= 0 && v <= budget) { out[i] = v; break; }
      out[i] = v < 0 ? budget : 0;                       // carry on to the next wheel
    }
    return out;
  }

  /**
   * Child number j of an image, branched at one level. The same parent, level, page
   * and j always give the same address. Children run from subtle to bold.
   * @param {any} sp @param {Uint8Array} digits @param {number} level @param {Dials} dials
   * @param {number} page @param {number} j @param {number} total
   */
  function child(sp, digits, level, dials, page, j, total) {
    const out = digits.slice(), boldness = (j + 1) / total, rand = rng(0xbabe1, level, page, j);
    const budget = max(1, Math.round(max(1, dials.budgets[level]) * (0.35 + 0.65 * boldness)));
    const share = min(1, shareAt(dials, level) * (0.3 + 1.1 * boldness));
    redraw(sp, out, level, budget, share, dials, rand, true);
    return out;
  }

  /** log2 of how many addresses the current ceiling, budgets, locks and motifs allow. @param {any} sp @param {Dials} dials */
  function stratumBits(sp, dials) {
    let bits = 0;
    for (const l of openLevels(sp, dials)) {
      const nodes = Babel.levelNodes(l), blocks = nodes / 3, per = log2(dials.budgets[l] + 1) * sp.ch;
      bits += l === 0 || !dials.motifs || dials.motifs >= blocks ? nodes * per : 3 * dials.motifs * per + blocks * log2(dials.motifs);
    }
    return bits;
  }

  return { rng, freshRng, shareAt, openLevels, redraw, jump, nudge, step, child, stratumBits };
})();
