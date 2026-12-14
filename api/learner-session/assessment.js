import { db } from "../../lib/db.js";
import { withMethods } from "../../lib/http.js";
import { buildScenarioAssessment } from "../../lib/domain.js";
import { hashLearnerSessionToken, isLearnerSessionActive, readBearerToken } from "../../lib/learner-session.js";

async function handler(req, res) {
  try {
    const token = readBearerToken(req.headers?.authorization);
    if (!token) return res.status(401).json({ error: "learner_session_required" });
    const tokenHash = await hashLearnerSessionToken(token);
    if (!tokenHash) return res.status(401).json({ error: "learner_session_required" });

    const { rows: sessionRows } = await db.query(
      `SELECT id,learner_id,school_id,created_by_user_id,language,scenario_key,
              expires_at,revoked_at,used_at
       FROM learner_sessions
       WHERE token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    const session = sessionRows[0];
    if (!isLearnerSessionActive(session)) return res.status(401).json({ error: "learner_session_invalid" });

    const result = buildScenarioAssessment({
      learner_id: session.learner_id,
      language: session.language,
      scenario: session.scenario_key
    });
    const assessment = result.assessment;
    const decision = result.decision;
    const { rows } = await db.query(
      `WITH claimed AS (
         UPDATE learner_sessions
         SET used_at = NOW()
         WHERE id = $1 AND token_hash = $2 AND used_at IS NULL
           AND expires_at > NOW() AND revoked_at IS NULL
         RETURNING id,learner_id,school_id,created_by_user_id
       ), assessment_write AS (
         INSERT INTO assessments
           (id,learner_id,language,task_label,rubric_version,assessment_mode,assessment_status,
            accuracy_score,fluency_score,comprehension_score,confidence,audio_quality,evidence,assessed_at)
         SELECT $3,c.learner_id,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,NOW()
         FROM claimed c
         RETURNING id
       ), decision_write AS (
         INSERT INTO decisions
           (id,assessment_id,decision_code,summary,target_skill,rationale,confidence,engine_version,review_state)
         SELECT $15,a.id,$16,$17,$18,$19::jsonb,$20,'rules-demo-0.1',$21
         FROM assessment_write a
         RETURNING id
       ), audit_write AS (
         INSERT INTO audit_events
           (id,actor_role,actor_session_id,school_id,action,entity_type,entity_id,detail)
         SELECT $22,'learner_session',c.id,c.school_id,'assessment.simulated','assessment',$3,
                jsonb_build_object('scenario',$23,'issued_by_user_id',c.created_by_user_id)
         FROM claimed c
         RETURNING id
       )
       SELECT id FROM assessment_write`,
      [
        session.id,tokenHash,assessment.id,assessment.language,assessment.task_label,
        assessment.rubric_version,assessment.assessment_mode,assessment.assessment_status,
        assessment.accuracy_score,assessment.fluency_score,assessment.comprehension_score,
        assessment.confidence,assessment.audio_quality,JSON.stringify(assessment.evidence),
        decision.id,decision.decision_code,decision.summary,decision.target_skill,
        JSON.stringify(decision.rationale),decision.confidence,decision.review_state,
        crypto.randomUUID(),session.scenario_key
      ]
    );
    if (!rows.length) return res.status(409).json({ error: "learner_session_expired_or_used" });

    const safeAssessment = { ...assessment };
    delete safeAssessment.learner_id;
    return res.status(201).json({
      assessment: safeAssessment,
      decision,
      message: "Demo assessment saved. This is a deterministic simulation, not a validated speech assessment."
    });
  } catch {
    console.error("learner_assessment_failed");
    return res.status(500).json({ error: "learner_assessment_failed" });
  }
}

export default withMethods(handler, ["POST"]);
