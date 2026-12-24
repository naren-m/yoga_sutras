import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { pick, sutraFor } from '../pick.ts';
import { sampleData } from './sample.mjs';

const run = promisify(execFile);
const child = fileURLToPath(new URL('./date-rows-child.mjs', import.meta.url));

// Written by hand from a calendar. Never compute these from pick.ts.
const zones = [
  ['America/Los_Angeles', '2027-03-10', {
    '2027-03-13': '1.4', '2027-03-14': '1.5', '2027-03-15': '1.6',
    '2027-03-25': '1.16', '2027-03-26': '1.1', '2027-03-27': '1.2',
  }],
  ['America/Los_Angeles', '2027-11-01', { '2027-11-06': '1.6', '2027-11-07': '1.7', '2027-11-08': '1.8' }],
  ['Pacific/Auckland', '2027-04-01', { '2027-04-03': '1.3', '2027-04-04': '1.4', '2027-04-05': '1.5' }],
  ['Asia/Kolkata', '2027-01-01', {
    '2026-12-31': '1.1', '2027-01-06': '1.6', '2027-01-16': '1.16', '2027-01-17': '1.1', '2027-01-18': '1.2',
  }],
];

test('fixed date rows', { concurrency: true }, async (t) => {
  await Promise.all(zones.map(([zone, startDate, rows]) =>
    t.test(`${zone} from ${startDate}`, async () => {
      const arg = JSON.stringify({ startDate, days: Object.keys(rows) });
      const { stdout } = await run(process.execPath, [child, arg], { env: { ...process.env, TZ: zone } });
      const out = JSON.parse(stdout);
      // Old alias names are equal zones, for example Asia/Calcutta.
      const sameZone = new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone;
      assert.equal(out.zone, sameZone);
      assert.equal(out.results.length, Object.keys(rows).length * 3);
      for (const [day, time, index] of out.results) {
        assert.equal(`1.${index + 1}`, rows[day], `${zone} ${day} ${time}`);
      }
    })));
});

test('bad input throws instead of picking a sutra', () => {
  const now = new Date(2027, 2, 13);
  for (const [date, start, count] of [
    [now, undefined, 16], [now, '', 16], [now, '2027-3-10', 16], [now, '2027-02-30', 16],
    [now, '2027-03-10', 0], [now, '2027-03-10', undefined], [new Date(NaN), '2027-03-10', 16],
  ]) {
    assert.throws(() => pick(date, start, count), `${date} ${start} ${count}`);
  }
});

test('gives the entry for the day, and throws on a bad or unapproved one', () => {
  const day = new Date(2027, 2, 11);
  const data = (change = () => {}) => {
    const d = sampleData();
    d.entries.forEach((entry) => { entry.approved = true; });
    change(d.entries[1], d);
    return d;
  };
  assert.equal(sutraFor(day, data()).slug, '1.2');
  for (const [name, change] of [
    ...['slug', 'devanagari', 'iast', 'meaning', 'context', 'approved'].map((f) => [f, (e) => { delete e[f]; }]),
    ['blank meaning', (e) => { e.meaning = '  '; }],
    ['blank example', (e) => { e.example = ''; }],
    ['draft', (e) => { e.approved = false; }],
    ['no entries', (e, d) => { d.entries = []; }],
  ]) {
    assert.throws(() => sutraFor(day, data(change)), name);
  }
});
