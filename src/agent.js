// Minimal Claude tool loop over the guarded Restore Hub client. Usage: npm start -- "list my servers and their latest backup"
import Anthropic from "@anthropic-ai/sdk";
import readline from "node:readline/promises";
import { createClient } from "./guard.js";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const rh = createClient({
  apiKey: process.env.RESTOREHUB_API_KEY,
  baseUrl: process.env.RESTOREHUB_API_URL,
  confirm: async ({ method, path, body, destructive }) =>
    (await rl.question(`${destructive ? `DESTRUCTIVE (${destructive}) ` : ""}${method} ${path} ${body ? JSON.stringify(body) : ""}\nType "yes" to allow: `)) === "yes",
});

const me = await rh.keyInfo();
if (me.status !== 200) throw new Error(`API key check failed: ${me.status} ${JSON.stringify(me.body)}`);
if (me.risky.length) console.warn(`Warning: this key has ${me.risky.join(", ")}. Use a read-only key for agents.`);

const client = new Anthropic();
const tools = [{
  name: "restorehub_request",
  description: "Call the Restore Hub REST API v1 (https://api.restorehub.net/api/v1). Paths are relative, e.g. /servers. GET is always allowed; writes ask the human first. On 403 report details.requiredScope to the user, don't work around it.",
  input_schema: {
    type: "object",
    properties: { method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"] }, path: { type: "string" }, body: { type: "object" } },
    required: ["method", "path"],
  },
}];
const messages = [{ role: "user", content: process.argv.slice(2).join(" ") || "Summarize my Restore Hub servers." }];

for (let i = 0; i < 20; i++) {
  const res = await client.messages.create({ model: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5", max_tokens: 2048, tools, messages,
    system: `You manage Restore Hub for the user. Key scopes: ${me.scopes.join(" ")}. Prefer read-only calls.` });
  messages.push({ role: "assistant", content: res.content });
  if (res.stop_reason !== "tool_use") { console.log(res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n")); break; }
  const results = [];
  for (const b of res.content.filter((b) => b.type === "tool_use")) {
    const out = await rh.request(b.input.method, b.input.path, b.input.body);
    results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out).slice(0, 20000) });
  }
  messages.push({ role: "user", content: results });
}
rl.close();
