# Vercel + Supabase Staging Deployment

## Status and scope

This repository is being migrated away from Hatchable. The source now targets Vercel Node Functions, Supabase Auth and PostgreSQL. There is no Hatchable manifest or runtime import. The staging branch has a successful Vercel Preview build, but SSO protection prevents unauthenticated smoke tests. Database migrations and Supabase authentication have **not** been verified against the user's projects.

The sanitized-source Preview for commit `1b2dc6e` reports Ready. Requests to `/`, `/signin`, and `/api/config` redirect with HTTP 302 to Vercel SSO. Use an authorized Vercel account to inspect the Preview; do not disable Preview protection just to bypass this access gate. A successful build is not evidence that Supabase is configured or that API authorization works.

Vercel currently reports Preview deployments for both `aksherastaging` and `akshera` from this branch. Use `aksherastaging` for staging verification, and confirm manually that the extra project has no production domain or production environment values; no Vercel project settings were changed here.

The first deployment is staging-only with synthetic seed data. Do not enter real learner data or recordings. This is not a production approval.

## Architecture

- Vercel serves the static application from `public/` and discovers API functions under `api/`.
- Supabase Auth issues invite-only email magic-link sessions. The browser keeps the session in `localStorage` so link verification can complete across tabs, then sends the access token as a bearer token; every protected API verifies it with `auth.getUser`. This browser-readable storage is a production security blocker.
- PostgreSQL is accessed from Vercel functions through `pg` using `DATABASE_URL`. Use the transaction pooler and a dedicated login role that inherits `akshara_runtime`; do not use the Supabase `postgres` owner password.
- Supabase's anon key is public and is returned by `/api/config`. Never place a service-role key or database password in browser code or commit it.
- School/class scope remains enforced in API queries. The runtime database role is not tenant-isolated by RLS; production use remains blocked until database-level tenant controls and runtime tests are approved.

## Prepare Supabase staging

1. Create a separate staging project. Choose a region aligned with the Vercel function region and approved data-residency requirements.
2. Configure Supabase Auth for email magic links, disable public sign-ups, configure production-grade SMTP, and set the staging Site URL and redirect allowlist to the Vercel staging URL ending in `/signin`.
3. In the Supabase SQL editor, apply these files in order as the database owner:
   1. `migrations/001_core.sql`
   2. `migrations/002_authorization.sql`
   3. `migrations/003_platform_operators.sql`
   4. `seed.sql` (synthetic records only; fresh staging database only)
   5. `migrations/004_runtime_privileges.sql`
4. Create a password-protected login role and grant it the runtime role:

   ```sql
   CREATE ROLE akshara_runtime_login LOGIN PASSWORD '<generate-and-enter-a-unique-secret>';
   GRANT akshara_runtime TO akshara_runtime_login;
   ```

   Use the connection string format shown by Supabase's transaction pooler for this login, with TLS required (`sslmode=require`). Keep its password only in the Supabase/Vercel secret stores.
5. Invite the first trusted operator through Supabase Auth. Obtain the UUID from the trusted Supabase Auth user record, verify it, then seed it in SQL:

   ```sql
   INSERT INTO platform_operators (user_id)
   VALUES ('<verified-supabase-auth-user-uuid>');
   ```

   Never seed an operator from a request, browser-provided role, or unverified email.
6. Invite a synthetic-data teacher using Supabase Auth. A platform operator must provision the teacher's membership through the protected API using that user's verified UUID and school/class assignment. There is no operator UI yet.

For staging bootstrap only, an authenticated operator can provision a synthetic teacher from the browser console after signing in:

```js
const accessToken = await window.AKAuth.getAccessToken();
const response = await fetch("/api/admin/memberships", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`
  },
  body: JSON.stringify({
    user_id: "<verified-supabase-auth-user-uuid>",
    user_email: "teacher@example.org",
    school_id: "<synthetic-school-id>",
    role: "teacher",
    classes: [{ grade: "3", section: "A" }]
  })
});
console.log(response.status, await response.json());
```

Only run this against the synthetic staging project, after verifying the UUID/email pairing. Do not paste access tokens into tickets or chat.

## Prepare Vercel

1. Import the GitHub repository into the existing Vercel team project. Use the repository root as the project root, and deploy branch `copilot/vercel-supabase-staging`; `main` does not contain this migration yet. `vercel.json` configures the build command and static output directory.
2. Add these environment variables to **Preview** only for the initial deployment:
   - `SUPABASE_URL`: staging project's URL.
   - `SUPABASE_ANON_KEY`: staging project's public anon key.
   - `DATABASE_URL`: staging transaction-pooler URL using `akshara_runtime_login`.
3. Do not define a service-role key. Do not use production values in Preview.
4. Vercel treats a new project's first deployment as a Production deployment, even when it is intended only as setup. Keep Production variables empty and do not attach a production/custom domain. That first deploy may show an authentication-not-configured message; this is expected and prevents it from reaching Supabase.
5. After the project is created, let the PR branch create a **Preview** deployment. The Preview build runs `npm run build` and emits the Supabase browser client and HTML-sanitizer bundles. Configure Supabase's redirect allowlist for the Preview URL ending in `/signin`.

Vercel supports using a Preview branch as staging on Hobby; upgrade the team plan before commercial launch. See [Vercel environments](https://vercel.com/docs/deployments/environments).

## Verify the preview

- `GET /signin` renders the invite-only sign-in form.
- `GET /api/config` returns the staging Supabase URL and public anon key only; it must not return database credentials.
- An uninvited user cannot sign in. An invited user can follow the email link and reach `/`.
- Anonymous requests to protected APIs receive `401`; invalid/unsupported methods receive `401` or `405` as applicable.
- A signed-in user without a school membership cannot read learner data.
- Seed two synthetic schools and test that teachers cannot access another school's/class's records, including by changing IDs.
- Verify operator provisioning and revocation, learner-session expiry/replay/revocation, and audit attribution.
- Review Vercel function logs for errors; logs must not include tokens, child data, or connection strings.

Do not treat passing unit tests or a successful Preview build as runtime authorization verification.

## Local checks

```bash
npm install
npm run build
npm test
```

`.env.example` lists local variable names. Do not commit `.env`. This repository does not yet configure a local HTTP server; use the Vercel Preview for serverless API validation.

## Production gate

Production requires, at minimum: isolated staging verification; reviewed Postgres/RLS tenant controls; audit immutability and retention policy; rate limiting and monitoring; invitation/operator lifecycle; privacy and child-data approvals; backups and rollback; and a reviewed production deployment plan. Apply migrations to a new staging project only. Do not deploy production or use real learner data as part of this migration.
