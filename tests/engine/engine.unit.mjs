/* Plan engine unit tests (BB-7): run with `npm run test:engine` (Node's own test runner, no browser).
   The five athlete profiles come from the 2026-11-09 athlete audit (backlog "Athlete test profiles"), in profiles.mjs
   (shared with scripts/profiles.mjs, which prints them week by week).
   Text is not translated here: the engine without setLocale returns keys, so warnings start with their key. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../src/engine.js';

import { PROFILES, base, types, km } from './profiles.mjs';

const TAPER = { '5k': 1, '10k': 1, hm: 2, m: 3 };

for (const level of ['regular', 'new', 'experienced'])
for (const [name, { inp: p, on }] of Object.entries(PROFILES)) {
  describe(`profile ${name} · ${level}`, () => {
    const inp = { ...base, ...p, level };
    const ty = types(on);
    const plan = E.generate(inp, ty);
    const W = plan.weeks;
    const raceWeek = W[W.length - 1];
    const race = raceWeek.sessions.find((s) => s.kind === 'race');

    test('has the weeks asked for, ending on race day', () => {
      assert.equal(W.length, p.weeks);
      assert.ok(race, 'race day in the last week');
      assert.equal(race.km, +E.distKm(inp).toFixed(1));
    });

    test('tapers 1 / 1 / 2 / 3 weeks for 5K / 10K / half / marathon', () => {
      const n = Math.min(TAPER[E.cat(E.distKm(inp))], Math.max(1, Math.floor(p.weeks / 4)));
      assert.equal(W.filter((w) => w.phase === 'taper').length, n);
    });

    test('cuts back every 4th week before the taper (every 3rd for new runners)', () => {
      const nb = W.filter((w) => w.phase !== 'taper').length, every = level === 'new' ? 3 : 4;
      W.forEach((w, i) => assert.equal(w.cutback, i < nb - 1 && nb >= 5 && (i + 1) % every === 0, `week ${w.n}`));
    });

    test('grows at most 10% a week (cutbacks and taper skipped)', () => {
      W.forEach((w, i) => {
        if (i === 0 || w.cutback || w.phase === 'taper') return;
        const ref = W[i - 1].cutback ? km(W[i - 2]) : km(W[i - 1]);
        assert.ok(km(w) <= ref * 1.1 + 0.05, `week ${w.n}: ${km(w)} km after ${ref} km`);
      });
      assert.ok(!E.warnings(inp, ty, plan, false).some((x) => x.startsWith('wa_steep')));
    });

    test('keeps hard runs to the level: new 1, regular 2 from 5 runs, experienced 2 from 4 runs', () => {
      const max = level === 'new' ? 1 : p.runs <= (level === 'experienced' ? 3 : 4) ? 1 : 2;
      assert.equal(E.maxHardRuns(inp), max);
      for (const w of W) assert.ok(w.sessions.filter((s) => s.kind === 'hard').length <= max, `week ${w.n}`);
    });

    test('spaces hard runs from each other and from the long run (no week check fires)', () => {
      W.forEach((w, i) => assert.deepEqual(E.weekChecks(w, inp, W[i - 1]).map((c) => c.k), [], `week ${w.n}`));
    });

    test('puts nothing hard within 2 days of the race, and strides the day before when it is a run day', () => {
      for (const s of raceWeek.sessions) if (s.kind === 'hard') assert.ok(race.day - s.day >= 3, `${s.typeId} on day ${s.day}`);
      const before = raceWeek.sessions.find((s) => s.day === race.day - 1);
      if (before) assert.equal(before.typeId, 'strides');
    });

    test('BB-45: the long run is at most ~40% of the week (45% at 3 runs, 50% at 2)', () => {
      const share = E.LONG_SHARE(p.runs);
      for (const w of W.slice(0, -1)) {
        const long = w.sessions.find((s) => s.kind === 'long');
        if (long) assert.ok(long.km <= share * km(w) + 0.01, `week ${w.n}: ${long.km} of ${km(w)} km`);
      }
    });

    test('BB-45: the long run stays under 2:30 (half) / 3:00 (marathon) at easy pace', () => {
      const P = E.paces(inp), max = E.LONG_MAX_MIN[E.cat(E.distKm(inp))];
      if (!max) return;
      for (const w of W) for (const s of w.sessions) if (s.kind === 'long') assert.ok(E.durSec(s.km, P.sec.easy) <= max * 60 + 1, `week ${w.n}: ${s.km} km`);
    });

    test('BB-45: the long run grows by at most +2 km or +15 min on the last full week', () => {
      const P = E.paces(inp), step = Math.max(2, E.kmIn(15 * 60, P.sec.easy));
      let last = p.curLong;
      for (const w of W) {
        const long = w.sessions.find((s) => s.kind === 'long');
        if (!long || w.phase === 'taper') continue;
        assert.ok(long.km <= last + step + 0.01, `week ${w.n}: ${long.km} km after ${last} km`);
        if (!w.cutback) last = long.km;
      }
    });

    test('gives every run a watch workout', () => {
      for (const w of W) for (const s of w.sessions) assert.ok(s.watch && s.watch.blocks.length, `week ${w.n} ${s.typeId}`);
    });
  });
}

/* Known gaps, kept visible until their backlog items land. */
describe('BB-41 · week 1 against the volume run now', () => {
  for (const level of ['regular', 'new', 'experienced']) for (const [name, { inp: p, on }] of Object.entries(PROFILES)) {
    test(`${level} · profile ${name.split(' ·')[0]}: week 1 stays within the stated weekly volume`, () => {
      const inp = { ...base, ...p, level }, plan = E.generate(inp, types(on));
      assert.ok(km(plan.weeks[0]) <= p.curVol + 0.01, `week 1: ${km(plan.weeks[0])} km for ${p.curVol} km/wk`);
      assert.ok(!E.warnings(inp, types(on), plan, false).some((x) => x.startsWith('wa_w1')));
    });
  }
  test('when the shortest runs already add up to more, the plan says so', () => {
    const inp = { ...base, dist: '10k', runs: 6, days: E.DEFAULT_DAYS[6], longDay: 6, curVol: 15, curLong: 6, weeks: 10 };
    const plan = E.generate(inp, types());
    assert.ok(km(plan.weeks[0]) > 15);
    assert.deepEqual(E.warnings(inp, types(), plan, false).filter((x) => x.startsWith('wa_w1')).map((x) => x.split(' ')[0]), ['wa_w1']);
    assert.deepEqual(E.warnings({ ...inp, level: 'new' }, types(), E.generate({ ...inp, level: 'new' }, types()), false).filter((x) => x.startsWith('wa_w1')).map((x) => x.split(' ')[0]), ['wa_w1New']);
    assert.deepEqual(E.warnings(inp, types(), plan, true).filter((x) => x.startsWith('wa_w1')).map((x) => x.split(' ')[0]), ['wa_w1Edit']);
  });
});

