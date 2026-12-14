const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
export const LEARNER_SESSION_TTL_SECONDS = 15 * 60;

export function createLearnerSessionToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2,"0")).join("");
}

export function readBearerToken(header) {
  const match = /^Bearer ([a-f0-9]{64})$/i.exec(String(header || ""));
  return match ? match[1].toLowerCase() : null;
}

export async function hashLearnerSessionToken(token) {
  if (!TOKEN_PATTERN.test(String(token || ""))) return null;
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,"0")).join("");
}

export function isLearnerSessionActive(session, now = Date.now()) {
  return Boolean(session && !session.revoked_at && !session.used_at &&
    Date.parse(session.expires_at) > now);
}
