'use strict';
/**
 * HTML templates for every full-screen card in the loop.
 * Each exported function returns a complete HTML document sized to W x H;
 * render-cards.js screenshots them through Chromium at the master resolution.
 */
const fs = require('fs');
const path = require('path');
const { COLOR, baseCss, logoMark, hasLogo, pawPath } = require('./brand');

const MEDIA = path.join(__dirname, '..', 'media');

/**
 * Yellow benefit glyphs echoing the brochure's icon set.
 * `fill: true` icons are drawn as solid shapes; the rest are stroked outlines.
 */
const ICONS = {
  joint: {   // bone
    fill: true,
    body: '<rect x="26" y="46" width="54" height="14" rx="7"/>' +
          '<circle cx="27" cy="44" r="12"/><circle cx="27" cy="62" r="12"/>' +
          '<circle cx="79" cy="44" r="12"/><circle cx="79" cy="62" r="12"/>',
  },
  bacon: {
    body: '<path d="M16 74c10 2 16-6 20-16s10-18 20-16 16 10 26 6"/>' +
          '<path d="M14 60c10 2 16-6 20-16s10-18 20-16 16 10 26 6"/>',
  },
  coat: {    // shine / sparkle
    body: '<circle cx="53" cy="53" r="15"/>' +
          '<path d="M53 20v9m0 48v9m33-33h-9m-48 0h-9m56-23l-6 6M36 70l-6 6m0-46l6 6m34 34l6 6"/>',
  },
  gut: {     // stomach
    body: '<path d="M40 20v14c0 10 26 6 26 20s-24 12-24 24c0 6 5 9 10 9"/><path d="M31 20h18"/>',
  },
  urinary: { fill: true, body: '<path d="M53 20C38 34 30 45 30 55a23 23 0 0046 0c0-10-8-21-23-35z"/>' },
  fish: {
    body: '<path d="M16 53c14-17 33-25 49-25 11 0 18 5 23 9-5 4-12 9-23 9"/>' +
          '<path d="M16 53c14 17 33 25 49 25 11 0 18-5 23-9-5-4-12-9-23-9"/>' +
          '<circle cx="70" cy="46" r="3.4" fill="currentColor" stroke="none"/>',
  },
  turkey: {
    body: '<path d="M53 80c-17 0-29-11-29-25 0-13 11-23 25-23 4-8 12-13 21-11-3 6-1 13 3 17 8 5 12 13 12 21 0 13-13 21-32 21z"/>' +
          '<path d="M42 80v9m24-9v9"/>',
  },
  paw: { fill: true, body: `<path d="${pawPath()}"/>` },
};

function icon(name, size = 106, stroke = 6.5) {
  const spec = ICONS[name] || ICONS.paw;
  const paint = spec.fill
    ? `fill="${COLOR.yellow}" stroke="none"`
    : `fill="none" stroke="${COLOR.yellow}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 106 106" ${paint}
    style="color:${COLOR.yellow};flex:none">${spec.body}</svg>`;
}

/**
 * The signature "spotlight" — a yellow panel with rounded top corners and the
 * brochure's swooping curved bottom edge. Product jars sit on top of it.
 */
function spotlightSvg(w, h) {
  const r = Math.round(w * 0.062);
  // Rounded top, then a single smooth sweep across the bottom that sits lowest
  // just left of centre and rises to the right — the brochure's swoosh tail.
  const d = [
    `M${r} 0`, `L${w - r} 0`, `Q${w} 0 ${w} ${r}`,
    `L${w} ${h * 0.56}`,
    `C${w * 0.66} ${h * 0.95} ${w * 0.30} ${h * 1.02} 0 ${h * 0.82}`,
    `L0 ${r}`, `Q0 0 ${r} 0`, 'Z',
  ].join(' ');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0" stop-color="${COLOR.yellowHi}"/><stop offset="1" stop-color="${COLOR.yellowLo}"/>
    </linearGradient></defs>
    <path d="${d}" fill="url(#g)"/></svg>`;
}

/** Product jar render if the team dropped one in media/products/<id>.png. */
function jarImage(id) {
  const p = path.join(MEDIA, 'products', `${id}.png`);
  if (!fs.existsSync(p)) return null;
  return `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
}

const shell = (W, H, css, body) => `<!doctype html><html><head><meta charset="utf-8">
<style>${baseCss(W, H)}${css}</style></head><body>
<div class="field"></div><div class="paws"></div><div class="stage">${body}</div></body></html>`;

