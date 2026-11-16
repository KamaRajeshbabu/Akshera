CREATE TABLE IF NOT EXISTS schools (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  district TEXT NOT NULL,
  mandal TEXT,
  school_type TEXT DEFAULT 'Government',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learners (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id),
  learner_code TEXT NOT NULL,
  display_label TEXT NOT NULL,
  grade TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'A',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (school_id, learner_code)
);

CREATE TABLE IF NOT EXISTS content_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('te','en')),
  skill_code TEXT NOT NULL,
  skill_label TEXT NOT NULL,
  grade_from INTEGER NOT NULL,
  grade_to INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 8,
  resource_type TEXT NOT NULL DEFAULT 'teacher_card',
  approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('draft','review','approved','retired')),
  version TEXT NOT NULL DEFAULT '1.0',
  description TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT 'AKSHARA demo resource',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id),
  language TEXT NOT NULL CHECK (language IN ('te','en')),
  task_id TEXT,
  task_label TEXT NOT NULL,
  rubric_version TEXT NOT NULL DEFAULT 'demo-rubric-0.1',
  assessment_mode TEXT NOT NULL DEFAULT 'simulated',
  assessment_status TEXT NOT NULL DEFAULT 'completed' CHECK (assessment_status IN ('pending','completed','review_required','invalid','abstained')),
  accuracy_score NUMERIC(5,2),
  fluency_score NUMERIC(5,2),
  comprehension_score NUMERIC(5,2),
  overall_indicator NUMERIC(5,2),
  confidence NUMERIC(5,2),
  audio_quality TEXT NOT NULL DEFAULT 'not_captured',
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  decision_code TEXT NOT NULL CHECK (decision_code IN ('recommend_practice','teacher_review','repeat_sample','insufficient_evidence','no_action')),
  summary TEXT NOT NULL,
  target_skill TEXT,
  rationale JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence NUMERIC(5,2),
  engine_version TEXT NOT NULL DEFAULT 'rules-demo-0.1',
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending','accepted','edited','rejected','not_required')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS interventions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id),
  assessment_id TEXT REFERENCES assessments(id),
  decision_id TEXT REFERENCES decisions(id),
  content_item_id TEXT REFERENCES content_items(id),
  target_skill TEXT NOT NULL,
  title TEXT NOT NULL,
  rationale TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 8,
  assigned_to TEXT NOT NULL DEFAULT 'Class teacher',
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','assigned','in_progress','completed','adapted','rejected','overdue')),
  due_date DATE,
  teacher_note TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS practice_events (
  id TEXT PRIMARY KEY,
  intervention_id TEXT NOT NULL REFERENCES interventions(id),
  learner_id TEXT NOT NULL REFERENCES learners(id),
  event_status TEXT NOT NULL CHECK (event_status IN ('started','completed','partial','not_started')),
  minutes_spent INTEGER NOT NULL DEFAULT 0,
  teacher_observation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id),
  label TEXT NOT NULL,
  device_type TEXT NOT NULL DEFAULT 'Shared Android tablet',
  status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online','attention','offline','maintenance')),
  battery_percent INTEGER NOT NULL DEFAULT 100,
  free_storage_mb INTEGER NOT NULL DEFAULT 2048,
  app_version TEXT NOT NULL DEFAULT '0.1.0-demo',
  last_sync_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_jobs (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(id),
  status TEXT NOT NULL DEFAULT 'synced' CHECK (status IN ('queued','syncing','synced','failed','recovery_required')),
  queued_events INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  actor_role TEXT NOT NULL DEFAULT 'demo_teacher',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  detail JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learners_school_grade ON learners (school_id, grade, section);
CREATE INDEX IF NOT EXISTS idx_assessments_learner_time ON assessments (learner_id, assessed_at DESC);
CREATE INDEX IF NOT EXISTS idx_assessments_language_status ON assessments (language, assessment_status);
CREATE INDEX IF NOT EXISTS idx_interventions_status_due ON interventions (status, due_date);
CREATE INDEX IF NOT EXISTS idx_interventions_learner ON interventions (learner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_assessment ON decisions (assessment_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events (entity_type, entity_id, created_at DESC);