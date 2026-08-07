'use strict';
/**
 * The Pup Choice "swoosh wipe" — the one transition used at every single cut.
 *
 * A gold panel with the brochure's curved leading edge sweeps up the frame, covers
 * it completely at the halfway frame, then continues off the top to reveal the next
 * scene. Because it fully covers at the midpoint, the hard cut hides behind it —
 * which is why the same asset works between any two scenes, in any order.
 *
 * Frames are transparent PNGs so ffmpeg can composite them over live footage.
 */
const { COLOR, pawPath } = require('./brand');

// Must be EVEN so each half is a whole number of frames — the builder cuts the
// transition in two and concatenates a tail and a head, which needs frame alignment.
const FRAMES = 22;          // 22 frames @ 30fps = 0.733s
const COVER_INDEX = 11;     // frames 10 and 11 are fully gold; the cut lands between them

/** Subtle paw texture printed on the gold panel so the wipe still reads as brand. */
function pawTexture(W, H) {
  const tile = Math.round(W * 0.28);
  const inner = `<g fill="#241309" opacity="0.085">
    <g transform="translate(${tile * 0.10},${tile * 0.12}) rotate(-16) scale(${(tile / 100) * 0.55})"><path d="${pawPath()}"/></g>
    <g transform="translate(${tile * 0.62},${tile * 0.48}) rotate(22) scale(${(tile / 100) * 0.42})"><path d="${pawPath()}"/></g>
    <g transform="translate(${tile * 0.28},${tile * 0.74}) rotate(-6) scale(${(tile / 100) * 0.48})"><path d="${pawPath()}"/></g>
  </g>`;
  return `<pattern id="paws" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse">${inner}</pattern>`;
}

/**
 * Build the SVG for one frame of the wipe.
 * @param {number} t progress 0..1 across the whole transition
 */
function frameSvg(W, H, t) {
  const bulge = H * 0.085;             // how much the leading edge curves
  const over = H * 0.18;               // travel past the frame edge so corners clear
  let d;

  if (t <= 0.5) {
    // Cover phase: curved top edge rises from below; panel fills downward.
    const p = t / 0.5;                                  // 0 -> 1
    const y = H + over - p * (H + over * 2);            // H+over -> -over
    d = `M0 ${y} Q ${W / 2} ${y - bulge} ${W} ${y} L ${W} ${H + over} L 0 ${H + over} Z`;
  } else {
    // Reveal phase: the same curved edge continues up; panel fills upward.
    const p = (t - 0.5) / 0.5;                          // 0 -> 1
    const y = H + over - p * (H + over * 2);            // H+over -> -over
    d = `M0 ${y} Q ${W / 2} ${y - bulge} ${W} ${y} L ${W} ${-over} L 0 ${-over} Z`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="gold" x1="0" y1="0" x2="0.3" y2="1">
        <stop offset="0" stop-color="${COLOR.yellowHi}"/>
        <stop offset="1" stop-color="${COLOR.yellowLo}"/>
      </linearGradient>
      ${pawTexture(W, H)}
    </defs>
    <path d="${d}" fill="url(#gold)"/>
    <path d="${d}" fill="url(#paws)"/>
    <path d="${d}" fill="none" stroke="#241309" stroke-width="${Math.max(2, W * 0.0045)}" opacity="0.30"/>
  </svg>`;
}

/** Full HTML document for one transition frame (transparent background). */
function frameHtml(W, H, t) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{margin:0;padding:0}html,body{width:${W}px;height:${H}px;overflow:hidden;background:transparent}
  </style></head><body>${frameSvg(W, H, t)}</body></html>`;
}

module.exports = { FRAMES, COVER_INDEX, frameHtml, frameSvg };
