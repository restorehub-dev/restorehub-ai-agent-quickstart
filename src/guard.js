// Safe wrapper around the Restore Hub v1 API for agents.
// GETs run freely; any write needs confirm(); destructive ops (AGENTS.md "confirm before destructive ops") need confirm() with a warning.

export const DESTRUCTIVE_SCOPES = ["servers:delete", "backups:restore", "members:pull", "templates:apply", "bots:delete", "marketplace:payout", "account:delete"];

const DESTRUCTIVE_ROUTES = [
  ["DELETE", /^\/servers\/[^/]+$/, "servers:delete"],
  ["POST", /^\/servers\/[^/]+\/backups\/[^/]+\/restore$/, "backups:restore"],
  ["POST", /^\/servers\/[^/]+\/(members\/)?pull$/, "members:pull"],
  ["POST", /^\/servers\/[^/]+\/members\/[^/]+\/pull$/, "members:pull"],
  ["POST", /^\/servers\/[^/]+\/apply-template$/, "templates:apply"],
  ["DELETE", /^\/bots\/[^/]+$/, "bots:delete"],
  ["POST", /^\/marketplace\/.*payout/, "marketplace:payout"],
  ["DELETE", /^\/account$/, "account:delete"],
  ["POST", /^\/account\/transfer$/, "account:delete"],
];

export function destructiveScope(method, path) {
  const p = path.split("?")[0].replace(/\/+$/, "");
  return DESTRUCTIVE_ROUTES.find(([m, re]) => m === method && re.test(p))?.[2] ?? null;
}

export function createClient({ apiKey, baseUrl = "https://api.restorehub.net/api/v1", confirm = async () => false, fetch = globalThis.fetch }) {
  const call = (method, path, body) =>
    fetch(baseUrl + path, {
      method,
      headers: { authorization: `Bearer ${apiKey}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

  return {
    // GET /api-keys/me needs no scope: lists the key's scopes, plan and writesAllowed.
    async keyInfo() {
      const me = await call("GET", "/api-keys/me");
      const scopes = me.body?.data?.scopes ?? me.body?.scopes ?? [];
      return { ...me, scopes, risky: scopes.filter((s) => s === "*" || DESTRUCTIVE_SCOPES.includes(s)) };
    },
    async request(method, path, body) {
      method = method.toUpperCase();
      if (!path.startsWith("/") || path.includes("..")) return { status: 0, body: { error: "path must be relative to /api/v1" } };
      if (method !== "GET") {
        const scope = destructiveScope(method, path);
        const ok = await confirm({ method, path, body, destructive: scope });
        if (!ok) return { status: 0, body: { error: `refused: ${method} ${path} needs explicit user confirmation${scope ? ` (destructive scope ${scope})` : ""}` } };
      }
      return call(method, path, body);
    },
  };
}
