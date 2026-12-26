# Sutra of the day

The box on the home page. It shows one sutra each day, by the visitor's own calendar, and starts again after the last entry.

| File | Holds |
|---|---|
| `entries.json` | The start date and the text people see |
| `review.json` | Word-by-word gloss, sources and differing readings for each entry |
| `approved.json` | The hash of each approved entry, and a link to the approval |
| `pick.ts` | The date rule |
| `check.mjs` | The data check |

The approval links point to a private repo, so most readers cannot open them.

**Test and check** (from `frontend/`, needs Node 24 or later):

| Command | What it does |
|---|---|
| `npm test` | Runs the frontend tests |
| `npm run check:sutras` | Checks the data, and fails on any draft |
| `node src/dailySutra/check.mjs --sheet` | Prints the review sheet as Markdown |
| `node src/dailySutra/check.mjs --hash 1.1` | Prints the hash of one entry and its review record |

**Record an approval** (only after the repo owner says yes). The tool never does this for you.

1. Set `approved` to `true` for the entry in `entries.json`.
2. Run the `--hash` command for it.
3. Add the hash and an https link to the approval to `approved.json`.
4. Run `npm run check:sutras`.

If the text of an approved entry changes, the check fails until the new text is approved. The page never shows an unapproved entry.
