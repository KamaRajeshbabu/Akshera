import { createClient } from "@supabase/supabase-js";

window.AKAuth = {
  ready: (async () => {
    const response = await fetch("/api/config", { cache: "no-store" });
    if (!response.ok) throw new Error("AKSHARA authentication is not configured.");
    const config = await response.json();
    return createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        storage: window.localStorage
      }
    });
  })(),
  getSession: async () => {
    const client = await window.AKAuth.ready;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session;
  },
  getAccessToken: async () => (await window.AKAuth.getSession())?.access_token || null,
  signInWithEmail: async email => {
    const client = await window.AKAuth.ready;
    return client.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/signin`
      }
    });
  },
  signOut: async () => {
    const client = await window.AKAuth.ready;
    return client.auth.signOut();
  }
};
