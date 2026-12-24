// Checks entries.json, review.json and approved.json. See README.md for the commands.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startDay } from './pick.ts';

const VOWELS = {
  अ: 'a', आ: 'ā', इ: 'i', ई: 'ī', उ: 'u', ऊ: 'ū', ऋ: 'ṛ', ॠ: 'ṝ', ऌ: 'ḷ', ॡ: 'ḹ', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
};
// Written as code points because a vowel sign alone is hard to read in an editor.
const VOWEL_SIGNS = {
  '\u093e': 'ā', '\u093f': 'i', '\u0940': 'ī', '\u0941': 'u', '\u0942': 'ū', '\u0943': 'ṛ', '\u0944': 'ṝ',
  '\u0962': 'ḷ', '\u0963': 'ḹ', '\u0947': 'e', '\u0948': 'ai', '\u094b': 'o', '\u094c': 'au',
  '\u094d': '', // virama: no vowel
};
const CONSONANTS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ṅ', च: 'c', छ: 'ch', ज: 'j', झ: 'jh', ञ: 'ñ',
  ट: 'ṭ', ठ: 'ṭh', ड: 'ḍ', ढ: 'ḍh', ण: 'ṇ', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v',
  श: 'ś', ष: 'ṣ', स: 's', ह: 'h',
};
const ANUSVARA_VISARGA = { '\u0902': 'ṃ', '\u0903': 'ḥ' };

const squash = (text) => text.normalize('NFC').replace(/\s/g, '');

export function transliterate(devanagari) {
  const letters = [...squash(devanagari)];
  let out = '';
  let afterVowel = false;
  for (let i = 0; i < letters.length; i++) {
    const c = letters[i];
    if (c in CONSONANTS) {
      const sign = VOWEL_SIGNS[letters[i + 1]];
      if (sign !== undefined) i++;
      out += CONSONANTS[c] + (sign ?? 'a');
      afterVowel = sign !== '';
    } else if (c in VOWELS) {
      out += VOWELS[c];
      afterVowel = true;
    } else if (c in ANUSVARA_VISARGA && afterVowel) {
      out += ANUSVARA_VISARGA[c];
      afterVowel = false;
    } else if (c === 'ऽ') {
      out += "'";
      afterVowel = false;
    } else {
      const code = c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      throw new Error(`unexpected Devanagari character U+${code} at letter ${i + 1}`);
    }
  }
  return out.normalize('NFC');
}

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const hasText = (x) => typeof x === 'string' && x.trim() !== '';
const isList = (x, min, fields) =>
  Array.isArray(x) && x.length >= min && x.every((item) => isObject(item) && fields.every((f) => hasText(item[f])));

// The hash covers the text only, so key order and the `approved` field do not change it.
const sorted = (x) => {
  if (Array.isArray(x)) return x.map(sorted);
  if (!isObject(x)) return x;
  return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])]));
};
export function hashEntry({ approved, ...entry }, review) {
  return createHash('sha256').update(JSON.stringify(sorted({ entry, review }))).digest('hex');
}

const TEXT_FIELDS = ['slug', 'devanagari', 'iast', 'meaning', 'context'];

function entryProblems(entry) {
  const problems = TEXT_FIELDS.filter((f) => !hasText(entry[f])).map((f) => `missing or empty ${f}`);
  if (typeof entry.approved !== 'boolean') problems.push('approved must be true or false');
  if ('example' in entry && !hasText(entry.example)) problems.push('empty example');
  for (const f of Object.keys(entry)) {
    // The sheet would not print it, so someone would approve text without seeing it.
    if (![...TEXT_FIELDS, 'example', 'approved'].includes(f)) problems.push(`unknown field ${f}`);
  }
  for (const f of ['devanagari', 'iast']) {
    const stray = hasText(entry[f]) && entry[f].match(/[()[\]\\|।]/);
    if (stray) problems.push(`stray symbol ${stray[0]} in ${f}`);
  }
  if (hasText(entry.devanagari) && hasText(entry.iast)) {
    try {
      const expected = transliterate(entry.devanagari);
      const actual = squash(entry.iast).replaceAll('’', "'");
      if (expected !== actual) {
        problems.push(`Devanagari does not match the IAST: it reads "${expected}", the IAST is "${actual}"`);
      }
    } catch (error) {
      problems.push(`Devanagari does not match the IAST: ${error.message}`);
    }
  }
  return problems;
}

function reviewProblems(review) {
  if (!isObject(review)) return ['missing review record'];
  const problems = [];
  if (!isList(review.gloss, 1, ['word', 'sense'])) problems.push('review: gloss is missing or has an empty part');
  if (!hasText(review.pointers)) problems.push('review: pointers is missing or empty');
  if (!isList(review.sources, 2, ['name', 'ref', 'url'])
    || new Set(review.sources.map((s) => s.name)).size < 2) {
    problems.push('review: sources needs two different sources, each with name, ref and url');
  }
  const { answer, note } = review.readingsDiffer ?? {};
  if (!['yes', 'no'].includes(answer) || typeof note !== 'string' || (answer === 'yes' && !hasText(note))) {
    problems.push('review: readingsDiffer needs yes or no, and a note when yes');
  }
  return problems;
}