describe('BB-49 · experience level', () => {
  const A = { ...base, ...PROFILES['A · beginner half, 3 runs, 15 km/wk'].inp }, onA = PROFILES['A · beginner half, 3 runs, 15 km/wk'].on;
  const D = { ...base, ...PROFILES['D · slow marathon, 4 runs, half in 2:30'].inp };
  const shape = (plan) => plan.weeks.map((w) => [w.phase, w.cutback, w.sessions.map((s) => [s.day, s.typeId, s.km])]);
  const hard = (w) => w.sessions.filter((s) => s.kind === 'hard').length;

  test('no level, or an unknown one, builds the same plan as Regular', () => {
    const reg = shape(E.generate({ ...D, level: 'regular' }, types()));
    assert.deepEqual(shape(E.generate(D, types())), reg);
    assert.deepEqual(shape(E.generate({ ...D, level: 'pro' }, types())), reg);
    assert.equal(E.levelOf({}), 'regular');
  });

  test('new: no hard runs in the base phase, at most 1 a week after', () => {
    const W = E.generate({ ...A, level: 'new' }, types(onA)).weeks;
    for (const w of W) assert.ok(hard(w) <= (w.phase === 'base' ? 0 : 1), `week ${w.n} (${w.phase})`);
    assert.ok(W.some((w) => w.phase === 'build' && hard(w) === 1), 'hard runs start in build');
  });

  test('new: shorter minimum runs keep week 1 within the stated weekly volume (profile A)', () => {
    const W = E.generate({ ...A, level: 'new' }, types(onA)).weeks;
    assert.ok(km(W[0]) <= A.curVol + 0.01, `week 1: ${km(W[0])} km for ${A.curVol} km/wk`);
    for (const w of W) for (const s of w.sessions) if (s.kind === 'easy') assert.ok(s.km >= 3, `week ${w.n}: ${s.km} km`);
  });

  test('experienced: 2 hard runs a week at 4 runs in build and peak (profile D), still spaced', () => {
    const inp = { ...D, level: 'experienced' }, W = E.generate(inp, types()).weeks;
    assert.ok(W.filter((w) => (w.phase === 'build' || w.phase === 'peak') && !w.cutback).every((w) => hard(w) === 2));
    W.forEach((w, i) => assert.deepEqual(E.weekChecks(w, inp, W[i - 1]).map((c) => c.k), [], `week ${w.n}`));
  });

  test('experienced: keeps 1 hard run when the days leave no gap (Thu-Fri-Sat-Sun)', () => {
    const inp = { ...D, level: 'experienced', days: [3, 4, 5, 6] }, W = E.generate(inp, types()).weeks;
    for (const w of W) assert.ok(hard(w) <= 1, `week ${w.n}`);
  });

  test('week check names the new-runner limit', () => {
    const inp = { ...base, ...PROFILES['C · weekday half, Mon-Fri, long run Friday'].inp };
    const W = E.generate(inp, types()).weeks, w = W.find((x) => hard(x) === 2);
    assert.deepEqual(E.weekChecks(w, { ...inp, level: 'new' }, null).map((c) => c.txt.split(' ')[0]), ['wk_tooHardNew']);
    assert.deepEqual(E.weekChecks(w, inp, null).map((c) => c.k), []);
  });
});

