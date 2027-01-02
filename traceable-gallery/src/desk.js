/* =============================================================================
 * desk.js — WHAT IS ON SCREEN
 *
 * One image, its address, the dials, the pixels held still, and the history. It
 * knows nothing about the page. Every control changes the image through the
 * functions here, and they keep three promises:
 *
 *   1. D.px is always Babel.decode(D.digits). Nothing is shown that the address
 *      does not say.
 *   2. Held pixels never change unless the user paints them.
 *   3. Image arrays are replaced, never edited, so history can keep them.
 * ========================================================================== */

/**
 * @typedef {object} Upload  The last picture brought in, kept so a new grid size can sample it afresh.
 * @property {Uint8ClampedArray} rgba @property {number} w @property {number} h
 * @property {'crop'|'fit'|'stretch'} how @property {string} name
 * @property {number} stamp  D.stamp when it was last placed; equal = still on screen untouched
 */

const Desk = (() => {
  'use strict';
  const { min, max, round, clz32 } = Math;

  /* --- dials ----------------------------------------------------------------- */

  /** Budgets as shares of the largest digit, for L0 to L7. */
  const PRESETS = {
    Calm:     { budgets: [1, 1, 0.6, 0.27, 0, 0, 0, 0], density: 0.5, freedom: 0.15, motifs: 0 },
    Balanced: { budgets: [1, 1, 1, 1, 0.5, 0, 0, 0], density: 0.5, freedom: 0.25, motifs: 0 },
    Woven:    { budgets: [1, 1, 1, 1, 1, 0.4, 0.2, 0], density: 0.7, freedom: 0.2, motifs: 2 },
    Detailed: { budgets: [1, 1, 1, 1, 0.6, 0.4, 0.2, 0.1], density: 0.45, freedom: 0.25, motifs: 0 },
    Chaos:    { budgets: [1, 1, 1, 1, 1, 1, 1, 1], density: 1, freedom: 1, motifs: 0 },
  };
  /** @param {keyof typeof PRESETS} name @param {number} C */
  const preset = (name, C) => ({ ...PRESETS[name], budgets: PRESETS[name].budgets.map((f) => round(f * (C - 1))) });

  const first = Babel.space(64, 4, 'mosaic'), empty = new Uint8Array(first.values);
  const D = {
    sp: first,
    /** @type {Uint8Array} the address on screen */ digits: empty,
    /** @type {Uint8Array} the picture */ px: empty,
    /** @type {Uint8Array} the prediction behind every digit */ preds: empty,
    /** @type {{from: number, tail: Uint8Array}|null} finer digits set aside by the ceiling */ hidden: null,
    /** which world the address bar and the walk buttons use */ classic: false,
    /** @type {Uint8Array|null} pixels held still, 1 per held pixel */ mask: null, held: 0,
    /** @type {Uint8Array|null} the same, per node */ stuck: null,
    /** the scale that −1 and +1 turn */ level: 3,
    /** @type {Dials} */ dials: { ceiling: 6, locks: Array(8).fill(false), ...preset('Balanced', 16) },
    /** @type {Upload|null} */ upload: null,
    /** goes up with every new image */ stamp: 0,
  };
  /** @type {(what: 'image'|'dials'|'space'|'mask') => void} */
  let tell = () => {};

  /* --- small helpers --------------------------------------------------------- */

  /** Level of a node: levels start at nodes 0, 1, 4, 16, 64 … @param {number} node */
  const levelOf = (node) => (node === 0 ? 0 : ((31 - clz32(node)) >> 1) + 1);
  /** Finest level in use, not counting the digits of held pixels. @param {Uint8Array} digits @param {Uint8Array|null} stuck */
  function topLevel(digits, stuck) {
    let i = digits.length - 1;
    while (i > 0 && (digits[i] === 0 || (stuck && stuck[(i / 3) | 0]))) i--;
    return levelOf((i / 3) | 0);
  }

  /** @type {Map<number, Uint16Array>} Pixel → node, worked out once per grid size. */
  const nodeMaps = new Map();
  /** @param {any} sp */
  function nodesOf(sp) {
    let map = nodeMaps.get(sp.size);
    if (!map) {
      map = new Uint16Array(sp.pixels);
      for (let y = 0, i = 0; y < sp.size; y++) for (let x = 0; x < sp.size; x++, i++) map[i] = Babel.locate(sp, x, y).node;
      nodeMaps.set(sp.size, map);
    }
    return map;
  }

  /** @param {Uint8Array|null} mask */
  function setHeld(mask) {
    const held = mask ? mask.reduce((a, v) => a + v, 0) : 0;
    D.held = held; D.mask = held ? mask : null; D.stuck = null;
    if (D.mask) {
      const map = nodesOf(D.sp), stuck = new Uint8Array(D.sp.pixels);
      for (let i = 0; i < stuck.length; i++) stuck[map[i]] = D.mask[i];
      D.stuck = stuck;
    }
  }

  const randomBytes = () => {
    const a = new Uint8Array(D.sp.bytes);
    for (let i = 0; i < a.length; i += 65536) crypto.getRandomValues(a.subarray(i, i + 65536));
    return a;
  };

  /* --- putting an image on the desk ------------------------------------------ */

  /**
   * The picture behind a digit array when the ceiling and the held pixels have had
   * their say. Held pixels keep their colors and get whatever digits say so.
   * @param {Uint8Array} digits @param {number} [ceiling]
   */
  function settle(digits, ceiling = D.dials.ceiling) {
    const { sp, mask } = D, out = Babel.truncate(sp, digits, ceiling);
    const px = mask ? D.px.slice() : new Uint8Array(sp.values), preds = new Uint8Array(sp.values);
    Babel.sweep(sp, px, out, mask, preds);
    return { digits: out, px, preds };
  }

  /** Address → screen. @param {Uint8Array} digits */
  function place(digits) { Object.assign(D, settle(digits)); D.stamp++; tell('image'); }

  /** Picture → screen: read its address off the bijection. The ceiling rises if the picture needs it. @param {Uint8Array} px */
  function adopt(px) {
    const { sp } = D, digits = new Uint8Array(sp.values), preds = new Uint8Array(sp.values);
    Babel.sweep(sp, px, digits, sp.all, preds);
    Object.assign(D, { px, digits, preds, hidden: null });
    const top = topLevel(digits, null);
    if (top > D.dials.ceiling) { D.dials.ceiling = top; tell('dials'); }
    D.stamp++; tell('image');
  }

  /** The current address with the digits set aside by the ceiling put back. */
  function whole() {
    const out = D.digits.slice();
    if (D.hidden) out.set(D.hidden.tail, D.hidden.from);
    return out;
  }

  /** Open an address from anywhere: a hit, the Atlas, a link. Holds stay if the new image keeps them. @param {any} sp @param {Uint8Array} digits @param {boolean} [classic] */
  function open(sp, digits, classic = D.classic) {
    remember();
    const px = Babel.decode(sp, digits), moved = sp !== D.sp;
    let keep = !!D.mask && sp.size === D.sp.size && sp.bits === D.sp.bits;
    if (keep && D.mask) for (let i = 0; i < sp.pixels && keep; i++) if (D.mask[i]) for (let c = 0; c < 3; c++) if (px[3 * i + c] !== D.px[3 * i + c]) keep = false;
    enter(sp);
    if (!keep) setHeld(null);
    D.classic = classic;
    adopt(px);
    if (moved) tell('space');
    tell('mask'); tell('dials');
  }

  /** Change archive without touching the image arrays. @param {any} sp */
  function enter(sp) {
    const from = D.sp;
    if (sp === from) return;
    if (sp.bits !== from.bits) D.dials.budgets = D.dials.budgets.map((b) => (sp.bits === 8 ? b * 17 : b ? max(1, round(b / 17)) : 0));
    D.dials.ceiling = D.dials.ceiling >= from.n ? sp.n : min(D.dials.ceiling, sp.n);
    D.level = min(D.level, sp.n);
    if (sp.size !== from.size) setHeld(null);
    D.sp = sp;
  }

  /** Take up dials saved earlier. Anything out of range is ignored. @param {any} saved */
  function restore(saved) {
    const { size, bits, predictor, dials, level } = saved;
    if (!Babel.SIZES.includes(size) || !Babel.DEPTHS.includes(bits) || !Babel.PREDICTORS.includes(predictor) || !dials) return;
    const sp = Babel.space(size, bits, predictor), to = D.dials;
    /** @param {any} v @param {number} lo @param {number} hi */
    const within = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
    D.sp = sp; D.digits = new Uint8Array(sp.values); D.preds = D.digits; D.px = Babel.decode(sp, D.digits); D.hidden = null; setHeld(null);
    to.budgets = preset('Balanced', sp.C).budgets;
    if (Array.isArray(dials.budgets) && dials.budgets.length === 8 && dials.budgets.every((/** @type {any} */ b) => Number.isInteger(b) && within(b, 0, sp.C - 1))) to.budgets = dials.budgets.slice();
    if (Array.isArray(dials.locks) && dials.locks.length === 8) to.locks = dials.locks.map(Boolean);
    to.ceiling = Number.isInteger(dials.ceiling) && within(dials.ceiling, 0, sp.n) ? dials.ceiling : sp.n;
    for (const k of /** @type {const} */ (['density', 'freedom'])) if (within(dials[k], 0, 1)) to[k] = dials[k];
    if (Number.isInteger(dials.motifs) && within(dials.motifs, 0, 8)) to.motifs = dials.motifs;
    if (Number.isInteger(level) && within(level, 0, sp.n)) D.level = level;
  }

  /**
   * Another size, depth or predictor.
   *   size       the coarse scales of the address carry over; new fine ones are zero
   *   depth      the picture carries over, each shade to its nearest neighbor
   *   predictor  keeps the address (new picture) or the picture (new address)
   * An upload that is still untouched is sampled afresh from the original file.
   * @param {number} size @param {number} bits @param {any} predictor @param {'address'|'picture'} keep
   */
  function setSpace(size, bits, predictor, keep) {
    const from = D.sp, to = Babel.space(size, bits, predictor);
    if (to === from) return;
    remember();
    const resample = D.upload && D.upload.stamp === D.stamp && (size !== from.size || bits !== from.bits);
    const all = whole(), px = D.px;
    enter(to);
    D.hidden = null;
    if (resample) usePicture(/** @type {Upload} */ (D.upload));
    else if (bits !== from.bits) {
      const shades = px.map(bits === 8 ? (v) => v * 17 : (v) => round(v / 17));
      if (size === from.size) adopt(shades);
      else { const d = new Uint8Array(to.values); d.set(Babel.encode(Babel.space(from.size, bits, predictor), shades).subarray(0, d.length)); place(d); }
    } else if (size === from.size && keep === 'picture') adopt(px);
    else {
      const d = new Uint8Array(to.values);
      d.set(all.subarray(0, d.length));
      const a = Babel.levelStart(D.dials.ceiling + 1) * 3;
      if (D.dials.ceiling < to.n && d.subarray(a).some((v) => v > 0)) D.hidden = { from: a, tail: d.slice(a) };
      place(d);
    }
    tell('space'); tell('mask'); tell('dials');
  }

  /** Put an uploaded picture on the grid. @param {Upload} up */
  function usePicture(up) {
    D.upload = up; setHeld(null);
    adopt(Studio.toShades(D.sp, Studio.fit(up.rgba, up.w, up.h, D.sp.size, up.how)));
    up.stamp = D.stamp;
    tell('mask');
  }

  /* --- history --------------------------------------------------------------- */

  const snap = () => ({ sp: D.sp, digits: D.digits, px: D.px, hidden: D.hidden, classic: D.classic, mask: D.mask, ceiling: D.dials.ceiling, budgets: D.dials.budgets });
  /** @type {ReturnType<typeof snap>[]} */ let past = [];
  /** @type {ReturnType<typeof snap>[]} */ let future = [];
  let lastTag = '', lastAt = 0;
  /** Call before a change. Changes with the same tag in quick succession (a slider, say) undo as one. @param {string} [tag] */
  function remember(tag = '') {
    const now = performance.now();
    if (tag && tag === lastTag && now - lastAt < 900) { lastAt = now; return; }
    lastTag = tag; lastAt = now; future = [];
    past.push(snap());
    if (past.length > 80) past.shift();
  }
  /** @param {ReturnType<typeof snap>[]} from @param {ReturnType<typeof snap>[]} to */
  function travel(from, to) {
    const s = from.pop();
    if (!s) return false;
    to.push(snap());
    lastTag = '';
    const moved = s.sp !== D.sp;
    D.sp = s.sp; setHeld(s.mask);
    const preds = new Uint8Array(s.sp.values);
    Babel.sweep(s.sp, s.px.slice(), s.digits.slice(), null, preds);
    Object.assign(D, { digits: s.digits, px: s.px, preds, hidden: s.hidden, classic: s.classic });
    D.dials.ceiling = s.ceiling; D.dials.budgets = s.budgets; D.level = min(D.level, s.sp.n);
    D.stamp++;
    if (moved) tell('space');
    tell('image'); tell('mask'); tell('dials');
    return true;
  }
  const undo = () => travel(past, future), redo = () => travel(future, past);
  /** Start the history here. */
  function forget() { past = []; future = []; lastTag = ''; }

  /* --- walking ---------------------------------------------------------------
   * Each returns false when nothing could move, so the page can say why.
   * ------------------------------------------------------------------------- */

  /** The classic address of the image on screen. Worked out when asked for, once per image. */
  let classicFor = -1, classicNow = empty;
  function classicBytes() {
    if (classicFor !== D.stamp) { classicNow = Babel.classicEncode(D.sp, D.px); classicFor = D.stamp; }
    return classicNow;
  }
  /** @param {Uint8Array} bytes */
  function showClassic(bytes) {
    if (D.mask) { setHeld(null); tell('mask'); }          // a classic step moves every pixel, so nothing can be held
    adopt(Babel.classicDecode(D.sp, bytes));
    return true;
  }

  /** Can a walk change anything? It needs an open scale with a pixel that is not held. */
  const canMove = () => Walk.openLevels(D.sp, D.dials).some((l) => !D.stuck || D.stuck.subarray(Babel.levelStart(l), Babel.levelStart(l) + Babel.levelNodes(l)).includes(0));

  /** Address ± 1: on one scale, or of the whole number in Classic. @param {number} dir @param {boolean} [quiet] do not add to the history */
  function step(dir, quiet = false) {
    if (D.classic) { if (!quiet) remember('step'); return showClassic(Babel.addOne(classicBytes(), dir)); }
    const l = D.level;
    if (l > D.dials.ceiling || D.dials.locks[l] || !D.dials.budgets[l]) return false;
    const out = Walk.step(D.sp, D.digits, l, dir, D.dials.budgets[l], D.stuck);
    if (!Babel.countDiff(out, D.digits)) return false;
    if (!quiet) remember('step');
    place(out);
    return true;
  }

  /** A small random change; in Classic, one flipped bit of the address. @param {number} [rate] @param {boolean} [quiet] do not add to the history */
  function nudge(rate = 0.04, quiet = false) {
    const rand = Walk.freshRng();
    if (D.classic) {
      const b = classicBytes().slice();
      b[rand.below(b.length)] ^= 1 << rand.below(8);
      if (!quiet) remember('nudge');
      return showClassic(b);
    }
    if (!canMove()) return false;
    for (let t = 0; t < (quiet ? 1 : 24); t++) {
      const next = settle(Walk.nudge(D.sp, D.digits, D.preds, D.dials, rand, rate));
      if (!Babel.countDiff(next.px, D.px)) continue;
      if (!quiet) remember('nudge');
      Object.assign(D, next); D.stamp++; tell('image');
      return true;
    }
    return quiet;
  }

  /** A random address inside the stratum; with a level, only that scale is redrawn. In Classic, any address at all. @param {number} [level] */
  function jump(level) {
    if (D.classic) { remember(); return showClassic(randomBytes()); }
    if (level !== undefined && (level > D.dials.ceiling || D.dials.locks[level])) return false;
    const rand = Walk.freshRng();
    for (let t = 0; t < 8; t++) {                         // a small or nearly held grid can draw the same picture again
      let out = D.digits.slice();
      if (level === undefined) out = Walk.jump(D.sp, D.digits, D.dials, rand);
      else Walk.redraw(D.sp, out, level, D.dials.budgets[level], Walk.shareAt(D.dials, level), D.dials, rand);
      const next = settle(out);
      if (!Babel.countDiff(next.px, D.px)) continue;
      remember(); if (level === undefined) D.hidden = null;
      Object.assign(D, next); D.stamp++; tell('image');
      return true;
    }
    return false;
  }

  /* --- the tree -------------------------------------------------------------- */

  /** Where "auto" branches: one scale finer than the finest in use. */
  const nextLevel = () => min(D.sp.n, topLevel(D.digits, D.stuck) + 1);

  /** Child j of the image on screen. Same image, scale, page and dials: same child. @param {number} level @param {number} page @param {number} j @param {number} total */
  function child(level, page, j, total) {
    const budgets = D.dials.budgets.slice();
    budgets[level] = budgets[level] || max(1, round((D.sp.C - 1) / 3));       // a closed scale still needs something to branch with
    return settle(Walk.child(D.sp, D.digits, level, { ...D.dials, budgets }, page, j, total), max(level, D.dials.ceiling));
  }
  /** In Classic: the address j+1 places further on. @param {number} j */
  function classicNeighbor(j) {
    let b = classicBytes();
    for (let t = 0; t <= j; t++) b = Babel.addOne(b, 1);
    const px = Babel.classicDecode(D.sp, b);
    return { digits: Babel.encode(D.sp, px), px };
  }
  /** Step into a child. @param {{digits: Uint8Array, px: Uint8Array}} kid */
  function descend(kid) {
    remember();
    if (D.classic && D.mask) { setHeld(null); tell('mask'); }
    D.hidden = null;
    const top = topLevel(kid.digits, D.stuck);
    if (top > D.dials.ceiling) { D.dials.ceiling = top; tell('dials'); }
    place(kid.digits);
  }
  /** Back out: the parent is the same address with its finest used scale set to zero. */
  function ascend() {
    const top = topLevel(D.digits, D.stuck);
    if (top === 0 || D.classic) return false;
    remember(); D.hidden = null;
    place(Babel.truncate(D.sp, D.digits, top - 1));
    return true;
  }

  /* --- controls that are not walks ------------------------------------------- */

  /** @param {number} ceiling */
  function setCeiling(ceiling) {
    if (ceiling === D.dials.ceiling) return;
    remember('ceiling');
    const all = whole(), from = Babel.levelStart(ceiling + 1) * 3;
    D.dials.ceiling = ceiling;
    D.hidden = ceiling < D.sp.n && all.subarray(from).some((v) => v > 0) ? { from, tail: all.slice(from) } : null;
    place(all); tell('dials');
  }
  /** @param {keyof typeof PRESETS} name */
  function usePreset(name) { remember(); Object.assign(D.dials, preset(name, D.sp.C)); tell('dials'); }
  /** @returns {string} the preset that matches the dials, or '' */
  const presetNow = () => Object.keys(PRESETS).find((k) => {
    const p = preset(/** @type {any} */ (k), D.sp.C), d = D.dials;
    return p.density === d.density && p.freedom === d.freedom && p.motifs === d.motifs && p.budgets.every((b, l) => l > D.sp.n || b === d.budgets[l]);
  }) || '';

  /** Same image, other world. @param {boolean} on */
  function setClassic(on) {
    if (on === D.classic) return;
    remember(); D.classic = on; tell('dials'); tell('image');
  }
  /** Same address text, other world: the characters stay and the image changes. */
  function swapWorlds() {
    remember();
    const { sp } = D;
    if (D.mask) { setHeld(null); tell('mask'); }
    if (!D.classic) { D.classic = true; adopt(Babel.classicDecode(sp, Babel.pack(sp, D.digits))); }
    else { const d = Babel.unpack(sp, classicBytes()); D.classic = false; adopt(Babel.decode(sp, d)); }
    tell('dials');
  }

  /** @param {Uint8Array|null} mask */
  function hold(mask) { remember('hold'); setHeld(mask); tell('mask'); }
  /** Paint: a new picture, and what is held from now on. History is the caller's job, once per stroke. @param {Uint8Array} px @param {Uint8Array|null} mask */
  function repaint(px, mask) { setHeld(mask); adopt(px); tell('mask'); }

  return {
    D, PRESETS, topLevel, whole,
    open, restore, setSpace, usePicture, remember, undo, redo, forget,
    get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; },
    classicBytes, step, nudge, jump, nextLevel, child, classicNeighbor, descend, ascend,
    setCeiling, usePreset, presetNow, setClassic, swapWorlds, hold, repaint,
    /** @param {(what: 'image'|'dials'|'space'|'mask') => void} f */
    listen(f) { tell = f; },
  };
})();
