import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const source = await readFile(new URL("../public/js/core.js", import.meta.url), "utf8");

function createClient(fetch, assigned = [], auth = { getAccessToken: async () => null }) {
  const window = {
    AKAuth: auth,
    location: {
      href: "https://akshara.example/",
      assign: value => assigned.push(value)
    }
  };
  vm.runInNewContext(source, { window, fetch, URL });
  return { request: window.AKCore.request, assigned };
}

test("API client does not treat an HTML response as a successful empty payload", async () => {
  const client = createClient(async () => ({
    status: 200,
    ok: true,
    redirected: false,
    url: "https://akshara.example/api/bootstrap",
    headers: { get: () => "text/html" }
  }));
  await assert.rejects(client.request("/bootstrap"), /unexpected API response/i);
});

test("API client sends unauthenticated users to the Supabase sign-in page", async () => {
  const client = createClient(async () => ({
    status: 200,
    ok: true,
    redirected: true,
    url: "https://akshara.example/signin?return=%2Fapi%2Fbootstrap",
    headers: { get: () => "text/html" }
  }));
  await assert.rejects(client.request("/bootstrap"), /sign in/i);
  assert.deepEqual(client.assigned, ["/signin"]);
});

test("API client sends a Supabase bearer token with authenticated requests", async () => {
  let requestOptions;
  const client = createClient(async (_url, options) => {
    requestOptions = options;
    return {
      status: 200,
      ok: true,
      redirected: false,
      url: "https://akshara.example/api/bootstrap",
      headers: { get: () => "application/json" },
      json: async () => ({ learners: [] })
    };
  }, [], { getAccessToken: async () => "staging-access-token" });
  await client.request("/bootstrap");
  assert.equal(requestOptions.headers.Authorization, "Bearer staging-access-token");
});

test("API client returns valid JSON and surfaces API errors", async () => {
  const ok = createClient(async () => ({
    status: 200,
    ok: true,
    redirected: false,
    url: "https://akshara.example/api/bootstrap",
    headers: { get: () => "application/json" },
    json: async () => ({ learners: [] })
  }));
  assert.deepEqual(await ok.request("/bootstrap"), { learners: [] });

  const failed = createClient(async () => ({
    status: 403,
    ok: false,
    redirected: false,
    url: "https://akshara.example/api/bootstrap",
    headers: { get: () => "application/json" },
    json: async () => ({ error: "role_not_authorized" })
  }));
  await assert.rejects(failed.request("/bootstrap"), /role_not_authorized/);

  const genericFailure = createClient(async () => ({
    status: 500,
    ok: false,
    redirected: false,
    url: "https://akshara.example/api/bootstrap",
    headers: { get: () => "application/json" },
    json: async () => ({})
  }));
  await assert.rejects(genericFailure.request("/bootstrap"), /Request to \/bootstrap failed \(500\)/);
});
