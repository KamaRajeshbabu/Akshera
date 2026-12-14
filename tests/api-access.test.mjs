import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { withAppUser, withMethods } from "../lib/http.js";

const apiDirectory = fileURLToPath(new URL("../api/", import.meta.url));

async function routeFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return entry.isFile() && entry.name.endsWith(".js") ? [path] : [];
  }));
  return nested.flat();
}

test("API routes use the Vercel/Supabase identity boundary", async () => {
  const files = await routeFiles(apiDirectory);
  assert.ok(files.length > 0, "expected API routes to be present");

  const declarations = await Promise.all(files.map(async path => ({
    path,
    relativePath: path.slice(apiDirectory.length),
    source: await readFile(path, "utf8")
  })));

  for (const { path, relativePath, source } of declarations) {
    if (relativePath === "config.js") continue;
    const expected = relativePath === "admin/memberships.js" ? "withPlatformOperator" :
      relativePath === "learner-session/assessment.js" ? "withMethods" : "withAppUser";
    assert.match(source, new RegExp(`export default ${expected}\\(`), `${path} must use ${expected}`);
    assert.doesNotMatch(source, /from ["']hatchable["']|export const access/, `${path} must not depend on Hatchable`);
  }
});

test("API functions load as native Node modules without Hatchable", async () => {
  const files = await routeFiles(apiDirectory);
  for (const path of files) {
    await import(pathToFileURL(path));
  }
});

test("app-user routes reject missing bearer tokens and unsupported methods", async () => {
  const response = {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
  const handler = withAppUser(async () => assert.fail("unauthenticated handler must not run"), ["GET"]);
  await handler({ method: "GET", headers: {} }, response);
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.body, { error: "authentication_required" });

  const methodResponse = { ...response, headers: {}, body: undefined };
  await withMethods(async () => assert.fail("unsupported handler must not run"), ["GET"])(
    { method: "DELETE" },
    methodResponse
  );
  assert.equal(methodResponse.statusCode, 405);
  assert.equal(methodResponse.headers.Allow, "GET");
});

test("workflow audit events attribute staff actors to the authenticated app user", async () => {
  const files = ["assessments.js", "interventions.js", "practice.js"];
  const sources = await Promise.all(files.map(async name => (
    readFile(join(apiDirectory, name), "utf8")
  )));

  for (const [index, source] of sources.entries()) {
    assert.match(source, /actor_user_id[\s\S]*req\.user\.id|req\.user\.id[\s\S]*actor_user_id/, `${files[index]} must use the authenticated user ID`);
    assert.doesNotMatch(source, /demo[_ ]teacher/i, `${files[index]} must not use a synthetic actor`);
    assert.doesNotMatch(source, /actor_user_id\s*:\s*req\.body/i, `${files[index]} must not accept a client-supplied actor`);
  }
});

test("staff memberships are bound to stable app-user IDs, not mutable email addresses", async () => {
  const authorizationSource = await readFile(new URL("../lib/authorization.js", import.meta.url), "utf8");
  const membershipRoute = await readFile(join(apiDirectory, "admin", "memberships.js"), "utf8");
  const migration = await readFile(new URL("../migrations/002_authorization.sql", import.meta.url), "utf8");

  assert.match(authorizationSource, /user\?\.id/);
  assert.match(authorizationSource, /WHERE m\.user_id = \$1/);
  assert.doesNotMatch(authorizationSource, /m\.user_email/);
  assert.match(membershipRoute, /req\.body\?\.user_id/);
  assert.match(membershipRoute, /INSERT INTO school_memberships \(id,user_id,user_email/);
  assert.match(migration, /user_id UUID NOT NULL REFERENCES auth\.users\(id\)/);
  assert.match(migration, /ON school_memberships \(user_id, school_id, role\)/);
});

test("public auth configuration exposes only Supabase's public client key", async () => {
  const { default: handler } = await import("../api/config.js");
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_ANON_KEY;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  process.env.SUPABASE_URL = "https://staging-project.supabase.co";
  process.env.SUPABASE_ANON_KEY = "public-anon-key";
  process.env.DATABASE_URL = "postgres://private-user:private-password@db.example.org/app?sslmode=require";
  try {
    const response = {
      statusCode: 200,
      headers: {},
      setHeader(name, value) { this.headers[name] = value; return this; },
      status(code) { this.statusCode = code; return this; },
      json(value) { this.body = value; return this; }
    };
    handler({ method: "GET" }, response);
    assert.deepEqual(response.body, {
      supabaseUrl: "https://staging-project.supabase.co",
      supabaseAnonKey: "public-anon-key"
    });
    assert.equal(response.headers["Cache-Control"], "no-store");
    const wrongMethod = { ...response, headers: {}, body: undefined };
    handler({ method: "POST" }, wrongMethod);
    assert.equal(wrongMethod.statusCode, 405);
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalKey;
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  }
});

test("runtime role cannot update or delete audit rows", async () => {
  const privileges = await readFile(new URL("../migrations/004_runtime_privileges.sql", import.meta.url), "utf8");
  assert.match(privileges, /GRANT SELECT ON schools[\s\S]*audit_events/);
  assert.match(privileges, /GRANT INSERT ON assessments,[\s\S]*audit_events/);
  assert.doesNotMatch(privileges, /GRANT (?:UPDATE|DELETE)[^;]*audit_events/i);
});

test("the public learner endpoint is constrained to a server-issued one-use bearer session", async () => {
  const source = await readFile(join(apiDirectory, "learner-session", "assessment.js"), "utf8");
  assert.match(source, /readBearerToken\(req\.headers\?\.authorization\)/);
  assert.match(source, /hashLearnerSessionToken\(token\)/);
  assert.match(source, /isLearnerSessionActive\(session\)/);
  assert.match(source, /used_at IS NULL/);
  assert.doesNotMatch(source, /req\.body/);
});
