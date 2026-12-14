# AKSHARA — Reading Intelligence

Telangana-first bilingual Telugu and English Reading Intelligence & Intervention System. Evidence-led assessment, teacher-approved interventions, learner progress, offline-aware school workflows and government-ready programme insight.

This project uses Vercel Functions and static hosting with Supabase Auth and PostgreSQL. Read [the Vercel staging deployment guide](./docs/VERCEL_DEPLOYMENT.md) before configuring services.

## Local checks

1. Install dependencies with `npm install`.
2. Build the browser auth bundle with `npm run build`.
3. Run the tests with `npm test`.

The project has no configured local HTTP server. Deploy a staging preview through the Vercel project to exercise serverless APIs.

## Access and data boundaries

Staff API routes verify Supabase Auth access tokens and check school/class memberships by stable user ID. Only manually seeded AKSHARA platform operators can provision or revoke memberships; the operator must verify the Supabase user ID belongs to the invited email. Email is retained for invitation and audit context, not authorization. A single learner-assessment route is public at the platform edge but requires a short-lived, one-use teacher-issued bearer token scoped to one learner and demo task. Account deactivation still requires membership revocation.

The Vercel/Supabase changes are source-level and have not been verified in a deployed staging environment. The seeded learners and assessment records are synthetic, and the scenario runner is deterministic: it does not record audio, perform speech recognition, or produce validated reading scores. Do not enter real learner data or recordings.

This prototype is not approved for child-data processing or a school pilot. A pilot requires isolated runtime testing, approved assessment/content, privacy and retention controls, and security and workflow sign-off.
