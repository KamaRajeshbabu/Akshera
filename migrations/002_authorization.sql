CREATE TABLE IF NOT EXISTS school_memberships (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  school_id TEXT NOT NULL REFERENCES schools(id),
  role TEXT NOT NULL CHECK (role IN ('teacher','school_admin','school_auditor','curriculum_admin')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_school_memberships_identity
  ON school_memberships (user_id, school_id, role);
CREATE INDEX IF NOT EXISTS idx_school_memberships_school_role
  ON school_memberships (school_id, role) WHERE active = TRUE;

CREATE TABLE IF NOT EXISTS teacher_class_assignments (
  id TEXT PRIMARY KEY,
  membership_id TEXT NOT NULL REFERENCES school_memberships(id) ON DELETE CASCADE,
  grade TEXT NOT NULL,
  section TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (membership_id, grade, section)
);

CREATE TABLE IF NOT EXISTS learner_sessions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id),
  school_id TEXT NOT NULL REFERENCES schools(id),
  token_hash TEXT NOT NULL UNIQUE,
  created_by_user_id TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('te','en')),
  scenario_key TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learner_sessions_learner_expiry
  ON learner_sessions (learner_id, expires_at DESC);

ALTER TABLE audit_events
  ADD COLUMN IF NOT EXISTS school_id TEXT REFERENCES schools(id);
ALTER TABLE audit_events
  ADD COLUMN IF NOT EXISTS actor_user_id TEXT;
ALTER TABLE audit_events
  ADD COLUMN IF NOT EXISTS actor_session_id TEXT;
ALTER TABLE audit_events
  ALTER COLUMN actor_role SET DEFAULT 'unattributed';

CREATE INDEX IF NOT EXISTS idx_audit_school_created
  ON audit_events (school_id, created_at DESC);
