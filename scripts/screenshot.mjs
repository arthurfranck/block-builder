#!/usr/bin/env node
/* Takes the README screenshot (BB-94): the page as a first-time visitor sees it, with the default example plan, at
   1440x900, date frozen on Friday 6 November 2026 (the tests' TODAY), English, Paris time, empty storage and every
   outside request blocked (weather, cdnjs), like the tests (playwright.config.ts, tests/visual.spec.ts). Text
   rendering still differs a little between macOS and Linux (ADR 0009), so a retake on another system can differ by a
   few pixels with no change to the page. Retake it when the main screen changes noticeably (CLAUDE.md, Docs).
   Usage: npm run screenshot [-- --out docs/screenshot.png --size 1440x900 --theme dark|light --path /index.html] */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const TODAY = new Date('2026-11-06T09:00:00+01:00'); // same as tests/helpers.ts
const USAGE = 'usage: npm run screenshot [-- --out <file.png> --size <W>x<H> --theme dark|light --path </page.html>]';
const fail = (msg) => {
  console.error(msg + '\n' + USAGE);
  process.exit(1);
};
const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  if (!v || v.startsWith('--')) fail(`--${name} needs a value`);
  return v;
};
const out = resolve(arg('out', join(ROOT, 'docs/screenshot.png')));
const size = arg('size', '1440x900');
if (!/^\d+x\d+$/.test(size)) fail(`--size must look like 1440x900, not ${size}`);
const [width, height] = size.split('x').map(Number);
const theme = arg('theme', 'dark');
if (theme !== 'dark' && theme !== 'light') fail(`--theme must be dark or light, not ${theme}`);
const path = arg('path', '/index.html');
const PORT = 8790;

const server = spawn(process.execPath, [join(ROOT, 'tests/serve.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  await new Promise((ok, no) => {
    server.stdout.once('data', ok);
    server.once('exit', (c) => no(new Error(`tests/serve.mjs exited with ${c} (port ${PORT} in use?)`)));
  });
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    colorScheme: theme,
    locale: 'en-GB',
    timezoneId: 'Europe/Paris',
  });
  /* theme.js reads the theme from storage (dark when unset), not from the colour scheme */
  await page.addInitScript((th) => globalThis.localStorage.setItem('bb-theme', th), theme);
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (r) => r.abort());
  await page.clock.setFixedTime(TODAY);
  await page.goto(`http://127.0.0.1:${PORT}${path}`);
  await page.locator('table.grid').waitFor();
  await page.evaluate(() => globalThis.document.fonts.ready); // runs in the page
  await page.screenshot({ path: out, animations: 'disabled', caret: 'hide' });
  console.log(`Saved ${out} (${width}x${height}, ${theme})`);
} finally {
  await browser?.close();
  server.kill();
}
