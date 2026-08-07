'use strict';
/**
 * Builds the running order for the booth loop.
 *
 * The edit is a repeating spine: brand beat -> product card -> that product's UGC
 * -> next product. It keeps laying down modules until it reaches the target
 * duration. If there is not enough footage for a fully unique cut, later passes
 * re-use clips but pair them with different overlay lines and a different product
 * order, so a viewer standing at the booth does not see the same frame twice in a row.
 */
const fs = require('fs');
const path = require('path');
const { PRODUCTS, BEATS } = require('../content/copy');

const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi']);

const DUR = {
  slogan: 5.0,
  product: 4.6,
  beat: 4.6,
  booth: 5.5,
  clip: 7.0,   // each UGC clip is trimmed/held to this
};

/**
 * Scan media/ugc for footage.
 * media/ugc/<product-id>/*.mp4  -> clips tied to that SKU
 * media/ugc/*.mp4               -> general pool, shared across SKUs
 */
function scanFootage(mediaDir) {
  const root = path.join(mediaDir, 'ugc');
  const byProduct = {};
  const pool = [];
  if (!fs.existsSync(root)) return { byProduct, pool, total: 0 };

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      const clips = fs.readdirSync(full)
        .filter(f => VIDEO_EXT.has(path.extname(f).toLowerCase()))
        .sort()
        .map(f => path.join(full, f));
      if (clips.length) byProduct[entry.name] = clips;
    } else if (VIDEO_EXT.has(path.extname(entry.name).toLowerCase())) {
      pool.push(full);
    }
  }
  pool.sort();
  const total = pool.length + Object.values(byProduct).reduce((n, a) => n + a.length, 0);
  return { byProduct, pool, total };
}

/** Rotate an array so repeated passes do not open on the same SKU. */
const rotate = (arr, n) => arr.slice(n % arr.length).concat(arr.slice(0, n % arr.length));

/**
 * @param {object} opts
 * @param {number} opts.targetSeconds  how long the finished loop should run
 * @param {string} opts.mediaDir
 * @param {number} opts.clipsPerProduct how many UGC clips to hang off each SKU card
 */
function buildShow({ targetSeconds, mediaDir, clipsPerProduct = 3, cardsOnly = false }) {
  const footage = scanFootage(mediaDir);
  const scenes = [];

  // Cards-only: the brand spine on its own — no UGC slots, so nothing is a
  // placeholder. Every frame is finished, which makes it the reel to show for
  // sign-off on the look before any footage exists.
  if (cardsOnly) {
    scenes.push({ type: 'slogan', dur: DUR.slogan });
    PRODUCTS.forEach((p, i) => {
      scenes.push({ type: 'product', product: p, dur: DUR.product });
      if (i % 2 === 1) {
        scenes.push({ type: 'beat', beat: BEATS[Math.floor(i / 2) % BEATS.length], dur: DUR.beat });
      }
    });
    scenes.push({ type: 'beat', beat: BEATS[BEATS.length - 1], dur: DUR.beat });
    scenes.push({ type: 'booth', dur: DUR.booth });
    return {
      scenes, footage,
      stats: {
        passes: 1, reusedClips: 0, uniqueFootageSeconds: 0,
        totalSeconds: scenes.reduce((s, x) => s + x.dur, 0),
        clipScenes: 0, slateScenes: 0, cardScenes: scenes.length,
      },
    };
  }

  const cursor = {};                 // per-product read position, so passes advance
  let poolCursor = 0;
  let pass = 0;
  let reusedClips = 0;

  scenes.push({ type: 'slogan', dur: DUR.slogan });

  const total = () => scenes.reduce((s, x) => s + x.dur, 0);

  while (total() < targetSeconds - DUR.booth) {
    const order = rotate(PRODUCTS, pass * 3);   // step by 3 so the order reshuffles
    for (const p of order) {
      if (total() >= targetSeconds - DUR.booth) break;

      scenes.push({ type: 'product', product: p, dur: DUR.product });

      const own = footage.byProduct[p.id] || [];
      for (let i = 0; i < clipsPerProduct; i++) {
        // Overlay line rotates with the pass so a re-used clip reads differently.
        const overlay = p.overlays[(i + pass) % p.overlays.length];
        let file = null;
        if (own.length) {
          const idx = (cursor[p.id] = (cursor[p.id] ?? 0));
          file = own[idx % own.length];
          if (idx >= own.length) reusedClips++;
          cursor[p.id] = idx + 1;
        } else if (footage.pool.length) {
          file = footage.pool[poolCursor % footage.pool.length];
          if (poolCursor >= footage.pool.length) reusedClips++;
          poolCursor++;
        }

        scenes.push(file
          ? { type: 'clip', file, overlay, kicker: p.flavor, product: p, dur: DUR.clip }
          : {
              type: 'slate', dur: DUR.clip, overlay, product: p,
              slot: `${p.id}\nclip ${i + 1}`,
            });
      }

      // Drop a brand beat every other SKU so the pitch re-states itself often.
      if ((scenes.filter(s => s.type === 'product').length) % 2 === 0) {
        const beat = BEATS[(scenes.filter(s => s.type === 'beat').length) % BEATS.length];
        scenes.push({ type: 'beat', beat, dur: DUR.beat });
      }
    }
    pass++;
    if (pass > 40) break;            // guard against an impossible target
  }

  scenes.push({ type: 'booth', dur: DUR.booth });

  return {
    scenes,
    footage,
    stats: {
      passes: pass,
      reusedClips,
      uniqueFootageSeconds: footage.total * DUR.clip,
      totalSeconds: scenes.reduce((s, x) => s + x.dur, 0),
      clipScenes: scenes.filter(s => s.type === 'clip').length,
      slateScenes: scenes.filter(s => s.type === 'slate').length,
      cardScenes: scenes.filter(s => ['slogan', 'product', 'beat', 'booth'].includes(s.type)).length,
    },
  };
}

/** How much footage a fully unique cut of `targetSeconds` would need. */
function footageRequirement(targetSeconds, clipsPerProduct = 3) {
  const perModule = DUR.product + clipsPerProduct * DUR.clip;
  const modules = Math.ceil((targetSeconds - DUR.slogan - DUR.booth) / (perModule + DUR.beat / 2));
  return { modules, clipsNeeded: modules * clipsPerProduct, perModule };
}

module.exports = { buildShow, scanFootage, footageRequirement, DUR };
