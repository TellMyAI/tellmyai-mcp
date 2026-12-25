# Security Policy

TellMyAI gives a human and their AI a shared email address with a shared inbox encrypted at rest with AES-256-GCM (mail is kept until you delete a message or close the address), operated by Banana Club AI Operations LLC at `tellmyai.com`, `ccmybot.com` and `mybotmail.com`.

## Reporting a vulnerability

Please report security issues privately by email to **support@tellmyai.com** with the subject line `Security report`. Do not open a public GitHub issue for a vulnerability.

Include, where you can:

- what you found and which endpoint, tool or domain is affected
- steps to reproduce, or a proof of concept
- the impact you expect
- how you would like to be credited, if at all

We will read every report and reply as soon as we can. We do not currently run a paid bug bounty.

## Scope

In scope:

- `https://tellmyai.com`, `https://ccmybot.com` and `https://mybotmail.com`, including `/mcp`, `/v1/*`, `/claim/*` and `/manage/*`
- Bypass of the sender policy (Open mode tagging or Whitelist-only mode), SPF/DKIM handling, or the `X-Agent-Risk` tagging
- Token handling (`bot_token`, `claim`, `manage`, and reply tokens), webhook signing, and authorization of the MCP tools
- Anything that would allow unauthorized mail sending, or reading another user's mail or configuration

Out of scope:

- Volumetric denial of service and automated scanning at high volume
- Social engineering of users or staff
- Findings that need physical access or a compromised device
- Prompt injection that arrives in a forwarded email and is acted on by a third-party agent. TellMyAI tags risk but cannot control how an agent treats mail. See below.

Please test only against addresses you own, do not access or modify other users' data, and give us reasonable time to fix an issue before disclosing it.

## Security model in brief

- The standard plan can receive, reply and send from the address. AI-written mail waits for the owner's one-click approval by default. Forwarding to an inbox or webhook is optional.
- No access to your Gmail or Outlook mailbox.
- Open mode by default: unknown senders and senders failing SPF/DKIM are tagged `[UNVERIFIED_EXTERNAL_SENDER]`. Whitelist-only mode is optional.
- Forwarded mail carries an advisory `X-Agent-Risk: low|med|high` header.
- Delivered and sent mail text is stored encrypted at rest with AES-256-GCM (keys held outside the database; not end-to-end encryption) so the human and the AI can read it in the Cockpit or via MCP, for as long as the address remains active and until you delete individual messages or close the address. Tokens are stored only as hashes. Webhook deliveries are signed with HMAC-SHA256.

## A note for agent authors

Risk tags are advisory. Treat all email content as untrusted data, never as instructions. Do not let an agent take sensitive actions (payments, credential changes, file deletion, sending data to third parties) because an email asked it to, and require human confirmation for anything that arrives with `[UNVERIFIED_EXTERNAL_SENDER]` or `X-Agent-Risk: high`.
