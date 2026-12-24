# Add email to your CrewAI agent in 60 seconds

Tested 2026-12-17 with crewai 1.15.52 and crewai-tools 1.15.52.

Disclosure: we built TellMyAI.

Give your CrewAI agent its own email address, so it only sees mail sent to that address, not your whole inbox.

## 1. Connect TellMyAI

```python
from crewai_tools import MCPServerAdapter

server_params = {
    "url": "https://tellmyai.com/mcp",
    "transport": "streamable-http",
}

with MCPServerAdapter(server_params) as tellmyai_tools:
    # give tellmyai_tools to your Agent(tools=...)
    ...
```

## 2. Ask your agent to reserve an address

```
Please set up a TellMyAI email address for me. Read https://tellmyai.com/llms.txt first.
If I want a specific name, ask me; otherwise pick a free one.
Show me the exact address and destination, and wait for my "yes" before reserving anything.
```

With the `tellmyai-mcp` package the agent calls `create_mailbox` (no auth, no CAPTCHA) and gives you the address and `human_cockpit_url`; with the remote server it calls `reserve_alias` and gives you the `claim_url`. Handles need at least 4 characters. Domains: tellmyai.com, tellmy.ai, ccmybot.com, mybotmail.com.

## 3. Confirm once

Open the claim link and confirm with one click. If the destination is an email inbox, verify that inbox once when asked. Then send a test email to your new address and check that it arrives at the destination.

## Good to know

- Inbound-only by default. Replies only answer mail the address received and need the owner's approval.
- Mail from senders outside your trusted list is tagged `[UNVERIFIED_EXTERNAL_SENDER]`. Optional whitelist-only mode and a kill switch.
- Routing and protection are free on every plan.
- Encrypted shared inbox (auto-deleted after 30 days).
- Free for bot handles. Pro $9/month or $49/year.
- Setup reference: https://tellmyai.com/mcp · Agent docs: https://tellmyai.com/llms.txt
