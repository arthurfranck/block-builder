// BB-98: the Playwright container image comes from package-lock.json, never from a tag written in a workflow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { playwrightImage } from "../../scripts/playwright-image.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const script = join(root, "scripts", "playwright-image.mjs");

test("image name uses the playwright-core version", () => {
  const lock = { packages: { "node_modules/playwright-core": { version: "1.65.2" } } };
  assert.equal(playwrightImage(lock), "mcr.microsoft.com/playwright:v1.65.2-noble");
});

test("missing playwright-core throws", () => {
  assert.throws(() => playwrightImage({ packages: {} }), /playwright-core/);
  assert.throws(() => playwrightImage({}), /playwright-core/);
});

test("CLI prints the image for this repo's lockfile", () => {
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  const out = execFileSync(process.execPath, [script], { encoding: "utf8", cwd: root }).trim();
  assert.equal(out, `mcr.microsoft.com/playwright:v${lock.packages["node_modules/playwright-core"].version}-noble`);
});

test("CLI exits 1 with a message on a lockfile without playwright-core", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pw-image-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "package-lock.json");
  writeFileSync(file, JSON.stringify({ packages: {} }));
  const r = spawnSync(process.execPath, [script, file], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /playwright-core/);
});

test("no workflow writes a fixed Playwright image tag", () => {
  const dir = join(root, ".github", "workflows");
  for (const f of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n))) {
    const text = readFileSync(join(dir, f), "utf8");
    assert.doesNotMatch(
      text,
      /mcr\.microsoft\.com\/playwright:v\d/,
      `${f}: use the image job's output, not a fixed tag`,
    );
  }
});
