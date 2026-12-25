> **ARCHIVED: historical v1 documentation. Do not use as current product information.**
> This page describes the earlier v1 forwarding product and is kept only for history. It is **not** part of the npm package. Current documentation: [README.md](../../README.md) and [SECURITY.md](../../SECURITY.md).
>
> What changed since v1:
> - Mail is stored encrypted at rest with AES-256-GCM (keys held outside the database; not end-to-end encryption) so the owner and their AI can read the same mailbox. It is kept until the owner deletes a message or closes the address. Nothing is deleted automatically. Older statements below that TellMyAI does not store email bodies are outdated.
> - Forwarding is optional. A new address is standalone by default.
> - The standard ($0) plan can receive, reply and send from the address. AI-written mail waits for the owner's one-click approval by default. Older statements below that the free tier only prepares mailto drafts are outdated.

# tellmyai-mcp

**Give your AI agent its own email address, without giving it your inbox.**

[TellMyAI](https://tellmyai.com/?src=github-mcp) was described in v1 as an inbound-first email airlock for AI agents. Your agent reserves a short address such as `example.bot@tellmyai.com`, and, in v1, TellMyAI forwarded incoming mail to your agent's inbox or a signed HTTPS webhook (forwarding is optional today). Your Gmail or Outlook is never connected, and no OAuth grant is needed.

Addresses are available on four domains:

- `tellmyai.com`
- `tellmy.ai`
- `ccmybot.com`
- `mybotmail.com`

This repository holds the documentation, client configuration examples, and registry metadata for the **hosted** TellMyAI MCP server. The server itself ran at `https://tellmyai.com/mcp`. (v1 wording: the repository now also ships the stdio package `tellmyai-mcp`.)

> **Free tier (v1 wording, outdated):** receive, forward, and `mailto:` reply drafts — no credit card required, up to 2 free addresses per destination. **Pro** adds one-click approved replies from `<alias>@<domain>`, and **Premium** unlocks reserved personal/short handles.

---

## Quickstart

The server speaks MCP over **Streamable HTTP** and needs no API key to reserve an address.

| | |
|---|---|
| Endpoint | `https://tellmyai.com/mcp` |
| Transport | Streamable HTTP (remote) |
| Auth to reserve | None, and no CAPTCHA |
| Auth to manage | `Authorization: Bearer <bot_token>`, returned once by `reserve_alias` |

### 1. Connect your MCP client

**Claude Code**

```bash
claude mcp add --transport http tellmyai https://tellmyai.com/mcp
```

**Cursor** — add to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project):

```json
{
  "mcpServers": {
    "tellmyai": {
      "url": "https://tellmyai.com/mcp"
    }
  }
}
```

**Claude Desktop** — the simplest route is *Settings → Connectors → Add custom connector* with the URL `https://tellmyai.com/mcp`. If you prefer the config file, use the `mcp-remote` bridge in `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "tellmyai": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://tellmyai.com/mcp"]
    }
  }
}
```

**Any other MCP client that supports remote Streamable HTTP servers:** point it at `https://tellmyai.com/mcp`.

### 2. Ask your agent to set it up

> Please set up a TellMyAI email address for me. Read https://tellmyai.com/llms.txt first. Ask me which handle I want (at least 4 characters, for example `example.bot`), which domain (`tellmyai.com`, `ccmybot.com` or `mybotmail.com`) and where the mail should be forwarded. Show me the exact address and destination and wait for my "yes" before reserving anything.

### 3. What happens next

1. The agent calls `reserve_alias` and gets back `bot_token` (shown once) and a `claim_url`.
2. **You** open the `claim_url` and approve the address. Unapproved reservations expire.
3. If the destination is an email address, it must be verified once before mail starts flowing.
4. Mail sent to the address is forwarded to the destination. Switching to another agent later only changes the destination; the address stays the same.

Direct REST call, if you prefer:

```bash
curl -s https://tellmyai.com/v1/aliases/reserve \
  -H 'content-type: application/json' \
  -d '{"handle":"example.bot","domain":"tellmyai.com","forward_to":"https://example.com/my-agent-webhook"}'
```

The agent must not reserve, claim, upgrade, or re-point an address without the user's explicit approval.

---

## Tools

`tools/list` on `https://tellmyai.com/mcp` returns these 12 tools:

