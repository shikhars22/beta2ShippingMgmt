"""Sync Jira Start Date (customfield_10015) and Due Date (duedate) to Teams Planner
task startDateTime and dueDateTime (does NOT use Jira custom planner date fields).
"""
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
import httpx  # type: ignore[import-not-found]
from auth import check_status  # type: ignore[import-not-found]

p_status = check_status()
if not p_status.get("authenticated"):
    print("Planner auth failed:", p_status)
    sys.exit(1)

planner_token = p_status["token"]
p_headers = {"Authorization": f"Bearer {planner_token}", "Content-Type": "application/json"}
PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", ""),
)

REPO_ROOT = Path(__file__).resolve().parent.parent
MAP_FILE = REPO_ROOT / "platform" / "config" / "jira_planner_map.json"
mapping = json.loads(MAP_FILE.read_text(encoding="utf-8"))

updated = 0
skipped = 0

with httpx.Client(timeout=30.0) as pclient, httpx.Client(
    base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0
) as jclient:
    p_tasks = {
        t["id"]: t
        for t in pclient.get(
            f"https://graph.microsoft.com/v1.0/planner/plans/{PLAN_ID}/tasks",
            headers=p_headers,
        )
        .json()
        .get("value", [])
    }

    j_res = jclient.post(
        "/rest/api/3/search/jql",
        json={
            "jql": "project = B2S ORDER BY key ASC",
            "maxResults": 150,
            "fields": ["summary", "customfield_10015", "duedate", "customfield_10084", "customfield_10083"],
        },
    )
    jira_by_key = {i["key"]: i for i in j_res.json().get("issues", [])}
    sync_props = set(os.environ.get("SYNC_PROPS", "start_date,due_date").split(","))

    for jkey, minfo in mapping.items():
        pid = minfo.get("planner_id")
        if not pid or pid not in p_tasks or jkey not in jira_by_key:
            continue
        jf = jira_by_key[jkey]["fields"]
        j_start = jf.get("customfield_10084") if "planner_start_date" in sync_props and "start_date" not in sync_props else jf.get("customfield_10015")
        j_due = jf.get("customfield_10083") if "planner_due_date" in sync_props and "due_date" not in sync_props else jf.get("duedate")

        pt = p_tasks[pid]
        p_start = (pt.get("startDateTime") or "")[:10] or None
        p_due = (pt.get("dueDateTime") or "")[:10] or None

        patch_body = {}
        if ("start_date" in sync_props or "planner_start_date" in sync_props) and j_start and j_start != p_start:
            patch_body["startDateTime"] = f"{j_start}T00:00:00Z"
        if ("due_date" in sync_props or "planner_due_date" in sync_props) and j_due and j_due != p_due:
            patch_body["dueDateTime"] = f"{j_due}T23:59:59Z"

        if not patch_body:
            skipped += 1
            continue

        r = pclient.patch(
            f"https://graph.microsoft.com/v1.0/planner/tasks/{pid}",
            headers={**p_headers, "If-Match": pt.get("@odata.etag", "")},
            json=patch_body,
        )
        if r.status_code in (200, 204):
            print(f"  ✓ [{jkey} -> Planner] Updated dates: {patch_body}", flush=True)
            updated += 1
        else:
            print(f"  ✗ [{jkey} -> Planner] Failed {r.status_code}: {r.text[:160]}", flush=True)
        time.sleep(0.08)

print(f"\n=== Jira -> Planner Date Sync Summary ===")
print(f"  Updated: {updated}")
print(f"  Already in sync: {skipped}")
