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

**Learner accounts** have two homes. The portal's primary path is the `learner_google_auth` /
`learner_signin_username` / `learner_verify_session` RPCs (migration 006), which write the
`learners`, `password_directory` and `learner_sessions` tables directly from the browser. When
those RPCs answer with an error the portal falls back to `/api/auth/*`, which stores the same
account in `platform_state` under the `learner_auth` key **and projects it into those same three
tables** (`mirrorLearnerAccount` / `mirrorLearnerSession` / `forgetLearnerSession` in
`packages/shared/server/stateStore.mjs`, best effort with the server key): a sign-up or sign-in
upserts the `learners` and `password_directory` rows and the active `learner_sessions` row, a
password change updates `password_directory.password_set`, and a sign-out deletes the session row.
The admin console shows the **union**: rows from the `learners` table plus any `platform_state`
account the table does not know about. If a fresh sign-up is missing from **Learners**, check which
path ran (browser Network tab: is `/rpc/learner_google_auth` returning an error?) — the fallback
path is a symptom of the RPCs being absent or not executable by `anon`, not of lost data.

Learner progress, saved questions, revision dates and preferences are kept in `localStorage` under `sabpadho-*` keys and mirrored to Supabase tables when a learner is signed in; **Preferences → Clear local data** removes them (theme and language are kept).

Bilingual content is stored per field (`{ en, hi }`). Option order is identical in both languages, so switching language cannot change which option is selected.

## Stack

Vite 8, React 19, TypeScript 7, React Router 7, Tailwind CSS 4 and lucide-react icons. No UI kit, no chart library, no state library.

SabPadho is an independent study aid and is not affiliated with the Staff Selection Commission.

## Deploy (Vercel)

Both apps deploy to Vercel from this one repository as **two projects**. Each project keeps
**Root Directory empty** (the repository root) and picks the app with an environment variable:

| Project | `VERCEL_APP` | Builds | Serves |
| --- | --- | --- | --- |
| Learner portal (`sabpadho.com`) | `web` (or unset) | `apps/web` | public site |
| Admin console (`admin.sabpadho.com`) | `admin` | `apps/admin` | staff console + `/api` |

