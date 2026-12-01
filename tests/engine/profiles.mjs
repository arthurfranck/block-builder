/* The five athlete profiles from the 2026-11-09 athlete audit (backlog "Athlete test profiles"), shared by the engine
   tests and scripts/profiles.mjs. types(on) builds the run types as the page does: defaults, or the ids in `on` ticked. */
import * as E from '../../src/engine.js';

export const types = (on) => E.TYPE_DEFS.map(([id, kind, dflt, locked, ph]) => ({
  id, name: id, kind, on: on ? on.includes(id) || locked || id === 'long' : dflt, phases: (ph || E.PHASES).slice(), tpl: '',
}));
export const base = { goal: 'race', startDate: '2026-11-23', raceDate: '2027-03-14', customKm: 15, race: null, recDist: '0', recTime: '' };

export const PROFILES = {
  'A · beginner half, 3 runs, 15 km/wk': { inp: { dist: 'hm', runs: 3, days: [1, 3, 6], longDay: 6, curVol: 15, curLong: 6, weeks: 12 },
    on: ['tempo', 'intervals', 'hills', 'recovery', 'strides', 'racepace'] },
  'B · weekend 10K, Fri-Sat-Sun': { inp: { dist: '10k', runs: 3, days: [4, 5, 6], longDay: 6, curVol: 25, curLong: 10, weeks: 10 } },
  'C · weekday half, Mon-Fri, long run Friday': { inp: { dist: 'hm', runs: 5, days: [0, 1, 2, 3, 4], longDay: 4, curVol: 35, curLong: 12, weeks: 12 } },
  'D · slow marathon, 4 runs, half in 2:30': { inp: { dist: 'm', runs: 4, days: [1, 2, 4, 6], longDay: 6, curVol: 30, curLong: 14, weeks: 16, recDist: '21.0975', recTime: '2:30:00' } },
  'E · experienced marathon, 6 runs, 80 km/wk': { inp: { dist: 'm', runs: 6, days: [0, 1, 2, 4, 5, 6], longDay: 6, curVol: 80, curLong: 28, weeks: 16, recDist: '21.0975', recTime: '1:25:00' } },
};
export const LEVELS = ['regular', 'new', 'experienced'];
export const km = (w) => w.sessions.reduce((a, s) => a + s.km, 0);
