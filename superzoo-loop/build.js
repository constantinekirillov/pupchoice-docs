#!/usr/bin/env node
'use strict';
/**
 * Pup Choice — SuperZoo 2026 booth loop builder.
 *
 *   node build.js --target 12 --preset 1080
 *
 * Renders every brand card through Chromium, normalises whatever UGC is sitting in
 * media/ugc/, joins the whole thing with the gold swoosh wipe at every cut, and
 * writes a vertical MP4 that loops seamlessly (the last scene wipes back into the
 * first, so a looping player shows no seam).
 *
 * Run `node build.js --help` for the full flag list.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const pexec = promisify(execFile);

const FFMPEG = require('ffmpeg-static');
const FFPROBE = require('ffprobe-static').path;

const { Renderer } = require('./lib/render');
const cards = require('./lib/cards');
const trans = require('./lib/transition');
const { buildShow, footageRequirement, DUR } = require('./lib/show');
const copy = require('./content/copy');

const ROOT = __dirname;
const MEDIA = path.join(ROOT, 'media');
const WORK = path.join(ROOT, '.work');
const OUT = path.join(ROOT, 'out');

const FPS = 30;
// Everything downstream is counted in frames, not seconds. A half-transition has to
// be a whole number of frames or the concat filter mangles the joined timeline.
const TRANS_FRAMES = trans.FRAMES;             // must be even
const HALF_FRAMES = TRANS_FRAMES / 2;
const TRANS_DUR = TRANS_FRAMES / FPS;

/* --------------------------------------------------------------- cli args -- */

function parseArgs(argv) {
  const a = {
    target: 12, preset: '1080', clipsPerProduct: 3,
    wrap: 'none', audio: null, concurrency: 3, keepWork: false, name: 'pupchoice-superzoo-loop',
    cardsOnly: false, teaser: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    switch (k) {
      case '--target': a.target = parseFloat(v); i++; break;
      case '--preset': a.preset = v; i++; break;
      case '--clips-per-product': a.clipsPerProduct = parseInt(v, 10); i++; break;
      case '--wrap': a.wrap = v; i++; break;              // none | cw | ccw
      case '--audio': a.audio = v; i++; break;
      case '--concurrency': a.concurrency = parseInt(v, 10); i++; break;
      case '--name': a.name = v; i++; break;
      case '--cards-only': a.cardsOnly = true; break;
      case '--teaser': a.teaser = v.split(',').map(x => x.trim()).filter(Boolean); i++; break;
      case '--keep-work': a.keepWork = true; break;
      case '--help': case '-h': a.help = true; break;
    }
  }
  return a;
}

const PRESETS = {
  '1080': { W: 1080, H: 1920, crf: 19, tune: 'film' },   // safe on every USB player
  '1440': { W: 1440, H: 2560, crf: 19, tune: 'film' },
  '4k':   { W: 2160, H: 3840, crf: 20, tune: 'film' },   // native for a rotated 4K panel
};

function help() {
  console.log(`
Pup Choice — SuperZoo booth loop builder

  node build.js [flags]

  --target <min>              target loop length in minutes        (default 12)
  --preset <1080|1440|4k>     master resolution, vertical          (default 1080)
  --clips-per-product <n>     UGC clips hung off each SKU card     (default 3)
  --wrap <none|cw|ccw>        also emit a landscape-wrapped file for
                              players that cannot output portrait  (default none)
  --audio <file>              music bed; looped and faded to length
  --concurrency <n>           parallel ffmpeg jobs                 (default 3)
  --name <stem>               output filename stem
  --cards-only                brand spine only, no UGC slots — every frame is
                              finished, so it doubles as the style reel
  --teaser <id,id,...>        short proof cut: slogan + these shot ids + booth
                              card, e.g. --teaser hip-joint/12,wild-catch/01
  --keep-work                 keep intermediate segments in .work/

  Drop footage in  media/ugc/<product-id>/*.mp4   (per SKU)
              or   media/ugc/*.mp4                (shared pool)
  Drop jar renders in media/products/<product-id>.png
`);
}

