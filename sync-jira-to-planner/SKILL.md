---
name: sync-jira-to-planner
description: >-
  Post-standup bidirectional synchronization workflow between Jira Cloud (Project B2S)
  and Microsoft Teams Planner (Alix Labs Beta, Alpha). Use when the user asks to sync
  Jira and Planner after a standup meeting, copy Planner dates to Jira custom fields,
  identify and create missing Jira tasks in Planner with proper owners/tags, prune
  redundant Planner tasks, or sync Planner comments and file links back to Jira.
---

# Sync Jira to Planner

Standardized post-standup synchronization skill for **Aether Semiconductors Beta 2 Shipping Management**, designed as the core blueprint for the upcoming **Jira–Planner Sync Management Platform** (modeled after the *Work Log Post Generator Platform*).

> [!IMPORTANT]
> Always present the **Missing Issues List** and **Not-Done Actionable List** for review before mutating production boards unless the user explicitly authorizes end-to-end execution. Never commit plain-text API tokens to Git.

---

## Configuration & Identifiers

* **Jira Cloud Instance**: `https://aether-semiconductors.atlassian.net`
* **Jira Project Key**: `B2S`
* **Jira Custom Fields**:
  * Start Date: `customfield_10015`
  * Due Date: `duedate`
  * `AssignedTo` (Dropdown Owner): `customfield_10077`
  * `Planner Start Date `: `customfield_10084`
  * `Planner due date`: `customfield_10083`
* **Teams Planner Plan**: `Alix Labs Beta, Alpha` (`Z63IUvYBBkOqxD-6kzWT7-EAFK0m`)
* **Microsoft 365 Group**: `Project Management` (`6c690939-d0b0-4a6b-b492-5fd7b107962c`)
* **Planner Category Slots**:
  * `category1`: `B2` *(Required on all Beta 2 tasks)*
  * `category2`: `Packaging`
  * `category3`: `Wave 1`
  * `category4`: `Wave 2`
  * `category5`: `Awaiting Review`
  * `category6`: `Gate`
  * `category9`: `Engineering readiness`
  * `category13`: `B1` *(Exclude from B2S sync)*
  * `category18`: `Product realization`
  * `category21`: `Cleaning`

---

## Step-by-Step Procedure

### Step 1: Copy Teams Planner Dates into Jira Custom Fields
1. Fetch all active tasks from Teams Planner (`GET /v1.0/planner/plans/{PLAN_ID}/tasks`).
2. Match each Planner task to its corresponding Jira issue in `B2S` (using the mapping file or title similarity).
3. Copy Planner `startDateTime` and `dueDateTime` into Jira:
   * `customfield_10084` (`Planner Start Date `)
   * `customfield_10083` (`Planner due date`)
4. If a Jira issue does **not** exist in Teams Planner, leave both custom fields blank (`None`).
5. Reference helper: `scripts/sync_planner_dates_to_jira.py`

### Step 2: Identify Jira Issues Missing from Teams Planner
1. Compare all `B2S` Jira issues against the matched Teams Planner tasks.
2. Output the **complete list of Jira issues not yet created in Teams Planner** (key, summary, status, issue type).

### Step 3: Filter "Not Done" Issues & Determine Functional Owners
1. Filter the missing list to exclude issues with status `Done` and Epic containers (`issuetype == Epic`).
2. Output the **Not Done Actionable List**.
3. For each actionable task, read Jira's **`AssignedTo`** custom field (`customfield_10077`) to determine the functional owner and map to their Microsoft 365 Azure AD Object ID:
   * `Kunwar Pratap`: `ad6dab79-e214-4859-94c4-e52aa85fdebe`
   * `Devatade Tarun`: `c3d4b6ca-6763-492c-81f1-1bb506501674`
   * `Vimalan Francis`: `6b927674-b40a-427d-b234-7ee0d401efce`
   * `Shashikant Pandey`: `92536735-c19f-4130-ad66-fe9390f9e82e`
   * `Rajneesh Kumar`: `77f80dc5-242e-4edd-92dc-87671cbc100b`
   * `Vikrant Kumar`: `3ed79bfd-9b9d-4187-a847-f42cd955d828`
   * `Abhijeet Singh`: `98f71064-4f74-4373-9050-1bd3eab25ee5`
   * `Shikhar Kumar Gupta`: `a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea`

### Step 4: Create Missing Tasks in Teams Planner
For every actionable "Not Done" Jira task missing from Planner:
1. **Assignee**: Assign the Planner task to the exact Azure AD Object ID resolved from Jira's `AssignedTo` (`customfield_10077`).
2. **Tags**:
   * Always apply `category1: true` (`B2`).
   * Apply the functional domain category (`Packaging`, `Cleaning`, `Engineering readiness`, or `Product realization`).
   * Apply `Wave 1` (`category3`), `Wave 2` (`category4`), and `Gate` (`category6`) where applicable.
3. **Dates**: Set Planner `startDateTime` and `dueDateTime` equal to Jira's `customfield_10015` (Start Date) and `duedate` (Due Date).
4. **Naming**: Append `- W1`, `- W2`, or `- W1 & W2` suffixes on wave-scoped and gate tasks.
5. Reference helpers: `scripts/create_missing_planner_tasks.py`, `scripts/reassign_planner_tasks_to_owners.py`

### Step 5: Audit & Remove Redundant Tasks in Teams Planner
1. Scan all tasks in Teams Planner for:
   * Semantic duplicates (newly created tasks overlapping with pre-existing Planner tasks under slightly different wording).
   * High-level Jira Epic containers that duplicate granular execution tasks.
2. Delete confirmed redundancies via `DELETE /v1.0/planner/tasks/{id}` (with `If-Match: @odata.etag`).
3. Re-align Jira `Planner Start Date ` and `Planner due date` to the surviving original Planner tasks (and clear Epic containers to `None`).
4. Reference helper: `scripts/remove_planner_redundancies.py`

### Step 6: Sync Comments & File Links from Teams Planner to Jira
1. For each Beta 2 task (`category1: true` and not `category13: true`):
   * Fetch comments via `GET /beta/planner/tasks/{id}/messages`.
   * Fetch attached file references via `GET /v1.0/planner/tasks/{id}/details` (`references`).
2. Fetch existing Jira comments (`GET /rest/api/2/issue/{key}/comment`).
3. **Strict Deduplication**: Check normalized text snippets (first 35 characters) and embedded/attached URLs against existing Jira comment bodies. **If already transferred previously, skip it.**
4. Post only new comments and file links to Jira (`POST /rest/api/2/issue/{key}/comment`), preserving author name, UTC timestamp, and clickable links.
5. Reference helper: `scripts/sync_planner_comments_and_links_to_jira.py`

### Step 7: Post-Sync Verification
1. Run `scripts/deep_scan_all_77_issues.py` to confirm **0 red conflict links** and **0 inverted dates** across Jira.
2. Confirm exact 1-to-1 alignment between active `B2` Planner tasks and Jira `B2S` issues.
