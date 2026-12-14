import assert from "node:assert/strict";
import test from "node:test";
import { buildSchoolScope, hasAnyRole, roleForLearner, schoolIdsFor } from "../lib/authorization-policy.js";

const memberships = [
  { school_id: "school-a", role: "teacher", grade: "3", section: "A", active: true },
  { school_id: "school-a", role: "teacher", grade: "4", section: "B", active: true },
  { school_id: "school-b", role: "school_admin", grade: null, section: null, active: true },
  { school_id: "school-a", role: "school_admin", active: false }
];

test("school scope is limited to active authorized school and class assignments", () => {
  const scope = buildSchoolScope(memberships, {
    schoolColumn: "l.school_id",
    gradeColumn: "l.grade",
    sectionColumn: "l.section",
    allowedRoles: ["teacher","school_admin"]
  });

  assert.equal(scope.sql, "((l.school_id = $1 AND l.grade = $2 AND l.section = $3) OR (l.school_id = $4 AND l.grade = $5 AND l.section = $6) OR l.school_id = $7)");
  assert.deepEqual(scope.params, ["school-a","3","A","school-a","4","B","school-b"]);
});

test("no matching membership produces a deny-by-default predicate", () => {
  const scope = buildSchoolScope([], {
    schoolColumn: "l.school_id",
    gradeColumn: "l.grade",
    sectionColumn: "l.section",
    allowedRoles: ["teacher"]
  });
  assert.equal(scope.sql, "FALSE");
  assert.deepEqual(scope.params, []);
});

test("untrusted identifier values stay in bind parameters", () => {
  const injectedValue = "school-a' OR TRUE --";
  const scope = buildSchoolScope([
    { school_id: injectedValue, role: "school_admin", active: true }
  ], {
    schoolColumn: "l.school_id",
    allowedRoles: ["school_admin"]
  });
  assert.equal(scope.sql, "(l.school_id = $1)");
  assert.deepEqual(scope.params, [injectedValue]);
});

test("application roles are read from active memberships, not accepted as arbitrary roles", () => {
  assert.equal(hasAnyRole(memberships, ["teacher"]), true);
  assert.equal(hasAnyRole(memberships, ["programme_admin"]), false);
  assert.equal(hasAnyRole([{ role: "teacher", active: false }], ["teacher"]), false);
});

test("learner authorization requires the exact teacher class or an in-school administrator role", () => {
  const learner = { school_id: "school-a", grade: "3", section: "A" };
  assert.equal(roleForLearner(memberships, learner, ["teacher"]), "teacher");
  assert.equal(roleForLearner(memberships, { ...learner, section: "B" }, ["teacher"]), null);
  assert.equal(roleForLearner(memberships, { ...learner, school_id: "school-b" }, ["teacher"]), null);
  assert.equal(roleForLearner(memberships, { ...learner, school_id: "school-b" }, ["school_admin"]), "school_admin");
});

test("school selection includes only active schools with permitted roles and class scopes", () => {
  assert.deepEqual(schoolIdsFor(memberships, ["teacher","school_admin"]), ["school-a","school-b"]);
});
