#!/usr/bin/env node
'use strict';
/**
 * Print the running order for a given target length without encoding anything.
 *
 *   node plan.js --target 12
 *   node plan.js --target 12 --json > runsheet.json
 *
 * Use it to sanity-check timings, see how much footage a length needs, and read the
 * exact overlay line that lands on each clip — all before committing to a render.
 */
const path = require('path');
const { buildShow, footageRequirement } = require('./lib/show');
const { PRODUCTS } = require('./content/copy');

const argv = process.argv;
const get = (flag, dflt) => {
  const i = argv.indexOf(flag);
  return i > -1 && argv[i + 1] ? argv[i + 1] : dflt;
};

const target = parseFloat(get('--target', '12'));
const clipsPerProduct = parseInt(get('--clips-per-product', '3'), 10);
const cardsOnly = argv.includes('--cards-only');
const asJson = argv.includes('--json');

const show = buildShow({
  targetSeconds: target * 60,
  mediaDir: path.join(__dirname, 'media'),
  clipsPerProduct, cardsOnly,
});
const req = footageRequirement(target * 60, clipsPerProduct);

if (asJson) {
  console.log(JSON.stringify({ target, clipsPerProduct, cardsOnly, ...show.stats, req,
    scenes: show.scenes.map((s, i) => ({ i, type: s.type, seconds: s.dur,
      label: s.type === 'product' ? s.product.id : s.type === 'beat' ? s.beat.id
           : s.type === 'clip' ? path.basename(s.file)
           : s.type === 'slate' ? s.slot.replace('\n', ' ') : s.type,
      overlay: s.overlay || null })) }, null, 2));
  process.exit(0);
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let t = 0;
console.log(`\nRunning order — target ${target} min, ${clipsPerProduct} clips/SKU\n`);
for (const s of show.scenes) {
  const label = s.type === 'product' ? s.product.id
    : s.type === 'beat' ? s.beat.id
    : s.type === 'clip' ? path.basename(s.file)
    : s.type === 'slate' ? s.slot.replace('\n', ' ') : s.type;
  console.log(
    `  ${mmss(t).padStart(6)}  ${s.type.padEnd(8)} ${label.padEnd(30)}` +
    (s.overlay ? `“${s.overlay}”` : '')
  );
  t += s.dur;
}

const st = show.stats;
console.log(`\n  total            ${mmss(st.totalSeconds)}`);
console.log(`  cards            ${st.cardScenes}`);
console.log(`  live UGC         ${st.clipScenes}`);
console.log(`  empty UGC slots  ${st.slateScenes}`);
if (st.reusedClips) console.log(`  re-used clips    ${st.reusedClips}`);
console.log(`\n  a fully unique cut of this length needs ~${req.clipsNeeded} clips ` +
            `(~${Math.ceil(req.clipsNeeded / PRODUCTS.length)} per SKU)\n`);
