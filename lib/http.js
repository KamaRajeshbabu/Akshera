import { createClient } from "@supabase/supabase-js";
import { db } from "./db.js";

let authClient;

function getAuthClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase authentication is not configured.");
  authClient ??= createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false
    }
  });
  return authClient;
}

function allowMethods(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader("Allow", methods.join(", "));
  res.status(405).json({ error: "method_not_allowed" });
  return false;
}

export function withMethods(handler, methods) {
  return async (req, res) => {
    if (!allowMethods(req, res, methods)) return;
    return handler(req, res);
  };
}

export function withAppUser(handler, methods) {
  return withMethods(async (req, res) => {
    const authorization = req.headers?.authorization || "";
    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
    if (!match) return res.status(401).json({ error: "authentication_required" });

    try {
      const { data, error } = await getAuthClient().auth.getUser(match[1]);
      if (error) {
        if (typeof error.status === "number" && error.status < 500) {
          return res.status(401).json({ error: "invalid_session" });
        }
        console.error("supabase_auth_unavailable");
        return res.status(503).json({ error: "authentication_unavailable" });
      }
      if (!data.user) return res.status(401).json({ error: "invalid_session" });
      req.user = data.user;
    } catch {
      console.error("supabase_auth_unavailable");
      return res.status(503).json({ error: "authentication_unavailable" });
    }
    return handler(req, res);
  }, methods);
}

export function withPlatformOperator(handler, methods) {
  return withAppUser(async (req, res) => {
    try {
      const { rows } = await db.query(
        "SELECT 1 FROM platform_operators WHERE user_id = $1 AND active = TRUE",
        [req.user.id]
      );
      if (!rows.length) return res.status(403).json({ error: "operator_required" });
    } catch {
      console.error("operator_authorization_unavailable");
      return res.status(503).json({ error: "authorization_unavailable" });
    }
    return handler(req, res);
  }, methods);
}
