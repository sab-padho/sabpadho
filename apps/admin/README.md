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
Question imports offer two scopes:

- **Entire exam · AI auto-classify** (default from Question Bank): select exactly one exam,
  then upload without choosing a subject or chapter. Mixed-subject Excel workbooks and
  PDF/image papers are supported. Supplied Excel categories are resolved
  against the exam's existing, non-archived subject/chapter curriculum; AI fills only
  missing assignments and never creates categories. The preview includes
  editable subject/chapter selectors per question. Missing or invalid assignments block saving.
  `OPENAI_API_KEY` is needed only for AI work: fully categorized Excel files make no AI
  requests and need no AI key. Missing categories can also be completed manually in preview.
- **Single subject / chapter**: retains the existing target subject/chapter and multi-exam
  selection flow, including study-note imports.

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
  500-row truncation. The exam is a form field, not an Excel column. Subject/chapter are
  either selected once in chapter scope or read from optional `subject_id`, `chapter_id`,
  `subject`, `chapter` columns in exam scope (`subject_name` / `chapter_name` aliases are
  also accepted). IDs take precedence over names. Names must uniquely match the selected
  exam's curriculum (ignoring case and extra whitespace). A known chapter resolves its
  parent subject without AI; a supplied subject is locked while AI fills its missing
  chapter. Complete assignments skip AI entirely. Unknown, conflicting or ambiguous
  supplied categories are flagged for manual review, not silently replaced. All
  assignments remain editable in preview.
- **Show AI Prompt:** displays a copyable prompt with the exact headers and validation
  rules, for creating a compatible Excel workbook from PDFs/images with another AI tool.
  In entire-exam scope, the prompt permits mixed subjects/chapters and optional known
  category IDs or names, with AI used only for missing assignments.

Confirmed batches go to authenticated `POST /api/admin/questions/import`, require
`questions.manage`, and are independently validated on the server (including the 500-item
cap). With server Supabase credentials, a single transactional insert writes the existing
`public.questions` schema, including foreign keys and source filename, then updates the
admin catalog and audit log. No new database migration is needed. Subject and chapter IDs
must already exist in the database. Local development without Supabase retains the local
catalog store; serverless deployments reject imports when database credentials are absent.

Exam-level classification uses authenticated `POST /api/admin/questions/classify` and requires
`questions.manage`. Only Excel questions with missing assignments are sent to AI, in batches of 50 (within
the 500-row upload limit), with progress
and token-usage logging. Model results are matched by input index; invented IDs, duplicate
indices, cross-subject chapter pairs and missing assignments are left unassigned for review.
Classification never inserts questions, changes their content/options/answers, or
overwrites a supplied subject. The server independently enforces the subject constraint. A failed batch
stops further AI requests and retains the full preview for manual assignment. The final import
passes `examId`; the server rechecks each assignment against the current database curriculum
and checks that every question belongs to that one exam before writing. No schema migration
or relaxing of question foreign keys is needed.

Run `npm run test:question-import` for schema, row-limit, real-XLSX, classification and database-write tests.
