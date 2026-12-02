# BB-96: one light background

Item BB-96 of the Block Builder backlog, found by the fresh-context review of PR #91 (BB-82, finding 1). The bug was already on `main` before BB-82.

## Problem
- The pre-paint `<style>` in `<head>` of `index.html` sets `[data-theme="light"] body{background:#F2F5F4}` (the same for Auto on a light device). That selector (0,1,1) beats `body{background:var(--bg)}` in `styles.css` (0,0,1), so the light page shows #F2F5F4.
- The light `--bg` token was #E8EDEB. In light mode it shows only on the phone: the sticky Plan / Settings tabs, the Edit plan bar, and the settings sheet with its header (`styles.css`, `.mtabs`, `.mbar`, `aside.setup` in the sheet, `.sheet-head`). These bars are a shade darker than the page they scroll over. On desktop, `--bg` only colours text (the chosen segment, tags, the toast), so nothing shows.
- Nothing checks that the pre-paint colours match the tokens: the BB-82 colour test reads `styles.css` only.

## Options
1. **Keep #F2F5F4: set the light `--bg` to it.** The desktop look stays as it is; on the phone the bars and the sheet now match the page.
2. **Use #E8EDEB: change the pre-paint style.** The whole light page gets a shade darker, on every screen.
3. **Drop the background from the pre-paint style.** Then the page would be painted by `styles.css` only, and the first paint could flash the browser's white before the stylesheet loads, which is what the pre-paint style exists to prevent (BB-66).

## Choice
Option 1 (Arthur, 2026-12-02). Plus a unit test that the pre-paint background and text colours in `index.html` equal the `--bg` and `--ink` tokens of each theme, so the two can't drift apart again.

The look changes on purpose on phones in light mode (the bars and the sheet), so new Linux visual baselines come from the Visual baselines workflow in the same PR.
