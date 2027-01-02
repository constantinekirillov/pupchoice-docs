/* =============================================================================
 * panels.js — EVERYTHING AROUND THE PLATE THAT DESCRIBES OR STEERS THE IMAGE
 * ========================================================================== */

const Panels = (() => {
  'use strict';
  const { $, el, icon, int, power, ten, oneIn, times, ask, radios, slide, thumb, say, copy } = UI, { D } = Desk;
  const { min, max, round, log2 } = Math;

  /* --- archive and topology ------------------------------------------------------ */

  const NOTE = {
    mosaic: 'Mosaic copies each cell’s color down. Scales left at zero make flat squares.',
    smooth: 'Smooth interpolates between neighbors. Scales left at zero make gradients.',
    facet: 'Facet copies the neighbor that fits best. Scales left at zero make hard-edged shapes.',
  };
  /** @type {'picture'|'address'} */ let keep = 'picture';
  const size = radios('size', Babel.SIZES.map((v) => ({ value: String(v), label: String(v), title: `${v} × ${v} pixels` })), (v) => Desk.setSpace(+v, D.sp.bits, D.sp.predictor, 'address'));
  const bits = radios('bits', [{ value: '4', label: '4-bit', title: '4,096 colors, like the original Gallery' }, { value: '8', label: '8-bit', title: '16.7 million colors' }], (v) => Desk.setSpace(D.sp.size, +v, D.sp.predictor, 'picture'));
  /** @type {Record<string, HTMLCanvasElement>} */
  const previews = {};
  const predictor = radios('predictor', Babel.PREDICTORS.map((p) => {
    previews[p] = el('canvas', { width: 1, height: 1 });
    const body = document.createDocumentFragment();
    body.append(previews[p], p[0].toUpperCase() + p.slice(1));
    return { value: p, body, title: NOTE[p] };
  }), (p) => Desk.setSpace(D.sp.size, D.sp.bits, p, keep));
  const keeper = radios('keep', [{ value: 'picture', label: 'Picture', title: 'Show the same picture, at its address in the other archive' }, { value: 'address', label: 'Address', title: 'Show what the same address holds in the other archive' }], (v) => { keep = /** @type {any} */ (v); ask('archive', 'save'); });
  const world = radios('world', [{ value: 'structured', label: 'Structured' }, { value: 'classic', label: 'Classic chaos' }], (v) => Desk.setClassic(v === 'classic'));

  function drawArchive() {
    const { sp } = D;
    size.set(sp.size); bits.set(sp.bits); predictor.set(sp.predictor); keeper.set(keep); world.set(D.classic ? 'classic' : 'structured');
    $('prednote').textContent = `${NOTE[sp.predictor]} ${keep === 'picture' ? 'The pictures above show what your address holds in each archive.' : 'Pick one to go to your address there.'}`;
    $('worldnote').textContent = D.classic
      ? 'Every character of a classic address decides every pixel, so there are no scales to turn. Step, nudge or jump and you meet static, every time.'
      : 'Coarse scales come first in the address, so neighbors look alike. Switch to see where the original Gallery would shelve this same image.';
    $('universe').replaceChildren(power(2, sp.totalBits), ' images, one address each');
    for (const id of ['p-scales', 'p-dials']) { const body = $(id).querySelector('.body'); body.inert = D.classic; body.style.opacity = D.classic ? '0.35' : ''; }
  }
  /** What the same digits hold in each of the three archives. */
  function drawPreviews() {
    for (const p of Babel.PREDICTORS) { const sp = Babel.space(D.sp.size, D.sp.bits, p); thumb(previews[p], sp, Babel.decode(sp, D.digits)); }
  }

  /* --- scales -------------------------------------------------------------------- */

  // At 8-bit, small budgets matter most, so the slider's stops grow as it goes up.
  const STOPS = /** @type {Record<number, number[]>} */ ({ 4: Array.from({ length: 16 }, (_, i) => i), 8: [0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 255] });
  /** @param {number} v */
  const stopFor = (v) => { const s = STOPS[D.sp.bits]; let at = 0; for (let i = 0; i < s.length; i++) if (Math.abs(s[i] - v) < Math.abs(s[at] - v)) at = i; return at; };
  /** @type {{row: any, radio: any, budget: any, value: any, use: any, dice: any, lock: any}[]} */
  let rows = [];

  function buildLevels() {
    const box = $('levels'), { sp } = D;
    while (box.children.length > 1) box.lastChild.remove();
    rows = [];
    for (let l = 0; l <= sp.n; l++) {
      const cells = sp.size >> l, what = l === 0 ? `L0 sets one pixel, and with it the tone of the whole grid` : `L${l}: ${int(Babel.levelNodes(l))} new pixels, each leading a cell of ${cells}×${cells}`;
      const radio = el('input', { type: 'radio', name: 'level', id: `level-${l}`, value: l, 'aria-label': `Select scale L${l}`, onchange: () => select(l) });
      const budget = el('input', { type: 'range', id: `budget-${l}`, min: 0, max: STOPS[sp.bits].length - 1, 'aria-label': `Deviation budget of L${l}`, oninput: (/** @type {any} */ e) => {
        Desk.remember(`budget${l}`);
        D.dials.budgets = D.dials.budgets.map((b, i) => (i === l ? STOPS[D.sp.bits][+e.target.value] : b));
        ask('dials', 'tree', 'save');
      } });
      const value = el('output', { for: `budget-${l}` }), use = el('span', { class: 'use' });
      const dice = el('button', { 'aria-label': `Redraw L${l} only`, title: `Redraw L${l} only`, onclick: () => { select(l); if (!Desk.jump(l)) why(l); } }, icon('dice'));
      const lock = el('button', { 'aria-pressed': 'false', 'aria-label': `Lock L${l}`, title: `Lock L${l}: walks leave it alone`, onclick: () => { D.dials.locks[l] = !D.dials.locks[l]; ask('dials', 'over', 'tree', 'address', 'save'); } }, icon('open'));
      const row = el('div', { class: 'level' }, el('label', { 'data-tip': what }, radio, el('span', {}, `L${l}`)), budget, value, use, dice, lock);
      box.append(row);
      rows.push({ row, radio, budget, value, use, dice, lock });
    }
    const c = $('ceiling'); c.max = String(sp.n);
    $('branch').replaceChildren(el('option', { value: 'auto' }, 'Auto'), ...Array.from({ length: sp.n }, (_, i) => el('option', { value: i + 1 }, `L${i + 1}`)));
    branch = 'auto'; page = 0;
  }
  /** @param {number} l */
  function select(l) { D.level = max(0, min(D.sp.n, l)); ask('dials', 'over', 'address', 'tree', 'save'); }

  /** Say why a scale cannot move. @param {number} l */
  function why(l) {
    if (l > D.dials.ceiling) say(`L${l} is below the detail ceiling. Raise the ceiling to use it.`);
    else if (D.dials.locks[l]) say(`L${l} is locked.`);
    else if (!D.dials.budgets[l]) say(`L${l} has a budget of 0, so it stays at its prediction. Raise its slider first.`);
    else say(D.mask ? 'Every pixel of this scale is held.' : 'Nothing here can move.');
  }

  function drawDials() {
    const { dials, sp } = D;
    rows.forEach((r, l) => {
      const shut = l > dials.ceiling;
      r.row.classList.toggle('on', l === D.level && !D.classic); r.row.classList.toggle('locked', dials.locks[l]); r.row.classList.toggle('shut', shut);
      r.radio.checked = l === D.level;
      slide(r.budget, stopFor(dials.budgets[l])); r.value.textContent = String(dials.budgets[l]);
      r.lock.setAttribute('aria-pressed', String(dials.locks[l]));
      r.lock.replaceChildren(icon(dials.locks[l] ? 'lock' : 'open'));
    });
    slide($('ceiling'), dials.ceiling); $('ceiling-v').textContent = `L${dials.ceiling}`;
    $('ceilingnote').textContent = dials.ceiling >= sp.n ? 'Every scale is open. Lower the ceiling to hide fine detail.'
      : `Scales finer than L${dials.ceiling} are held at zero.${D.hidden ? ' Their digits are set aside; raise the ceiling to bring them back.' : ''}`;
    for (const k of /** @type {const} */ (['density', 'freedom'])) { slide($(k), round(dials[k] * 100)); $(`${k}-v`).textContent = `${round(dials[k] * 100)}%`; }
    slide($('motifs'), dials.motifs); $('motifs-v').textContent = dials.motifs ? String(dials.motifs) : 'off';
    const now = Desk.presetNow();
    for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.textContent === now));
    const reach = Walk.stratumBits(sp, dials);
    $('stratum').replaceChildren('These settings reach ', reach < 1 ? '1 address' : power(2, round(reach)), ', ', oneIn(sp.totalBits - reach), ' of the archive.');
    // Walk bar.
    $('stepat').textContent = D.classic ? 'whole' : `L${D.level}`;
    $('minus').title = D.classic ? 'Previous address (−)' : `Previous address on L${D.level} (−)`; $('plus').title = D.classic ? 'Next address (+)' : `Next address on L${D.level} (+)`;
    $('undo').disabled = !Desk.canUndo; $('redo').disabled = !Desk.canRedo;
    $('heldnote').textContent = D.held ? `${int(D.held)} of ${int(sp.pixels)} held` : 'Nothing held';
    $('holdclear').disabled = !D.held;
  }

  /** Share of nodes that leave their prediction, per scale. */
  function deviating() {
    const out = [];
    for (let l = 0; l <= D.sp.n; l++) {
      const a = Babel.levelStart(l), z = a + Babel.levelNodes(l);
      let count = 0;
      for (let i = a * 3; i < z * 3; i += 3) if (D.digits[i] | D.digits[i + 1] | D.digits[i + 2]) count++;
      out.push(count);
    }
    return out;
  }
  function drawUse() {
    deviating().forEach((count, l) => { const share = count / Babel.levelNodes(l); if (rows[l]) rows[l].use.textContent = count === 0 ? '0' : share < 0.01 ? '<1%' : `${round(share * 100)}%`; });
  }

  /* --- walking --------------------------------------------------------------------- */

  const PACE = [1, 2, 4, 8, 15, 30, 45, 60];                 // steps per second
  const drift = { on: false, last: 0, /** images it ran between */ from: -1, to: -1 };
  /** @param {boolean} on */
  function setDrift(on) {
    if (on === drift.on) return;
    drift.on = on;
    $('drift').setAttribute('aria-pressed', String(on)); $('drift').textContent = on ? 'Stop' : 'Drift';
    $('explore').textContent = on && D.mask ? 'Stop exploring' : 'Explore masked neighborhood';
    $('outward').textContent = on ? 'Stop walking' : 'Walk outward';
    $('kids').classList.toggle('stale', on);
    if (on) { Desk.remember(); drift.last = 0; drift.from = D.stamp; requestAnimationFrame(driftOn); } else { drift.to = D.stamp; ask('tree', 'previews', 'trip', 'save', 'dials'); }
  }
  /** @param {number} now */
  function driftOn(now) {
    if (!drift.on) return;
    requestAnimationFrame(driftOn);
    if (now - drift.last < 1000 / PACE[+$('speed').value - 1] - 3) return;
    drift.last = now;
    if (D.classic ? !Desk.step(1, true) : !Desk.nudge(0.03, true)) { setDrift(false); stuck(); }
  }
  /** Say why no walk can move. */
  function stuck() {
    say(D.held === D.sp.pixels ? 'Every pixel is held. Release some to let the rest move.' : 'No scale can move: each is locked, held, below the ceiling, or has a budget of 0.');
  }
  /** @param {number} dir */
  function step(dir) { if (!Desk.step(dir)) why(D.level); }

  /* --- branches -------------------------------------------------------------------- */

  let branch = 'auto', page = 0, across = 3;
  const kidSize = radios('kidsize', [{ value: '3', label: '3×3' }, { value: '4', label: '4×4' }], (v) => { across = +v; page = 0; ask('tree', 'save'); });

  function drawTree() {
    const { sp } = D, total = across * across, level = branch === 'auto' ? Desk.nextLevel() : min(sp.n, +branch);
    kidSize.set(across);
    // The address cut off after each scale: the image's own ancestors.
    const all = Desk.whole(), path = $('path'), used = Desk.topLevel(all, null);
    while (path.children.length > sp.n + 1) path.lastChild.remove();
    while (path.children.length < sp.n + 1) {
      const l = path.children.length;
      path.append(el('button', { onclick: () => Desk.setCeiling(l), title: `Show the address down to L${l} only` }, el('canvas'), `L${l}`));
    }
    [...path.children].forEach((b, l) => {
      thumb(b.firstChild, sp, Babel.decode(sp, Babel.truncate(sp, all, l)));
      b.setAttribute('aria-current', String(!D.classic && l === min(D.dials.ceiling, used))); b.classList.toggle('off', l > used);
    });
    $('parent').disabled = D.classic || Desk.topLevel(D.digits, D.stuck) === 0;
    $('branch').disabled = D.classic; $('branch').value = branch;
    $('branch').firstChild.textContent = `Auto (L${Desk.nextLevel()})`;
    $('kidspage').textContent = `Set ${page + 1}`; $('kidsprev').disabled = page === 0;

    const box = $('kids');
    box.style.setProperty('--across', String(across)); box.classList.remove('stale');
    while (box.children.length > total) box.lastChild.remove();
    while (box.children.length < total) box.append(el('button', {}, el('canvas')));
    [...box.children].forEach((b, j) => {
      const kid = D.classic ? Desk.classicNeighbor(page * total + j) : Desk.child(level, page, j, total);
      thumb(b.firstChild, sp, kid.px);
      const name = D.classic ? `Address +${page * total + j + 1}` : `Child ${page * total + j + 1} at L${level}`;
      b.setAttribute('aria-label', name); b.title = name;
      b.onclick = () => { setDrift(false); page = 0; Desk.descend(kid); };
    });
    $('treenote').textContent = D.classic
      ? 'Classic addresses have no parents or children. These are the next addresses in line.'
      : `Each child changes only L${level}, from subtle to bold. The same image always has the same children. Choose one to step into it.`;
  }

  /* --- address --------------------------------------------------------------------- */

  let expanded = false;
  /** @type {{stamp: number, bytes: Uint8Array, levels: number[]}} The coded address of the image on screen, worked out once per image. */
  let coded = { stamp: -1, bytes: new Uint8Array(0), levels: [] };
  const code = () => { if (coded.stamp !== D.stamp) coded = { stamp: D.stamp, ...Squeeze.pack(D.sp, D.digits) }; return coded; };

  function drawAddress() {
    const { sp } = D, parts = Babel.segments(sp, D.digits), box = $('scales');
    while (box.children.length > parts.length) box.lastChild.remove();
    while (box.children.length < parts.length) box.append(el('div', { class: 'scale' }, el('b', {}, `L${box.children.length}`), el('code'), el('span')));
    parts.forEach((text, l) => {
      const row = box.children[l], zero = /^A*$/.test(text);
      row.classList.toggle('on', l === D.level && !D.classic); row.classList.toggle('locked', D.dials.locks[l]); row.classList.toggle('zero', zero);
      row.children[1].textContent = zero && !expanded ? 'all zero' : expanded ? text : text.slice(0, 200);
      row.children[2].textContent = int(text.length);
    });
    $('s-note').textContent = `canonical, ${int(sp.pixels * sp.chars)} characters`;
    const k = Babel.toText(Desk.classicBytes().subarray(0, 150));
    $('k-text').textContent = `${Babel.classicTag(sp)} | C:${k}…`;
    $('k-note').textContent = `${int(sp.pixels * sp.chars)} characters, and never fewer`;
    $('c-structured').classList.toggle('here', !D.classic); $('c-classic').classList.toggle('here', D.classic);
  }
  /** The parts that need the coder; redrawn less often. */
  function drawFacts() {
    const { sp } = D, { bytes, levels } = code(), chars = Math.ceil((bytes.length * 4) / 3), raw = sp.pixels * sp.chars, e = Metrics.entropy(sp, D.px);
    const text = Squeeze.text(sp, bytes.subarray(0, 150));
    $('z-text').textContent = bytes.length > 150 ? `${text.slice(0, text.lastIndexOf(' | ~'))}…` : Squeeze.text(sp, bytes);
    $('z-note').textContent = chars < raw ? `${int(chars)} characters, ${times(raw / max(1, chars))} shorter` : `${int(chars)} characters. Static has no shorter form.`;
    $('w-is').textContent = $('w-ic').textContent = e.bits.toFixed(3);
    $('w-as').textContent = Metrics.textEntropy(Babel.pack(sp, D.digits)).toFixed(3);
    $('w-ac').textContent = Metrics.textEntropy(Desk.classicBytes()).toFixed(3);
    $('swapnote').textContent = D.classic ? 'The characters stay. The image becomes whatever they mean in the structured archive.' : 'The characters stay. The image becomes whatever they mean in the classic archive: static.';

    $('f-size').textContent = `${sp.size} × ${sp.size}, ${int(sp.pixels)} pixels`;
    $('f-depth').textContent = `${sp.bits} bits, ${int(sp.C ** 3)} colors`;
    $('f-archive').replaceChildren(power(2, sp.totalBits), ' = ', ten(sp.totalBits));
    $('f-entropy').textContent = `${e.bits.toFixed(2)} of ${min(log2(sp.pixels), sp.bits * 3)} bits/px`;
    $('f-entropy').title = 'Of the colors in this image. A grid this size cannot exceed the second figure.';
    $('f-colors').textContent = int(e.colors);
    $('f-coded').textContent = `${int(bytes.length)} B, ${times(sp.bytes / max(1, bytes.length))}`;
    // Fewer than 2^(m+1) texts have m bits or less, so that is a ceiling on how many images can be this short.
    const rare = sp.totalBits - bytes.length * 8 - 1;
    $('f-rare').replaceChildren(...(rare > 0 ? ['at most ', oneIn(rare)] : ['every image']));

    const counts = deviating(), most = max(1, ...levels);
    const body = $('energy').tBodies[0];
    while (body.rows.length > levels.length) body.deleteRow(-1);
    while (body.rows.length < levels.length) body.append(el('tr', { tabindex: 0 }, el('th', { scope: 'row' }, `L${body.rows.length}`), el('td', {}, el('i')), el('td'), el('td')));
    const sum = levels.reduce((a, b) => a + b, 0) || 1;
    levels.forEach((v, l) => {
      const tr = body.rows[l], nodes = Babel.levelNodes(l);
      tr.cells[1].firstChild.style.width = `${(v / most) * 100}%`;
      tr.cells[2].textContent = int(v); tr.cells[3].textContent = `${int(counts[l])} / ${int(nodes)}`;
      tr.dataset.tip = `L${l} carries ${round((v / sum) * 100)}% of this image: ${int(v)} bits for ${int(counts[l])} of ${int(nodes)} pixels that leave their prediction`;
    });
  }
  /** Deflate and the round trip, once the image has settled. */
  async function drawTrip() {
    const { sp, px, stamp } = D, r = Proof.roundTrip(sp, px), bad = r.structured + r.classic + r.text + r.compressed;
    const out = $('f-trip');
    out.className = bad ? 'bad' : 'good';
    out.textContent = `${int(bad)} pixel errors, both worlds`;
    if (typeof CompressionStream === 'undefined') { $('f-deflate').textContent = 'not in this browser'; return; }
    const packed = new Response(new Blob([/** @type {any} */ (Babel.pack(sp, px))]).stream().pipeThrough(new CompressionStream('deflate-raw'))), n = (await packed.arrayBuffer()).byteLength;
    if (stamp === D.stamp) $('f-deflate').textContent = `${int(n)} of ${int(sp.bytes)} B, ${times(sp.bytes / n)}`;
  }

  /** Canonical text of the address on screen, in the world on screen. */
  const canonical = () => (D.classic ? Babel.classicAddress(D.sp, Desk.classicBytes()) : Babel.structuredAddress(D.sp, D.digits));

  /* --- the self-test ---------------------------------------------------------------- */

  const breathe = () => new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 50); });
  let testing = false;
  /** Runs every check in the page, for everyone to see. Returns the number of errors. */
  async function verify() {
    if (testing) return 0;
    testing = true;
    const { sp, px } = D, panel = $('proof'), body = $('trips').tBodies[0], checks = $('checks'), verdict = $('verdict');
    panel.hidden = false; body.replaceChildren(); checks.replaceChildren(); verdict.className = ''; verdict.textContent = 'Running…';
    panel.scrollIntoView({ block: 'nearest' });
    let errors = 0, trips = 0, spent = 0;
    for (const s of [...Proof.samples(sp), { name: 'Image on screen', px }]) {
      await breathe();
      const r = Proof.roundTrip(sp, s.px);
      const cells = [r.structured, r.classic, r.text, r.compressed].map((v) => { errors += v; trips++; return el('td', { class: v ? 'bad' : 'good' }, int(v)); });
      spent += r.ms;
      body.append(el('tr', {}, el('th', { scope: 'row' }, el('div', {}, thumb(el('canvas'), sp, s.px), s.name)), ...cells, el('td', {}, `${r.ms.toFixed(1)} ms`)));
    }
    /** @param {string} name @param {string} text @param {number} bad */
    const report = (name, text, bad) => { errors += bad; checks.append(el('dt', { class: bad ? 'bad' : '' }, name), el('dd', {}, text)); };
    await breathe();
    const t = Proof.digitTable(sp.C);
    report('Digit rule', `${int(t.pairs)} pairs of guess and shade tried: ${int(t.bad)} clashes. Every shade has one digit, whatever the guess.`, t.bad);
    const o = Proof.traversal(sp);
    report('Order', `${int(o.pixels)} pixels: ${int(o.missed)} missed, ${int(o.misplaced)} visited twice, ${int(o.early)} read before they were drawn.`, o.missed + o.misplaced + o.early);
    await breathe();
    let back = 0;
    for (let i = 0; i < 8; i++) { const r = Proof.reverseTrip(sp); back += r.structured + r.classic; }
    report('Random addresses', `8 in each world, address → image → address: ${int(back)} digits changed.`, back);
    await breathe();
    const c = Proof.census(sp.predictor, 4, 1);
    report('A whole archive', `All ${int(c.addresses)} addresses of a 4×4 black and white archive, opened one by one: ${int(c.images)} different images, ${int(c.missing)} missing, ${int(c.repeated)} repeated.`, c.missing + c.repeated + c.wrong);
    verdict.className = errors ? 'bad' : 'good';
    verdict.textContent = errors ? `${int(errors)} errors found. The bijection is broken here; please report this.` : `0 pixel errors in ${trips} round trips (${spent.toFixed(0)} ms).`;
    testing = false;
    return errors;
  }

  /* --- wiring ----------------------------------------------------------------------- */

  $('presets').append(...Object.keys(Desk.PRESETS).map((k) => el('button', { id: `preset-${k.toLowerCase()}`, 'aria-pressed': 'false', onclick: () => Desk.usePreset(/** @type {any} */ (k)) }, k)));
  $('ceiling').oninput = (/** @type {any} */ e) => Desk.setCeiling(+e.target.value);
  for (const k of /** @type {const} */ (['density', 'freedom', 'motifs'])) $(k).oninput = (/** @type {any} */ e) => {
    Desk.remember(k); D.dials[k] = k === 'motifs' ? +e.target.value : +e.target.value / 100; ask('dials', 'tree', 'save');
  };
  $('minus').onclick = () => step(-1); $('plus').onclick = () => step(1);
  $('nudge').onclick = () => { if (!Desk.nudge()) stuck(); };
  $('jump').onclick = () => { if (!Desk.jump()) stuck(); };
  $('drift').onclick = () => setDrift(!drift.on);
  $('speed').oninput = () => ask('save');
  $('undo').onclick = () => { setDrift(false); Desk.undo(); }; $('redo').onclick = () => { setDrift(false); Desk.redo(); };
  $('parent').onclick = () => Desk.ascend();
  $('branch').onchange = (/** @type {any} */ e) => { branch = e.target.value; page = 0; ask('tree'); };
  $('kidsprev').onclick = () => { page = max(0, page - 1); ask('tree'); }; $('kidsnext').onclick = () => { page++; ask('tree'); };
  $('expand').onclick = () => { expanded = !expanded; $('expand').textContent = expanded ? 'Show less' : 'Show all'; $('expand').setAttribute('aria-expanded', String(expanded)); $('scales').classList.toggle('all', expanded); ask('address'); };
  $('copy').onclick = () => copy(canonical(), D.classic ? 'Classic address' : 'Canonical address');
  $('copyz').onclick = () => copy(Squeeze.text(D.sp, code().bytes), 'Compressed address');
  $('copyk').onclick = () => copy(Babel.classicAddress(D.sp, Desk.classicBytes()), 'Classic address');
  $('swap').onclick = () => { setDrift(false); Desk.swapWorlds(); };
  $('verify').onclick = verify;
  $('proofclose').onclick = () => { $('proof').hidden = true; $('verify').focus(); };

  return {
    drawArchive, drawPreviews, buildLevels, select, drawDials, drawUse, setDrift, step,
    drawTree, drawAddress, drawFacts, drawTrip, code,
    get drifting() { return drift.on; },
    /** Is the image on screen where the last drift from that image ended? */
    drifted: (/** @type {number} */ stamp) => drift.from === stamp && drift.to === D.stamp,
    /** What a visitor chose here, to remember. */
    get choices() { return { keep, across, speed: +$('speed').value }; },
    /** @param {any} c */
    set choices(c) { if (c.keep === 'address' || c.keep === 'picture') keep = c.keep; if (c.across === 3 || c.across === 4) across = c.across; if (c.speed >= 1 && c.speed <= 8) $('speed').value = c.speed; },
  };
})();
