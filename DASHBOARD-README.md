# @Matt Welker — Task Queue Dashboard

## Files
- `matt-task-dashboard.jsx` — the dashboard UI (open this in Cowork)
- `tasks.json` — your persistent task data (updated by Cowork on refresh)

## How it works
- Task data lives in `tasks.json` in this folder (persists between sessions)
- Done/undone state and notes are also saved in your browser's localStorage
- On refresh, Cowork reads tasks.json, pulls only NEW Slack mentions, merges them, and saves back

## Daily workflow
1. Open Cowork
2. Say: **"refresh my dashboard"**
3. Cowork reads tasks.json + pulls new Slack @mentions → updates tasks.json → renders dashboard
4. ~5 tool calls total, no AI generation needed

## To mark tasks done / add notes
- Check the box on any task card to mark done
- Open a card and write a note in the reply box — saved locally in your browser

## To reset / clear old data
- Say: "clear completed tasks from my dashboard"
- Cowork will filter tasks.json and re-render

## Cost estimate per refresh
- Read tasks.json: 1 call
- Search Slack for new @mentions: 2-3 calls
- Merge + save: 1 call
- Render dashboard: 1 call
- **Total: ~5 calls** (vs. full rebuild = same, but no AI thinking required)
