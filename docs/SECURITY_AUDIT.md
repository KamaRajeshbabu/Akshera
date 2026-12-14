# AKSHARA Security Audit — Vercel/Supabase Migration

**Review date:** 2026-12-14
**Scope:** Source-level platform migration, authorization controls, and frontend rendering. The Vercel Preview deployment is reachable only through Vercel SSO; Supabase runtime and Postgres integration tests have not been performed.

## Decision

The codebase no longer imports the Hatchable SDK or reads Hatchable identity context. Vercel API wrappers now verify Supabase Auth bearer tokens; role and school/class authorization remains in application code. The only intentionally public business API requires a one-use learner-session token. These are source changes only. **Do not use real learner data or treat the application as production-ready.**

## Identity and trust boundaries

- `/api/config` is public and returns only `SUPABASE_URL` and `SUPABASE_ANON_KEY`. The anon key is a public client key; no service-role key is configured or exposed.
- Staff endpoints use `withAppUser`, which verifies the bearer token through Supabase Auth `getUser` and sets `req.user` from the server-verified response.
- Memberships are keyed to the stable Supabase user UUID. Roles and school/class scopes come from `school_memberships` and `teacher_class_assignments`, not request fields.
- `/api/admin/memberships` uses `withPlatformOperator`, which requires a verified user and an active row in `platform_operators`. The first operator must be seeded by a trusted database owner; there is no self-service role assignment.
- `/api/learner-session/assessment` is the only public business route. It validates a server-issued, hashed, expiring, single-use bearer capability.
- The browser stores the Supabase session in `localStorage`, not an HttpOnly cookie. Persistence supports magic-link verification across browser tabs, but tokens remain readable to same-origin JavaScript; CSP and escaping reduce exposure but do not eliminate XSS/token-theft risk. Replace this with a reviewed server-managed HttpOnly session before production.
- App-generated HTML is passed through DOMPurify before it is inserted into the document. The shared render helpers use sanitized `DocumentFragment` nodes, and a regression test verifies executable tags and event-handler attributes are removed while required UI markup remains. This is a defense-in-depth control, not a substitute for encoding data in the correct context or preventing XSS in other sinks.

## Frontend rendering finding

The automated review flagged composed dynamic markup being assigned to `innerHTML` in the application shell. Individual templates escape many values, but the composed view was not sanitized at the final insertion boundary. The app now uses DOMPurify-backed `setHTML` and `appendHTML` helpers for its dynamic document insertions. The source change passed the follow-up automated review and the Vercel Preview build. The generated sanitizer bundle is produced at build time and is not tracked, to avoid treating third-party sanitizer internals as application source. The sanitizer does not eliminate the separate risk of JavaScript-readable Supabase tokens in `localStorage`.

## Route authorization matrix

All rows describe intended source behavior only. None has been exercised against Vercel/Supabase runtime.

| Endpoint | Method | Authentication | Required role | Scope and decision |
|---|---|---|---|---|
| `/api/config` | GET | Public | None | Returns public Supabase URL/key only; no secrets. |
| `/api/bootstrap` | GET | Supabase bearer | `teacher`, `school_admin` | Selects an active member school; learner and aggregate data are school/class scoped. |
| `/api/learners/:id` | GET | Supabase bearer | `teacher`, `school_admin` | Learner and related records use the same school/class scope; inaccessible IDs return 404. |
| `/api/assessments` | GET, POST | Supabase bearer | `teacher`, `school_admin` | Lists scoped assessments; creation requires an active in-scope learner. Results remain synthetic. |
| `/api/audit` | GET | Supabase bearer | `school_auditor`, `school_admin` | Filters events to authorized school IDs. |
| `/api/content` | GET | Supabase bearer | Teacher/admin roles; curriculum role for non-approved content | Shared approved catalog; drafts/review/retired content require curriculum role. |
| `/api/interventions` | GET, POST, PUT | Supabase bearer | Teacher for writes; teacher/admin for reads | Learner school/class checks on lookup and mutation; transition is conditional. |
| `/api/practice` | POST | Supabase bearer | `teacher` | Intervention and learner must be within assigned class; writes audit event. |
| `/api/learner-sessions` | POST, DELETE | Supabase bearer | `teacher` | Issues/revokes one learner/task-scoped capability within assigned class. |
| `/api/learner-session/assessment` | POST | Public bearer capability | No app role | Requires valid, unexpired, unrevoked, unused token; capability binds learner/language/scenario. |
| `/api/admin/memberships` | POST, DELETE | Supabase bearer + operator table | Active `platform_operator` | Provisions/revokes school memberships; operator must verify user UUID/email mapping. |

## Database and tenant controls

- API SQL values remain parameterized; school/class predicates are generated by the shared authorization policy and fail closed without memberships.
- `pg` uses `DATABASE_URL` and a small reusable pool. The migration grants `akshara_runtime` specific SELECT/INSERT/column-UPDATE privileges and no DELETE or audit UPDATE privilege.
- The anon and authenticated PostgREST roles have public-schema/table privileges revoked by the runtime-privileges migration.
- **Important residual risk:** the runtime DB role can access records across tenants; isolation currently depends on API query predicates. RLS tenant policies are not implemented. A compromised API or database credential could expose cross-school data. This blocks production.
- Audit append-only restrictions are partially represented by database privileges for the runtime role, but privileged database owners can still modify data. Retention and deletion governance is not defined.
- `DATABASE_URL` must use a dedicated runtime login inheriting `akshara_runtime`, not the Supabase owner/postgres credential.

## Verification

The branch Preview deployment for sanitized source commit `1b2dc6e` reports Ready, but unauthenticated HTTP requests to `/`, `/signin`, and `/api/config` return HTTP 302 to Vercel SSO. Therefore no application or API runtime authorization result has been verified on the hosted Preview. The local HTML-sanitization regression test passes; source checks and unit tests do not prove hosted behavior. Required runtime tests include anonymous denial, invalid/expired tokens, all roles, cross-school and cross-class IDs, invalid IDs, membership/operator provisioning, session replay/expiry/revocation, DB privilege behavior, and persisted audit actor integrity.

The tests cover middleware rejection without bearer tokens, API method gates, scoped policy helpers, source-level route declarations, client bearer propagation, token helpers, API error handling, and executable-markup removal in render helpers. They do not connect to Supabase or Postgres.

## Open release blockers

1. **Runtime authorization (P1):** deploy an isolated Preview with synthetic records; verify every route and SQL query against two schools/classes.
2. **Database tenant isolation (P1):** implement and test RLS/context or another reviewed database-level isolation boundary before real learner data.
3. **Session-token storage (P1):** replace browser-readable token persistence with a reviewed HttpOnly session design or formally assess the current XSS exposure.
4. **Operator lifecycle (P1):** test bootstrap, verified UUID/email pairing, role changes, revocation, and account deactivation.
5. **Platform controls (P1):** configure/verify email delivery, rate limits, abuse monitoring, backups, alerts, and incident response.
6. **Audit/child-data governance (P1):** approve append-only/retention/deletion, consent, minimization, access, and incident procedures.
7. **Assessment validity (P1):** scoring remains deterministic simulation; it is not a validated Telugu/English assessment or AI integration.

See [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md) and [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md). No database migration or production-data operation has been performed.