/* ------------------------------------------------------------- ffmpeg glue -- */

async function run(args, label) {
  try {
    await pexec(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 26 });
  } catch (e) {
    throw new Error(`ffmpeg failed (${label})\n${(e.stderr || e.message).toString().slice(-1500)}`);
  }
}

async function probe(file) {
  const { stdout } = await pexec(FFPROBE, [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,duration',
    '-of', 'json', file,
  ]);
  const s = JSON.parse(stdout).streams[0] || {};
  return { w: +s.width || 0, h: +s.height || 0, dur: parseFloat(s.duration) || 0 };
}

/** Shared encoder settings — identical across every segment so concat can stream-copy. */
const encArgs = (P) => [
  '-c:v', 'libx264', '-preset', 'medium', '-crf', String(P.crf), '-tune', P.tune,
  '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS), '-keyint_min', String(FPS),
  '-sc_threshold', '0', '-profile:v', 'high', '-movflags', '+faststart',
  '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
];

/**
 * Silent track of an explicit length. It must be bounded — an unbounded anullsrc
 * makes ffmpeg mis-negotiate the output length and drop most of the video frames.
 */
const silent = (frames) =>
  ['-f', 'lavfi', '-t', (frames / FPS + 0.05).toFixed(3), '-i',
   'anullsrc=channel_layout=stereo:sample_rate=48000'];

/**
 * Fit an arbitrary UGC clip into the vertical frame.
 * Portrait/square footage fills and centre-crops; landscape footage is letterboxed
 * over a blurred blow-up of itself so we never crop a person's head off.
 */
