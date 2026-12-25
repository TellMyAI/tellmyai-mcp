import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttp, type Server } from "node:http";
import { mkdtempSync, statSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { registerLegacyTools } from "../src/legacy.js";
import { loadRuntimeConfig } from "../src/config.js";

// ---------- mock TellMyAI backend ----------
type Mode = "v36" | "v35";
let mode: Mode = "v36";
let sendBehaviour: "sent" | "approval" | "ratelimit" = "sent";
const calls: Array<{ method: string; url: string; auth?: string; body: any }> = [];
let http: Server; let baseUrl = "";
const TOKEN = "tma_bot_TESTTOKEN_do_not_print";

function json(res: any, status: number, body: unknown) { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); }

before(async () => {
  http = createHttp(async (req, res) => {
    let raw = ""; for await (const ch of req) raw += ch;
    const body = raw ? JSON.parse(raw) : {};
    const url = req.url ?? "";
    calls.push({ method: req.method ?? "", url, auth: req.headers.authorization, body });
    if (url.startsWith("/v1/aliases/check")) return json(res, 200, { available: true });
    if (url === "/v1/aliases/reserve" && req.method === "POST") {
      const address = `${body.handle}@${body.domain ?? "tellmyai.com"}`;
      if (body.handle === "taken.name") return json(res, 409, { code: "taken", message: "That address is taken." });
      return json(res, 201, { address, status: "pending", bot_token: TOKEN, claim_url: "/claim/tma_clm_x", claim_url_absolute: `${baseUrl}/claim/tma_clm_x`, expires_at: "2026-12-26T00:00:00Z" });
    }
    const snd = url.match(/^\/v1\/aliases\/([^/?]+)\/(send|send-settings)$/);
    if (snd) {
      if (mode === "v35") return json(res, 404, { code: "not_found", message: "Unknown endpoint." });
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, { code: "unauthorized", message: "Missing bearer token." });
      if (snd[2] === "send-settings") return json(res, 200, { plan: "free", bot_send_mode: "approval", sending_available: true, limits: { remaining_today: 4 }, pending_drafts: 0 });
      if (Array.isArray(body.to) || body.cc || body.bcc) return json(res, 400, { code: "ONE_RECIPIENT_ONLY", message: "one recipient" });
      if (sendBehaviour === "ratelimit") return json(res, 429, { code: "OUTBOUND_RATE_LIMITED", message: "limit", retry_after: 3600 });
      if (sendBehaviour === "approval" || body.draft === true) return json(res, 200, { ok: true, status: "awaiting_approval", draft_id: "snd_1", cockpit_url: `${baseUrl}/app` });
      return json(res, 200, { ok: true, status: "sent", to: body.to ?? "sender@example.com", message_id: "<out1@tellmyai.com>", reply_to_event_id: body.reply_to_event_id ?? null });
    }
    if (/^\/v1\/aliases\/[^/]+\/status$/.test(url)) {
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, { code: "unauthorized", message: "Missing bearer token." });
      return json(res, 200, { status: "active", claimed: true, paused: false, forward_to: null, sender_mode: "open" });
    }
    if (url === "/mcp" && req.method === "POST") {
      if (body.method === "tools/list") return json(res, 200, { jsonrpc: "2.0", id: 1, result: { tools: [{ name: "check_alias", description: "Check" }, { name: "reserve_alias", description: "Reserve" }, { name: "prepare_reply", description: "Prepare reply" }, { name: "get_usage", description: "Usage" }] } });
      if (body.method === "tools/call" && body.params.name === "prepare_reply") {
        if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 200, { jsonrpc: "2.0", id: 1, result: { isError: true, structuredContent: { status: 401, code: "unauthorized", message: "Missing bearer token." } } });
        return json(res, 200, { jsonrpc: "2.0", id: 1, result: { isError: false, structuredContent: { status: "draft", approve_reply_url: `${baseUrl}/reply/abc`, to: "sender@example.com" } } });
      }
      if (body.method === "tools/call" && body.params.name === "get_usage") return json(res, 200, { jsonrpc: "2.0", id: 1, result: { isError: false, structuredContent: { mails_in: 3, alias_seen: body.params.arguments.alias, token_seen: body.params.arguments.bot_token === TOKEN } } });
    }
    const mb = url.match(/^\/v1\/mailbox\/([^/?]+)(\/[^?]*)?/);
    if (mb) {
      if (mode === "v35") return json(res, 404, { code: "not_found", message: "Unknown endpoint." });
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, { code: "unauthorized", message: "Missing bearer token." });
      const sub = mb[2] ?? "";
      if (sub === "") return json(res, 200, { plan: "free", cockpit_url: `${baseUrl}/cockpit/h/xyz`, outbound: { available: true, mode: "approval_required", remaining_today: 4 } });
      if (sub === "/messages") return json(res, 200, { messages: [{ id: "m1", direction: "inbound", from: "sender@example.com", subject: "Quote request", unread: true, expires_at: "2027-01-23T00:00:00Z" }], next_cursor: null, retention_days: 30 });
      if (sub === "/messages/m1") return json(res, 200, { id: "m1", from: "sender@example.com", subject: "Quote request", text: "Hello", reply_token: "tma1abc@r.tellmyai.com", expires_at: "2027-01-23T00:00:00Z", retention_days: 30 });
      if (sub === "/messages/m1/reply" && req.method === "POST") return json(res, 200, { status: "awaiting_approval", approve_url: "/reply/xyz" });
      if (sub === "/send" && req.method === "POST") {
        if (sendBehaviour === "approval") return json(res, 202, { status: "awaiting_approval", approve_url: "/cockpit/h/xyz" });
        if (sendBehaviour === "ratelimit") return json(res, 429, { code: "RATE_LIMITED", message: "Daily limit reached", retry_after_seconds: 3600 });
        return json(res, 200, { status: "sent", message_id: "<out1@tellmyai.com>" });
      }
      return json(res, 404, { code: "MESSAGE_NOT_FOUND", message: "No such message." });
    }
    return json(res, 404, { code: "not_found" });
  });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  const addr = http.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});
