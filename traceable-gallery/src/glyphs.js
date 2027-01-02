/* =============================================================================
 * glyphs.js — LETTERS FOR THE STAMP TOOL
 *
 * A 5×7 dot-matrix face for small grids, where a browser font would turn to mush.
 * It is a stencil for the user's own text, like a keyboard. No image in the
 * archive depends on it. Each character is five columns, lowest bit at the top.
 * ========================================================================== */

const Glyphs = (() => {
  'use strict';
  const HEX =
    '0000000000' + '00005f0000' + '0007000700' + '147f147f14' + '242a7f2a12' + '2313086462' + '3649562050' + '0008070300' + // space ! " # $ % & '
    '001c224100' + '0041221c00' + '2a1c7f1c2a' + '08083e0808' + '0080703000' + '0808080808' + '0000606000' + '2010080402' + // ( ) * + , - . /
    '3e5149453e' + '00427f4000' + '7249494946' + '2141494d33' + '1814127f10' + '2745454539' + '3c4a494931' + '4121110907' + // 0-7
    '3649494936' + '464949291e' + '0000140000' + '0040340000' + '0008142241' + '1414141414' + '0041221408' + '0201590906' + // 8 9 : ; < = > ?
    '3e415d594e' + '7c1211127c' + '7f49494936' + '3e41414122' + '7f4141413e' + '7f49494941' + '7f09090901' + '3e41415173' + // @ A-G
    '7f0808087f' + '00417f4100' + '2040413f01' + '7f08142241' + '7f40404040' + '7f021c027f' + '7f0408107f' + '3e4141413e' + // H-O
    '7f09090906' + '3e4151215e' + '7f09192946' + '2649494932' + '01017f0101' + '3f4040403f' + '1f2040201f' + '3f4038403f' + // P-W
    '6314081463' + '0304780403' + '6159494d43' + '007f414141' + '0204081020' + '004141417f' + '0402010204' + '4040404040' + // X Y Z [ \ ] ^ _
    '0003070800' + '2054547840' + '7f28444438' + '3844444428' + '384444287f' + '3854545418' + '00087e0902' + '18a4a49c78' + // ` a-g
    '7f08040478' + '00447d4000' + '2040403d00' + '7f10284400' + '00417f4000' + '7c04780478' + '7c08040478' + '3844444438' + // h-o
    'fc18242418' + '18242418fc' + '7c08040408' + '4854545424' + '04043f4424' + '3c4040207c' + '1c2040201c' + '3c4030403c' + // p-w
    '4428102844' + '4c9090907c' + '4464544c44' + '0008364100' + '0000770000' + '0041360800' + '0201020402';                   // x y z { | } ~

  /** Does the dot-matrix face have every character of this text? @param {string} text */
  const covers = (text) => [...text].every((c) => c === '\n' || (c >= ' ' && c <= '~'));

  /** @param {string} ch @returns {number[]} five columns of eight bits */
  const columns = (ch) => {
    const at = (ch.charCodeAt(0) - 32) * 10;
    return [0, 1, 2, 3, 4].map((i) => parseInt(HEX.substr(at + 2 * i, 2), 16));
  };

  /**
   * Break text into lines so that the letters can be as large as possible. Scale 0
   * means it does not fit the grid even at one pixel per dot.
   * @param {string} text @param {number} N
   */
  function layout(text, N) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    let best = { scale: 0, lines: [words.join(' ')] };
    for (let breaks = 0; breaks < Math.min(words.length, 6); breaks++) {
      // Split into breaks+1 lines, as even as a greedy fill can make them.
      const want = Math.ceil(words.join(' ').length / (breaks + 1));
      /** @type {string[]} */
      const lines = [];
      for (const w of words) {
        const tail = lines[lines.length - 1];
        if (tail !== undefined && (tail.length + 1 + w.length <= want || lines.length > breaks)) lines[lines.length - 1] = `${tail} ${w}`;
        else lines.push(w);
      }
      const cols = Math.max(...lines.map((l) => l.length)) * 6 - 1, rows = lines.length * 9 - 2;
      const scale = Math.floor(Math.min(N / cols, N / rows));
      if (scale > best.scale) best = { scale, lines };
    }
    return best;
  }

  /** The text as a stencil of 0/1, centered on an N×N grid. @param {string} text @param {number} N */
  function stencil(text, N) {
    const out = new Uint8Array(N * N), best = layout(text, N), scale = Math.max(1, best.scale);
    if (!text.trim()) return out;
    const y0 = Math.floor((N - (best.lines.length * 9 - 2) * scale) / 2);
    best.lines.forEach((line, row) => {
      const x0 = Math.floor((N - (line.length * 6 - 1) * scale) / 2);
      [...line].forEach((ch, i) => columns(ch).forEach((bits, cx) => {
        for (let cy = 0; cy < 8; cy++) {
          if (!((bits >> cy) & 1)) continue;
          for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
            const x = x0 + (i * 6 + cx) * scale + dx, y = y0 + (row * 9 + cy) * scale + dy;
            if (x >= 0 && y >= 0 && x < N && y < N) out[y * N + x] = 1;
          }
        }
      }));
    });
    return out;
  }

  return { covers, layout, stencil };
})();
