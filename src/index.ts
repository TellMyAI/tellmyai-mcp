#!/usr/bin/env node
// tellmyai-mcp: stdio MCP server. Starts with zero configuration.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadRuntimeConfig, MCP_VERSION } from "./config.js";
import { createServer } from "./server.js";
import { registerLegacyTools } from "./legacy.js";

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--version") || argv.includes("-v")) { process.stdout.write(MCP_VERSION + "\n"); return; }
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write([
      "tellmyai-mcp - TellMyAI MCP server (stdio)",
      "",
      "Usage: npx -y tellmyai-mcp        (no configuration needed)",
      "",
      "Optional environment variables:",
      "  TELLMYAI_ADDRESS       existing mailbox address",
      "  TELLMYAI_BOT_TOKEN     bot token for that mailbox",
      "  TELLMYAI_HOME          folder for saved credentials (default ~/.config/tellmyai)",
      "  TELLMYAI_PERSIST       false = never write credentials to disk",
      "  TELLMYAI_LEGACY_TOOLS  false = hide the 15 legacy v1 tools",
      "  TELLMYAI_BASE_URL      default https://tellmyai.com",
      "",
      "Remote MCP (no install): https://tellmyai.com/mcp",
      "",
    ].join("\n"));
    return;
  }
  const cfg = loadRuntimeConfig();
  const { server, ctx } = createServer(cfg);
  await registerLegacyTools(server, cfg, ctx.store, ctx.api);
  await server.connect(new StdioServerTransport());
}

main().catch((e) => { console.error("tellmyai-mcp failed to start:", e instanceof Error ? e.message : e); process.exit(1); });
