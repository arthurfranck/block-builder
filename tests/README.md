# Block Builder tests

Browser tests use [Playwright](https://playwright.dev) and [axe-core](https://github.com/dequelabs/axe-core-npm) for accessibility, and run on six setups. The plan engine (`src/engine.js`) also has Node unit tests in `engine/` (no browser): paces, watch workouts, and the five athlete profiles from the November audit checked against the plan rules (taper length, cutbacks, +10% a week, hard runs per week and their spacing, nothing hard near race day, long run share, duration and growth, hard-pace share). `node scripts/profiles.mjs [letters] [--level …]` prints the same profiles week by week (quality runs, warm-up, long run, hard-pace km), to compare before and after a change to the plan engine.

`package.json`, `package-lock.json`, `playwright.config.ts` and this folder are for the tests only; the page doesn't use them.

## Run them

```sh
npm ci                 # exact versions from package-lock.json
npx playwright install chromium webkit
npm test               # unit tests, then all six browser setups
npm run test:engine    # unit tests only: plan engine and safe HTML helper (Node, no browser)
npm run test:desktop   # or test:mobile, test:chrome
npm run test:report    # open the last HTML report
npm run build          # rebuild app.js from src/ (the browser tests run the built app.js)
npm run typecheck      # type-check the Playwright tests (strict) and src/ (non-strict)
npm run lint           # ESLint on the page scripts and engine tests
npm run format         # Prettier on the page scripts and the Playwright tests (format:check only checks)
```

Every test starts on a frozen date (Friday 6 November 2026, Paris time) with empty storage, so generated plans are the same on every run. Tests that load jsPDF from cdnjs are skipped when `OFFLINE=1` is set. The page is served by a small Node server, `serve.mjs` (`node tests/serve.mjs 8765`).

Sheets and dialogs slide up on phones (0.26 s). Measure them only once they are at rest: `settled(locator)` in `helpers.ts` waits for the animations on the element and on everything it sits in (so `settled(page.locator('#btnSheetDone'))` waits for the sheet too), and `app.showSetup()` already does it for the settings sheet (BB-73; before, the Done button measured 43.99998 px instead of 44 in about 1 run in 9).

## Browser setups

| Setup | Engine | Screen |
|---|---|---|
| `desktop-chrome` | Chromium | 1440×900 |
| `desktop-safari` | WebKit | 1440×900 |
| `iphone-16-safari` | WebKit, touch | 393×659 |
| `iphone-16-pro-max-safari` | WebKit, touch | 440×763 |
| `iphone-16-chrome` | WebKit, Chrome for iOS user agent | 393×659 |
| `iphone-17-pro-max-safari` | WebKit, touch | 440×763 |

Every iOS browser, Chrome included, runs on WebKit, so the iPhone Chrome setup checks Safari's engine with Chrome's user agent. The iPhone setups simulate screen size and touch; they are not real devices.

## What each file covers

| File | Covers |
|---|---|
| `unit/html.unit.mjs` | the safe HTML helper (BB-78): values escaped by default, nested and joined markup kept, booleans as text, `esc()` never escaping twice, `setHtml` refusing plain strings |
| `unit/check-workflows.unit.mjs` | the workflow file check (BB-91): the BB-78 unquoted step name with ": " fails at its line, duplicate keys, missing `on` or `jobs`, jobs with no `runs-on` or no steps, steps without exactly one of `run` / `uses`, two documents in a file; this repo's own workflows pass; the command exits 1 naming the file |
| `unit/playwright-image.unit.mjs` | the Playwright image name CI takes from `package-lock.json` (BB-98): built from the `playwright-core` version, an error (exit 1) when it is missing, and no workflow writes a fixed `mcr.microsoft.com/playwright:v…` tag |
| `unit/fetch-fonts.unit.mjs` | the font fetch script (BB-89): faces read from Google's CSS, only the asked subsets kept, weights sharing a file merged into a range, a weight range read as such, two files that would get the same name refused; `styles.css` loads exactly four fonts, all from `fonts/`, each a real woff2 file, and names no Google host |
| `unit/style-diff.unit.mjs` | the computed-style diff (BB-97): identical dumps give nothing; a changed, added or removed property and an element on one side only are each reported; one change across elements and states is grouped, most frequent first; properties that change together on the same elements share a line; state names are unique; the command line (refs, `--only`, a missing list or an unknown state refused); a state limited to one viewport names an existing one |
| `unit/styles.unit.mjs` | the stylesheet (BB-82, ADR 0013): no colour literal outside the token section, every theme defines the same colour tokens and the two light blocks match, the pre-paint background and text in `index.html` equal the `--bg` and `--ink` tokens of each theme (BB-96), every `var()` in `styles.css` and `src/` names a token, every component class is shown on `docs/components.html` and that page is up to date (`npm run docs:components`), `index.html` keeps only the small pre-paint style inline |
| `unit/split-module.unit.mjs` | the module split tool (BB-76): a move carries a declaration's comment, imports follow the code that uses them both ways and unused ones go, external modules are never rewritten, `--init` wraps load-time code and calls it where it was, a destructuring is exported once, moving into a module that imported the names drops those imports; refuses assigning an imported binding (own or external), a name declared in two modules, a namespace or default import of a module in the folder and a range cutting a statement; keeps side-effect imports, never removes an export, adds none to a name in an `export { … }` list, keeps a default import when a named one is dropped, warns when `--init` defers a change a later declaration reads; `resolve` on this repo with the package.json externals changes nothing; this repo's `src/` has nothing left to resolve and no module imports `app.js` |
| `unit/no-hook-bypass.unit.mjs` | the Claude hook that refuses commits skipping the git pre-commit hook (ADR 0010): `--no-verify` anywhere and abbreviated, `-n` alone or bundled, `-c core.hooksPath`, chains with `&&` and `;`; and no false alarm on `-n` inside a message, `git log -n`, `echo`, or after `--` |
| `engine/engine.unit.mjs` | paces, watch workouts, the five athlete profiles (`engine/profiles.mjs`) against the plan rules at each experience level, what each level changes (BB-49), recovery weeks after the race (BB-42), week 1 within the stated volume (BB-41), a Personal plan with no start date built without the page (BB-79), quality sized to the runner (BB-48): warm-up by volume, session sizes and caps, medium-long run, race-pace long runs, hard-pace km and its week check, and a sweep of about 8,600 generated weeks that never trip it |
| `plan-generation.spec.ts` | distances, weeks, dates, runs per week, fitness goal, load profile (phase bands, race flag, current week and today), summary numbers (weeks to go, units, French labels), recovery weeks after the race, script and stylesheet URLs carry the version (BB-74, BB-82) |
| `plan-rules.spec.ts` | phase order, taper length, cutback and taper volume, one race on race day, long-run day, weekly increase, goal readiness, hard runs per week, hard runs back to back or next to the long run and no rest day (on the week and in the banner, also after edits), setup warnings for days in a row, a boxed-in long run and 7 runs at their field (BB-27), days in a row and 7 runs a week (setup warnings), week 1 against the volume run now |
| `setup-form.spec.ts` | paces, finish time read to fit the race distance, running days, run type chips and Customise workouts, warnings, New plan starting blank, weekly volume suggested from level and distance, optional longest run and its estimate, setup warnings under their field with one banner line naming them, experience level choice, setup steps on phones and sections on desktop |
| `editing.spec.ts` | edit, add, delete and move runs (drag and drop on desktop), hand edits vs settings, "why this run" line in the editor |
| `today.spec.ts` | Today card before the plan, on a run day and on a rest day, Edit from the card, workout bar, paces, heat note, Send button naming the last device, one-line weather that opens and is remembered, forecast and driest slot, no refetch on redraws after a failure (BB-11) (Open-Meteo mocked), unknown city, failed request |
| `quick.spec.ts` | quick workout sheet: default tempo and preview, size and target race, distance or time (remembered), easy stepper, warm-up off, Send file name and the plan left alone, rest-day link, French, fine-tune, own paces kept out of the plan, Recent chips, empty plan entry, add to plan, reps down to 1, recoveries in time, typed target pace, the sheet fits the screen, Goal row entry, "why this run" line |
| `race.spec.ts` | race name, Finishers link, countdown, race passed or today |
| `storage.spec.ts` | save, autosave (also just before New plan or Open; new plans once complete, never the example until Keep this plan), header switcher and Quick workout, warning on leaving unsaved, rename, delete, JSON export, import of a version 1 file (`fixtures/plans-v1.json`), imported files with markup or broken parts, recovery weeks saved, importing a plan that is already here, saving every plan to a file: last-saved line in My plans, weekly reminder with Save plan and Later, never on the example, storage persistence asked once saved (BB-84), reopening the plan open last on launch, the most recent if it was deleted, the example with none (BB-88) |
| `exports.spec.ts` | CSV, PDF, calendar, Garmin and Apple Watch zips, two same-name runs on one day kept apart, PDF run types table |
| `i18n.spec.ts` | every string in English and French with matching placeholders, language switch |
| `mobile.spec.ts` | Edit plan sheet once a plan is complete, Plan/Settings tabs while it is not, gear on the brand row and plan name on its own line, 16px fields, tap targets, week cards with no sideways scroll and folded earlier weeks; side-by-side layout and the week grid kept on desktop; bottom sheets on phones, centred dialogs on desktop |
| `run-unit.spec.ts` | runs shown in minutes (BB-54): km by default, grid, week totals, first-run line and Today card (≈ time) switch to minutes and back, the race stays in km, longer runs take longer, remembered after reload, calendar and Garmin workout titles in minutes, French labels |
| `layout.spec.ts` | nothing sticks out of the page, run colours follow effort (setup chips match the plan grid), gear menu (theme and language hidden until opened, Escape and outside tap close it, fully on screen with an 8 px margin where the header wraps the gear to the left (English 864-1056 px, French 928-1104 px), after a resize and after a language switch while open, BB-92), theme picker (dark default, light kept after reload, Auto follows the device), volt accent only on today and the main button, no script errors, type (Archivo for the brand and big numbers, Inter elsewhere, both loaded from `fonts/` with no Google Fonts link (BB-89), capitals only on small labels), cards separated by surface instead of borders with only Today lifted |
| `security.spec.ts` | Content Security Policy present, allowing no inline script and fonts only from the page (BB-89), no inline script or inline handler in the page, policy not broken by the page or either export, WorkoutKit not fetched from a CDN, a tampered jsPDF file refused |
| `file.spec.ts` | the page opened from disk (file://) runs the bundled app and engine, builds a plan and loads Archivo and Inter from `fonts/` (BB-89) |
| `a11y.spec.ts` | WCAG 2.1 A/AA checks on each view and dialog, dark and light |
| `visual.spec.ts` | screenshots of the main screens (plan view and phone settings in dark and light, run editor, My plans, watch dialog, quick workout, display and language panel), compared with Linux baselines on `desktop-chrome` and `iphone-16-safari` only (BB-85) |

## Visual snapshots

`visual.spec.ts` compares the main screens with images in `visual.spec.ts-snapshots/` (ADR 0009). The committed images are Linux ones made in CI, so the spec is skipped on macOS. Outside requests are blocked (the fonts come from `fonts/` in the repo, so the images show the real type), the date is frozen and the footer version is replaced, so an image only changes when the page does.

- **A change fails it:** open the HTML report artifact of the failing job; it shows the expected, actual and diff images.
- **The look changed on purpose:** run the **Visual baselines** workflow on the branch (Actions tab, or push a commit whose message contains `[snapshots]`), download its `visual-baselines` artifact into `tests/visual.spec.ts-snapshots/`, and commit the images in the same pull request.
- **Check a refactor locally first:** `VISUAL_LOCAL=1 npx playwright test tests/visual.spec.ts --project=desktop-chrome --project=iphone-16-safari` once on the old code (it writes macOS baselines, git-ignored), then again on the new code.
- **A refactor meant to keep the look (BB-97):** `npm run style-diff -- main` compares the computed style and box of `<html>`, `<body>` and every element in them, `::before` and `::after` included, between `main` and the working tree (run `npm run build` first if `src/` changed; it warns when `src/` is newer than `app.js`). It covers 11 screens at 1440×900 and 390×844 in dark and light, 38 states in all; a screen that exists on one size only is opened only there. It is stricter than the images: `toHaveScreenshot` accepts small colour shifts (BB-96's #E8EDEB → #F2F5F4 passed it), and the images miss hidden elements and states without a snapshot. `main` against `main` gives no differences, and the whole run takes about 3 minutes. `--only plan,quick` limits the states (an unknown name stops it); `scripts/style-diff.mjs` lists them, so add one when a refactor touches a screen that isn't listed. The command exits 1 when anything differs.

## Continuous integration

GitHub Actions runs every setup on each push and pull request (`.github/workflows/tests.yml`) and keeps each setup's HTML report for 14 days. Jobs run inside Playwright's own Docker image, which already has the browsers and their system libraries, so nothing is installed through apt. A first job, "playwright image", reads the image tag from `package-lock.json` (BB-98); if it fails, the six setup jobs never start and show as waiting, so look at that job first. `main` is protected: all six setups must pass before a pull request can merge or a push can land, admins included, and force-pushes are blocked. GitHub Pages publishes `main` as soon as it changes, so only tested code goes live.

A separate `static checks` job type-checks `tests/*.ts` and `playwright.config.ts` with `tsc` (strict, `tsconfig.json`, no emit), runs ESLint on the page code (BB-79) and the Prettier check on it and on the Playwright tests (BB-90; ESLint on the tests waits for typescript-eslint to support TypeScript 7, BB-99), checks the committed `app.js` matches a fresh build of `src/` (BB-86), and runs `npm audit --audit-level=high`, so a high or critical advisory in a test dependency fails the run. It also checks `src/app.js` and `theme.js` (`tsconfig.app.json`, non-strict: wrong DOM members, duplicate keys, type mix-ups; `src/app.js` has `// @ts-check` for editors). `src/engine.js` and the engine unit tests (`.mjs`) are not type-checked yet (BB-70); the app sees the engine as untyped until then.

## Test tool versions

The lockfile pins the exact test tool versions, so CI and a local run use the same Playwright and axe-core. Dependabot (`.github/dependabot.yml`) opens a weekly pull request for newer test tools and GitHub Actions. CI takes the Playwright container image from the `playwright-core` version in `package-lock.json` (`scripts/playwright-image.mjs`, BB-98), so a Playwright update needs no workflow edit. To move to newer versions by hand, run `npm update`, refresh the visual baselines if rendering changed, and commit in a pull request.

## Known issues

The suite found these when it was written. The tests let them through so that new problems still stand out, and they flag it when one gets fixed.

Marked `test.fail` (the test passes while the issue exists, and reports an unexpected pass once it's fixed: then remove the `test.fail` line): none at the moment.

Listed in `KNOWN` in `a11y.spec.ts` (once fixed, "the known issues are still there" fails: remove the id from `KNOWN`): none at the moment.

Remove the matching bullet here as well.
