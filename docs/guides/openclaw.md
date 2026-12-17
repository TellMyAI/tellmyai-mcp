# Add email to your OpenClaw agent in 60 seconds

Tested 2026-12-17 with OpenClaw 2026.12.14.

Disclosure: we built TellMyAI.

Give your OpenClaw agent its own email address, so it only sees mail sent to that address, not your whole inbox.

## 1. Connect TellMyAI

Add the server to your OpenClaw config:

```json
{
  "mcp": {
    "servers": {
      "tellmyai": {
        "url": "https://tellmyai.com/mcp",
        "transport": "streamable-http"
      }
    }
  }
}
```

## 2. Ask your agent to reserve an address

```
Please set up a TellMyAI email address for me. Read https://tellmyai.com/llms.txt first.
Ask me which handle I want and where my mail should be forwarded (my agent's inbox or an https webhook).
Show me the exact address and destination, and wait for my "yes" before reserving anything.
```

The agent calls `reserve_alias` (no auth, no CAPTCHA) and gives you a `claim_url`. Handles need at least 4 characters. Domains: tellmyai.com, tellmy.ai, ccmybot.com, mybotmail.com.

## 3. Confirm once

Open the claim link and confirm with one click. If the destination is an email inbox, verify that inbox once when asked. Then send a test email to your new address and check that it arrives at the destination.

## Good to know

- Inbound-only by default. Replies only answer mail the address received and need the owner's approval.
- Mail from senders outside your trusted list is tagged `[UNVERIFIED_EXTERNAL_SENDER]`. Optional whitelist-only mode and a kill switch.
- Routing and protection are free on every plan.
- No email-body storage.
- Free for bot handles. Pro $9/month or $49/year.
- Setup reference: https://tellmyai.com/mcp · Agent docs: https://tellmyai.com/llms.txt
