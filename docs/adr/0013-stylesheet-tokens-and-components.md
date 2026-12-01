# 0013. One stylesheet with tokens and shared components

- Status: Accepted
- Decided: 2026-12-01, BB-82 (options in [the BB-82 brainstorm](../brainstorms/bb-82-design-tokens.md))

## Context
The page's 480 lines of CSS sat in a `<style>` inside `index.html`. Colours were custom properties, but space, type and radius were literal values repeated hundreds of times, and the same patterns (a rounded choice, a choice card, a panel, a warning box, an uppercase label, a text input) were written out under several names. ADR 0008 ruled out a component library for now, so components here are CSS classes.

## Decision
- **Where:** all the CSS lives in `styles.css` at the repo root, loaded by `<link rel="stylesheet" href="styles.css?v=…">` in `<head>`, versioned like the scripts (BB-74; a test checks). It is a plain file, not built. Only the small pre-paint `<style>` stays inline in `<head>`, with `theme.js`, so the theme still applies before first paint (BB-66). The `@font-face` rules move with it; `scripts/fetch-fonts.mjs` now writes them there (ADR 0011).
- **Order:** five sections in cascade order, marked in comments: 1. fonts, 2. tokens (`/* tokens:start */` … `end`), 3. base, 4. components (`/* components:start */` … `end`), 5. layout and screens. Screen rules come last, so they can adjust a component.
- **Token names:**
  - Colours keep their names (`--bg`, `--surface`, `--surface-2`, `--ink`, `--muted`, `--line`, `--accent…`, run types `--easy`…, phases `--ph-…`, text variants `-t`, `--warn-bg/-ink`, `--lift`), defined once per theme. A theme applies to any element with `data-theme` (`dark` is also the `:root` default; `light`; `auto` follows the device), not only `<html>`.
  - Scales are numbered steps, smallest first: space `--sp-1`…`--sp-10` (2 to 24 px), type `--fs-1`…`--fs-12` (11 to 19 px), radius `--r-1`…`--r-7` plus `--r-pill`. Fonts `--f-display`, `--f-body`, `--f-mono`; overlays `--scrim`, `--shadow-pop`.
  - A value outside a scale (an optical tweak, a hero number) stays literal on purpose. New code picks from the scale; a value needed twice becomes a step.
- **Components:** `.btn`, `.linkbtn`, `.seg`, `.chip`, `.pill`, `.option`, `.card`, `.note`, `.field` with `.lbl`, `.input` and `.hint`, `.caps`. The markup uses them; a screen class keeps only what differs. A pattern written a second time becomes a component.
- **Docs page:** `docs/components.html` shows every token and component in dark and light side by side. It is generated (`npm run docs:components`, `scripts/components-page.mjs`): tokens are read from `styles.css`, examples are listed in the script. It loads `../styles.css` without `?v=`: a reference page, it may show the previous release for a few minutes after a deploy (GitHub Pages caches files), which is not worth a regeneration on every version bump.
- **Checks** (`tests/unit/styles.unit.mjs`): no colour literal outside the token section; every theme defines the same colour tokens and the two light blocks are identical; every `var()` in `styles.css` and `src/` names a token (or one of the few properties the markup sets per element); every component class is shown on the docs page, and the page is up to date.

## Alternatives considered
- **Several stylesheets** (tokens, components, screens): three requests and three `?v=`, and the cascade would depend on tag order.
- **CSS bundled by esbuild:** one more generated file to commit and check, for one file of CSS.
- **Namespaced token names** (`--color-bg`, `--space-200`): renames every use in CSS and `src/` for no gain at this size.
- **Components by grouped selectors only** (`.tchip,.qt{…}`): no markup change, but no shared name to reuse.
- **A hand-written docs page:** drifts as soon as a token changes.

## Consequences
- Good: `index.html` is markup only (about 110 lines). Colours, space, type and radius change in one place; light and dark can't drift apart unnoticed.
- Good: a new screen has a page to pick from, and a test that tells when a token is missing or a component isn't documented.
- Good: the look is unchanged (every computed style compared before and after on 44 states; visual baselines unchanged).
- Cost: one more request on first load (render-blocking, as the inline CSS was), and one more `?v=` to bump.
- Cost: numbered steps say nothing about use; the comments in the token section and the docs page carry that.
- Cost: values outside the scales stay literal in screen rules; the scales do not cover everything yet.

## Revisit when
- A component library comes in (ADR 0008, Revisit): components may move into it.
- The stylesheet passes about 1,000 lines, or a screen needs its own file: split by section, then consider bundling.
- A third theme is added: generate the theme blocks instead of copying them.
