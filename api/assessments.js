import { db } from "../lib/db.js";
import { withAppUser } from "../lib/http.js";
import { getMemberships } from "../lib/authorization.js";
import { buildSchoolScope, roleForLearner } from "../lib/authorization-policy.js";
import { buildScenarioAssessment, cleanText } from "../lib/domain.js";

async function handler(req, res) {
  try {
    const memberships = await getMemberships(req.user);
    if (req.method === "GET") {
      const scope = buildSchoolScope(memberships, {
        schoolColumn: "l.school_id",
        gradeColumn: "l.grade",
        sectionColumn: "l.section",
        allowedRoles: ["teacher","school_admin"]
      });
      if (!scope.params.length) return res.status(403).json({ error: "role_not_authorized" });
      const { rows } = await db.query(
        `SELECT a.id, a.learner_id, l.learner_code, l.display_label, a.language,
                a.task_label, a.assessment_status, a.accuracy_score, a.fluency_score,
                a.comprehension_score, a.confidence, a.audio_quality, a.assessment_mode,
                a.assessed_at, d.decision_code, d.summary AS decision_summary, d.target_skill
         FROM assessments a
         JOIN learners l ON l.id = a.learner_id
         LEFT JOIN decisions d ON d.assessment_id = a.id
         WHERE ${scope.sql}
         ORDER BY a.assessed_at DESC LIMIT 100`,
        scope.params
      );
      return res.json({ assessments: rows, mode: "demo" });
    }

    const learnerId = cleanText(req.body?.learner_id, 80);
    const scope = buildSchoolScope(memberships, {
      schoolColumn: "l.school_id",
      gradeColumn: "l.grade",
      sectionColumn: "l.section",
      allowedRoles: ["teacher","school_admin"]
    }, 2);
    if (!learnerId || !scope.params.length) return res.status(404).json({ error: "learner_not_found" });
    const learnerResult = await db.query(
      `SELECT l.id, l.school_id, l.grade, l.section
       FROM learners l
       WHERE l.id = $1 AND l.active = TRUE AND ${scope.sql}`,
      [learnerId,...scope.params]
    );
    const learner = learnerResult.rows[0];
    if (!learner) return res.status(404).json({ error: "learner_not_found" });

    const actorRole = roleForLearner(memberships, learner, ["teacher","school_admin"]);
    if (!actorRole) return res.status(404).json({ error: "learner_not_found" });
    const result = buildScenarioAssessment({ ...req.body, learner_id: learner.id });
    const a = result.assessment;
    const d = result.decision;
    const auditId = crypto.randomUUID();

    await db.transaction([
      {
        sql: `INSERT INTO assessments
          (id, learner_id, language, task_label, rubric_version, assessment_mode, assessment_status,
           accuracy_score, fluency_score, comprehension_score, confidence, audio_quality, evidence, assessed_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,NOW())`,
        params: [a.id,a.learner_id,a.language,a.task_label,a.rubric_version,a.assessment_mode,a.assessment_status,
          a.accuracy_score,a.fluency_score,a.comprehension_score,a.confidence,a.audio_quality,JSON.stringify(a.evidence)]
      },
      {
        sql: `INSERT INTO decisions
          (id, assessment_id, decision_code, summary, target_skill, rationale, confidence, engine_version, review_state)
          VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,'rules-demo-0.1',$8)`,
        params: [d.id,d.assessment_id,d.decision_code,d.summary,d.target_skill,JSON.stringify(d.rationale),d.confidence,d.review_state]
      },
      {
        sql: `INSERT INTO audit_events
          (id, actor_role, actor_user_id, school_id, action, entity_type, entity_id, detail)
          VALUES ($1,$2,$3,$4,'assessment.simulated','assessment',$5,$6::jsonb)`,
        params: [auditId,actorRole,req.user.id,learner.school_id,a.id,JSON.stringify({
          language: a.language,
          mode: "scenario_simulation",
          scenario: cleanText(req.body?.scenario,40)
        })]
      }
    ]);

    return res.status(201).json({
      assessment: a,
      decision: d,
      message: "Demo assessment saved. This is a deterministic simulation, not a validated speech assessment."
    });
  } catch (error) {
    const message = error?.message || "assessment_failed";
    if (/Choose|scenario|belongs to/.test(message)) return res.status(400).json({ error: "invalid_assessment_input", message });
    console.error("assessment_write_failed");
    return res.status(500).json({ error: "assessment_write_failed", message: "The assessment could not be saved." });
  }
}

export default withAppUser(handler, ["GET","POST"]);