`vercel.json` sets the install and build commands; the build script writes a complete
[Build Output API](https://vercel.com/docs/build-output-api) directory, because Vercel's
zero-config `api/` folder is not deployed when a project has a custom build command with the
Vite preset — every `/api` request silently 404'd. The build produces:

```text
.vercel/output/static/                 the built app (web or admin)
.vercel/output/functions/api.func/     the platform API, self-contained ESM + Node built-ins
.vercel/output/config.json             routes: /api/* -> function, then files, then index.html
```

The Root Directory **must** stay empty: the API needs `packages/shared/server`, and the admin
app imports `apps/web` sources.

**Environment variables (both projects)**

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL (browser) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key (browser) |
| `SUPABASE_SECRET_KEY` | **server only** — `sb_secret_…` key that lets `/api` read and write `platform_state`. **Required on both projects**: the learner portal's `/api/auth/*` (Google sign-up, username sign-in, session check, passwords) stores learner accounts through it, exactly as the admin console does |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** — legacy `service_role` JWT, accepted as an alternative |
| `VITE_SITE_URL` | canonical URL for SEO tags |
| `VITE_GOOGLE_CLIENT_ID` | Google sign-in (optional) |
| `SESSION_SECRET` | optional — HMAC key for admin session tokens (falls back to a key derived from `SUPER_ADMIN_PASSWORD`) |
| `SUPER_ADMIN_USERNAME` | optional — super admin sign-in address (default `superadmin@sabpadho.com`); changing it renames the account |
| `SUPER_ADMIN_PASSWORD` | optional — super admin password; changing it and redeploying rotates the password |
| `OPENAI_API_KEY` | **server only (Admin project)** — OpenAI key used by the authenticated admin PDF importer; never prefix it with `VITE_` |
| `OPENAI_MODEL` | optional — model for AI imports (defaults to `gpt-4o-mini`) |
| `VERCEL_APP` | `web` or `admin` |

For local admin development, provide `OPENAI_API_KEY` to the Node/Vite process as a server environment variable. Do not prefix it with `VITE_` or place it in frontend code. In deployment, set it in the Admin Vercel project's Environment Variables and redeploy.

The Supabase secret key must never be exposed as a `VITE_` variable: it is what lets the
serverless functions read staff accounts and session tokens. Publishable (`VITE_SUPABASE_PUBLISHABLE_KEY`)
and secret (`SUPABASE_SECRET_KEY`) keys are distinct — the publishable key cannot read or write
`platform_state`. `platform_state` has RLS enabled
with no policies, so anon clients cannot read it.

**First boot of the admin console.** If no `platform_state` row exists the API seeds one. With
`SUPER_ADMIN_PASSWORD` set, that is the super admin password; otherwise a generated password is
written to the function logs once (sign in with it and change it immediately). The sign-in address
is `SUPER_ADMIN_USERNAME`, defaulting to `superadmin@sabpadho.com`; when it changes, the existing
account is renamed (same id, hash and role) and the old address stops working.

**Changing the super admin password.** Three ways, in order of preference:

1. *Signed in*: **Account → Change password** in the admin console. This is the normal path and
   needs `SUPABASE_SECRET_KEY` so the new hash survives the next cold start.
2. *Locked out on a deployment*: change `SUPER_ADMIN_PASSWORD` in the project's environment
   variables and redeploy. On boot the API compares the stored hash with the variable and rotates
   the account when they differ, so the variable always wins. Remove the variable afterwards if
   you want the password to live only in the database.
3. *From a machine with the server credentials*: `node scripts/set-admin-password.mjs '<password>'`
   writes the hash straight to the store and revokes every active session for the account.

**Admin sessions.** Session tokens are signed (`adm_<payload>.<hmac>`) and carry their own
expiry, so they keep working across restarts and across serverless instances. Revocation is
recorded server-side: signing out, changing a password, resetting a staff password, suspending or
deleting an account, renaming an address, or rotating `SUPER_ADMIN_PASSWORD` all invalidate the
affected tokens. A token lives for 7 days.

**API.** `/api/*` is served by the function built from `packages/shared/server` — the same
handlers Vite mounts in development. State lives in `platform_state` when `SUPABASE_URL` and
`SUPABASE_SECRET_KEY` (or a legacy `SUPABASE_SERVICE_ROLE_KEY`) are set, and in `.cache/`
locally. (`SUPABASE_URL` falls back to `VITE_SUPABASE_URL`, so on Vercel the secret key is the
one variable that must be added by hand.) On a deployment without a server key the function falls
back to a folder under the OS temp directory (`/tmp/sabpadho-cache` on Vercel), which lives only
as long as one warm instance: sign-up answers `ok`, then the next request can land on an instance
that has no record of the session and `/api/auth/verify-session` reports it invalid, so the learner
is signed out a moment after signing up. The function log says so on the first request of every
cold start (`[sabpadho-api] state is NOT persistent — …`), and `/api/health` reports it explicitly:

```bash
curl -s https://admin.example.com/api/health
# {"ok":true,"store":"supabase:platform_state","persistence":{"ok":true,...}}
```

**Migrations.** Apply `database/migrations/` in filename order before the first deploy,
including `20261130_011_platform_state_store.sql` (creates `platform_state`) and the current
structured-notes, AI-usage, and shortcut migrations `20261204_014` through `20261204_016`.
Migration `010` clears the historical sample catalogue and is safe to re-run.

**Why `npm install` instead of `npm ci`.** `npm ci` aborts when the committed lockfile has
drifted (an editor or a different npm version rewriting optional-dependency entries), which
blocked deploys twice. `npm install` reconciles the tree and keeps the build moving.

## Admin portal

See [apps/admin/README.md](apps/admin/README.md).

## Database migrations

Keep all SQL migrations in [`database/migrations/`](database/migrations/), named `YYYYMMDD_NNN_description.sql`. Apply them in filename order. Add a new migration for schema changes instead of editing one that has already been applied.
