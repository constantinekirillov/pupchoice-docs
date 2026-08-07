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

  // Preferred path: cut.js wrote a manifest, so we know each shot's true length and
  // whether it is a caption-free plate that can take the brand overlay.
  const manifestPath = path.join(root, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const rows = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const r of rows) {
      const abs = path.isAbsolute(r.file) ? r.file : path.join(mediaDir, '..', r.file);
      if (!fs.existsSync(abs)) continue;
      (byProduct[r.product] ??= []).push({ file: abs, dur: r.dur, clean: !!r.clean, id: r.id });
    }
    const total = Object.values(byProduct).reduce((n, a) => n + a.length, 0);
    return { byProduct, pool, total, fromManifest: true };
  }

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
function buildShow({ targetSeconds, mediaDir, clipsPerProduct = 3, cardsOnly = false, teaser = null }) {
  const footage = scanFootage(mediaDir);
  const scenes = [];

  // Teaser: a handful of named shots topped and tailed with the brand cards.
  // Used to approve the look on a 30-second render instead of a ten-minute one.
  if (teaser && teaser.length) {
    const all = Object.values(footage.byProduct).flat();
    scenes.push({ type: 'slogan', dur: DUR.slogan });
    for (const id of teaser) {
      const clip = all.find(c => c.id === id);
      if (!clip) { console.warn(`  ! teaser shot ${id} not found`); continue; }
      const p = PRODUCTS.find(x => x.id === id.split('/')[0]) || PRODUCTS[0];
      scenes.push({
        type: 'clip', file: clip.file, dur: clip.dur, clean: clip.clean,
        overlay: p.overlays[0], kicker: p.flavor, product: p,
      });
    }
    scenes.push({ type: 'booth', dur: DUR.booth });
    return {
      scenes, footage,
      stats: {
        passes: 1, reusedClips: 0, uniqueFootageSeconds: 0,
        totalSeconds: scenes.reduce((s, x) => s + x.dur, 0),
        clipScenes: scenes.filter(s => s.type === 'clip').length,
        slateScenes: 0,
        cardScenes: scenes.filter(s => s.type !== 'clip').length,
      },
    };
  }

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
      // A SKU with no footage still gets its card — it just does not get padded out
      // with placeholder slates, which would only advertise the gap on the booth screen.
      const slots = (own.length === 0 && footage.pool.length === 0 && footage.fromManifest)
        ? 0 : clipsPerProduct;
      for (let i = 0; i < slots; i++) {
        // Overlay line rotates with the pass so a re-used clip reads differently.
        const overlay = p.overlays[(i + pass) % p.overlays.length];
        let pick = null;
        if (own.length) {
          const idx = (cursor[p.id] = (cursor[p.id] ?? 0));
          pick = own[idx % own.length];
          if (idx >= own.length) reusedClips++;
          cursor[p.id] = idx + 1;
        } else if (footage.pool.length) {
          pick = footage.pool[poolCursor % footage.pool.length];
          if (poolCursor >= footage.pool.length) reusedClips++;
          poolCursor++;
        }

        // Shots carry their own length when they came from cut.js; a bare file
        // dropped in by hand falls back to the standard slot.
        const file = typeof pick === 'string' ? pick : pick?.file;
        const clipDur = (pick && pick.dur) ? pick.dur : DUR.clip;
        const isClean = !!(pick && pick.clean);

        scenes.push(file
          ? { type: 'clip', file, overlay, kicker: p.flavor, product: p,
              dur: clipDur, clean: isClean }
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
