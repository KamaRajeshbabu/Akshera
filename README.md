# AKSHARA — Reading Intelligence

Telangana-first bilingual Telugu and English Reading Intelligence & Intervention System. Evidence-led assessment, teacher-approved interventions, learner progress, offline-aware school workflows and government-ready programme insight.

This project uses Vercel Functions and static hosting with Supabase Auth and PostgreSQL. Read [the Vercel staging deployment guide](./docs/VERCEL_DEPLOYMENT.md) before configuring services.

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `DATABASE_URL` to a **synthetic staging project**. `DATABASE_URL` must use TLS (`sslmode=require`) and a login role granted `akshara_runtime`.
3. Apply migrations `001_core.sql`, `002_authorization.sql`, `003_platform_operators.sql`, then `seed.sql`, and finally `004_runtime_privileges.sql` to that staging database. Invite a user and provision a school/class membership before signing in.
4. Install the Vercel CLI with `npm install --global vercel`, start the frontend and API functions with `npm run dev`, then open the URL printed by Vercel (normally `http://localhost:3000`).
5. Run `npm test` for the test suite.

The local server uses the same Vercel routes as deployment. Without the Supabase and database configuration, the sign-in and protected workspace APIs will remain unavailable; do not add production credentials or real learner data to local development.

## Access and data boundaries

Staff API routes verify Supabase Auth access tokens and check school/class memberships by stable user ID. Only manually seeded AKSHARA platform operators can provision or revoke memberships; the operator must verify the Supabase user ID belongs to the invited email. Email is retained for invitation and audit context, not authorization. A single learner-assessment route is public at the platform edge but requires a short-lived, one-use teacher-issued bearer token scoped to one learner and demo task. Account deactivation still requires membership revocation.

The Vercel/Supabase changes are source-level and have not been verified in a deployed staging environment. The seeded learners and assessment records are synthetic, and the scenario runner is deterministic: it does not record audio, perform speech recognition, or produce validated reading scores. Do not enter real learner data or recordings.

This prototype is not approved for child-data processing or a school pilot. A pilot requires isolated runtime testing, approved assessment/content, privacy and retention controls, and security and workflow sign-off.
