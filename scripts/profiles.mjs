#!/usr/bin/env node
/* Prints the five athlete profiles (tests/engine/profiles.mjs) as the plan engine builds them, one block per profile and
   level: each week's km, its quality runs (type, km, warm-up/cool-down, km at hard pace), long run and the hard-pace share.
   Run it before and after a change to the plan engine and compare (BB-48).
   Usage: node scripts/profiles.mjs [profile letters, e.g. DE] [--level regular|new|experienced] */
import * as E from '../src/engine.js';
import { PROFILES, LEVELS, base, types, km } from '../tests/engine/profiles.mjs';

const args = process.argv.slice(2);
const li = args.indexOf('--level');
const levels = li >= 0 ? [args[li + 1]] : LEVELS;
const pick = (args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--level') || '').toUpperCase();
const f1 = (x) => (Math.round(x * 10) / 10).toString();

for (const level of levels)
  for (const [name, { inp: p, on }] of Object.entries(PROFILES)) {
    if (pick && !pick.includes(name[0])) continue;
    const inp = { ...base, ...p, level }, plan = E.generate(inp, types(on)), P = E.paces(inp);
    console.log(`\n${name} · ${level}`);
    for (const w of plan.weeks) {
      const tot = km(w), long = w.sessions.find((s) => s.kind === 'long' || s.kind === 'race');
      const hard = w.sessions.filter((s) => s.kind === 'hard');
      const hk = E.hardPaceKm ? hard.reduce((a, s) => a + E.hardPaceKm(s, P), 0) : NaN;
      const q = hard.map((s) => `${s.typeId} ${s.km}${s.watch.wu ? ` (wu ${s.watch.wu[1]})` : ''} hp ${E.hardPaceKm ? f1(E.hardPaceKm(s, P)) : '?'}`);
      const other = w.sessions.filter((s) => s.kind !== 'hard' && s !== long).map((s) => (s.name === s.typeId ? '' : s.name + ' ') + s.km);
      const lf = long && long.watch.blocks[0].steps.length > 1 ? ` (${long.watch.blocks[0].steps[1].g[1]} @${long.watch.blocks[0].steps[1].pace})` : '';
      console.log(`  w${String(w.n).padStart(2)} ${w.phase.padEnd(5)}${w.cutback ? '*' : ' '} ${f1(tot).padStart(5)} km  long ${long ? long.km : '-'}${lf} | ${q.join(', ') || '-'} | easy ${other.join(' ')} | hard-pace ${f1(hk)} km ${f1((100 * hk) / tot)}%`);
    }
    const ws = E.warnings(inp, types(on), plan, false).map((x) => x.split(' ')[0]);
    console.log(`  peak ${Math.max(...plan.weeks.map(km)).toFixed(1)} km · warnings: ${ws.join(', ') || 'none'}`);
  }