/* ------------------------------------------------------------------ cards -- */

/** The hero slogan card. Opens the loop and repeats as a brand beat. */
function sloganCard(W, H, { SLOGAN, SHOW }) {
  const css = `
  .wrap{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 ${W * 0.09}px;text-align:center}
  .mark{margin-bottom:${H * 0.045}px}
  h1{font-weight:800;font-size:${W * 0.108}px;line-height:1.06;letter-spacing:-0.015em}
  .url{position:absolute;bottom:${H * 0.055}px;width:100%;text-align:center;
       font-size:${W * 0.030}px;font-weight:600;color:${COLOR.yellow};letter-spacing:.16em}`;
  return shell(W, H, css, `
    <div class="wrap">
      ${hasLogo() ? `<div class="mark">${logoMark(W * 0.20)}</div>` : ''}
      <h1>${SLOGAN.top}<br>${SLOGAN.bottom} <span class="amber">${SLOGAN.accent}</span></h1>
    </div>
    <div class="url">${SHOW.url}</div>`);
}

/** Brochure-style product card: spotlight + jar, name, flavour, one-liner. */
function productCard(W, H, p) {
  const sw = W * 0.78, sh = H * 0.40;
  const jar = jarImage(p.id);
  const css = `
  .top{padding:${H * 0.055}px ${W * 0.08}px 0;display:flex;align-items:center;gap:${W * 0.03}px}
  .top .eb{font-size:${W * 0.026}px}
  .spot{margin:${H * 0.035}px auto 0;position:relative;width:${sw}px;height:${sh}px}
  /* jar sits in the upper band — the swoosh curves away beneath it */
  .spot .jar{position:absolute;left:0;right:0;top:0;height:78%;display:flex;align-items:center;justify-content:center}
  .spot .jar img{max-width:74%;max-height:94%;object-fit:contain;filter:drop-shadow(0 24px 40px rgba(0,0,0,.45))}
  .ph{font-size:${W * 0.026}px;font-weight:700;color:rgba(36,19,9,.55);text-align:center;line-height:1.55;letter-spacing:.06em}
  .meta{padding:${H * 0.040}px ${W * 0.075}px 0;text-align:center}
  h2{font-weight:800;font-size:${W * 0.080}px;line-height:1.08;letter-spacing:-0.01em;white-space:pre-line}
  .flavor{margin-top:${H * 0.015}px;font-size:${W * 0.038}px;font-weight:600;color:${COLOR.yellow};letter-spacing:.04em}
  .brief{margin-top:${H * 0.028}px;display:flex;align-items:center;justify-content:center;gap:${W * 0.028}px;text-align:left}
  .brief p{font-size:${W * 0.038}px;font-weight:500;color:${COLOR.muted};line-height:1.34;max-width:${W * 0.60}px}
  .badge{position:absolute;z-index:5;top:${H * 0.128}px;right:${W * 0.055}px;max-width:${W * 0.40}px;
         background:linear-gradient(135deg,${COLOR.yellowHi},${COLOR.yellowLo});
         color:#241309;border-radius:${W * 0.020}px;padding:${H * 0.012}px ${W * 0.030}px;text-align:center;
         box-shadow:0 12px 30px rgba(0,0,0,.5)}
  .badge b{display:block;font-size:${W * 0.023}px;font-weight:800;letter-spacing:.05em;white-space:nowrap}
  .badge span{display:block;font-size:${W * 0.018}px;font-weight:600;opacity:.72;white-space:nowrap}
  .facts{position:absolute;bottom:${H * 0.052}px;left:0;right:0;display:flex;padding:0 ${W * 0.055}px;gap:${W * 0.025}px}
  .facts div{flex:1 1 0;min-width:0;font-size:${W * 0.023}px;font-weight:600;color:${COLOR.mutedDim};
             letter-spacing:.03em;text-align:center;line-height:1.35}`;

  const jarBlock = jar
    ? `<img src="${jar}"/>`
    : `<div class="ph">JAR RENDER<br>media/products/${p.id}.png</div>`;

  return shell(W, H, css, `
    <div class="top">${hasLogo() ? logoMark(W * 0.085) : ''}<div class="eyebrow eb">The range</div></div>
    ${p.badge ? `<div class="badge"><b>${p.badge.label}</b><span>${p.badge.source}</span></div>` : ''}
    <div class="spot">${spotlightSvg(sw, sh)}<div class="jar">${jarBlock}</div></div>
    <div class="meta">
      <h2>${p.name}</h2>
      <div class="flavor">${p.flavor.toUpperCase()}</div>
      <div class="brief">${icon(p.icon, W * 0.085)}<p>${p.brief}</p></div>
    </div>
    <div class="facts">${p.facts.map(f => `<div>${f}</div>`).join('')}</div>`);
}

