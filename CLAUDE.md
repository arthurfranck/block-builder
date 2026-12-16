# Block Builder: instructions for Claude

## How Arthur works
- Act, don't ask, on anything these rules already settle. Ask only for real product or design choices.
- Before planning any feature or problem, check `docs/brainstorms/` for existing thinking on it and use it as input. If there's none, create a brainstorm file there before writing the plan.
- Structural decisions live in `docs/adr/` (index in its README). Read the relevant ADR before changing what it covers; a new structural choice gets a new ADR, and one that changes an old decision supersedes it instead of editing it.
- One backlog item per branch and PR: `bb-<n>-<slug>` for a Block Builder item, `cs-<n>-<slug>` for a Claude setup item (`~/Claude/backlog-claude-setup.md`) that changes this repo. `/release <id>` is the checklist.
- After opening a PR, turn on Auto-fix right away (auto-fix + address comments) and say so; skip only if told "no Auto-fix on this one".
- Backlog: `../backlog-block-builder.md`, ids `BB-<n>`, edited with the `tool-backlog` skill. Open items only; Done log and Dropped live in `../backlog-block-builder-done.md`.
- Completing or dropping an item = move it, in the same edit: remove its row from the Active table, add it at the top of the Done log or Dropped table in the done file, bump "Last updated" in both. Never leave a done/dropped item in Active or an open item in the done file; an ID exists in exactly one file. Next ID = highest across both files + 1. Whenever you touch the backlog, check the two files are in sync (no shared IDs, no Done/Dropped status in Active) and fix any drift.
- Rank by dependencies, not score alone: never put an item above the one that would kill, absorb or rework it ("I don't want to implement a feature if it is going to be killed 3 versions later").
- Report briefly: PR link, version, tests run, review findings (when a review ran), what was not checked.

## Every change to `index.html`, `styles.css`, `theme.js` or `src/`, in the same commit
1. **Version:** bump `const VERSION` in `src/app.js` (semver) and the matching `?v=` on the two script tags and the stylesheet link in `index.html` (a test checks) and add `## [x.y.z] - YYYY-MM-DD` at the top of `CHANGELOG.md` (Keep a Changelog headings, written for the runner, ending `(BB-n)`). Tests check footer and changelog match; no test edit needed.
2. **Docs:** reread and fix what's no longer true:
   - `docs/features.md`: every rule, number and edge case.
   - `README.md`: one line per feature, How to use it, Privacy and storage (any `localStorage` key or outside request), Repository map / Tech / Run locally. No version or date badges, no changelog.
   - `tests/README.md`: the "What each file covers" table, setups, Known issues.
   - `docs/screenshot.png` when the main screen changes noticeably: `npm run screenshot` (`scripts/screenshot.mjs`: 1440×900, dark, date frozen 6 Nov 2026, default example plan, outside requests blocked, so no personal data).
3. **Tests:**
   - Behaviour change → test change. Engine change → Node test in `tests/engine/engine.unit.mjs`; re-check the five athlete profiles when plan building changes.
   - Never run the full `npm test` locally (six setups). Run `npm run typecheck`, `npm run test:engine` and the spec files the change touches on `desktop-chrome` and `iphone-16-safari` (`npx playwright test <spec> --project=desktop-chrome --project=iphone-16-safari`); CI runs all six setups on the PR. Copy, labels or tiny CSS → the affected spec on `desktop-chrome` plus the version/changelog test is enough.
   - Say in the commit and the PR which specs and setups ran locally and that CI runs the rest. The pre-commit hook still runs `test:engine` + `test:chrome` on its own; that's expected.
   - Refactor meant to keep the look (markup, CSS, rendering) → `npm run style-diff -- main` before the PR: no differences, or each one explained in the PR (`tests/README.md`, Visual snapshots).
   - Look changed on purpose → fresh visual baselines from the Visual baselines workflow, committed in the same PR (`tests/README.md`, Visual snapshots). Look changed by accident → fix the page.
   - Never delete or loosen a failing test: fix the page, or ask.
   - Fixing a known issue (`test.fail`, or an id in `KNOWN` in `tests/a11y.spec.ts`) → remove it and its Known issues bullet.
   - Saved-plan format change → `tests/fixtures/plans-v1.json` must still import; add a fixture for the new version.

