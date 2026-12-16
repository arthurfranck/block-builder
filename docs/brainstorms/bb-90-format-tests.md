# BB-90: Prettier on the Playwright tests (ESLint later)

**Problem.** BB-79 put Prettier and ESLint on the page scripts but left the Playwright tests (`tests/**/*.ts`, `playwright.config.ts`) out, so that diff stayed the page only. The tests use their own style (single quotes, hand-wrapped lines): 19 files fail `prettier --check` today (2026-12-16): the 18 `.ts` files under `tests/` and `playwright.config.ts`.

**What changed in the plan.** The item asked for Prettier and ESLint with typescript-eslint. typescript-eslint 8.76.0 (latest) supports TypeScript `>=4.8.4 <6.1.0`; this repo is on TypeScript 7.0.2, so `npm install typescript-eslint` stops with ERESOLVE. Forcing it would not help: TypeScript 7's npm package has no JS API (`require('typescript').createSourceFile` is undefined), which typescript-eslint's parser needs.

**Options.**
1. **Prettier now, ESLint later.** Chosen by Arthur (2026-12-16). Prettier parses TypeScript itself, no new dependency. ESLint on the tests becomes its own item, blocked until typescript-eslint supports TypeScript 7.
2. **A second TypeScript (6.0) for typescript-eslint through npm `overrides`.** Lints now, but two TypeScript versions in the lockfile, a workaround to undo later, and Dependabot noise. Rejected.

**Shape.**
- Same `.prettierrc.json` as the page scripts (width 120, double quotes, `embeddedLanguageFormatting: "off"`): one style across the repo.
- `npm run format` and `format:check` cover `tests/**/*.ts` and `playwright.config.ts`, so CI's static checks job and the pre-commit hook check them with no other change.
- One reformat commit (formatting plus the two `package.json` script lines), listed in `.git-blame-ignore-revs` so `git blame` skips it; the docs come in a later commit. The PR is merged with a merge commit (not squash or rebase), so that SHA stays in `main`'s history.

**Proof.** `npm run format:check` passes; `npm run typecheck` passes; the whole Playwright suite on desktop-chrome and iphone-16-safari passes after the reformat (every spec file is touched); CI runs the six setups.
