# ULTRON ONE — The Unified AI Operating System

One AI — ULTRON. One operating system — ULTRON ONE. Multiple specialized
agents, connected digital workspace, controlled automation, real execution.

Standalone Next.js 16.4.6 + React 19 + TypeScript + Tailwind CSS v4 +
Framer Motion app. The living ULTRON core is ThreeUI Community's
`OrbitalSphereBackground` (MIT, `@designcodeio/threeui`); button/glass
patterns adapted from Uiverse (MIT); cinematic dark-stage choreography
researched from MotionSites (pattern only — prompts are paywalled, none
copied). Source record: `~/workspace/animation-library/ultron-one-sources.md`.

## Run

```bash
npm install
npm run build   # webpack build (pinned: Next 16.5.1 SIGBUS-crashes in some VMs)
npm start       # http://localhost:3000
```

## Modules — what is real today

| Module | Real functionality |
|---|---|
| Overview / Command Center | Live ULTRON core (reacts to typing/processing), honest system status, real data counts, recent activity, command bar + quick commands |
| ULTRON Intelligence | Chat with provider abstraction (`/api/ai`); without a key, commands route to real local tools/agents — never fake AI replies. Voice input (Web Speech, supported browsers), optional voice replies, user-controlled memory (add/delete) |
| Agents | All 10 specialists with roles + permission scopes; orchestrator routes commands by keyword scoring; each agent runs a real local tool (create project/research/automation, summarize, analyze, QA integrity check…); run history, logs, retry, per-agent enable/disable |
| Browser | Open sites; real server-side page analysis (`/api/analyze`: title, meta, headings, word count, excerpt summary) with SSRF guard; bookmarks; save analysis to Research |
| Workspace | Google integration center: 7 services, exact OAuth scopes, setup steps, env template copy. Honestly **awaiting configuration** until you supply an OAuth client |
| File Intelligence | In-browser upload → classification, extractive summary, SHA-256 duplicate detection, full-text search. Text/MD/CSV/JSON/code + PDF text-layer. Nothing leaves the device |
| Research | Source collection, notes with extractive summaries, analyze-source, Markdown brief export |
| Automations | Workflow builder: manual / daily schedule / on-file / on-command triggers, multi-step actions (log, memory note, create task, review files), run history, pause/enable, retry via Run now |
| Projects + Software Factory | Full CRUD projects/tasks/milestones/notes, progress, export; Software Factory generates a downloadable scaffold plan + build tasks |
| Integrations | Live server-checked connection state (`/api/status`, booleans only), exact env names, copyable templates |
| Activity | Real audit trail of every action, export/clear |
| Settings / Security Center | Accent (Ultron red/cyan), motion toggle, voice replies, per-agent permissions, export/import/erase all local data, security posture |

Persistence: localStorage on this device (export/import backup included).
Responsive, `prefers-reduced-motion` respected.

## Awaiting configuration (needs your credentials — never paste secrets in chat)

Copy `.env.example` to `.env.local` and fill values yourself:

- `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, optional `AI_BASE_URL` —
  Groq (groq.com, free key at console.groq.com/keys) by default; other OpenAI-compatible APIs or Google Gemini also supported. Until set, `/api/ai` returns an
  honest 501 and local routing handles commands.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` —
  your Google Cloud OAuth client (minimum scopes, read-only first). The
  authorization-flow endpoint is the next Google phase.
- `DATABASE_URL`, `AUTH_SECRET` — PostgreSQL for multi-device sync/auth
  (local persistence works without it).

## Next phases

1. Google OAuth flow + Drive/Gmail/Calendar/Docs/Sheets/Tasks/Contacts APIs
2. Playwright browser controller (click/forms/screenshots, confirmation gates)
3. PostgreSQL + Prisma + auth; pgvector semantic memory
4. GitHub integration for Software Factory
5. Background job runner for automations when the app is closed
6. Deployment (Vercel) once credentials are configured

## Security rules baked in

Secrets only in server env vars; confirmation before consequential actions;
external content treated as untrusted data; SSRF guard on page analysis;
agents never inherit each other's scopes; full audit trail.
