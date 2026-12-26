import { Link } from 'react-router-dom';
import data from '../dailySutra/entries.json';
import { sutraFor, type DailySutraData, type DailySutraEntry } from '../dailySutra/pick.ts';
import { useScriptPreference } from '../hooks/useScriptPreference';
import { useToday } from '../hooks/useToday';
import { PADAS } from '../types';

function Sutra({ entry }: { entry: DailySutraEntry }) {
  const { showDevanagari, showIast } = useScriptPreference();
  const [pada, number] = entry.slug.split('.').map(Number);

  return (
    <blockquote className="border-l-4 border-amber-400 pl-4">
      {showDevanagari && (
        <p lang="sa-Deva" className="text-2xl font-serif text-amber-900 mb-2">{entry.devanagari}</p>
      )}
      {showIast && (
        <p lang="sa-Latn" className="text-amber-700 italic mb-2">{entry.iast}</p>
      )}
      <p className="text-gray-800">{entry.meaning}</p>
      <p className="text-gray-600 text-sm mt-3">{entry.context}</p>
      {entry.example && (
        <p className="text-gray-600 text-sm mt-3">
          <span className="font-medium">Our example, not Patanjali's:</span> {entry.example}
        </p>
      )}
      <footer className="mt-3">
        <Link
          to={`/pada/${PADAS[pada - 1].slug}/sutra/${number}`}
          className="text-amber-600 hover:text-amber-800 text-sm font-medium"
        >
          — Sutra {entry.slug} →
        </Link>
      </footer>
    </blockquote>
  );
}

function entryFor(date: Date, source: DailySutraData): DailySutraEntry | null {
  try {
    return sutraFor(date, source);
  } catch (problem) {
    console.error(problem);
    return null;
  }
}

export default function DailySutra({ source = data }: { source?: DailySutraData }) {
  const today = useToday();
  const entry = entryFor(today, source);

  return (
    <section className="bg-white rounded-xl p-6 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-4">
        <h3 className="text-lg font-semibold text-amber-900">Sutra of the Day</h3>
        <p className="text-sm text-gray-600">
          {today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        </p>
      </div>
      {entry ? <Sutra entry={entry} /> : <p className="text-gray-600">Today's sutra could not be shown.</p>}
    </section>
  );
}
