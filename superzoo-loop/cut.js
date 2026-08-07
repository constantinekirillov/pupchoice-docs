#!/usr/bin/env node
'use strict';
/**
 * Cut the selected shots out of the source UGC into media/ugc/<product>/, normalised
 * to the master frame so build.js can drop them straight into the loop.
 *
 *   node cut.js [--preset 1080|4k]
 *
 * Reads .work/shots.json (from shots.js) and content/selects.json (the picks).
 * Writes media/ugc/manifest.json so the running order knows each shot's real length
 * and whether the brand overlay may be burned onto it.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const pexec = promisify(execFile);

const FFMPEG = require('ffmpeg-static');
const ROOT = __dirname;
const WORK = path.join(ROOT, '.work');
const UGC = path.join(ROOT, 'media', 'ugc');

const FPS = 30;
const MAX_SHOT = 6.5;    // no single shot holds the screen longer than this
const MIN_SHOT = 2.6;    // anything shorter reads as a glitch in the loop

const PRESETS = { '1080': [1080, 1920], '1440': [1440, 2560], '4k': [2160, 3840] };

async function main() {
  const presetKey = (process.argv.includes('--preset')
    ? process.argv[process.argv.indexOf('--preset') + 1] : '1080');
  const [W, H] = PRESETS[presetKey] || PRESETS['1080'];

  const shots = JSON.parse(fs.readFileSync(path.join(WORK, 'shots.json'), 'utf8'));
  const sel = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'selects.json'), 'utf8'));
  const keep = new Set(sel.keep);
  const clean = new Set(sel.clean);

  const byId = {};
  for (const list of Object.values(shots)) for (const s of list) byId[s.id] = s;

  // Clear previous cuts, but leave the checked-in docs in place.
  if (fs.existsSync(UGC)) {
    for (const e of fs.readdirSync(UGC, { withFileTypes: true })) {
      if (e.isDirectory() || e.name === 'manifest.json') {
        fs.rmSync(path.join(UGC, e.name), { recursive: true, force: true });
      }
    }
  }
  const manifest = [];
  let n = 0;

  for (const id of sel.keep) {
    const s = byId[id];
    if (!s) { console.log(`  ! ${id} not found in shots.json — skipped`); continue; }

    let dur = Math.min(s.end - s.start, MAX_SHOT);
    if (dur < MIN_SHOT) { console.log(`  · ${id} too short (${dur.toFixed(1)}s) — skipped`); continue; }
    const frames = Math.round(dur * FPS);
    dur = frames / FPS;

    const dir = path.join(UGC, s.product);
    fs.mkdirSync(dir, { recursive: true });
    const isClean = clean.has(id);
    const base = `${id.split('/')[1]}_${s.name}${isClean ? '__clean' : ''}.mp4`;
    const out = path.join(dir, base);

    await pexec(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y',
      '-ss', s.start.toFixed(3), '-i', s.file,
      '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},setsar=1`,
      '-frames:v', String(frames), '-an',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', out,
    ], { maxBuffer: 1 << 26 });

    manifest.push({ id, product: s.product, file: path.relative(ROOT, out), dur, clean: isClean, source: s.name });
    n++;
    process.stdout.write(`\r  cut ${n}/${sel.keep.length}`);
  }

  fs.writeFileSync(path.join(UGC, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const total = manifest.reduce((a, m) => a + m.dur, 0);
  console.log(`\n\n  ${manifest.length} shots cut · ${total.toFixed(0)}s of footage · ${W}x${H}`);
  const byProd = {};
  manifest.forEach(m => { byProd[m.product] = (byProd[m.product] || 0) + 1; });
  Object.entries(byProd).forEach(([p, c]) => console.log(`    ${p.padEnd(20)} ${c}`));
}

main().catch(e => { console.error(e); process.exit(1); });
