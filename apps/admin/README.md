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