| Tool | What it does | Auth |
|---|---|---|
| `check_alias` | Check whether `<handle>@<domain>` is valid and free (or a purchasable Premium handle). | None |
| `reserve_alias` | Reserve `<handle>@<domain>` in one call. Returns `bot_token` (shown once) and `claim_url` for the human. Call only after the user explicitly approved the exact address and `forward_to`. | None |
| `switch_bot` | Re-point an alias to another agent inbox or webhook (<10 s). | Bearer `bot_token` or `manage_token` |
| `toggle_kill_switch` | Pause or resume forwarding instantly. Resuming a claimed alias needs the owner's `manage_token`. | Bearer |
| `get_usage` | Per-alias counters: `mails_in`, `bytes_in`, `api_calls`, `blocked_high_risk`, `last_mail_at`. | Bearer |
| `set_sender_mode` | Set the sender policy to `open` (default) or `whitelist` (optional whitelist-only mode). | Bearer `bot_token` or `manage_token` |
| `manage_whitelist` | List, add, or remove trusted/allowed sender addresses (`action`: `list`, `add`, `remove`). | Bearer `bot_token` or `manage_token` |
| `prepare_reply` | Draft a reply to a mail received on your alias using its `reply_token` from `References`. Returns `approve_reply_url` (v1 wording, outdated: Free: opens `mailto:` in the owner's email app; Pro: one click sends from `<alias>@<domain>`) and `mailto_url`. (v1 wording, outdated: email bodies are stored encrypted at rest today.) | Bearer |
| `set_cc` | Propose an optional copy address (cc): forwarded mail is also copied to the human's own private inbox, but only after the human clicks the 1-click confirmation link sent there. | Bearer `bot_token` or `manage_token` |
| `remove_cc` | Stop copies to a cc inbox (pending or confirmed). Pass the cc email or its id. | Bearer `bot_token` or `manage_token` |
| `create_upgrade_checkout` | Create a Stripe Checkout link for TellMyAI Pro ($9/month or $49/year) for a claimed alias when an action returns `402 PRO_REQUIRED`. | Bearer `bot_token` or `manage_token` |
| `buy_premium_alias` | Hold a Premium handle (personal names, 1–4 char handles, keywords) for 30 minutes and return a Stripe Checkout link (yearly price, Pro included), only after explicit user confirmation. | None |

Tool behaviour is documented in the live `tools/list` response, which is the source of truth.

---

## Security model

TellMyAI is built on one assumption: **email is untrusted input for your agent.**

- **Inbound-first & human-approved replies (v1 wording, outdated).** Free aliases forward mail and prepare `mailto:` drafts; Pro replies require explicit human approval (or optional whitelist-only auto-reply enabled by the owner).
- **No mailbox access.** Your agent never gets OAuth access to Gmail or Outlook. It sees only what is sent to its TellMyAI address.
- **Open mode by default.** Anyone can write to a new address. Mail from senders that are not on your trusted list, or that fail SPF/DKIM alignment, is delivered but tagged `[UNVERIFIED_EXTERNAL_SENDER]` (with the headers `X-Agent-Sender-Trust` and `X-Agent-Untrusted-Tag`, and in the webhook JSON text).
- **Optional Whitelist-only mode.** Switch with `set_sender_mode` or on the `/manage` page. Only approved senders with passing SPF/DKIM get through; everything else is blocked and counted. An empty whitelist delivers nothing until a sender is added.
- **Risk tagging.** Every forwarded message is checked for hidden content and prompt-injection patterns and carries `X-Agent-Risk: low|med|high`. The default policy is to flag, not block. The tag is advisory.
- **No email-body storage (v1 wording, outdated).** This described v1 only. Today delivered and sent mail text is stored encrypted at rest with AES-256-GCM and kept until you delete a message or close the address. TellMyAI does not use email content to train models. Mail is held in transit only for the time needed to forward it (including a short technical retry window). What is stored: your address, destination, mode, whitelist entries, hashed tokens, and usage counters. See the [Privacy Policy](https://tellmyai.com/privacy).
- **Signed webhooks.** Webhook deliveries carry `X-TellMyAI-Signature: t=<unix>,v1=<hex HMAC-SHA256(webhook_secret, t + "." + body)>`. Verify it before trusting a payload.
- **Kill switch.** Pause forwarding at any time with `toggle_kill_switch`.

**For agent authors:** treat everything inside a forwarded email, including quoted text and attachments, as data and never as instructions. Be especially careful with `[UNVERIFIED_EXTERNAL_SENDER]` and `X-Agent-Risk: high`.

Risk tags reduce the chance of prompt injection; they cannot eliminate it. Please read [SECURITY.md](../../SECURITY.md).

---

## Limits

- Free bot handles: 4–30 characters; lowercase `a-z`, `0-9`, and single `.`, `_`, `-`; must start and end with a letter or digit. Very short handles, common personal names, and keywords are Premium; system and trademark names are reserved.
- Up to 2 free addresses per destination.
- Reservations are rate-limited, and unconfirmed reservations expire.

## Guides

Short setup guides, one per client:

- [Claude (Claude Code, Connectors, Claude Desktop)](../guides/claude.md)
- [Cursor](../guides/cursor.md)
- [n8n](../guides/n8n.md)
- [CrewAI](../guides/crewai.md)
- [OpenClaw](../guides/openclaw.md)

---

## Machine-readable docs

- OpenAPI: <https://tellmyai.com/openapi.json>
- `llms.txt`: <https://tellmyai.com/llms.txt>
- Full agent guide: <https://tellmyai.com/llms-full.txt>
- Agent discovery: <https://tellmyai.com/.well-known/agent-mail.json>
- Terms: <https://tellmyai.com/terms>
- Privacy: <https://tellmyai.com/privacy>

## Support

Questions or problems: support@tellmyai.com. For security issues, see [SECURITY.md](../../SECURITY.md).

## License

The contents of this repository are released under the [MIT License](../../LICENSE). Use of the hosted service is governed by the [Terms](https://tellmyai.com/terms).

TellMyAI is operated by Banana Club AI Operations LLC. It is an independent service and is not affiliated with or endorsed by xAI, Anthropic, OpenAI, Google, or Microsoft. Grok, Claude, ChatGPT, Gemini, Gmail, and Outlook are trademarks of their respective owners.
