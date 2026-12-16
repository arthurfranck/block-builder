# BB-98: CI takes the Playwright image tag from package-lock.json

**Problem.** The Playwright version was written in three places: `package-lock.json` and the container image in `tests.yml` and `visual-baselines.yml`. Dependabot updates only the lockfile, so every Playwright update failed all six test jobs on the "Check Playwright matches the image" step before any test ran (PR #95, 1.65.1 -> 1.65.2, run 48312015705). The guard caught the mismatch but someone still had to edit two files by hand.

**Options.**
- **Derive the tag in CI.** Chosen. A first job reads the version from the lockfile and outputs the image name; the jobs that run in the container use `needs.<job>.outputs` in `container.image` (GitHub allows the `needs` context there). The version lives in one place, so the guard step has nothing left to compare and goes.
- **A bot workflow that edits the image on Dependabot PRs.** Dependabot PRs get a read-only token, so it would need a PAT or a GitHub App: a secret to manage for a two-line edit. Rejected.
- **Ignore Playwright in Dependabot.** Loses security releases (1.65.2 is one). Rejected.

**Shape.**
- `scripts/playwright-image.mjs [package-lock.json]` prints `mcr.microsoft.com/playwright:v<playwright-core version>-noble`. No dependency, so the first job runs it with the runner's Node and no `npm ci`. Exits 1 with a message when the lockfile has no `playwright-core`.
- `tests.yml`: job `image` (name "playwright image") runs the script; `test` has `needs: image`. The six required check names don't change.
- `visual-baselines.yml`: the same job, with the same `if` as `baselines`, so ordinary branch pushes still run nothing.

**Reusable.** The script takes the lockfile path, so any repo running Playwright in its container can use it as is.

**Proof.** A unit test checks the script's output on fixtures (and the error when playwright-core is missing), and that no workflow writes a fixed `mcr.microsoft.com/playwright:v` tag again. The CI run on the PR proves GitHub resolves the image from the job output.

**Visual baselines (ADR 0009).** A Playwright update can still change rendering; that now shows as a visual diff on the Dependabot PR, which is the right signal, instead of a version error.
