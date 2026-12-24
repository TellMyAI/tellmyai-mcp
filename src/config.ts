// Runtime configuration. Everything is optional: the server starts with zero configuration.
import { homedir } from "node:os";
import { join } from "node:path";

export const MCP_VERSION = "2.0.0";
export const DEFAULT_BASE_URL = "https://tellmyai.com";
export const DOMAINS = ["tellmyai.com", "tellmy.ai", "ccmybot.com", "mybotmail.com"] as const;
export type Domain = (typeof DOMAINS)[number];

export interface RuntimeConfig {
  baseUrl: string;
  /** Optional pre-configured address (TELLMYAI_ADDRESS). */
  address?: string;
  /** Optional pre-configured bot token (TELLMYAI_BOT_TOKEN). Never logged. */
  botToken?: string;
  /** Directory for the local credential file. */
  home: string;
  /** Persist credentials created by create_mailbox to disk (default true). */
  persist: boolean;
  /** Expose the 15 legacy v1 tools as pass-throughs (default true, keeps existing users working). */
  legacyTools: boolean;
  clientLabel: string;
  timeoutMs: number;
}

const truthy = (v: string | undefined, dflt: boolean): boolean => {
  if (v === undefined || v === "") return dflt;
  return !["0", "false", "no", "off"].includes(v.trim().toLowerCase());
};

export function loadRuntimeConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const baseUrl = (env.TELLMYAI_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const home = env.TELLMYAI_HOME?.trim() || join(env.XDG_CONFIG_HOME?.trim() || join(homedir(), ".config"), "tellmyai");
  const address = env.TELLMYAI_ADDRESS?.trim().toLowerCase() || undefined;
  const botToken = env.TELLMYAI_BOT_TOKEN?.trim() || undefined;
  return {
    baseUrl,
    ...(address ? { address } : {}),
    ...(botToken ? { botToken } : {}),
    home,
    persist: truthy(env.TELLMYAI_PERSIST, true),
    legacyTools: truthy(env.TELLMYAI_LEGACY_TOOLS, true),
    clientLabel: env.TELLMYAI_CLIENT_LABEL?.trim() || "tellmyai-mcp",
    timeoutMs: Number(env.TELLMYAI_TIMEOUT_MS) > 0 ? Number(env.TELLMYAI_TIMEOUT_MS) : 20_000,
  };
}
