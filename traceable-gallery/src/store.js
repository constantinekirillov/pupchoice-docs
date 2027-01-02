/* =============================================================================
 * store.js — THE ATLAS
 *
 * An entry keeps an address, never a picture. Every thumbnail is worked out again
 * from the address, so an Atlas file is a list of coordinates that anyone can check.
 * ========================================================================== */

/**
 * @typedef {object} Entry
 * @property {string} id
 * @property {string} title
 * @property {string} notes
 * @property {string} savedAt      ISO 8601, UTC
 * @property {'structured'|'classic'} topology  the world it was saved from
 * @property {string} resolution   for example "64x64"
 * @property {string} colorDepth   for example "4-bit"
 * @property {string} predictor    the structured archive it is shown in
 * @property {string} address      exact address in that topology, in its shortest spelling
 */

const Store = (() => {
  'use strict';
  const ATLAS = 'traceable-gallery/atlas/v1', SESSION = 'traceable-gallery/session/v1', FORMAT = 'traceable-gallery-atlas';

  /** @param {string} key */
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
  }
  /** Returns '' when saved, else the reason in words. @param {string} key @param {any} value */
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return ''; } catch (e) {
      return e instanceof DOMException && /quota/i.test(e.name) ? 'This browser’s storage is full. Export the Atlas, then remove some entries.' : 'This browser blocks storage for this page, so nothing is kept after you close it. Export the Atlas to keep it.';
    }
  }

  /** Address of an image in one topology, in its shortest exact spelling. @param {any} sp @param {Uint8Array} digits @param {boolean} classic */
  function shortest(sp, digits, classic) {
    if (classic) return Babel.classicAddress(sp, Babel.classicEncode(sp, Babel.decode(sp, digits)));
    const code = Squeeze.pack(sp, digits).bytes;
    return code.length < sp.bytes ? Squeeze.text(sp, code) : Babel.structuredAddress(sp, digits);
  }

  /** @param {any} sp @param {Uint8Array} digits @param {boolean} classic @param {string} title @param {string} notes @returns {Entry} */
  const entry = (sp, digits, classic, title, notes) => ({
    id: Babel.toText(crypto.getRandomValues(new Uint8Array(9))), title, notes, savedAt: new Date().toISOString(),
    topology: classic ? 'classic' : 'structured', resolution: `${sp.size}x${sp.size}`, colorDepth: `${sp.bits}-bit`, predictor: sp.predictor,
    address: shortest(sp, digits, classic),
  });

  /** Entry → space and digits. Throws if the address is damaged. @param {Entry} e */
  const open = (e) => Address.parse(e.address, e.predictor);

  /**
   * Check one entry from a file and rebuild it from known fields only.
   * @param {any} raw @returns {Entry}
   */
  function check(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.address !== 'string') throw new Error('It has no address');
    const predictor = Babel.PREDICTORS.includes(raw.predictor) ? raw.predictor : 'mosaic';
    const { sp, classic } = Address.parse(raw.address, predictor);
    const when = typeof raw.savedAt === 'string' && !Number.isNaN(Date.parse(raw.savedAt)) ? new Date(raw.savedAt) : new Date();
    /** @param {any} v @param {number} max */
    const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
    return {
      id: text(raw.id, 40) || Babel.toText(crypto.getRandomValues(new Uint8Array(9))),
      title: text(raw.title, 120) || 'Untitled', notes: text(raw.notes, 2000), savedAt: when.toISOString(),
      topology: classic ? 'classic' : 'structured', resolution: `${sp.size}x${sp.size}`, colorDepth: `${sp.bits}-bit`, predictor: sp.predictor, address: raw.address.trim(),
    };
  }

  /** @param {Entry[]} entries */
  const toJson = (entries) => JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), entries }, null, 2);

  /**
   * Merge a file into the Atlas. Entries already present are skipped; damaged ones are counted, with the first reason.
   * @param {string} text @param {Entry[]} have
   */
  function fromJson(text, have) {
    /** @type {any} */ let data;
    try { data = JSON.parse(text); } catch { throw new Error('This file is not JSON'); }
    const list = Array.isArray(data) ? data : data && Array.isArray(data.entries) ? data.entries : null;
    if (!list) throw new Error('This file holds no Atlas entries');
    /** @param {Entry} e */
    const key = (e) => `${e.address}\n${e.title}\n${e.notes}`;
    const seen = new Set(have.map(key)), ids = new Set(have.map((e) => e.id));
    /** @type {Entry[]} */ const added = [];
    let same = 0, bad = 0, reason = '';
    for (const raw of list) {
      try {
        const e = check(raw);
        if (seen.has(key(e))) { same++; continue; }
        if (ids.has(e.id)) e.id = Babel.toText(crypto.getRandomValues(new Uint8Array(9)));
        seen.add(key(e)); ids.add(e.id); added.push(e);
      } catch (err) { bad++; reason = reason || /** @type {Error} */ (err).message; }
    }
    return { added, same, bad, reason };
  }

  return { ATLAS, SESSION, read, write, shortest, entry, open, check, toJson, fromJson };
})();
