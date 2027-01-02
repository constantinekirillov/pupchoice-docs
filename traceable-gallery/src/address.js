/* =============================================================================
 * address.js — READING ADDRESSES
 *
 * core.js and coder.js write addresses. This file reads them back, in any of the
 * spellings the app can show, and says exactly what is wrong when one is damaged.
 *
 *   64x64.4bit.mosaic | L0:Ab | L1:… | … | L6:… | ~cc    structured, canonical
 *   64x64.4bit.mosaic | Z:… | ~cc                        structured, compressed
 *   64x64.4bit.classic | C:… | ~cc                       classic
 *   #s-64-4-m-…                                          link (c-… opens the classic view)
 *
 * Link hashes may hold only letters, digits and hyphens, so the Base64URL text is
 * escaped: "-" becomes "-0" and "_" becomes "-1".
 * ========================================================================== */

const Address = (() => {
  'use strict';

  /** @type {Record<string, any>} */
  const BY_LETTER = { m: 'mosaic', s: 'smooth', f: 'facet' };

  /** @param {any} sp @param {Uint8Array} bytes  from Squeeze.pack @param {boolean} classic */
  function toToken(sp, bytes, classic) {
    const head = `${classic ? 'c' : 's'}-${sp.size}-${sp.bits}-${sp.predictor[0]}`, body = Babel.toText(bytes);
    return `${head}-${(body + Babel.checksum(head.slice(1) + body)).replace(/[-_]/g, (c) => (c === '-' ? '-0' : '-1'))}`;
  }

  /** @param {number} size @param {number} bits @param {any} predictor */
  function spaceFor(size, bits, predictor) {
    if (!Babel.SIZES.includes(size)) throw new Error(`There is no ${size}×${size} archive here. Sizes are ${Babel.SIZES.join(', ')}`);
    if (!Babel.DEPTHS.includes(bits)) throw new Error(`There is no ${bits}-bit archive here. Depths are 4 and 8`);
    return Babel.space(size, bits, predictor);
  }

  /** @param {string} token */
  function fromToken(token) {
    const m = /^([sc])-(\d+)-(\d+)-([msf])-([A-Za-z0-9-]*)$/.exec(token);
    if (!m) throw new Error('This is not a gallery link');
    const sp = spaceFor(+m[2], +m[3], BY_LETTER[m[4]]);
    const text = m[5].replace(/-([01])/g, (_, d) => (d === '0' ? '-' : '_')), body = text.slice(0, -2);
    if (Babel.checksum(`-${m[2]}-${m[3]}-${m[4]}${body}`) !== text.slice(-2)) throw new Error('The link is damaged: its check characters do not match');
    return { sp, digits: Squeeze.unpack(sp, Babel.fromText(body)), classic: m[1] === 'c' };
  }

  /**
   * Any spelling → space and digits.
   * @param {string} input @param {any} predictor  used when a classic address does not name one
   * @returns {{sp: any, digits: Uint8Array, classic: boolean}}
   */
  function parse(input, predictor) {
    const raw = input.trim();
    if (!raw) throw new Error('Paste an address first');
    const hash = raw.lastIndexOf('#');
    if (hash >= 0) return fromToken(raw.slice(hash + 1));
    if (/^[sc]-\d+-\d+-[msf]-/.test(raw)) return fromToken(raw);

    const parts = raw.split('|').map((s) => s.replace(/\s+/g, '')).filter(Boolean);
    const head = /^(\d+)x(\d+)\.(\d+)bit\.(\w+)$/.exec(parts[0] || '');
    if (!head) throw new Error('An address starts with its archive, for example 64x64.4bit.mosaic');
    if (head[1] !== head[2]) throw new Error('Grids here are square');
    const classic = head[4] === 'classic';
    if (!classic && !Babel.PREDICTORS.includes(/** @type {any} */ (head[4]))) throw new Error(`"${head[4]}" is not a known archive. Try mosaic, smooth, facet or classic`);
    const sp = spaceFor(+head[1], +head[3], classic ? predictor : head[4]);

    let body = parts.slice(1);
    const last = body[body.length - 1] || '';
    if (last[0] === '~') {
      body = body.slice(0, -1);
      if (Babel.checksum(parts[0] + body.join('')) !== last.slice(1)) throw new Error('The check characters do not match, so a character was changed or lost');
    }
    if (classic) {
      const text = body.length === 1 && body[0].startsWith('C:') ? body[0].slice(2) : null;
      if (text === null) throw new Error('A classic address has one part, C:…');
      if (text.length !== sp.pixels * sp.chars) throw new Error(`A classic address here has ${sp.pixels * sp.chars} characters; this one has ${text.length}`);
      return { sp, digits: Babel.encode(sp, Babel.classicDecode(sp, Babel.fromText(text))), classic };
    }
    if (body.length === 1 && body[0].startsWith('Z:')) return { sp, digits: Squeeze.unpack(sp, Babel.fromText(body[0].slice(2))), classic };
    if (body.length !== sp.n + 1) throw new Error(`This archive has levels L0 to L${sp.n}; the address lists ${body.length} part${body.length === 1 ? '' : 's'}`);
    const text = body.map((part, l) => {
      const want = Babel.levelNodes(l) * sp.chars, label = `L${l}:`;
      if (!part.startsWith(label)) throw new Error(`Expected ${label} but found "${part.slice(0, 12)}"`);
      if (part.length - label.length !== want) throw new Error(`L${l} needs ${want} characters and has ${part.length - label.length}`);
      return part.slice(label.length);
    }).join('');
    return { sp, digits: Babel.unpack(sp, Babel.fromText(text)), classic };
  }

  return { toToken, fromToken, parse };
})();
