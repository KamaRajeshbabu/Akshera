import { db } from "hatchable";

export const access = "public";
export const methods = ["GET"];

export default async function (req, res) {
  try {
    const [
      schoolResult, learnerResult, assessmentResult, interventionResult,
      latestResult, contentResult, deviceResult, skillResult
    ] = await Promise.all([
      db.query("SELECT id, name, district, mandal, school_type FROM schools ORDER BY name LIMIT 1"),
      db.query(`SELECT l.id, l.learner_code, l.display_label, l.grade, l.section,
                      COUNT(DISTINCT a.id) FILTER (WHERE a.assessment_status = 'completed')::int AS valid_assessments,
                      MAX(a.assessed_at) AS last_assessed
               FROM learners l
               LEFT JOIN assessments a ON a.learner_id = l.id
               WHERE l.active = TRUE
               GROUP BY l.id
               ORDER BY l.grade, l.learner_code`),
      db.query(`SELECT language, assessment_status, COUNT(*)::int AS total
               FROM assessments GROUP BY language, assessment_status`),
      db.query(`SELECT status, COUNT(*)::int AS total FROM interventions GROUP BY status`),
      db.query(`SELECT i.id, l.id AS learner_id, l.learner_code, l.display_label, l.grade,
                      a.language, a.assessment_status, a.confidence, a.assessed_at,
                      d.decision_code, d.summary AS decision_summary, d.target_skill,
                      i.title AS intervention_title, i.status AS intervention_status,
                      i.duration_minutes, i.due_date, i.id AS intervention_id
               FROM decisions d
               JOIN assessments a ON a.id = d.assessment_id
               JOIN learners l ON l.id = a.learner_id
               LEFT JOIN interventions i ON i.decision_id = d.id
               ORDER BY a.assessed_at DESC LIMIT 12`),
      db.query(`SELECT id, title, language, skill_code, skill_label, grade_from, grade_to,
                      duration_minutes, resource_type, approval_status, version, description, source_label
               FROM content_items ORDER BY language, skill_label`),
      db.query(`SELECT d.id, d.label, d.device_type, d.status, d.battery_percent,
                      d.free_storage_mb, d.app_version, d.last_sync_at,
                      s.status AS sync_status, s.queued_events, s.attempts, s.last_error
               FROM devices d LEFT JOIN sync_jobs s ON s.device_id = d.id
               ORDER BY d.label`),
      db.query(`SELECT target_skill, COUNT(*)::int AS total
               FROM decisions WHERE decision_code = 'recommend_practice'
               GROUP BY target_skill ORDER BY total DESC LIMIT 6`)
    ]);

    const learners = learnerResult.rows;
    const completed = assessmentResult.rows
      .filter(r => r.assessment_status === "completed")
      .reduce((sum, r) => sum + r.total, 0);
    const reviewQueue = assessmentResult.rows
      .filter(r => r.assessment_status === "review_required" || r.assessment_status === "invalid")
      .reduce((sum, r) => sum + r.total, 0);
    const assessedLearners = learners.filter(l => Number(l.valid_assessments) > 0).length;
    const interventions = interventionResult.rows.reduce((acc, r) => {
      acc[r.status] = r.total;
      return acc;
    }, {});
    const activeInterventions = ["approved","assigned","in_progress","proposed","overdue"]
      .reduce((sum, key) => sum + (interventions[key] || 0), 0);

    res.json({
      mode: "demo",
      disclaimer: "All seeded people, scores, devices and school records are synthetic demonstration data. Assessment scenario submissions are deterministic simulations, not speech recognition or validated reading assessment.",
      school: schoolResult.rows[0] || null,
      metrics: {
        learners: learners.length,
        validAssessments: completed,
        coverageCount: assessedLearners,
        coveragePercent: learners.length ? Math.round(assessedLearners / learners.length * 100) : 0,
        notAssessed: Math.max(0, learners.length - assessedLearners),
        reviewQueue,
        activeInterventions,
        completedInterventions: interventions.completed || 0,
        assignedInterventions: (interventions.assigned || 0) + (interventions.in_progress || 0),
        deviceAttention: deviceResult.rows.filter(d => d.status !== "online").length
      },
      assessmentBreakdown: assessmentResult.rows,
      interventionBreakdown: interventions,
      learners,
      teacherQueue: latestResult.rows,
      content: contentResult.rows,
      devices: deviceResult.rows,
      skillSignals: skillResult.rows
    });
  } catch (error) {
    console.error("bootstrap_failed", error?.message || "unknown");
    res.status(500).json({ error: "dashboard_unavailable", message: "AKSHARA could not load the demo workspace. Please retry." });
  }
}