/** Four-up numbers card (ratings, credentials). */
function statsCard(W, H, beat) {
  const css = `
  .wrap{flex:1;display:flex;flex-direction:column;justify-content:center;padding:0 ${W * 0.075}px}
  .eb{font-size:${W * 0.030}px;text-align:center;margin-bottom:${H * 0.045}px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:${W * 0.045}px}
  .cell{background:${COLOR.surface};border:2px solid ${COLOR.border};border-radius:${W * 0.045}px;
        padding:${H * 0.038}px ${W * 0.03}px;text-align:center}
  .big{font-size:${W * 0.115}px;font-weight:800;color:${COLOR.yellow};line-height:1}
  .small{margin-top:${H * 0.008}px;font-size:${W * 0.030}px;font-weight:700;letter-spacing:.10em}
  .sub{margin-top:${H * 0.010}px;font-size:${W * 0.026}px;font-weight:500;color:${COLOR.mutedDim};line-height:1.35}
  .mark{position:absolute;bottom:${H * 0.05}px;width:100%;display:flex;justify-content:center}`;
  return shell(W, H, css, `
    <div class="wrap">
      <div class="eyebrow eb">${beat.eyebrow}</div>
      <div class="grid">${beat.items.map(i => `
        <div class="cell"><div class="big">${i.big}</div>
        <div class="small">${i.small}</div><div class="sub">${i.sub}</div></div>`).join('')}</div>
    </div>
    ${hasLogo() ? `<div class="mark">${logoMark(W * 0.105)}</div>` : ''}`);
}

/** Big statement card — a single idea, brochure headline treatment. */
function statementCard(W, H, beat) {
  const css = `
  .wrap{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 ${W * 0.085}px;text-align:center}
  .eb{font-size:${W * 0.030}px;margin-bottom:${H * 0.035}px}
  h2{font-weight:800;font-size:${W * 0.092}px;line-height:1.10;letter-spacing:-0.012em}
  h2 .last{color:${COLOR.yellow}}
  .rule{width:${W * 0.16}px;height:${H * 0.006}px;background:${COLOR.yellow};border-radius:99px;margin:${H * 0.038}px 0}
  .sub{font-size:${W * 0.031}px;font-weight:500;color:${COLOR.muted};letter-spacing:.05em}
  .mark{position:absolute;bottom:${H * 0.05}px;width:100%;display:flex;justify-content:center}`;
  const lines = beat.lines.map((l, i) =>
    i === beat.lines.length - 1 ? `<span class="last">${l}</span>` : l).join('<br>');
  return shell(W, H, css, `
    <div class="wrap">
      <div class="eyebrow eb">${beat.eyebrow}</div>
      <h2>${lines}</h2>
      <div class="rule"></div>
      <div class="sub">${beat.sub}</div>
    </div>
    ${hasLogo() ? `<div class="mark">${logoMark(W * 0.105)}</div>` : ''}`);
}

/**
 * Closing card.
 *
 * Deliberately NOT a booth number or a "come say hello" — this screen plays at the
 * booth, so the viewer is already standing in front of it. The last card instead
 * names the thing a buyer would actually walk away and act on.
 */
function closerCard(W, H, { SHOW, CLOSER }) {
  const css = `
  .wrap{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 ${W * 0.085}px}
  .mark{margin-bottom:${H * 0.04}px}
  .eb{font-size:${W * 0.030}px;margin-bottom:${H * 0.032}px}
  h2{font-weight:800;font-size:${W * 0.092}px;line-height:1.10;letter-spacing:-0.012em}
  h2 .last{color:${COLOR.yellow}}
  .rule{width:${W * 0.16}px;height:${H * 0.006}px;background:${COLOR.yellow};border-radius:99px;margin:${H * 0.040}px 0}
  .sub{font-size:${W * 0.031}px;font-weight:500;color:${COLOR.muted};letter-spacing:.04em;line-height:1.5;max-width:${W * 0.78}px}
  .url{position:absolute;bottom:${H * 0.055}px;width:100%;text-align:center;font-size:${W * 0.034}px;
       font-weight:700;color:${COLOR.yellow};letter-spacing:.16em}`;
  const lines = CLOSER.lines.map((l, i) =>
    i === CLOSER.lines.length - 1 ? `<span class="last">${l}</span>` : l).join('<br>');
  return shell(W, H, css, `
    <div class="wrap">
      ${hasLogo() ? `<div class="mark">${logoMark(W * 0.17)}</div>` : ''}
      <div class="eyebrow eb">${CLOSER.eyebrow}</div>
      <h2>${lines}</h2>
      <div class="rule"></div>
      <div class="sub">${CLOSER.sub}</div>
    </div>
    <div class="url">${SHOW.url}</div>`);
}

