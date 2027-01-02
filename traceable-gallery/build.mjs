// Puts the page together: one HTML file with no dependencies and nothing minified.
//
//   node build.mjs                        writes index.html
//   node build.mjs --check                fails if index.html is out of date
//   node build.mjs --home=URL --out=FILE  writes a copy that knows its public address,
//                                         for hosts that show the page inside a frame
import { readFileSync, writeFileSync } from 'node:fs';

const at = (/** @type {string} */ path) => new URL(path, import.meta.url);
const read = (/** @type {string} */ path) => readFileSync(at(`src/${path}`), 'utf8');
const option = (/** @type {string} */ name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const SCRIPTS = ['core', 'walk', 'coder', 'address', 'metrics', 'scanner', 'verify', 'glyphs', 'studio', 'store', 'desk', 'ui', 'stage', 'panels', 'finds', 'app'];

export function build(home = '') {
  const css = read('style.css').replace(/url\((fonts\/[\w-]+\.woff2)\)/g, (_, file) => `url(data:font/woff2;base64,${readFileSync(at(`src/${file}`)).toString('base64')})`);
  const scripts = SCRIPTS.map((name) => {
    const code = read(`${name}.js`);
    if (/<\/script|<!--/i.test(code)) throw new Error(`${name}.js contains text that would end its script tag`);
    return `<script data-part="${name}">\n${code}</script>`;
  }).join('\n');
  if (home && !/^https:\/\/[\w./-]+$/.test(home)) throw new Error('--home must be a plain https address');
  const head = `${home ? `<link rel="canonical" href="${home}">\n` : ''}<style>\n${css}</style>`;
  return read('page.html').replace('<!-- build:head -->', () => head).replace('<!-- build:scripts -->', () => scripts);
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const html = build(option('home')), out = option('out') ?? at('index.html');
  if (process.argv.includes('--check')) {
    if (readFileSync(at('index.html'), 'utf8') !== html) { console.error('index.html is out of date. Run: node build.mjs'); process.exit(1); }
    console.log('index.html is up to date');
  } else { writeFileSync(out, html); console.log(`${out instanceof URL ? 'index.html' : out}  ${(html.length / 1024).toFixed(0)} KB`); }
}
