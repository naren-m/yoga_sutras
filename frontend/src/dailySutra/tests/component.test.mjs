// Renders the real component to HTML. Vite compiles the TSX, so no test library is needed.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { sampleData } from './sample.mjs';

let server;
let render;
let subscribe;

before(async () => {
  server = await createServer({
    root: new URL('../../..', import.meta.url).pathname,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, ws: false, watch: null },
    esbuild: { jsx: 'automatic' },
    optimizeDeps: { noDiscovery: true },
  });
  const load = (path) => server.ssrLoadModule(path);
  const { createElement: h } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { MemoryRouter } = await import('react-router-dom');
  const { default: DailySutra } = await load('/src/components/DailySutra.tsx');
  const { ScriptPreferenceContext } = await load('/src/contexts/scriptPreferenceTypes.ts');
  ({ subscribe } = await load('/src/hooks/useToday.ts'));
  render = (source, script = { showDevanagari: true, showIast: true }) =>
    renderToStaticMarkup(h(MemoryRouter, null,
      h(ScriptPreferenceContext.Provider, { value: script }, h(DailySutra, { source }))));
});
after(() => server.close());

const approvedSample = () => {
  const data = sampleData();
  data.entries.forEach((entry) => { entry.approved = true; });
  return data;
};
const at = (t, ...date) => t.mock.timers.enable({ apis: ['Date'], now: new Date(...date) });

test('shows the sutra for the real date, with its date and link', (t) => {
  at(t, 2027, 2, 11, 23, 59);
  const html = render(approvedSample());
  for (const text of ['Thursday, March 11, 2027', 'योगश्चित्तवृत्तिनिरोधः', 'yogaś cittavṛttinirodhaḥ',
    'Sample meaning 2.', 'Sample context 2.', 'Sample example 2.', 'href="/pada/samadhi-pada/sutra/2"']) {
    assert.ok(html.includes(text), `${text} not in ${html}`);
  }
  t.mock.timers.setTime(new Date(2027, 2, 12, 0, 1).getTime());
  const next = render(approvedSample());
  assert.ok(next.includes('Friday, March 12, 2027') && next.includes('Sample meaning 3.'));
  assert.doesNotMatch(next, /Our example/);
});

test('follows the script preference', (t) => {
  at(t, 2027, 2, 11);
  assert.doesNotMatch(render(approvedSample(), { showDevanagari: false, showIast: true }), /sa-Deva/);
  assert.doesNotMatch(render(approvedSample(), { showDevanagari: true, showIast: false }), /sa-Latn/);
});

test('a draft shows the error, never its text', (t) => {
  at(t, 2027, 2, 11);
  t.mock.method(console, 'error', () => {});
  const html = render(sampleData());
  assert.match(html, /could not be shown/);
  assert.doesNotMatch(html, /Sample meaning/);
});

test('looks at the clock every minute and when the tab comes back, until it is removed', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const target = new EventTarget();
  globalThis.document = target;
  t.after(() => { delete globalThis.document; });
  let looks = 0;
  const stop = subscribe(() => { looks += 1; });
  t.mock.timers.tick(60000);
  assert.equal(looks, 1);
  target.dispatchEvent(new Event('visibilitychange'));
  assert.equal(looks, 2);
  stop();
  t.mock.timers.tick(60000);
  target.dispatchEvent(new Event('visibilitychange'));
  assert.equal(looks, 2);
});