describe('pace and time', () => {
  test('durSec and kmIn convert both ways', () => {
    assert.equal(E.durSec(10, 300), 3000);
    assert.equal(E.kmIn(3000, 300), 10);
  });
});

describe('BB-45 · profile D (slow marathoner)', () => {
  test('long run no longer takes ~46-49% of the week, and peaks under 3 hours', () => {
    const inp = { ...base, ...PROFILES['D · slow marathon, 4 runs, half in 2:30'].inp };
    const W = E.generate(inp, types()).weeks.slice(0, -1);
    const longs = W.map((w) => w.sessions.find((s) => s.kind === 'long').km);
    assert.ok(Math.max(...W.map((w, i) => longs[i] / km(w))) <= 0.4 + 0.01);
    assert.ok(E.durSec(Math.max(...longs), E.paces(inp).sec.easy) <= 180 * 60);
  });
});

describe('paces', () => {
  test('a recent race gives VDOT paces, fastest to slowest in the right order', () => {
    const P = E.paces({ ...base, dist: '10k', recDist: '10', recTime: '46:00' });
    assert.ok(P.vdot > 43 && P.vdot < 47, `vdot ${P.vdot}`);
    assert.ok(P.sec.rep < P.sec.interval && P.sec.interval < P.sec.tempo && P.sec.tempo < P.sec.easy);
    assert.match(P.txt.easy, /^\d:\d\d\/km$/);
  });
  test('without a race time, effort words and default seconds', () => {
    const P = E.paces({ ...base, dist: 'hm' });
    assert.equal(P.vdot, null);
    assert.equal(P.txt.easy, 'pe_easy');
    assert.equal(P.sec.easy, 400);
  });
  test('race times read mm:ss first, then h:mm, and a lone number as minutes', () => {
    assert.equal(E.raceTimeSec('46:00', 10), 2760);
    assert.equal(E.raceTimeSec('1:45', 21.0975), 6300);
    assert.equal(E.raceTimeSec('52', 10), 3120);
    assert.equal(E.raceTimeSec('9:99', 10), null);
  });
});

