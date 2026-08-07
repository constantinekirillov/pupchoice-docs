'use strict';
/**
 * Chromium-backed still renderer. Every card and every transition frame is a
 * screenshot of an HTML document, which is what keeps the motion piece pixel-consistent
 * with the printed brochure instead of an approximation drawn in ffmpeg.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');

// The pre-installed browser in this environment; Playwright's own download is disabled.
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  '/opt/pw-browsers/chromium/chrome-linux/chrome',
];

function chromePath() {
  for (const c of CHROME_CANDIDATES) if (c && fs.existsSync(c)) return c;
  return undefined;   // fall back to Playwright's managed browser
}

class Renderer {
  constructor(W, H, outDir) {
    this.W = W; this.H = H; this.outDir = outDir;
    this.cache = new Map();               // html hash -> file path, so repeats are free
    fs.mkdirSync(outDir, { recursive: true });
  }

  async open() {
    this.browser = await chromium.launch({
      executablePath: chromePath(),
      args: ['--no-sandbox', '--disable-lcd-text', '--force-color-profile=srgb'],
    });
    this.page = await this.browser.newPage({
      viewport: { width: this.W, height: this.H },
      deviceScaleFactor: 1,
    });
  }

  async close() { if (this.browser) await this.browser.close(); }

  /**
   * Screenshot an HTML document to PNG, memoised on content hash.
   * @param {string} html
   * @param {string} name  filename stem (a hash suffix is appended)
   * @param {boolean} transparent  omit the background (for overlays / wipe frames)
   */
  async shot(html, name, transparent = false) {
    const key = crypto.createHash('sha1').update(html).digest('hex').slice(0, 10);
    if (this.cache.has(key)) return this.cache.get(key);

    const file = path.join(this.outDir, `${name}-${key}.png`);
    if (!fs.existsSync(file)) {
      await this.page.setContent(html, { waitUntil: 'load' });
      await this.page.evaluate(() => document.fonts.ready);
      await this.page.screenshot({ path: file, omitBackground: transparent });
    }
    this.cache.set(key, file);
    return file;
  }
}

module.exports = { Renderer, chromePath };
