// styles.css: tokens and components (BB-82, ADR 0013). Node only, no browser: it reads the files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const css = read('styles.css');
const between = (s, name) => {
  const a = s.indexOf(`/* ${name}:start */`), b = s.indexOf(`/* ${name}:end */`);
  assert.ok(a >= 0 && b > a, `styles.css has the ${name}:start and ${name}:end markers`);
  return [s.slice(0, a), s.slice(a, b), s.slice(b)];
};
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const [, tokens] = between(css, 'tokens');
/** Custom properties declared in the first rule whose selector is exactly `sel`. */
function block(sel) {
  const i = tokens.indexOf(sel + '{');
  assert.ok(i >= 0, `token block ${sel}`);
  const body = tokens.slice(i + sel.length + 1, tokens.indexOf('}', i));
  return Object.fromEntries([...noComments(body).matchAll(/(--[\w-]+):([^;]+)/g)].map((m) => [m[1], m[2].trim()]));
}
// set per element by the markup (style="--k:…"), not tokens
const LOCAL = ['--k', '--kt', '--c'];

test('colours appear only in the token section', () => {
  const [before, , after] = between(css, 'tokens');
  const outside = noComments(before + after).replace(/@font-face\{[^}]*\}/g, '');
  // declaration values only, so an id selector such as #add-plan is not read as a colour
  const values = [...outside.matchAll(/[{;]\s*[\w-]+\s*:([^;{}]+)/g)].map((m) => m[1]).join(';');
  const named = /\b(white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|gold|navy|teal)\b/gi;
  const found = [...(values.match(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|oklch|oklab|lab|lch)\(/gi) || []), ...(values.match(named) || [])];
  assert.deepEqual(found, [], 'use a token from section 2 of styles.css instead of a colour literal');
});

test('the colour check reads values, not selectors, and catches named colours', () => {
  const values = (t) => [...t.matchAll(/[{;]\s*[\w-]+\s*:([^;{}]+)/g)].map((m) => m[1]).join(';');
  assert.equal(values('#add-plan{display:block}'), 'block');
  assert.match(values('.x{color:white}'), /white/);
});

test('every theme defines the same colour tokens, and the two light blocks are identical', () => {
  const dark = block(':root,[data-theme="dark"]');
  const light = block('[data-theme="light"]');
  const auto = block('@media (prefers-color-scheme: light){[data-theme="auto"]');
  assert.deepEqual(Object.keys(light).sort(), Object.keys(dark).sort());
  assert.deepEqual(auto, light);
});

test('every var() in styles.css and src/ names a token', () => {
  const defined = new Set([...noComments(tokens).matchAll(/(--[\w-]+):/g)].map((m) => m[1]).concat(LOCAL));
  const used = [css, ...readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js')).map((f) => read('src/' + f))]
    .flatMap((s) => [...s.matchAll(/var\((--[\w-]+)\b(?![-$])/g)].map((m) => m[1]));
  assert.deepEqual([...new Set(used)].filter((v) => !defined.has(v)), []);
});

test('every component class is shown in docs/components.html', () => {
  const [, comps] = between(css, 'components');
  const selectors = noComments(comps).split('}').map((rule) => rule.split('{')[0]);
  const classes = new Set(selectors.flatMap((s) => [...s.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1])));
  const doc = read('docs/components.html');
  const shown = new Set([...doc.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)));
  assert.ok(classes.size >= 10, `found ${classes.size} component classes`);
  assert.deepEqual([...classes].filter((c) => !shown.has(c)), []);
  assert.match(doc, /<link rel="stylesheet" href="\.\.\/styles\.css">/);
  const tokenNames = new Set([...noComments(tokens).matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
  assert.deepEqual([...tokenNames].filter((k) => !doc.includes(`var(${k})`)), [], 'every token is shown on the page');
});

test('the pre-paint style in index.html paints the same background and text as the tokens (BB-96)', () => {
  const pre = read('index.html').match(/<style>([\s\S]*?)<\/style>/)[1];
  const paint = (re) => {
    const m = pre.match(re);
    assert.ok(m, `pre-paint rule ${re}`);
    return { bg: m[1].match(/(?:^|;)background:([^;}]+)/)[1], ink: m[1].match(/(?:^|;)color:([^;}]+)/)[1] };
  };
  const want = (sel) => ({ bg: block(sel)['--bg'], ink: block(sel)['--ink'] });
  assert.deepEqual(paint(/(?:^|})body\{([^}]*)\}/), want(':root,[data-theme="dark"]'));
  assert.deepEqual(paint(/\[data-theme="light"\] body\{([^}]*)\}/), want('[data-theme="light"]'));
  assert.deepEqual(paint(/@media \(prefers-color-scheme:light\)\{\[data-theme="auto"\] body\{([^}]*)\}/), want('[data-theme="light"]'));
});

test('index.html keeps only the small pre-paint style inline; the rest is in styles.css', () => {
  const html = read('index.html');
  const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)];
  assert.equal(styles.length, 1);
  assert.ok(styles[0].index < html.indexOf('</head>'), 'the inline style sits in <head>');
  assert.ok(styles[0][1].length < 1000, 'the inline style only sets the theme background before first paint');
  assert.ok(html.indexOf('<link rel="stylesheet" href="styles.css') < html.indexOf('</head>'), 'styles.css loads in <head>, before the first paint');
});

test('docs/components.html is up to date with styles.css (npm run docs:components)', async () => {
  const { page } = await import('../../scripts/components-page.mjs');
  assert.equal(read('docs/components.html'), page(css), 'run npm run docs:components and commit the page');
});
