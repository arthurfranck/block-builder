# BB-94: README screenshot from a script

Item BB-94 of the Block Builder backlog, a follow-up of BB-48 (its Done log row: "docs/screenshot.png not retaken").

## Problem
- `docs/screenshot.png` was last taken by hand (commit 8e45160, 2026-11-19). The main screen has changed since (new header buttons, the BB-48 plan), so the README shows an old page.
- CLAUDE.md asks for a retake "when the main screen changes noticeably" with fixed settings (1440×900, date frozen 6 Nov 2026, default example plan, no personal data), but nothing in the repo takes it: `grep -rn screenshot.png scripts tests package.json` finds nothing. Each retake depends on someone repeating the settings by hand.

## Options
1. **Retake by hand again.** No code; the next retake has the same problem.
2. **A visual test baseline copied to docs/.** The baselines are full-page Linux images of the plan (BB-85), not a 1440×900 first view, and they are made in CI.
3. **A small script (`npm run screenshot`)** that opens the page the way the tests do (frozen date, English, Paris time, empty storage, outside requests blocked) and saves the first 1440×900 view.

## Choice
Option 3: one command, same settings every time, reusing the test server (`tests/serve.mjs`) and the tests' frozen date. Text rendering still differs slightly between macOS and Linux (ADR 0009), which is acceptable for a README image.