after(() => http.close());

async function client(env: Record<string, string> = {}) {
  const home = mkdtempSync(join(tmpdir(), "tma-mcp-"));
  const cfg = loadRuntimeConfig({ TELLMYAI_BASE_URL: baseUrl, TELLMYAI_HOME: home, ...env });
  const { server, ctx } = createServer(cfg);
  await registerLegacyTools(server, cfg, ctx.store, ctx.api);
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  const c = new Client({ name: "test", version: "0" });
  await c.connect(ct);
  return { c, home, ctx };
}
const parse = (r: any) => JSON.parse(r.content[0].text);

test("starts with zero configuration and lists v2 + legacy tools, prompts, resources", async () => {
  const { c } = await client();
  const tools = (await c.listTools()).tools.map((t) => t.name);
  for (const n of ["create_mailbox", "get_mailbox_status", "list_messages", "get_message", "send_email", "reply_email", "check_handle", "list_mailboxes", "forget_mailbox", "reserve_alias", "prepare_reply"]) assert.ok(tools.includes(n), `missing ${n}`);
  const prompts = (await c.listPrompts()).prompts.map((p) => p.name);
  assert.ok(prompts.includes("setup_shared_mailbox"));
  const res = (await c.listResources()).resources.map((r) => r.uri);
  assert.ok(res.includes("tellmyai://guide"));
});

test("tools before a mailbox exists give a helpful NO_MAILBOX error", async () => {
  const { c } = await client();
  const r: any = await c.callTool({ name: "list_messages", arguments: {} });
  assert.equal(r.isError, true);
  assert.equal(parse(r).code, "NO_MAILBOX");
  assert.equal(parse(r).next_tool, "create_mailbox");
});

