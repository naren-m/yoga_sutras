import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, hashEntry, sheet, transliterate } from '../check.mjs';
import { sampleData, sampleReview } from './sample.mjs';

const LINK = 'https://example.org/approval';
const sample = () => ({ data: sampleData(), review: sampleReview(), approved: {} });
function approve(s, i) {
  const entry = s.data.entries[i];
  entry.approved = true;
  s.approved[entry.slug] = { sha256: hashEntry(entry, s.review[entry.slug]), link: LINK };
}

test('transliterates letter by letter', () => {
  for (const [devanagari, iast] of [
    ['अआइईउऊऋॠऌॡएऐओऔ', 'aāiīuūṛṝḷḹeaioau'],
    ['कखगघङचछजझञ', 'kakhagaghaṅacachajajhaña'],
    ['टठडढणतथदधन', 'ṭaṭhaḍaḍhaṇatathadadhana'],
    ['पफबभमयरलवशषसह', 'paphababhamayaralavaśaṣasaha'],
    ['काकिकीकुकूकृकॄकॢकेकैकोकौक्', 'kākikīkukūkṛkṝkḷkekaikokauk'],
    ['संज्ञा दुःखम्', 'saṃjñāduḥkham'],
    ['ततोऽपि', "tato'pi"],
    ['प्रत्यक्षानुमानागमाः प्रमाणानि', 'pratyakṣānumānāgamāḥpramāṇāni'],
  ]) assert.equal(transliterate(devanagari), iast);
  for (const stray of ['क़', 'क\u200dष', 'a', '१', 'क्ा', 'ाक', 'काि', '्', 'ंं']) {
    assert.throws(() => transliterate(stray), JSON.stringify(stray));
  }
});

test('good data passes: drafts, approved, and approved in release', () => {
  const s = sample();
  assert.deepEqual(check(s), []);
  approve(s, 0);
  assert.deepEqual(check(s), []);
  approve(s, 1);
  approve(s, 2);
  assert.deepEqual(check({ ...s, release: true }), []);
});

test('spacing, a curly apostrophe and decomposed letters do not break the match', () => {
  const s = sample();
  s.data.entries[2].iast = 'tadā draṣṭuḥ svarūpe ’vasthānam'.normalize('NFD');
  assert.deepEqual(check(s), []);
});

// Each row damages sutra 1.2 in one way. The failure must name it and say why.
const e = (change) => (s) => change(s.data.entries[1], s);
const r = (change) => (s) => change(s.review['1.2']);
const bad = [
  ...['devanagari', 'iast', 'meaning', 'context', 'approved'].map(
    (f) => [`missing ${f}`, e((x) => { delete x[f]; }), new RegExp(f)]),
  ['empty meaning', e((x) => { x.meaning = ' '; }), /meaning/],
  ['empty example', e((x) => { x.example = ''; }), /example/],
  ['approved is not true or false', e((x) => { x.approved = 'yes'; }), /approved/],
  ['unknown field', e((x) => { x.exmaple = 'x'; }), /exmaple/],
  ['repeated slug', (s) => { s.data.entries.splice(2, 0, structuredClone(s.data.entries[1])); }, /repeated/],
  ['out of order', (s) => { s.data.entries.reverse(); }, /order/],
  ['skipped sutra before it', (s) => { s.data.entries.shift(); }, /order/],
  ...[...'()[]\\|।'].flatMap((c) => ['devanagari', 'iast'].map(
    (f) => [`${c} in ${f}`, e((x) => { x[f] += c; }), /stray symbol/])),
  ['wrong Devanagari letter', e((x) => { x.devanagari = x.devanagari.replace('ध', 'द'); }), /does not match/],
  ['wrong IAST mark', e((x) => { x.iast = x.iast.replace('ṛ', 'r'); }), /does not match/],
  ['wrong letter with an updated hash', (s) => {
    s.data.entries[1].devanagari = s.data.entries[1].devanagari.replace('ध', 'द');
    approve(s, 1);
  }, /does not match/],
  ['no review record', (s) => { delete s.review['1.2']; }, /review record/],
  ...['gloss', 'pointers', 'sources', 'readingsDiffer'].map(
    (f) => [`review without ${f}`, r((x) => { delete x[f]; }), new RegExp(f)]),
  ['empty gloss', r((x) => { x.gloss = []; }), /gloss/],
  ['gloss without a sense', r((x) => { x.gloss[0].sense = ''; }), /gloss/],
  ['empty pointers', r((x) => { x.pointers = ''; }), /pointers/],
  ['one source', r((x) => { x.sources.pop(); }), /sources/],
  ['the same source twice', r((x) => { x.sources[1] = x.sources[0]; }), /sources/],
  ['source without a url', r((x) => { x.sources[1].url = ''; }), /sources/],
  ['unclear readings answer', r((x) => { x.readingsDiffer.answer = 'maybe'; }), /readingsDiffer/],
  ['readings differ without a note', r((x) => { x.readingsDiffer.note = ''; }), /readingsDiffer/],
  ['approved without a record', e((x) => { x.approved = true; }), /approved\.json/],
  ['approved without a link', (s) => { approve(s, 1); s.approved['1.2'].link = ''; }, /link/],
  ['entry changed after approval', (s) => { approve(s, 1); s.data.entries[1].meaning += '!'; }, /changed after approval/],
  ['review changed after approval', (s) => { approve(s, 1); s.review['1.2'].pointers += '!'; }, /changed after approval/],
];
for (const [name, damage, reason] of bad) {
  test(`fails on: ${name}`, () => {
    const s = sample();
    damage(s);
    const failures = check(s);
    assert.ok(failures.some((f) => f.startsWith('1.2: ') && reason.test(f)), JSON.stringify(failures));
  });
}

