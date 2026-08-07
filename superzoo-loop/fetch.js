#!/usr/bin/env node
'use strict';
/**
 * Pull the source UGC listed in content/sources.json out of Google Drive into
 * media/source/. Files already present are skipped, so this is safe to re-run.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const pexec = promisify(execFile);

const ROOT = __dirname;
const DEST = path.join(ROOT, 'media', 'source');
const { clips } = require('./content/sources.json');

const CONCURRENCY = 8;

async function fetchOne(c) {
  const file = path.join(DEST, `${c.product}__${c.name}.mp4`);
  if (fs.existsSync(file) && fs.statSync(file).size > 100000) return { ...c, file, cached: true };
  const url = `https://drive.google.com/uc?export=download&id=${c.id}`;
  await pexec('curl', ['-sS', '-L', '--max-time', '300', '--retry', '3', '-o', file, url],
              { maxBuffer: 1 << 24 });
  const size = fs.existsSync(file) ? fs.statSync(file).size : 0;
  if (size < 100000) throw new Error(`${c.name}: got ${size} bytes (not a video?)`);
  return { ...c, file, size };
}

(async () => {
  fs.mkdirSync(DEST, { recursive: true });
  let done = 0, failed = [];
  const queue = [...clips];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) {
      const c = queue.shift();
      try {
        const r = await fetchOne(c);
        done++;
        process.stdout.write(`\r  ${done}/${clips.length} downloaded`);
      } catch (e) {
        failed.push(`${c.name}: ${e.message.slice(0, 120)}`);
      }
    }
  }));
  console.log(`\n  ${done} ok, ${failed.length} failed`);
  failed.forEach(f => console.log(`    ✗ ${f}`));
})();
