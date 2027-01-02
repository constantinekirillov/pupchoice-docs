// Loads the page's own scripts. They are classic scripts that each define one
// constant, so they are evaluated together and the constants handed back.
import { readFileSync } from 'node:fs';

export const MATH = ['core', 'walk', 'coder', 'address', 'metrics', 'scanner', 'verify', 'glyphs', 'studio', 'store', 'desk'];
const source = MATH.map((f) => readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8')).join('\n');
export const { Babel, Walk, Squeeze, Address, Metrics, Scanner, Proof, Glyphs, Studio, Store, Desk } =
  new Function(`${source}\nreturn { Babel, Walk, Squeeze, Address, Metrics, Scanner, Proof, Glyphs, Studio, Store, Desk };`)();

/** Every archive the page offers. */
export const ARCHIVES = Babel.SIZES.flatMap((N) => Babel.DEPTHS.flatMap((bits) => Babel.PREDICTORS.map((p) => Babel.space(N, bits, p))));
export const name = (sp) => Babel.structuredTag(sp);

/** Uniform values 0..C-1 from the CSPRNG. */
export function noise(n, C) {
  const a = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(a.subarray(i, i + 65536));
  return C === 256 ? a : a.map((v) => v & (C - 1));
}
export const dialsFor = (sp, over = {}) => ({
  ceiling: sp.n, budgets: Array.from({ length: sp.n + 1 }, (_, l) => (l <= 3 ? sp.C - 1 : l === 4 ? sp.C >> 1 : 2)),
  locks: Array(sp.n + 1).fill(false), density: 0.5, freedom: 0.25, motifs: 0, ...over,
});
