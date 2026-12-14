export type ViewId =
  | "overview" | "intelligence" | "agents" | "browser" | "workspace"
  | "files" | "research" | "automations" | "projects" | "integrations"
  | "activity" | "settings";

export interface Task { id: string; title: string; done: boolean; createdAt: number }
export interface Milestone { id: string; title: string; date: string; done: boolean }
export interface Project {
  id: string; name: string; description: string;
  status: "active" | "paused" | "completed";
  createdAt: number; tasks: Task[]; milestones: Milestone[]; notes: string[];
}
export interface ActivityEntry { id: string; time: number; type: string; text: string }
export interface AgentRun {
  id: string; agentId: string; task: string;
  status: "queued" | "running" | "completed" | "failed";
  log: string[]; result?: string; startedAt: number; finishedAt?: number;
}
export interface AutomationStep { action: string; value: string }
export interface Automation {
  id: string; name: string;
  trigger: "manual" | "daily" | "on-file" | "on-command";
  triggerValue: string; steps: AutomationStep[]; enabled: boolean;
  lastRunAt?: number; runHistory: { time: number; ok: boolean; detail: string }[];
}
export interface FileRecord {
  id: string; name: string; size: number; mime: string; category: string;
  summary: string; preview: string; hash: string; addedAt: number; duplicateOf?: string;
}
export interface ResearchItem {
  id: string; title: string; url: string; note: string; summary: string; addedAt: number;
}
export interface MemoryItem { id: string; text: string; createdAt: number }
export interface ChatMessage { id: string; role: "user" | "ultron"; text: string; time: number; via?: string }
export interface Bookmark { id: string; url: string; title: string; addedAt: number }

export interface UltronState {
  projects: Project[];
  activity: ActivityEntry[];
  agentRuns: AgentRun[];
  automations: Automation[];
  files: FileRecord[];
  research: ResearchItem[];
  memories: MemoryItem[];
  chat: ChatMessage[];
  bookmarks: Bookmark[];
  settings: { motion: boolean; accent: "red" | "cyan"; voiceReplies: boolean };
  agentPermissions: Record<string, boolean>;
}

export const emptyState: UltronState = {
  projects: [], activity: [], agentRuns: [], automations: [], files: [],
  research: [], memories: [], chat: [], bookmarks: [],
  settings: { motion: true, accent: "red", voiceReplies: false },
  agentPermissions: {},
};

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export const fmtTime = (t: number) =>
  new Date(t).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
