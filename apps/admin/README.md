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
