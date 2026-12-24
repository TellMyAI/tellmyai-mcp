// Legacy v1 tools (hosted remote MCP at https://tellmyai.com/mcp) exposed unchanged through the stdio server,
// so existing prompts and users keep working. Schemas are fetched live from the remote server when reachable;
// otherwise a permissive fallback schema is used. Calls are forwarded 1:1.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RuntimeConfig } from "./config.js";
import type { CredentialStore } from "./store.js";
import type { TellMyAIApi } from "./api.js";

export const LEGACY_TOOL_NAMES = [
  "check_alias", "reserve_alias", "switch_bot", "toggle_kill_switch", "get_usage", "set_sender_mode", "manage_whitelist",
  "prepare_reply", "create_upgrade_checkout", "buy_premium_alias", "set_cc", "remove_cc", "list_routes", "set_route", "set_route_rule",
] as const;

const NO_AUTH = new Set(["check_alias", "reserve_alias", "buy_premium_alias"]);

export async function registerLegacyTools(server: McpServer, cfg: RuntimeConfig, store: CredentialStore, api: TellMyAIApi): Promise<string[]> {
  if (!cfg.legacyTools) return [];
  let live: Array<Record<string, unknown>> = [];
  try { live = await api.remoteToolsList(); } catch { live = []; }
  const byName = new Map(live.map((t) => [String(t.name), t]));
  const registered: string[] = [];
  for (const name of LEGACY_TOOL_NAMES) {
    const t = byName.get(name);
    if (live.length && !t) continue; // tool switched off on the server (feature flag)
    const desc = typeof t?.description === "string" ? t.description : `Legacy TellMyAI tool ${name} (forwarded to the hosted MCP server).`;
    server.registerTool(name, {
      title: typeof t?.title === "string" ? t.title : name,
      description: `${desc} (Legacy v1 tool; address and bot_token are filled in automatically from the mailbox saved on this machine when omitted.)`,
      annotations: (t?.annotations as Record<string, boolean> | undefined) ?? undefined,
      inputSchema: z.object({}).passthrough(),
    }, async (args: Record<string, unknown>) => {
      const a: Record<string, unknown> = { ...args };
      if (!NO_AUTH.has(name)) {
        const addr = String(a.alias ?? a.address ?? cfg.address ?? store.defaultAddress() ?? "").toLowerCase();
        if (addr && a.alias === undefined) a.alias = addr;
        if (a.bot_token === undefined && addr) {
          const tok = store.get(addr)?.bot_token ?? cfg.botToken;
          if (tok) a.bot_token = tok;
        }
      }
      delete a.address;
      const r = await api.remoteTool(name, a);
      // Remember credentials from a legacy reservation so v2 tools work right after.
      if (name === "reserve_alias" && r.ok && typeof r.body.address === "string" && typeof r.body.bot_token === "string") {
        const claim = typeof r.body.claim_url_absolute === "string" ? r.body.claim_url_absolute : undefined;
        store.put({ address: r.body.address, bot_token: r.body.bot_token, ...(claim ? { claim_url: claim } : {}), created_at: new Date().toISOString() });
      }
      const out = { ...r.body };
      return { content: [{ type: "text" as const, text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: !r.ok };
    });
    registered.push(name);
  }
  return registered;
}
