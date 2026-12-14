const ROLE_SET = new Set(["teacher","school_admin","school_auditor","curriculum_admin"]);
const SCHOOL_WIDE_ROLES = new Set(["school_admin","school_auditor"]);

function assertColumn(column) {
  if (!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/i.test(column)) {
    throw new TypeError("Authorization column must be a qualified identifier.");
  }
}

export function hasAnyRole(memberships, allowedRoles) {
  return memberships.some(membership =>
    membership.active === true &&
    ROLE_SET.has(membership.role) &&
    allowedRoles.includes(membership.role)
  );
}

export function schoolIdsFor(memberships, allowedRoles) {
  return [...new Set(memberships
    .filter(membership =>
      membership.active === true &&
      ROLE_SET.has(membership.role) &&
      allowedRoles.includes(membership.role) &&
      (membership.role !== "teacher" || (membership.grade && membership.section))
    )
    .map(membership => membership.school_id))];
}

export function roleForLearner(memberships, learner, allowedRoles) {
  const eligible = memberships.filter(membership =>
    membership.active === true &&
    ROLE_SET.has(membership.role) &&
    allowedRoles.includes(membership.role) &&
    membership.school_id === learner.school_id
  );
  const teacher = eligible.find(membership =>
    membership.role === "teacher" &&
    membership.grade === learner.grade &&
    membership.section === learner.section
  );
  if (teacher) return teacher.role;
  return eligible.find(membership => SCHOOL_WIDE_ROLES.has(membership.role))?.role || null;
}

export function buildSchoolScope(memberships, {
  schoolColumn,
  gradeColumn,
  sectionColumn,
  allowedRoles
}, firstParameter = 1) {
  assertColumn(schoolColumn);
  if (gradeColumn) assertColumn(gradeColumn);
  if (sectionColumn) assertColumn(sectionColumn);

  const clauses = [];
  const params = [];
  for (const membership of memberships) {
    if (membership.active !== true || !ROLE_SET.has(membership.role) ||
        !allowedRoles.includes(membership.role)) continue;

    if (SCHOOL_WIDE_ROLES.has(membership.role)) {
      clauses.push(`${schoolColumn} = $${firstParameter + params.length}`);
      params.push(membership.school_id);
      continue;
    }

    if (membership.role === "teacher" && gradeColumn && sectionColumn) {
      clauses.push(`(${schoolColumn} = $${firstParameter + params.length} AND ${gradeColumn} = $${firstParameter + params.length + 1} AND ${sectionColumn} = $${firstParameter + params.length + 2})`);
      params.push(membership.school_id, membership.grade, membership.section);
    }
  }

  return {
    sql: clauses.length ? `(${clauses.join(" OR ")})` : "FALSE",
    params
  };
}
