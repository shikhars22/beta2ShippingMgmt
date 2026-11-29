"""1. Sync B2S-40 owner (Rajneesh Kumar) & status (Backlog -> 0%) in Teams Planner.
2. Find any new B2 tasks in Teams Planner not yet in Jira B2S and create them in Jira.
3. Build platform/config/planner_checklist_map.json tracking all Gate Sub-tasks mapped to Planner Checklists.
"""
import difflib
import json
import os
import sys
import time
from pathlib import Path

import httpx

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", ""),
)

sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
from auth import check_status  # type: ignore[import-not-found]

p_status = check_status()
P_HEADERS = {"Authorization": f"Bearer {p_status['token']}", "Content-Type": "application/json"}
PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"
SHIKHAR_ACCOUNT_ID = "712020:6fb0cf16-68ab-4400-babb-9473365d237e"

AAD_TO_EMAIL = {
    "a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea": "shikharkumar.gupta@aethersemiconductors.com",
    "ad6dab79-e214-4859-94c4-e52aa85fdebe": "Kunwar.pratap@aethersemiconductors.com",
    "c3d4b6ca-6763-492c-81f1-1bb506501674": "devatade.tarun@aethersemiconductors.com",
    "6b927674-b40a-427d-b234-7ee0d401efce": "vimalan.francis@aethersemiconductors.com",
    "92536735-c19f-4130-ad66-fe9390f9e82e": "shashikant.pandey@aethersemiconductors.com",
    "77f80dc5-242e-4edd-92dc-87671cbc100b": "rajneesh.kumar@aethersemiconductors.com",
    "3ed79bfd-9b9d-4187-a847-f42cd955d828": "vikrant.kumar@aethersemiconductors.com",
    "98f71064-4f74-4373-9050-1bd3eab25ee5": "abhijeet.singh@aethersemiconductors.com",
    "807c96cc-8e00-404f-8b4f-64c41767c47e": "Abhinav.ranjan@aethersemiconductors.com",
    "322eb233-6d6e-4e71-8185-4ba690bc80d6": "soumyajyoti.dey@aethersemiconductors.com",
}

