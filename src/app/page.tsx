"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, Bot, BrainCircuit, Check, ChevronRight, Clock, Cpu, Database, Download,
  FileSearch, FileText, FlaskConical, FolderKanban, Globe, HardDrive, KeyRound, Layers,
  LayoutDashboard, Link2, Menu, Mic, Play, Plug, Plus, RefreshCw, Search, Send, Settings,
  Shield, Sparkles, Terminal, Trash2, Upload, Workflow, X, Zap,
} from "lucide-react";
import UltronCore, { type CoreState } from "@/components/UltronCore";
import { AGENTS, routeToAgent, type AgentDef } from "@/lib/agents";
import { analyzeText, classifyFile, extractPdfText, hashFile, summarize } from "@/lib/text";
import {
  emptyState, fmtTime, uid, type Automation, type Project, type UltronState, type ViewId,
} from "@/lib/types";

const NAV: { id: ViewId; label: string; icon: React.ElementType }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "intelligence", label: "ULTRON Intelligence", icon: BrainCircuit },
  { id: "agents", label: "Agents", icon: Bot },
  { id: "browser", label: "Browser", icon: Globe },
  { id: "workspace", label: "Workspace", icon: Layers },
  { id: "files", label: "File Intelligence", icon: FileSearch },
  { id: "research", label: "Research", icon: FlaskConical },
  { id: "automations", label: "Automations", icon: Workflow },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "integrations", label: "Integrations", icon: Plug },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "settings", label: "Settings", icon: Settings },
];

const GOOGLE_SERVICES = [
  { name: "Google Drive", scopes: ["drive.readonly", "drive.file"], use: "Search, read and organize your files" },
  { name: "Gmail", scopes: ["gmail.readonly", "gmail.compose", "gmail.send"], use: "Search, summarize, draft; send only after your confirmation" },
  { name: "Google Calendar", scopes: ["calendar.readonly", "calendar.events"], use: "Read events, create and update schedules" },
  { name: "Google Docs", scopes: ["documents"], use: "Create, read and edit documents" },
  { name: "Google Sheets", scopes: ["spreadsheets"], use: "Read, analyze and update spreadsheets" },
  { name: "Google Tasks", scopes: ["tasks"], use: "Read and manage task lists" },
  { name: "Google Contacts", scopes: ["contacts.readonly"], use: "Search and read contacts" },
];

interface IntegrationStatus {
  ai: { configured: boolean; provider: string | null; model: string | null };
  google: { configured: boolean };
  database: { configured: boolean };
}

const LS_KEY = "ultron-one-v1";

