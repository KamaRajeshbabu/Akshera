import { db } from "hatchable";

export const access = "public";
export const methods = ["GET"];

export default async function (req, res) {
  try {
    const language = ["te","en"].includes(String(req.query?.language || "")) ? String(req.query.language) : null;
    const status = ["draft","review","approved","retired"].includes(String(req.query?.status || "")) ? String(req.query.status) : null;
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
  } catch (error) {
    console.error("content_registry_failed",error?.message || "unknown");
    return res.status(500).json({ error: "content_registry_unavailable" });
  }
}