function approvalProblems(entry, review, record) {
  if (!record) return ['approved, but has no record in approved.json'];
  const problems = [];
  if (record.sha256 !== hashEntry(entry, review)) problems.push('text changed after approval (hash does not match)');
  if (!/^https:\/\/\S+$/.test(record.link)) problems.push('approved.json has no link to the approval');
  return problems;
}

// Sutras run 1.1, 1.2, ... and a new chapter starts at 1. A gap would skip a sutra without anyone noticing.
function follows(slug, previous) {
  if (previous === undefined) return slug === '1.1';
  const [chapter, number] = previous.split('.').map(Number);
  return slug === `${chapter}.${number + 1}` || slug === `${chapter + 1}.1`;
}

export function check({ data, review, approved, release = false }) {
  const failures = [];
  try {
    startDay(data?.startDate);
  } catch (error) {
    failures.push(`entries.json: ${error.message}`);
  }
  if (!Array.isArray(data?.entries) || !data.entries.length) return [...failures, 'entries.json: no entries'];

  const seen = new Set();
  data.entries.forEach((entry, i) => {
    if (!isObject(entry)) return failures.push(`entry ${i + 1}: not an entry`);
    const { slug } = entry;
    const problems = entryProblems(entry);
    if (hasText(slug)) {
      if (seen.has(slug)) problems.push('repeated slug');
      else if (!follows(slug, data.entries[i - 1]?.slug)) problems.push('out of order');
      seen.add(slug);
      problems.push(...reviewProblems(review[slug]));
      if (entry.approved === true) problems.push(...approvalProblems(entry, review[slug], approved[slug]));
      if (release && entry.approved === false) problems.push('still a draft');
    }
    failures.push(...problems.map((p) => `${hasText(slug) ? slug : `entry ${i + 1}`}: ${p}`));
  });
  return failures;
}

export function sheet(data, review) {
  // Keep Markdown from changing the text: the approver must read exactly what gets hashed.
  const md = (text) => text.replace(/[\\`*_<>[\]|~&]/g, '\\$&').replace(/\s*\n\s*/g, ' ');
  const blocks = data.entries.map((entry) => {
    const r = review[entry.slug];
    return [
      `## ${entry.slug}`,
      `**Status:** ${entry.approved ? 'approved' : 'draft, not approved'}`,
      `**Devanagari:** ${md(entry.devanagari)}`,
      `**IAST:** ${md(entry.iast)}`,
      `**Meaning:** ${md(entry.meaning)}`,
      `**Context:** ${md(entry.context)}`,
      ...(entry.example ? [`**Our example, not Patanjali's:** ${md(entry.example)}`] : []),
      `**Word by word:**\n\n${r.gloss.map((g) => `- ${md(g.word)}: ${md(g.sense)}`).join('\n')}`,
      `**What the pronouns point to:** ${md(r.pointers)}`,
      `**Sources:**\n\n${r.sources.map((s) => `- ${md(s.name)}, ${md(s.ref)}: <${s.url}>`).join('\n')}`,
      `**Readings differ:** ${r.readingsDiffer.answer}${r.readingsDiffer.note ? `. ${md(r.readingsDiffer.note)}` : ''}`,
    ].join('\n\n');
  });
  return ['# Review sheet: Sutra of the day', ...blocks].join('\n\n');
}

function load() {
  const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
  return { data: read('entries.json'), review: read('review.json'), approved: read('approved.json') };
}

function main([mode, slug, ...extra]) {
  const usage = 'Usage: node check.mjs [--release | --sheet | --hash <sutra>]';
  const known = [undefined, '--release', '--sheet', '--hash'].includes(mode);
  if (!known || extra.length || (slug !== undefined) !== (mode === '--hash')) {
    console.error(usage);
    return 2;
  }
  const { data, review, approved } = load();

  if (mode === '--hash') {
    const entry = data.entries.find((e) => e.slug === slug);
    if (!entry || !review[slug]) {
      console.error(`${slug}: needs both an entry in entries.json and a record in review.json`);
      return 2;
    }
    console.log(hashEntry(entry, review[slug]));
    return 0;
  }

  const failures = check({ data, review, approved, release: mode === '--release' });
  if (failures.length) {
    console.error(`${failures.join('\n')}\n\nFAILED: ${failures.length} problem(s)`);
    return 1;
  }
  if (mode === '--sheet') {
    console.log(sheet(data, review));
  } else {
    const drafts = data.entries.filter((e) => !e.approved).length;
    console.log(`OK: ${data.entries.length} entries, ${drafts} draft(s)`);
  }
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
