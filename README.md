# MX-5 NC Shop Manual

A static Next.js app on Vercel that merges the Mazda MX-5 Miata (NC) factory service manuals published at mellens.net (2006–2007 and 2008–2009 sources) into one place. It has system and manual navigation, per-procedure model-year provenance, side-by-side comparison of the two years, embedded PDF diagrams and a torque quick reference.

## Content pipeline (`scripts/ingest/`)

| Step | Command | What it does |
| --- | --- | --- |
| scrape | `npm run ingest:scrape` | Parses both index pages, downloads PDFs to `data/raw/`, writes `content/manuals.json` (taxonomy in `taxonomy.ts`) |
| upload | `npm run ingest:upload` | Mirrors PDFs to Vercel Blob (needs `BLOB_READ_WRITE_TOKEN` in `.env.local`, from `vercel env pull .env.local`) |
| extract | `npm run ingest:extract` | Splits PDF text into procedures at the 15pt section headings (12pt all-caps headings in the overhaul manuals) |
| enrich | `npm run ingest:enrich` | Optional Claude pass: summaries plus torque values read from diagrams (`--dry-run`, `--sync --limit 10`, `--resume <batch>`). Needs `ANTHROPIC_API_KEY` |
| build | `npm run ingest:build` | Pairs procedures across years, resolves cross-references, merges torque values, writes `content/` |
| validate | `npm run ingest:validate` | Structural checks and a warning report |

`data/` (raw PDFs, extraction output, Claude cache) is gitignored. `content/` is committed, and the app builds only from `content/`.

## App

`npm run dev` / `npm run build`. Tests: `npm test`.

## Suspension modeling (`/suspension`)

Client-only tools for the 2009 NC2 chassis. The math lives in `lib/suspension/` and the UI in `components/suspension/`.

- **3D kinematics** (`/suspension`) uses three.js to show the front double wishbone and the rear five-link (upper and lower lateral links, toe-control link, upper and lower trailing links).
  - `kinematics.ts` solves the upright pose from five fixed-length links plus a wheel-travel constraint, using Newton–Raphson.
  - Controls: heave, roll, pitch and steering rack. Body-fixed or ground-fixed view.
  - Readouts: camber (to body and to ground), toe, caster, KPI, scrub, trail, camber gain, bump steer, spring and stabilizer motion ratios, roll centre, anti-dive, anti-squat and anti-lift. Heave curves are shown as charts.
- **Hardpoints** default to `NC2_ESTIMATED` in `geometry.ts`. This is a plausible layout built from published dimensions, not Mazda data.
  - Edit the points in the page, or import and export them as JSON. Edits are saved in localStorage.
- **Rates & frequencies** (`/suspension/calculator`, maths in `rates.ts`) computes:
  - wheel and ride rates
  - ride, suspension-only and wheel-hop frequencies, and bounce/pitch modes
  - anti-roll bar rate from its dimensions
  - roll stiffness split into springs, bar and tyres
  - front roll couple, LLTD and roll gradient
  - damping targets

  Motion ratios, roll centres, track, wheelbase and CG height can come from the 3D model.
- Tests: `lib/suspension/suspension.test.ts`.
