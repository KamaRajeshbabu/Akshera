import assert from "node:assert/strict";
import test from "node:test";
import {
  createLearnerSessionToken,
  hashLearnerSessionToken,
  isLearnerSessionActive,
  readBearerToken
} from "../lib/learner-session.js";

test("learner session token is a high-entropy opaque bearer credential", () => {
  const first = createLearnerSessionToken();
  const second = createLearnerSessionToken();
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
  assert.equal(readBearerToken(`Bearer ${first}`), first);
  assert.equal(readBearerToken(first), null);
  assert.equal(readBearerToken(`Bearer ${first} extra`), null);
});

test("session token storage uses a stable SHA-256 digest and rejects malformed tokens", async () => {
  const token = "a".repeat(64);
  const digest = await hashLearnerSessionToken(token);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(await hashLearnerSessionToken(token), digest);
  assert.equal(await hashLearnerSessionToken("not-a-token"), null);
});

test("expired, revoked, or consumed learner sessions are inactive", () => {
  const now = Date.parse("2026-12-14T10:00:00Z");
  assert.equal(isLearnerSessionActive({ expires_at: "2026-12-14T10:01:00Z" }, now), true);
  assert.equal(isLearnerSessionActive({ expires_at: "2026-12-14T09:59:00Z" }, now), false);
  assert.equal(isLearnerSessionActive({ expires_at: "2026-12-14T10:01:00Z", revoked_at: now }, now), false);
  assert.equal(isLearnerSessionActive({ expires_at: "2026-12-14T10:01:00Z", used_at: now }, now), false);
});
