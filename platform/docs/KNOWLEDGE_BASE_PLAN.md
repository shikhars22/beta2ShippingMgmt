# Aether Project Command & Sync Platform — Knowledge Base Plan

## 1. Objective
Establish a single, living set of technical and operational docs under `platform/docs/` so any engineer or PM can understand, run, extend, and troubleshoot the platform without relying on tribal knowledge or LLM chat history.

## 2. Proposed Documentation Structure (`platform/docs/`)
1. **`01_ARCHITECTURE.md` — System Architecture & Data Flow**
   - FastAPI backend (`platform/backend/server.py`) + React/Vite/Tailwind frontend (`platform/frontend/src/`).
   - Zero-LLM deterministic design: how cached snapshots (`platform/cache/{project}_snapshot.json`) and incremental Jira delta sync (`{project}_raw.json` + `last_sync_jql`) work.
   - Authentication flows (Jira API token via `mcp_config.json` / env, Microsoft Graph MSAL cache via `planner-mcp`).

2. **`02_GOVERNANCE_AND_RGB_RULES.md` — Stage-Gate Model & Health Classification**
   - Stage-Gate hierarchy (`[GATE 1A/1B]` through `[GATE 6A/6B]` & `[SHIPPING GATE 1/2]`), Wave 1 (`<= 1.5 mo`, no changes) vs Wave 2 (`> 1.5 mo` or custom changes).
   - Red / Green / Blue classification rules (`Red`: overdue or dependency/date conflict; `Green`: `In Progress` or `start_date <= today`; `Blue`: `Done` or `start_date > today` when not `In Progress`).
   - Canonical project phase ordering (`platform/config/project_phases.json`) for Gantt Epics.

3. **`03_SYNC_AND_DEDUPLICATION.md` — Bidirectional Jira ↔ Teams Planner Sync Spec**
   - Explicit 1-to-1 mapping (`platform/config/jira_planner_map.json`) and Gate checklist mapping (`platform/config/planner_checklist_map.json`).
   - Field-level mapping: Jira `Start/Due` (`customfield_10015`/`duedate`) vs Jira `Planner Start/Due` (`customfield_10084`/`customfield_10083`) vs Teams Planner `startDateTime`/`dueDateTime`.
   - Containment-based comment & link deduplication (`sync_planner_comments_and_links_to_jira.py`, `sync_jira_comments_to_planner.py`) with origin metadata.
   - Automatic post-sync duplicate detection and elimination (`_eliminate_planner_duplicates`).

4. **`04_CONFIG_AND_SCRIPTS_REFERENCE.md` — Configuration & Automation Scripts**
   - Schema & maintenance guide for `projects_registry.json`, `jira_planner_map.json`, `planner_checklist_map.json`, and `project_phases.json`.
   - Inventory of `scripts/` (date sync, comment sync, owner reassignment, task creation with daily hours-logging template).

5. **`05_RUNBOOK_AND_TROUBLESHOOTING.md` — Day-to-Day Operations & Onboarding**
   - How to start/stop local servers (`run_platform.sh` / PowerShell commands).
   - How to onboard a new project or team member (`owners` AAD ID + email mapping).
   - Common failure modes (MSAL token expiry, Jira 400 field screen errors, Graph 429 rate limits).

## 3. Rollout Phases
- **Phase 1**: Document Architecture, Config Schemas, and Governance/RGB Rules (`01`, `02`, `04`).
- **Phase 2**: Document Sync/Dedup Spec and Operational Runbook (`03`, `05`).
- **Phase 3**: Link docs from `README.md` and keep updated alongside any PR touching `server.py` or `platform/config/`.
