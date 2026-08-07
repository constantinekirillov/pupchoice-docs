'use strict';
/**
 * Pup Choice motion brand kit — derived from the SuperZoo 2026 trade-show brochure.
 * Every card and transition in this project pulls its colours, type and furniture
 * from here, so the whole 12-minute loop stays visually identical to the print piece.
 */
const fs = require('fs');
const path = require('path');

const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');

const COLOR = {
  bg: '#241309',          // deep espresso — brochure field colour
  bgDeep: '#1A0D06',      // vignette edge
  surface: '#33200F',     // card fill
  surfaceHi: '#3E2814',   // raised card fill
  border: 'rgba(255,198,41,0.16)',
  yellow: '#FFC629',      // primary brand gold
  yellowHi: '#FFD75E',    // gradient top
  yellowLo: '#F0A800',    // gradient bottom
  white: '#FFFFFF',
  muted: '#C6B2A0',       // warm grey body copy
  mutedDim: '#9A8474',
};

const FONT_FILES = {
  800: 'Poppins-ExtraBold.ttf',
  700: 'Poppins-Bold.ttf',
  600: 'Poppins-SemiBold.ttf',
  500: 'Poppins-Medium.ttf',
  400: 'Poppins-Regular.ttf',
};

let _fontCss = null;
/** Inline every Poppins weight as base64 so Chromium never falls back to a serif. */
function fontFaceCss() {
  if (_fontCss) return _fontCss;
  _fontCss = Object.entries(FONT_FILES).map(([weight, file]) => {
    const b64 = fs.readFileSync(path.join(FONT_DIR, file)).toString('base64');
    return `@font-face{font-family:'Poppins';font-style:normal;font-weight:${weight};` +
           `src:url(data:font/ttf;base64,${b64}) format('truetype');}`;
  }).join('\n');
  return _fontCss;
}

/** Single paw glyph, used for the tiled background pattern and bullet icons. */
function pawPath() {
  return 'M50 62c-11 0-20 7-20 16 0 8 9 13 20 13s20-5 20-13c0-9-9-16-20-16z' +
         'M27 45c-6 0-10 6-9 13 1 6 6 11 12 10 6 0 10-6 9-13-1-6-6-11-12-10z' +
         'M73 45c-6-1-11 4-12 10-1 7 3 13 9 13 6 1 11-4 12-10 1-7-3-12-9-13z' +
         'M40 26c-6 0-10 6-10 13s5 12 10 12 10-5 10-12-4-13-10-13z' +
         'M60 26c-6 0-10 6-10 13s4 12 10 12 10-5 10-12-5-13-10-13z';
}

/** Tiled paw-print field — the brochure's background texture. */
function pawFieldCss(opacity = 0.055, tile = 300) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${tile}' height='${tile}' viewBox='0 0 ${tile} ${tile}'>` +
    `<g fill='${COLOR.yellow}'>` +
    `<g transform='translate(20,26) rotate(-18) scale(0.62)'><path d='${pawPath()}'/></g>` +
    `<g transform='translate(178,96) rotate(24) scale(0.46)'><path d='${pawPath()}'/></g>` +
    `<g transform='translate(84,168) rotate(-8) scale(0.55)'><path d='${pawPath()}'/></g>` +
    `<g transform='translate(226,232) rotate(38) scale(0.4)'><path d='${pawPath()}'/></g>` +
    `</g></svg>`;
  return `background-image:url("data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}");` +
         `background-repeat:repeat;background-size:${tile}px ${tile}px;opacity:${opacity};`;
}

/**
 * The Pup Choice laurel mark, rebuilt in SVG.
 * NOTE: this is a faithful stand-in, not the production logo file. Drop the real
 * artwork at assets/logo.svg and it will be used instead (see logoMark()).
 */
