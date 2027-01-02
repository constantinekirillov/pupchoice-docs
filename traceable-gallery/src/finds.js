/* =============================================================================
 * finds.js — PICTURES COMING IN
 *
 * The signal hunter and its filmstrip, images and words brought from outside, and
 * the Atlas. All of them end the same way: an address is opened on the desk.
 * ========================================================================== */

const Finds = (() => {
  'use strict';
  const { $, el, int, power, ten, oneIn, times, ask, radios, slide, thumb, say, dialog, copy, saveFile } = UI, { D } = Desk;
  const { log2, max, min, round } = Math;
  /** Open an address and stop any drift. @param {any} sp @param {Uint8Array} digits @param {boolean} [classic] */
  function show(sp, digits, classic) { Panels.setDrift(false); Desk.open(sp, digits, classic); }

  /* --- signal hunter ---------------------------------------------------------------- */

  let mode = 'strata';
  /** @param {string} label @param {string} hint */
  const option = (label, hint) => { const f = document.createDocumentFragment(); f.append(label, el('small', {}, hint)); return f; };
  const modes = radios('huntmode', [
    { value: 'strata', body: option('Low-entropy strata', 'Addresses your dials allow, and some nearby') },
    { value: 'uniform', body: option('The whole archive', 'Blind, uniform draws: what browsing the original is like') },
    { value: 'anchor', body: option('Around this image', 'Small changes to the image on screen, held pixels kept') },
  ], (v) => { mode = v; H.first = false; restart(); ask('save'); });

  const SIGNALS = /** @type {const} */ ([
    ['smooth', 'Smoothness', 'Neighboring pixels have similar brightness'],
    ['edges', 'Edge coherence', 'Edges that continue instead of scattering'],
    ['symmetry', 'Symmetry', 'Mirror, half-turn, diagonal or ring symmetry'],
    ['harmony', 'Color harmony', 'Few colors, or hues that belong together'],
    ['target', 'Target match', 'The same silhouette as your target'],
  ]);
  /** @type {Record<string, number>} */ const weights = { smooth: 1, edges: 1, symmetry: 1, harmony: 1, target: 1 };
  /** @type {Record<string, any>} */ const sliders = {};
  $('weights').append(...SIGNALS.map(([k, label, tip]) => {
    sliders[k] = el('input', { type: 'range', id: `w-${k}`, min: 0, max: 100, oninput: (/** @type {any} */ e) => { weights[k] = +e.target.value / 100; H.first = false; drawWeights(); restart(); ask('save'); } });
    return el('div', { class: 'dial', title: tip }, el('label', { for: `w-${k}` }, label), sliders[k], el('output', { id: `w-${k}-v` }));
  }));
  function drawWeights() {
    for (const [k] of SIGNALS) { slide(sliders[k], round(weights[k] * 100)); $(`w-${k}-v`).textContent = String(round(weights[k] * 100)); }
    sliders.target.disabled = !target; if (!target) $('w-target-v').textContent = '–';
    modes.set(mode);
    $('targetnote').textContent = target ? `Target: ${target.name}` : 'No target shape set';
    $('targetclear').hidden = !target; $('targetpic').hidden = !target;
    if (target) thumb($('targetpic'), target.sp, target.px);
  }

  /* The engine: a Web Worker made from this page's own script text. If workers are
   * blocked, the same Scanner object runs here in 7 ms slices, and the page says so. */
  /** @type {null | {where: string, start: (c: any) => void, stop: () => void, resume: () => void}} */ let engine = null;
  /** @type {null | (() => void)} */ let waiting = null;
  function makeEngine() {
    const local = Scanner.create(onReport);
    const loop = () => { if (!local.running) return; if (!document.hidden) local.slice(7); setTimeout(loop, 9); };
    const fallback = { where: 'on the page itself', start: (/** @type {any} */ c) => { const idle = !local.running; local.start(c); if (idle) loop(); }, stop: () => local.stop(), resume: () => { if (!local.running) { local.resume(); loop(); } } };
    /** @param {any} e */
    const use = (e) => { if (engine) return; engine = e; if (waiting) { const go = waiting; waiting = null; go(); } };
    try {
      const code = ['core', 'walk', 'coder', 'metrics', 'scanner'].map((name) => {
        const s = document.querySelector(`script[data-part="${name}"]`);
        if (!s || !s.textContent) throw new Error('script text is not available');
        return s.textContent;
      });
      const url = URL.createObjectURL(new Blob([code.join('\n'), '\nScanner.serve();'], { type: 'text/javascript' })), worker = new Worker(url);
      worker.onmessage = (e) => {
        if (e.data.type !== 'ready') { onReport(e.data); return; }
        URL.revokeObjectURL(url);
        use({ where: 'in a Web Worker', start: (/** @type {any} */ config) => worker.postMessage({ type: 'start', config }), stop: () => worker.postMessage({ type: 'stop' }), resume: () => worker.postMessage({ type: 'resume' }) });
      };
      worker.onerror = (e) => { e.preventDefault(); use(fallback); };
      setTimeout(use, 3000, fallback);
    } catch { use(fallback); }
  }

  const H = {
    on: false, run: 0, scanned: 0, rate: 0, best: 0, bits: 0,
    /** @type {[number, number][]} wall-clock readings of the last two seconds */ clock: [],
    /** @type {any[]} */ list: [], /** @type {Map<number, any>} */ known: new Map(), /** @type {any} */ sp: D.sp,
    /** set when the page paused the hunt by itself */ paused: '',
    /** the dials it was started with */ dials: '', /** the settings have changed since */ stale: true,
    /** this is the short look the page takes by itself */ first: false,
  };
  const dialsNow = () => JSON.stringify([D.sp.size, D.sp.bits, D.sp.predictor, mode === 'uniform' ? 0 : [D.dials.ceiling, D.dials.budgets, D.dials.locks, D.dials.density, D.dials.freedom, D.dials.motifs]]);
  /** Look again from scratch, with the settings of this moment. */
  function start() {
    if (!engine) { waiting = start; H.on = true; ask('hunt'); return; }
    const { sp } = D;
    H.on = true; H.paused = ''; H.stale = false; H.dials = dialsNow(); H.run++; H.scanned = 0; H.best = 0; H.bits = sp.totalBits; H.sp = sp; H.clock = [[performance.now(), 0]]; H.known = new Map();
    engine.start({
      size: sp.size, bits: sp.bits, predictor: sp.predictor, mode, dials: { ceiling: D.dials.ceiling, budgets: D.dials.budgets.slice(), locks: D.dials.locks.slice(), density: D.dials.density, freedom: D.dials.freedom, motifs: D.dials.motifs },
      anchor: D.digits, mask: mode === 'anchor' ? D.mask : null, held: mode === 'anchor' && D.mask ? D.px : null,
      target: target ? silhouetteFor(sp) : null, weights: { ...weights }, breed: $('breed').checked, keep: 18, run: H.run,
    });
    ask('hunt');
  }
  /** @param {string} [why] */
  function stop(why = '') { if (!H.on) return; H.on = false; H.paused = why; waiting = null; if (engine) engine.stop(); ask('hunt'); }
  /** Carry on with the same pool if nothing has changed; an image hunt always starts from the image on screen. */
  function resume() {
    if (!engine || H.stale || !H.scanned || mode === 'anchor') { start(); return; }
    H.on = true; H.paused = ''; H.clock = [[performance.now(), H.scanned]];
    engine.resume(); ask('hunt');
  }
  /** A few seconds at the start, so there is something to choose from. It ends by itself unless someone takes over. */
  function firstLook() {
    start(); H.first = true;
    setTimeout(() => { if (H.first) stop('Paused'); H.first = false; }, 5000);
  }
  let again = 0;
  /** New settings take effect at once, without a restart for every slider step. */
  function restart() { H.stale = true; if (!H.on) { ask('hunt'); return; } clearTimeout(again); again = window.setTimeout(() => { if (H.on) start(); }, 250); }
  /** Called after any change to the dials or the archive. */
  function sync() { if (H.scanned && !H.stale && H.dials !== dialsNow()) restart(); }

  /** @param {any} m */
  function onReport(m) {
    if (m.type !== 'report' || m.run !== H.run) return;
    const now = performance.now();
    H.scanned = m.scanned; H.best = m.best;
    H.clock.push([now, m.scanned]);
    while (H.clock.length > 2 && now - H.clock[0][0] > 2000) H.clock.shift();
    const [t0, n0] = H.clock[0];
    if (H.on && now - t0 > 200) H.rate = ((m.scanned - n0) * 1000) / (now - t0);       // images per second of real time, pauses included
    if (m.hits) {
      H.list = m.hits.map((/** @type {any} */ h) => {
        const had = H.known.get(h.id), hit = had || { ...h, key: `${m.run}.${h.id}`, sp: H.sp };
        if (!had) H.known.set(h.id, hit);
        return hit;
      });
      ask('film');
    }
    ask('hunt');
  }

  function drawHunt() {
    $('hunt').textContent = H.on ? 'Stop hunting' : H.scanned && !H.stale && mode !== 'anchor' ? 'Keep hunting' : 'Start hunting';
    $('huntnew').hidden = H.on || !H.scanned || H.stale || mode === 'anchor';
    $('huntdot').hidden = !H.on;
    $('h-rate').textContent = H.on ? (H.rate ? `${int(H.rate)} images/s` : 'starting') : H.scanned ? `${H.paused || 'Stopped'}, was ${int(H.rate)}/s` : 'Not running';
    $('h-rate').title = engine ? `Runs ${engine.where}` : '';
    $('h-count').textContent = `${int(H.scanned)}${H.scanned && engine ? `, ${engine.where}` : ''}`;
    $('h-share').replaceChildren(H.scanned ? oneIn(H.bits - log2(H.scanned)) : '0');
    const years = H.bits - log2(max(1, H.rate) * 31557600);
    $('h-time').replaceChildren(H.rate ? el('span', {}, years > 20 ? power(10, Babel.tenPower(years).exponent) : ten(max(0, years)), ' years') : '–');
    ask('film');
  }

  /* --- filmstrip --------------------------------------------------------------------- */

  /** @type {Map<string, any>} */
  const cards = new Map();
  let browsing = false;                                     // hold the strip still while someone is choosing from it
  /** @param {number} v */
  const unit = (v) => (v >= 0.995 ? '1.0' : v.toFixed(2).slice(1));
  /** @param {any} h */
  function makeCard(h) {
    const coherence = (h.parts.smooth + h.parts.edges) / 2, ratio = h.sp.bytes / max(1, h.coded);
    const line = `Score ${h.score.toFixed(2)}. Entropy ${h.entropy.toFixed(2)} bits per pixel, symmetry ${h.parts.symmetry.toFixed(2)}, coherence ${coherence.toFixed(2)}, compresses ${times(ratio)}`;
    return el('button', { title: line, 'aria-label': line, onclick: () => { show(h.sp, h.digits, D.classic); } },
      thumb(el('canvas'), h.sp, Babel.decode(h.sp, h.digits)), el('strong', {}, h.score.toFixed(2)),
      el('div', {}, el('span', {}, `E ${h.entropy.toFixed(1)}`), el('span', {}, `S ${unit(h.parts.symmetry)}`)),
      el('div', {}, el('span', {}, `C ${unit(coherence)}`), el('span', {}, `R ${ratio < 9.95 ? ratio.toFixed(1) : ratio < 999.5 ? round(ratio) : `${(ratio / 1000).toFixed(1)}k`}`)));
  }
  function drawFilm() {
    const box = $('film');
    if (!browsing) {
      const keep = new Set(H.list.map((h) => h.key));
      for (const [k, card] of cards) if (!keep.has(k)) { card.remove(); cards.delete(k); }
      H.list.forEach((h, i) => {
        let card = cards.get(h.key);
        if (!card) { card = makeCard(h); card.hit = h; cards.set(h.key, card); }
        if (box.children[i] !== card) box.insertBefore(card, box.children[i] || null);
      });
    }
    for (const card of cards.values()) {
      const { digits, sp } = card.hit;
      let same = sp === D.sp;
      for (let i = 0; i < digits.length && same; i++) same = digits[i] === D.digits[i];
      card.setAttribute('aria-current', String(same));
    }
    $('filmcount').textContent = H.list.length ? String(H.list.length) : '';
    box.dataset.empty = H.on ? 'Looking for the first signals.' : 'Nothing yet. Start the signal hunter.';
  }
  const film = $('film');
  film.addEventListener('pointerenter', () => { browsing = true; });
  film.addEventListener('pointerleave', () => { browsing = false; ask('film'); });
  film.addEventListener('focusin', (/** @type {FocusEvent} */ e) => { if (/** @type {Element} */ (e.target).matches(':focus-visible')) browsing = true; });
  film.addEventListener('focusout', (/** @type {FocusEvent} */ e) => { if (!film.contains(/** @type {Node} */ (e.relatedTarget))) { browsing = false; ask('film'); } });

  /* --- target shape -------------------------------------------------------------------- */

  /** @type {null | {name: string, sp: any, px: Uint8Array}} */ let target = null;
  /** @param {any} sp */
  function silhouetteFor(sp) {
    if (!target) return null;
    let px = target.px;
    if (target.sp !== sp) {
      const N = target.sp.size, rgba = new Uint8ClampedArray(N * N * 4);
      Studio.paint(target.sp, px, rgba);
      px = Studio.toShades(sp, Studio.fit(rgba, N, N, sp.size, 'stretch'));
    }
    const ws = Metrics.workspace(sp);
    Metrics.luma(ws, px);
    return Metrics.silhouette(ws, new Float32Array(1024)).slice();
  }
  /** The weights before lookalikes put the target first. @type {null | Record<string, number>} */ let usual = null;
  /** @param {string} name */
  function aim(name) {
    target = { name, sp: D.sp, px: D.px };
    if (weights.target < 0.5) weights.target = 1;
    drawWeights(); restart();
  }
  function hunt() { H.first = false; if (H.on) stop(); else resume(); }

  $('hunt').onclick = hunt; $('huntnew').onclick = start;
  $('breed').onchange = () => { restart(); ask('save'); };
  $('targetset').onclick = () => aim('image on screen');
  $('targetclear').onclick = () => { target = null; if (usual) { Object.assign(weights, usual); usual = null; } drawWeights(); restart(); ask('save'); };

  /* --- upload --------------------------------------------------------------------------- */

  /** @type {'crop'|'fit'|'stretch'} */ let how = 'crop';
  const fit = radios('fit', [{ value: 'crop', label: 'Crop', title: 'Fill the grid with the middle of the picture' }, { value: 'fit', label: 'Fit', title: 'Show all of it, with bars' }, { value: 'stretch', label: 'Stretch', title: 'Pull it to a square' }], (v) => {
    how = /** @type {any} */ (v);
    if (D.upload) bring({ ...D.upload, how });
    ask('save');
  });
  /** Pixels of an image file, no larger than 2048 on a side. @param {Blob} file */
  async function readImage(file) {
    /** @type {any} */ let source, w = 0, h = 0;
    try { source = await createImageBitmap(file); w = source.width; h = source.height; } catch {
      source = new Image(); source.src = URL.createObjectURL(file);        // SVG, mostly
      try { await source.decode(); } catch { throw new Error('This file could not be read as an image'); } finally { URL.revokeObjectURL(source.src); }
      w = source.naturalWidth || 512; h = source.naturalHeight || 512;
    }
    const k = min(1, 2048 / max(w, h)), c = el('canvas', { width: max(1, round(w * k)), height: max(1, round(h * k)) }), ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, c.width, c.height);
    if (source.close) source.close();
    return { rgba: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, full: `${int(w)}×${int(h)}` };
  }
  /** @param {File|Blob} file */
  async function upload(file) {
    try {
      const { full, ...picture } = await readImage(file);
      bring({ ...picture, how, name: `${'name' in file && file.name ? file.name : 'Pasted image'}, ${full}`, stamp: 0 });
      seed.set('upload'); pickSeed('upload');
    } catch (e) { say(/** @type {Error} */ (e).message); }
  }
  /** @param {Upload} up */
  function bring(up) {
    Panels.setDrift(false); Desk.remember(); Desk.usePicture(up);
    const c = $('origin'), k = 128 / max(up.w, up.h);
    c.width = max(1, round(up.w * k)); c.height = max(1, round(up.h * k));
    const full = el('canvas', { width: up.w, height: up.h });
    full.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(up.rgba), up.w, up.h), 0, 0);
    c.getContext('2d').drawImage(full, 0, 0, c.width, c.height);
    $('uploaded').hidden = false; $('lookalikes').hidden = false;
    drawUpload();
  }
  /** What became of the picture, for as long as it is the one on screen. */
  function drawUpload() {
    const up = D.upload, { sp, px } = D;
    if (!up || up.stamp !== D.stamp) return;
    const t0 = performance.now();
    Babel.encode(sp, px); Babel.classicEncode(sp, px);
    const ms = performance.now() - t0, r = Proof.roundTrip(sp, px);
    $('uploadnote').textContent = `${up.name}, drawn at ${sp.size}×${sp.size} with ${sp.bits} bits. Both addresses found in ${ms.toFixed(1)} ms. Opened again, they give this image with ${int(r.structured + r.classic + r.text + r.compressed)} pixel errors.`;
  }
  $('file').onchange = (/** @type {any} */ e) => { const f = e.target.files[0]; e.target.value = ''; if (f) upload(f); };
  $('lookalikes').onclick = () => {
    if (D.upload && D.upload.stamp !== D.stamp) bring(D.upload);
    // Shape first. The other signals still count, so the matches stay worth looking at.
    H.first = false; usual = usual || { ...weights };
    Object.assign(weights, { smooth: 0.2, edges: 0.2, symmetry: 0.2, harmony: 0.2, target: 1 });
    mode = 'strata';
    aim(D.upload ? D.upload.name.split(',')[0] : 'image on screen');
    start(); ask('save');
    $('p-film').open = true; $('p-film').scrollIntoView({ block: 'nearest' });
  };

  /* --- words ------------------------------------------------------------------------------ */

  const seed = radios('seedkind', [{ value: 'upload', label: 'Image' }, { value: 'text', label: 'Text' }], pickSeed);
  /** @param {string} kind */
  function pickSeed(kind) { $('seed-upload').hidden = kind !== 'upload'; $('seed-text').hidden = kind !== 'text'; }
  let face = 'pixel';
  /** The last stamp: what was asked for, and the image it made. */ const stamped = { as: '', at: -1 };
  const asked = () => JSON.stringify([$('words').value.trim(), face, $('clearground').checked, $('holdglyph').checked, Stage.V.ink, Stage.V.ground, D.sp.size, D.sp.bits, D.sp.predictor]);
  const faces = radios('face', [{ value: 'pixel', label: 'Pixel', title: 'A 5×7 dot-matrix face, sharp on small grids' }, { value: 'system', label: 'System', title: 'Your device’s font, for any script or symbol' }], (v) => { face = v; });

  /** Text in the device's own font as a stencil: drawn at 8× and thresholded at half coverage. @param {string} text @param {number} N */
  function typeset(text, N) {
    const S = N * 8, c = el('canvas', { width: S, height: S }), ctx = c.getContext('2d', { willReadFrequently: true }), words = /** @type {string[]} */ (text.split(/\s+/));
    const font = (/** @type {number} */ px) => `600 ${px}px system-ui, sans-serif`;
    let best = { size: 0, lines: [text], boxes: /** @type {TextMetrics[]} */ ([]) };
    for (let n = 1; n <= min(words.length, 5); n++) {
      const want = Math.ceil(text.length / n), lines = /** @type {string[]} */ ([]);
      for (const w of words) { const tail = lines[lines.length - 1]; if (tail !== undefined && (tail.length + 1 + w.length <= want || lines.length >= n)) lines[lines.length - 1] = `${tail} ${w}`; else lines.push(w); }
      ctx.font = font(100);
      const boxes = lines.map((l) => ctx.measureText(l)), wide = max(...boxes.map((b) => b.actualBoundingBoxLeft + b.actualBoundingBoxRight)), tall = boxes[0].actualBoundingBoxAscent + 105 * (lines.length - 1) + boxes[lines.length - 1].actualBoundingBoxDescent;
      const size = min((S * 92) / wide, (S * 92) / tall);
      if (size > best.size) best = { size, lines, boxes };
    }
    const k = best.size / 100, { lines, boxes } = best;
    ctx.font = font(best.size); ctx.fillStyle = '#fff';
    const tall = (boxes[0].actualBoundingBoxAscent + 105 * (lines.length - 1) + boxes[lines.length - 1].actualBoundingBoxDescent) * k;
    lines.forEach((l, i) => { const b = boxes[i], wide = (b.actualBoundingBoxLeft + b.actualBoundingBoxRight) * k; ctx.fillText(l, (S - wide) / 2 + b.actualBoundingBoxLeft * k, (S - tall) / 2 + (boxes[0].actualBoundingBoxAscent + 105 * i) * k); });
    const a = ctx.getImageData(0, 0, S, S).data, out = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let sum = 0;
      for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) sum += a[((y * 8 + v) * S + x * 8 + u) * 4 + 3];
      out[y * N + x] = sum >= 32 * 255 ? 1 : 0;
    }
    return out;
  }
  function stamp() {
    const text = $('words').value.trim().replace(/\s+/g, ' '), N = D.sp.size;
    if (!text) { say('Type a word or a symbol first.'); $('words').focus(); return false; }
    const dots = face === 'pixel' && Glyphs.covers(text) && Glyphs.layout(text, N).scale > 0, letters = dots ? Glyphs.stencil(text, N) : typeset(text, N);
    if (face === 'pixel' && !dots) say(Glyphs.covers(text) ? `The pixel letters do not fit ${N} pixels, so your device’s font was used.` : 'The pixel face lacks these characters, so your device’s font was used.');
    Panels.setDrift(false); Desk.remember();
    const clear = $('clearground').checked, px = D.px.slice();
    if (clear) Studio.ink(px, D.sp.all, Stage.groundNow());
    Studio.ink(px, letters, Stage.inkNow());
    Desk.repaint(px, $('holdglyph').checked ? letters : clear ? null : D.mask);
    stamped.as = asked(); stamped.at = D.stamp;
    return true;
  }
  $('stamp').onclick = stamp;
  $('words').onkeydown = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter') { e.preventDefault(); stamp(); } };
  $('outward').onclick = () => {
    if (Panels.drifting) { Panels.setDrift(false); return; }
    // Go on from where the last walk from this stamp ended. Anything else starts at the word.
    if (stamped.as === asked() && Panels.drifted(stamped.at)) stamped.at = D.stamp;
    else if ((stamped.as !== asked() || stamped.at !== D.stamp) && $('words').value.trim() && !stamp()) return;
    if (D.classic) Desk.setClassic(false);
    Panels.setDrift(true);
  };

  /* --- atlas -------------------------------------------------------------------------------- */

  /** @type {Entry[]} */ let atlas = [];
  /** @returns {Entry[]} */
  function loadAtlas() {
    const raw = Store.read(Store.ATLAS);
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e.address === 'string') : [];
  }
  /** @param {Entry[]} next */
  function keepAtlas(next) {
    atlas = next;
    const trouble = Store.write(Store.ATLAS, atlas);
    $('atlasnote').textContent = trouble; $('atlasnote').className = trouble ? 'note bad' : 'note';
    drawAtlas();
    return !trouble;
  }
  /** @type {[HTMLCanvasElement, Entry][]} Thumbnails are decoded from their addresses, a few per frame. */
  let queue = [];
  function drawThumbs() {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 6) {
      const [canvas, e] = /** @type {[HTMLCanvasElement, Entry]} */ (queue.shift());
      if (!canvas.isConnected) continue;
      try { const got = Store.open(e); thumb(canvas, got.sp, Babel.decode(got.sp, got.digits)); } catch (err) { canvas.title = `This address is damaged: ${/** @type {Error} */ (err).message}`; }
    }
    if (queue.length) ask('thumbs');
  }
  /** @param {Entry} e */
  function openEntry(e) { try { const got = Store.open(e); show(got.sp, got.digits, got.classic); } catch (err) { say(/** @type {Error} */ (err).message); } }
  function drawAtlas() {
    const words = /** @type {string[]} */ ($('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean));
    const list = atlas.filter((e) => { const text = `${e.title} ${e.notes} ${e.resolution} ${e.colorDepth} ${e.predictor} ${e.topology}`.toLowerCase(); return words.every((w) => text.includes(w)); });
    queue = [];
    const box = $('atlas');
    box.replaceChildren(...list.map((e) => {
      const canvas = el('canvas');
      queue.push([canvas, e]);
      const when = new Date(e.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
      return el('article', { 'aria-label': e.title },
        el('button', { 'aria-label': `Open ${e.title}`, onclick: () => openEntry(e) }, canvas),
        el('h3', {}, e.title), e.notes ? el('p', {}, e.notes) : null,
        el('p', {}, `${e.resolution.replace('x', '×')}, ${e.colorDepth}, ${e.predictor}, ${e.topology}. ${when}`),
        el('div', { class: 'row' },
          el('button', { class: 'small', onclick: () => copy(e.address, 'Address') }, 'Copy address'),
          el('button', { class: 'small', onclick: () => edit(e) }, 'Edit'),
          el('button', { class: 'small', onclick: () => {
            const before = atlas;
            keepAtlas(atlas.filter((x) => x.id !== e.id));
            say(`Removed “${e.title}”.`, { label: 'Undo', run: () => keepAtlas(before) });
          } }, 'Remove')));
    }));
    box.dataset.empty = atlas.length ? 'Nothing matches.' : 'Saved images appear here, kept in this browser.';
    $('atlascount').textContent = atlas.length ? String(atlas.length) : '';
    $('export').disabled = !atlas.length;
    ask('thumbs');
  }
  /** Save what is on screen. */
  async function save() {
    Panels.setDrift(false);
    const { sp, digits, classic } = D, parts = Babel.segments(sp, digits);
    $('save-h').textContent = 'Save to Atlas'; $('save-go').textContent = 'Save';
    $('save-title').value = `${sp.predictor[0].toUpperCase()}${sp.predictor.slice(1)} ${(parts[0] + parts[1]).slice(0, 7)}`; $('save-notes').value = '';
    $('save-what').textContent = `${sp.size}×${sp.size}, ${sp.bits}-bit, ${classic ? 'classic' : 'structured'} address. The address is stored, not the picture.`;
    const answer = dialog('d-save');
    $('save-title').select();
    if (await answer !== 'go') return;
    const e = Store.entry(sp, digits, classic, $('save-title').value.trim() || 'Untitled', $('save-notes').value.trim());
    if (keepAtlas([e, ...atlas])) say(`Saved “${e.title}”.`); else say('Saved for now only. See the note under the Atlas.');
  }
  /** @param {Entry} e */
  async function edit(e) {
    $('save-h').textContent = 'Edit entry'; $('save-go').textContent = 'Save changes';
    $('save-title').value = e.title; $('save-notes').value = e.notes; $('save-what').textContent = `Saved ${new Date(e.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. The address cannot change.`;
    if (await dialog('d-save') !== 'go') return;
    keepAtlas(atlas.map((x) => (x.id === e.id ? { ...x, title: $('save-title').value.trim() || 'Untitled', notes: $('save-notes').value.trim() } : x)));
  }
  /** @param {File} file */
  async function bringAtlas(file) {
    try {
      const { added, same, bad, reason } = Store.fromJson(await file.text(), atlas);
      if (added.length) keepAtlas([...added, ...atlas]);
      say([`${int(added.length)} added`, same ? `${int(same)} already here` : '', bad ? `${int(bad)} damaged (${reason})` : ''].filter(Boolean).join(', '));
    } catch (e) { say(/** @type {Error} */ (e).message); }
  }
  $('save').onclick = save;
  $('search').oninput = drawAtlas;
  $('export').onclick = () => {
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    saveFile(`traceable-gallery-atlas-${day}.json`, new Blob([Store.toJson(atlas)], { type: 'application/json' }));
  };
  $('import').onchange = (/** @type {any} */ e) => { const f = e.target.files[0]; e.target.value = ''; if (f) bringAtlas(f); };
  addEventListener('storage', (e) => { if (e.key === Store.ATLAS) { atlas = loadAtlas(); drawAtlas(); } });

  function begin() { makeEngine(); atlas = loadAtlas(); seed.set('upload'); fit.set(how); faces.set(face); drawWeights(); drawAtlas(); }

  return {
    begin, firstLook, stop, resume, hunt, sync, drawHunt, drawFilm, drawThumbs, drawUpload, upload, bringAtlas, save,
    get hunting() { return H.on; }, get hits() { return H.list; }, get where() { return engine ? engine.where : ''; },
    get choices() { return { mode, weights: { ...weights }, breed: $('breed').checked, how, face }; },
    /** @param {any} c */
    set choices(c) {
      if (['strata', 'uniform', 'anchor'].includes(c.mode)) mode = c.mode;
      for (const k in weights) if (c.weights && c.weights[k] >= 0 && c.weights[k] <= 1) weights[k] = c.weights[k];
      if (typeof c.breed === 'boolean') $('breed').checked = c.breed;
      if (['crop', 'fit', 'stretch'].includes(c.how)) how = c.how;
      if (c.face === 'pixel' || c.face === 'system') face = c.face;
    },
  };
})();
