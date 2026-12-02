// scripts/style-diff.mjs (BB-97): the diff and summary logic; the browser part is checked by running it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffDumps, summarize, STATES } from '../../scripts/style-diff.mjs';

test('identical dumps give no differences', () => {
  const d = { 'BODY:0/DIV:0': { color: 'red', box: '0,0,10,10' } };
  assert.deepEqual(diffDumps(d, structuredClone(d)), []);
});

test('a changed, added or removed property and an element on one side only are each reported', () => {
  const a = { x: { color: 'red', width: '1px' }, gone: { color: 'red' } };
  const b = { x: { color: 'blue', height: '2px' }, added: { color: 'red' } };
  assert.deepEqual(diffDumps(a, b), [
    { el: 'x', prop: 'color', before: 'red', after: 'blue' },
    { el: 'x', prop: 'width', before: '1px', after: undefined },
    { el: 'x', prop: 'height', before: undefined, after: '2px' },
    { el: 'gone', prop: '(element)', before: 'present', after: 'absent' },
    { el: 'added', prop: '(element)', before: 'absent', after: 'present' },
  ]);
});

test('the summary groups one change across elements and states, most frequent first', () => {
  const c = (el) => ({ el, prop: 'color', before: 'red', after: 'blue' });
  const s = summarize({ 'desktop/dark/plan': [c('A:0/B:1'), c('A:0/B:2')], 'phone/dark/plan': [c('A:0/B:1'), { el: 'A:0', prop: 'gap', before: '4px', after: '6px' }] });
  assert.equal(s.length, 2);
  assert.deepEqual({ change: s[0].change, count: s[0].count, states: s[0].states }, { change: 'color: red -> blue', count: 3, states: ['desktop/dark/plan', 'phone/dark/plan'] });
  assert.equal(s[1].change, 'gap: 4px -> 6px');
});

test('properties that change together on the same elements share one line', () => {
  const d = (prop) => ({ el: 'A:0', prop, before: 'red', after: 'blue' });
  const s = summarize({ 'desktop/light/plan': [d('color'), d('caret-color'), { el: 'A:1', prop: 'color', before: 'red', after: 'blue' }] });
  assert.deepEqual(s.map((g) => [g.change, g.count]), [['color: red -> blue', 2], ['caret-color: red -> blue', 1]]);
  const t = summarize({ 'desktop/light/plan': [d('color'), d('caret-color')] });
  assert.deepEqual(t.map((g) => [g.change, g.count]), [['color, caret-color: red -> blue', 1]]);
});

test('state names are unique', () => {
  const names = STATES.map((s) => s.name);
  assert.equal(new Set(names).size, names.length);
});
