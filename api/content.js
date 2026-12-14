import { db } from "../lib/db.js";
import { withAppUser } from "../lib/http.js";
import { getMemberships } from "../lib/authorization.js";
import { hasAnyRole } from "../lib/authorization-policy.js";

async function handler(req, res) {
  try {
    const memberships = await getMemberships(req.user);
    const canManageContent = hasAnyRole(memberships, ["curriculum_admin"]);
    const canReadPublishedContent = hasAnyRole(memberships, ["teacher","school_admin"]);
    if (!canManageContent && !canReadPublishedContent) {
      return res.status(403).json({ error: "role_not_authorized" });
    }

    const language = ["te","en"].includes(String(req.query?.language || "")) ? String(req.query.language) : null;
    const requestedStatus = ["draft","review","approved","retired"].includes(String(req.query?.status || "")) ? String(req.query.status) : null;
    if (!canManageContent && requestedStatus && requestedStatus !== "approved") {
      return res.status(403).json({ error: "role_not_authorized" });
    }
    const status = canManageContent ? requestedStatus : "approved";
    const { rows } = await db.query(
      `SELECT id,title,language,skill_code,skill_label,grade_from,grade_to,duration_minutes,
              resource_type,approval_status,version,description,source_label,created_at
       FROM content_items
       WHERE ($1::text IS NULL OR language = $1)
         AND ($2::text IS NULL OR approval_status = $2)
       ORDER BY approval_status,language,skill_label`,
      [language,status]
    );
    return res.json({ items: rows, total: rows.length });
  } catch {
    console.error("content_registry_failed");
    return res.status(500).json({ error: "content_registry_unavailable" });
  }
}

export default withAppUser(handler, ["GET"]);