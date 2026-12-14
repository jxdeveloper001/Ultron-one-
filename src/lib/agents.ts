export interface AgentDef {
  id: string; name: string; role: string; scopes: string[];
  keywords: string[]; localTool: string;
}

export const AGENTS: AgentDef[] = [
  { id: "research", name: "Research Agent", role: "Collects sources, builds comparison notes and research briefs.",
    scopes: ["research:write", "notes:write"], keywords: ["research", "find", "compare", "investigate", "latest"],
    localTool: "Creates a research entry with your query and notes for source collection." },
  { id: "development", name: "Development Agent", role: "Plans software architecture, project structures and build steps.",
    scopes: ["projects:write", "notes:write"], keywords: ["build", "create app", "architecture", "next.js", "website", "develop"],
    localTool: "Generates a structured build plan and saves it to a project." },
  { id: "coding", name: "Coding Agent", role: "Writes, debugs and reviews code; produces implementation checklists.",
    scopes: ["projects:write", "notes:write"], keywords: ["code", "bug", "debug", "function", "fix", "refactor"],
    localTool: "Produces an implementation/debug checklist saved as a project note." },
  { id: "design", name: "Design Agent", role: "UI/UX direction, visual systems and component polish plans.",
    scopes: ["notes:write"], keywords: ["design", "ui", "ux", "layout", "color", "animation"],
    localTool: "Produces a design direction brief saved to memory/notes." },
  { id: "automation", name: "Automation Agent", role: "Designs trigger-based workflows and schedules.",
    scopes: ["automations:write"], keywords: ["automate", "automation", "workflow", "schedule", "every day", "trigger"],
    localTool: "Creates a real local automation you can run and edit." },
  { id: "data", name: "Data Analysis Agent", role: "Analyzes text/data you provide: counts, keywords, structure.",
    scopes: ["files:read", "notes:write"], keywords: ["analyze", "data", "statistics", "count", "chart"],
    localTool: "Runs real local text analysis (words, sentences, top keywords)." },
  { id: "pm", name: "Project Manager Agent", role: "Tasks, milestones, timelines and progress tracking.",
    scopes: ["projects:write", "tasks:write"], keywords: ["task", "project", "milestone", "plan", "deadline", "todo"],
    localTool: "Creates projects/tasks/milestones in the local database." },
  { id: "document", name: "Document Intelligence Agent", role: "Summarizes, classifies and extracts from your documents.",
    scopes: ["files:read", "files:write"], keywords: ["summarize", "document", "pdf", "extract", "classify"],
    localTool: "Extractive summarization of local text/files, fully in-browser." },
  { id: "web", name: "Web Assistant Agent", role: "Opens and analyzes websites you point it at.",
    scopes: ["browser:open", "browser:analyze"], keywords: ["open", "website", "browse", "url", "http"],
    localTool: "Server-side page analysis (title, meta, text stats) via /api/analyze." },
  { id: "qa", name: "Quality Assurance Agent", role: "Verifies local data integrity and checks work before delivery.",
    scopes: ["data:read"], keywords: ["test", "verify", "check", "qa", "quality"],
    localTool: "Runs real integrity checks over your local ULTRON ONE data." },
];

export function routeToAgent(command: string): AgentDef {
  const c = command.toLowerCase();
  let best = AGENTS[6]; let bestScore = 0;
  for (const a of AGENTS) {
    const score = a.keywords.reduce((s, k) => s + (c.includes(k) ? k.length : 0), 0);
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}
