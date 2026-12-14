import { db } from "../lib/db.js";
import { withAppUser } from "../lib/http.js";
import { getMemberships } from "../lib/authorization.js";
import { buildSchoolScope } from "../lib/authorization-policy.js";
import { LEARNER_SESSION_TTL_SECONDS, createLearnerSessionToken, hashLearnerSessionToken } from "../lib/learner-session.js";
import { cleanText, scenarioCatalog } from "../lib/domain.js";

async function handler(req, res) {
  try {
    const memberships = await getMemberships(req.user);
    const scope = buildSchoolScope(memberships, {
      schoolColumn: "l.school_id",
      gradeColumn: "l.grade",
      sectionColumn: "l.section",
      allowedRoles: ["teacher"]
    }, 8);
    if (!scope.params.length) return res.status(403).json({ error: "role_not_authorized" });

    if (req.method === "POST") {
      const learnerId = cleanText(req.body?.learner_id,80);
      const language = cleanText(req.body?.language,2);
      const scenario = cleanText(req.body?.scenario,40);
      const supportedScenario = scenarioCatalog.find(item => item.key === scenario);
      if (!learnerId || !["te","en"].includes(language) || !supportedScenario ||
          !["both",language].includes(supportedScenario.availableLanguage)) {
        return res.status(400).json({ error: "invalid_learner_session" });
      }

      const sessionId = crypto.randomUUID();
      const token = createLearnerSessionToken();
      const tokenHash = await hashLearnerSessionToken(token);
      const { rows } = await db.query(
        `WITH created AS (
           INSERT INTO learner_sessions
             (id,learner_id,school_id,token_hash,created_by_user_id,language,scenario_key,expires_at)
           SELECT $1,l.id,l.school_id,$3,$4,$5,$6,NOW() + INTERVAL '15 minutes'
           FROM learners l
           WHERE l.id = $2 AND l.active = TRUE AND ${scope.sql}
           RETURNING id,learner_id,school_id,expires_at
         ), audit_write AS (
           INSERT INTO audit_events
             (id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail)
           SELECT $7,'teacher',$4,school_id,'learner_session.issued','learner_session',id,
                  jsonb_build_object('learner_id',learner_id,'language',$5,'scenario',$6)
           FROM created
           RETURNING id
         )
         SELECT id,expires_at FROM created`,
        [sessionId,learnerId,tokenHash,req.user.id,language,scenario,crypto.randomUUID(),...scope.params]
      );
      if (!rows.length) return res.status(404).json({ error: "learner_not_found" });
      return res.status(201).json({
        id: rows[0].id,
        token,
        expires_at: rows[0].expires_at,
        expires_in_seconds: LEARNER_SESSION_TTL_SECONDS
      });
    }

    const sessionId = cleanText(req.body?.id,80);
    if (!sessionId) return res.status(400).json({ error: "session_id_required" });
    const revokeScope = buildSchoolScope(memberships, {
      schoolColumn: "l.school_id",
      gradeColumn: "l.grade",
      sectionColumn: "l.section",
      allowedRoles: ["teacher"]
    }, 4);
    const { rows } = await db.query(
      `WITH revoked AS (
         UPDATE learner_sessions s
         SET revoked_at = NOW()
         FROM learners l
         WHERE s.id = $1 AND s.learner_id = l.id AND s.revoked_at IS NULL AND ${revokeScope.sql}
         RETURNING s.id,s.school_id,s.learner_id
       ), audit_write AS (
         INSERT INTO audit_events
           (id,actor_role,actor_user_id,school_id,action,entity_type,entity_id,detail)
         SELECT $3,'teacher',$2,school_id,'learner_session.revoked','learner_session',id,
                jsonb_build_object('learner_id',learner_id)
         FROM revoked
         RETURNING id
       )
       SELECT id FROM revoked`,
      [sessionId,req.user.id,crypto.randomUUID(),...revokeScope.params]
    );
    if (!rows.length) return res.status(404).json({ error: "learner_session_not_found" });
    return res.json({ id: sessionId, revoked: true });
  } catch {
    console.error("learner_session_failed");
    return res.status(500).json({ error: "learner_session_failed" });
  }
}

export default withAppUser(handler, ["POST","DELETE"]);
