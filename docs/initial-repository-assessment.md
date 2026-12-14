# AKSHARA Initial Repository Assessment

Assessment date: 2026-12-14
Repository revision: `942adf2` (`main`)

## Executive summary

This repository began as a small, single-page Hatchable application prototype, not a production-ready student assessment service. It has a clear bilingual reading-intervention product identity and makes its synthetic-data and deterministic-simulation boundaries visible in the UI. At baseline, every API route explicitly allowed public access, exposing learner-linked assessment and intervention records and allowing writes. The initial remediation switched to collaborator gates; focused validation found that collaborators are not AKSHARA users. A later source-only migration replaced Hatchable runtime dependencies with Vercel Functions and Supabase Auth/PostgreSQL; the current deployment status is in [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md).

The source implements a Supabase app-user identity model and school/class/role scope. Runtime verification, database-level tenant isolation, identity lifecycle, and privacy controls remain release blockers.

## Repository and runtime

- 22 tracked files: seven API route files, one domain helper, one SQL migration, one seed file, and a vanilla JavaScript/CSS frontend with vendored React files.
- The frontend is a static single-page application. It has eight client-side views and calls the API under `/api`.
- At the audit baseline, the backend used Hatchable's `db` module and PostgreSQL parameterized queries. The current source uses Vercel Node Functions and a `pg` connection pool.
- The schema models schools, learners, content, assessments, decisions, interventions, practice events, devices, sync jobs, and audit events.
- The checked-in `seed.sql` data is labeled synthetic; the assessment route generates deterministic scenarios and states that it does not perform speech recognition or validated reading assessment.
- At baseline, no tests, CI workflow, Docker configuration, deployment infrastructure, environment-variable manifest, or local development instructions were present in the tracked tree. Focused source, policy, token, API-client, and Vercel wrapper tests have since been added; Supabase/Postgres runtime coverage remains absent.
- No production deployment credentials or deployed-application source/configuration are available in this repository. The deployed instance could not be independently compared.

## Findings

### High (critical before real learner data at baseline) — Public access to learner-linked APIs

All seven original API route files exported `access = "public"` before the initial change. This included:

- `/api/bootstrap`: school, learner roster, assessment counts, intervention queues, device details, and operational data.
- `/api/learners/:id`: a learner's assessment history, evidence, decisions, interventions, school, and language aggregates.
- `/api/assessments`: assessment history and an endpoint that persists a learner-linked assessment.
- `/api/interventions`: intervention records and endpoints that create or change interventions.
- `/api/practice`: an endpoint that records practice events.
- `/api/audit`: recent audit event details.

The seeded records are synthetic, but the routes and schema are structured for child education records. If real data were introduced without first changing access controls, anonymous callers could read or mutate it. At baseline, workflow writes also attributed actions to a hard-coded `demo_teacher`; current staff writes use app-user identity and session assessments use a scoped session identity.

**Root cause:** route access was explicitly set to public, with no identity or authorization check in the handlers. Frontend visibility is not an access-control boundary.

**Initial remediation:** changed all seven routes to project-collaborator access.
**Current source remediation:** see [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) for the later app-user gates, school/class scope, and supervised learner session. The source/policy tests do not verify runtime edge authorization.

### High — The learner workflow is a prototype, not an operational assessment

- No microphone capture, device-readiness workflow, audio upload, speech provider, or validated language-specific assessment exists.
- Scenarios create fixed synthetic scores and evidence. These records must not be interpreted as measured learner ability.
- Practice completion and intervention progress can be recorded, but there is no equivalent-form reassessment or verified learning-improvement workflow.
- Offline-first behavior, queued event synchronization, retry and duplicate protection are represented as UI copy and seeded device states only; there is no client persistence or sync implementation.
- Teacher, school, and learner access is now backed by source-level role/school/class membership checks. The user lifecycle, consent, runtime edge behavior, and end-to-end learner UI remain unresolved.

### High — School-, class-, and role-scoped authorization was absent at baseline

