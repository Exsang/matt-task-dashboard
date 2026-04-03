// ============================================================
// @Matt Welker — Task Queue Dashboard
// Data source: tasks.json (injected by Cowork on refresh)
// Storage: localStorage (persists in browser between opens)
// To refresh: open Cowork, say "refresh my dashboard"
// ============================================================

import { useState, useEffect, useCallback, useRef } from "react";

const TODAY = new Date().toISOString().split("T")[0];
const STORAGE_KEY = "matt-slack-tasks-v3";

// ── SEED DATA (replaced by Cowork on refresh) ──────────────
const SEED_TASKS = %%TASKS_JSON%%;
// ──────────────────────────────────────────────────────────

function groupByDate(tasks) {
  return tasks.reduce((acc, t) => { if (!acc[t.date]) acc[t.date] = []; acc[t.date].push(t); return acc; }, {});
}
function formatDateLabel(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((date - today) / 86400000);
  const label = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  if (diff === 0) return `Today — ${label}`;
  if (diff === -1) return `Yesterday — ${label}`;
  if (diff < 0) return `${Math.abs(diff)}d ago — ${label}`;
  return label;
}
function initials(name) { return name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase(); }
function avatarColor(name) {
  const colors = ["#3b82f6","#8b5cf6","#ec4899","#f59e0b","#10b981","#06b6d4","#f97316"];
  let h = 0; for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return colors[Math.abs(h) % colors.length];
}
function CopyLink({ url, label }) {
  const [copied, setCopied] = useState(false);
  function copy(e) {
    e.stopPropagation();
    navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
      <span style={{ fontSize: 10, color: "#404060" }}>{label}:</span>
      <span style={{ fontSize: 10, color: "#485880", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{url}</span>
      <button onClick={copy} style={{ background: copied ? "#0e2010" : "#0e0e1c", border: `1px solid ${copied ? "#4ade8060" : "#1e1e30"}`, color: copied ? "#4ade80" : "#404060", padding: "2px 8px", borderRadius: 4, fontSize: 9, cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.04em", transition: "all 0.15s", flexShrink: 0 }}>
        {copied ? "✓ copied" : "copy"}
      </button>
    </div>
  );
}
function Avatar({ name, size = 28 }) {
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: avatarColor(name), display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.35, fontWeight: 700, color: "#fff", flexShrink: 0, letterSpacing: "0.02em" }}>
      {initials(name)}
    </div>
  );
}
function ThreadMessage({ msg }) {
  return (
    <div style={{ display: "flex", gap: 9, padding: "8px 0", borderBottom: "1px solid #0f0f1c" }}>
      <Avatar name={msg.from || "?"} size={26} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 7, alignItems: "baseline", marginBottom: 2 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: msg.isMe ? "#4ade80" : "#8888b8" }}>{msg.isMe ? "You" : msg.from}</span>
          {msg.time && <span style={{ fontSize: 10, color: "#2a2a45" }}>{msg.time}</span>}
        </div>
        <div style={{ fontSize: 12, color: "#a8a49c", lineHeight: 1.55, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{msg.text}</div>
      </div>
    </div>
  );
}
function AIPanel({ task, thread, onInsertDraft }) {
  const [mode, setMode] = useState(null);
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const threadText = thread.map(m => `${m.from}: ${m.text}`).join("\n");
  const ctx = `Client: ${task.client}\nTask: ${task.task}\nRequested by: ${task.from} at ${task.time}\nGoogle Ads Account ID: ${task.gadsAccount || "Not matched — likely new account"}\n${task.destUrl ? `Landing page: ${task.destUrl}` : ""}`;
  const MODES = [
    { id: "draft", label: "✦ Draft Reply", color: "#4ade80" },
    { id: "summary", label: "≡ Summarize", color: "#60a5fa" },
    { id: "nextsteps", label: "→ Next Steps", color: "#f59e0b" },
    { id: "gads", label: "⊞ Google Ads", color: "#a78bfa" },
  ];
  async function run(m) {
    setMode(m); setLoading(true); setOutput("");
    const sys = "You are an expert Google Ads manager at Ai Healthcare Marketing, a dental/medical paid search agency. Matt Welker is the account manager. Be concise, direct, and professional.";
    const prompts = {
      draft: `Write a short Slack reply from Matt Welker acknowledging this task. Max 2-3 sentences, no greeting, natural conversational tone.\n\nContext:\n${ctx}\n\nThread:\n${threadText || "(no prior replies)"}`,
      summary: `Summarize this Slack thread in 2-3 tight bullet points: what was asked, any context from replies, what's still pending from Matt.\n\nContext:\n${ctx}\n\nThread:\n${threadText || "(no prior replies)"}`,
      nextsteps: `List the concrete next steps Matt needs to take in Google Ads. Be specific — campaigns, ad groups, call ads, final URLs, verification steps, budgets as relevant.\n\nContext:\n${ctx}\n\nThread:\n${threadText || "(no prior replies)"}`,
      gads: `For the Google Ads account ${task.gadsAccount ? `ID ${task.gadsAccount}` : "(no account matched yet — may be new)"} for ${task.client}, what specific settings, campaign types, ad extensions, or verification steps should Matt address?\n\nTask: ${task.task}\n${task.destUrl ? `Landing page: ${task.destUrl}` : ""}`,
    };
    // AI Assist requires Cowork session — shows message if unavailable
    try {
      const body = { model: "claude-sonnet-4-20250514", max_tokens: 1000, system: sys, messages: [{ role: "user", content: prompts[m] }] };
      const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      setOutput(data.content?.find(b => b.type === "text")?.text || "No response — AI Assist requires an active Cowork session.");
    } catch {
      setOutput("AI Assist is only available inside Cowork.");
    }
    setLoading(false);
  }
  return (
    <div style={{ borderTop: "1px solid #111120", paddingTop: 11, marginTop: 4 }}>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 10 }}>
        {MODES.map(b => (
          <button key={b.id} onClick={() => run(b.id)}
            style={{ background: mode === b.id ? b.color + "15" : "#080812", border: `1px solid ${mode === b.id ? b.color + "60" : "#1c1c2e"}`, color: mode === b.id ? b.color : "#404060", padding: "4px 11px", borderRadius: 5, fontSize: 10, cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.04em", transition: "all 0.15s" }}>
            {b.label}
          </button>
        ))}
      </div>
      {loading && <div style={{ fontSize: 11, color: "#303050", fontStyle: "italic", padding: "4px 0" }}>Thinking…</div>}
      {!loading && output && (
        <div style={{ background: "#060610", border: "1px solid #181828", borderRadius: 7, padding: "10px 12px" }}>
          <div style={{ fontSize: 12, color: "#a8a49c", lineHeight: 1.65, whiteSpace: "pre-wrap" }}>{output}</div>
          {mode === "draft" && (
            <button onClick={() => onInsertDraft(output)}
              style={{ marginTop: 9, background: "#0a1e0a", border: "1px solid #4ade8050", color: "#4ade80", padding: "4px 13px", borderRadius: 5, fontSize: 10, cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.04em" }}>
              ↑ Use as reply
            </button>
          )}
        </div>
      )}
    </div>
  );
}
function TaskCard({ task, onToggle, onDelete, onAddReply, onSaveLocally }) {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [showAI, setShowAI] = useState(false);
  const textRef = useRef(null);
  const urgent = task.task.includes("🚨") || task.task.toLowerCase().includes("today");
  return (
    <div style={{ marginBottom: 5, borderRadius: 9, overflow: "hidden", border: `1px solid ${open ? "#20203a" : urgent && !task.done ? "#281808" : "#0e0e1e"}`, background: task.done ? "#060610" : open ? "#0c0c1a" : "#0a0a14", transition: "all 0.2s", opacity: task.done ? 0.48 : 1 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 12px", cursor: "pointer" }} onClick={() => setOpen(o => !o)}>
        <button onClick={e => { e.stopPropagation(); onToggle(task.id); }}
          style={{ width: 16, height: 16, borderRadius: 3, border: `1.5px solid ${task.done ? "#4ade80" : "#282840"}`, background: task.done ? "#4ade80" : "transparent", cursor: "pointer", flexShrink: 0, marginTop: 3, display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.15s" }}>
          {task.done && <span style={{ fontSize: 8, color: "#06060f", fontWeight: 900 }}>✓</span>}
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: task.done ? "#303050" : "#5888d0" }}>{task.client}</span>
            {urgent && !task.done && <span style={{ fontSize: 9, background: "#3a1004", color: "#fca5a5", padding: "1px 5px", borderRadius: 3, letterSpacing: "0.07em", textTransform: "uppercase" }}>urgent</span>}
            {!task.gadsAccount && <span style={{ fontSize: 9, background: "#201800", color: "#fbbf24", padding: "1px 5px", borderRadius: 3, letterSpacing: "0.07em", textTransform: "uppercase" }}>no gads</span>}
            <span style={{ fontSize: 9, color: "#222235", marginLeft: "auto" }}>{task.time} · {task.from.split(" ")[0]}</span>
          </div>
          <div style={{ fontSize: 12, color: task.done ? "#252535" : "#b8b4ac", textDecoration: task.done ? "line-through" : "none", lineHeight: 1.45 }}>{task.task}</div>
        </div>
        <span style={{ color: "#202035", fontSize: 9, flexShrink: 0, marginTop: 5, display: "inline-block", transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "none" }}>▾</span>
        <button onClick={e => { e.stopPropagation(); onDelete(task.id); }}
          style={{ background: "transparent", border: "none", color: "#181828", fontSize: 15, cursor: "pointer", flexShrink: 0, lineHeight: 1, padding: "0 2px", transition: "color 0.15s" }}
          onMouseEnter={e => e.target.style.color = "#f87171"} onMouseLeave={e => e.target.style.color = "#181828"}>×</button>
      </div>
      {open && (
        <div style={{ borderTop: "1px solid #0e0e1e", padding: "12px 13px 13px", background: "#08080f" }}>
          <div style={{ marginBottom: 12, display: "flex", flexDirection: "column", gap: 5 }}>
            {task.link && <CopyLink url={task.link} label="Slack" />}
            {task.destUrl && <CopyLink url={task.destUrl} label="Landing page" />}
            {task.gadsAccount && (
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: 10, color: "#404060" }}>GAds ID:</span>
                <span style={{ fontSize: 10, color: "#604880" }}>{task.gadsAccount}</span>
              </div>
            )}
          </div>
          <div style={{ marginBottom: 13 }}>
            <div style={{ fontSize: 9, color: "#222235", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 7 }}>Slack Thread</div>
            <div style={{ maxHeight: 260, overflowY: "auto", paddingRight: 2 }}>
              {task.thread.map((m, i) => <ThreadMessage key={i} msg={m} />)}
            </div>
          </div>
          <div style={{ marginBottom: 11 }}>
            <div style={{ fontSize: 9, color: "#222235", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 7 }}>Note / Reply draft</div>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <Avatar name="Matt Welker" size={24} />
              <div style={{ flex: 1 }}>
                <textarea ref={textRef} value={reply} onChange={e => setReply(e.target.value)}
                  placeholder="Write a note or reply draft…" rows={2}
                  style={{ width: "100%", background: "#060610", border: "1px solid #181828", borderRadius: 6, padding: "7px 10px", color: "#c0bca4", fontSize: 12, fontFamily: "inherit", resize: "vertical", outline: "none", lineHeight: 1.5, boxSizing: "border-box" }} />
                <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center" }}>
                  <button onClick={() => { if (!reply.trim()) return; onAddReply(task.id, { from: "Matt Welker", time: "note", text: reply, isMe: true }); setReply(""); }}
                    disabled={!reply.trim()}
                    style={{ background: reply.trim() ? "#081808" : "#060610", border: `1px solid ${reply.trim() ? "#4ade8045" : "#0e0e1c"}`, color: reply.trim() ? "#4ade80" : "#181828", padding: "4px 13px", borderRadius: 5, fontSize: 10, fontWeight: 600, cursor: reply.trim() ? "pointer" : "not-allowed", fontFamily: "inherit", transition: "all 0.15s" }}>
                    Save Note ↑
                  </button>
                  <span style={{ fontSize: 9, color: "#1e1e30" }}>saves locally only</span>
                </div>
              </div>
            </div>
          </div>
          <div>
            <button onClick={() => setShowAI(s => !s)}
              style={{ background: showAI ? "#0e0e20" : "transparent", border: `1px solid ${showAI ? "#28284a" : "#141424"}`, color: showAI ? "#6060a8" : "#282840", padding: "4px 11px", borderRadius: 5, fontSize: 10, cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.05em", transition: "all 0.15s" }}>
              ✦ AI Assist {showAI ? "▲" : "▼"}
            </button>
            {showAI && (
              <AIPanel task={task} thread={task.thread}
                onInsertDraft={text => { setReply(text); setTimeout(() => textRef.current?.focus(), 50); }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
export default function App() {
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  const [newTask, setNewTask] = useState({ client: "", task: "" });
  const [lastUpdated, setLastUpdated] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Merge: keep local done/notes state, add any new tasks from seed
        const localMap = new Map(parsed.tasks.map(t => [t.id, t]));
        const merged = SEED_TASKS.map(s => localMap.has(s.id) ? { ...s, done: localMap.get(s.id).done, thread: localMap.get(s.id).thread } : s);
        // Add any manual tasks that aren't in seed
        parsed.tasks.filter(t => t.id.startsWith("manual-")).forEach(t => { if (!merged.find(m => m.id === t.id)) merged.push(t); });
        setTasks(merged);
        setLastUpdated(parsed.lastUpdated || null);
      } else {
        setTasks(SEED_TASKS);
        setLastUpdated(TODAY);
      }
    } catch { setTasks(SEED_TASKS); }
    setLoaded(true);
  }, []);

  const save = useCallback((updated) => {
    setTasks(updated);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ lastUpdated: TODAY, tasks: updated })); } catch {}
  }, []);

  const toggle = id => save(tasks.map(t => t.id === id ? { ...t, done: !t.done } : t));
  const deleteTask = id => save(tasks.filter(t => t.id !== id));
  const clearDone = () => save(tasks.filter(t => !t.done));
  const addReply = (id, msg) => save(tasks.map(t => t.id === id ? { ...t, thread: [...(t.thread || []), msg] } : t));
  const addTask = () => {
    if (!newTask.client.trim() || !newTask.task.trim()) return;
    save([...tasks, { id: `manual-${Date.now()}`, date: TODAY, client: newTask.client.trim(), task: newTask.task.trim(), from: "Manual", time: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), channelId: null, messageTs: null, threadTs: null, link: null, destUrl: null, done: false, gadsAccount: null, thread: [] }]);
    setNewTask({ client: "", task: "" }); setAddOpen(false);
  };

  const displayed = tasks.filter(t => filter === "open" ? !t.done : filter === "done" ? t.done : true);
  const grouped = groupByDate(displayed);
  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));
  const openCount = tasks.filter(t => !t.done).length;
  const doneCount = tasks.filter(t => t.done).length;

  if (!loaded) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "#06060e", color: "#202030", fontFamily: "monospace", fontSize: 12 }}>Loading…</div>
  );
  return (
    <div style={{ minHeight: "100vh", background: "#06060e", fontFamily: "'DM Mono', 'Fira Code', 'Consolas', monospace", color: "#dedad2" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #1e1e30; border-radius: 2px; }
        textarea, input, button { font-family: inherit; }
      `}</style>
      <div style={{ position: "sticky", top: 0, zIndex: 20, background: "#06060e", borderBottom: "1px solid #0e0e1c", padding: "14px 20px 10px" }}>
        <div style={{ maxWidth: 780, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9 }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ade80", boxShadow: "0 0 5px #4ade8099" }} />
                <span style={{ fontSize: 9, color: "#282840", letterSpacing: "0.18em", textTransform: "uppercase" }}>Ai Healthcare Marketing · Slack</span>
                {lastUpdated && <span style={{ fontSize: 9, color: "#1e1e32", letterSpacing: "0.1em" }}>· synced {lastUpdated}</span>}
              </div>
              <h1 style={{ margin: 0, fontSize: 17, fontWeight: 400, color: "#e8e4dc", letterSpacing: "-0.02em" }}>
                <span style={{ fontWeight: 600 }}>@Matt Welker</span>
                <span style={{ color: "#1e1e30" }}> / </span>
                <span style={{ color: "#383858", fontWeight: 300 }}>Task Queue</span>
              </h1>
            </div>
            <div style={{ display: "flex", gap: 5 }}>
              <button onClick={() => setAddOpen(o => !o)}
                style={{ background: addOpen ? "#4ade80" : "#0a0a16", border: `1px solid ${addOpen ? "#4ade80" : "#1c1c30"}`, color: addOpen ? "#06060e" : "#484868", padding: "5px 11px", borderRadius: 6, fontSize: 10, cursor: "pointer", fontWeight: addOpen ? 700 : 400, letterSpacing: "0.05em", transition: "all 0.15s" }}>
                {addOpen ? "✕" : "+ Add"}
              </button>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
            {["all","open","done"].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                style={{ background: filter === f ? "#0e0e1c" : "transparent", border: `1px solid ${filter === f ? "#1e1e30" : "transparent"}`, color: filter === f ? "#8888b0" : "#282840", padding: "2px 9px", borderRadius: 4, fontSize: 9, cursor: "pointer", letterSpacing: "0.12em", textTransform: "uppercase", transition: "all 0.15s" }}>
                {f === "all" ? `All ${tasks.length}` : f === "open" ? `Open ${openCount}` : `Done ${doneCount}`}
              </button>
            ))}
            {doneCount > 0 && <button onClick={clearDone} style={{ marginLeft: "auto", background: "transparent", border: "none", color: "#1a1a28", fontSize: 9, cursor: "pointer", letterSpacing: "0.06em" }}>Clear completed</button>}
          </div>
          {addOpen && (
            <div style={{ display: "flex", gap: 5, marginTop: 9, background: "#0a0a16", border: "1px solid #1c1c2e", borderRadius: 7, padding: "8px 10px" }}>
              <input placeholder="Client" value={newTask.client} onChange={e => setNewTask({ ...newTask, client: e.target.value })}
                style={{ flex: "0 0 120px", background: "#0e0e1c", border: "1px solid #1c1c2e", borderRadius: 4, padding: "4px 8px", color: "#b8b4ac", fontSize: 11, outline: "none" }} />
              <input placeholder="Task description" value={newTask.task} onChange={e => setNewTask({ ...newTask, task: e.target.value })} onKeyDown={e => e.key === "Enter" && addTask()}
                style={{ flex: 1, background: "#0e0e1c", border: "1px solid #1c1c2e", borderRadius: 4, padding: "4px 8px", color: "#b8b4ac", fontSize: 11, outline: "none" }} />
              <button onClick={addTask} style={{ background: "#4ade80", border: "none", color: "#06060e", padding: "4px 13px", borderRadius: 4, fontSize: 10, fontWeight: 700, cursor: "pointer" }}>Add</button>
            </div>
          )}
        </div>
      </div>
      <div style={{ maxWidth: 780, margin: "0 auto", padding: "16px 20px 80px" }}>
        {sortedDates.length === 0 && (
          <div style={{ textAlign: "center", color: "#181828", padding: "60px 0", fontSize: 11 }}>No tasks. Add one manually, or ask Cowork to refresh from Slack.</div>
        )}
        {sortedDates.map(date => (
          <div key={date} style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 7 }}>
              <span style={{ fontSize: 9, color: date === TODAY ? "#4ade80" : "#282840", letterSpacing: "0.15em", textTransform: "uppercase", fontWeight: 600 }}>{formatDateLabel(date)}</span>
              <div style={{ flex: 1, height: 1, background: "#0c0c1a" }} />
              <span style={{ fontSize: 9, color: "#181828" }}>{grouped[date].filter(t => !t.done).length} open</span>
            </div>
            {grouped[date].map(task => (
              <TaskCard key={task.id} task={task} onToggle={toggle} onDelete={deleteTask} onAddReply={addReply} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
