# SabPadho Admin (`@sabpadho/admin`)

Database-managed administration console for SabPadho — exams, subjects, chapters, bilingual study primers, question bank, mock tests, learner accounts & credentials, Razorpay billing, announcements, and `@sabpadho.com` staff RBAC.

Staff sign in with their `username@sabpadho.com` account and password.

## Run

From the repository root:

```sh
npm ci
npm run dev        # starts both Learner Portal (:5173) and Admin Console (:5174)
npm run admin:dev  # starts only Admin Console (:5174)
```

The dev server binds to port `5174`. `npm run admin:build` emits `apps/admin/dist` for an independent admin deployment; `npm run web:build` emits `apps/web/dist`, and `npm run build` builds both apps.

## Deployment

The console ships with its own serverless API, so it deploys to Vercel as a normal project.

1. Create a Vercel project from this repository with **Root Directory** left empty.
2. Set `VERCEL_APP=admin` in the project's environment variables.
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
   (`sb_secret_…`, or a legacy `SUPABASE_SERVICE_ROLE_KEY`), `VITE_SITE_URL`, and optionally
   `SUPER_ADMIN_PASSWORD`.
4. Point the project at a domain such as `admin.sabpadho.com`.

`scripts/vercel-build.mjs` builds `apps/admin` and emits the whole Build Output API tree:
static assets, `/api` as one Node function, and the SPA fallback. That function runs the same
handlers Vite mounts in development — auth, staff, learners, catalogue and Razorpay
configuration — so the deployed console behaves exactly like `admin:dev`.

**State.** The handlers in `packages/shared/server` keep staff accounts, sessions, catalogue
and learner credentials in one JSON document per key. With `SUPABASE_URL` and
`SUPABASE_SECRET_KEY` present they read and write the `platform_state` table
(`database/migrations/20261130_011_platform_state_store.sql`); without them they fall back to
`.cache/` in the repository, which only works locally because a serverless filesystem is
ephemeral. The secret key stays server-side — it must never be a `VITE_` variable.

**First boot.** If `platform_state` has no document yet, the API creates the super admin at
`SUPER_ADMIN_USERNAME` (default `superadmin@sabpadho.com`). Set `SUPER_ADMIN_PASSWORD` to choose
the password; otherwise a
generated one is logged once to the function logs and the account is marked
`mustChangePassword`. Changing `SUPER_ADMIN_PASSWORD` later and redeploying rotates the
existing account; an in-app change made afterwards is left alone.

**Password resets.** Signed in: *Account → Change Password*. Locked out: change
`SUPER_ADMIN_PASSWORD` and redeploy, or run `node scripts/set-admin-password.mjs '<password>'`
against the same store (both revoke active sessions).

Hosting the console beside a long-running Node process works too: serve `apps/admin/dist` and
mount the two middlewares from `packages/shared/server` at `/api`, or run `npm run admin:dev`.

## Question-bank imports

In **Question Bank**, use **AI PDF / Image Import**, **Upload Excel**, or **Show AI Prompt**.
Both imports require selecting at least one related exam and a target subject/chapter.
Nothing is inserted during extraction or Excel validation. The paginated preview lets staff
edit question text, all four options, correct answer, difficulty and optional explanations,
review Hindi content, or remove questions before **Save & Publish**.

- **AI:** PDF up to **10 MiB**; PNG, JPG or WEBP up to **20 MiB** per file. Uses the same server-side
  `OPENAI_API_KEY` / optional `OPENAI_MODEL` configuration as notes; credentials never reach
  the browser. Existing processing budgets still apply: up to 50 PDF pages, 45,000 text
  characters, two scanned page images, and 50 extracted MCQs per request. Partial coverage
  is flagged in the preview; split larger documents. Model-output truncation fails rather
  than publishing an incomplete JSON response. Missing answers require manual correction.
- **Excel:** `.xlsx`, at most **500 non-empty question rows excluding the header**
  (20 MiB safety cap), exactly one non-empty worksheet. Blank rows do not count.
  Required database-aligned headers: `prompt_en`, `options_en`, `correct_index`.
  `options_en` is one cell containing a JSON array of exactly four strings, e.g.
  `["wrack, rack", "rack, rack", "rack, wrack", "wrack, wrack"]`. Commas inside
  an option are preserved, not split. `correct_index` is **0–3** (0 = first option).
  Optional headers: `explanation_en`, `difficulty`, `prompt_hi`, `options_hi`,
  `explanation_hi`. Explanations may be blank; difficulty defaults to `Medium`
  (also accepts `Easy` / `Hard`). Supply Hindi question/options together; `options_hi`
  uses the same JSON-array format and order, or may be blank / `[]` when omitted.
  The earlier `question`, `option_a`–`option_d`, `correct_answer` (A–D) format remains
  supported for existing files; do not mix formats in one workbook.
  Use plain cell values, not formulas, images, merged cells or date/boolean cells.
  Invalid rows reject the entire workbook with row-specific errors; there is no silent
  500-row truncation. Exam/subject/chapter are form fields, not Excel columns.
- **Show AI Prompt:** displays a copyable prompt with the exact headers and validation
  rules, for creating a compatible Excel workbook from PDFs/images with another AI tool.

Confirmed batches go to authenticated `POST /api/admin/questions/import`, require
`questions.manage`, and are independently validated on the server (including the 500-item
cap). With server Supabase credentials, a single transactional insert writes the existing
`public.questions` schema, including foreign keys and source filename, then updates the
admin catalog and audit log. No new database migration is needed. Subject and chapter IDs
must already exist in the database. Local development without Supabase retains the local
catalog store; serverless deployments reject imports when database credentials are absent.

Run `npm run test:question-import` for schema, row-limit, real-XLSX and database-write tests.
