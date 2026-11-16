import { db } from "hatchable";
import { cleanText } from "lib/domain.js";

export const access = "public";
export const methods = ["GET"];

export default async function (req, res) {
  try {
    const id = cleanText(req.params?.id,80);
    const [learnerResult, assessmentResult, interventionResult, skillResult] = await Promise.all([
      db.query(
        `SELECT l.id,l.learner_code,l.display_label,l.grade,l.section,s.name AS school_name,
                s.district,s.mandal
         FROM learners l JOIN schools s ON s.id = l.school_id WHERE l.id = $1 LIMIT 1`,
        [id]
      ),
      db.query(
        `SELECT a.id,a.language,a.task_label,a.assessment_status,a.accuracy_score,
                a.fluency_score,a.comprehension_score,a.confidence,a.audio_quality,
                a.assessment_mode,a.evidence,a.assessed_at,d.decision_code,d.summary AS decision_summary,
                d.target_skill,d.review_state
         FROM assessments a LEFT JOIN decisions d ON d.assessment_id = a.id
         WHERE a.learner_id = $1 ORDER BY a.assessed_at DESC LIMIT 30`,
        [id]
      ),
      db.query(
        `SELECT i.id,i.title,i.target_skill,i.status,i.duration_minutes,i.due_date,
                i.created_at,i.completed_at,c.title AS content_title,c.version AS content_version
         FROM interventions i LEFT JOIN content_items c ON c.id = i.content_item_id
         WHERE i.learner_id = $1 ORDER BY i.created_at DESC LIMIT 30`,
        [id]
      ),
      db.query(
        `SELECT language,COUNT(*)::int AS assessment_count,
                ROUND(AVG(accuracy_score),1) AS accuracy_signal,
                ROUND(AVG(fluency_score),1) AS fluency_signal,
                ROUND(AVG(comprehension_score),1) AS comprehension_signal,
                MAX(assessed_at) AS last_assessed
         FROM assessments WHERE learner_id = $1 AND assessment_status = 'completed'
         GROUP BY language`,
        [id]
      )
    ]);
    const learner = learnerResult.rows[0];
    if (!learner) return res.status(404).json({ error: "learner_not_found" });

    const timeline = [
      ...assessmentResult.rows.map(x => ({ type:"assessment", date:x.assessed_at, title:x.task_label, language:x.language, status:x.assessment_status, detail:x.decision_summary || "Assessment record" })),
      ...interventionResult.rows.map(x => ({ type:"intervention", date:x.created_at, title:x.title, status:x.status, detail:x.content_title || x.target_skill }))
    ].sort((a,b) => new Date(b.date) - new Date(a.date));

    return res.json({
      learner,
      languageProfiles: skillResult.rows,
      assessments: assessmentResult.rows,
      interventions: interventionResult.rows,
      timeline,
      disclaimer: "Synthetic demonstration record. Do not enter or upload identifiable child data in this demo."
    });
  } catch (error) {
    console.error("passport_failed",error?.message || "unknown");
    return res.status(500).json({ error: "passport_unavailable" });
  }
}