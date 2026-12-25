# Add email to your Claude agent in 60 seconds

Tested 2026-12-17 with Claude Code 2.1.351 and mcp-remote 0.19.0.

Disclosure: we built TellMyAI.

Give your Claude agent its own email address, so it only sees mail sent to that address, not your whole Gmail or Outlook inbox.

## 1. Connect TellMyAI

**Claude Code**
```
claude mcp add --transport http tellmyai https://tellmyai.com/mcp
```

**Claude (Connectors)**
In Claude, open Settings → Connectors → Add custom connector and paste `https://tellmyai.com/mcp`.

**Claude Desktop** (via the `mcp-remote` bridge), in `claude_desktop_config.json`:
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
Restart Claude Desktop after saving.

## 2. Ask your agent to reserve an address

```
Please set up a TellMyAI email address for me. Read https://tellmyai.com/llms.txt first.
If I want a specific name, ask me; otherwise pick a free one.
Show me the exact address, and wait for my "yes" before reserving anything. Forwarding is optional.
```

With the `tellmyai-mcp` package the agent calls `create_mailbox` (no auth, no CAPTCHA) and gives you the address and `human_cockpit_url`; with the remote server it calls `reserve_alias` and gives you the `claim_url`. Handles need at least 4 characters. Domains: tellmyai.com, tellmy.ai, ccmybot.com, mybotmail.com.

## 3. Confirm once

Open the claim link and confirm with one click. A new address is standalone by default: mail stays in the shared inbox, and forwarding is optional. If you did add an email forwarding destination, verify that inbox once when asked. Then send a test email to your new address and check that it arrives in the Cockpit (or at the forwarding destination, if one is set).

## Good to know

- The standard plan can receive, reply and send. AI-written mail waits for the owner's one-click approval by default. Forwarding is optional.
- Mail from senders outside your trusted list is tagged `[UNVERIFIED_EXTERNAL_SENDER]`. Optional whitelist-only mode and a kill switch.
- Routing and protection are free on every plan.
- Encrypted at rest with AES-256-GCM (keys held outside the database; not end-to-end encryption). Mail is kept until you delete a message or close the address.
- Free for bot handles. Pro $9/month or $49/year.
- Setup reference: https://tellmyai.com/mcp · Agent docs: https://tellmyai.com/llms.txt
