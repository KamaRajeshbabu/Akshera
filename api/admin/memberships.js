import { db } from "../../lib/db.js";
import { withPlatformOperator } from "../../lib/http.js";
import { cleanText } from "../../lib/domain.js";

const ROLES = new Set(["teacher","school_admin","school_auditor","curriculum_admin"]);

async function handler(req, res) {
  try {
    if (req.method === "DELETE") {
      const membershipId = cleanText(req.body?.id,80);
      if (!membershipId) return res.status(400).json({ error: "membership_id_required" });
      const { rows } = await db.query(
        `WITH revoked AS (
           UPDATE school_memberships
           SET active = FALSE
           WHERE id = $1 AND active = TRUE
           RETURNING id,school_id,user_id,user_email,role
         ), audit_write AS (
           INSERT INTO audit_events
             (id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail)
           SELECT $3,'platform_operator',$2,school_id,'membership.revoked','school_membership',id,
                  jsonb_build_object('user_id',user_id,'user_email',user_email,'role',role)
           FROM revoked
           RETURNING id
         )
         SELECT id FROM revoked`,
        [membershipId,req.user.id,crypto.randomUUID()]
      );
      if (!rows.length) return res.status(404).json({ error: "membership_not_found" });
      return res.json({ id: membershipId, revoked: true });
    }

    const email = cleanText(req.body?.user_email,254).toLowerCase();
    const userId = cleanText(req.body?.user_id,36);
    const schoolId = cleanText(req.body?.school_id,80);
    const role = cleanText(req.body?.role,40);
    const classes = Array.isArray(req.body?.classes) ? req.body.classes : [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) ||
        !userId || !schoolId || !ROLES.has(role) ||
        (role === "teacher" && classes.length === 0) ||
        (role !== "teacher" && classes.length > 0) ||
        classes.length > 100) {
      return res.status(400).json({ error: "invalid_membership" });
    }

    const normalizedClasses = classes.map(item => ({
      grade: cleanText(item?.grade,20),
      section: cleanText(item?.section,20)
    }));
    if (normalizedClasses.some(item => !item.grade || !item.section) ||
        new Set(normalizedClasses.map(item => `${item.grade}\u0000${item.section}`)).size !== normalizedClasses.length) {
      return res.status(400).json({ error: "invalid_class_assignments" });
    }

    const school = await db.query("SELECT id FROM schools WHERE id = $1", [schoolId]);
    if (!school.rows.length) return res.status(404).json({ error: "school_not_found" });

    const membershipId = crypto.randomUUID();
    const statements = [{
      sql: `INSERT INTO school_memberships (id,user_id,user_email,school_id,role,created_by)
            VALUES ($1,$2,$3,$4,$5,$6)`,
      params: [membershipId,userId,email,schoolId,role,req.user.id]
    }];
    for (const assignment of normalizedClasses) {
      statements.push({
        sql: `INSERT INTO teacher_class_assignments (id,membership_id,grade,section)
              VALUES ($1,$2,$3,$4)`,
        params: [crypto.randomUUID(),membershipId,assignment.grade,assignment.section]
      });
    }
    statements.push({
      sql: `INSERT INTO audit_events
              (id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail)
            VALUES ($1,'platform_operator',$2,$3,'membership.created','school_membership',$4,$5::jsonb)`,
      params: [crypto.randomUUID(),req.user.id,schoolId,membershipId,JSON.stringify({user_id:userId,user_email:email,role})]
    });

    await db.transaction(statements);
    return res.status(201).json({ id: membershipId, school_id: schoolId, role });
  } catch {
    console.error("membership_create_failed");
    return res.status(500).json({ error: "membership_create_failed" });
  }
}

export default withPlatformOperator(handler, ["POST","DELETE"]);
