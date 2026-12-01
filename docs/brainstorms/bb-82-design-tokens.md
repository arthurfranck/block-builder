# BB-82: design tokens and components

Item BB-82 of the Block Builder backlog (scalability review, 2026-11-23). Unblocked by ADR 0008 (no component library) and BB-85 (visual snapshots).

## Problem
- All the page's CSS (480 lines, 31 KB) sits in a `<style>` inside `<body>` of `index.html`, between the head and the markup. Every screen change edits the same file as the markup.
- Colours are already custom properties (`--bg`, `--surface`, `--ink`, the run-type and phase colours), but five colour literals remain (overlay and shadow), and space, type and radius are literal pixel values repeated across ~300 declarations (8px appears 48 times, 12.5px font 20 times).
- The same patterns are written out several times under different names: the rounded run-type choice (`.tchip`, `.qt`), the small choice card (`.qsz`, `.device`, `.icard`), the panel (`.profile`, `.grid-wrap`, `.customise`, `.intro-prev`, `.countdown`), the warning box (`.banner`, `.fwarn`, the week warning, `.intro-err`, `.theat`), the uppercase label (`.prefs-lbl`, `.tgrp .lbl`, `.qw .lbl`), the text input (in `.field`, the quick workout sheet, the weather form). A change to one is easy to miss in the others.
- Nothing shows what exists, so a new screen tends to add one more variant.

## Constraints
- CSP `style-src 'self' 'unsafe-inline'` stays as it is; a file from the repo fits `'self'`.
- No flash of the wrong theme: `theme.js` and the small inline `<style>` in `<head>` keep setting the theme and background before first paint.
- The page still opens from `file://` (a `<link>` to a relative file works there).
- The look must not change: the visual baselines (ADR 0009) must keep passing.

## Options
**Where the CSS goes**
1. **One `styles.css` at the repo root**, loaded by a `<link>` in `<head>` with `?v=` like the scripts. One request; the font URLs (`fonts/…`) stay valid because the file sits next to `index.html`.
2. **Several files** (`tokens.css`, `components.css`, `screens.css`). Clearer split, but three requests, three `?v=` to keep in step, and the cascade order now depends on tag order.
3. **CSS bundled by esbuild** from `src/css/`. Splits the source and keeps one output, but another generated file to commit and check, for 480 lines.

**Token names**
- A. Keep the colour names (`--bg`, `--surface`, `--ink`, `--easy`…), already used by `src/` in inline styles; add numbered scales for space (`--sp-1`…), type (`--fs-1`…) and radius (`--r-1`…).
- B. Rename everything to a namespaced scheme (`--color-bg`, `--space-200`). Reads well in a big design system, but renames every use in CSS and `src/` for no gain at this size.

**Components**
- I. Classes in CSS only, applied by grouping selectors (`.tchip,.qt{…}`): no markup change, but no reusable name either.
- II. **Real classes** (`.pill`, `.option`, `.card`, `.note`, `.input`, `.caps`, next to the existing `.btn`, `.seg`, `.chip`, `.field`) added to the markup; screen classes keep only what differs (padding, size).
- III. A component library (Lit, Preact). Ruled out by ADR 0008 for now.

**The docs page**
- Hand-written HTML: drifts as soon as a token changes.
- **Generated** by a script from `styles.css` (tokens) and a list of examples, checked fresh by a test.

## Choice
1 + A + II, generated docs page. One file, same cascade as today, no rename in `src/`. Each token and component gets a test-backed rule:
- colour literals only in the token section;
- every theme defines the same colour tokens, the two light blocks (chosen, and Auto on a light device) are identical;
- every `var()` names a token;
- every component class appears in `docs/components.html`, and the page is regenerated when tokens change.

The themes move from `:root[data-theme=…]` to `[data-theme=…]`, so any element can carry a theme: the docs page shows dark and light side by side with no script.

Values outside a scale (optical tweaks such as `7px 13px` on a button, hero numbers at 54 px) stay literal; new code picks from the scales. Only exact matches are replaced, so the look is unchanged.

## How to check "nothing changes"
- Visual snapshots (ADR 0009), locally with `VISUAL_LOCAL=1` before and after, and in CI on Linux.
- Stricter, once for this change: every computed style of every element compared before and after on 44 states (desktop and phone, dark and light, plan, settings, display panel, run editor, My plans, quick workout, watch dialog, setup steps, setup warnings, weather). One difference: `min-width:0` on the fixed-width pace input of the quick workout sheet, with no change in size or position.