function laurelSvg(size = 150, ring = COLOR.yellow, compact = false) {
  const laurel = Array.from({ length: 34 }, (_, i) => {
    const a = (i / 34) * Math.PI * 2 - Math.PI / 2;
    const x = 100 + Math.cos(a) * 86, y = 100 + Math.sin(a) * 86;
    const rot = (a * 180) / Math.PI + 90;
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3.1" ry="7.4" ` +
           `transform="rotate(${rot.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }).join('');

  // A dog-head silhouette, centred in the ring.
  const head = `<g transform="translate(100,${compact ? 100 : 92}) scale(${compact ? 0.62 : 0.55})">
      <path d="M-46-38l14 26c8-8 20-13 32-13s24 5 32 13l14-26c3-6 12-3 11 4l-6 44c0 30-23 52-51 52S-51 40-51 10l-6-44c-1-7 8-10 11-4z"/>
      <circle cx="-18" cy="10" r="7" fill="${COLOR.bg}"/><circle cx="18" cy="10" r="7" fill="${COLOR.bg}"/>
      <path d="M0 30c-7 0-12 4-12 9s5 8 12 8 12-3 12-8-5-9-12-9z" fill="${COLOR.bg}"/>
    </g>`;

  const wordmark = compact ? '' : `
      <text x="100" y="160" font-family="Poppins,sans-serif" font-size="17" font-weight="700"
            text-anchor="middle" letter-spacing="1.8">PUP CHOICE</text>
      <g transform="translate(100,174)">
        ${[-24, -12, 0, 12, 24].map(dx =>
          `<path transform="translate(${dx},0) scale(0.42)" d="M0-9 2.6-3.2 9-2.6 4.2 1.7 5.6 8 0 4.8-5.6 8-4.2 1.7-9-2.6-2.6-3.2z"/>`).join('')}
      </g>`;

  return `<svg width="${size}" height="${size}" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
    <circle cx="100" cy="100" r="86" fill="none" stroke="${ring}" stroke-width="6"/>
    <circle cx="100" cy="100" r="73" fill="none" stroke="${ring}" stroke-width="2.2" opacity="0.6"/>
    <g fill="${ring}">${laurel}${head}${wordmark}</g>
  </svg>`;
}

/**
 * The real logo, or nothing.
 *
 * Drop the production artwork at assets/logo.svg (or .png) and it is used everywhere.
 * If it is absent we render NOTHING — a stand-in mark is worse than no mark, because
 * it looks settled and ships a logo that isn't the brand's. `laurelSvg` above is kept
 * only for layout tests; it is deliberately not wired in here.
 */
function logoMark(size = 150) {
  const dir = path.join(__dirname, '..', 'assets');
  for (const [file, mime] of [['logo.svg', 'image/svg+xml'], ['logo.png', 'image/png']]) {
    const p = path.join(dir, file);
    if (fs.existsSync(p)) {
      const raw = fs.readFileSync(p).toString('base64');
      return `<img src="data:${mime};base64,${raw}" ` +
             `style="width:${size}px;height:${size}px;object-fit:contain"/>`;
    }
  }
  return '';
}

/** True when real logo artwork is present, so layouts can close up the gap. */
function hasLogo() {
  const dir = path.join(__dirname, '..', 'assets');
  return ['logo.svg', 'logo.png'].some(f => fs.existsSync(path.join(dir, f)));
}

/** Base page chrome shared by every card: field colour, vignette, paw texture. */
function baseCss(W, H) {
  return `
  ${fontFaceCss()}
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:${W}px;height:${H}px;overflow:hidden}
  body{font-family:'Poppins',sans-serif;background:${COLOR.bg};color:${COLOR.white};
       -webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
  .field{position:absolute;inset:0;background:
     radial-gradient(120% 70% at 50% 32%, #33200F 0%, ${COLOR.bg} 55%, ${COLOR.bgDeep} 100%);}
  .paws{position:absolute;inset:0;${pawFieldCss()}}
  .stage{position:absolute;inset:0;display:flex;flex-direction:column}
  .eyebrow{font-weight:700;letter-spacing:.34em;text-transform:uppercase;color:${COLOR.yellow}}
  .amber{color:${COLOR.yellow}}
  `;
}

module.exports = {
  COLOR, FONT_FILES, fontFaceCss, pawPath, pawFieldCss,
  laurelSvg, logoMark, hasLogo, baseCss,
};
