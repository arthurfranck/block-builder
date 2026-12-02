// Compare the page's computed styles between two git refs (BB-97): for refactors meant to keep the look.
// usage: npm run style-diff -- <base> [<head>] [--only plan,quick]
//   <base>, <head>: any git ref (main, a branch, a commit). <head> defaults to the working tree, uncommitted
//   changes included (run npm run build first if src/ changed). Each ref is checked out in a temporary git
//   worktree and served from a local port. Every state below is opened at 1440x900 and 390x844, in dark and
//   light, with the date frozen and outside requests blocked; every element's computed style and box is
//   compared. Prints each distinct change once; exit code 1 when anything differs, 0 when nothing does.
/* global document, getComputedStyle -- dumpPage and the evaluate callbacks run in the page, not in Node */
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const TODAY = '2026-11-06T09:00:00+01:00'; // tests/helpers.ts
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'phone', width: 390, height: 844, mobile: true },
];
const THEMES = ['dark', 'light'];

/** The states compared: steps run after the page has loaded the default example plan; `on` limits a state to the
    viewport where its steps do something. Add one when a refactor touches a screen not listed. */
export const STATES = [
  { name: 'plan', steps: async () => {} },
  { name: 'prefs', steps: async (p) => p.click('#btnPrefs') },
  { name: 'setup', on: 'phone', steps: async (p) => p.click('#btnEditPlan') }, // desktop shows settings beside the plan
  { name: 'editor', on: 'desktop', steps: async (p) => p.locator('table.grid td.day[data-w="0"][data-d="0"] .ses').click() },
  { name: 'plans', steps: async (p) => p.click('#btnPlans') },
  { name: 'quick', steps: async (p) => { await p.locator('#plan [data-act="quick"]').first().click(); await p.locator('[data-qk="type:easy"]').waitFor(); } },
  { name: 'watch', steps: async (p) => p.locator('[data-act="wwatch"][data-w="0"]').click() },
  { name: 'intro1', steps: async (p) => p.click('#btnNew') },
  {
    name: 'intro2',
    on: 'phone', // the setup steps exist on phones only
    steps: async (p) => {
      await p.click('#btnNew');
      await p.click('#introCards [data-goal="race"]');
      await p.click('#introNav [data-intro="next"]');
    },
  },
  { name: 'warn', steps: async (p, mobile) => { if (mobile) await p.click('#btnEditPlan'); await p.fill('#weeks', '8'); await p.press('#weeks', 'Tab'); } },
  { name: 'weather', steps: async (p) => p.locator('.wxline').first().click() },
];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };

/** Serve a folder on 127.0.0.1, on a free port. */
function serve(root) {
  const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

/** Runs in the page: computed style and box of <html>, <body> and every element in it, plus ::before/::after, keyed by path. */
function dumpPage() {
  const skip = /^(STYLE|SCRIPT|LINK)$/;
  const key = (el) => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      let i = 0;
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (!skip.test(s.tagName)) i++;
      parts.unshift(e.tagName + ':' + i);
    }
    return parts.join('/');
  };
  const out = {};
  for (const el of [document.documentElement, document.body, ...document.querySelectorAll('body *')]) {
    if (skip.test(el.tagName)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const d = { box: [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(',') };
    for (let i = 0; i < cs.length; i++) if (!cs[i].startsWith('--')) d[cs[i]] = cs.getPropertyValue(cs[i]);
    for (const pe of ['::before', '::after']) {
      const c = getComputedStyle(el, pe);
      if (c.content && c.content !== 'none') for (let i = 0; i < c.length; i++) if (!c[i].startsWith('--')) d[pe + ' ' + c[i]] = c.getPropertyValue(c[i]);
    }
    out[key(el)] = d;
  }
  return out;
}

/** Differences between two dumps of the same state: [{ el, prop, before, after }]; prop "(element)" when it exists on one side only. */
export function diffDumps(a, b) {
  const out = [];
  for (const el of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!a[el] || !b[el]) { out.push({ el, prop: '(element)', before: a[el] ? 'present' : 'absent', after: b[el] ? 'present' : 'absent' }); continue; }
    for (const prop of new Set([...Object.keys(a[el]), ...Object.keys(b[el])])) {
      if (a[el][prop] !== b[el][prop]) out.push({ el, prop, before: a[el][prop], after: b[el][prop] });
    }
  }
  return out;
}

/** Group differences across states: one entry per before/after value, listing the properties that changed together
    on the same elements (color also moves caret-color, outline-color…), with how many elements and which states. */
export function summarize(byState) {
  const byChange = new Map();
  for (const [state, diffs] of Object.entries(byState)) {
    for (const d of diffs) {
      const k = `${d.prop}\u0000${d.before}\u0000${d.after}`;
      const g = byChange.get(k) || { prop: d.prop, before: d.before, after: d.after, where: [], states: new Set() };
      g.where.push(`${state} ${d.el}`);
      g.states.add(state);
      byChange.set(k, g);
    }
  }
  const merged = new Map();
  for (const g of byChange.values()) {
    const k = `${g.before}\u0000${g.after}\u0000${g.where.join('\u0001')}`;
    const m = merged.get(k);
    if (m) m.props.push(g.prop);
    else merged.set(k, { ...g, props: [g.prop] });
  }
  return [...merged.values()]
    .map((g) => ({
      change: `${g.props.join(', ')}: ${g.before} -> ${g.after}`,
      count: g.where.length,
      states: [...g.states],
      example: g.where[0].replace(/ (.*)$/, (_, el) => ' ' + el.split('/').slice(-3).join('/')),
    }))
    .sort((x, y) => y.count - x.count);
}