function fitFilter(W, H, srcW, srcH) {
  const landscape = srcW && srcH && srcW / srcH > 1.05;
  if (!landscape) {
    return `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
  }
  return `split=2[bg][fg];` +
    `[bg]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=42,eq=brightness=-0.16[bgb];` +
    `[fg]scale=${W}:-2[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1`;
}

/* ------------------------------------------------------- scene -> video -- */

/**
 * Render a window of one scene, starting at `startFrame` and running exactly
 * `frames` frames. Cards come from a still PNG; clips come from the source file
 * with the overlay composited on top.
 */
async function renderSceneWindow(scene, startFrame, frames, outFile, ctx) {
  const { P, W, H } = ctx;
  if (frames < 1) throw new Error(`zero-length window for scene ${scene.type}`);
  const dur = frames / FPS;
  const start = startFrame / FPS;

  if (scene.type !== 'clip') {
    await run([
      '-loop', '1', '-framerate', String(FPS), '-i', scene.png,
      ...silent(frames),
      '-filter_complex', `[0:v]scale=${W}:${H},setsar=1,fps=${FPS},format=yuv420p[v]`,
      '-map', '[v]', '-map', '1:a', '-frames:v', String(frames), '-shortest',
      ...encArgs(P), outFile,
    ], `card ${path.basename(outFile)}`);
    return;
  }

  // Live footage. Loop the source if it is shorter than the slot we need.
  const meta = scene.meta;
  const loopFlag = meta.dur && meta.dur < start + dur + 0.1 ? ['-stream_loop', '-1'] : [];
  const fit = fitFilter(W, H, meta.w, meta.h);

  // The overlay is composited at constant alpha. A fade would be expressed in
  // window-time, so it would restart on every tail/head piece cut for the wipe —
  // the swoosh already reveals the finished frame, which reads as the entrance.
  if (!scene.overlayPng) {
    await run([
      ...loopFlag, '-ss', start.toFixed(4), '-i', scene.file,
      ...silent(frames),
      '-filter_complex', `[0:v]${fit},fps=${FPS},format=yuv420p[v]`,
      '-map', '[v]', '-map', '1:a', '-frames:v', String(frames), '-shortest',
      ...encArgs(P), outFile,
    ], `clip ${path.basename(outFile)}`);
    return;
  }

  await run([
    ...loopFlag, '-ss', start.toFixed(4), '-i', scene.file,
    '-loop', '1', '-framerate', String(FPS), '-i', scene.overlayPng,
    ...silent(frames),
    '-filter_complex',
      `[0:v]${fit},fps=${FPS},format=rgba[base];` +
      `[1:v]format=rgba[ov];` +
      `[base][ov]overlay=0:0:format=auto:eof_action=pass,format=yuv420p[v]`,
    '-map', '[v]', '-map', '2:a', '-frames:v', String(frames), '-shortest',
    ...encArgs(P), outFile,
  ], `clip ${path.basename(outFile)}`);
}

/**
 * Build one swoosh-wipe transition between two already-rendered edge pieces.
 * `wipeMov` is a single RGBA video, not a PNG glob — feeding the image2 demuxer
 * straight into overlay silently drops the back half of the sequence.
 */
async function renderTransition(tailFile, headFile, wipeMov, outFile, ctx) {
  const { P } = ctx;
  await run([
    '-i', tailFile, '-i', headFile, '-i', wipeMov,
    ...silent(TRANS_FRAMES),
    '-filter_complex',
      `[0:v]setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];` +
      `[a][b]concat=n=2:v=1:a=0,fps=${FPS},setpts=PTS-STARTPTS,format=rgba[base];` +
      `[base][2:v]overlay=0:0:format=auto:eof_action=pass,format=yuv420p[v]`,
    '-map', '[v]', '-map', '3:a', '-frames:v', String(TRANS_FRAMES), '-shortest',
    ...encArgs(P), outFile,
  ], `wipe ${path.basename(outFile)}`);
}

/* ------------------------------------------------------------ concurrency -- */

async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0, done = 0;
  const total = items.length;
  await Promise.all(Array.from({ length: Math.min(limit, total) }, async () => {
    while (true) {
      const i = next++;
      if (i >= total) return;
      results[i] = await worker(items[i], i);
      done++;
      if (done % 10 === 0 || done === total) {
        process.stdout.write(`\r    ${done}/${total} segments`);
      }
    }
  }));
  process.stdout.write('\n');
  return results;
}

/* -------------------------------------------------------------------- main -- */

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) return help();

  const P = PRESETS[args.preset];
  if (!P) throw new Error(`unknown preset "${args.preset}" — use 1080, 1440 or 4k`);
  const { W, H } = P;
  const ctx = { P, W, H };

  fs.mkdirSync(WORK, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(path.join(MEDIA, 'ugc'), { recursive: true });
  fs.mkdirSync(path.join(MEDIA, 'products'), { recursive: true });

  const targetSeconds = args.target * 60;

  console.log(`\nPup Choice — SuperZoo booth loop`);
  console.log(`  master     ${W}x${H} @ ${FPS}fps  (preset ${args.preset})`);
  console.log(`  target     ${args.target} min`);

  // ---- 1. running order -----------------------------------------------------
  const show = buildShow({
    targetSeconds, mediaDir: MEDIA,
    clipsPerProduct: args.clipsPerProduct, cardsOnly: args.cardsOnly,
    teaser: args.teaser,
  });
  const { scenes, footage, stats } = show;
  const req = footageRequirement(targetSeconds, args.clipsPerProduct);

  console.log(`\n  footage    ${footage.total} clip file(s) found in media/ugc/`);
  console.log(`  scenes     ${scenes.length}  (${stats.cardScenes} cards, ${stats.clipScenes} live, ${stats.slateScenes} placeholder)`);
  if (stats.slateScenes) {
    console.log(`  NOTE       ${stats.slateScenes} UGC slots have no footage — rendering labelled slates.`);
  }
  if (stats.reusedClips) {
    console.log(`  NOTE       ${stats.reusedClips} clip slots re-use footage (different overlay line each pass).`);
  }
  console.log(`  for a fully unique ${args.target}-min cut you need ~${req.clipsNeeded} clips ` +
              `(~${Math.ceil(req.clipsNeeded / copy.PRODUCTS.length)} per SKU)`);

  // ---- 2. stills ------------------------------------------------------------
  console.log(`\n  [1/5] rendering brand cards…`);
  const R = new Renderer(W, H, path.join(WORK, 'png'));
  await R.open();

  for (const s of scenes) {
    if (s.type === 'slogan') s.png = await R.shot(cards.sloganCard(W, H, copy), 'slogan');
    else if (s.type === 'booth') s.png = await R.shot(cards.closerCard(W, H, copy), 'closer');
    else if (s.type === 'product') s.png = await R.shot(cards.productCard(W, H, s.product), `sku-${s.product.id}`);
    else if (s.type === 'beat') {
      const html = s.beat.kind === 'stats'
        ? cards.statsCard(W, H, s.beat)
        : cards.statementCard(W, H, s.beat);
      s.png = await R.shot(html, `beat-${s.beat.id}`);
    } else if (s.type === 'slate') {
      s.png = await R.shot(cards.slateCard(W, H, {
        slot: s.slot.replace('\n', '<br>'), product: `${s.product.name.replace('\n', ' ')} — ${s.product.flavor}`,
        overlay: s.overlay, seconds: s.dur,
      }), 'slate');
    } else if (s.type === 'clip' && s.clean) {
      // Only caption-free plates take the brand overlay — the rest of the UGC
      // already carries burned-in subtitles and would end up double-texted.
      s.overlayPng = await R.shot(cards.overlayCard(W, H, s.overlay, s.kicker), 'ov', true);
    }
  }

  console.log(`  [2/5] rendering the swoosh wipe (${trans.FRAMES} frames)…`);
  const wipeDir = path.join(WORK, 'wipe');
  fs.mkdirSync(wipeDir, { recursive: true });
  for (let i = 0; i < trans.FRAMES; i++) {
    const t = i / (trans.FRAMES - 1);
    const dest = path.join(wipeDir, `f${String(i).padStart(3, '0')}.png`);
    if (!fs.existsSync(dest)) {
      const tmp = await R.shot(trans.frameHtml(W, H, t), `wipe-${i}`, true);
      fs.copyFileSync(tmp, dest);
    }
  }
  await R.close();

  // Flatten the wipe into one RGBA clip so overlay gets a well-behaved input.
  const wipeMov = path.join(WORK, `wipe-${W}x${H}.mov`);
  await run([
    '-framerate', String(FPS), '-start_number', '0', '-i', path.join(wipeDir, 'f%03d.png'),
    '-c:v', 'png', '-pix_fmt', 'rgba', wipeMov,
  ], 'wipe.mov');

  // Probe every distinct source clip once.
  const metaCache = new Map();
  for (const s of scenes) {
    if (s.type !== 'clip') continue;
    if (!metaCache.has(s.file)) metaCache.set(s.file, await probe(s.file));
    s.meta = metaCache.get(s.file);
  }

  // ---- 3. scene bodies ------------------------------------------------------
  const segDir = path.join(WORK, 'seg');
  fs.mkdirSync(segDir, { recursive: true });
  const n = scenes.length;

  const sceneFrames = (s) => Math.round(s.dur * FPS);

  console.log(`  [3/5] encoding ${n} scene bodies…`);
  const bodies = await pool(scenes, args.concurrency, async (s, i) => {
    const f = path.join(segDir, `body${String(i).padStart(4, '0')}.mp4`);
    await renderSceneWindow(s, HALF_FRAMES, sceneFrames(s) - TRANS_FRAMES, f, ctx);
    return f;
  });

  // ---- 4. transitions (circular: the last scene wipes back into the first) ---
  console.log(`  [4/5] encoding ${n} swoosh wipes…`);
  const wipes = await pool(scenes, args.concurrency, async (s, i) => {
    const nxt = scenes[(i + 1) % n];
    const tail = path.join(segDir, `tail${String(i).padStart(4, '0')}.mp4`);
    const head = path.join(segDir, `head${String(i).padStart(4, '0')}.mp4`);
    const out = path.join(segDir, `wipe${String(i).padStart(4, '0')}.mp4`);
    await renderSceneWindow(s, sceneFrames(s) - HALF_FRAMES, HALF_FRAMES, tail, ctx);
    await renderSceneWindow(nxt, 0, HALF_FRAMES, head, ctx);
    await renderTransition(tail, head, wipeMov, out, ctx);
    fs.unlinkSync(tail); fs.unlinkSync(head);
    return out;
  });

  // ---- 5. join --------------------------------------------------------------
  console.log(`  [5/5] joining…`);
  const listFile = path.join(WORK, 'concat.txt');
  const lines = [];
  for (let i = 0; i < n; i++) {
    lines.push(`file '${bodies[i].replace(/'/g, "'\\''")}'`);
    lines.push(`file '${wipes[i].replace(/'/g, "'\\''")}'`);
  }
  fs.writeFileSync(listFile, lines.join('\n'));

  const master = path.join(OUT, `${args.name}-${W}x${H}.mp4`);
  await run(['-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', master],
            'concat');

  // Optional music bed, looped and faded across the whole loop.
  let finalMaster = master;
  if (args.audio) {
    if (!fs.existsSync(args.audio)) throw new Error(`audio file not found: ${args.audio}`);
    const withMusic = path.join(OUT, `${args.name}-${W}x${H}-music.mp4`);
    const total = (await probe(master)).dur || stats.totalSeconds;
    await run([
      '-i', master, '-stream_loop', '-1', '-i', args.audio,
      '-filter_complex', `[1:a]afade=t=in:st=0:d=2,afade=t=out:st=${(total - 3).toFixed(2)}:d=3,volume=0.55[a]`,
      '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
      '-t', total.toFixed(3), '-movflags', '+faststart', withMusic,
    ], 'music');
    finalMaster = withMusic;
  }

  // Optional landscape wrap for players that will not output a portrait signal.
  if (args.wrap !== 'none') {
    const tp = args.wrap === 'cw' ? 'transpose=1' : 'transpose=2';
    const wrapped = path.join(OUT, `${args.name}-landscape-${args.wrap}.mp4`);
    await run([
      '-i', finalMaster, '-vf', `${tp},setsar=1`,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', String(P.crf), '-pix_fmt', 'yuv420p',
      '-r', String(FPS), '-profile:v', 'high', '-c:a', 'copy', '-movflags', '+faststart', wrapped,
    ], 'wrap');
    console.log(`\n  landscape wrap → ${path.relative(ROOT, wrapped)}`);
  }

  const info = await probe(finalMaster);
  const mins = Math.floor(info.dur / 60), secs = Math.round(info.dur % 60);
  const sizeMb = (fs.statSync(finalMaster).size / 1e6).toFixed(1);

  console.log(`\n  ✓ ${path.relative(ROOT, finalMaster)}`);
  console.log(`    ${mins}m ${String(secs).padStart(2, '0')}s · ${W}x${H} · ${sizeMb} MB · seamless loop\n`);

  fs.writeFileSync(path.join(OUT, `${args.name}-runsheet.json`), JSON.stringify({
    builtFor: 'SuperZoo 2026 booth screen',
    master: path.basename(finalMaster),
    resolution: `${W}x${H}`, fps: FPS, durationSeconds: info.dur,
    transition: { name: 'gold swoosh wipe', frames: trans.FRAMES, seconds: TRANS_DUR },
    stats, footageRequirement: req,
    scenes: scenes.map((s, i) => ({
      i, type: s.type,
      label: s.type === 'product' ? s.product.id
           : s.type === 'beat' ? s.beat.id
           : s.type === 'clip' ? path.basename(s.file)
           : s.type === 'slate' ? s.slot.replace('\n', ' ') : s.type,
      overlay: s.overlay || null, seconds: s.dur,
    })),
  }, null, 2));

  if (!args.keepWork) fs.rmSync(path.join(segDir), { recursive: true, force: true });
}

main().catch(e => { console.error(`\n✗ ${e.message}\n`); process.exit(1); });
