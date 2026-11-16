import { db } from "hatchable";
import { buildScenarioAssessment, cleanText } from "lib/domain.js";

export const access = "public";
export const methods = ["GET","POST"];

export default async function (req, res) {
  try {
    if (req.method === "GET") {
      const { rows } = await db.query(
        `SELECT a.id, a.learner_id, l.learner_code, l.display_label, a.language,
                a.task_label, a.assessment_status, a.accuracy_score, a.fluency_score,
                a.comprehension_score, a.confidence, a.audio_quality, a.assessment_mode,
                a.assessed_at, d.decision_code, d.summary AS decision_summary, d.target_skill
         FROM assessments a
         JOIN learners l ON l.id = a.learner_id
         LEFT JOIN decisions d ON d.assessment_id = a.id
         ORDER BY a.assessed_at DESC LIMIT 100`
      );
      return res.json({ assessments: rows, mode: "demo" });
    }

    const learnerId = cleanText(req.body?.learner_id, 80);
    const language = cleanText(req.body?.language, 2);
    const learner = await db.query("SELECT id FROM learners WHERE id = $1 AND active = TRUE", [learnerId]);
    if (!learner.rows.length) return res.status(404).json({ error: "learner_not_found" });

    const result = buildScenarioAssessment(req.body || {});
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
        sql: `INSERT INTO audit_events (id, actor_role, action, entity_type, entity_id, detail)
               VALUES ($1,'demo_teacher','assessment.simulated','assessment',$2,$3::jsonb)`,
        params: [auditId,a.id,JSON.stringify({language,mode:"scenario_simulation",scenario:cleanText(req.body?.scenario,40)})]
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
    console.error("assessment_write_failed", message);
    return res.status(500).json({ error: "assessment_write_failed", message: "The assessment could not be saved." });
  }
}