export default function UltronOne() {
  const [view, setView] = useState<ViewId>("overview");
  const [state, setState] = useState<UltronState>(emptyState);
  const [loaded, setLoaded] = useState(false);
  const [coreState, setCoreState] = useState<CoreState>("idle");
  const [command, setCommand] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [notice, setNotice] = useState("");
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) setState({ ...emptyState, ...JSON.parse(raw) });
    } catch { /* corrupted local data -> start clean */ }
    setLoaded(true);
    fetch("/api/status").then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(LS_KEY, JSON.stringify(state));
  }, [state, loaded]);

  const flash = (msg: string) => { setNotice(msg); setTimeout(() => setNotice(""), 4200); };

  const update = useCallback((fn: (s: UltronState) => UltronState, activity?: string, type = "system") => {
    setState((s) => {
      const next = fn(s);
      if (activity) {
        next.activity = [{ id: uid(), time: Date.now(), type, text: activity }, ...next.activity].slice(0, 400);
      }
      return next;
    });
  }, []);

  const speak = useCallback((text: string) => {
    if (!stateRef.current.settings.voiceReplies) return;
    const browserSpeak = () => {
      if (typeof speechSynthesis === "undefined") return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.slice(0, 300));
      u.rate = 1.02; speechSynthesis.speak(u);
    };
    // Groq Orpheus TTS for English replies; browser voice for Bengali/other scripts.
    if (/[\u0980-\u09FF]/.test(text)) { browserSpeak(); return; }
    fetch("/api/voice/speech", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 1000) }) })
      .then(async (r) => {
        if (!r.ok) throw new Error("tts unavailable");
        const url = URL.createObjectURL(await r.blob());
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
      })
      .catch(browserSpeak);
  }, []);

  /* ---------------- Agent execution (real local tools) ---------------- */
  const executeAgentTool = useCallback((agent: AgentDef, task: string): string => {
    const s = stateRef.current;
    const clean = task.replace(new RegExp(`^(${agent.name}|${agent.id})[:\\s-]*`, "i"), "").trim() || task;
    switch (agent.id) {
      case "research": {
        update((st) => ({ ...st, research: [{ id: uid(), title: clean.slice(0, 90), url: "", note: "Created by Research Agent. Add source URLs to build the brief.", summary: "", addedAt: Date.now() }, ...st.research] }),
          `Research Agent opened a research brief: ${clean.slice(0, 70)}`, "agent");
        return `Research brief created for “${clean}”. Open Research to add sources; web search activates when a search/AI provider is configured.`;
      }
      case "pm": {
        const name = clean.replace(/^(create|new|add)\s+(project\s+)?/i, "").slice(0, 70) || "Untitled project";
        update((st) => ({ ...st, projects: [{ id: uid(), name, description: "", status: "active", createdAt: Date.now(), tasks: [], milestones: [], notes: [] }, ...st.projects] }),
          `Project Manager Agent created project “${name}”`, "agent");
        return `Project “${name}” created. Open Projects to add tasks and milestones.`;
      }
      case "automation": {
        const name = clean.slice(0, 60) || "New automation";
        update((st) => ({ ...st, automations: [{ id: uid(), name, trigger: "manual", triggerValue: "", steps: [{ action: "log", value: name }], enabled: true, runHistory: [] }, ...st.automations] }),
          `Automation Agent created automation “${name}”`, "agent");
        return `Automation “${name}” created (manual trigger). Open Automations to add steps, schedule it, and run it.`;
      }
      case "document": {
        const text = clean.replace(/^summarize[:\s]*/i, "");
        if (text.length < 80) return "Give me the text to summarize (80+ characters), or upload a file in File Intelligence and I will summarize it there.";
        return `Summary: ${summarize(text)}`;
      }
      case "data": {
        const text = clean.replace(/^analyze[:\s]*/i, "");
        if (text.length < 40) return "Paste the text/data to analyze (40+ characters) and I will compute real statistics locally.";
        const a = analyzeText(text);
        return `Analysis: ${a.words} words, ${a.sentences} sentences, ~${a.readingMinutes} min read. Top keywords: ${a.keywords.map(([k, v]) => `${k} (${v})`).join(", ")}.`;
      }
      case "qa": {
        const issues: string[] = [];
        const hashes = new Map<string, number>();
        s.files.forEach((f) => hashes.set(f.hash, (hashes.get(f.hash) || 0) + 1));
        const dupes = [...hashes.values()].filter((v) => v > 1).length;
        if (dupes) issues.push(`${dupes} duplicate file group(s) detected`);
        const emptyProjects = s.projects.filter((p) => p.tasks.length === 0).length;
        if (emptyProjects) issues.push(`${emptyProjects} project(s) with no tasks`);
        const failedRuns = s.agentRuns.filter((r) => r.status === "failed").length;
        if (failedRuns) issues.push(`${failedRuns} failed agent run(s) in history`);
        return issues.length
          ? `QA check complete. Findings: ${issues.join("; ")}.`
          : `QA check complete. Local data integrity OK — ${s.projects.length} projects, ${s.files.length} files, ${s.automations.length} automations, no duplicates or failures found.`;
      }
      case "web": {
        const url = clean.match(/https?:\/\/[^\s]+/)?.[0] || (clean.includes(".") ? `https://${clean.split(" ").pop()}` : "");
        if (!url) return "Give me a URL and I will analyze the page for real (title, description, headings, word count).";
        update((st) => ({ ...st, bookmarks: [{ id: uid(), url, title: url, addedAt: Date.now() }, ...st.bookmarks] }),
          `Web Assistant saved ${url}`, "agent");
        return `Saved ${url}. Open Browser and press Analyze for a real server-side page report.`;
      }
      default: {
        // development / coding / design -> structured plan saved as memory + project note
        const plan = `${agent.name} plan — ${clean}\n1. Define scope and success criteria\n2. Design the structure before building\n3. Implement in small, verifiable steps\n4. Test each step; fix before moving on\n5. Document decisions and next actions`;
        update((st) => ({ ...st, memories: [{ id: uid(), text: plan, createdAt: Date.now() }, ...st.memories] }),
          `${agent.name} saved a plan for: ${clean.slice(0, 70)}`, "agent");
        return `${plan}\n\nSaved to ULTRON memory. Connect an AI provider for full generative execution.`;
      }
    }
  }, [update]);

  const runAgent = useCallback((agent: AgentDef, task: string): Promise<string> => {
    const runId = uid();
    const permitted = stateRef.current.agentPermissions[agent.id] !== false;
    update((st) => ({
      ...st,
      agentRuns: [{
        id: runId, agentId: agent.id, task, status: permitted ? "running" as const : "failed" as const,
        log: permitted
          ? [`${new Date().toLocaleTimeString()} — ULTRON delegated to ${agent.name}`,
             `Scopes: ${agent.scopes.join(", ")}`, `Local tool: ${agent.localTool}`]
          : [`${agent.name} is disabled in Settings → Agent permissions.`],
        startedAt: Date.now(),
      }, ...st.agentRuns].slice(0, 120),
    }));
    if (!permitted) return Promise.resolve(`${agent.name} is disabled in Settings. Enable it to run tasks.`);
    setCoreState("processing");
    return new Promise((resolve) => {
      setTimeout(() => {
        try {
          const result = executeAgentTool(agent, task);
          update((st) => ({
            ...st,
            agentRuns: st.agentRuns.map((r) => r.id === runId
              ? { ...r, status: "completed" as const, result, finishedAt: Date.now(),
                  log: [...r.log, `${new Date().toLocaleTimeString()} — Completed`] } : r),
          }));
          setCoreState("idle");
          resolve(result);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Execution failed";
          update((st) => ({
            ...st,
            agentRuns: st.agentRuns.map((r) => r.id === runId
              ? { ...r, status: "failed" as const, result: msg, finishedAt: Date.now(),
                  log: [...r.log, `Error: ${msg}`] } : r),
          }), `${agent.name} run failed: ${msg}`, "error");
          setCoreState("idle");
          resolve(`That run failed: ${msg}. It is logged in Agents → Run history; you can retry from there.`);
        }
      }, 650);
    });
  }, [executeAgentTool, update]);

  /* ---------------- Automations engine ---------------- */
  const runAutomation = useCallback((auto: Automation, source = "manual") => {
    const details: string[] = [];
    let ok = true;
    for (const step of auto.steps) {
      try {
        if (step.action === "log") {
          update((st) => st, `Automation “${auto.name}”: ${step.value || "ran"}`, "automation");
          details.push(`logged “${step.value || auto.name}”`);
        } else if (step.action === "note") {
          update((st) => ({ ...st, memories: [{ id: uid(), text: step.value, createdAt: Date.now() }, ...st.memories] }));
          details.push("saved a memory note");
        } else if (step.action === "task") {
          update((st) => {
            const projects = st.projects.length
              ? st.projects.map((p, i) => i === 0 ? { ...p, tasks: [...p.tasks, { id: uid(), title: step.value, done: false, createdAt: Date.now() }] } : p)
              : [{ id: uid(), name: "Inbox", description: "Created by automation", status: "active" as const, createdAt: Date.now(), tasks: [{ id: uid(), title: step.value, done: false, createdAt: Date.now() }], milestones: [], notes: [] }];
            return { ...st, projects };
          });
          details.push(`created task “${step.value}”`);
        } else if (step.action === "summarize-files") {
          const n = stateRef.current.files.length;
          update((st) => st, `Automation “${auto.name}” reviewed ${n} local file(s)`, "automation");
          details.push(`reviewed ${n} file(s)`);
        }
      } catch { ok = false; details.push(`step failed: ${step.action}`); }
    }
    update((st) => ({
      ...st,
      automations: st.automations.map((a) => a.id === auto.id
        ? { ...a, lastRunAt: Date.now(), runHistory: [{ time: Date.now(), ok, detail: `${source}: ${details.join("; ")}` }, ...a.runHistory].slice(0, 30) }
        : a),
    }), `Automation “${auto.name}” ${ok ? "completed" : "finished with errors"} (${source})`, "automation");
    return { ok, detail: details.join("; ") };
  }, [update]);

  const fireTrigger = useCallback((trigger: Automation["trigger"]) => {
    stateRef.current.automations
      .filter((a) => a.enabled && a.trigger === trigger)
      .forEach((a) => runAutomation(a, trigger));
  }, [runAutomation]);

  // Daily schedule checker (runs while the app is open — stated honestly in UI)
  useEffect(() => {
    const t = setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      stateRef.current.automations
        .filter((a) => a.enabled && a.trigger === "daily" && a.triggerValue === hhmm)
        .filter((a) => !a.lastRunAt || new Date(a.lastRunAt).toDateString() !== now.toDateString())
        .forEach((a) => runAutomation(a, "schedule"));
    }, 20000);
    return () => clearInterval(t);
  }, [runAutomation]);

  /* ---------------- Command routing ---------------- */
  const executeCommand = useCallback(async (raw: string): Promise<string> => {
    const text = raw.trim();
    if (!text) return "";
    const lower = text.toLowerCase();
    const s = stateRef.current;

    if (/^(help|commands|what can you do)/.test(lower)) {
      return "Local commands that work right now:\n• create project <name>\n• add task <title> to <project>\n• remember <fact>\n• research <topic>\n• automate <name>\n• summarize: <long text>\n• analyze: <text>\n• search <words>  (searches your projects, files, research, memory)\n• open <url>\n• status\nAnything else is routed to the best specialist agent. Connect an AI provider in Integrations for full conversational intelligence.";
    }
    if (lower === "status" || lower.startsWith("system status")) {
      return `ULTRON ONE status — ${s.projects.length} projects, ${s.files.length} files indexed, ${s.automations.length} automations (${s.automations.filter((a) => a.enabled).length} enabled), ${s.agentRuns.length} agent runs logged, ${s.memories.length} memories stored. AI provider: ${status?.ai.configured ? `connected (${status.ai.provider})` : "awaiting configuration"}. Google Workspace: ${status?.google.configured ? "OAuth configured" : "awaiting configuration"}.`;
    }
    const remember = text.match(/^remember[:\s]+(.+)/i);
    if (remember) {
      update((st) => ({ ...st, memories: [{ id: uid(), text: remember[1], createdAt: Date.now() }, ...st.memories] }),
        `Memory saved: ${remember[1].slice(0, 70)}`, "memory");
      return `Stored in memory: “${remember[1]}”. You can inspect or delete it in ULTRON Intelligence.`;
    }
    const search = text.match(/^search[:\s]+(.+)/i);
    if (search) {
      const q = search[1].toLowerCase();
      const hits: string[] = [];
      s.projects.forEach((p) => { if ((p.name + p.description).toLowerCase().includes(q)) hits.push(`Project: ${p.name}`); });
      s.files.forEach((f) => { if ((f.name + f.summary + f.preview).toLowerCase().includes(q)) hits.push(`File: ${f.name} (${f.category})`); });
      s.research.forEach((r) => { if ((r.title + r.note).toLowerCase().includes(q)) hits.push(`Research: ${r.title}`); });
      s.memories.forEach((m) => { if (m.text.toLowerCase().includes(q)) hits.push(`Memory: ${m.text.slice(0, 80)}`); });
      return hits.length ? `Found ${hits.length} match(es):\n${hits.slice(0, 12).map((h) => `• ${h}`).join("\n")}`
        : `No local matches for “${search[1]}”.`;
    }
    const addTask = text.match(/^add task[:\s]+(.+?)(?:\s+to\s+(.+))?$/i);
    if (addTask) {
      const title = addTask[1].trim();
      const target = s.projects.find((p) => addTask[2] && p.name.toLowerCase().includes(addTask[2].trim().toLowerCase())) || s.projects[0];
      if (!target) {
        update((st) => ({ ...st, projects: [{ id: uid(), name: "Inbox", description: "", status: "active", createdAt: Date.now(), tasks: [{ id: uid(), title, done: false, createdAt: Date.now() }], milestones: [], notes: [] }] }),
          `Task added to Inbox: ${title}`, "task");
        return `No project existed, so I created Inbox and added task “${title}”.`;
      }
      update((st) => ({ ...st, projects: st.projects.map((p) => p.id === target.id ? { ...p, tasks: [...p.tasks, { id: uid(), title, done: false, createdAt: Date.now() }] } : p) }),
        `Task added to ${target.name}: ${title}`, "task");
      return `Task “${title}” added to project ${target.name}.`;
    }
    // Everything else: orchestrator routes to a specialist agent
    const agent = routeToAgent(text);
    const result = await runAgent(agent, text);
    return `[${agent.name}] ${result}`;
  }, [runAgent, status, update]);

  const submitCommand = useCallback(async (raw?: string) => {
    const text = (raw ?? command).trim();
    if (!text) return;
    setCommand("");
    setCoreState("processing");
    update((st) => ({ ...st, chat: [...st.chat, { id: uid(), role: "user" as const, text, time: Date.now() }] }),
      `Command: ${text.slice(0, 90)}`, "command");
    fireTrigger("on-command");

    let reply = "";
    let via = "ULTRON local routing";
    // Real AI provider first, when configured. Local routing stays the honest fallback.
    try {
      const res = await fetch("/api/ai", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: stateRef.current.chat.slice(-8).map((m) => ({
            role: m.role === "user" ? "user" : "assistant", content: m.text,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.text) { reply = data.text; via = `${data.provider} · ${data.model}`; }
    } catch { /* provider unreachable -> local routing below */ }

    if (!reply) reply = await executeCommand(text);
    update((st) => ({ ...st, chat: [...st.chat, { id: uid(), role: "ultron" as const, text: reply, time: Date.now(), via }] }));
    speak(reply);
    setCoreState("idle");
  }, [command, executeCommand, fireTrigger, speak, update]);

  const voiceInput = async () => {
    // Preferred: record and transcribe with Groq Whisper (Bengali + English).
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      setCoreState("listening");
      flash("Listening… tap mic again is not needed, speak now.");
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setCoreState("processing");
        try {
          const form = new FormData();
          form.append("file", new Blob(chunks, { type: rec.mimeType || "audio/webm" }), "voice.webm");
          const r = await fetch("/api/voice/transcribe", { method: "POST", body: form });
          const data = await r.json().catch(() => ({}));
          if (r.ok && data.text) { setCommand(data.text); submitCommand(data.text); return; }
          flash(data.error || "Groq voice needs the API key first. Type your command instead.");
        } catch { flash("Voice transcription failed. Type your command instead."); }
        setCoreState("idle");
      };
      rec.start();
      setTimeout(() => { if (rec.state !== "inactive") rec.stop(); }, 8000);
      return;
    } catch { /* fall through to browser recognition */ }
    const SR = (window as unknown as { webkitSpeechRecognition?: new () => {
      lang: string; onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
      onend: () => void; onerror: () => void; start: () => void;
    } }).webkitSpeechRecognition;
    if (!SR) { flash("Voice input is not supported in this browser. Type your command instead."); return; }
    const rec = new SR();
    rec.lang = "en-US";
    setCoreState("listening");
    rec.onresult = (e) => { const t = e.results[0][0].transcript; setCommand(t); submitCommand(t); };
    rec.onend = () => setCoreState("idle");
    rec.onerror = () => { setCoreState("idle"); flash("Microphone unavailable or permission denied."); };
    rec.start();
  };

  const download = (filename: string, content: string, type = "application/json") => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = filename; a.click();
    URL.revokeObjectURL(a.href);
  };

  /* ---------------- Local form state ---------------- */
  const [agentTask, setAgentTask] = useState<Record<string, string>>({});
  const [browserUrl, setBrowserUrl] = useState("");
  const [analysis, setAnalysis] = useState<null | { title: string; description: string; headings: string[]; wordCount: number; excerpt: string; status: number; ms: number; url: string }>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [fileQuery, setFileQuery] = useState("");
  const [researchForm, setResearchForm] = useState({ title: "", url: "", note: "" });
  const [projectForm, setProjectForm] = useState({ name: "", description: "" });
  const [taskDraft, setTaskDraft] = useState<Record<string, string>>({});
  const [milestoneDraft, setMilestoneDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [autoForm, setAutoForm] = useState({ name: "", trigger: "manual" as Automation["trigger"], triggerValue: "09:00", action: "log", value: "" });
  const [factory, setFactory] = useState({ name: "", stack: "Next.js + TypeScript + Tailwind" });
  const [memoryDraft, setMemoryDraft] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [state.chat.length, view]);

  const stats = useMemo(() => ({
    projects: state.projects.length,
    openTasks: state.projects.reduce((n, p) => n + p.tasks.filter((t) => !t.done).length, 0),
    files: state.files.length,
    automations: state.automations.filter((a) => a.enabled).length,
    runs: state.agentRuns.length,
    memories: state.memories.length,
  }), [state]);

  const analyzeUrl = async (raw: string) => {
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setAnalyzing(true); setAnalysis(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) { flash(data.error || "Analysis failed."); }
      else {
        setAnalysis(data);
        update((st) => st, `Analyzed ${data.url} — “${data.title || "untitled"}” (${data.wordCount} words)`, "browser");
      }
    } catch { flash("Analysis request failed. Check the URL and your connection."); }
    setAnalyzing(false);
  };

  const handleFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    for (const file of Array.from(list)) {
      const buf = await file.arrayBuffer();
      const hash = await hashFile(buf);
      let text = "";
      if (file.type.startsWith("text/") || /\.(md|txt|csv|json|ts|tsx|js|py|html|css)$/i.test(file.name)) {
        text = new TextDecoder().decode(buf).slice(0, 200_000);
      } else if (file.name.toLowerCase().endsWith(".pdf")) {
        text = extractPdfText(buf);
      }
      const dupe = stateRef.current.files.find((f) => f.hash === hash);
      update((st) => ({
        ...st,
        files: [{
          id: uid(), name: file.name, size: file.size, mime: file.type || "unknown",
          category: classifyFile(file.name, file.type, text),
          summary: text ? summarize(text) : "No extractable text in-browser for this file type. Metadata indexed; content summary needs a document parser service.",
          preview: text.slice(0, 4000), hash, addedAt: Date.now(),
          duplicateOf: dupe?.name,
        }, ...st.files],
      }), `File indexed: ${file.name}${dupe ? ` (duplicate of ${dupe.name})` : ""}`, "file");
    }
    flash("File(s) indexed locally. Nothing was uploaded anywhere.");
    fireTrigger("on-file");
  };

  const SectionTitle = ({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) => (
    <div className="mb-5">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-1 text-2xl font-bold tracking-tight">{title}</h2>
      {sub && <p className="muted mt-1 max-w-2xl text-sm">{sub}</p>}
    </div>
  );

  const commandBar = (big = false) => (
    <div className={`glass hud-corners flex items-center gap-2 p-2 ${big ? "p-3" : ""}`}>
      <Terminal size={18} className="accent-text ml-2 shrink-0" />
      <input
        className="min-w-0 flex-1 bg-transparent px-1 py-2 text-[15px] outline-none placeholder:text-[#5d666f]"
        placeholder="ULTRON, create a project… / research… / remember… (try: help)"
        value={command}
        onChange={(e) => { setCommand(e.target.value); setCoreState(e.target.value ? "listening" : "idle"); }}
        onKeyDown={(e) => { if (e.key === "Enter") { submitCommand(); if (view === "overview") setView("intelligence"); } }}
        aria-label="ULTRON command input"
      />
      <button className="btn-ghost shrink-0" onClick={voiceInput} aria-label="Voice command"><Mic size={17} /></button>
      <button className="btn-hud btn-primary shrink-0" onClick={() => { submitCommand(); if (view === "overview") setView("intelligence"); }}>
        <Send size={15} /> <span className="hidden sm:inline">Execute</span>
      </button>
    </div>
  );

  /* ================= OVERVIEW ================= */
  const Overview = (
    <div>
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto_1fr]">
        <div className="space-y-4 order-2 lg:order-1">
          <div className="glass glass-hover p-5">
            <p className="eyebrow">System</p>
            <div className="mt-3 space-y-2 text-sm">
              <p className="flex justify-between"><span className="muted">ULTRON Core</span><span className="chip chip-live"><span className="blink">●</span> Online</span></p>
              <p className="flex justify-between"><span className="muted">AI provider</span>
                {status?.ai.configured ? <span className="chip chip-live">Connected</span> : <span className="chip chip-warn">Awaiting configuration</span>}</p>
              <p className="flex justify-between"><span className="muted">Google Workspace</span>
                {status?.google.configured ? <span className="chip chip-live">OAuth configured</span> : <span className="chip chip-warn">Awaiting configuration</span>}</p>
              <p className="flex justify-between"><span className="muted">Local database</span><span className="chip chip-live">Active (this device)</span></p>
            </div>
            <button className="btn-hud mt-4 w-full justify-center" onClick={() => setView("integrations")}>
              <Plug size={15} /> Configure integrations
            </button>
          </div>
          <div className="glass glass-hover p-5">
            <p className="eyebrow">Your data — real counts</p>
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              {[[stats.projects, "Projects"], [stats.openTasks, "Open tasks"], [stats.files, "Files"],
                [stats.automations, "Automations on"], [stats.runs, "Agent runs"], [stats.memories, "Memories"]]
                .map(([n, label]) => (
                  <div key={label as string}>
                    <p className="text-2xl font-bold">{n}</p>
                    <p className="muted text-[11px] uppercase tracking-wider">{label}</p>
                  </div>
                ))}
            </div>
          </div>
        </div>

        <div className="order-1 lg:order-2 text-center">
          <UltronCore state={coreState} size={350} accent={state.settings.accent} />
          <h1 className="mt-2 text-3xl font-black tracking-[.18em]">ULTRON <span className="accent-text">ONE</span></h1>
          <p className="muted mt-1 text-sm">Your digital world, one command away.</p>
          <p className="mt-2"><span className="chip chip-accent">{coreState === "processing" ? "Processing" : coreState === "listening" ? "Listening" : "Standing by"}</span></p>
        </div>

        <div className="space-y-4 order-3">
          <div className="glass glass-hover p-5">
            <p className="eyebrow">Agents</p>
            <div className="mt-3 space-y-1.5">
              {AGENTS.slice(0, 5).map((a) => (
                <button key={a.id} onClick={() => setView("agents")}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5">
                  <span>{a.name}</span>
                  <span className="chip">{state.agentPermissions[a.id] === false ? "Disabled" : "Idle"}</span>
                </button>
              ))}
            </div>
            <button className="btn-ghost mt-2" onClick={() => setView("agents")}>All 10 agents <ChevronRight size={14} /></button>
          </div>
          <div className="glass glass-hover p-5">
            <p className="eyebrow">Recent activity</p>
            {state.activity.length === 0
              ? <p className="muted mt-3 text-sm">Nothing yet. Give ULTRON a command below — real actions will appear here.</p>
              : <ul className="mt-3 space-y-2 text-sm">
                  {state.activity.slice(0, 5).map((a) => (
                    <li key={a.id} className="flex gap-2"><span className="accent-text mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                      <span className="min-w-0"><span className="block truncate">{a.text}</span>
                      <span className="muted text-xs">{fmtTime(a.time)}</span></span></li>
                  ))}
                </ul>}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-8 max-w-3xl">{commandBar(true)}
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {["help", "status", "create project My First Build", "research AI development tools", "remember I prefer dark interfaces"]
            .map((q) => (
              <button key={q} className="chip hover:border-white/40" onClick={() => { submitCommand(q); setView("intelligence"); }}>{q}</button>
            ))}
        </div>
      </div>
    </div>
  );

  /* ================= INTELLIGENCE ================= */
  const Intelligence = (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div>
        <SectionTitle eyebrow="ULTRON Core" title="Intelligence"
          sub={status?.ai.configured
            ? `AI provider connected (${status.ai.provider}${status.ai.model ? ` · ${status.ai.model}` : ""}). Local tools also remain available.`
            : "No AI provider configured yet — ULTRON routes commands to real local tools and agents, and says so honestly. Add AI_PROVIDER / AI_API_KEY / AI_MODEL in .env.local for full conversational intelligence."} />
        <div className="glass flex h-[52vh] flex-col p-4">
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {state.chat.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <UltronCore state={coreState} size={170} accent={state.settings.accent} />
                <p className="muted mt-3 max-w-sm text-sm">I am ULTRON. Command me — create projects and tasks, research topics, remember facts, automate work. Type <b>help</b> to see local commands.</p>
              </div>
            )}
            {state.chat.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === "user" ? "bg-[var(--accent)] text-white" : "border border-white/10 bg-white/[.04]"}`}>
                  {m.text}
                  {m.role === "ultron" && m.via && <p className="muted mt-2 text-[11px]">via {m.via} · {fmtTime(m.time)}</p>}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        </div>
        <div className="mt-4">{commandBar(true)}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => update((st) => ({ ...st, chat: [] }), "Chat history cleared", "system")}>
            <Trash2 size={14} /> Clear chat</button>
          <button className="btn-ghost" onClick={() => download("ultron-chat.json", JSON.stringify(state.chat, null, 2))}>
            <Download size={14} /> Export chat</button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="glass p-5 text-center">
          <UltronCore state={coreState} size={190} accent={state.settings.accent} />
          <p className="eyebrow mt-1">Core state · {coreState}</p>
        </div>
        <div className="glass p-5">
          <p className="eyebrow">Memory — you control it</p>
          <div className="mt-3 flex gap-2">
            <input className="input-hud" placeholder="Remember this…" value={memoryDraft}
              onChange={(e) => setMemoryDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && memoryDraft.trim()) {
                update((st) => ({ ...st, memories: [{ id: uid(), text: memoryDraft.trim(), createdAt: Date.now() }, ...st.memories] }), "Memory saved manually", "memory");
                setMemoryDraft(""); } }} />
            <button className="btn-hud shrink-0" onClick={() => { if (!memoryDraft.trim()) return;
              update((st) => ({ ...st, memories: [{ id: uid(), text: memoryDraft.trim(), createdAt: Date.now() }, ...st.memories] }), "Memory saved manually", "memory");
              setMemoryDraft(""); }}><Plus size={15} /></button>
          </div>
          <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-sm">
            {state.memories.length === 0 && <li className="muted">No memories stored yet.</li>}
            {state.memories.map((m) => (
              <li key={m.id} className="group flex items-start justify-between gap-2 rounded-lg border border-white/[.07] bg-white/[.03] px-3 py-2">
                <span className="min-w-0 whitespace-pre-wrap">{m.text}
                  <span className="muted block text-[11px]">{fmtTime(m.createdAt)}</span></span>
                <button className="btn-ghost shrink-0 !p-1" aria-label="Delete memory"
                  onClick={() => update((st) => ({ ...st, memories: st.memories.filter((x) => x.id !== m.id) }), "Memory deleted", "memory")}>
                  <Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );

  /* ================= AGENTS ================= */
  const Agents = (
    <div>
      <SectionTitle eyebrow="Multi-agent system" title="Agents"
        sub="Ten specialists coordinated by ULTRON. Each has its own permission scopes and a real local execution tool. Status is honest: idle means idle — no fake activity." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {AGENTS.map((a) => {
          const runs = state.agentRuns.filter((r) => r.agentId === a.id);
          const last = runs[0];
          const disabled = state.agentPermissions[a.id] === false;
          return (
            <div key={a.id} className="glass glass-hover flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold">{a.name}</h3>
                <span className={`chip ${disabled ? "chip-warn" : last?.status === "running" ? "chip-accent" : "chip-live"}`}>
                  {disabled ? "Disabled" : last?.status === "running" ? "Running" : "Idle"}</span>
              </div>
              <p className="muted mt-1 flex-1 text-sm">{a.role}</p>
              <p className="mt-2 text-xs"><span className="muted">Local tool:</span> {a.localTool}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {a.scopes.map((sc) => <span key={sc} className="chip">{sc}</span>)}
              </div>
              <div className="mt-4 flex gap-2">
                <input className="input-hud" placeholder={`Task for ${a.name}…`}
                  value={agentTask[a.id] || ""}
                  onChange={(e) => setAgentTask({ ...agentTask, [a.id]: e.target.value })}
                  onKeyDown={async (e) => { if (e.key === "Enter" && agentTask[a.id]?.trim()) {
                    const r = await runAgent(a, agentTask[a.id]); flash(r.slice(0, 160)); setAgentTask({ ...agentTask, [a.id]: "" }); } }} />
                <button className="btn-hud shrink-0" disabled={disabled || !agentTask[a.id]?.trim()}
                  onClick={async () => { const r = await runAgent(a, agentTask[a.id]); flash(r.slice(0, 160)); setAgentTask({ ...agentTask, [a.id]: "" }); }}>
                  <Play size={14} /> Run</button>
              </div>
              {last && <p className="muted mt-3 truncate text-xs">Last run: {last.task} · {last.status} · {fmtTime(last.startedAt)}</p>}
            </div>
          );
        })}
      </div>

      <h3 className="mb-3 mt-8 text-lg font-bold">Run history & logs</h3>
      {state.agentRuns.length === 0
        ? <div className="glass p-5"><p className="muted text-sm">No runs yet. Give an agent a task above — every run is logged here with its real output.</p></div>
        : <div className="space-y-3">
            {state.agentRuns.slice(0, 20).map((r) => (
              <div key={r.id} className="glass p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm"><b>{AGENTS.find((a) => a.id === r.agentId)?.name}</b> — {r.task}</p>
                  <span className={`chip ${r.status === "completed" ? "chip-live" : r.status === "failed" ? "chip-warn" : "chip-accent"}`}>{r.status}</span>
                </div>
                <details className="mt-2">
                  <summary className="muted cursor-pointer text-xs">Logs & result</summary>
                  <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-black/40 p-3 text-xs leading-relaxed">
                    {r.log.join("\n")}{r.result ? `\n\nResult: ${r.result}` : ""}</pre>
                </details>
                {r.status === "failed" && (
                  <button className="btn-ghost mt-2" onClick={() => {
                    const agent = AGENTS.find((a) => a.id === r.agentId); if (agent) runAgent(agent, r.task);
                  }}><RefreshCw size={13} /> Retry</button>
                )}
              </div>
            ))}
          </div>}
    </div>
  );

  /* ================= BROWSER ================= */
  const Browser = (
    <div>
      <SectionTitle eyebrow="Web controller" title="Browser"
        sub="Open any site in a new tab, or run a real server-side analysis (title, description, headings, word count). Full click/form automation needs the Playwright controller phase — not faked here." />
      <div className="glass hud-corners flex flex-wrap items-center gap-2 p-3">
        <Globe size={18} className="accent-text ml-1" />
        <input className="input-hud min-w-52 flex-1 !border-0 !bg-transparent" placeholder="example.com or https://…"
          value={browserUrl} onChange={(e) => setBrowserUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && browserUrl.trim()) analyzeUrl(browserUrl.trim()); }} />
        <button className="btn-hud" disabled={!browserUrl.trim()} onClick={() => {
          const url = /^https?:\/\//i.test(browserUrl) ? browserUrl : `https://${browserUrl}`;
          window.open(url, "_blank", "noopener");
          update((st) => st, `Opened ${url} in a new tab`, "browser");
        }}><Globe size={14} /> Open</button>
        <button className="btn-hud btn-primary" disabled={!browserUrl.trim() || analyzing}
          onClick={() => analyzeUrl(browserUrl.trim())}>
          <Search size={14} /> {analyzing ? "Analyzing…" : "Analyze"}</button>
        <button className="btn-hud" disabled={!browserUrl.trim()} onClick={() => {
          const url = /^https?:\/\//i.test(browserUrl) ? browserUrl : `https://${browserUrl}`;
          update((st) => ({ ...st, bookmarks: [{ id: uid(), url, title: url, addedAt: Date.now() }, ...st.bookmarks] }), `Bookmarked ${url}`, "browser");
          flash("Bookmarked.");
        }}><Plus size={14} /> Save</button>
      </div>

      {analysis && (
        <div className="glass mt-5 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip chip-live">HTTP {analysis.status}</span>
            <span className="chip">{analysis.ms} ms</span>
            <span className="chip">{analysis.wordCount.toLocaleString()} words</span>
          </div>
          <h3 className="mt-3 text-xl font-bold">{analysis.title || "(no title)"}</h3>
          <p className="muted text-sm">{analysis.url}</p>
          {analysis.description && <p className="mt-2 text-sm">{analysis.description}</p>}
          {analysis.headings.length > 0 && (
            <div className="mt-4"><p className="eyebrow">Main headings</p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm">
                {analysis.headings.map((h, i) => <li key={i}>{h}</li>)}
              </ul></div>
          )}
          <p className="eyebrow mt-4">Summary</p>
          <p className="mt-1 text-sm leading-relaxed">{summarize(analysis.excerpt)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-hud" onClick={() => {
              update((st) => ({ ...st, research: [{ id: uid(), title: analysis.title || analysis.url, url: analysis.url, note: analysis.description, summary: summarize(analysis.excerpt), addedAt: Date.now() }, ...st.research] }),
                `Saved analysis of ${analysis.url} to Research`, "research");
              flash("Saved to Research.");
            }}><FlaskConical size={14} /> Save to Research</button>
            <button className="btn-ghost" onClick={() => window.open(analysis.url, "_blank", "noopener")}>Open site</button>
          </div>
        </div>
      )}

      <h3 className="mb-3 mt-8 text-lg font-bold">Saved sites</h3>
      {state.bookmarks.length === 0
        ? <div className="glass p-5"><p className="muted text-sm">No saved sites yet.</p></div>
        : <div className="grid gap-3 md:grid-cols-2">
            {state.bookmarks.map((b) => (
              <div key={b.id} className="glass glass-hover flex items-center justify-between gap-2 p-4">
                <span className="min-w-0"><span className="block truncate text-sm font-semibold">{b.title}</span>
                  <span className="muted block truncate text-xs">{b.url}</span></span>
                <span className="flex shrink-0 gap-1">
                  <button className="btn-ghost" onClick={() => { setBrowserUrl(b.url); analyzeUrl(b.url); }}>Analyze</button>
                  <button className="btn-ghost" onClick={() => window.open(b.url, "_blank", "noopener")}>Open</button>
                  <button className="btn-ghost" aria-label="Delete bookmark"
                    onClick={() => update((st) => ({ ...st, bookmarks: st.bookmarks.filter((x) => x.id !== b.id) }))}><Trash2 size={14} /></button>
                </span>
              </div>
            ))}
          </div>}
    </div>
  );

  /* ================= WORKSPACE ================= */
  const Workspace = (
    <div>
      <SectionTitle eyebrow="Google Workspace" title="Workspace"
        sub="Drive, Gmail, Calendar, Docs, Sheets, Tasks and Contacts connect through your own Google OAuth client with minimum scopes — read-only first, write access granted separately, consequential actions always confirmed by you." />
      <div className="glass hud-corners p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold">Connection status</h3>
            <p className="muted mt-1 text-sm">
              {status?.google.configured
                ? "OAuth client credentials detected in server environment. The authorization flow endpoint ships with the Google phase; your scopes below are saved and ready."
                : "Awaiting configuration — no Google account is connected, and ULTRON will never pretend otherwise."}
            </p>
          </div>
          <span className={`chip ${status?.google.configured ? "chip-live" : "chip-warn"}`}>
            {status?.google.configured ? "Credentials configured" : "Not connected"}</span>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"].map((name) => (
            <div key={name} className="rounded-xl border border-white/[.08] bg-black/30 p-4">
              <p className="flex items-center gap-2 font-mono text-xs"><KeyRound size={13} className="accent-text" />{name}</p>
              <p className="muted mt-1 text-xs">Set in <span className="font-mono">.env.local</span> on the server. Never paste secret values into chat or frontend code.</p>
            </div>
          ))}
        </div>
        <ol className="muted mt-5 list-inside list-decimal space-y-1.5 text-sm">
          <li>Create a project in Google Cloud Console and enable the Drive, Gmail, Calendar, Docs, Sheets, Tasks and People APIs.</li>
          <li>Create an OAuth 2.0 Web client; add your ULTRON ONE URL + <span className="font-mono">/api/google/callback</span> as the redirect URI.</li>
          <li>Put the client ID/secret in <span className="font-mono">.env.local</span>, restart, then connect here with read-only scopes first.</li>
        </ol>
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn-hud" onClick={() => {
            navigator.clipboard?.writeText("GOOGLE_CLIENT_ID=\nGOOGLE_CLIENT_SECRET=\nGOOGLE_REDIRECT_URI=http://localhost:3000/api/google/callback\n");
            flash("Env template copied — paste it into .env.local and fill values yourself.");
          }}><Download size={14} /> Copy env template</button>
          <button className="btn-hud btn-primary" disabled={!status?.google.configured}
            onClick={() => flash("Credentials detected. Authorization endpoint activates in the Google Workspace phase — scopes below are already saved.")}>
            Connect Google account</button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {GOOGLE_SERVICES.map((svc) => (
          <div key={svc.name} className="glass glass-hover p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{svc.name}</h3>
              <span className="chip chip-warn">Awaiting OAuth</span>
            </div>
            <p className="muted mt-1 text-sm">{svc.use}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {svc.scopes.map((sc) => <span key={sc} className="chip font-mono !text-[10px]">{sc}</span>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  /* ================= FILES ================= */
  const visibleFiles = state.files.filter((f) =>
    !fileQuery || (f.name + f.category + f.summary + f.preview).toLowerCase().includes(fileQuery.toLowerCase()));
  const Files = (
    <div>
      <SectionTitle eyebrow="File Intelligence" title="Files"
        sub="Upload documents — classification, extractive summary, duplicate detection (SHA-256) and search run entirely in your browser. Files are never uploaded to a server and never deleted automatically." />
      <label className="glass hud-corners flex cursor-pointer flex-col items-center justify-center gap-2 p-10 text-center transition hover:border-white/25">
        <Upload size={30} className="accent-text" />
        <span className="font-semibold">Drop files here or click to choose</span>
        <span className="muted text-sm">Text, Markdown, CSV, JSON, code and PDF (text-layer) are summarized locally.</span>
        <input type="file" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} />
      </label>
      <div className="mt-5 flex items-center gap-2">
        <Search size={16} className="muted" />
        <input className="input-hud" placeholder="Semantic-style search across names, categories, summaries and content…"
          value={fileQuery} onChange={(e) => setFileQuery(e.target.value)} />
      </div>
      {visibleFiles.length === 0
        ? <div className="glass mt-5 p-5"><p className="muted text-sm">{state.files.length ? "No files match that search." : "No files indexed yet."}</p></div>
        : <div className="mt-5 grid gap-4 md:grid-cols-2">
            {visibleFiles.map((f) => (
              <div key={f.id} className="glass glass-hover p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="flex min-w-0 items-center gap-2 font-bold"><FileText size={16} className="accent-text shrink-0" />
                    <span className="truncate">{f.name}</span></h3>
                  <span className="chip shrink-0">{f.category}</span>
                </div>
                <p className="muted mt-1 text-xs">{(f.size / 1024).toFixed(1)} KB · {f.mime} · hash {f.hash} · {fmtTime(f.addedAt)}</p>
                {f.duplicateOf && <p className="mt-2"><span className="chip chip-warn">Duplicate of {f.duplicateOf}</span></p>}
                <p className="mt-3 text-sm leading-relaxed">{f.summary}</p>
                {f.preview && (
                  <details className="mt-3">
                    <summary className="muted cursor-pointer text-xs">Extracted text preview</summary>
                    <pre className="mt-2 max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 text-xs">{f.preview}</pre>
                  </details>
                )}
                <div className="mt-4 flex gap-2">
                  <button className="btn-ghost" onClick={() => {
                    update((st) => ({ ...st, memories: [{ id: uid(), text: `File summary — ${f.name}: ${f.summary}`, createdAt: Date.now() }, ...st.memories] }), `Saved summary of ${f.name} to memory`, "file");
                    flash("Summary saved to memory.");
                  }}>Save summary to memory</button>
                  <button className="btn-ghost" onClick={() => {
                    if (confirm(`Remove “${f.name}” from ULTRON's index? The original file on your device is untouched.`))
                      update((st) => ({ ...st, files: st.files.filter((x) => x.id !== f.id) }), `Removed ${f.name} from index`, "file");
                  }}><Trash2 size={13} /> Remove from index</button>
                </div>
              </div>
            ))}
          </div>}
    </div>
  );

  /* ================= RESEARCH ================= */
  const Research = (
    <div>
      <SectionTitle eyebrow="Research Intelligence" title="Research"
        sub="Collect sources, attach notes, generate extractive summaries from your notes, and export briefs. Live web search activates when an AI/search provider is configured — sources you add here are always real and cited." />
      <form className="glass grid gap-3 p-5 md:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => { e.preventDefault(); if (!researchForm.title.trim() && !researchForm.url.trim()) return;
          update((st) => ({ ...st, research: [{ id: uid(), title: researchForm.title || researchForm.url, url: researchForm.url, note: researchForm.note, summary: researchForm.note ? summarize(researchForm.note) : "", addedAt: Date.now() }, ...st.research] }),
            `Research source added: ${researchForm.title || researchForm.url}`, "research");
          setResearchForm({ title: "", url: "", note: "" }); }}>
        <input className="input-hud" placeholder="Topic / source title" value={researchForm.title}
          onChange={(e) => setResearchForm({ ...researchForm, title: e.target.value })} />
        <input className="input-hud" placeholder="Source URL (optional)" value={researchForm.url}
          onChange={(e) => setResearchForm({ ...researchForm, url: e.target.value })} />
        <button className="btn-hud btn-primary justify-center" type="submit"><Plus size={15} /> Add source</button>
        <textarea className="input-hud md:col-span-3" rows={3} placeholder="Notes / pasted source text — ULTRON summarizes it extractively…"
          value={researchForm.note} onChange={(e) => setResearchForm({ ...researchForm, note: e.target.value })} />
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-hud" disabled={state.research.length === 0} onClick={() => {
          const md = `# ULTRON ONE Research Brief\nExported ${new Date().toLocaleString()}\n\n` +
            state.research.map((r) => `## ${r.title}\n${r.url ? `Source: ${r.url}\n` : ""}${r.summary ? `\nSummary: ${r.summary}\n` : ""}${r.note ? `\nNotes: ${r.note}\n` : ""}`).join("\n");
          download("ultron-research-brief.md", md, "text/markdown");
          update((st) => st, "Research brief exported", "research");
        }}><Download size={14} /> Export brief (.md)</button>
        <button className="btn-ghost" onClick={() => { submitCommand("research latest AI development tools"); setView("intelligence"); }}>
          <Sparkles size={14} /> Ask Research Agent</button>
      </div>

      {state.research.length === 0
        ? <div className="glass mt-5 p-5"><p className="muted text-sm">No research yet. Add a source above or command: <span className="font-mono">research &lt;topic&gt;</span>.</p></div>
        : <div className="mt-5 grid gap-4 md:grid-cols-2">
            {state.research.map((r) => (
              <div key={r.id} className="glass glass-hover p-5">
                <h3 className="font-bold">{r.title}</h3>
                {r.url && <a className="accent-text mt-1 flex items-center gap-1 break-all text-xs hover:underline"
                  href={r.url} target="_blank" rel="noreferrer"><Link2 size={12} />{r.url}</a>}
                {r.summary && <p className="mt-3 text-sm leading-relaxed"><span className="eyebrow block">Summary</span>{r.summary}</p>}
                {r.note && <p className="muted mt-2 whitespace-pre-wrap text-sm">{r.note}</p>}
                <div className="mt-4 flex items-center justify-between">
                  <span className="muted text-xs">{fmtTime(r.addedAt)}</span>
                  <span className="flex gap-1">
                    {r.url && <button className="btn-ghost" onClick={() => { setView("browser"); setBrowserUrl(r.url); analyzeUrl(r.url); }}>Analyze source</button>}
                    <button className="btn-ghost" aria-label="Delete research item"
                      onClick={() => update((st) => ({ ...st, research: st.research.filter((x) => x.id !== r.id) }), `Research removed: ${r.title}`, "research")}>
                      <Trash2 size={14} /></button>
                  </span>
                </div>
              </div>
            ))}
          </div>}
    </div>
  );

  /* ================= AUTOMATIONS ================= */
  const Automations = (
    <div>
      <SectionTitle eyebrow="Automation Engine" title="Automations"
        sub="Trigger-based workflows that really execute locally: manual, daily schedule (while ULTRON ONE is open), on file added, or on command. Every run is logged with retry." />
      <form className="glass grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-3"
        onSubmit={(e) => { e.preventDefault(); if (!autoForm.name.trim()) return;
          update((st) => ({ ...st, automations: [{ id: uid(), name: autoForm.name.trim(), trigger: autoForm.trigger,
            triggerValue: autoForm.trigger === "daily" ? autoForm.triggerValue : "",
            steps: [{ action: autoForm.action, value: autoForm.value }], enabled: true, runHistory: [] }, ...st.automations] }),
            `Automation created: ${autoForm.name}`, "automation");
          setAutoForm({ ...autoForm, name: "", value: "" }); flash("Automation created and enabled."); }}>
        <input className="input-hud" placeholder="Automation name" value={autoForm.name}
          onChange={(e) => setAutoForm({ ...autoForm, name: e.target.value })} />
        <select className="input-hud" value={autoForm.trigger}
          onChange={(e) => setAutoForm({ ...autoForm, trigger: e.target.value as Automation["trigger"] })}>
          <option value="manual">Trigger: manual</option>
          <option value="daily">Trigger: daily at…</option>
          <option value="on-file">Trigger: when a file is added</option>
          <option value="on-command">Trigger: when a command runs</option>
        </select>
        {autoForm.trigger === "daily"
          ? <input className="input-hud" type="time" value={autoForm.triggerValue}
              onChange={(e) => setAutoForm({ ...autoForm, triggerValue: e.target.value })} />
          : <span className="muted flex items-center text-sm">Step 1 runs when the trigger fires. Add more steps after creating.</span>}
        <select className="input-hud" value={autoForm.action}
          onChange={(e) => setAutoForm({ ...autoForm, action: e.target.value })}>
          <option value="log">Step: write activity log</option>
          <option value="note">Step: save memory note</option>
          <option value="task">Step: create task</option>
          <option value="summarize-files">Step: review indexed files</option>
        </select>
        <input className="input-hud" placeholder="Step value (text / task title…)" value={autoForm.value}
          onChange={(e) => setAutoForm({ ...autoForm, value: e.target.value })} />
        <button className="btn-hud btn-primary justify-center" type="submit"><Zap size={15} /> Create automation</button>
      </form>

      {state.automations.length === 0
        ? <div className="glass mt-5 p-5"><p className="muted text-sm">No automations yet. Example: daily 09:00 → create task “Review today's priorities”.</p></div>
        : <div className="mt-5 space-y-4">
            {state.automations.map((a) => (
              <div key={a.id} className="glass glass-hover p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-bold"><Workflow size={16} className="accent-text" />{a.name}</h3>
                  <span className="flex items-center gap-2">
                    <span className="chip">{a.trigger}{a.trigger === "daily" ? ` · ${a.triggerValue}` : ""}</span>
                    <span className={`chip ${a.enabled ? "chip-live" : "chip-warn"}`}>{a.enabled ? "Enabled" : "Paused"}</span>
                  </span>
                </div>
                <ol className="mt-3 space-y-1 text-sm">
                  {a.steps.map((step, i) => (
                    <li key={i} className="muted flex items-center justify-between gap-2">
                      <span>{i + 1}. {step.action}{step.value ? ` — “${step.value}”` : ""}</span>
                      {a.steps.length > 1 && (
                        <button className="btn-ghost !p-1" aria-label="Remove step" onClick={() =>
                          update((st) => ({ ...st, automations: st.automations.map((x) => x.id === a.id
                            ? { ...x, steps: x.steps.filter((_, j) => j !== i) } : x) }))}><X size={13} /></button>
                      )}
                    </li>
                  ))}
                </ol>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input className="input-hud !w-56" placeholder="Add step value…" id={`step-${a.id}`} />
                  <select className="input-hud !w-44" id={`action-${a.id}`} defaultValue="log">
                    <option value="log">log</option><option value="note">memory note</option>
                    <option value="task">create task</option><option value="summarize-files">review files</option>
                  </select>
                  <button className="btn-hud" onClick={() => {
                    const value = (document.getElementById(`step-${a.id}`) as HTMLInputElement)?.value || "";
                    const action = (document.getElementById(`action-${a.id}`) as HTMLSelectElement)?.value || "log";
                    update((st) => ({ ...st, automations: st.automations.map((x) => x.id === a.id
                      ? { ...x, steps: [...x.steps, { action, value }] } : x) }), `Step added to automation “${a.name}”`, "automation");
                  }}><Plus size={14} /> Add step</button>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button className="btn-hud btn-primary" onClick={() => { const r = runAutomation(a); flash(`“${a.name}” ${r.ok ? "completed" : "had errors"}: ${r.detail}`); }}>
                    <Play size={14} /> Run now</button>
                  <button className="btn-hud" onClick={() =>
                    update((st) => ({ ...st, automations: st.automations.map((x) => x.id === a.id ? { ...x, enabled: !x.enabled } : x) }),
                      `Automation “${a.name}” ${a.enabled ? "paused" : "enabled"}`, "automation")}>
                    {a.enabled ? "Pause" : "Enable"}</button>
                  <button className="btn-ghost" onClick={() => {
                    if (confirm(`Delete automation “${a.name}”?`))
                      update((st) => ({ ...st, automations: st.automations.filter((x) => x.id !== a.id) }), `Automation deleted: ${a.name}`, "automation");
                  }}><Trash2 size={14} /> Delete</button>
                  {a.lastRunAt && <span className="muted flex items-center gap-1 text-xs"><Clock size={12} /> Last run {fmtTime(a.lastRunAt)}</span>}
                </div>
                {a.runHistory.length > 0 && (
                  <details className="mt-3">
                    <summary className="muted cursor-pointer text-xs">Run history ({a.runHistory.length})</summary>
                    <ul className="mt-2 space-y-1 text-xs">
                      {a.runHistory.slice(0, 8).map((h, i) => (
                        <li key={i} className="flex justify-between gap-2">
                          <span>{h.ok ? "✓" : "✗"} {h.detail}</span><span className="muted">{fmtTime(h.time)}</span></li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ))}
          </div>}
    </div>
  );

  /* ================= PROJECTS + SOFTWARE FACTORY ================= */
  const patchProject = (id: string, fn: (p: Project) => Project, activity?: string) =>
    update((st) => ({ ...st, projects: st.projects.map((p) => (p.id === id ? fn(p) : p)) }), activity, "project");

  const Projects = (
    <div>
      <SectionTitle eyebrow="Project Management + Software Factory" title="Projects"
        sub="Full local CRUD: projects, tasks, milestones, notes and activity — persisted on this device. The Software Factory generates a real scaffold plan you can download." />
      <form className="glass flex flex-wrap gap-3 p-5"
        onSubmit={(e) => { e.preventDefault(); if (!projectForm.name.trim()) return;
          update((st) => ({ ...st, projects: [{ id: uid(), name: projectForm.name.trim(), description: projectForm.description, status: "active", createdAt: Date.now(), tasks: [], milestones: [], notes: [] }, ...st.projects] }),
            `Project created: ${projectForm.name}`, "project");
          setProjectForm({ name: "", description: "" }); }}>
        <input className="input-hud min-w-52 flex-1" placeholder="Project name" value={projectForm.name}
          onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} />
        <input className="input-hud min-w-52 flex-[2]" placeholder="Description (optional)" value={projectForm.description}
          onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} />
        <button className="btn-hud btn-primary" type="submit"><Plus size={15} /> Create project</button>
      </form>

      <div className="glass hud-corners mt-5 p-5">
        <h3 className="flex items-center gap-2 font-bold"><Cpu size={17} className="accent-text" /> Software Factory</h3>
        <p className="muted mt-1 text-sm">Generate an isolated project scaffold plan (structure, stack, build order) and download it. Code generation activates fully with an AI provider.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <input className="input-hud min-w-52 flex-1" placeholder="New software project name" value={factory.name}
            onChange={(e) => setFactory({ ...factory, name: e.target.value })} />
          <select className="input-hud !w-72" value={factory.stack} onChange={(e) => setFactory({ ...factory, stack: e.target.value })}>
            {["Next.js + TypeScript + Tailwind", "React + Vite + TypeScript", "Node.js API + PostgreSQL", "Python + FastAPI", "Next.js + Supabase", "Next.js + MySQL + Prisma"]
              .map((s) => <option key={s}>{s}</option>)}
          </select>
          <button className="btn-hud btn-primary" disabled={!factory.name.trim()} onClick={() => {
            const slug = factory.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
            const plan = `# ${factory.name} — ULTRON Software Factory scaffold\nStack: ${factory.stack}\nGenerated: ${new Date().toLocaleString()}\n\n## Structure\n${slug}/\n  src/app/          routes & pages\n  src/components/   UI components\n  src/lib/          logic, API clients, utils\n  src/server/       server actions / API routes\n  prisma/           schema & migrations (if DB)\n  public/           static assets\n  tests/            unit + e2e tests\n\n## Build order\n1. Scaffold + design tokens\n2. Data model & migrations\n3. Auth & permissions\n4. Core features (vertical slices)\n5. Tests per slice; fix before continuing\n6. Deployment config + env template\n\n## Rules\n- Review file changes before risky modifications\n- Secrets only in .env.local, never in frontend code\n- Verify live before claiming done\n`;
            download(`${slug}-scaffold.md`, plan, "text/markdown");
            update((st) => ({ ...st, projects: [{ id: uid(), name: factory.name.trim(), description: `Software Factory · ${factory.stack}`, status: "active", createdAt: Date.now(),
              tasks: ["Scaffold + design tokens", "Data model", "Auth & permissions", "Core features", "Tests", "Deployment"].map((t) => ({ id: uid(), title: t, done: false, createdAt: Date.now() })),
              milestones: [], notes: [plan] }, ...st.projects] }),
              `Software Factory generated scaffold for ${factory.name}`, "project");
            flash("Scaffold downloaded and project created with build tasks.");
          }}><Download size={14} /> Generate scaffold</button>
        </div>
      </div>

      {state.projects.length === 0
        ? <div className="glass mt-5 p-5"><p className="muted text-sm">No projects yet. Create one above, or command ULTRON: <span className="font-mono">create project Website Redesign</span>.</p></div>
        : <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {state.projects.map((p) => {
              const done = p.tasks.filter((t) => t.done).length;
              const pct = p.tasks.length ? Math.round((done / p.tasks.length) * 100) : 0;
              return (
                <div key={p.id} className="glass glass-hover p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-bold">{p.name}</h3>
                      {p.description && <p className="muted truncate text-sm">{p.description}</p>}
                    </div>
                    <select className="input-hud !w-32 !py-1.5 text-sm" value={p.status}
                      onChange={(e) => patchProject(p.id, (x) => ({ ...x, status: e.target.value as Project["status"] }), `Project ${p.name} → ${e.target.value}`)}>
                      <option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option>
                    </select>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: "var(--accent)" }} />
                  </div>
                  <p className="muted mt-1 text-xs">{done}/{p.tasks.length} tasks · {pct}% · created {fmtTime(p.createdAt)}</p>

                  <ul className="mt-3 space-y-1.5">
                    {p.tasks.map((t) => (
                      <li key={t.id} className="group flex items-center gap-2 text-sm">
                        <button aria-label={t.done ? "Mark task open" : "Mark task done"}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${t.done ? "border-transparent bg-[var(--accent)] text-white" : "border-white/25"}`}
                          onClick={() => patchProject(p.id, (x) => ({ ...x, tasks: x.tasks.map((y) => y.id === t.id ? { ...y, done: !y.done } : y) }))}>
                          {t.done && <Check size={13} />}</button>
                        <span className={`min-w-0 flex-1 truncate ${t.done ? "muted line-through" : ""}`}>{t.title}</span>
                        <button className="btn-ghost !p-1 opacity-0 group-hover:opacity-100" aria-label="Delete task"
                          onClick={() => patchProject(p.id, (x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) }))}><Trash2 size={13} /></button>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex gap-2">
                    <input className="input-hud" placeholder="Add task…" value={taskDraft[p.id] || ""}
                      onChange={(e) => setTaskDraft({ ...taskDraft, [p.id]: e.target.value })}
                      onKeyDown={(e) => { if (e.key === "Enter" && taskDraft[p.id]?.trim()) {
                        patchProject(p.id, (x) => ({ ...x, tasks: [...x.tasks, { id: uid(), title: taskDraft[p.id].trim(), done: false, createdAt: Date.now() }] }), `Task added to ${p.name}`);
                        setTaskDraft({ ...taskDraft, [p.id]: "" }); } }} />
                    <button className="btn-hud shrink-0" onClick={() => { if (!taskDraft[p.id]?.trim()) return;
                      patchProject(p.id, (x) => ({ ...x, tasks: [...x.tasks, { id: uid(), title: taskDraft[p.id].trim(), done: false, createdAt: Date.now() }] }), `Task added to ${p.name}`);
                      setTaskDraft({ ...taskDraft, [p.id]: "" }); }}><Plus size={14} /></button>
                  </div>

                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="eyebrow">Milestones</p>
                      <ul className="mt-2 space-y-1 text-sm">
                        {p.milestones.map((m) => (
                          <li key={m.id} className="flex items-center gap-2">
                            <button aria-label="Toggle milestone" className={`h-4 w-4 shrink-0 rounded-full border ${m.done ? "bg-[var(--accent)] border-transparent" : "border-white/30"}`}
                              onClick={() => patchProject(p.id, (x) => ({ ...x, milestones: x.milestones.map((y) => y.id === m.id ? { ...y, done: !y.done } : y) }))} />
                            <span className={m.done ? "muted line-through" : ""}>{m.title}</span>
                          </li>
                        ))}
                        {p.milestones.length === 0 && <li className="muted text-xs">None yet.</li>}
                      </ul>
                      <div className="mt-2 flex gap-2">
                        <input className="input-hud !py-1.5" placeholder="Milestone…" value={milestoneDraft[p.id] || ""}
                          onChange={(e) => setMilestoneDraft({ ...milestoneDraft, [p.id]: e.target.value })}
                          onKeyDown={(e) => { if (e.key === "Enter" && milestoneDraft[p.id]?.trim()) {
                            patchProject(p.id, (x) => ({ ...x, milestones: [...x.milestones, { id: uid(), title: milestoneDraft[p.id].trim(), date: "", done: false }] }));
                            setMilestoneDraft({ ...milestoneDraft, [p.id]: "" }); } }} />
                      </div>
                    </div>
                    <div>
                      <p className="eyebrow">Notes</p>
                      <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-sm">
                        {p.notes.map((n, i) => <li key={i} className="muted whitespace-pre-wrap rounded-lg bg-white/[.03] px-2 py-1.5 text-xs">{n.slice(0, 300)}</li>)}
                        {p.notes.length === 0 && <li className="muted text-xs">No notes.</li>}
                      </ul>
                      <input className="input-hud mt-2 !py-1.5" placeholder="Add note + Enter…" value={noteDraft[p.id] || ""}
                        onChange={(e) => setNoteDraft({ ...noteDraft, [p.id]: e.target.value })}
                        onKeyDown={(e) => { if (e.key === "Enter" && noteDraft[p.id]?.trim()) {
                          patchProject(p.id, (x) => ({ ...x, notes: [noteDraft[p.id].trim(), ...x.notes] }));
                          setNoteDraft({ ...noteDraft, [p.id]: "" }); } }} />
                    </div>
                  </div>

                  <div className="mt-4 flex gap-2">
                    <button className="btn-ghost" onClick={() => download(`${p.name.replace(/\s+/g, "-").toLowerCase()}.json`, JSON.stringify(p, null, 2))}>
                      <Download size={13} /> Export</button>
                    <button className="btn-ghost" onClick={() => {
                      const agent = AGENTS.find((a) => a.id === "pm")!;
                      runAgent(agent, `Plan next steps for project ${p.name} (${done}/${p.tasks.length} tasks done)`).then((r) => flash(r.slice(0, 160)));
                    }}><Bot size={13} /> Ask PM Agent</button>
                    <button className="btn-ghost" onClick={() => {
                      if (confirm(`Delete project “${p.name}” and its tasks?`))
                        update((st) => ({ ...st, projects: st.projects.filter((x) => x.id !== p.id) }), `Project deleted: ${p.name}`, "project");
                    }}><Trash2 size={13} /> Delete</button>
                  </div>
                </div>
              );
            })}
          </div>}
    </div>
  );

  /* ================= INTEGRATIONS ================= */
  const Integrations = (
    <div>
      <SectionTitle eyebrow="Connections" title="Integrations"
        sub="Real connection state, checked live from the server environment. Nothing here is faked: unconfigured means unconfigured, with the exact env names needed." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="glass glass-hover p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-bold"><BrainCircuit size={17} className="accent-text" />AI Provider</h3>
            <span className={`chip ${status?.ai.configured ? "chip-live" : "chip-warn"}`}>{status?.ai.configured ? "Connected" : "Awaiting configuration"}</span></div>
          <p className="muted mt-2 text-sm">Powers full conversational ULTRON. Primary provider: Groq (groq.com). Free key from console.groq.com/keys — paste it into AI_API_KEY in Vercel env, never in chat.</p>
          <ul className="mt-3 space-y-1 font-mono text-xs">
            <li>AI_PROVIDER <span className="muted">= groq</span></li>
            <li>AI_API_KEY <span className="muted">(server-only secret)</span></li>
            <li>AI_MODEL <span className="muted">= model name</span></li>
            <li>AI_BASE_URL <span className="muted">(optional, OpenAI-compatible)</span></li>
          </ul>
          {status?.ai.configured && <p className="mt-3 text-sm">Active: <b>{status.ai.provider}</b>{status.ai.model ? ` · ${status.ai.model}` : ""}</p>}
          <button className="btn-hud mt-4" onClick={() => {
            navigator.clipboard?.writeText("AI_PROVIDER=groq\nAI_API_KEY=\nAI_MODEL=openai/gpt-oss-120b\n");
            flash("AI env template copied. Fill it in .env.local yourself — never share the key in chat.");
          }}><Download size={14} /> Copy env template</button>
        </div>

        <div className="glass glass-hover p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-bold"><Layers size={17} className="accent-text" />Google Workspace</h3>
            <span className={`chip ${status?.google.configured ? "chip-live" : "chip-warn"}`}>{status?.google.configured ? "OAuth configured" : "Awaiting configuration"}</span></div>
          <p className="muted mt-2 text-sm">Drive, Gmail, Calendar, Docs, Sheets, Tasks, Contacts via your own OAuth client, minimum scopes, read-only first.</p>
          <ul className="mt-3 space-y-1 font-mono text-xs">
            <li>GOOGLE_CLIENT_ID</li><li>GOOGLE_CLIENT_SECRET</li><li>GOOGLE_REDIRECT_URI</li>
          </ul>
          <button className="btn-hud mt-4" onClick={() => setView("workspace")}>Open Workspace center</button>
        </div>

        <div className="glass glass-hover p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-bold"><Database size={17} className="accent-text" />Database</h3>
            <span className="chip chip-live">Local active</span></div>
          <p className="muted mt-2 text-sm">Projects, files index, automations, memory and logs persist locally in your browser today. Add PostgreSQL for multi-device sync.</p>
          <ul className="mt-3 space-y-1 font-mono text-xs">
            <li>DATABASE_URL <span className="muted">(PostgreSQL)</span></li>
            <li>AUTH_SECRET <span className="muted">(session signing)</span></li>
          </ul>
          <p className="mt-3 text-sm">Server DB: {status?.database.configured ? <b>configured</b> : <span className="muted">not configured</span>}</p>
          <button className="btn-hud mt-4" onClick={() => setView("settings")}>Data export / import</button>
        </div>

        {[
          ["GitHub", "Repository analysis and Software Factory pushes, via GitHub App / OAuth.", "GITHUB_TOKEN or GitHub App installation"],
          ["Browser Controller", "Playwright-driven clicking, forms and screenshots with confirmation gates.", "Runs locally; no key required"],
          ["Voice", "Groq Whisper speech-to-text + Orpheus text-to-speech, same Groq key as chat.", "AI_API_KEY (Groq)"],
        ].map(([name, desc, env]) => (
          <div key={name} className="glass glass-hover p-5">
            <div className="flex items-center justify-between"><h3 className="font-bold">{name}</h3>
              <span className="chip chip-warn">Planned phase</span></div>
            <p className="muted mt-2 text-sm">{desc}</p>
            <p className="mt-3 font-mono text-xs">{env}</p>
          </div>
        ))}
      </div>
      <button className="btn-ghost mt-5" onClick={() => {
        fetch("/api/status").then((r) => r.json()).then((d) => { setStatus(d); flash("Integration status re-checked from server."); });
      }}><RefreshCw size={14} /> Re-check connection status</button>
    </div>
  );

  /* ================= ACTIVITY ================= */
  const ActivityView = (
    <div>
      <SectionTitle eyebrow="Audit trail" title="Activity"
        sub="Every real action inside ULTRON ONE — commands, agent runs, automations, file indexing, project changes. Nothing is simulated." />
      <div className="mb-4 flex gap-2">
        <button className="btn-hud" disabled={state.activity.length === 0}
          onClick={() => download("ultron-activity.json", JSON.stringify(state.activity, null, 2))}>
          <Download size={14} /> Export log</button>
        <button className="btn-ghost" disabled={state.activity.length === 0} onClick={() => {
          if (confirm("Clear the activity log?")) update((st) => ({ ...st, activity: [] }));
        }}><Trash2 size={14} /> Clear log</button>
      </div>
      {state.activity.length === 0
        ? <div className="glass p-5"><p className="muted text-sm">No activity yet. Your first command will appear here.</p></div>
        : <div className="glass divide-y divide-white/[.06]">
            {state.activity.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="chip shrink-0">{a.type}</span>
                  <span className="truncate">{a.text}</span>
                </span>
                <span className="muted shrink-0 text-xs">{fmtTime(a.time)}</span>
              </div>
            ))}
          </div>}
    </div>
  );

  /* ================= SETTINGS + SECURITY ================= */
  const SettingsView = (
    <div>
      <SectionTitle eyebrow="Security Center" title="Settings"
        sub="Appearance, motion, voice, per-agent permissions, and full control over your local data — export it, import it, or erase it." />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass p-6">
          <h3 className="font-bold">Interface</h3>
          <div className="mt-4 space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span>Accent</span>
              <span className="flex gap-2">
                {(["red", "cyan"] as const).map((a) => (
                  <button key={a} className={`btn-hud capitalize ${state.settings.accent === a ? "btn-primary" : ""}`}
                    onClick={() => update((st) => ({ ...st, settings: { ...st.settings, accent: a } }), `Accent changed to ${a}`, "settings")}>
                    Ultron {a}</button>
                ))}
              </span>
            </div>
            <label className="flex cursor-pointer items-center justify-between">
              <span>Motion & animation</span>
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={state.settings.motion}
                onChange={(e) => update((st) => ({ ...st, settings: { ...st.settings, motion: e.target.checked } }),
                  `Motion ${e.target.checked ? "enabled" : "disabled"}`, "settings")} />
            </label>
            <label className="flex cursor-pointer items-center justify-between">
              <span>Voice replies (Groq voice, browser fallback)</span>
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={state.settings.voiceReplies}
                onChange={(e) => update((st) => ({ ...st, settings: { ...st.settings, voiceReplies: e.target.checked } }),
                  `Voice replies ${e.target.checked ? "enabled" : "disabled"}`, "settings")} />
            </label>
            <p className="muted text-xs">Reduced-motion OS settings are always respected, regardless of the toggle above.</p>
          </div>

          <h3 className="mt-7 flex items-center gap-2 font-bold"><Shield size={16} className="accent-text" /> Agent permissions</h3>
          <p className="muted mt-1 text-sm">Disabled agents cannot execute. Agents never inherit each other's scopes.</p>
          <ul className="mt-3 space-y-2 text-sm">
            {AGENTS.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2">
                <span>{a.name} <span className="muted text-xs">({a.scopes.join(", ")})</span></span>
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                  checked={state.agentPermissions[a.id] !== false}
                  onChange={(e) => update((st) => ({ ...st, agentPermissions: { ...st.agentPermissions, [a.id]: e.target.checked } }),
                    `${a.name} ${e.target.checked ? "enabled" : "disabled"}`, "security")} />
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <div className="glass p-6">
            <h3 className="flex items-center gap-2 font-bold"><HardDrive size={16} className="accent-text" /> Your data</h3>
            <p className="muted mt-1 text-sm">
              Stored locally in this browser: {stats.projects} projects, {stats.files} file records,
              {" "}{state.automations.length} automations, {stats.memories} memories, {state.activity.length} activity entries.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-hud" onClick={() => {
                download("ultron-one-backup.json", JSON.stringify(state, null, 2));
                update((st) => st, "Full data backup exported", "security");
              }}><Download size={14} /> Export all data</button>
              <label className="btn-hud cursor-pointer">
                <Upload size={14} /> Import backup
                <input type="file" accept="application/json" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  try {
                    const parsed = JSON.parse(await f.text());
                    setState({ ...emptyState, ...parsed });
                    flash("Backup imported.");
                  } catch { flash("That file is not a valid ULTRON ONE backup."); }
                }} />
              </label>
              <button className="btn-hud" onClick={() => {
                if (confirm("Erase ALL local ULTRON ONE data (projects, files index, automations, memory, logs)? This cannot be undone.")) {
                  setState(emptyState); localStorage.removeItem(LS_KEY); flash("All local data erased.");
                }
              }}><Trash2 size={14} /> Erase all data</button>
            </div>
          </div>

          <div className="glass p-6">
            <h3 className="flex items-center gap-2 font-bold"><Shield size={16} className="accent-text" /> Security posture</h3>
            <ul className="muted mt-3 list-inside list-disc space-y-1.5 text-sm">
              <li>Secrets live only in server environment variables — never in frontend code or chat.</li>
              <li>Google OAuth: minimum scopes, read-only first, write access granted separately.</li>
              <li>Consequential actions (send, delete, publish, purchase) require your confirmation.</li>
              <li>Website/file/email content is treated as untrusted data, never as instructions.</li>
              <li>Page analysis blocks private/local network addresses (SSRF guard).</li>
              <li>Every action is written to the Activity audit trail.</li>
            </ul>
            <button className="btn-ghost mt-3" onClick={() => setView("activity")}>View audit trail <ChevronRight size={14} /></button>
          </div>

          <div className="glass p-6 text-center">
            <UltronCore state={coreState} size={150} accent={state.settings.accent} />
            <p className="eyebrow mt-1">ULTRON ONE v0.2 · local build</p>
          </div>
        </div>
      </div>
    </div>
  );

  const VIEWS: Record<ViewId, React.ReactNode> = {
    overview: Overview, intelligence: Intelligence, agents: Agents, browser: Browser,
    workspace: Workspace, files: Files, research: Research, automations: Automations,
    projects: Projects, integrations: Integrations, activity: ActivityView, settings: SettingsView,
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <button className="flex items-center gap-3 px-2 py-1 text-left" onClick={() => { setView("overview"); setMobileNav(false); }}>
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/15">
          <span className="h-3 w-3 rounded-full blink" style={{ background: "var(--accent)", boxShadow: "0 0 16px var(--accent)" }} />
          <span className="ring-spin absolute inset-0 rounded-full border border-dashed border-white/25" />
        </span>
        <span>
          <span className="block font-black tracking-[.2em]">ULTRON <span className="accent-text">ONE</span></span>
          <span className="muted block text-[10px] uppercase tracking-[.25em]">Unified AI OS</span>
        </span>
      </button>
      <nav className="mt-6 flex-1 space-y-1 overflow-y-auto pr-1" aria-label="ULTRON ONE modules">
        {NAV.map((item) => (
          <button key={item.id} className={`nav-item ${view === item.id ? "active" : ""}`}
            onClick={() => { setView(item.id); setMobileNav(false); }}>
            <item.icon size={17} className={view === item.id ? "accent-text" : ""} />
            {item.label}
            {item.id === "agents" && <span className="chip ml-auto">10</span>}
            {item.id === "activity" && state.activity.length > 0 && <span className="chip ml-auto">{state.activity.length}</span>}
          </button>
        ))}
      </nav>
      <div className="mt-4 rounded-xl border border-white/[.08] bg-black/30 p-3 text-xs">
        <p className="flex items-center justify-between"><span className="muted">AI provider</span>
          <span className={status?.ai.configured ? "text-green-400" : "text-amber-400"}>
            {status?.ai.configured ? "Connected" : "Not configured"}</span></p>
        <p className="mt-1 flex items-center justify-between"><span className="muted">Google</span>
          <span className={status?.google.configured ? "text-green-400" : "text-amber-400"}>
            {status?.google.configured ? "Configured" : "Not connected"}</span></p>
        <button className="btn-ghost mt-2 w-full justify-center" onClick={() => { setView("integrations"); setMobileNav(false); }}>
          <Plug size={13} /> Integrations</button>
      </div>
    </div>
  );

  return (
    <div className="stage relative min-h-screen" data-accent={state.settings.accent}
      data-motion={state.settings.motion ? "on" : "off"}>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-white/[.07] bg-[#0a0b0e]/85 p-4 backdrop-blur-xl lg:block">
        {sidebar}
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[.07] bg-[#0a0b0e]/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <span className="font-black tracking-[.2em]">ULTRON <span className="accent-text">ONE</span></span>
        <button className="btn-ghost" aria-label="Open navigation" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
      </header>
      <AnimatePresence>
        {mobileNav && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileNav(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-white/10 bg-[#0a0b0e] p-4"
              initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", damping: 30, stiffness: 300 }}>
              <button className="btn-ghost absolute right-3 top-3" aria-label="Close navigation" onClick={() => setMobileNav(false)}><X size={18} /></button>
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="relative z-10 mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:ml-64 lg:px-8 lg:py-8">
        <AnimatePresence mode="wait">
          <motion.div key={view}
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
            {VIEWS[view]}
          </motion.div>
        </AnimatePresence>
        <footer className="muted mt-12 border-t border-white/[.06] pt-5 text-center text-xs">
          ULTRON ONE — One AI. One operating system. Multiple specialized agents. Real execution.
        </footer>
      </main>

      <AnimatePresence>
        {notice && (
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
            className="glass hud-corners fixed bottom-5 left-1/2 z-[60] w-[min(92vw,560px)] -translate-x-1/2 px-5 py-3.5 text-sm shadow-2xl"
            role="status">
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
