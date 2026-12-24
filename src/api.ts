// Thin HTTP client for the TellMyAI REST API and the hosted remote MCP endpoint.
import type { RuntimeConfig } from "./config.js";

export interface ApiResult {
  status: number;
  ok: boolean;
  body: Record<string, unknown>;
}

export class TellMyAIApi {
  constructor(private readonly cfg: RuntimeConfig, private readonly fetchImpl: typeof fetch = fetch) {}

  get baseUrl(): string { return this.cfg.baseUrl; }

  private async request(method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<ApiResult> {
    const headers: Record<string, string> = { accept: "application/json", "user-agent": `tellmyai-mcp (${this.cfg.clientLabel})`, ...(opts.headers ?? {}) };
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.cfg.timeoutMs);
    try {
      const res = await this.fetchImpl(this.cfg.baseUrl + path, {
        method,
        headers,
        ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
        signal: ctrl.signal,
      });
      const text = await res.text();
      let body: Record<string, unknown> = {};
      if (text) {
        try { const j = JSON.parse(text); body = j && typeof j === "object" ? (j as Record<string, unknown>) : { value: j }; }
        catch { body = { message: text.slice(0, 500) }; }
      }
      return { status: res.status, ok: res.ok, body };
    } catch (e) {
      const aborted = e instanceof Error && e.name === "AbortError";
      return { status: 0, ok: false, body: { code: aborted ? "TIMEOUT" : "NETWORK_ERROR", message: aborted ? "TellMyAI did not answer in time." : "Could not reach TellMyAI.", fix: "Check the network connection and try again." } };
    } finally {
      clearTimeout(timer);
    }
  }

  get(path: string, token?: string) { return this.request("GET", path, { token }); }
  post(path: string, body: unknown, token?: string, headers?: Record<string, string>) { return this.request("POST", path, { body, token, headers }); }

  /** Call a tool on the hosted remote MCP endpoint (legacy pass-through tools and prepare_reply). */
  async remoteTool(name: string, args: Record<string, unknown>, token?: string): Promise<ApiResult> {
    const r = await this.request("POST", "/mcp", {
      token,
      headers: { accept: "application/json, text/event-stream" },
      body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
    });
    if (!r.ok) return r;
    const rpc = r.body as { error?: { message?: string }; result?: { isError?: boolean; structuredContent?: Record<string, unknown>; content?: Array<{ text?: string }> } };
    if (rpc.error) return { status: 400, ok: false, body: { code: "MCP_ERROR", message: rpc.error.message ?? "Remote MCP error" } };
    let out = rpc.result?.structuredContent;
    if (!out) {
      const t = rpc.result?.content?.[0]?.text;
      try { out = t ? (JSON.parse(t) as Record<string, unknown>) : {}; } catch { out = { text: t }; }
    }
    const isError = rpc.result?.isError === true;
    const status = isError ? (typeof out.status === "number" ? out.status : 400) : 200;
    return { status, ok: !isError, body: out };
  }

  async remoteToolsList(): Promise<Array<Record<string, unknown>>> {
    const r = await this.request("POST", "/mcp", {
      headers: { accept: "application/json, text/event-stream" },
      body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    const tools = (r.body as { result?: { tools?: Array<Record<string, unknown>> } }).result?.tools;
    return Array.isArray(tools) ? tools : [];
  }
}

export const enc = (s: string): string => encodeURIComponent(s);
