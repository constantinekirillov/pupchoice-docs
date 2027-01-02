/* =============================================================================
 * stage.js — THE PLATE
 *
 * Draws the image, the rulers and the overlays, and turns pointers into pixels.
 *
 * The rulers are the address layout made visible. A pixel belongs to the coarsest
 * scale that either of its coordinates allows, so each tick is as long as the scale
 * that its column or row can reach: x = 0 is the longest, x = N/2 next, and odd
 * columns, which only the finest scale can draw, are the shortest.
 * ========================================================================== */

const Stage = (() => {
  'use strict';
  const { $, el, ask, int } = UI, { D } = Desk, { floor, min, max, clz32, round, hypot } = Math;
  const RULER = 18, CORNER = ['top right', 'bottom left', 'bottom right'];
  const INK = { tick: '#8d8f92', mute: '#33383f', on: '#7cc0c4', amber: '#e2a650' };

  const view = $('view'), over = $('over'), stage = $('stage');
  const pen = /** @type {CanvasRenderingContext2D} */ (view.getContext('2d')), top = /** @type {CanvasRenderingContext2D} */ (over.getContext('2d'));
  const sheet = document.createElement('canvas'), sheetPen = /** @type {CanvasRenderingContext2D} */ (sheet.getContext('2d'));
  let pixels = sheetPen.createImageData(1, 1);

  const V = {
    side: 512, dpr: 1, zoom: 1, ox: 0, oy: 0, smooth: false, grid: false,
    sketch: false, tool: 'brush', size: 3, solid: true, autohold: true, ink: '#eeddcc', ground: '#112233',
    /** @type {{x: number, y: number}|null} pixel under the pointer */ at: null,
    /** @type {{x: number, y: number}|null} last pixel clicked */ pin: null,
  };

  /* --- size and zoom ------------------------------------------------------------ */

  function resize() {
    const box = stage.clientWidth, dpr = window.devicePixelRatio || 1, beside = getComputedStyle(stage).gridTemplateColumns.split(' ').length > 1;
    // Every image pixel must cover a whole number of screen pixels. Beside the bench the
    // plate also keeps one size for all four grids, so nothing jumps when you switch.
    const unit = (beside ? 128 : D.sp.size) / dpr;
    // In a short window the plate shrinks until the address heading is in view (256 px of page
    // around it), but not below 384 while the walk buttons still fit (204 px).
    const tall = max(256, innerHeight - 256, min(384, innerHeight - 204));
    const room = min(box - RULER - (beside ? 18 + 212 : 0), tall);
    const side = max(1, floor(room / unit)) * unit;
    if (side !== V.side || dpr !== V.dpr) {
      V.side = side; V.dpr = dpr;
      stage.style.setProperty('--side', `${side}px`);
    }
    ask('image', 'over');
  }

  /** Screen pixels per image pixel. */
  const cell = () => (V.side * V.zoom) / D.sp.size;
  /** Keep the window inside the image, on whole device pixels. */
  function clampView() {
    const N = D.sp.size, room = N - N / V.zoom, snap = cell() * V.dpr;
    V.ox = round(max(0, min(room, V.ox)) * snap) / snap;
    V.oy = round(max(0, min(room, V.oy)) * snap) / snap;
  }
  /** Zoom about a point given in image pixels. @param {number} zoom @param {number} [x] @param {number} [y] */
  function zoomTo(zoom, x = V.ox + D.sp.size / V.zoom / 2, y = V.oy + D.sp.size / V.zoom / 2) {
    const to = max(1, min(D.sp.size / 8, zoom)), f = V.zoom / to;
    V.ox = x - (x - V.ox) * f; V.oy = y - (y - V.oy) * f; V.zoom = to;
    clampView();
    $('zoomfit').textContent = `${V.zoom < 10 && V.zoom % 1 ? V.zoom.toFixed(1) : round(V.zoom)}×`;
    $('zoomin').disabled = V.zoom >= D.sp.size / 8; $('zoomout').disabled = V.zoom <= 1;
    cursor(); ask('image', 'over');
  }
  function cursor() {
    over.classList.toggle('pan', !V.sketch && V.zoom > 1);
    over.classList.toggle('still', !V.sketch && V.zoom === 1);      // lets a finger scroll the page past the plate
  }

  /* --- drawing ------------------------------------------------------------------- */

  function drawImage() {
    const N = D.sp.size, W = round(V.side * V.dpr), span = N / V.zoom;
    if (sheet.width !== N) { sheet.width = N; sheet.height = N; pixels = sheetPen.createImageData(N, N); }
    Studio.paint(D.sp, D.px, pixels.data);
    sheetPen.putImageData(pixels, 0, 0);
    if (view.width !== W) { view.width = W; view.height = W; }
    pen.imageSmoothingEnabled = V.smooth; pen.imageSmoothingQuality = 'high';
    pen.drawImage(sheet, V.ox, V.oy, span, span, 0, 0, W, W);
  }

  /** Which scale a column or row belongs to. @param {number} i */
  const reach = (i) => (i === 0 ? 0 : D.sp.n - (31 - clz32(i & -i)));

  function drawOver() {
    const N = D.sp.size, n = D.sp.n, W = round((V.side + RULER) * V.dpr), c = cell(), px = 1 / V.dpr;
    if (over.width !== W) { over.width = W; over.height = W; }
    top.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    top.clearRect(0, 0, V.side + RULER, V.side + RULER);
    /** @param {number} v image coordinate @param {number} o */
    const at = (v, o) => round((RULER + (v - o) * c) * V.dpr) / V.dpr;
    const p = V.at || V.pin;

    // Rulers.
    for (const down of [false, true]) {
      const o = down ? V.oy : V.ox;
      for (let i = Math.ceil(o - 0.5); i < min(N, o + N / V.zoom); i++) {
        const level = reach(i), len = 3 + ((n - level) * 12) / n, pos = at(i + 0.5, o) - px / 2, here = p && (down ? p.y : p.x) === i;
        if (pos < RULER) continue;
        top.fillStyle = here ? '#ffffff' : D.classic ? INK.mute : level > D.dials.ceiling ? INK.mute : D.dials.locks[level] ? INK.amber : level === D.level ? INK.on : INK.tick;
        if (down) top.fillRect(RULER - 2 - len, pos, len, max(px, here ? 2 : 1)); else top.fillRect(pos, RULER - 2 - len, max(px, here ? 2 : 1), len);
      }
    }

    top.save();
    top.beginPath(); top.rect(RULER, RULER, V.side, V.side); top.clip();
    if (V.grid) {
      // Cells of the selected scale, or the finest that is still readable.
      let h = N >> D.level;
      while (h * c < 4) h *= 2;
      for (const [tone, shift] of /** @type {[string, number][]} */ ([['rgba(0,0,0,.5)', 0], ['rgba(255,255,255,.38)', px]])) {
        top.fillStyle = tone;
        for (let v = h; v < N; v += h) { top.fillRect(at(v, V.ox) + shift, RULER, px, V.side); top.fillRect(RULER, at(v, V.oy) + shift, V.side, px); }
      }
    }
    if (V.sketch && D.mask) edge(D.mask, INK.amber, 2);
    if (p && V.sketch && ['brush', 'line', 'hold', 'release'].includes(V.tool) && !P) edge(Studio.stroke(N, p.x, p.y, p.x, p.y, V.size), '#ffffff', 1);
    else if (p && !V.sketch) {
      const { h } = Babel.locate(D.sp, p.x, p.y), s = min(N, 2 * h);
      if (s > 1 && !D.classic) frame(floor(p.x / s) * s, floor(p.y / s) * s, s, INK.on);
      frame(p.x, p.y, 1, '#ffffff');
    }
    top.restore();

    /** @param {number} x @param {number} y @param {number} s @param {string} tone */
    function frame(x, y, s, tone) {
      const l = at(x, V.ox), t = at(y, V.oy), r = at(x + s, V.ox), b = at(y + s, V.oy);
      top.lineWidth = 3; top.strokeStyle = 'rgba(0,0,0,.55)'; top.strokeRect(l, t, r - l, b - t);
      top.lineWidth = 1; top.strokeStyle = tone; top.strokeRect(l, t, r - l, b - t);
    }
    /** Outline a stencil. @param {Uint8Array} s @param {string} tone @param {number} width */
    function edge(s, tone, width) {
      top.beginPath();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (!s[y * N + x]) continue;
        const l = at(x, V.ox), t = at(y, V.oy), r = at(x + 1, V.ox), b = at(y + 1, V.oy);
        if (x === 0 || !s[y * N + x - 1]) { top.moveTo(l, t); top.lineTo(l, b); }
        if (x === N - 1 || !s[y * N + x + 1]) { top.moveTo(r, t); top.lineTo(r, b); }
        if (y === 0 || !s[(y - 1) * N + x]) { top.moveTo(l, t); top.lineTo(r, t); }
        if (y === N - 1 || !s[(y + 1) * N + x]) { top.moveTo(l, b); top.lineTo(r, b); }
      }
      top.lineWidth = width + 2; top.strokeStyle = 'rgba(0,0,0,.5)'; top.stroke();
      top.lineWidth = width; top.strokeStyle = tone; top.stroke();
    }
  }

  /** One pixel, explained: where it sits in the tree, the guess, the digits, and the characters that hold them. */
  function drawProbe() {
    const box = $('probe'), p = V.at || V.pin, { sp } = D;
    if (!p || p.x >= sp.size || p.y >= sp.size) {
      box.textContent = V.sketch ? 'Paint on the grid. The address follows every stroke.' : 'Pick a pixel to see which characters of the address put it there.';
      return;
    }
    const v = (p.y * sp.size + p.x) * 3, { level, node, child } = Babel.locate(sp, p.x, p.y), k = node * 3;
    /** @param {Uint8Array} a @param {number} i */
    const color = (a, i) => {
      const hex = Studio.hex(sp, a.subarray(i, i + 3)), text = sp.bits === 4 ? `#${hex[1]}${hex[3]}${hex[5]}` : hex;
      const dot = el('i'); dot.style.background = hex;
      return [dot, el('b', {}, text)];
    };
    const parts = [el('b', {}, `${p.x}, ${p.y}`)];
    if (D.classic) parts.push(el('span', {}, 'drawn ', ...color(D.px, v)), el('span', {}, `All ${int(sp.pixels * sp.chars)} characters decide this pixel`));
    else {
      const from = (node - Babel.levelStart(level)) * sp.chars + 1, text = Babel.toText(Babel.pack({ ...sp, bytes: (sp.bits * 6) / 8 }, Uint8Array.of(...D.digits.subarray(k, k + 3), 0, 0, 0))).slice(0, sp.chars);
      parts.push(
        el('span', {}, el('b', {}, `L${level}`), level ? ` ${CORNER[child]} of its block` : ' the root pixel'),
        el('span', {}, 'guess ', ...color(D.preds, k)),
        el('span', {}, 'digits ', el('b', {}, [...D.digits.subarray(k, k + 3)].join(' '))),
        el('span', {}, 'drawn ', ...color(D.px, v)),
        el('span', {}, 'text ', el('b', {}, text), ` at L${level} character${sp.chars > 1 ? 's' : ''} ${int(from)}–${int(from + sp.chars - 1)}`),
      );
    }
    box.replaceChildren(...parts);
  }

  /* --- painting ------------------------------------------------------------------- */

  /** @type {null | {tool: string, x0: number, y0: number, x: number, y: number, base: Uint8Array, baseMask: Uint8Array|null, px: Uint8Array, touched: Uint8Array}} The stroke in progress. */
  let P = null;
  const inkNow = () => Studio.unhex(D.sp, V.ink), groundNow = () => Studio.unhex(D.sp, V.ground);

  /** @param {number} x @param {number} y */
  function pick(x, y) {
    const v = (y * D.sp.size + x) * 3;
    setInk(Studio.hex(D.sp, D.px.subarray(v, v + 3)));
  }
  /** @param {string} ink @param {string} [ground] */
  function setInk(ink, ground = V.ground) {
    V.ink = ink; V.ground = ground;
    for (const id of ['ink', 'ink2']) $(id).value = ink;
    for (const id of ['ground', 'ground2']) $(id).value = ground;
  }

  /** @param {number} x @param {number} y */
  function beginPaint(x, y) {
    if (V.tool === 'pick') { pick(x, y); return; }
    Desk.remember();
    P = { tool: V.tool, x0: x, y0: y, x, y, base: D.px, baseMask: D.mask, px: D.px.slice(), touched: new Uint8Array(D.sp.pixels) };
    if (P.tool === 'fill') { P.touched = Studio.flood(D.sp, P.px, x, y); Studio.ink(P.px, P.touched, inkNow()); commit(); } else movePaint(x, y);
  }
  /** @param {number} x @param {number} y */
  function movePaint(x, y) {
    if (!P) return;
    const N = D.sp.size;
    switch (P.tool) {
      case 'brush': case 'hold': case 'release': {
        Studio.stroke(N, P.x, P.y, x, y, V.size, P.touched);
        if (P.tool === 'brush') Studio.ink(P.px, P.touched, inkNow());
        break;
      }
      case 'line': P.touched = Studio.stroke(N, P.x0, P.y0, x, y, V.size); break;
      case 'box': case 'oval': P.touched = Studio.shape(N, P.tool, P.x0, P.y0, x, y, V.solid, V.size); break;
      case 'ramp': P.px = P.base.slice(); Studio.ramp(D.sp, P.px, [P.x0, P.y0], [x, y], inkNow(), groundNow(), P.baseMask); break;
      default: return;
    }
    if (['line', 'box', 'oval'].includes(P.tool)) { P.px = P.base.slice(); Studio.ink(P.px, P.touched, inkNow()); }
    P.x = x; P.y = y;
    commit();
  }
  /** What the stroke holds: painted shapes if asked, never a ramp (it is meant as a ground), always the hold brush. */
  function commit() {
    if (!P) return;
    const { tool, touched, baseMask } = P;
    let mask = baseMask;
    if (tool === 'release') { if (baseMask) mask = baseMask.map((v, i) => (touched[i] ? 0 : v)); }
    else if (tool === 'hold' || (V.autohold && tool !== 'ramp')) mask = baseMask ? touched.map((v, i) => v | baseMask[i]) : touched.slice();
    Desk.repaint(P.px, mask);
  }
  function endPaint() { if (P) { P = null; ask('over', 'tree', 'save'); } }

  /* --- pointers ------------------------------------------------------------------- */

  /** @param {PointerEvent|WheelEvent} e image coordinates, with fractions */
  function spot(e) {
    const r = over.getBoundingClientRect(), c = cell();
    return { x: (e.clientX - r.left - RULER) / c + V.ox, y: (e.clientY - r.top - RULER) / c + V.oy };
  }
  /** @param {{x: number, y: number}} s */
  const pixelAt = (s) => ({ x: floor(s.x), y: floor(s.y) });
  /** @param {{x: number, y: number}} p */
  const onGrid = (p) => p.x >= 0 && p.y >= 0 && p.x < D.sp.size && p.y < D.sp.size;

  /** @type {Map<number, PointerEvent>} */
  const fingers = new Map();
  /** @type {null | {x: number, y: number, ox: number, oy: number}} */ let pan = null;
  /** @type {null | {gap: number, zoom: number}} */ let pinch = null;
  let spaceDown = false;
  const spread = () => { const [a, b] = [...fingers.values()]; return hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; };

  over.addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => {
    fingers.set(e.pointerId, e);
    if (fingers.size === 2) { endPaint(); pan = null; pinch = { gap: spread(), zoom: V.zoom }; return; }
    const s = spot(e), p = pixelAt(s);
    if (e.button === 1 || spaceDown || (!V.sketch && V.zoom > 1 && e.button === 0)) {
      pan = { x: e.clientX, y: e.clientY, ox: V.ox, oy: V.oy };
      over.setPointerCapture(e.pointerId); over.classList.add('panning'); e.preventDefault();
    }
    if (e.button !== 0 || !onGrid(p)) return;
    V.at = V.pin = p;
    if (V.sketch && !pan) { over.setPointerCapture(e.pointerId); beginPaint(p.x, p.y); }
    ask('over');
  });
  over.addEventListener('pointermove', (/** @type {PointerEvent} */ e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()].map(spot);
      zoomTo((pinch.zoom * spread()) / pinch.gap, (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    if (pan) { V.ox = pan.ox - (e.clientX - pan.x) / cell(); V.oy = pan.oy - (e.clientY - pan.y) / cell(); clampView(); ask('image', 'over'); return; }
    const p = pixelAt(spot(e));
    if (P) { V.at = onGrid(p) ? p : V.at; if (p.x !== P.x || p.y !== P.y) movePaint(p.x, p.y); ask('over'); return; }
    if (V.sketch && V.tool === 'pick' && e.buttons === 1 && onGrid(p)) pick(p.x, p.y);
    const now = onGrid(p) ? p : null;
    if (now?.x !== V.at?.x || now?.y !== V.at?.y) { V.at = now; ask('over'); }
  });
  /** @param {PointerEvent} e */
  const lift = (e) => {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    pan = null; over.classList.remove('panning');
    endPaint();
    if (e.pointerType !== 'mouse') V.at = null;
    ask('over');
  };
  over.addEventListener('pointerup', lift);
  over.addEventListener('pointercancel', lift);
  over.addEventListener('pointerleave', () => { if (!P && !pan) { V.at = null; ask('over'); } });
  over.addEventListener('dblclick', (/** @type {any} */ e) => { if (!V.sketch) { const s = spot(e); zoomTo(V.zoom > 1 ? 1 : 4, s.x, s.y); } });
  // Plain scrolling stays with the page. Ctrl or Command with the wheel (also a trackpad pinch) zooms.
  over.addEventListener('wheel', (/** @type {WheelEvent} */ e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const s = spot(e);
    zoomTo(V.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0035)), s.x, s.y);
  }, { passive: false });
  over.addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
    const move = /** @type {Record<string, [number, number]>} */ ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] })[e.key], from = V.pin || { x: 0, y: 0 }, N = D.sp.size;
    if (move) {
      const by = e.shiftKey ? 8 : 1;
      V.pin = { x: max(0, min(N - 1, from.x + move[0] * by)), y: max(0, min(N - 1, from.y + move[1] * by)) }; V.at = null;
      const span = N / V.zoom;
      if (V.pin.x < V.ox || V.pin.x >= V.ox + span) V.ox = V.pin.x - span / 2;
      if (V.pin.y < V.oy || V.pin.y >= V.oy + span) V.oy = V.pin.y - span / 2;
      clampView(); ask('image', 'over'); e.preventDefault();
    } else if ((e.key === 'Enter' || e.key === ' ') && V.sketch) { beginPaint(from.x, from.y); endPaint(); e.preventDefault(); }
    else if (e.key === ' ') { spaceDown = true; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false; });

  /* --- export --------------------------------------------------------------------- */

  /** The image at a whole-number enlargement, so the file leads back to the same address. @param {number} scale @returns {Promise<Blob>} */
  function png(scale) {
    drawImage();
    const c = el('canvas', { width: D.sp.size * scale, height: D.sp.size * scale }), ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, c.width, c.height);
    return new Promise((done, fail) => c.toBlob((/** @type {Blob|null} */ b) => (b ? done(b) : fail(new Error('The browser could not write a PNG'))), 'image/png'));
  }

  return { V, resize, zoomTo, drawImage, drawOver, drawProbe, setInk, inkNow, groundNow, cursor, png, get painting() { return P !== null; } };
})();
