#!/usr/bin/env node
/* Takes the README screenshot (BB-94): the page as a first-time visitor sees it, with the default example plan, at
   1440x900 in the dark theme, date frozen on Friday 6 November 2026 (the tests' TODAY), empty storage and every outside
   request blocked (weather, cdnjs), so the image only changes when the page does. Retake it when the main screen
   changes noticeably (CLAUDE.md, Docs).
   Usage: npm run screenshot [-- --out docs/screenshot.png --size 1440x900 --theme dark|light --path /index.html] */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const TODAY = new Date('2026-11-06T09:00:00+01:00'); // same as tests/helpers.ts
const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
};
const out = join(ROOT, arg('out', 'docs/screenshot.png'));
const [width, height] = arg('size', '1440x900').split('x').map(Number);
const theme = arg('theme', 'dark');
const path = arg('path', '/index.html');
const PORT = 8790;

const server = spawn(process.execPath, [join(ROOT, 'tests/serve.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok, fail) => {
  server.stdout.once('data', ok);
  server.once('exit', (c) => fail(new Error('server exited with ' + c)));
});

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (r) => r.abort());
  await page.clock.setFixedTime(TODAY);
  await page.goto(`http://127.0.0.1:${PORT}${path}`);
  await page.locator('table.grid').waitFor();
  await page.evaluate(() => globalThis.document.fonts.ready); // runs in the page
  await page.screenshot({ path: out, animations: 'disabled', caret: 'hide' });
  console.log(`Saved ${out} (${width}x${height}, ${theme})`);
} finally {
  await browser.close();
  server.kill();
}