## Project facts
- App = `index.html` (markup) + `styles.css` (all the CSS: tokens, components, screens; ADR 0013) + the interface in `src/` (one ES module per feature, BB-76: `src/app.js` is the entry that wires them; strings in `src/strings.js`) + `src/engine.js` (plan engine, no DOM or storage) + `theme.js` (theme before first paint, classic script). ADR 0008, ADR 0012. A feature module only declares things; anything it must run at load (event wiring) goes in its exported `init…()`, called from `src/app.js` in order. Move code between modules with `npm run split -- move <from> <first> <last> <to> [--init initX]` (`scripts/split-module.mjs`: works out imports and exports; engine.js and html.js are external, from `splitModule` in package.json).
- **Build:** `npm run build` (esbuild) bundles `src/` into `app.js` + `app.js.map`, a classic script, so the page still opens from `file://`. Never edit `app.js`; edit `src/`, build, and commit both. CI fails if the committed bundle differs from a fresh build; the pre-commit hook rebuilds and blocks a stale one. `vendor/` stays outside the bundle (loaded on demand).
- **CSS (ADR 0013):** all of it in `styles.css`, in five sections (fonts, tokens, base, components, screens). Colours only as tokens; pick space, type and radius from the `--sp-`, `--fs-`, `--r-` scales; use the shared component classes (`.btn`, `.seg`, `.chip`, `.pill`, `.option`, `.card`, `.note`, `.field`/`.input`, `.caps`) and let a screen rule adjust only size and spacing. After changing tokens or components run `npm run docs:components` (regenerates `docs/components.html`; `tests/unit/styles.unit.mjs` checks it and the token rules).
- No inline `<script>` or `on…=` attributes: the CSP has no script `'unsafe-inline'` (a security test checks). Every `src/` module has `// @ts-check`; `npm run typecheck` runs them (non-strict, `tsconfig.app.json`) and the strict test check (`tsconfig.json`).
- `src/*.js`, `theme.js`, `tests/**/*.ts` and `playwright.config.ts` are formatted by Prettier (`.prettierrc.json`, width 120); `src/*.js` and `theme.js` are also linted by ESLint (`eslint.config.mjs`; the tests wait for typescript-eslint to support TypeScript 7, BB-99): run `npm run format` before committing; `npm run lint` and `npm run format:check` run in CI and in the pre-commit hook. Lines over 120 that remain are prose strings and `html` template literals. Prettier leaves the markup inside `html`` ` alone (`embeddedLanguageFormatting: "off"`): reflowing it would add whitespace on screen.
- **Markup only through `src/html.js` (BB-78):** build it with the `html` tagged template (escapes every value unless it is `html`, `esc()` or `htmlJoin()` output) and write it with `setHtml(el, …)`. ESLint forbids `innerHTML`, `outerHTML` and `insertAdjacentHTML` elsewhere. `t()` returns plain text, except for strings with markup (`<b>`, `<code>`) or given an `html` value, which come back as safe HTML. Never wrap user data in `trustedHtml`.
- Every user-facing string exists in `I18N.en` and `I18N.fr` (in `src/strings.js`).
- Plans live in `localStorage` key `bb-plans`; export is `{app:"block-builder", version:1, plans:{…}}`. Keep import backward compatible.
- GitHub Pages serves `main` (https://arthurfranck.github.io/block-builder/). `main` is protected by the six Tests jobs: never push to it, always a PR.
- Node: `~/.local/node/bin`; `gh`: `~/.local/bin/gh` if not on PATH.
- **Pre-commit hook (ADR 0010):** `.githooks/pre-commit`, enabled by `npm install` / `npm ci` (`prepare` sets `core.hooksPath`). When a file in `.github/workflows/` is staged it first checks the staged copies with `scripts/check-workflows.mjs` (BB-91: GitHub runs no checks for a workflow it can't read; `npm run lint` runs the same check). When an app, test or tooling file is staged it refuses unstaged edits in those files, rebuilds the bundle (blocks if it was stale), runs `lint` + `format:check`, then `test:engine` + `test:chrome`, blocking on failure. It runs for every commit, Claude's included; never skip it with `--no-verify`.

## `.claude/`
- `settings.json`: a `PreToolUse` hook, `hooks/no-hook-bypass.mjs`, refuses commands that would commit without the git pre-commit hook (ADR 0010).
- `launch.json`: preview via `node tests/serve.mjs 8765` (same server as tests and CI).
- `commands/release.md`: `/release <id> [patch|minor|major]`.
- `health.md`: profile for the weekly `codebase-health` check. Update it when a measured file is renamed or a known risk is fixed or added.
