import { db } from "../lib/db.js";
import { withAppUser } from "../lib/http.js";
import { getMemberships } from "../lib/authorization.js";
import { buildSchoolScope, schoolIdsFor } from "../lib/authorization-policy.js";
import { cleanText } from "../lib/domain.js";

async function handler(req, res) {
  try {
    const memberships = await getMemberships(req.user);
    const schoolIds = schoolIdsFor(memberships, ["teacher","school_admin"]);
    const requestedSchoolId = cleanText(req.query?.school_id,80);
    const schoolId = requestedSchoolId || schoolIds[0];
    if (!schoolId || !schoolIds.includes(schoolId)) {
      return res.status(404).json({ error: "workspace_not_found" });
    }

    const schoolMemberships = memberships.filter(m => m.school_id === schoolId);
    const scope = buildSchoolScope(schoolMemberships, {
      schoolColumn: "l.school_id",
      gradeColumn: "l.grade",
      sectionColumn: "l.section",
      allowedRoles: ["teacher","school_admin"]
    });
    const [
      schoolResult, learnerResult, assessmentResult, interventionResult,
      latestResult, contentResult, deviceResult, skillResult
    ] = await Promise.all([
      db.query("SELECT id, name, district, mandal, school_type FROM schools WHERE id = $1", [schoolId]),
      db.query(`SELECT l.id, l.learner_code, l.display_label, l.grade, l.section,
                      COUNT(DISTINCT a.id) FILTER (WHERE a.assessment_status = 'completed')::int AS valid_assessments,
                      MAX(a.assessed_at) AS last_assessed
               FROM learners l
               LEFT JOIN assessments a ON a.learner_id = l.id
               WHERE l.active = TRUE AND ${scope.sql}
               GROUP BY l.id
               ORDER BY l.grade, l.learner_code`, scope.params),
      db.query(`SELECT a.language, a.assessment_status, COUNT(*)::int AS total
               FROM assessments a
               JOIN learners l ON l.id = a.learner_id
               WHERE ${scope.sql}
               GROUP BY a.language, a.assessment_status`, scope.params),
      db.query(`SELECT i.status, COUNT(*)::int AS total
               FROM interventions i
               JOIN learners l ON l.id = i.learner_id
               WHERE ${scope.sql}
               GROUP BY i.status`, scope.params),
      db.query(`SELECT i.id, l.id AS learner_id, l.learner_code, l.display_label, l.grade,
                      a.language, a.assessment_status, a.confidence, a.assessed_at,
                      d.decision_code, d.summary AS decision_summary, d.target_skill,
                      i.title AS intervention_title, i.status AS intervention_status,
                      i.duration_minutes, i.due_date, i.id AS intervention_id
               FROM decisions d
               JOIN assessments a ON a.id = d.assessment_id
               JOIN learners l ON l.id = a.learner_id
               LEFT JOIN interventions i ON i.decision_id = d.id
               WHERE ${scope.sql}
               ORDER BY a.assessed_at DESC LIMIT 12`, scope.params),
      db.query(`SELECT id, title, language, skill_code, skill_label, grade_from, grade_to,
                      duration_minutes, resource_type, approval_status, version, description, source_label
               FROM content_items
               WHERE approval_status = 'approved'
               ORDER BY language, skill_label`),
      db.query(`SELECT d.id, d.label, d.device_type, d.status, d.battery_percent,
                      d.free_storage_mb, d.app_version, d.last_sync_at,
                      s.status AS sync_status, s.queued_events, s.attempts, s.last_error
               FROM devices d LEFT JOIN sync_jobs s ON s.device_id = d.id
               WHERE d.school_id = $1
               ORDER BY d.label`, [schoolId]),
      db.query(`SELECT d.target_skill, COUNT(*)::int AS total
               FROM decisions d
               JOIN assessments a ON a.id = d.assessment_id
               JOIN learners l ON l.id = a.learner_id
               WHERE d.decision_code = 'recommend_practice' AND ${scope.sql}
               GROUP BY d.target_skill ORDER BY total DESC LIMIT 6`, scope.params)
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

    return res.json({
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
  } catch {
    console.error("bootstrap_failed");
    return res.status(500).json({ error: "dashboard_unavailable", message: "AKSHARA could not load the workspace. Please retry." });
  }
}

export default withAppUser(handler, ["GET"]);