- **Root cause at baseline:** the schema had learner-to-school records but no mapping from authenticated identities to schools, classes, or AKSHARA roles.
- **Current source remediation:** active memberships, class assignments, server-derived role checks and scoped queries have been added in an unapplied additive migration.
- **Remaining risk:** no runtime multi-school database test has confirmed every query and mutation. See [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) and [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md).

### High before real learner data — Privacy and retention controls are absent

- **Root cause:** no consent/notice model, retention schedule, deletion workflow, or production-specific data boundary exists.
- **Impact:** the application is not ready to process identifiable child data or recordings.
- **Disposition:** unresolved and documented in the README. Define and approve the controls before adding real data or audio.
- The schema and UI describe synthetic data, but there are no database constraints limiting production data to synthetic-only operation.
- Seed content includes illustrative curriculum mappings while some rows have `approval_status = 'approved'`; the UI does disclose that these are not formally approved resources. These records must not be treated as approved educational content.

### Medium — Workflow integrity and resilience gaps

- Assessment, intervention, practice, and audit inserts are transactional where multiple records are written, and queries use bound parameters.
- Repeated intervention creation is not prevented by a uniqueness constraint or idempotency key.
- Intervention status validation is a read/check followed by an unconditional update, allowing concurrent requests to race.
- Practice event inputs are clamped/coerced rather than strictly validated; there is no idempotency handling.
- The frontend reports API failures, but has no request timeout/cancellation, offline queue, or retry strategy. Its “network restored” notice does not itself reconcile pending work.
- There are no automated regression tests for API authorization, domain scenarios, workflow transitions, or frontend behavior.

### Other security and data-integrity observations

- Application SQL statements use positional parameters; no direct string interpolation into SQL was found.
- No file upload, external AI call, or government integration is implemented, so those attack surfaces are not active in this codebase.
- At baseline, CORS policy, security headers, transport configuration, platform rate limits, and platform session/CSRF behavior were not configured in tracked project files. The current Vercel configuration adds headers; edge behavior remains unverified and must be checked in staging.
- Some error details are logged server-side. Responses from database-backed routes generally use generic failure messages; logging behavior and retention still need production review.
- The schema has useful primary keys, foreign keys, checks, and several workload indexes. It does not enforce one decision per assessment, uniqueness/idempotency for intervention creation, or cross-record consistency between a practice event's learner and intervention.
- The frontend escapes most dynamic text before rendering HTML templates, but uses `innerHTML` for rendering and has no automated XSS/accessibility test coverage. Visible controls also include fields without programmatically associated labels.
- Bundled React/ReactDOM/htm assets are not referenced by the application entrypoint; the shipped frontend itself is vanilla JavaScript.

## Product and architecture boundaries

The implementation preserves AKSHARA's Telangana-first Telugu/English identity and describes an evidence-led assessment and teacher-reviewed intervention concept. It is not a generic chatbot, ERP, marketplace, live ASR system, or government integration. No government connector or AI provider is configured. The UI explicitly identifies the current workspace as a synthetic demonstration.

The repository is missing separate product/architecture blueprint documents; product intent is documented in the README and UI copy only. Deployment guidance is now in [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md), with readiness and security status in the related reports.

## Pre-change disposition

1. Block anonymous access to every API route using Hatchable's documented collaborator gate.
2. Keep the existing demonstration workflows and synthetic data intact.
3. Do not run migrations or alter seeded/deployed data as part of this access-control change.
4. Treat role-/school-scoped authorization, production child-data handling, workflow validation, and automated testing as unresolved production blockers rather than implying they are solved by the route gate.

## Changes and verification after the baseline

- Staff business routes now verify Supabase bearer tokens and apply school/class scope; operator membership provisioning is table-gated and the constrained learner-session assessment is the sole public business route.
- Current migration work removes Hatchable runtime imports and adds Vercel/Supabase source configuration; see [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md). No Vercel deployment or Supabase migration has been performed.
- `npm test` and `npm run build` are the current validation commands; results and runtime limitations are maintained in [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md).