test('a missing slug is named by position', () => {
  const s = sample();
  delete s.data.entries[1].slug;
  assert.ok(check(s).some((f) => /^entry 2: .*slug/.test(f)));
});

test('a bad start date or no entries fails', () => {
  const s = sample();
  s.data.startDate = '2027-02-30';
  assert.match(check(s).join(), /startDate/);
  assert.match(check({ ...sample(), data: { startDate: '2027-03-10', entries: [] } }).join(), /no entries/);
});

test('release names every draft', () => {
  const s = sample();
  approve(s, 0);
  assert.deepEqual(check({ ...s, release: true }), ['1.2: still a draft', '1.3: still a draft']);
});

test('the hash ignores `approved` and key order, and covers everything else', () => {
  const { data, review } = sample();
  const entry = data.entries[1];
  const base = hashEntry(entry, review['1.2']);
  assert.match(base, /^[0-9a-f]{64}$/);
  const reordered = Object.fromEntries(Object.entries({ ...entry, approved: true }).reverse());
  assert.equal(hashEntry(reordered, review['1.2']), base);
  assert.notEqual(hashEntry({ ...entry, example: 'New.' }, review['1.2']), base);
});

test('the sheet prints every text a person must read', () => {
  const { data, review } = sample();
  data.entries[1].meaning = 'Uses *stars* and <tags>.';
  const text = sheet(data, review);
  const strings = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
  for (const s of [...strings(data.entries), ...strings(review)]) {
    if (s !== data.entries[1].meaning) assert.ok(text.includes(s), s);
  }
  assert.ok(text.includes('Uses \\*stars\\* and \\<tags\\>.'));
  assert.match(text, /Readings differ:\*\* yes\. Readers differ here\./);
  assert.match(text, /Readings differ:\*\* no\n/);
});

test('command line', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'sutra-'));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const f of ['check.mjs', 'pick.ts']) copyFileSync(fileURLToPath(new URL(`../${f}`, import.meta.url)), join(dir, f));
  const save = (s) => {
    writeFileSync(join(dir, 'entries.json'), JSON.stringify(s.data));
    writeFileSync(join(dir, 'review.json'), JSON.stringify(s.review));
    writeFileSync(join(dir, 'approved.json'), JSON.stringify(s.approved));
  };
  const run = (...args) => spawnSync(process.execPath, [join(dir, 'check.mjs'), ...args], { encoding: 'utf8' });

  const s = sample();
  save(s);
  assert.equal(run().status, 0);
  const release = run('--release');
  assert.equal(release.status, 1);
  assert.match(release.stderr, /1\.1: still a draft/);
  assert.match(run('--sheet').stdout, /^# Review sheet/);
  assert.equal(run('--hash', '1.1').stdout.trim(), hashEntry(s.data.entries[0], s.review['1.1']));
  assert.equal(readFileSync(join(dir, 'approved.json'), 'utf8'), '{}', 'no mode writes an approval');
  for (const args of [['--hash'], ['--hash', '9.9'], ['--relase'], ['--sheet', '--release']]) {
    assert.equal(run(...args).status, 2, args.join(' '));
  }

  s.data.entries[1].iast = 'wrong';
  save(s);
  assert.equal(run().status, 1);
  const badSheet = run('--sheet');
  assert.equal(badSheet.status, 1);
  assert.equal(badSheet.stdout, '');
  rmSync(join(dir, 'entries.json'));
  assert.notEqual(run().status, 0);
});
