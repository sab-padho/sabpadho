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

The console is not a static site. Sign-in (`/api/admin/auth/login`), staff administration
(`/api/admin/staff/*`), learner credentials and Razorpay configuration are served by the
Node handlers in [`packages/shared/server/`](../../packages/shared/server):

- `platformApiPlugin.mjs` — platform catalogue, admin auth/session, staff, learners, Razorpay
- `authDirectoryPlugin.mjs` — learner username/password directory

`npm run admin:dev` mounts them inside Vite, so the console works end-to-end in development.

Deploying `apps/admin/dist` to a static host such as Vercel is not enough on its own: the
browser will call `/api/admin/*` and receive 404s, so staff cannot sign in. Two supported options:

1. **Run the console next to the API process** — serve `apps/admin/dist` behind the same host
   that exposes `/api/admin/*` and `/api/platform/*`.
2. **Add a serverless API** — port the endpoints in `packages/shared/server/` to Vercel
   functions. They need durable storage for staff accounts, session tokens and the catalogue
   (Supabase tables are the natural home; the current file-backed `.cache/` store does not
   survive serverless invocations).

The learner portal has no such constraint: it reads Supabase directly when
`VITE_SUPABASE_URL` is configured, so it deploys as a static site (see the root
[`vercel.json`](../../vercel.json)).