/**
 * Lower-third overlay burned over UGC clips. Transparent background so it can be
 * composited onto footage by ffmpeg.
 */
function overlayCard(W, H, text, kicker) {
  const css = `
  html,body{background:transparent}
  .field,.paws{display:none}
  .scrim{position:absolute;left:0;right:0;bottom:0;height:${H * 0.40}px;
         background:linear-gradient(to top, rgba(26,13,6,.92) 12%, rgba(26,13,6,.68) 46%, rgba(26,13,6,0) 100%)}
  .low{position:absolute;left:${W * 0.075}px;right:${W * 0.075}px;bottom:${H * 0.085}px}
  .kick{display:inline-block;background:linear-gradient(135deg,${COLOR.yellowHi},${COLOR.yellowLo});color:#241309;
        font-size:${W * 0.026}px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;
        padding:${H * 0.009}px ${W * 0.030}px;border-radius:${W * 0.014}px;margin-bottom:${H * 0.020}px}
  p{font-size:${W * 0.058}px;font-weight:700;line-height:1.20;letter-spacing:-0.008em;
    text-shadow:0 4px 18px rgba(0,0,0,.6)}
  .bar{margin-top:${H * 0.022}px;width:${W * 0.14}px;height:${H * 0.005}px;background:${COLOR.yellow};border-radius:99px}`;
  return shell(W, H, css, `
    <div class="scrim"></div>
    <div class="low">${kicker ? `<div class="kick">${kicker}</div>` : ''}<p>${text}</p><div class="bar"></div></div>`);
}

/**
 * Stand-in slate used wherever a UGC clip belongs but no footage has been dropped in.
 * Keeps the demo cut full-length and correctly timed so the edit can be approved
 * before the footage exists.
 */
function slateCard(W, H, { slot, product, overlay, seconds }) {
  const css = `
  .field{background:repeating-linear-gradient(45deg,#2C1A0D 0 40px,#241309 40px 80px)}
  .wrap{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 ${W * 0.09}px;text-align:center}
  .tag{font-size:${W * 0.030}px;font-weight:800;letter-spacing:.20em;color:${COLOR.yellow};margin-bottom:${H * 0.03}px}
  .slot{font-size:${W * 0.072}px;font-weight:800;line-height:1.12;margin-bottom:${H * 0.022}px}
  .for{font-size:${W * 0.032}px;font-weight:600;color:${COLOR.muted};letter-spacing:.05em}
  .box{margin-top:${H * 0.05}px;border:3px dashed ${COLOR.border};border-radius:${W * 0.04}px;
       padding:${H * 0.030}px ${W * 0.05}px}
  .box .lbl{font-size:${W * 0.024}px;font-weight:700;letter-spacing:.16em;color:${COLOR.mutedDim};margin-bottom:${H * 0.014}px}
  .box .txt{font-size:${W * 0.040}px;font-weight:700;color:${COLOR.white};line-height:1.3}
  .dur{position:absolute;bottom:${H * 0.055}px;width:100%;text-align:center;font-size:${W * 0.028}px;
       font-weight:600;color:${COLOR.mutedDim};letter-spacing:.10em}`;
  return shell(W, H, css, `
    <div class="wrap">
      <div class="tag">UGC SLOT</div>
      <div class="slot">${slot}</div>
      <div class="for">${product}</div>
      ${overlay ? `<div class="box"><div class="lbl">OVERLAY BURNED HERE</div><div class="txt">${overlay}</div></div>` : ''}
    </div>
    <div class="dur">${seconds.toFixed(1)}s — drop a clip in media/ugc/ to replace</div>`);
}

module.exports = {
  sloganCard, productCard, statsCard, statementCard, closerCard,
  overlayCard, slateCard, spotlightSvg, icon,
};
