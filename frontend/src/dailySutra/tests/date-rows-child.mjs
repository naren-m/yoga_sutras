// Run by pick.test.mjs, once per time zone, because TZ is fixed when a process starts.
import { pick } from '../pick.ts';

const { startDate, days } = JSON.parse(process.argv[2]);
const results = [];
for (const day of days) {
  const [y, m, d] = day.split('-').map(Number);
  for (const [hour, minute] of [[0, 30], [12, 0], [23, 30]]) {
    const now = new Date(y, m - 1, d, hour, minute);
    results.push([day, `${hour}:${minute}`, pick(now, startDate, 16)]);
  }
}
console.log(JSON.stringify({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone, results }));
