import { db } from "./db.js";

export async function getMemberships(user) {
  const userId = String(user?.id || "").trim();
  if (!userId) return [];

  const { rows } = await db.query(
    `SELECT m.school_id, m.role, m.active, c.grade, c.section
     FROM school_memberships m
     LEFT JOIN teacher_class_assignments c ON c.membership_id = m.id
     WHERE m.user_id = $1 AND m.active = TRUE`,
    [userId]
  );
  return rows.map(row => ({ ...row, active: true }));
}
