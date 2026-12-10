import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient, destructiveScope } from "../src/guard.js";

function fakeFetch(json = {}) {
  const calls = [];
  const fn = async (url, init) => { calls.push([init.method, url]); return { status: 200, json: async () => json }; };
  return Object.assign(fn, { calls });
}

test("classifies destructive routes", () => {
  assert.equal(destructiveScope("DELETE", "/servers/abc"), "servers:delete");
  assert.equal(destructiveScope("POST", "/servers/abc/backups/b1/restore"), "backups:restore");
  assert.equal(destructiveScope("POST", "/servers/abc/pull"), "members:pull");
  assert.equal(destructiveScope("POST", "/servers/abc/apply-template"), "templates:apply");
  assert.equal(destructiveScope("DELETE", "/account"), "account:delete");
  assert.equal(destructiveScope("POST", "/servers/abc/backups"), null);
  assert.equal(destructiveScope("GET", "/servers/abc"), null);
});

test("GET passes without confirmation", async () => {
  const fetch = fakeFetch({ items: [] });
  const rh = createClient({ apiKey: "rh_test", fetch, confirm: async () => assert.fail("no confirm for GET") });
  assert.equal((await rh.request("get", "/servers")).status, 200);
  assert.deepEqual(fetch.calls, [["GET", "https://api.restorehub.net/api/v1/servers"]]);
});

test("writes and destructive ops are refused without confirmation", async () => {
  const fetch = fakeFetch();
  const seen = [];
  const rh = createClient({ apiKey: "rh_test", fetch, confirm: async (x) => (seen.push(x.destructive), false) });
  const r = await rh.request("POST", "/servers/abc/backups/b1/restore");
  assert.equal(r.status, 0);
  assert.match(r.body.error, /backups:restore/);
  await rh.request("PUT", "/servers/abc/security", { vpnBlockEnabled: true });
  assert.deepEqual(seen, ["backups:restore", null]);
  assert.equal(fetch.calls.length, 0);
});

test("confirmed write goes through; bad paths rejected", async () => {
  const fetch = fakeFetch();
  const rh = createClient({ apiKey: "rh_test", fetch, confirm: async () => true });
  assert.equal((await rh.request("POST", "/servers/abc/backups", { name: "x" })).status, 200);
  assert.equal((await rh.request("GET", "https://evil.example/x")).status, 0);
  assert.equal((await rh.request("GET", "/../admin")).status, 0);
  assert.equal(fetch.calls.length, 1);
});

test("keyInfo flags risky scopes", async () => {
  const rh = createClient({ apiKey: "rh_test", fetch: fakeFetch({ data: { scopes: ["servers:read", "members:pull", "*"] } }) });
  assert.deepEqual((await rh.keyInfo()).risky, ["members:pull", "*"]);
});