async function open(browser, url, vp, theme, state) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.mobile, reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'Europe/Paris' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(TODAY));
  await page.addInitScript((t) => localStorage.setItem('bb-theme', t), theme);
  try {
    await page.goto(url + '/index.html');
    await page.locator('table.grid').waitFor({ state: 'attached' });
    await page.evaluate(() => document.fonts.ready);
    await state.steps(page, vp.mobile);
    await page.waitForTimeout(250);
    await page.evaluate(() => { const v = document.getElementById('appVersion'); if (v) v.textContent = 'v'; });
    return await page.evaluate(dumpPage);
  } catch (e) {
    return { error: String(e.message || e).split('\n')[0] };
  } finally {
    await ctx.close();
  }
}

/** Parse the command line: { refs, only } or { error }. */
export function parseArgs(argv) {
  const usage = 'usage: npm run style-diff -- <base> [<head>] [--only state,state]\nstates: ' + STATES.map((x) => x.name).join(', ');
  const i = argv.indexOf('--only');
  const value = i >= 0 ? argv[i + 1] : undefined;
  if (i >= 0 && (!value || value.startsWith('--'))) return { error: '--only needs a list of states\n' + usage };
  const only = i >= 0 ? value.split(',') : null;
  const unknown = (only || []).filter((n) => !STATES.some((x) => x.name === n));
  if (unknown.length) return { error: `unknown state: ${unknown.join(', ')}\n` + usage };
  const refs = argv.filter((a, k) => !a.startsWith('--') && !(i >= 0 && k === i + 1));
  if (!refs.length || refs.length > 2) return { error: usage };
  return { refs, only };
}

async function main(argv) {
  const args = parseArgs(argv);
  if (args.error) {
    console.error(args.error);
    process.exitCode = 2;
    return;
  }
  const { refs, only } = args;
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!refs[1]) {
    // the working tree serves the committed bundle: warn when src/ was edited after the last build
    const newest = Math.max(...readdirSync(join(ROOT, 'src')).map((f) => statSync(join(ROOT, 'src', f)).mtimeMs));
    if (newest > statSync(join(ROOT, 'app.js')).mtimeMs) console.warn('warning: src/ is newer than app.js; run npm run build first, or the change is not compared');
  }
  const tmp = await mkdtemp(join(tmpdir(), 'style-diff-'));
  const trees = [];
  const servers = [];
  let browser;
  try {
    const checkout = (ref, name) => {
      const sha = git('rev-parse', '--verify', ref + '^{commit}');
      const dir = join(tmp, name);
      git('worktree', 'add', '--detach', '--quiet', dir, sha);
      trees.push(dir);
      return dir;
    };
    const baseDir = checkout(refs[0], 'base');
    const headDir = refs[1] ? checkout(refs[1], 'head') : ROOT;
    const { chromium } = await import('@playwright/test');
    browser = await chromium.launch();
    const [base, head] = await Promise.all([serve(baseDir), serve(headDir)]);
    servers.push(base, head);
    const states = STATES.filter((x) => !only || only.includes(x.name));
    const byState = {};
    const errors = [];
    let elements = 0;
    for (const vp of VIEWPORTS) for (const theme of THEMES) for (const st of states) {
      if (st.on && st.on !== vp.name) continue;
      const name = `${vp.name}/${theme}/${st.name}`;
      const [a, b] = [await open(browser, base.url, vp, theme, st), await open(browser, head.url, vp, theme, st)];
      if (a.error || b.error) { errors.push(`${name}: ${a.error ? 'base: ' + a.error : ''}${b.error ? ' head: ' + b.error : ''}`); continue; }
      elements += Object.keys(a).length;
      byState[name] = diffDumps(a, b);
    }
    const groups = summarize(byState);
    const total = groups.reduce((n, g) => n + g.count, 0);
    console.log(`${refs[0]} -> ${refs[1] || 'working tree'}: ${Object.keys(byState).length} states, ${elements} elements in base`);
    for (const g of groups.slice(0, 50)) console.log(`  ${g.change}\n    ${g.count}x in ${g.states.length} state(s), e.g. ${g.example}`);
    if (groups.length > 50) console.log(`  … ${groups.length - 50} more distinct changes`);
    for (const e of errors) console.log(`  could not open ${e}`);
    const parts = [total ? `${total} changes (element x change), ${groups.length} distinct` : 'no differences', errors.length ? `${errors.length} state(s) not compared` : ''];
    console.log(parts.filter(Boolean).join('; '));
    process.exitCode = total || errors.length ? 1 : 0;
  } finally {
    for (const sv of servers) sv.close();
    if (browser) await browser.close().catch(() => {});
    for (const dir of trees) {
      try {
        git('worktree', 'remove', '--force', dir);
      } catch (e) {
        console.warn(`could not remove worktree ${dir}: ${String(e.message || e).split('\n')[0]}`);
      }
    }
    try {
      git('worktree', 'prune');
    } catch {
      /* nothing to prune */
    }
    await rm(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
