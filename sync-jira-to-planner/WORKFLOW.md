---
name: sync-jira-to-planner
description: Post-standup synchronization workflow between Jira Cloud (B2S) and Microsoft Teams Planner (Alix Labs Beta, Alpha).
---

# Sync Jira to Planner

Run this workflow after each standup meeting to keep **Jira Cloud (`B2S`)** and **Microsoft Teams Planner (`Alix Labs Beta, Alpha`)** completely synchronized.

---

## Workflow Checklist

1. **Sync Planner Dates -> Jira Custom Fields**
   - Read `startDateTime` and `dueDateTime` from Teams Planner tasks.
   - Populate `Planner Start Date ` (`customfield_10084`) and `Planner due date` (`customfield_10083`) in Jira.
   - Leave fields blank (`None`) for Jira issues not present in Teams Planner.

2. **Identify Missing Jira Issues in Planner**
   - List all `B2S` issues that do not exist in Teams Planner.

3. **Filter "Not Done" & Resolve Owners**
   - Filter the missing list to **Not Done** actionable tasks (excluding `Done` issues and `Epic` containers).
   - Extract the functional owner from Jira's **`AssignedTo`** custom field (`customfield_10077`).

4. **Create Missing Tasks in Teams Planner**
   - Assign each new task in Planner to the owner resolved from Jira `AssignedTo`.
   - Apply the **`B2`** tag (`category1`), functional domain tag (`Packaging`, `Cleaning`, `Engineering readiness`, `Product realization`), and Wave/Gate tags (`Wave 1`, `Wave 2`, `Gate`).
   - Set Planner Start & Due dates equal to Jira Start (`customfield_10015`) & Due (`duedate`).
   - Ensure `- W1`, `- W2`, or `- W1 & W2` suffixes match on wave/gate tasks.

5. **Enforce Zero Redundancies in Teams Planner**
   - Check for semantic duplicates or Epic header tasks.
   - Remove any redundant tasks and align Jira `Planner Start Date` / `Planner due date` to the surviving original tasks.

6. **Sync Comments & File Links (Planner -> Jira)**
   - Pull all task chat messages (`/beta/planner/tasks/{id}/messages`) and attached file links (`references`) from Teams Planner.
   - Deduplicate against existing Jira comments; skip any comment or link already present in Jira.
   - Post only new comments and file links to the corresponding Jira issues.

7. **Final Integrity Check**
   - Verify 0 red conflict links across all Jira issues and dependency links.
   - Present a concise summary of changes, skipped duplicates, and current task counts.
