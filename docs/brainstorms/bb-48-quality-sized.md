# BB-48: quality sized to the runner

**Problem.** The 2026-11-09 athlete audit put profile E (marathon, 6 runs, 80 km/wk, half 1:25) through the engine: 90+ km weeks with hill sessions of 7.5-9 km, tempo capped at 30 min, a fixed 2 km warm-up and cool-down, and no medium-long run. Sessions were the same size at 30 km/wk and at 90 km/wk. The other way round, a marathon-pace session reached 15 km of MP in a 45 km week (profile D), a third of the week at hard pace. BB-57 prototyped a "hard-pace share" check but it fired on 640 of 10,080 generated weeks, so it was parked here until sessions were sized.

**Scope (from the backlog and BB-54).** The engine stays in km (BB-54 decision, 2026-11-25). Keep the "Working well" rules: +10% cap, cutback rhythm, tapers, hard-day spacing, nothing hard within 2 days of the race.

**What sizes a session.** The week's km: the larger of the week's target and the volume run now (so a taper week doesn't shrink a strong runner's warm-up). Quick workouts and anything else that calls `workFor()` without a volume keep the old sizes.

**Options considered.**
- Scale sessions both ways (x0.8 at low volume, up to x1.5). Tried first: at 15-25 km/wk, smaller quality runs made the rest of the week smaller, and the BB-45 long-run share (long run at most 45% of the week at 3 runs) then shrank the long run too: profile A's peak long run fell from 11 to 8 km. Rejected.
- Scale up only, from 45 km/wk (x1 to x1.5), with per-type caps from Daniels-style shares of the week (tempo 10%, intervals 10%, race pace 12%, marathon pace 20%) whose floors are the old sizes, so smaller runners keep their sessions. Chosen. The one cut at low volume is marathon pace (8 km floor instead of up to 16 km): the old size was the audit's problem.
- Hard-pace share as a generator rule plus a week check. The generator scales its quality runs down until hard-pace km are under 22% of the week (against the target first, then against the week as built, since minimum runs and trims can leave it smaller); the check warns above 25%, so a generated plan leaves headroom and a hand edit gets flagged.

**Third quality run (was BB-55).** A third hard day is impossible with the spacing rule: a week holds at most three hard-or-long days with an easy day after each, so long run + 2 hard runs. BB-55's own example was "2 sessions + marathon-pace long run", so the third quality run is the long run: experienced runners get race-pace finishes from the build phase (tempo finish for 5K/10K), as do marathoners at 6+ runs. No new hard day, spacing unchanged. Long runs don't count in the hard-pace share (backlog: not MP km inside long runs).

**Medium-long run.** At 6+ runs, outside the taper: the easy day furthest from the long run (not the day before or after it), away from hard days if the days allow; min(75% of the long run, 20% of the week, long run - 2 km), only if 12 km or more. It stays an easy run (`typeId` easy, kind easy) with its own name, so effort colours, ICS, PDF and the watch need nothing new. The +10% trim shortens it last.

**Where the check doesn't apply.** Race week (sharpening before a short week, with race day left out the share is meaningless) and weeks of fewer than 3 runs (one session is a third of the running or more). Sweep: 10,368 plans (4 distances x 6 run counts x 8 volumes x 3 levels x 3 lengths x 3 race times x 2 type sets), 124,416 weeks: 16 trip the check, all at 10-15 km/wk for a half or marathon, already below the low-volume warning.

**Re-checking.** `node scripts/profiles.mjs` prints the five profiles week by week (quality runs, warm-up, km at hard pace, long run and its fast part, hard-pace share), so the next engine change can be compared before and after.
