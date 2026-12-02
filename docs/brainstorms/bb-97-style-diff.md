# BB-97: computed-style diff between two git refs

Item BB-97 of the Block Builder backlog, from BB-82 (PR #91), to run before BB-80.

## Problem
- The visual snapshots (ADR 0009) cover 7 screens on 2 setups, and `toHaveScreenshot` accepts small colour changes: BB-96 changed the light `--bg` from #E8EDEB to #F2F5F4 and the local visual specs still passed.
- A refactor that is meant to keep the look (BB-80 rewrites how screens are drawn; merging more screen styles into components) needs a stricter check over more states.
- For BB-82 a one-off script compared every computed style of every element on 44 states before and after: about 40,000 element snapshots, one invisible difference found. It lived in a session scratchpad and needed two servers started by hand.

## Options
1. **Lower the visual threshold.** Catches colour shifts on the 7 screens only, and makes the snapshots flaky across font rendering.
2. **More visual snapshots.** More Linux images to keep, still blind to hidden elements and to properties that don't paint.
3. **A command that compares computed styles between two refs** (`npm run style-diff -- <base> [<head>]`): checks out each ref in a temporary git worktree, serves it, opens the same states in Chromium, dumps every element's computed style and box, and lists each element and property that differs. Local tool, not a test: a refactor runs it before its PR.

## Choice
Option 3. Details:
- **States** are a list in the script (name, steps, and the one viewport when the screen exists only there), run at 1440×900 and 390×844 in dark and light: 38 states. A state whose steps fail on one ref is reported, not fatal. `<html>` and `<body>` are compared too (the page background sits on `body`), and `::before` / `::after` in full. Same determinism as the visual spec: frozen date, Paris time, en-GB, outside requests blocked, reduced motion, footer version replaced.
- **Head** defaults to the working tree, so uncommitted changes are compared (after `npm run build`).
- **Element keys** are tag + index among siblings, not counting `style`, `script` and `link`, so moving the stylesheet out of `<body>` (BB-82) does not shift every key.
- **Output:** each distinct change once, with how many elements and states it touches; exit code 1 when anything differs, 0 when nothing does. Done when `main` against `main` gives 0.
- The diff logic is exported and unit-tested in Node; the browser part is checked by running it.
