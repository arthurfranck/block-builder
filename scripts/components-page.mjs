// Write docs/components.html: every token and component of styles.css, in dark and light side by side (BB-82, ADR 0013).
// Tokens are read from styles.css, so the page never lists a token that no longer exists; the examples are below.
// Run after changing styles.css: npm run docs:components (tests/unit/styles.unit.mjs fails while the page is stale).
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../', import.meta.url);

/** One example per component; `html` uses only classes from styles.css (components, plus a few screen classes for content). */
export const EXAMPLES = [
  {
    name: 'Button',
    note: '<code>.btn</code>, <code>.primary</code> (volt: one per view), <code>.ghost</code>, <code>.sm</code>; <code>.linkbtn</code> reads as a link.',
    html: `<div class="row-x"><button class="btn primary" type="button">Save</button><button class="btn" type="button">Export</button><button class="btn ghost" type="button">Cancel</button><button class="btn sm" type="button">Small</button><button class="btn" type="button" disabled>Disabled</button><button class="linkbtn" type="button">Link button</button></div>`,
  },
  {
    name: 'Segmented control',
    note: '<code>.seg</code> around buttons; the chosen one has <code>aria-pressed="true"</code>.',
    html: `<div class="seg" role="group" aria-label="Runs per week"><button type="button" aria-pressed="false">3</button><button type="button" aria-pressed="true">4</button><button type="button" aria-pressed="false">5</button></div>`,
  },
  {
    name: 'Chip',
    note: '<code>.chip</code> in a <code>.chips</code> row: a small toggle.',
    html: `<div class="chips"><button class="chip" type="button" aria-pressed="true">Base</button><button class="chip" type="button" aria-pressed="false">Build</button><button class="chip" type="button" aria-pressed="false">Peak</button></div>`,
  },
  {
    name: 'Pill',
    note: '<code>.pill</code>: a larger rounded choice (run types, quick workout types); chosen with <code>aria-checked="true"</code>.',
    html: `<div class="row-x" role="radiogroup" aria-label="Run type"><button class="pill" type="button" role="radio" aria-checked="true"><span class="kind-dot" style="background:var(--easy)"></span>Easy</button><button class="pill" type="button" role="radio" aria-checked="false"><span class="kind-dot" style="background:var(--tempo)"></span>Tempo</button></div>`,
  },
  {
    name: 'Option',
    note: '<code>.option</code>: a choice as a small card, a bold title over a muted line; chosen with <code>aria-checked="true"</code>.',
    html: `<div class="row-g" role="radiogroup" aria-label="Size"><button class="option" type="button" role="radio" aria-checked="false"><b>Short</b><span>6 × 400 m</span></button><button class="option" type="button" role="radio" aria-checked="true"><b>Medium</b><span>8 × 400 m</span></button></div>`,
  },
  {
    name: 'Card',
    note: '<code>.card</code>: a panel on the page background (load profile, plan grid, countdown).',
    html: `<div class="card pad">A card holds one block of the page. Things inside it use <code>--surface-2</code>.</div>`,
  },
  {
    name: 'Note',
    note: '<code>.note</code>: a warning; <code>.note.info</code>: a neutral message. Each use sets its own padding and size.',
    html: `<div class="note pad">8 weeks is short for a marathon. 14 or more is safer.</div><div class="note info pad">This is an example plan. Change the settings to make it yours.</div>`,
  },
  {
    name: 'Field',
    note: '<code>.field</code> holds a label (or <code>.lbl</code>), a control and a <code>.hint</code>; <code>.input</code> styles a control outside a field.',
    html: `<div class="field"><label for="FID-w">Weeks of training</label><input id="FID-w" type="number" value="12"><span class="hint">3 to 30 weeks.</span></div><div class="field"><span class="lbl">Notes</span><textarea aria-label="Notes" rows="2">Easy, keep it chatty.</textarea></div><input class="input" aria-label="City" placeholder="City">`,
  },
  {
    name: 'Caps',
    note: '<code>.caps</code>: a small uppercase label over a group.',
    html: `<span class="caps">Theme</span>`,
  },
];

