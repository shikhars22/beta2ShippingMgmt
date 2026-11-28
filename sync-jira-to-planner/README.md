# Sync Jira to Planner — Skill, Workflow & Evals

This module encapsulates the **Post-Standup Jira ↔ Teams Planner Synchronization** process for the **Beta 2 Shipping Management (`B2S`)** project. It is structured as the foundation for an automated **Sync Management Platform** (patterned after the *Work Log Post Generator Platform*).

## Contents

| File / Folder | Purpose |
| :--- | :--- |
| [`SKILL.md`](./SKILL.md) | Full Antigravity Skill specification, field IDs, Azure AD owner mappings, and execution runbook. |
| [`WORKFLOW.md`](./WORKFLOW.md) | Concise 7-step post-standup workflow checklist (also registered globally & locally for `/sync-jira-to-planner`). |
| [`evals/evals.json`](./evals/evals.json) | Structured evaluation dataset covering date sync, missing/not-done filtering, owner mapping, tag/suffix rules, redundancy detection, and comment deduplication. |
| [`evals/run_evals.py`](./evals/run_evals.py) | Offline deterministic Python test runner that validates all sync rules without touching production Jira or Planner boards. |

## Slash Command Usage

Invoke the workflow/skill in chat using:
```text
/sync-jira-to-planner
```

Registered in:
* **Local Workspace**: `.agents/skills/sync-jira-to-planner/SKILL.md` & `.agents/workflows/sync-jira-to-planner.md`
* **Global Config**: `~/.gemini/config/skills/sync-jira-to-planner/SKILL.md` & `~/.gemini/config/global_workflows/sync-jira-to-planner.md`
