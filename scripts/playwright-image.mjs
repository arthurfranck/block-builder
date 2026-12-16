#!/usr/bin/env node
// Print the Playwright Docker image matching playwright-core in package-lock.json (BB-98), so CI never
// writes the version by hand and a Dependabot update of Playwright moves the image with it.
// Usage: node scripts/playwright-image.mjs [package-lock.json]   Exit 1 if playwright-core isn't in the lockfile.
// No dependencies: CI runs it before npm ci, with the runner's Node. Another repo can copy it as is.
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Image name for a parsed package-lock.json (lockfileVersion 2 or 3). Throws if playwright-core is missing. */
export function playwrightImage(lock) {
  const version = lock?.packages?.["node_modules/playwright-core"]?.version;
  if (!version)
    throw new Error("package-lock.json has no node_modules/playwright-core: is @playwright/test installed?");
  return `mcr.microsoft.com/playwright:v${version}-noble`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const file = process.argv[2] ?? "package-lock.json";
  try {
    console.log(playwrightImage(JSON.parse(readFileSync(file, "utf8"))));
  } catch (e) {
    console.error(`playwright-image: ${file}: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
