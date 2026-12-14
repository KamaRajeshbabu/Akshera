import { db } from "../lib/db.js";
import { withAppUser } from "../lib/http.js";
import { getMemberships } from "../lib/authorization.js";
import { buildSchoolScope } from "../lib/authorization-policy.js";
import { cleanText } from "../lib/domain.js";

async function handler(req, res) {
  try {
    const interventionId = cleanText(req.body?.intervention_id,80);
    const eventStatus = cleanText(req.body?.event_status,20);
    const minutes = Math.max(0,Math.min(90,Number(req.body?.minutes_spent) || 0));
    const observation = cleanText(req.body?.teacher_observation,500);
    if (!interventionId || !["started","completed","partial","not_started"].includes(eventStatus)) {
      return res.status(400).json({ error: "invalid_practice_event" });
    }

    const memberships = await getMemberships(req.user);
    const scope = buildSchoolScope(memberships, {
      schoolColumn: "l.school_id",
      gradeColumn: "l.grade",
      sectionColumn: "l.section",
      allowedRoles: ["teacher"]
    }, 9);
    if (!scope.params.length) return res.status(404).json({ error: "intervention_not_found" });
    const id = crypto.randomUUID();
    const { rows } = await db.query(
      `WITH target AS MATERIALIZED (
         SELECT i.id,i.learner_id,i.status,l.school_id
         FROM interventions i
         JOIN learners l ON l.id = i.learner_id
         WHERE i.id = $1 AND i.status NOT IN ('rejected','completed') AND ${scope.sql}
         FOR UPDATE OF i
       ), event_write AS (
         INSERT INTO practice_events
           (id,intervention_id,learner_id,event_status,minutes_spent,teacher_observation)
         SELECT $2,t.id,t.learner_id,$3,$4,$5 FROM target t
         RETURNING id,intervention_id,learner_id
       ), intervention_update AS (
         UPDATE interventions i
         SET status = CASE WHEN $3 = 'completed' THEN 'completed'
                           WHEN i.status IN ('assigned','approved') THEN 'in_progress'
                           ELSE i.status END,
             completed_at = CASE WHEN $3 = 'completed' THEN NOW() ELSE i.completed_at END,
             updated_at = NOW()
         FROM event_write e
         WHERE i.id = e.intervention_id
         RETURNING i.id,i.learner_id
       ), audit_write AS (
         INSERT INTO audit_events
           (id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail)
         SELECT $8,$6,$7,l.school_id,'practice.recorded','intervention',u.id,
                jsonb_build_object('event_status',$3,'minutes_spent',$4)
         FROM intervention_update u
         JOIN learners l ON l.id = u.learner_id
         RETURNING id
       )
       SELECT id,intervention_id FROM event_write`,
      [interventionId,id,eventStatus,minutes,observation || null,"teacher",req.user.id,crypto.randomUUID(),...scope.params]
    );
    if (!rows.length) return res.status(404).json({ error: "intervention_not_found" });
    return res.status(201).json({
      id: rows[0].id,
      intervention_id: rows[0].intervention_id,
      event_status: eventStatus,
      message: "Practice event saved."
    });
  } catch {
    console.error("practice_write_failed");
    return res.status(500).json({ error: "practice_write_failed", message: "The practice event could not be saved." });
  }
}

export default withAppUser(handler, ["POST"]);
