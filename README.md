# SabPadho

Sab padho, sab badho.

SabPadho is a bilingual SSC CGL & CHSL preparation workspace: public chapter primers, short topic sprints with worked reasoning, timed mock papers, and a revision queue that gives every missed question a return date.

The learner portal is DB-driven: exams, subjects, chapters, notes, questions and mock papers come from Supabase (or the local platform API during development). There is no sample catalogue — an empty database renders empty states.

## Repository structure

```text
sabpadho/
├── apps/
│   ├── web/               # SabPadho Learner Portal (:5173)
│   └── admin/             # SabPadho Admin Console (:5174)
├── packages/
│   └── shared/            # Shared design tokens & server API middleware
├── database/
│   └── migrations/        # Additive SQL migrations
└── scripts/
    └── dev-all.mjs        # Concurrent launcher for all workspace apps
```

## Run it

```bash
npm install
npm run dev        # starts ALL apps: apps/web (:5173) & apps/admin (:5174)
npm run web:dev    # starts only apps/web   (http://localhost:5173)
npm run admin:dev  # starts only apps/admin (http://localhost:5174)
npm run build      # type-checks & builds both apps/web/dist and apps/admin/dist
npm run typecheck  # runs TypeScript checks across both workspace apps
```

Requires Node 20+.

## What is in the build

**Public site**

- `/` — product tour with a live-feeling study-desk preview
- `/subjects`, `/subjects/:subject`, `/subjects/:subject/:chapter` — 5 subjects, 25 chapters, worked examples
- `/mocks` — the mock series and the marking scheme
- `/how-it-works` — the four journeys through the product
- `/signin` — demo sign-in (no credentials are stored)

**Study workspace**

- `/app` — study desk: continue a sprint, weekly activity, subjects, revision queue
- `/app/practice` — pick a subject, chapter and length, then a one-question-at-a-time sprint with reasoning and save-to-shelf
- `/app/practice/:chapter?len=N` — the sprint runner
- `/app/mocks`, `/app/mocks/:id/instructions`, `/app/mocks/:id/attempt`, `/app/mocks/:id/result` — instructions, exam hall with server-style clock and palette, and a scored result with section and chapter breakdown
- `/app/revision` — recall calendar, due questions, retry dialog that hides the previous answer
- `/app/shelf` — saved questions with answers and reasoning
- `/app/progress` — accuracy, study time, weekly activity, chapter pulse and mock history
- `/app/settings` — the single dark-theme switch, question language, sprint defaults

## Design notes

- Light lavender canvas with white cards by default; one persisted dark theme (`sabpadho-theme`), applied before paint so there is no flash.
- Purple primary `#6a45e8`, gold accent `#b07d24`, Inter for text, Plus Jakarta Sans for display, Noto Sans Devanagari for Hindi.
- Hairline borders, 14px card radius, no decorative gradients. Tokens live in `src/index.css`.
- Mobile-first: five-item tab bar, sticky study-desk header, exam hall that hides the app chrome, and layouts that hold at 360–1440px.

## Data and persistence

Catalogue content (exams, subjects, chapters, notes, questions, mock papers) is read from Supabase when `VITE_SUPABASE_URL` is set, and from the development platform API (`/api/platform/catalog`) otherwise. `apps/web/src/data` only defines types and empty builders; there is no seeded content.

Learner progress, saved questions, revision dates and preferences are kept in `localStorage` under `sabpadho-*` keys and mirrored to Supabase tables when a learner is signed in; **Preferences → Clear local data** removes them (theme and language are kept).

Bilingual content is stored per field (`{ en, hi }`). Option order is identical in both languages, so switching language cannot change which option is selected.

## Stack

Vite 8, React 19, TypeScript 7, React Router 7, Tailwind CSS 4 and lucide-react icons. No UI kit, no chart library, no state library.

SabPadho is an independent study aid and is not affiliated with the Staff Selection Commission.

## Deploy

**Learner portal (Vercel).** `vercel.json` at the repository root pins the project to the Vite framework and builds `apps/web`:

| Setting | Value |
| --- | --- |
| Framework preset | Vite — do not leave the project on the Next.js preset (it fails with `NEXT_NO_VERSION`) |
| Install command | `npm install --include=dev --no-audit --no-fund` |
| Build command | `npm run web:build` |
| Output directory | `apps/web/dist` |
| Node.js | `>=22.12.0` (`engines.node` in `package.json`) |

Environment variables to set in the Vercel project: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SITE_URL`, `VITE_GOOGLE_CLIENT_ID` (see `.env.example`). Run the SQL migrations in `database/migrations/` against that Supabase project before the first deploy.

`npm install` is used instead of `npm ci` on purpose: `npm ci` refuses to run when the
committed `package-lock.json` has drifted (for example after an editor or a different npm
version rewrites the optional-dependency entries), which blocks the deploy. `npm install`
reconciles the tree and keeps the build moving.

**Admin portal.** The console is not a static site: every staff login and write goes through `/api/admin/*`, served by `packages/shared/server`. Deploy it wherever that Node process runs (same host as `npm run admin:dev`, or a small Node service), pointing `VITE_SUPABASE_*` at the same project. Serving it from Vercel requires a serverless implementation of that API — see the note in [apps/admin/README.md](apps/admin/README.md).

**Database.** Apply `database/migrations/` in filename order; `20261129_010_remove_all_seed_mock_data.sql` clears the historical sample rows and is safe to re-run.

## Admin portal

See [apps/admin/README.md](apps/admin/README.md).

## Database migrations

Keep all SQL migrations in [`database/migrations/`](database/migrations/), named `YYYYMMDD_NNN_description.sql`. Apply them in filename order. Add a new migration for schema changes instead of editing one that has already been applied.