MAP_FILE = Path(r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp\planner_jira_map.json")
pj_map = json.loads(MAP_FILE.read_text(encoding="utf-8"))

REPO_ROOT = Path(__file__).resolve().parent.parent
CHECKLIST_MAP_FILE = REPO_ROOT / "platform" / "config" / "planner_checklist_map.json"

with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0) as jclient, httpx.Client(timeout=30.0) as pclient:
    # --- 1. Update B2S-40 in Teams Planner ---
    b2s40_tid = "lUwI6GV26ESfWd645pTO_-EAC-nL"
    r40 = pclient.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{b2s40_tid}", headers=P_HEADERS)
    if r40.status_code == 200:
        t40 = r40.json()
        etag = t40["@odata.etag"]
        new_assignments = {uid: None for uid in (t40.get("assignments") or {})}
        new_assignments["77f80dc5-242e-4edd-92dc-87671cbc100b"] = {
            "@odata.type": "#microsoft.graph.plannerAssignment",
            "orderHint": " !",
        }
        ph = dict(P_HEADERS)
        ph["If-Match"] = etag
        rp = pclient.patch(
            f"https://graph.microsoft.com/v1.0/planner/tasks/{b2s40_tid}",
            headers=ph,
            json={"assignments": new_assignments, "percentComplete": 0},
        )
        print(f"B2S-40 Planner update (Rajneesh + 0% Backlog): status={rp.status_code}", flush=True)

    # --- 2. Fetch all Jira issues (paginated) ---
    jira_issues = []
    next_token = None
    while True:
        payload = {
            "jql": "project = B2S ORDER BY key ASC",
            "maxResults": 100,
            "fields": ["summary", "issuetype", "parent", "customfield_10015", "duedate", "customfield_10084", "customfield_10083"],
        }
        if next_token:
            payload["nextPageToken"] = next_token
        rj = jclient.post("/rest/api/3/search/jql", json=payload).json()
        jira_issues.extend(rj.get("issues", []))
        next_token = rj.get("nextPageToken")
        if not next_token:
            break

    jira_summaries = [i["fields"]["summary"].strip().lower() for i in jira_issues]

    # --- 3. Build Checklist Map JSON for all Sub-tasks ---
    checklist_map = {}
    for iss in jira_issues:
        if (iss["fields"].get("issuetype") or {}).get("name") == "Sub-task":
            pkey = (iss["fields"].get("parent") or {}).get("key")
            checklist_map[iss["key"]] = {
                "parent_gate": pkey,
                "summary": iss["fields"]["summary"],
                "tracked_in_planner_checklist": True,
            }
    CHECKLIST_MAP_FILE.write_text(json.dumps(checklist_map, indent=2), encoding="utf-8")
    print(f"Saved {len(checklist_map)} Gate Sub-tasks to {CHECKLIST_MAP_FILE.name}", flush=True)

    # --- 4. Fetch editmeta for AssignedTo options ---
    meta = jclient.get("/rest/api/2/issue/B2S-75/editmeta").json()
    allowed_opts = {
        o["value"].lower(): o["id"]
        for o in meta.get("fields", {}).get("customfield_10077", {}).get("allowedValues", [])
    }

    # --- 5. Find new B2 Planner tasks not in Jira ---
    ptasks = pclient.get(f"https://graph.microsoft.com/v1.0/planner/plans/{PLAN_ID}/tasks", headers=P_HEADERS).json().get("value", [])
    for pt in ptasks:
        cats = pt.get("appliedCategories", {})
        if cats.get("category13") and not cats.get("category1"):
            continue
        if pt["id"] in pj_map:
            continue

        title = pt["title"].strip()
        # Check if already in Jira by fuzzy or exact summary match
        best = difflib.get_close_matches(title.lower(), jira_summaries, n=1, cutoff=0.78)
        if best or any(title.lower()[:30] in js for js in jira_summaries):
            continue

        # New Planner task! Fetch details for description
        det = pclient.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{pt['id']}/details", headers=P_HEADERS).json()
        desc = det.get("description") or ""
        start_dt = (pt.get("startDateTime") or "")[:10] or None
        due_dt = (pt.get("dueDateTime") or "")[:10] or None

        # Determine Epic from Planner category
        parent_epic = "B2S-4"
        if cats.get("category2"):
            parent_epic = "B2S-2"
        elif cats.get("category21"):
            parent_epic = "B2S-3"
        elif cats.get("category18"):
            parent_epic = "B2S-5"

        # Determine AssignedTo
        assignees = list((pt.get("assignments") or {}).keys())
        owner_email = AAD_TO_EMAIL.get(assignees[0], "shikharkumar.gupta@aethersemiconductors.com") if assignees else "shikharkumar.gupta@aethersemiconductors.com"
        opt_id = allowed_opts.get(owner_email.lower())

        fields_payload = {
            "project": {"key": "B2S"},
            "summary": title,
            "description": desc,
            "issuetype": {"id": "10012"},
            "parent": {"key": parent_epic},
            "assignee": {"accountId": SHIKHAR_ACCOUNT_ID},
            "labels": ["B2", "Planner-Synced"],
        }
        if start_dt:
            fields_payload["customfield_10015"] = start_dt
            fields_payload["customfield_10084"] = start_dt
        if due_dt:
            fields_payload["duedate"] = due_dt
            fields_payload["customfield_10083"] = due_dt
        if opt_id:
            fields_payload["customfield_10077"] = {"id": opt_id}

        r_new = jclient.post("/rest/api/2/issue", json={"fields": fields_payload})
        if r_new.status_code == 201:
            new_key = r_new.json()["key"]
            print(f"✓ Created Jira {new_key} for new Planner task '{title}' (Owner: {owner_email})", flush=True)
            pj_map[pt["id"]] = {"jira_key": new_key, "summary": title, "epic": parent_epic}
            MAP_FILE.write_text(json.dumps(pj_map, indent=2), encoding="utf-8")
        else:
            print(f"✗ Failed creating Jira issue for '{title}': {r_new.status_code} {r_new.text[:200]}", flush=True)
        time.sleep(0.08)
