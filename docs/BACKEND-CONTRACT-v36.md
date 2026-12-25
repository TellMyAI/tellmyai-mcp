> **ARCHIVED: internal working note from 2026-12-24. Not current product documentation and not part of the npm package.**
> It records what the MCP v2 draft expected from the backend before v36 shipped. Current documentation: [README.md](../README.md) and [SECURITY.md](../SECURITY.md).
>
> Outdated points below: the "No email-body storage" wording, and the assumption that a bot can only read mail bodies through forwarding. Today mail is stored encrypted at rest with AES-256-GCM (keys held outside the database; not end-to-end encryption) and kept until the owner deletes a message or closes the address. Forwarding is optional, and the standard ($0) plan can reply and send.

# Backend contract: what the MCP v2 draft expects from TellMyAI v36

Checked read-only against the v36 working copy on 2026-12-24 (~11:40 CET), which is still being changed by the cockpit/mail task. Re-check before connecting.

Auth for alias endpoints: `Authorization: Bearer <bot_token>` (same token as today). Errors keep today's JSON shape `{error, code, message, fix, status}`.

| # | Endpoint | Used by | Request | Response used by MCP | State in v36 working copy |
|---|---|---|---|---|---|
| 1 | `POST /v1/aliases/reserve` | `create_mailbox` | `{handle?, domain?, forward_to?, owner_email?, bot_label?}` + `Idempotency-Key` | `201 {address, status, bot_token, claim_url_absolute, expires_at}` | Works, **but `handle` is still required**. Ask: make `handle` optional and let the server pick a free generated handle (the MCP generates one client-side today, so it works, but server-side is cleaner). `forward_to` is already optional. |
| 2 | Claim page `/claim/<t>` -> approve | human handoff | one click | after approve, land in the Cockpit of the same address | If no `forward_to` was set, approve fails with `DESTINATION_REQUIRED`. Ask: allow Cockpit-only mailboxes (human + bot share the Cockpit, no external destination). |
| 3 | `GET /v1/aliases/{alias}/status` | `get_mailbox_status` | - | `{status, claimed, paused, forward_to, sender_mode}` | Works. |
| 4 | `GET /v1/aliases/{alias}/send-settings` | `get_mailbox_status` | - | `{plan, bot_send_mode, sending_available, limits, pending_drafts}` | Present in v36. |
| 5 | `POST /v1/aliases/{alias}/send` | `send_email`, `reply_email` (numeric Inbox row id) | `{to, subject, body, reply_to?, in_reply_to?, reply_to_event_id?, draft?}`; one recipient, plain text, no cc/bcc | `200 {status:"sent", message_id, remaining_today}` or `200 {status:"awaiting_approval", draft_id, cockpit_url, expires_at}`; `403 BOT_SEND_OFF`; `409 NOT_CLAIMED`; `429 OUTBOUND_RATE_LIMITED {retry_after}` | Present in v36 (`src/send.ts`). |
| 6 | `GET /v1/aliases/{alias}/messages?folder=inbox\|sent\|all&limit=&unread_only=&since=` | `list_messages` | - | `{messages:[{id, direction, from, to, subject, date, unread}], next_cursor}` | **Missing.** Proposal: expose the Cockpit Inbox metadata (`airlock_events`: id, direction, peer, subject, status, ts) to the bot token. Metadata only (v36 working-copy note). |
| 7 | `GET /v1/aliases/{alias}/messages/{id}` | `get_message` | - | metadata + `reply_token?` + body if available | **Missing.** See privacy decision. |
| 8 | Human Cockpit link | handoff | - | Before approval the claim link works. After approval the bot never gets a Cockpit link (the manage token goes only to the human). | Proposal: the claim page redirects into the Cockpit after approval, so `human_cockpit_url` = claim link stays the one-click handoff. |

Until 6 and 7 exist, `list_messages` / `get_message` return a clear `NOT_AVAILABLE_ON_SERVER` message that points to the forwarding inbox/webhook or the Cockpit.

## Privacy decision needed (HU)

At the time of this note, a bot could only read mail bodies if the mail was forwarded to its own inbox or webhook. For a bot without a forwarding inbox to read bodies through MCP, the backend must keep content somewhere:

- **A. Metadata only (recommended to start):** `list_messages` returns sender, subject, time, status. Bodies stay with the forwarding destination or the human. This was the metadata-only option under discussion at the time.
- **B. Short-lived encrypted buffer:** keep inbound content encrypted until the bot or human fetches it, or for a short TTL, then delete. Needed legal/privacy review at the time. The shipped design stores mail encrypted at rest with AES-256-GCM.

## Remote MCP (`https://tellmyai.com/mcp`)

v36 adds `send_email` to the hosted server. For zero-config remote clients (for example ChatGPT connectors), the hosted server would also need `create_mailbox` and to remember the mailbox within the MCP session (`mcp-session-id` is already issued at initialize), because remote clients cannot store a local credential file. The stdio package solves this locally.
