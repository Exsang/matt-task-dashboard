# Matt Welker — Task Dashboard: Full Context Handoff

## What this is
A personal Slack task queue dashboard for @Matt Welker at AI Healthcare Marketing.
It surfaces all Slack @mentions directed at Matt, grouped by date, with task tracking,
thread viewing, note-taking, and AI assist buttons (Draft Reply, Summarize, Next Steps, Google Ads).

---

## Files (all in the same folder as this document)

| File | Purpose |
|------|---------|
| `matt-task-dashboard.jsx` | The React dashboard UI |
| `tasks.json` | Persistent task data — source of truth |
| `DASHBOARD-README.md` | Workflow notes |
| `HANDOFF.md` | This file |

---

## How the data flow works

```
Slack (@Matt mentions)
        ↓
  [Cowork or Claude Code reads via Slack MCP]
        ↓
   tasks.json  ←→  localStorage (browser state: done/notes)
        ↓
  matt-task-dashboard.jsx (React artifact rendered in Claude Desktop)
```

- `tasks.json` is the persistent store — updated by any Claude interface with Slack MCP access
- `localStorage` (key: `matt-slack-tasks-v3`) stores done/undone state and local notes in the browser
- On load, the dashboard merges both: seed data from `tasks.json` + done state from `localStorage`
- Manual tasks (added via the "+ Add" button) are stored in `localStorage` only with `id` prefix `manual-`

---

## tasks.json schema

```json
{
  "lastUpdated": "YYYY-MM-DD",
  "tasks": [
    {
      "id": "task-{messageTs_without_dot}",
      "date": "YYYY-MM-DD",
      "client": "Client Name",
      "task": "Human-readable task description",
      "from": "Sender Full Name",
      "time": "8:15 AM",
      "channelId": "C0A2BDDTD6E",
      "messageTs": "1774883700.811499",
      "threadTs": "1774883700.811499",
      "link": "https://aihealthcaremarketing.slack.com/archives/...",
      "destUrl": "https://landing-page-url.com or null",
      "done": false,
      "gadsAccount": "1978716609 or null",
      "thread": [
        { "from": "Name", "time": "8:15 AM", "text": "Message text", "isMe": false }
      ]
    }
  ]
}
```

**Key fields:**
- `gadsAccount` — Google Ads account ID (10-digit string). Set to `null` if unknown/new client. Dashboard shows a yellow "no gads" badge when null.
- `done` — always `false` in the JSON; actual done state lives in `localStorage`
- `threadTs` — used for Slack thread reply context. Usually same as `messageTs` unless it's a reply to an older thread.
- `id` — must be unique. Convention: `task-{messageTs without the dot}` for Slack-sourced tasks, `manual-{Date.now()}` for manually added.

---

## Known Slack channels

| Channel ID | Purpose |
|------------|---------|
| `C0A2BDDTD6E` | Group DM: Luca Cornelisse, Matt Welker, Joannah Maglacion |
| `C0A5B64V31N` | Another team channel (Jesus, Matt, Joannah, Luca) |

---

## Key people

| Name | Slack ID | Role |
|------|----------|------|
| Matt Welker | `U09FWA9BZPE` | Account Manager (the user) |
| Joannah Maglacion | `U09JGCFA266` | Assigns tasks to Matt |
| Luca Cornelisse | `U06L61S5YAD` | Account Manager / Director |
| Jesus | unknown | Meta ads manager |

---

## Known Google Ads account IDs

| Client | GAds Account ID |
|--------|----------------|
| Parker Prostho / Prosthodontics | 1978716609 |
| Aria Smile | 7844922943 |
| River Village | 5482696446 |
| Blue Bridge Dental | 3616308723 |
| Parker Prosthodontics (same as above) | 1978716609 |
| White Tulips Dentistry | 8794018458 |
| GT | 6489545996 |
| Prosper Health | null (new client) |

---

## How to refresh tasks (pull new Slack @mentions)

### From Cowork
Say: "refresh my dashboard" — Cowork reads tasks.json, searches Slack for new @Matt Welker mentions, merges, saves tasks.json, re-renders dashboard. ~5 tool calls.

### From Claude Code
Claude Code can do the same if the Slack MCP is configured. Steps:
1. Read `tasks.json` to get `lastUpdated` date and existing task IDs
2. Search Slack for `@U09FWA9BZPE` mentions after `lastUpdated`
3. For each new mention, extract fields per schema above
4. Merge into tasks array (skip any `id` already present)
5. Update `lastUpdated` to today
6. Write back to `tasks.json`

No need to re-render the JSX — Cowork will inject the updated data next time it renders.

---

## How the JSX injects data

The dashboard JSX has a placeholder line:
```js
const SEED_TASKS = %%TASKS_JSON%%;
```

When Cowork renders it, it replaces `%%TASKS_JSON%%` with the actual JSON array from `tasks.json`.
If Claude Code is updating the JSX directly, replace that placeholder with the actual tasks array inline.

Alternatively, Claude Code can just update `tasks.json` and leave the JSX alone — Cowork handles injection.

---

## Dashboard features

- **Task cards** — expandable, show client, task, urgency badge, no-GAds badge, time/sender
- **Check to complete** — toggles done state in localStorage
- **Delete** — removes from localStorage (won't return on next Cowork refresh unless still in tasks.json)
- **Note / reply draft** — saved locally in the thread array in localStorage
- **AI Assist panel** — 4 buttons: Draft Reply, Summarize, Next Steps, Google Ads. Calls Anthropic API directly (requires Cowork session for auth)
- **+ Add** — manually add a task (localStorage only, `manual-` prefix)
- **Filter** — All / Open / Done
- **Clear completed** — removes done tasks from localStorage
- **Sync date** — shown in header, from `tasks.json.lastUpdated`

---

## What currently doesn't work outside Cowork

| Feature | Cowork | Claude Code | Standalone browser |
|---------|--------|-------------|-------------------|
| View tasks | ✅ | ❌ (no renderer) | ✅ if served locally |
| Mark done / notes | ✅ | ❌ | ✅ |
| Pull new Slack tasks | ✅ | ✅ (with Slack MCP) | ❌ |
| AI Assist buttons | ✅ | ❌ | ❌ (needs API key) |
| Update tasks.json | ✅ | ✅ | ❌ |

---

## Suggested next improvements (for Claude Code)

1. **Build a standalone HTML version** — convert JSX to a single `dashboard.html` that works by double-clicking. No server needed. AI Assist would be disabled but task viewing/checking would work.
2. **Auto-refresh script** — a Node.js or Python script Claude Code can run that pulls Slack and updates tasks.json on a schedule (e.g., every morning).
3. **Slack MCP setup in Claude Code** — add the Slack MCP to `~/.claude/claude_desktop_config.json` so Claude Code can pull mentions directly.
4. **Two-way sync** — when Matt marks a task done in the dashboard, optionally post a Slack reply confirming it.

---

## Current tasks.json state (as of 2026-04-03)

10 tasks from 2026-03-30, all `done: false`. Clients: Parker Prostho, Aria Smile, River Village, Parker Prosthodontics (×2), Blue Bridge Dental, Prosper Health, White Tulips Dentistry, GT, River Village (×2).

Full data is in `tasks.json` in this same folder.
