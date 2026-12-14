# AKSHARA Production Readiness — Vercel/Supabase

**Review date:** 2026-12-14
**Decision:** **NO-GO for real learner data or a school pilot.** Current work targets an isolated Vercel Preview with synthetic data only.

## Current source state

- Hatchable manifest and API SDK imports have been removed.
- Vercel static hosting and Node Function configuration is present; Supabase Auth bearer verification and PostgreSQL access are implemented in source.
- Staff sign-in uses invite-only email magic links. A public signup is not intended; invitations are created through the Supabase project until an operator UI exists.
- School/class scope and role checks remain in API queries. A trusted `platform_operators` row is required for membership administration.
- The database runtime role has scoped table/column grants. Cross-tenant isolation still depends on application query predicates; RLS policies are not implemented.
- Session tokens are held in browser `localStorage` so email magic-link verification works across tabs; an HttpOnly session flow has not been built.
- Dynamic application HTML is sanitized with DOMPurify at shared DOM insertion helpers; a regression test covers script and event-handler removal. This is source-level validation only and does not remove the need for context-aware escaping or the HttpOnly-session blocker.
- Assessment behavior remains synthetic and deterministic. No audio capture, speech recognition, or validated scoring exists.

## Release blockers

| Gate | State | Evidence required |
|---|---|---|
| Vercel project and build | **Preview deployed; runtime verification blocked** | Sanitized-source Preview for commit `1b2dc6e` reports Ready. Unauthenticated requests to `/`, `/signin`, and `/api/config` return HTTP 302 to Vercel SSO, preventing route/API smoke tests without authorized Preview access. |
| Supabase Auth | **Source configured; runtime unverified** | Configure invite-only OTP, SMTP, staging site/redirect URLs; test invited and uninvited users. |
| PostgreSQL migration | **Not applied** | Apply migrations 001–004 in order to a new synthetic staging project, seed synthetic data, create the least-privilege runtime login, and verify grants. |
| App-user authentication | **Unit tested only** | Verify hosted JWT validation, expiration, revocation, and unauthorized API responses. |
| School/class RBAC | **Source-level** | Exercise every route with two synthetic schools, multiple classes, roles, cross-tenant IDs, and invalid IDs. |
| Database tenant isolation | **Not implemented** | Add and test RLS or an approved equivalent before real learner records. |
| Operator workflow | **Partial** | Manually seed the first trusted operator, test membership provisioning/revocation, and document verified UUID/email pairing and account deactivation. No operator UI exists. |
| Browser session security | **Needs work** | DOMPurify sanitization now guards application HTML insertion and a regression test passes; browser tokens remain readable in `localStorage`. Implement HttpOnly session cookies and verify the updated Preview before production. |
| Email delivery | **Not configured** | Configure production-grade SMTP, invite-only policies, redirect allowlist, delivery monitoring, and recovery path. |
| Audit integrity/retention | **Partial/unresolved** | Runtime DB role cannot update/delete audit rows; define owner-level immutability, retention, and deletion policy. |
| Abuse protection | **Unverified** | Confirm platform rate limits, alerting, bot/credential-abuse handling, backups, restore, and incident response. |
| Privacy/child-data readiness | **Blocked** | Obtain approved legal/privacy, consent, minimization, purpose, retention, access-request, and incident processes. |
| Assessment validity | **Not implemented** | Expert-reviewed Telugu/English rubrics, calibration, human validation, and uncertainty thresholds. |
| CI/CD and monitoring | **Partial** | Vercel build configuration exists; add reviewed CI, staging promotion/rollback, structured redacted logs, uptime/latency/error alerts. |

## Local verification

Actual commands run during this migration:

```text
npm install
added dependencies; npm audit reported 0 vulnerabilities

npm run build
passed; generated the browser Supabase client bundle (223 KB) and sanitizer bundle (32 KB), minified

npm test
22 passed, 0 failed

npm audit --audit-level=high
0 vulnerabilities reported
```

The tests do not exercise live Supabase Auth, Postgres grants, or Vercel edge/runtime behavior. The workspace has Node 24 while the project/CI target is Node 22; the local build and tests passed under Node 24. GitHub reports the sanitized-source Preview deployment for `1b2dc6e` as Ready, but its SSO protection prevented HTTP smoke verification. No migrations or production-data operations have been performed.

## Required staging sequence

1. Use the existing Vercel Preview for the staging branch; confirm the Preview environment has only staging configuration.
2. Create/configure a separate Supabase staging project and invite-only SMTP auth.
3. Apply migrations 001, 002, 003, synthetic `seed.sql`, and migration 004 only to that staging project.
4. Create the runtime login inheriting `akshara_runtime`; add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and pooled `DATABASE_URL` to Vercel Preview environment only.
5. Seed the first trusted operator UUID manually. Invite synthetic staff and provision school/class memberships.
6. Deploy a Preview, then run the route-by-route anonymous, role, IDOR, session replay, invalid-input, and persisted-audit tests described in [SECURITY_AUDIT.md](./SECURITY_AUDIT.md).
7. Record results and close blockers before any production environment, real learner data, or custom domain is enabled.

Detailed setup steps are in [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md). No migrations have been applied and no production data has been read or modified.
