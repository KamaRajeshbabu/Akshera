import { db } from "hatchable";

export const access = "public";
export const methods = ["GET"];

export default async function (req, res) {
  try {
    const { rows } = await db.query(
      `SELECT id,actor_role,action,entity_type,entity_id,detail,created_at
       FROM audit_events ORDER BY created_at DESC LIMIT 100`
    );
    return res.json({ events: rows });
  } catch (error) {
    console.error("audit_query_failed",error?.message || "unknown");
    return res.status(500).json({ error: "audit_unavailable" });
  }
}