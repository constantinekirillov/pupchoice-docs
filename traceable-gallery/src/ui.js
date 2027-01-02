/* =============================================================================
 * ui.js — PAGE PLUMBING
 *
 * Small helpers with no opinions about images: building elements, writing huge
 * numbers, scheduling redraws, toasts, copying, saving files.
 * ========================================================================== */

const UI = (() => {
  'use strict';

  /** @param {string} id @returns {any} */
  const $ = (id) => { const n = document.getElementById(id); if (!n) throw new Error(`#${id} is missing from the page`); return n; };

  /**
   * el('button', { class: 'small', onclick: f }, 'Text', node). Strings become text nodes, never markup.
   * @param {string} tag @param {Record<string, any>} [props] @param {...(string|Node|null|undefined)} kids @returns {any}
   */
  function el(tag, props = {}, ...kids) {
    const n = /** @type {any} */ (document.createElement(tag));
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'value' || k === 'disabled' || k === 'hidden') n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids) if (kid !== null && kid !== undefined) n.append(kid);
    return n;
  }
  /** @param {string} name */
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
    use.setAttribute('href', `#i-${name}`); svg.append(use);
    return svg;
  }

  /* --- numbers --------------------------------------------------------------- */

  /** @param {number} n */
  const int = (n) => Math.round(n).toLocaleString('en-US');
  /** 2 and 49152 → 2⁴⁹¹⁵² as nodes. @param {number} base @param {number} exponent */
  const power = (base, exponent) => el('span', {}, String(base), el('sup', {}, int(exponent).replace('-', '−')));
  /** 2^bits written as 3.1 × 10^14,796. @param {number} bits */
  function ten(bits) {
    const { exponent, mantissa } = Babel.tenPower(bits);
    return exponent < 6 ? el('span', {}, int(2 ** bits)) : el('span', {}, `${mantissa.toFixed(1)} × `, power(10, exponent));
  }
  /** 1 in 2^bits, for very small shares. @param {number} bits */
  const oneIn = (bits) => (bits < 20 ? el('span', {}, `1 in ${int(2 ** bits)}`) : el('span', {}, '1 in ', power(10, Babel.tenPower(bits).exponent)));
  /** @param {number} ratio */
  const times = (ratio) => `${ratio >= 100 ? int(ratio) : ratio.toFixed(1)}×`;

  /* --- redraws ---------------------------------------------------------------
   * Panels never draw directly. They ask, and each job runs at most once per frame
   * and no more often than its own interval. "Still" jobs wait until the image has
   * stopped moving. That keeps drifting and sketching smooth on every grid size.
   * ------------------------------------------------------------------------- */
  /** @type {Map<string, {run: (now: number) => void, every: number, still: boolean, last: number, want: boolean}>} */
  const jobs = new Map();
  let frame = 0, touched = 0;
  /** @type {() => boolean} */
  let moving = () => false;
  /** @param {string} name @param {(now: number) => void} run @param {number} [every] ms between runs @param {boolean} [still] */
  function job(name, run, every = 0, still = false) { jobs.set(name, { run, every, still, last: -1e9, want: false }); }
  /** @param {...string} names */
  function ask(...names) {
    for (const name of names) { const j = jobs.get(name); if (!j) throw new Error(`No job called ${name}`); j.want = true; }
    if (names.includes('image')) touched = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
  }
  /** @param {number} now */
  function tick(now) {
    frame = 0;
    const t0 = performance.now();
    let waiting = false;
    for (const j of jobs.values()) {
      if (!j.want) continue;
      if (now - j.last < j.every || (j.still && (moving() || now - touched < 90)) || (j.every > 0 && performance.now() - t0 > 7)) { waiting = true; continue; }
      j.want = false; j.last = now; j.run(now);
    }
    if (waiting && !frame) frame = requestAnimationFrame(tick);
  }

  /* --- controls --------------------------------------------------------------- */

  /**
   * Fill a container with a radio group.
   * @param {string} id @param {{value: string, label?: string, body?: Node, title?: string, class?: string}[]} options @param {(value: string) => void} change
   */
  function radios(id, options, change) {
    const box = $(id);
    box.replaceChildren(...options.map((o) => el('label', { title: o.title, class: o.class },
      el('input', { type: 'radio', name: id, value: o.value, id: `${id}-${o.value}`, onchange: () => change(o.value) }), el('span', {}, o.body || o.label))));
    const inputs = () => /** @type {HTMLInputElement[]} */ ([...box.querySelectorAll('input')]);
    return {
      /** @param {string|number} value */
      set(value) { for (const i of inputs()) i.checked = i.value === String(value); },
      /** @param {boolean} off */
      disable(off) { for (const i of inputs()) i.disabled = off; },
    };
  }

  /** Move a slider's fill to its value. @param {HTMLInputElement} input */
  const level = (input) => input.style.setProperty('--at', `${((+input.value - +input.min) / (+input.max - +input.min || 1)) * 100}%`);
  /** @param {any} input @param {number} value */
  function slide(input, value) { input.value = String(value); level(input); }
  document.addEventListener('input', (e) => { const t = /** @type {any} */ (e.target); if (t.type === 'range') level(t); }, true);

  /** Draw an image into a small canvas, one canvas pixel per image pixel. @param {HTMLCanvasElement} canvas @param {any} sp @param {Uint8Array} px */
  function thumb(canvas, sp, px) {
    const N = sp.size;
    if (canvas.width !== N || canvas.height !== N) { canvas.width = N; canvas.height = N; }
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), image = ctx.createImageData(N, N);
    Studio.paint(sp, px, image.data);
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  /* --- messages --------------------------------------------------------------- */

  let quiet = 0;
  /** @param {string} text @param {{label: string, run: () => void}} [action] */
  function say(text, action) {
    const box = $('toast');
    box.replaceChildren(el('span', {}, text));
    if (action) box.append(el('button', { class: 'small', onclick: () => { box.replaceChildren(); action.run(); } }, action.label));
    clearTimeout(quiet);
    quiet = window.setTimeout(() => box.replaceChildren(), action ? 8000 : Math.max(2600, text.length * 55));
  }

  // One shared tooltip for anything with data-tip, by mouse or by keyboard.
  {
    const tip = $('tip');
    /** @param {Event} e */
    const show = (e) => {
      const t = /** @type {any} */ (e.target).closest?.('[data-tip]');
      if (!t) { tip.hidden = true; return; }
      tip.textContent = t.dataset.tip; tip.hidden = false;
      const r = t.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
      tip.style.top = `${r.top - h - 6 > 4 ? r.top - h - 6 : r.bottom + 6}px`;
    };
    document.addEventListener('pointerover', show);
    document.addEventListener('focusin', show);
    document.addEventListener('focusout', () => { tip.hidden = true; });
    document.addEventListener('scroll', () => { tip.hidden = true; }, true);
  }

  /** Open a dialog and wait for the button that closes it. @param {string} id @returns {Promise<string>} */
  function dialog(id) {
    const d = $(id);
    d.returnValue = '';
    d.showModal();
    return new Promise((done) => d.addEventListener('close', () => done(d.returnValue), { once: true }));
  }

  /* --- leaving the page -------------------------------------------------------- */

  /** Call from a click. @param {string} text @param {string} what  its name, e.g. "Address" @param {string} [note]  what to say once it is copied */
  async function copy(text, what, note = `${what} copied, ${int(text.length)} characters`) {
    try { await navigator.clipboard.writeText(text); say(note); return; } catch { /* try the old way */ }
    const area = el('textarea', { value: text, class: 'sr' });
    document.body.append(area); area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* handled below */ }
    area.remove();
    if (ok) say(note);
    else showFile(what, 'Copying is blocked here. Select the text and copy it yourself.', text);
  }

  // On claude.ai the page runs in a frame that may only offer files through this service.
  const host = /** @type {any} */ (window).claude;
  const downloads = host && host.use ? host.use('downloads').catch(() => null) : null;
  /** Save a generated file. Returns true if it was handed over. @param {string} filename @param {Blob} blob */
  async function saveFile(filename, blob) {
    if (!downloads) {
      const url = URL.createObjectURL(blob);
      el('a', { href: url, download: filename }).click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return true;
    }
    const service = await Promise.race([downloads, new Promise((r) => setTimeout(r, 4000, null))]);
    if (service) {
      try { await service.save({ filename, data: blob }); return true; } catch (e) {
        const code = /** @type {any} */ (e).code;
        if (code === 'declined') return false;
        if (code === 'rate_limited') { say('Another save is still open. Try again in a moment.'); return false; }
      }
    }
    if (blob.type.startsWith('image/')) showFile(filename, 'This view cannot save files. Press and hold the image, or right-click it, to save it.', blob);
    else showFile(filename, 'This view cannot save files. Copy the text and keep it in a file of your own.', await blob.text());
    return false;
  }
  /** @param {string} title @param {string} note @param {string|Blob} content */
  function showFile(title, note, content) {
    $('file-h').textContent = title; $('file-note').textContent = note;
    const img = $('file-img'), text = $('file-text'), isText = typeof content === 'string';
    img.hidden = isText; text.hidden = !isText;
    if (isText) { text.value = content; } else img.src = URL.createObjectURL(content);
    dialog('d-file').then(() => { if (!isText) URL.revokeObjectURL(img.src); });
    if (isText) text.select();
  }

  return {
    $, el, icon, int, power, ten, oneIn, times, job, ask, radios, slide, thumb, say, dialog, copy, saveFile,
    /** @param {() => boolean} f */
    whenMoving(f) { moving = f; },
  };
})();
