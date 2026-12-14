import { db } from "../lib/db.js";
import { withAppUser } from "../lib/http.js";
import { getMemberships } from "../lib/authorization.js";
import { buildSchoolScope, roleForLearner } from "../lib/authorization-policy.js";
import { cleanText } from "../lib/domain.js";

const ALLOWED = new Set(["approved","assigned","in_progress","completed","adapted","rejected"]);

async function handler(req, res) {
  try {
    const memberships = await getMemberships(req.user);
    if (req.method === "GET") {
      const scope = buildSchoolScope(memberships, {
        schoolColumn: "l.school_id",
        gradeColumn: "l.grade",
        sectionColumn: "l.section",
        allowedRoles: ["teacher","school_admin"]
      });
      if (!scope.params.length) return res.status(403).json({ error: "role_not_authorized" });
      const { rows } = await db.query(
        `SELECT i.*, l.learner_code, l.display_label, l.grade, l.section, a.language,
                c.title AS content_title, c.version AS content_version, c.approval_status AS content_status
         FROM interventions i
         JOIN learners l ON l.id = i.learner_id
         LEFT JOIN assessments a ON a.id = i.assessment_id
         LEFT JOIN content_items c ON c.id = i.content_item_id
         WHERE ${scope.sql}
         ORDER BY i.updated_at DESC LIMIT 150`,
        scope.params
      );
      return res.json({ interventions: rows });
    }

    if (req.method === "POST") {
      const assessmentId = cleanText(req.body?.assessment_id,80);
      if (!assessmentId) return res.status(400).json({ error: "assessment_id_required" });
      const scope = buildSchoolScope(memberships, {
        schoolColumn: "l.school_id",
        gradeColumn: "l.grade",
        sectionColumn: "l.section",
        allowedRoles: ["teacher"]
      }, 2);
      if (!scope.params.length) return res.status(404).json({ error: "assessment_not_found" });

      const { rows } = await db.query(
        `SELECT a.id AS assessment_id, a.learner_id, a.language, a.assessment_status,
                d.id AS decision_id, d.decision_code, d.summary, d.target_skill,
                d.rationale, d.confidence, l.grade, l.section, l.school_id
         FROM assessments a
         JOIN decisions d ON d.assessment_id = a.id
         JOIN learners l ON l.id = a.learner_id
         WHERE a.id = $1 AND ${scope.sql} LIMIT 1`,
        [assessmentId,...scope.params]
      );
      const source = rows[0];
      if (!source) return res.status(404).json({ error: "assessment_not_found" });
      if (source.decision_code !== "recommend_practice") {
        return res.status(409).json({ error: "practice_not_recommended", message: "This assessment requires review or no immediate practice. Follow the decision shown." });
      }

      const { rows: contentRows } = await db.query(
        `SELECT id, title, duration_minutes, description
         FROM content_items
         WHERE language = $1 AND skill_code = $2 AND approval_status = 'approved'
           AND grade_from <= $3::int AND grade_to >= $3::int
         ORDER BY version DESC LIMIT 1`,
        [source.language,source.target_skill,source.grade]
      );
      const content = contentRows[0];
      if (!content) return res.status(422).json({ error: "no_approved_content", message: "No approved resource is mapped to this skill and grade. Refer to the academic content reviewer." });

      const actorRole = roleForLearner(memberships, source, ["teacher"]);
      if (!actorRole) return res.status(404).json({ error: "assessment_not_found" });
      const id = crypto.randomUUID();
      const title = cleanText(content.title,160);
      const duration = Number(content.duration_minutes) || 8;
      const note = cleanText(req.body?.teacher_note,500);
      await db.transaction([
        {
          sql: `INSERT INTO interventions
            (id, learner_id, assessment_id, decision_id, content_item_id, target_skill, title, rationale,
             duration_minutes, assigned_to, status, due_date, teacher_note)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'proposed',CURRENT_DATE + 2,$11)`,
          params: [id,source.learner_id,source.assessment_id,source.decision_id,content.id,
            source.target_skill,title,source.summary,duration,"Class teacher",note || null]
        },
        {
          sql: `INSERT INTO audit_events
            (id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail)
            VALUES ($1,$2,$3,$4,'intervention.proposed','intervention',$5,$6::jsonb)`,
          params: [crypto.randomUUID(),actorRole,req.user.id,source.school_id,id,
            JSON.stringify({assessment_id:assessmentId,content_id:content.id})]
        }
      ]);
      return res.status(201).json({ id, title, status: "proposed", content, message: "Teacher review required before assignment." });
    }

    const id = cleanText(req.body?.id,80);
    const nextStatus = cleanText(req.body?.status,30);
    if (!id || !ALLOWED.has(nextStatus)) return res.status(400).json({ error: "invalid_transition" });
    const lookupScope = buildSchoolScope(memberships, {
      schoolColumn: "l.school_id",
      gradeColumn: "l.grade",
      sectionColumn: "l.section",
      allowedRoles: ["teacher"]
    }, 2);
    if (!lookupScope.params.length) return res.status(404).json({ error: "intervention_not_found" });
    const { rows } = await db.query(
      `SELECT i.id, i.status, l.school_id, l.grade, l.section
       FROM interventions i
       JOIN learners l ON l.id = i.learner_id
       WHERE i.id = $1 AND ${lookupScope.sql} LIMIT 1`,
      [id,...lookupScope.params]
    );
    const current = rows[0];
    if (!current) return res.status(404).json({ error: "intervention_not_found" });

    const transitions = {
      proposed: ["approved","assigned","rejected"],
      approved: ["assigned","adapted","rejected"],
      assigned: ["in_progress","completed","adapted","rejected"],
      in_progress: ["completed","adapted","assigned"],
      completed: [],
      adapted: ["assigned","in_progress","completed"],
      rejected: []
    };
    if (!(transitions[current.status] || []).includes(nextStatus)) {
      return res.status(409).json({ error: "invalid_transition", message: `Cannot move from ${current.status} to ${nextStatus}.` });
    }

    const actorRole = roleForLearner(memberships, current, ["teacher"]);
    if (!actorRole) return res.status(404).json({ error: "intervention_not_found" });
    const note = cleanText(req.body?.note,500);
    const reviewState = nextStatus === "rejected" ? "rejected" :
      ["approved","assigned","in_progress","completed","adapted"].includes(nextStatus) ? "accepted" : "pending";
    const scope = buildSchoolScope(memberships, {
      schoolColumn: "l.school_id",
      gradeColumn: "l.grade",
      sectionColumn: "l.section",
      allowedRoles: ["teacher"]
    }, 9);
    const { rows: updated } = await db.query(
      `WITH changed AS (
         UPDATE interventions i
         SET status = $1,
             teacher_note = COALESCE($2,i.teacher_note),
             completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE i.completed_at END,
             updated_at = NOW()
         FROM learners l
         WHERE i.id = $3 AND i.status = $4 AND l.id = i.learner_id AND ${scope.sql}
         RETURNING i.id,i.decision_id,i.learner_id,i.status
       ), decision_update AS (
         UPDATE decisions d
         SET review_state = $5, reviewed_by = $6, reviewed_at = NOW()
         FROM changed c
         WHERE d.id = c.decision_id
         RETURNING d.id
       ), audit_write AS (
         INSERT INTO audit_events
           (id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail)
         SELECT $7,$8,$6,l.school_id,'intervention.status_changed','intervention',c.id,
                jsonb_build_object('from',$4,'to',$1,'note',$2)
         FROM changed c JOIN learners l ON l.id = c.learner_id
         RETURNING id
       )
       SELECT id,status FROM changed`,
      [nextStatus,note || null,id,current.status,reviewState,req.user.id,crypto.randomUUID(),actorRole,...scope.params]
    );
    if (!updated.length) return res.status(409).json({ error: "invalid_transition" });
    return res.json({ id, status: nextStatus, message: "Teacher action recorded." });
  } catch {
    console.error("intervention_failed");
    return res.status(500).json({ error: "intervention_failed", message: "The intervention change could not be saved." });
  }
}

export default withAppUser(handler, ["GET","POST","PUT"]);
