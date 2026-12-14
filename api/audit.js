import { db } from "../lib/db.js";
import { withAppUser } from "../lib/http.js";
import { getMemberships } from "../lib/authorization.js";
import { schoolIdsFor } from "../lib/authorization-policy.js";

async function handler(req, res) {
  try {
    const memberships = await getMemberships(req.user);
    const schoolIds = schoolIdsFor(memberships, ["school_admin","school_auditor"]);
    if (!schoolIds.length) return res.status(403).json({ error: "role_not_authorized" });
    const { rows } = await db.query(
      `SELECT id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail,created_at
       FROM audit_events
       WHERE school_id = ANY($1::text[])
       ORDER BY created_at DESC LIMIT 100`,
      [schoolIds]
    );
    return res.json({ events: rows });
  } catch {
    console.error("audit_query_failed");
    return res.status(500).json({ error: "audit_unavailable" });
  }
}

export default withAppUser(handler, ["GET"]);