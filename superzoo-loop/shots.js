#!/usr/bin/env node
'use strict';
/**
 * Cut every source video on its real shot boundaries and build labelled contact
 * sheets, so shots can be picked by eye rather than by guessing at timecodes.
 *
 *   node shots.js            detect shots -> .work/shots.json + .work/sheets/*.png
 *
 * Each thumbnail is stamped with its shot id (e.g. "hip-joint/04"). Feed the ids you
 * want into content/selects.json and build.js will cut exactly those.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const pexec = promisify(execFile);

const FFMPEG = require('ffmpeg-static');
const FFPROBE = require('ffprobe-static').path;

const ROOT = __dirname;
const SRC = path.join(ROOT, 'media', 'source');
const WORK = path.join(ROOT, '.work');
const SHEETS = path.join(WORK, 'sheets');
const THUMBS = path.join(WORK, 'thumbs');

const SCENE_THRESHOLD = 0.28;   // sensitivity of the cut detector
const MIN_SHOT = 1.3;           // ignore flashes shorter than this
const MAX_SHOT = 9.0;           // long takes get split so no single shot dominates
const FONT = path.join(ROOT, 'assets', 'fonts', 'Poppins-Bold.ttf');

const sh = (args, opts = {}) => pexec(FFMPEG, ['-hide_banner', '-y', ...args],
  { maxBuffer: 1 << 28, ...opts });

async function duration(file) {
  const { stdout } = await pexec(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'csv=p=0', file]);
  return parseFloat(stdout.trim()) || 0;
}

/** Timestamps where the picture changes hard enough to count as a cut. */
async function detectCuts(file) {
  let stderr = '';
  try {
    await sh(['-i', file, '-vf', `select='gt(scene,${SCENE_THRESHOLD})',showinfo`,
              '-an', '-f', 'null', '-'], {});
  } catch (e) { stderr = (e.stderr || '').toString(); }
  if (!stderr) {
    // ffmpeg writes showinfo to stderr even on success
    try {
      const r = await pexec(FFMPEG, ['-hide_banner', '-i', file, '-vf',
        `select='gt(scene,${SCENE_THRESHOLD})',showinfo`, '-an', '-f', 'null', '-'],
        { maxBuffer: 1 << 28 });
      stderr = (r.stderr || '').toString();
    } catch (e) { stderr = (e.stderr || '').toString(); }
  }
  return [...stderr.matchAll(/pts_time:([0-9.]+)/g)].map(m => parseFloat(m[1]));
}

/** Turn cut points into usable shots, dropping flashes and splitting long takes. */
function toShots(cuts, dur) {
  const bounds = [0, ...cuts.filter(t => t > 0.4 && t < dur - 0.4), dur];
  const shots = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    let a = bounds[i], b = bounds[i + 1];
    if (b - a < MIN_SHOT) continue;
    // Trim a beat off each end so we never land on the dissolve itself.
    a += 0.12; b -= 0.12;
    const span = b - a;
    if (span > MAX_SHOT) {
      const n = Math.ceil(span / MAX_SHOT);
      const each = span / n;
      for (let k = 0; k < n; k++) shots.push({ start: +(a + k * each).toFixed(2), end: +(a + (k + 1) * each).toFixed(2) });
    } else {
      shots.push({ start: +a.toFixed(2), end: +b.toFixed(2) });
    }
  }
  return shots;
}

async function main() {
  fs.mkdirSync(SHEETS, { recursive: true });
  fs.mkdirSync(THUMBS, { recursive: true });

  const files = fs.readdirSync(SRC).filter(f => f.endsWith('.mp4')).sort();
  const byProduct = {};
  let total = 0;

  for (const f of files) {
    const file = path.join(SRC, f);
    const product = f.split('__')[0];
    const name = f.replace(/\.mp4$/, '').split('__')[1];
    const dur = await duration(file);
    if (!dur) continue;
    const cuts = await detectCuts(file);
    const shots = toShots(cuts, dur);
    byProduct[product] ??= [];
    for (const s of shots) {
      byProduct[product].push({ product, name, file, ...s, dur: +(s.end - s.start).toFixed(2) });
    }
    total += shots.length;
    process.stdout.write(`\r  ${f.slice(0, 46).padEnd(46)} ${String(shots.length).padStart(3)} shots`);
  }
  console.log(`\n\n  ${total} shots across ${files.length} source files\n`);

  // Three frames per shot (start / middle / end) so a shot can be judged on what
  // actually happens in it, not on one lucky frame.
  for (const [product, shots] of Object.entries(byProduct)) {
    shots.forEach((s, i) => { s.id = `${product}/${String(i).padStart(2, '0')}`; });
    for (const s of shots) {
      s.thumbs = [];
      const span = s.end - s.start;
      for (const [k, frac] of [[0, 0.15], [1, 0.5], [2, 0.85]]) {
        const t = s.start + span * frac;
        const out = path.join(THUMBS, `${s.id.replace('/', '_')}_${k}.png`);
        await sh(['-loglevel', 'error', '-ss', t.toFixed(2), '-i', s.file,
                  '-frames:v', '1', '-vf', 'scale=150:266', out]);
        if (fs.existsSync(out)) s.thumbs.push(out);
      }
    }
    console.log(`  ${product.padEnd(20)} ${String(shots.length).padStart(3)} shots`);
  }

  // Contact sheets are composed in Chromium — this ffmpeg has no drawtext filter,
  // and HTML gives us readable labels for free.
  const { Renderer } = require('./lib/render');
  for (const [product, shots] of Object.entries(byProduct)) {
    const cols = 6;
    const rows = Math.ceil(shots.length / cols);
    const W = cols * 470 + 40, H = rows * 300 + 90;
    const cells = shots.map(s => {
      const imgs = s.thumbs.map(t =>
        `<img src="data:image/png;base64,${fs.readFileSync(t).toString('base64')}">`).join('');
      return `<div class="cell"><div class="strip">${imgs}</div>
        <div class="lab"><b>${s.id}</b> · ${s.dur.toFixed(1)}s · ${s.name}</div></div>`;
    }).join('');
    const html = `<!doctype html><meta charset="utf-8"><style>
      body{margin:0;padding:20px;background:#111;color:#eee;font:13px/1.3 monospace;width:${W}px}
      h1{font-size:20px;margin:0 0 14px;color:#FFC629}
      .grid{display:grid;grid-template-columns:repeat(${cols},1fr);gap:14px}
      .cell{background:#1c1c1c;border-radius:6px;padding:6px}
      .strip{display:flex;gap:2px}
      .strip img{width:33%;height:auto;display:block;border-radius:3px}
      .lab{margin-top:5px;font-size:11px;color:#bbb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .lab b{color:#FFC629}
    </style><h1>${product} — ${shots.length} shots</h1><div class="grid">${cells}</div>`;
    const R = new Renderer(W, H, SHEETS);
    await R.open();
    await R.page.setViewportSize({ width: W, height: H });
    await R.page.setContent(html, { waitUntil: 'load' });
    await R.page.screenshot({ path: path.join(SHEETS, `${product}.png`), fullPage: true });
    await R.close();
    console.log(`  sheet -> .work/sheets/${product}.png`);
  }

  fs.writeFileSync(path.join(WORK, 'shots.json'), JSON.stringify(byProduct, null, 2));
  console.log(`\n  wrote .work/shots.json\n`);
}

main().catch(e => { console.error(e); process.exit(1); });