describe('watch workouts', () => {
  test('a quality session gets warm-up and cool-down halves of its wucd', () => {
    const P = E.paces({ ...base, dist: '10k' });
    const w = E.workFor({ id: 'intervals' }, { p: 0.5, D: 10, c: '10k', taper: false, P });
    const wp = E.watchPlan('hard', 9, w);
    assert.deepEqual(wp.wu, ['d', 2]);
    assert.deepEqual(wp.cd, ['d', 2]);
    assert.equal(wp.blocks[0].steps[0].pace, 'interval');
  });
  test('an easy run is one block, a race one race-pace step', () => {
    assert.deepEqual(E.watchPlan('easy', 8), { blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', 8], pace: 'easy' }] }] });
    assert.equal(E.watchPlan('race', 21.1).blocks[0].steps[0].pace, 'race');
  });
});

describe('BB-42 · recovery weeks after the race', () => {
  const C = { ...base, ...PROFILES['C · weekday half, Mon-Fri, long run Friday'].inp };
  const M = { ...base, ...PROFILES['E · experienced marathon, 6 runs, 80 km/wk'].inp };

  test('off by default: the plan ends on race day', () => {
    const W = E.generate(C, types()).weeks;
    assert.equal(W.length, C.weeks);
    assert.ok(W[W.length - 1].sessions.some((s) => s.kind === 'race'));
  });

  for (const [n, inp] of [['half', C], ['marathon', M]]) for (const rw of [1, 2]) {
    test(`${n}, ${rw} week(s): easy weeks appended after race day`, () => {
      const plan = E.generate({ ...inp, recWeeks: rw }, types());
      const W = plan.weeks, ri = W.findIndex((w) => w.sessions.some((s) => s.kind === 'race'));
      assert.equal(ri, inp.weeks - 1, 'race week stays where it was');
      assert.equal(W.length, inp.weeks + rw);
      assert.equal(plan.meta.recN, rw);
      const race = W[ri].sessions.find((s) => s.kind === 'race');
      const peak = Math.max(...W.slice(0, ri).map(km));
      const fr = n === 'marathon' ? [0.3, 0.5] : [0.4, 0.6];
      W.slice(ri + 1).forEach((w, r) => {
        assert.equal(w.phase, 'recovery');
        assert.equal(w.start, E.iso(E.addDays(E.parseISO(W[ri].start), 7 * (r + 1))));
        assert.ok(w.sessions.every((s) => s.kind === 'easy' || s.kind === 'recovery'), `week ${w.n}: easy runs only`);
        assert.ok(w.sessions.length < inp.runs, `week ${w.n}: fewer runs`);
        assert.ok(km(w) <= peak * fr[r] + 3, `week ${w.n}: ${km(w)} km after a ${peak} km peak`);
        for (const s of w.sessions) assert.ok(7 * (r + 1) + s.day - race.day >= 3, `week ${w.n}: run ${s.day} too soon after the race`);
      });
      if (rw === 2) assert.ok(W[ri + 2].sessions.some((s) => s.typeId === 'strides') === types().find((t) => t.id === 'strides').on);
    });
  }

  test('no recovery weeks for a personal plan, and the +10% and readiness checks ignore them', () => {
    assert.equal(E.generate({ ...C, goal: 'fitness', recWeeks: 2 }, types()).weeks.length, C.weeks);
    const inp = { ...M, recWeeks: 2 }, plan = E.generate(inp, types());
    const w0 = E.warnings({ ...M }, types(), E.generate(M, types()), false).map((x) => x.split(' ')[0]);
    assert.deepEqual(E.warnings(inp, types(), plan, false).map((x) => x.split(' ')[0]), w0);
  });
});

describe('BB-34 · what a new plan still needs', () => {
  test('blank distance, race date and weeks are missing, in setup order, each tied to its step (longest run optional, BB-72)', () => {
    const blank = { goal: 'race', dist: '', raceDate: '', weeks: '', curVol: '', curLong: '', runs: 0 };
    const m = E.missingSetup(blank);
    assert.deepEqual(m, ['needDist', 'needDate', 'needWeeks', 'needVol', 'needRuns']);
    assert.deepEqual(m.map((k) => E.SETUP_STEP[k]), [2, 2, 2, 3, 4]);
    assert.deepEqual(E.missingSetup({ ...blank, goal: 'fitness' }).includes('needDate'), false);
    const g = E.genInputs(blank);
    assert.ok(E.DISTS.some((d) => d.k === g.dist) && /^\d{4}-\d\d-\d\d$/.test(g.raceDate) && g.weeks === 12);
    assert.ok(E.generate(g, types()).weeks.length === 12, 'a stand-in plan can still be built behind the message');
  });
});

describe('suggested weekly volume (BB-71)', () => {
  test('by level and distance, from the table', () => {
    for (const [level, row] of Object.entries(E.VOL_SUGGEST))
      ['5k', '10k', 'hm', 'm'].forEach((dist, i) => assert.equal(E.suggestVol({ dist, level }), row[i], `${level} ${dist}`));
  });
  test('no level reads as Regular; no distance yet gives no suggestion', () => {
    assert.equal(E.suggestVol({ dist: 'hm' }), 55);
    assert.equal(E.suggestVol({ dist: '', level: 'new' }), null);
  });
  test('custom distances sit between the nearest two, rounded to whole km, clamped at the ends', () => {
    assert.equal(E.suggestVol({ dist: 'custom', customKm: 15, level: 'regular' }), 47);
    assert.equal(E.suggestVol({ dist: 'custom', customKm: 30, level: 'regular' }), 61);
    assert.equal(E.suggestVol({ dist: 'custom', customKm: 3, level: 'new' }), 12);
    assert.equal(E.suggestVol({ dist: 'custom', customKm: 7, level: 'new' }), 15);
    assert.equal(E.suggestVol({ dist: 'custom', customKm: 100, level: 'experienced' }), 100);
  });
  test('wide gaps between levels, and no suggestion triggers the low-volume warning', () => {
    ['5k', '10k', 'hm', 'm'].forEach((dist, i) => {
      assert.ok(E.VOL_SUGGEST.regular[i] - E.VOL_SUGGEST.new[i] >= 15, `new to regular ${dist}`);
      assert.ok(E.VOL_SUGGEST.experienced[i] - E.VOL_SUGGEST.regular[i] >= 15, `regular to experienced ${dist}`);
    });
    for (const level of ['new', 'regular', 'experienced']) for (const dist of ['5k', '10k', 'hm', 'm']) {
      const inp = { ...base, ...PROFILES['C · weekday half, Mon-Fri, long run Friday'].inp, dist, level };
      inp.curVol = E.suggestVol(inp);
      assert.ok(!E.warnings(inp, types(), E.generate(inp, types()), false).some((w) => w.startsWith('wa_lowVol')), `${level} ${dist}`);
    }
  });
});

describe('optional longest recent run (BB-72)', () => {
  const C = PROFILES['C · weekday half, Mon-Fri, long run Friday'].inp;
  test('empty: estimated as 35% of the weekly volume, 0.5 km steps, 3 to 45 km; typed: used as is', () => {
    assert.equal(E.longOf({ curVol: 30, curLong: '' }), 10.5);
    assert.equal(E.longOf({ curVol: 15 }), 5.5);
    assert.equal(E.longOf({ curVol: 5, curLong: '' }), 3);
    assert.equal(E.longOf({ curVol: 200, curLong: '' }), 45);
    assert.equal(E.longOf({ curVol: 30, curLong: 16 }), 16);
  });
  test('a plan builds without it, and its first long run starts from the estimate', () => {
    const inp = { ...base, ...C, curLong: '' };
    assert.deepEqual(E.missingSetup(inp), []);
    const empty = E.generate(inp, types()), typed = E.generate({ ...inp, curLong: E.longOf(inp) }, types());
    assert.deepEqual(empty.weeks.map(km), typed.weeks.map(km));
  });
  test('the marathon "longest run under 14 km" warning needs a typed value', () => {
    const D = { ...base, ...PROFILES['D · slow marathon, 4 runs, half in 2:30'].inp };
    const has = (inp) => E.warnings(inp, types(), E.generate(inp, types()), false).some((w) => w.startsWith('wa_mLong'));
    assert.equal(has({ ...D, curLong: 12 }), true);
    assert.equal(has({ ...D, curLong: '' }), false);
  });
});

describe('warnings by field (BB-27)', () => {
  const D = { ...base, ...PROFILES['D · slow marathon, 4 runs, half in 2:30'].inp };
  test('setup problems name their field, plan problems none; warnings() is the same list of messages', () => {
    const inp = { ...D, weeks: 8, curVol: 20, curLong: 10, days: [4, 5, 6, 0], runs: 4 };
    const plan = E.generate(inp, types()), items = E.warningItems(inp, types(), plan, false);
    assert.deepEqual(items.map((x) => x.m), E.warnings(inp, types(), plan, false));
    const by = Object.fromEntries(items.map((x) => [x.m.split(' ')[0], x.f]));
    assert.equal(by.wa_short, 'weeks');
    assert.equal(by.wa_lowVol, 'curVol');
    assert.equal(by.wa_mLong, 'curLong');
    for (const x of items) assert.ok(x.f === null || E.SETUP_FIELDS.includes(x.f), x.m);
    assert.ok(items.some((x) => x.f === null), 'a plan problem (e.g. goal readiness) has no field');
  });
});

describe('engine stands alone (BB-79)', () => {
  const C = { ...base, ...PROFILES['C · weekday half, Mon-Fri, long run Friday'].inp };
  test('a Personal plan with no start date starts next Monday, without anything from the page', () => {
    const plan = E.generate({ ...C, goal: 'fitness', startDate: '' }, types());
    const start = E.parseISO(plan.weeks[0].start), today = new Date();
    assert.equal(plan.weeks[0].start, E.nextMonday());
    assert.equal(start.getDay(), 1);
    assert.ok(start > today && start - today <= 7 * 864e5, 'within the coming week');
  });
});

describe('BB-48 · quality sized to the runner', () => {
  const C = { ...base, ...PROFILES['C · weekday half, Mon-Fri, long run Friday'].inp };
  const D = { ...base, ...PROFILES['D · slow marathon, 4 runs, half in 2:30'].inp };
  const Ep = { ...base, ...PROFILES['E · experienced marathon, 6 runs, 80 km/wk'].inp };
  const B = { ...base, ...PROFILES['B · weekend 10K, Fri-Sat-Sun'].inp };
  const hardOf = (w) => w.sessions.filter((s) => s.kind === 'hard');
  const longOfW = (w) => w.sessions.find((s) => s.kind === 'long');
  const fastOf = (s) => (s.watch.blocks[0].steps.length > 1 ? s.watch.blocks[0].steps[1] : null);
  const full = (w) => !w.cutback && (w.phase === 'build' || w.phase === 'peak');

  test('warm-up and cool-down: 2 km each, 2.5 km from 50 km/wk, 3 km from 70 km/wk; race week keeps 2 km', () => {
    assert.deepEqual([30, 49, 50, 69, 70, 120].map(E.WU_KM), [2, 2, 2.5, 2.5, 3, 3]);
    for (const [inp, wu] of [[C, 2], [Ep, 3]])
      for (const w of E.generate(inp, types()).weeks) {
        const race = w.sessions.some((s) => s.kind === 'race');
        for (const s of hardOf(w)) if (s.watch.wu) assert.deepEqual([s.watch.wu, s.watch.cd], [['d', race ? 2 : wu], ['d', race ? 2 : wu]], `week ${w.n} ${s.typeId}`);
      }
    for (const dist of ['5k', '10k']) {
      const inp = { ...base, dist, runs: 5, days: E.DEFAULT_DAYS[5], longDay: 6, curVol: 80, curLong: '', weeks: 10 }, P = E.paces(inp);
      for (const s of hardOf(E.generate(inp, types()).weeks.at(-1))) {
        const wp = s.watch, len = wp.wu[1] + wp.cd[1] + wp.blocks.reduce((a, b) => a + b.n * b.steps.reduce((k, x) => k + (x.g[0] === 'd' ? x.g[1] : x.g[1] / (P.sec[x.pace || 'easy'] || P.sec.easy)), 0), 0);
        assert.ok(len <= s.km + 0.5, `${dist} race week ${s.typeId}: watch ${len.toFixed(1)} km for ${s.km} km`);
      }
    }
  });

  test('a medium-long run that does not fit leaves its km to the easy runs (6 runs, 50 km/wk)', () => {
    const inp = { ...Ep, curVol: 50, curLong: 16 };
    for (const w of E.generate(inp, types()).weeks) if (w.phase !== 'taper') assert.ok(km(w) >= w.target - 1.5, `week ${w.n}: ${km(w)} km for ${w.target}`);
  });

  test('profile E (80 km/wk): bigger sessions than the audit found, each under its share of the week', () => {
    const inp = Ep, P = E.paces(inp), W = E.generate(inp, types()).weeks;
    const tempoMin = Math.max(...W.flatMap((w) => hardOf(w).filter((s) => s.typeId === 'tempo')
      .map((s) => s.watch.blocks.reduce((a, b) => a + b.n * b.steps.filter((x) => x.pace === 'tempo').reduce((k, x) => k + (x.g[0] === 't' ? x.g[1] : x.g[1] * P.sec.tempo), 0), 0) / 60)));
    assert.ok(tempoMin > 30, `longest tempo ${tempoMin} min (was capped at 30)`);
    const hills = W.flatMap((w) => hardOf(w).filter((s) => s.typeId === 'hills'));
    assert.ok(hills.length && hills.every((s) => s.km >= 10), `hills ${hills.map((s) => s.km)} km (were 7.5-9)`);
    for (const w of W) for (const s of hardOf(w)) {
      const cap = { tempo: 12, intervals: 8, racepace: 18 }[s.typeId];
      if (cap) assert.ok(E.hardPaceKm(s, P) <= cap + 0.01, `week ${w.n} ${s.typeId}: ${E.hardPaceKm(s, P)} km`);
    }
  });

  test('a runner at 45 km/wk or less keeps the session sizes from before; quick workouts (no volume) too', () => {
    const P = E.paces({ ...base, dist: 'hm' });
    for (const id of ['tempo', 'intervals', 'hills', 'racepace'])
      for (const p of [0.2, 0.5, 1]) {
        const ctx = { p, D: 21.0975, c: 'hm', taper: false, P, phase: 'build' };
        const a = E.workFor({ id }, ctx), b = E.workFor({ id }, { ...ctx, vol: 40 });
        assert.equal(a.wucd, 4);
        assert.deepEqual([b.text, b.km, b.wucd], [a.text, a.km, a.wucd], `${id} at p ${p}`);
      }
  });

  test('medium-long run mid-week at 6+ runs: ~75% of the long run, at most 20% of the week, two days or more from it', () => {
    const W = E.generate(Ep, types()).weeks;
    for (const w of W) {
      const ml = w.sessions.filter((s) => s.name === 'medLong');
      if (w.phase === 'taper') { assert.equal(ml.length, 0, `week ${w.n}`); continue; }
      assert.equal(ml.length, 1, `week ${w.n}`);
      const [m] = ml, long = longOfW(w);
      assert.equal(m.kind, 'easy');
      assert.ok(m.km >= 12 && m.km <= 0.75 * long.km + 0.25 && m.km <= 0.2 * km(w) + 0.5, `week ${w.n}: ${m.km} km, long ${long.km}, week ${km(w)}`);
      assert.ok(E.cyc(m.day, long.day) >= 2, `week ${w.n}: day ${m.day}`);
      assert.match(m.desc, /w_medLong$/);
    }
    for (const inp of [C, D]) assert.ok(!E.generate(inp, types()).weeks.some((w) => w.sessions.some((s) => s.name === 'medLong')), 'none below 6 runs');
  });

  test('marathon-pace long runs from build at 6+ runs (profile E), only in peak at 4 runs (profile D, regular)', () => {
    for (const [inp, from] of [[Ep, 'build'], [D, 'peak'], [{ ...D, level: 'experienced' }, 'build']]) {
      const W = E.generate(inp, types()).weeks;
      for (const w of W.filter(full)) {
        const long = longOfW(w), f = fastOf(long);
        const want = w.phase === 'peak' || from === 'build';
        assert.equal(!!f, want, `${inp.level || 'regular'} ${inp.runs} runs, week ${w.n} (${w.phase})`);
        if (f) assert.ok(f.pace === 'race' && f.g[1] <= long.km / 2, `week ${w.n}: ${f.g[1]} of ${long.km} km`);
      }
      for (const w of W.filter((x) => x.cutback || x.phase === 'base')) if (longOfW(w)) assert.equal(fastOf(longOfW(w)), null, `week ${w.n}`);
    }
    const peakFast = (inp) => Math.max(...E.generate(inp, types()).weeks.filter((w) => w.phase === 'peak' && !w.cutback).map((w) => fastOf(longOfW(w)).g[1]));
    assert.ok(peakFast(Ep) > peakFast({ ...Ep, runs: 5, days: E.DEFAULT_DAYS[5] }), 'longer marathon-pace finish at 6 runs');
  });

  test('experienced: the long run is a third quality run (5K / 10K: finish at tempo in build and peak)', () => {
    const reg = E.generate(B, types()).weeks, exp = E.generate({ ...B, level: 'experienced' }, types()).weeks;
    assert.ok(!reg.some((w) => w.phase === 'build' && longOfW(w) && fastOf(longOfW(w))), 'regular: none in build');
    const q = exp.filter((w) => full(w) && longOfW(w));
    assert.ok(q.length && q.every((w) => fastOf(longOfW(w)).pace === 'tempo'), 'experienced: every full build and peak week');
    assert.ok(E.qualityLong('5k', 3, 'experienced') && E.qualityLong('m', 6, 'new') && !E.qualityLong('m', 5, 'regular'));
  });

  test('hard-pace km: work steps only, time steps through their pace, long runs and warm-ups left out', () => {
    const P = E.paces({ ...base, dist: '10k', recDist: '10', recTime: '46:00' });
    const sess = (kind, watch) => ({ kind, km: 10, watch });
    assert.equal(E.hardPaceKm(sess('hard', { wu: ['d', 2], cd: ['d', 2], blocks: [{ n: 5, steps: [{ p: 'work', g: ['d', 1], pace: 'interval' }, { p: 'recovery', g: ['t', 120], pace: null }] }] }), P), 5);
    assert.equal(E.hardPaceKm(sess('hard', { blocks: [{ n: 1, steps: [{ p: 'work', g: ['t', 20 * 60], pace: 'tempo' }] }] }), P), (20 * 60) / P.sec.tempo);
    assert.equal(E.hardPaceKm(sess('hard', { blocks: [{ n: 6, steps: [{ p: 'work', g: ['t', 75], pace: null }] }] }), P), (6 * 75) / P.sec.interval);
    assert.equal(E.hardPaceKm(sess('hard', { blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', 6], pace: 'easy' }, { p: 'work', g: ['d', 3], pace: 'tempo' }] }] }), P), 3);
    assert.equal(E.hardPaceKm(sess('long', { blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', 20], pace: 'easy' }, { p: 'work', g: ['d', 10], pace: 'race' }] }] }), P), 0);
    assert.equal(E.hardPaceKm(sess('hard', null), P), 0); // a built-in run without a watch workout
    // BB-95: a custom quality type with no step at hard pace counts its km less a warm-up and cool-down for the week's km
    const own = (watch) => ({ ...sess('hard', watch), typeId: 'track' });
    assert.equal(E.hardPaceKm(own(null), P), 10 - 2 * 2);
    assert.equal(E.hardPaceKm(own({ blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', 10], pace: null }] }] }), P, 80), 10 - 2 * 3);
    assert.equal(E.hardPaceKm(own({ blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', 10], pace: 'easy' }] }] }), P, 55), 10 - 2 * 2.5); // saved before BB-95
    assert.equal(E.hardPaceKm({ ...sess('hard', { blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', 10], pace: 'easy' }] }] }), typeId: 'tempo' }, P), 0);
  });

  test('custom quality types: watch step without a pace, km less warm-up and cool-down count at hard pace (BB-95)', () => {
    const inp = { ...base, dist: 'hm', runs: 5, days: [0, 1, 2, 3, 4], longDay: 4, curVol: 55, curLong: 16, weeks: 12, level: 'regular' };
    const ty = types([]).map((t) => (t.kind === 'hard' ? { ...t, on: false } : t));
    ty.push({ id: 'track', name: 'Track session', kind: 'hard', on: true, phases: ['build', 'peak'], tpl: '' });
    const plan = E.generate(inp, ty), P = E.paces(inp);
    const custom = plan.weeks.flatMap((w) => w.sessions.filter((s) => s.typeId === 'track').map((s) => ({ s, w })));
    assert.ok(custom.length > 0, 'the custom type is used');
    for (const { s, w } of custom) {
      assert.deepEqual(s.watch, { blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', s.km], pace: null }] }] });
      const wu = w.km >= 70 ? 3 : w.km >= 50 ? 2.5 : 2;
      assert.equal(E.hardPaceKm(s, P, w.km), Math.max(0, s.km - 2 * wu));
    }
    // generation and the week check size the warm-up from the same km: no fresh plan trips the check, near 50 and 70 km too
    for (const curVol of [30, 45, 48, 52, 66, 72])
      for (const level of ['new', 'regular', 'experienced']) {
        const inp2 = { ...inp, curVol, level }, plan2 = E.generate(inp2, ty);
        plan2.weeks.forEach((w, i) => {
          const hit = E.weekChecks(w, inp2, plan2.weeks[i - 1]).find((c) => c.k === 'hardShare');
          assert.ok(!hit, `${curVol} km ${level} week ${w.n}: ${hit && hit.txt}`);
        });
      }
    // the watch step has no pace, but the run is still timed at easy pace in minutes (as before BB-95)
    assert.deepEqual(E.watchPlan('hard', 10), { blocks: [{ n: 1, steps: [{ p: 'work', g: ['d', 10], pace: 'easy' }] }] });
  });

  test('week check: more than ~25% of the week at hard pace, also after edits; not on race week or below 3 runs', () => {
    const plan = E.generate(C, types()), W = plan.weeks;
    const w = structuredClone(W.find((x) => x.phase === 'build' && hardOf(x).length === 2));
    assert.deepEqual(E.weekChecks(w, C, null).map((c) => c.k), []);
    for (const s of hardOf(w)) s.watch.blocks = [{ n: 1, steps: [{ p: 'work', g: ['d', 7], pace: 'tempo' }] }];
    const ch = E.weekChecks(w, C, null).find((c) => c.k === 'hardShare');
    assert.ok(ch, 'fires on 14 km of tempo');
    assert.equal(ch.txt.split(' ')[0], 'wk_hardShare');
    const edited = { ...plan, weeks: W.map((x) => (x.n === w.n ? w : x)) };
    assert.ok(E.warnings(C, types(), edited, true).some((x) => x.startsWith('wa_wkHardShare')));
    const race = structuredClone(W[W.length - 1]);
    for (const s of hardOf(race)) s.watch.blocks = [{ n: 1, steps: [{ p: 'work', g: ['d', 15], pace: 'tempo' }] }];
    assert.ok(!E.weekChecks(race, C, null).some((c) => c.k === 'hardShare'), 'race week');
    const two = { ...w, sessions: [longOfW(w), hardOf(w)[0]] };
    assert.ok(!E.weekChecks(two, { ...C, runs: 2 }, null).some((c) => c.k === 'hardShare'), '2 runs');
  });

  test('generated plans never trip the hard-pace check, unless the volume is below the low-volume warning', () => {
    let weeks = 0;
    const all = types(['tempo', 'intervals', 'hills', 'fartlek', 'progression', 'racepace', 'strides', 'recovery']);
    for (const dist of ['5k', '10k', 'hm', 'm']) for (const runs of [2, 3, 4, 5, 6, 7]) for (const curVol of [15, 25, 40, 60, 90, 130])
      for (const level of ['new', 'regular', 'experienced']) for (const [ty, rt] of [[types(), ''], [all, '1:25:00']]) {
        const inp = { ...base, dist, runs, days: E.DEFAULT_DAYS[runs], longDay: 6, curVol, curLong: '', weeks: 12, level, recDist: rt ? '21.0975' : '0', recTime: rt };
        const plan = E.generate(inp, ty);
        if (E.warnings(inp, ty, plan, false).some((x) => x.startsWith('wa_lowVol'))) continue;
        plan.weeks.forEach((w, i) => {
          weeks++;
          assert.ok(!E.weekChecks(w, inp, plan.weeks[i - 1]).some((c) => c.k === 'hardShare'), `${dist} ${runs} runs ${curVol} km ${level} ${rt}: week ${w.n}`);
        });
      }
    assert.ok(weeks > 8000, `${weeks} weeks checked`);
  });
});
