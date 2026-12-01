# BB-95: custom quality types in the hard-pace share

Item BB-95 of the Block Builder backlog, a follow-up of BB-48 (its Done log row: "custom hard types count 0 km at hard pace").

## Problem
- A quality run type you add under Customise workouts has no structure the engine knows: `workFor` returns nothing for it, so `watchPlan` sends one step of the whole distance at **easy** pace (`src/engine.js`).
- `hardPaceKm` (BB-48) counts only work steps at a hard pace, so these runs count 0 km and a week of custom quality runs never trips the ~25% check.
- The watch tells the runner to run a quality session at easy pace.

## Options (asked 2026-12-01)
1. Km less the warm-up and cool-down a built-in quality run gets at that weekly volume (2 × `WU_KM`).
2. The whole session km.
3. Keep 0 and say so.

For the watch: send the step with no pace target, or leave it at easy pace.

## Choice (Arthur, 2026-12-01)
Option 1, and no pace target on the watch. A quality run whose watch workout has no step at hard pace (custom types, a session without a watch workout, or one saved before this change at easy pace) counts its km less 2 × `WU_KM` of the week. Built-in sessions are unchanged: their hard-pace km were compared before and after on the five athlete profiles at all three levels (198 sessions, no difference).
