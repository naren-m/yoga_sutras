# CLAUDE.md

A Sanskrit reading platform for the Yoga Sutras of Patanjali: sandhi splitting, dictionary lookup,
offline-first. The data model (Text → TextSection → TextBlock) is generic on purpose, so other texts
(Ramayana, Gita) can load into it. Keep Yoga Sutras specifics out of the models.

## Tests

```bash
cd backend && pytest tests/        # what CI runs (.github/workflows/test.yml)
cd frontend && npm run lint && npm run build   # no frontend test suite yet
```

## Sanskrit NLP boundary

- `sanskrit_analyzer` (repo `naren-m/sanskrit_analyser`) is the only source of Sanskrit knowledge.
  App code imports it, never `vidyut`, `indic_transliteration`, `dharmamitra` or `sanskrit_parser`.
  `backend/tests/test_sanskrit_boundary.py` enforces this. New Sanskrit logic goes upstream into the
  library, so ramayanam and other apps get it too.
- `backend/requirements.txt` pins the analyzer by commit SHA, never `@main`. pip treats a moving
  `@main` as already satisfied, so a cached build keeps an old analyzer (#10).
  `backend/tests/test_requirements_pins.py` enforces this.
- The analyzer repo is private. Installing it needs GitHub read access.
- Dictionary keys are SLP1. Display is Devanagari and IAST.

## Local run gotchas

- The backend runs on port 5001 (`PORT` env var), because macOS AirPlay holds 5000.
- `scripts/enrich_word_analysis.py` precomputes `TextBlock.word_analysis`. `--byt5` needs torch and
  transformers. Dhātu verification uses the sibling `../sanskrit_model` checkout and is skipped if it
  is missing. It writes the DB and the `data/word_analysis.json` cache. `populate_db.py` re-applies
  the cache on reseed, so enrichment runs once per corpus.

## Data provenance and licences

- Sutra text is scraped from shlokam.org (`scripts/scrape_text.py`).
- Monier-Williams (CDSL, CC BY-SA 4.0, see `backend/app/data/lexicon/LICENSE-CDSL`) ships as `mw.sqlite`.
- Apte (AP90) is GPL-3.0, so it is never committed or bundled. It is opt-in via `SANSKRIT_AP90_DB`
  or `ap90.sqlite` on the data volume.

## Deploy

The homelab pipeline builds and deploys from `main` (see homelab `AGENTS.md`). `jenkins/Jenkinsfile`
is dead: Jenkins is retired. Leave it unused.
