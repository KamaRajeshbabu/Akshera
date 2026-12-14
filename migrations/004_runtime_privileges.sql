DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'akshara_runtime') THEN
    EXECUTE 'CREATE ROLE akshara_runtime NOLOGIN';
  END IF;
END
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO akshara_runtime;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT SELECT ON schools, learners, content_items, assessments, decisions,
  interventions, practice_events, devices, sync_jobs, audit_events,
  school_memberships, teacher_class_assignments, learner_sessions,
  platform_operators TO akshara_runtime;

GRANT INSERT ON assessments, decisions, audit_events, interventions,
  practice_events, learner_sessions, school_memberships,
  teacher_class_assignments TO akshara_runtime;

GRANT UPDATE (review_state, reviewed_by, reviewed_at) ON decisions TO akshara_runtime;
GRANT UPDATE (status, teacher_note, completed_at, updated_at) ON interventions TO akshara_runtime;
GRANT UPDATE (active) ON school_memberships TO akshara_runtime;
GRANT UPDATE (used_at, revoked_at) ON learner_sessions TO akshara_runtime;
