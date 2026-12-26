// Picks the sutra for a date. Counts calendar days, not hours, so clock changes do not matter.

export interface DailySutraEntry {
  slug: string;
  devanagari: string;
  iast: string;
  meaning: string;
  context: string;
  example?: string;
  approved: boolean;
}

export interface DailySutraData {
  startDate: string;
  entries: DailySutraEntry[];
}

const DAY_MS = 86400000;
const dayNumber = (y: number, m: number, d: number) => Date.UTC(y, m, d) / DAY_MS;

// Split by hand: new Date('YYYY-MM-DD') means UTC and can land on the day before.
export function startDay(text: string): number {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!parts) throw new Error(`startDate is not YYYY-MM-DD: ${text}`);
  const [y, m, d] = parts.slice(1).map(Number);
  const day = dayNumber(y, m - 1, d);
  if (new Date(day * DAY_MS).toISOString().slice(0, 10) !== text) {
    throw new Error(`startDate is not a real date: ${text}`);
  }
  return day;
}

export function pick(date: Date, startDate: string, count: number): number {
  const days = dayNumber(date.getFullYear(), date.getMonth(), date.getDate()) - startDay(startDate);
  if (!Number.isInteger(days) || !(count > 0)) throw new Error('No sutra can be picked');
  return Math.max(days, 0) % count;
}

const REQUIRED = ['slug', 'devanagari', 'iast', 'meaning', 'context'] as const;
const hasText = (value: unknown) => typeof value === 'string' && value.trim() !== '';

// Throws on a bad or unapproved entry. The page then says so, and never shows another sutra instead.
export function sutraFor(date: Date, data: DailySutraData): DailySutraEntry {
  const entry = data.entries[pick(date, data.startDate, data.entries.length)];
  const bad: string[] = REQUIRED.filter((field) => !hasText(entry[field]));
  if ('example' in entry && !hasText(entry.example)) bad.push('example');
  if (entry.approved !== true) bad.push('approved');
  if (bad.length) throw new Error(`Entry ${entry.slug} has a bad ${bad.join(', ')}`);
  return entry;
}