test("create_mailbox with no args: generated handle, token saved 0600, token hidden, human link returned", async () => {
  const { c, home } = await client();
  const r: any = await c.callTool({ name: "create_mailbox", arguments: {} });
  const out = parse(r);
  assert.equal(out.ok, true);
  assert.equal(out.handle_generated, true);
  assert.match(out.address, /^[a-z]+\.[a-z]+\d\d@tellmyai\.com$/);
  assert.equal(out.human_cockpit_url, `${baseUrl}/claim/tma_clm_x`);
  assert.equal(out.bot_token, undefined);
  assert.ok(!JSON.stringify(r).includes(TOKEN));
  const st = statSync(join(home, "credentials.json"));
  assert.equal(st.mode & 0o777, 0o600);
  assert.ok(readFileSync(join(home, "credentials.json"), "utf8").includes(out.address));

  // follow-up calls need no address/token
  const s = parse(await c.callTool({ name: "get_mailbox_status", arguments: {} }));
  assert.equal(s.address, out.address);
  assert.equal(s.approved_by_human, true);
  assert.equal(s.outbound.bot_send_mode, "approval");
  assert.equal(s.human_cockpit_url, `${baseUrl}/app`);
  const l = parse(await c.callTool({ name: "list_messages", arguments: {} }));
  assert.equal(l.messages[0].id, "m1");
  const g = parse(await c.callTool({ name: "get_message", arguments: { message_id: "m1" } }));
  assert.equal(g.text, "Hello");
  const lm = parse(await c.callTool({ name: "list_mailboxes", arguments: {} }));
  assert.equal(lm.mailboxes.length, 1);
  assert.ok(!JSON.stringify(lm).includes(TOKEN));
});

test("include_token returns the token only when asked", async () => {
  const { c } = await client();
  const out = parse(await c.callTool({ name: "create_mailbox", arguments: { handle: "my.handle", include_token: true } }));
  assert.equal(out.bot_token, TOKEN);
  assert.equal(out.address, "my.handle@tellmyai.com");
});

test("create_mailbox surfaces taken handle with suggestions path", async () => {
  const { c } = await client();
  const r: any = await c.callTool({ name: "create_mailbox", arguments: { handle: "taken.name" } });
  assert.equal(r.isError, true);
  assert.equal(parse(r).code, "taken");
});

test("send_email: sent, awaiting approval, rate limited, validation", async () => {
  const { c } = await client();
  await c.callTool({ name: "create_mailbox", arguments: {} });
  sendBehaviour = "sent";
  let out = parse(await c.callTool({ name: "send_email", arguments: { to: "bob@example.com", subject: "Hi", text: "Hello Bob" } }));
  assert.equal(out.status, "sent");
  const last = calls.filter((x) => x.url.endsWith("/send")).pop()!;
  assert.equal(last.body.to, "bob@example.com");
  assert.equal(last.body.body, "Hello Bob");
  assert.ok(last.url.startsWith("/v1/aliases/"));
  assert.ok(last.auth === `Bearer ${TOKEN}`);
  out = parse(await c.callTool({ name: "send_email", arguments: { to: "bob@example.com", subject: "Hi", body: "via body alias" } }));
  assert.equal(out.status, "sent");
  sendBehaviour = "approval";
  out = parse(await c.callTool({ name: "send_email", arguments: { to: ["bob@example.com"], subject: "Hi", text: "Hello" } }));
  assert.equal(out.status, "awaiting_approval");
  assert.equal(out.approve_url, `${baseUrl}/app`);
  sendBehaviour = "ratelimit";
  let r: any = await c.callTool({ name: "send_email", arguments: { to: "bob@example.com", subject: "Hi", text: "Hello" } });
  assert.equal(r.isError, true);
  assert.equal(parse(r).retry_after, 3600);
  sendBehaviour = "sent";
  r = await c.callTool({ name: "send_email", arguments: { to: "bob@example.com", subject: "Hi", text: "x", cc: ["c@example.com"] } });
  assert.equal(parse(r).code, "ONE_RECIPIENT_ONLY");
  sendBehaviour = "sent";
  r = await c.callTool({ name: "send_email", arguments: { to: "not-an-email", subject: "Hi", text: "Hello" } });
  assert.equal(parse(r).code, "BAD_RECIPIENT");
  r = await c.callTool({ name: "send_email", arguments: { to: "bob@example.com", subject: "Hi" } });
  assert.equal(parse(r).code, "EMPTY_BODY");
});