/** Token names and values from the token section of a stylesheet. */
export function readTokens(css) {
  const sec = css.slice(css.indexOf('/* tokens:start */'), css.indexOf('/* tokens:end */')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel) => {
    const i = sec.indexOf(sel + '{');
    if (i < 0) throw new Error(`styles.css: token block ${sel.trim()} not found`);
    return [...sec.slice(i, sec.indexOf('}', i)).matchAll(/(--[\w-]+):([^;}]+)/g)].map((m) => [m[1], m[2].trim()]);
  };
  const dark = rule(':root,[data-theme="dark"]');
  const shared = rule('\n:root');
  return {
    colours: dark.filter(([, v]) => v.startsWith('#')).map(([k]) => k),
    shadows: dark.filter(([, v]) => !v.startsWith('#')).map(([k]) => k),
    type: shared.filter(([k]) => k.startsWith('--fs-')),
    space: shared.filter(([k]) => k.startsWith('--sp-')),
    radius: shared.filter(([k]) => k.startsWith('--r-')),
    fonts: shared.filter(([k]) => k.startsWith('--f-')).map(([k]) => k),
    overlays: shared.filter(([k]) => !/^--(fs|sp|r|f)-/.test(k)).map(([k]) => k),
  };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function page(css) {
  const T = readTokens(css);
  const panel = (theme, body) => `<div class="panel" data-theme="${theme}"><p class="caps">${theme}</p>${body}</div>`;
  const both = (body) => panel('dark', body.replaceAll('FID', 'd')) + panel('light', body.replaceAll('FID', 'l'));
  const section = (title, note, body) => `<section><h2>${title}</h2>${note ? `<p class="hint">${note}</p>` : ''}<div class="pair">${both(body)}</div></section>`;
  const swatches = T.colours.map((k) => `<div class="sw"><i style="background:var(${k})"></i><code>${k}</code></div>`).join('');
  const overlays = T.overlays
    .map((k) => (k.includes('shadow') ? `<div class="card pad" style="box-shadow:var(${k})"><code>${k}</code></div>` : `<div class="sw"><i style="background:var(${k})"></i><code>${k}</code></div>`))
    .join('');
  const shadows = T.shadows.map((k) => `<div class="card pad" style="box-shadow:var(${k})"><code>${k}</code></div>`).join('');
  const type = T.type.map(([k, v]) => `<div class="ts" style="font-size:var(${k})"><code>${k}</code> ${v} Easy run, 8 km</div>`).join('');
  const fonts = T.fonts.map((k) => `<div class="ts" style="font-family:var(${k});font-size:var(--fs-11)${k === '--f-display' ? ';font-stretch:125%;font-weight:800' : ''}"><code>${k}</code> 42.2 km</div>`).join('');
  const space = T.space.map(([k, v]) => `<div class="sp"><i style="width:var(${k})"></i><code>${k}</code> ${v}</div>`).join('');
  const radius = T.radius.map(([k, v]) => `<div class="rd" style="border-radius:var(${k})"><code>${k}</code><br>${v}</div>`).join('');
  return `<!doctype html>
<!-- Written by scripts/components-page.mjs (npm run docs:components) from styles.css: do not edit by hand. -->
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Block Builder components</title>
<link rel="stylesheet" href="../styles.css">
<style>
.doc{max-width:1200px;margin:0 auto;padding:var(--sp-10) var(--sp-8)}
.doc h1{font-family:var(--f-display);font-stretch:125%;font-weight:800;margin:0 0 var(--sp-3)}
.doc h2{font-size:var(--fs-11);margin:var(--sp-10) 0 var(--sp-2)}
.doc>p{max-width:75ch}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:var(--sp-6);margin-top:var(--sp-4)}
.panel{background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:var(--r-5);padding:var(--sp-8);display:grid;gap:var(--sp-5);align-content:start}
.panel>.caps{margin:0}
.row-x{display:flex;flex-wrap:wrap;gap:var(--sp-4);align-items:center}
.row-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--sp-3)}
.pad{padding:var(--sp-4) var(--sp-6)}
.sws{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:var(--sp-3)}
.sw{display:flex;align-items:center;gap:var(--sp-3)}
.sw i{width:28px;height:28px;border-radius:var(--r-3);border:1px solid var(--line);flex:none}
.sp{display:flex;align-items:center;gap:var(--sp-4)}.sp i{height:12px;background:var(--accent-line);flex:none}
.rds{display:flex;flex-wrap:wrap;gap:var(--sp-4)}
.rd{width:84px;height:64px;padding:var(--sp-3);background:var(--surface-2);border:1px solid var(--line);font-size:var(--fs-1)}
.doc pre{margin:var(--sp-4) 0 0;overflow:auto;white-space:pre-wrap}
</style></head>
<body><main class="doc">
<h1>Block Builder components</h1>
<p>Every design token and shared component of <code>styles.css</code>, in the dark and the light theme (BB-82, ADR 0013).
Screens use these classes and adjust only size and spacing. A new pattern that appears twice becomes a component here.</p>
${section('Colour tokens', 'Defined once per theme. <code>-t</code> variants are the text versions of the run-type and phase colours. <code>--scrim</code> and <code>--shadow-pop</code> are the same in both.', `<div class="sws">${swatches}</div>${shadows}${overlays}`)}
${section('Type', 'Font families, then the text sizes. Hero numbers keep their own size.', fonts + type)}
${section('Space', 'Gap, padding and margin.', space)}
${section('Radius', '', `<div class="rds">${radius}</div>`)}
${EXAMPLES.map((e) => section(e.name, e.note, e.html)).join('\n')}
<section><h2>Source</h2><p class="hint">Examples are written in <code>scripts/components-page.mjs</code>:</p><pre class="card pad"><code>${esc(EXAMPLES.map((e) => e.html).join('\n'))}</code></pre></section>
</main></body></html>
`;
}

export const OUT = new URL('docs/components.html', ROOT);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(OUT, page(readFileSync(new URL('styles.css', ROOT), 'utf8')));
  console.log('wrote docs/components.html');
}
