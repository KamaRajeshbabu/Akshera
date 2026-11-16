import { db } from "hatchable";
import { cleanText } from "lib/domain.js";

export const access = "public";
export const methods = ["POST"];

export default async function (req, res) {
  try {
    const interventionId = cleanText(req.body?.intervention_id,80);
    const eventStatus = cleanText(req.body?.event_status,20);
    const minutes = Math.max(0,Math.min(90,Number(req.body?.minutes_spent) || 0));
    const observation = cleanText(req.body?.teacher_observation,500);
    if (!interventionId || !["started","completed","partial","not_started"].includes(eventStatus)) {
      return res.status(400).json({ error: "invalid_practice_event" });
    }
    const { rows } = await db.query("SELECT id, learner_id, status FROM interventions WHERE id = $1",[interventionId]);
    const intervention = rows[0];
    if (!intervention) return res.status(404).json({ error: "intervention_not_found" });
    if (["rejected","completed"].includes(intervention.status)) {
      return res.status(409).json({ error: "intervention_closed" });
    }

    const id = crypto.randomUUID();
    await db.transaction([
      {
        sql: `INSERT INTO practice_events (id,intervention_id,learner_id,event_status,minutes_spent,teacher_observation)
               VALUES ($1,$2,$3,$4,$5,$6)`,
        params: [id,interventionId,intervention.learner_id,eventStatus,minutes,observation || null]
      },
      {
        sql: `UPDATE interventions
               SET status = CASE WHEN $1 = 'completed' THEN 'completed'
                                 WHEN status IN ('assigned','approved') THEN 'in_progress'
                                 ELSE status END,
                   completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE completed_at END,
                   updated_at = NOW()
               WHERE id = $2`,
        params: [eventStatus,interventionId]
      },
      {
        sql: `INSERT INTO audit_events (id,actor_role,action,entity_type,entity_id,detail)
               VALUES ($1,'demo_teacher','practice.recorded','intervention',$2,$3::jsonb)`,
        params: [crypto.randomUUID(),interventionId,JSON.stringify({event_status:eventStatus,minutes_spent:minutes})]
      }
    ]);
    return res.status(201).json({ id, intervention_id: interventionId, event_status: eventStatus, message: "Practice event saved." });
  } catch (error) {
    console.error("practice_write_failed",error?.message || "unknown");
    return res.status(500).json({ error: "practice_write_failed", message: "The practice event could not be saved." });
  }
}