test("reply_email by message_id uses v36 reply endpoint; by reply_token uses legacy prepare_reply", async () => {
  const { c } = await client();
  await c.callTool({ name: "create_mailbox", arguments: {} });
  let out = parse(await c.callTool({ name: "reply_email", arguments: { message_id: "42", text: "Thanks" } }));
  assert.equal(out.status, "awaiting_approval");
  assert.equal(out.approve_url, `${baseUrl}/app`);
  out = parse(await c.callTool({ name: "reply_email", arguments: { message_id: "42", text: "Thanks", confirm_send: true } }));
  assert.equal(out.status, "sent");
  assert.equal(out.reply_to_event_id, 42);
  out = parse(await c.callTool({ name: "reply_email", arguments: { reply_token: "tma1abc@r.tellmyai.com", text: "Thanks" } }));
  assert.equal(out.approve_url, `${baseUrl}/reply/abc`);
  const r: any = await c.callTool({ name: "reply_email", arguments: { text: "Thanks" } });
  assert.equal(parse(r).code, "MESSAGE_REQUIRED");
});

test("legacy get_usage gets alias and token filled in automatically", async () => {
  const { c } = await client();
  const created = parse(await c.callTool({ name: "create_mailbox", arguments: {} }));
  const out = parse(await c.callTool({ name: "get_usage", arguments: {} }));
  assert.equal(out.alias_seen, created.address);
  assert.equal(out.token_seen, true);
});

test("against today's v35 backend: clear NOT_AVAILABLE errors instead of cryptic 404", async () => {
  mode = "v35";
  try {
    const { c } = await client();
    await c.callTool({ name: "create_mailbox", arguments: {} });
    let r: any = await c.callTool({ name: "list_messages", arguments: {} });
    assert.equal(parse(r).code, "NOT_AVAILABLE_ON_SERVER");
    r = await c.callTool({ name: "get_message", arguments: { message_id: "m1" } });
    assert.equal(parse(r).code, "NOT_AVAILABLE_ON_SERVER");
    r = await c.callTool({ name: "send_email", arguments: { to: "bob@example.com", subject: "Hi", text: "x" } });
    assert.equal(parse(r).code, "OUTBOUND_NOT_AVAILABLE");
    assert.ok(parse(r).mailto_url.startsWith("mailto:"));
    const out = parse(await c.callTool({ name: "reply_email", arguments: { reply_token: "tma1abc@r.tellmyai.com", text: "Thanks" } }));
    assert.equal(out.approve_url, `${baseUrl}/reply/abc`);
    const s = parse(await c.callTool({ name: "get_mailbox_status", arguments: {} }));
    assert.equal(s.ok, true);
  } finally { mode = "v36"; }
});

test("env-configured mailbox works without local store", async () => {
  const { c } = await client({ TELLMYAI_ADDRESS: "Env.Box@tellmyai.com", TELLMYAI_BOT_TOKEN: TOKEN, TELLMYAI_PERSIST: "false" });
  const l = parse(await c.callTool({ name: "list_messages", arguments: {} }));
  assert.equal(l.address, "env.box@tellmyai.com");
});

test("wrong token gives actionable 401", async () => {
  const { c } = await client({ TELLMYAI_ADDRESS: "x.box@tellmyai.com", TELLMYAI_BOT_TOKEN: "wrong", TELLMYAI_PERSIST: "false" });
  const r: any = await c.callTool({ name: "get_mailbox_status", arguments: {} });
  assert.equal(r.isError, true);
  assert.match(parse(r).fix, /bot token/);
});

test("list_messages and get_message drop the stale retention_days / expires_at signals", async () => {
  const { c } = await client({ TELLMYAI_ADDRESS: "env.box@tellmyai.com", TELLMYAI_BOT_TOKEN: TOKEN, TELLMYAI_PERSIST: "false" });
  const l = parse(await c.callTool({ name: "list_messages", arguments: {} }));
  assert.equal(l.retention_days, undefined);
  assert.equal(l.messages[0].expires_at, undefined);
  assert.equal(l.messages[0].id, "m1");
  const m = parse(await c.callTool({ name: "get_message", arguments: { message_id: "m1" } }));
  assert.equal(m.retention_days, undefined);
  assert.equal(m.expires_at, undefined);
  assert.equal(m.text, "Hello");
  const created = parse(await (await client()).c.callTool({ name: "create_mailbox", arguments: {} }));
  assert.ok(created.expires_if_unapproved, "unapproved-reservation expiry is kept");
});
