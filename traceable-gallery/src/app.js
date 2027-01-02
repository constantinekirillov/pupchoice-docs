/* =============================================================================
 * app.js — WIRING AND START-UP
 * ========================================================================== */

const App = (() => {
  'use strict';
  const { $, el, int, job, ask, radios, slide, say, dialog, copy, saveFile } = UI, { D } = Desk, { V } = Stage;

  /* --- what gets redrawn when --------------------------------------------------- */

  job('image', Stage.drawImage);
  job('over', () => { Stage.drawOver(); Stage.drawProbe(); });
  job('archive', Panels.drawArchive);
  job('dials', () => { Panels.drawDials(); Finds.sync(); });
  job('use', Panels.drawUse, 120);
  job('address', Panels.drawAddress, 90);
  job('facts', Panels.drawFacts, 240);
  job('hunt', Finds.drawHunt);
  job('film', Finds.drawFilm);
  job('swatches', drawSwatches, 0, true);
  job('previews', Panels.drawPreviews, 0, true);
  job('tree', Panels.drawTree, 0, true);
  job('trip', Panels.drawTrip, 0, true);
  job('thumbs', Finds.drawThumbs);
  job('upload', Finds.drawUpload, 0, true);
  job('save', saveSession, 400, true);
  UI.whenMoving(() => Panels.drifting || Stage.painting);

  const ALL = ['image', 'over', 'archive', 'dials', 'use', 'address', 'facts', 'film', 'swatches', 'previews', 'tree', 'trip', 'upload', 'save'];
  Desk.listen((what) => {
    if (what === 'image') {
      ask('image', 'over', 'use', 'address', 'facts', 'swatches', 'previews', 'tree', 'trip', 'save');
      if (!Panels.drifting) ask('dials', 'film');
    } else if (what === 'space') { Panels.buildLevels(); sizes(); Stage.zoomTo(1); Stage.resize(); ask(...ALL); }
    else if (what === 'dials') ask('dials', 'archive', 'over', 'address', 'tree', 'save');
    else ask('over', 'dials', 'tree', 'save');
  });

  /* --- above and beside the plate ------------------------------------------------ */

  const sampling = radios('sampling', [{ value: 'sharp', label: 'Sharp', title: 'Nearest neighbor: every pixel is a square' }, { value: 'smooth', label: 'Smooth', title: 'Interpolated on screen only. The image does not change' }], (v) => { V.smooth = v === 'smooth'; ask('image', 'save'); });
  /** @param {boolean} [on] */
  function grid(on = !V.grid) { V.grid = on; $('grid').setAttribute('aria-pressed', String(on)); ask('over', 'save'); }
  $('grid').onclick = () => grid();
  $('zoomin').onclick = () => Stage.zoomTo(V.zoom * 2); $('zoomout').onclick = () => Stage.zoomTo(V.zoom / 2); $('zoomfit').onclick = () => Stage.zoomTo(1);

  /** PNG sizes: whole-number enlargements only, up to 4096 pixels. */
  function sizes() {
    const N = D.sp.size;
    $('pngscale').replaceChildren(...[1, 4, 8, 16, 32].filter((k) => N * k <= 4096).map((k) => el('option', { value: k }, `${int(N * k)} px`)));
    $('pngscale').value = String([8, 16, 32].find((k) => N * k >= 1024) || 8);
  }
  $('png').onclick = async () => {
    const name = Babel.segments(D.sp, D.digits).join('').replace(/[-_]/g, '').slice(0, 8);
    try { await saveFile(`babel-${D.sp.size}x${D.sp.size}-${D.sp.bits}bit-${name}.png`, await Stage.png(+$('pngscale').value)); } catch (e) { say(/** @type {Error} */ (e).message); }
  };

  /** @param {boolean} on */
  function sketch(on) {
    V.sketch = on;
    for (const [id, mine] of /** @type {[string, boolean][]} */ ([['tree', !on], ['sketch', on]])) {
      $(id).hidden = !mine; const tab = $(`tab-${id}`); tab.setAttribute('aria-selected', String(mine)); tab.tabIndex = mine ? 0 : -1;
    }
    Stage.cursor(); ask('over', 'swatches');
  }
  $('tab-tree').onclick = () => sketch(false);
  $('tab-sketch').onclick = () => { if (Panels.drifting) Panels.setDrift(false); sketch(true); };
  for (const id of ['tab-tree', 'tab-sketch']) $(id).onkeydown = (/** @type {KeyboardEvent} */ e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const other = id === 'tab-tree' ? 'tab-sketch' : 'tab-tree';
    $(other).click(); $(other).focus();
  };

  const tools = radios('tools', [
    { value: 'brush', label: 'Brush' }, { value: 'line', label: 'Line' }, { value: 'box', label: 'Box' },
    { value: 'oval', label: 'Oval' }, { value: 'fill', label: 'Fill', title: 'Recolor one connected area' }, { value: 'ramp', label: 'Ramp', title: 'Drag to draw a gradient over everything that is not held' },
    { value: 'pick', label: 'Pick', title: 'Take a color from the image' }, { value: 'hold', label: 'Hold', title: 'Hold pixels still without repainting them', class: 'amber' }, { value: 'release', label: 'Release', title: 'Let held pixels move again', class: 'amber' },
  ], (v) => { V.tool = v; ask('over', 'save'); });
  for (const id of ['ink', 'ink2']) $(id).oninput = (/** @type {any} */ e) => { Stage.setInk(e.target.value); ask('save'); };
  for (const id of ['ground', 'ground2']) $(id).oninput = (/** @type {any} */ e) => { Stage.setInk(V.ink, e.target.value); ask('save'); };
  $('swapink').onclick = () => { Stage.setInk(V.ground, V.ink); ask('save'); };
  function drawSwatches() {
    if (!V.sketch) return;
    $('swatches').replaceChildren(...Studio.palette(D.sp, D.px, 12).map((c) => {
      const hex = Studio.hex(D.sp, c), b = el('button', { 'aria-label': `Use ${hex}`, title: hex, onclick: () => { Stage.setInk(hex); if (V.tool === 'pick') { V.tool = 'brush'; tools.set('brush'); } ask('save'); } });
      b.style.background = hex;
      return b;
    }));
  }
  $('brush').oninput = (/** @type {any} */ e) => { V.size = +e.target.value; $('brush-v').textContent = String(V.size); ask('over', 'save'); };
  $('solid').onchange = (/** @type {any} */ e) => { V.solid = e.target.checked; ask('save'); };
  $('autohold').onchange = (/** @type {any} */ e) => { V.autohold = e.target.checked; ask('save'); };
  $('holdclear').onclick = () => Desk.hold(null);
  $('holdflip').onclick = () => Desk.hold(D.sp.all.map((_, i) => (D.mask && D.mask[i] ? 0 : 1)));
  $('blank').onclick = () => {
    Panels.setDrift(false); Desk.remember();
    const px = new Uint8Array(D.sp.values);
    Studio.ink(px, D.sp.all, Stage.groundNow());
    Desk.repaint(px, null);
  };
  $('locate').onclick = () => {
    Panels.setDrift(false);
    const t0 = performance.now();
    Babel.encode(D.sp, D.px); Babel.classicEncode(D.sp, D.px);
    const ms = performance.now() - t0, r = Proof.roundTrip(D.sp, D.px), bad = r.structured + r.classic + r.text + r.compressed;
    say(`Found in both archives in ${ms.toFixed(1)} ms. Opened again, the address gives this image with ${int(bad)} pixel errors.`);
    $('c-structured').scrollIntoView({ block: 'nearest' });
  };
  $('explore').onclick = () => {
    if (Panels.drifting) { Panels.setDrift(false); return; }
    if (D.classic) Desk.setClassic(false);
    if (!D.held) say('Nothing is held, so the whole image will move. Paint something, or use Hold.');
    Panels.setDrift(true);
  };

  /* --- links ---------------------------------------------------------------------- */

  const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();
  /** Inside claude.ai the page cannot see its own public address, so the copy kept there carries it in a <link>. */
  const own = /** @type {HTMLLinkElement|null} */ (document.querySelector('link[rel=canonical]'));
  // claude.ai passes at most 128 characters after the "#". It drops a longer text without a word.
  const LINK_LIMIT = framed && own ? 128 : 8000, TOKEN = /^[sc]-\d+-\d+-[msf]-/;
  const token = () => Address.toToken(D.sp, Panels.code().bytes, D.classic);
  const home = () => (framed ? (own ? own.href : '') : location.href.split('#')[0]);
  let written = '';
  function writeHash() {
    const t = token(), next = t.length <= LINK_LIMIT ? t : '';
    if (next === written) return;
    written = next;
    try {
      if (framed) location.replace(`#${next}`);
      else history.replaceState(null, '', next ? `#${next}` : location.pathname + location.search);
    } catch { /* the link button still works */ }
  }
  addEventListener('hashchange', () => {
    const t = location.hash.slice(1);
    if (t === written || !TOKEN.test(t)) return;
    try { const got = Address.fromToken(t); Panels.setDrift(false); Desk.open(got.sp, got.digits, got.classic); written = t; } catch (e) { say(/** @type {Error} */ (e).message); }
  });
  $('copylink').onclick = () => {
    const t = token();
    if (t.length <= LINK_LIMIT) copy(`${home()}#${t}`, 'Link');
    else copy(Squeeze.text(D.sp, Panels.code().bytes), 'Compressed address', `A link here holds ${int(LINK_LIMIT)} characters and this image needs ${int(t.length)}. Copied its compressed address instead. Open that with Jump to address.`);
  };

  /* --- dialogs -------------------------------------------------------------------- */

  $('goto').onclick = async () => {
    const text = $('goto-text');
    $('goto-error').textContent = ''; text.value = '';
    const answer = dialog('d-goto');
    text.focus();
    await answer;
  };
  $('d-goto').querySelector('form').addEventListener('submit', (/** @type {SubmitEvent} */ e) => {
    if (/** @type {any} */ (e.submitter)?.value !== 'go') return;
    try { goTo($('goto-text').value); } catch (err) { e.preventDefault(); $('goto-error').textContent = /** @type {Error} */ (err).message; }
  });
  $('goto-text').onkeydown = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('goto-go').click(); } };
  $('goto-text').oninput = () => { $('goto-error').textContent = ''; };
  /** @param {string} text */
  function goTo(text) {
    const got = Address.parse(text, D.sp.predictor);
    Panels.setDrift(false); Desk.open(got.sp, got.digits, got.classic);
  }

  const KEYS = /** @type {[string, string, () => void][]} */ ([
    ['J', 'Jump', () => $('jump').click()], ['N', 'Nudge', () => $('nudge').click()], ['D', 'Drift on or off', () => $('drift').click()],
    ['−', 'Previous address on the scale', () => Panels.step(-1)], ['+', 'Next address on the scale', () => Panels.step(1)],
    ['[', 'Coarser scale', () => Panels.select(D.level - 1)], [']', 'Finer scale', () => Panels.select(D.level + 1)],
    ['H', 'Hunter on or off', Finds.hunt], ['G', 'Grid', () => grid()], ['S', 'Sketch or branches', () => $(V.sketch ? 'tab-tree' : 'tab-sketch').click()], ['V', 'Verify bijection', () => $('verify').click()],
  ]);
  $('keys').append(...KEYS.map(([k, what]) => el('div', {}, el('dt', {}, what), el('dd', {}, k))), el('div', {}, el('dt', {}, 'Undo, redo'), el('dd', {}, 'Ctrl Z, Ctrl Shift Z')));
  addEventListener('keydown', (e) => {
    const t = /** @type {Element} */ (e.target), typing = t.matches?.('textarea, select, input:not([type=range], [type=radio], [type=checkbox], [type=color], [type=file])');
    if (typing || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'y') { e.preventDefault(); $(k === 'y' || e.shiftKey ? 'redo' : 'undo').click(); }
      return;
    }
    if (e.altKey) return;
    const key = { '-': '−', _: '−', '=': '+' }[e.key] || e.key.toUpperCase(), hit = KEYS.find(([k]) => k === key);
    if (hit) { e.preventDefault(); hit[2](); }
  });

  // The rule of the whole archive, small enough to play with.
  const row = $('guessrow'), C = 16;
  row.append(...Array.from({ length: C }, (_, v) => { const i = el('i'); i.style.background = `rgb(${v * 17} ${v * 17} ${v * 17})`; return el('div', {}, i, el('span')); }));
  function drawGuess() {
    const guess = +$('guess').value;
    $('guess-v').textContent = String(guess);
    [...row.children].forEach((d, v) => { d.classList.toggle('on', v === guess); d.lastChild.textContent = String(Babel.digitOf(v, guess, C)); });
  }
  $('guess').oninput = drawGuess;
  $('help').onclick = () => { slide($('guess'), +$('guess').value); drawGuess(); dialog('d-help'); };
  // Cancel is no submit button: Enter would press the first one of those it finds.
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog')?.close());
  // A click on the backdrop closes a dialog, like Escape.
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('pointerdown', (e) => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  });

  /* --- drop and paste ------------------------------------------------------------- */

  let over = 0;
  /** @param {DragEvent} e */
  const holdsFile = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', (e) => { if (holdsFile(e)) { over++; $('drop').hidden = false; } });
  addEventListener('dragleave', (e) => { if (holdsFile(e) && --over <= 0) { over = 0; $('drop').hidden = true; } });
  addEventListener('dragover', (e) => { if (holdsFile(e)) e.preventDefault(); });
  addEventListener('drop', (e) => {
    if (!holdsFile(e) || !e.dataTransfer) return;
    e.preventDefault(); over = 0; $('drop').hidden = true;
    take(e.dataTransfer.files[0]);
  });
  /** @param {File|undefined} file */
  function take(file) { if (!file) return; if (/json/.test(file.type) || /\.json$/i.test(file.name)) Finds.bringAtlas(file); else Finds.upload(file); }
  addEventListener('paste', (e) => {
    const data = e.clipboardData, file = data && [...data.files].find((f) => f.type.startsWith('image/'));
    if (file) { e.preventDefault(); Finds.upload(file); return; }
    if (!data || /** @type {Element} */ (e.target).matches?.('input, textarea')) return;
    const text = data.getData('text').trim();
    if (/^\d+x\d+\.\d+bit\./.test(text) || TOKEN.test(text) || /#[sc]-\d+-/.test(text)) { try { goTo(text); } catch (err) { say(/** @type {Error} */ (err).message); } }
  });

  /* --- remembering ------------------------------------------------------------------ */

  const folds = /** @type {HTMLDetailsElement[]} */ ([...document.querySelectorAll('#side details')]);
  /** Panels this visitor opened or closed. @type {Record<string, boolean>} */ let folded = {};
  for (const d of folds) d.querySelector('summary')?.addEventListener('click', () => { folded[d.id] = !d.open; ask('save'); });

  /** Everything needed to come back to this exact spot, as plain JSON. */
  function session() {
    const { sp, dials, mask } = D;
    let held = '';
    if (mask) { const b = new Uint8Array(mask.length / 8); mask.forEach((v, i) => { b[i >> 3] |= v << (i & 7); }); held = Babel.toText(b); }
    return {
      v: 1, size: sp.size, bits: sp.bits, predictor: sp.predictor, level: D.level,
      dials: { ceiling: dials.ceiling, budgets: dials.budgets, locks: dials.locks, density: dials.density, freedom: dials.freedom, motifs: dials.motifs },
      address: Store.shortest(sp, D.digits, false), classic: D.classic, held, panels: Panels.choices, finds: Finds.choices, folded,
      view: { smooth: V.smooth, grid: V.grid, tool: V.tool, size: V.size, solid: V.solid, autohold: V.autohold, ink: V.ink, ground: V.ground, sketch: V.sketch },
    };
  }
  function saveSession() { writeHash(); Store.write(Store.SESSION, session()); }

  /** @param {any} s */
  function restoreChoices(s) {
    const v = s.view || {}, hex = /^#[0-9a-f]{6}$/;
    Desk.restore(s);
    // On a phone the panels start as a list of headings. Only the two that bring images in are open.
    const roomy = matchMedia('(min-width: 860px)').matches;
    if (s.folded && typeof s.folded === 'object') folded = { ...s.folded };
    for (const d of folds) d.open = typeof folded[d.id] === 'boolean' ? folded[d.id] : roomy || d.id === 'p-seed' || d.id === 'p-film';
    if (s.panels) Panels.choices = s.panels;
    if (s.finds) Finds.choices = s.finds;
    for (const k of /** @type {const} */ (['smooth', 'solid', 'autohold'])) if (typeof v[k] === 'boolean') V[k] = v[k];
    if (v.size >= 1 && v.size <= 16) V.size = v.size | 0;
    if (['brush', 'line', 'box', 'oval', 'fill', 'ramp', 'pick', 'hold', 'release'].includes(v.tool)) V.tool = v.tool;
    Stage.setInk(hex.test(v.ink) ? v.ink : V.ink, hex.test(v.ground) ? v.ground : V.ground);
    sampling.set(V.smooth ? 'smooth' : 'sharp'); tools.set(V.tool); grid(!!v.grid); sketch(!!v.sketch);
    $('solid').checked = V.solid; $('autohold').checked = V.autohold;
    slide($('brush'), V.size); $('brush-v').textContent = String(V.size); slide($('speed'), +$('speed').value);
  }

  /* --- start ------------------------------------------------------------------------- */

  /** The opening image: whatever a short hunt through the low-entropy strata turns up. A new one every time. */
  function discover() {
    /** @type {any} */ let hits = null;
    const hunter = Scanner.create((m) => { if (m.hits) hits = m.hits; }), { sp, dials } = D;
    hunter.start({ size: sp.size, bits: sp.bits, predictor: sp.predictor, mode: 'strata', dials, anchor: D.digits, mask: null, held: null, target: null, weights: { smooth: 1, edges: 1, symmetry: 1, harmony: 1 }, breed: true, keep: 6, run: 0 });
    hunter.slice(140); hunter.stop();
    Desk.open(sp, hits && hits.length ? hits[0].digits : Walk.jump(sp, D.digits, dials, Walk.freshRng()), false);
  }

  /** @param {any} hot  state handed over when a new version of the page replaces this one */
  function start(hot) {
    const saved = hot && hot.v === 1 ? hot : Store.read(Store.SESSION) || {}, t = location.hash.slice(1);
    restoreChoices(saved);
    Finds.begin();
    let opened = false;
    if (TOKEN.test(t)) try { const got = Address.fromToken(t); Desk.open(got.sp, got.digits, got.classic); opened = true; written = t; } catch (e) { say(/** @type {Error} */ (e).message); }
    if (typeof saved.address === 'string') try {
      if (!opened) { const got = Address.parse(saved.address, saved.predictor); Desk.open(got.sp, got.digits, !!saved.classic); opened = true; }
      // Holds belong to one image. A link may have brought another.
      if (saved.held && Store.shortest(D.sp, D.digits, false) === saved.address) {
        const b = Babel.fromText(saved.held);
        if (b.length * 8 === D.sp.pixels) Desk.hold(D.sp.all.map((_, i) => (b[i >> 3] >> (i & 7)) & 1));
      }
    } catch { /* an old or damaged session: start afresh */ }
    if (!opened) discover();
    Desk.forget();
    Panels.buildLevels(); sizes(); Stage.cursor(); Stage.resize(); ask(...ALL, 'hunt');
    new ResizeObserver(() => Stage.resize()).observe($('mid'));
    addEventListener('resize', Stage.resize);

    Finds.firstLook();
    let asleep = false;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) saveSession();                 // the tab may be closing, perhaps in the middle of a drift
      if (document.hidden && Finds.hunting) { asleep = true; Finds.stop('Paused'); } else if (!document.hidden && asleep) { asleep = false; Finds.resume(); }
    });
  }

  const hot = /** @type {any} */ (window).claude?.hot;
  hot?.snapshot?.(session);
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});

  return { session };
})();
