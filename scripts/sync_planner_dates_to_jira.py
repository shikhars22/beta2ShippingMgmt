import sys
import os
import httpx
import json
import time
import difflib

# 1. Authenticate with Planner via MSAL token cache
sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
from auth import check_status

st = check_status()
if not st.get("authenticated"):
    print("Error: Planner is not authenticated.")
    sys.exit(1)

planner_token = st["token"]
planner_headers = {
    "Authorization": f"Bearer {planner_token}",
    "Content-Type": "application/json"
}

# 2. Fetch all tasks from Planner "Alix Labs Beta, Alpha"
plan_id = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"
r_planner = httpx.get(
    f"https://graph.microsoft.com/v1.0/planner/plans/{plan_id}/tasks",
    headers=planner_headers,
    timeout=30.0
)
if r_planner.status_code != 200:
    print(f"Error fetching Planner tasks: {r_planner.status_code} {r_planner.text}")
    sys.exit(1)

planner_tasks = r_planner.json().get("value", [])
print(f"Fetched {len(planner_tasks)} tasks from Teams Planner '{plan_id}'.")

# 3. Fetch all 77 Jira issues from Project B2S
JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

r_jira = httpx.post(
    f"{JIRA_URL}/rest/api/3/search/jql",
    auth=JIRA_AUTH,
    json={
        "jql": "project = B2S ORDER BY key ASC",
        "maxResults": 100,
        "fields": ["summary", "customfield_10084", "customfield_10083"]
    },
    timeout=30.0
)
if r_jira.status_code != 200:
    print(f"Error fetching Jira issues: {r_jira.status_code} {r_jira.text}")
    sys.exit(1)

jira_issues = r_jira.json().get("issues", [])
print(f"Fetched {len(jira_issues)} issues from Jira Project B2S.")

j_map = {j["fields"]["summary"].strip(): j for j in jira_issues}
j_summaries = list(j_map.keys())

# Build mapping of Planner task to Jira issue
updates_to_perform = {}
audit_records = []

for pt in planner_tasks:
    title = pt.get("title", "").strip()
    start_dt = pt.get("startDateTime")
    due_dt = pt.get("dueDateTime")
    start_date = start_dt[:10] if start_dt else None
    due_date = due_dt[:10] if due_dt else None

    # 1. Exact match (case insensitive)
    matched_jira = None
    match_type = "None"
    for js, j in j_map.items():
        if js.lower() == title.lower():
            matched_jira = j
            match_type = "Exact"
            break

    # 2. Fuzzy match if exact match not found
    if not matched_jira:
        close = difflib.get_close_matches(title, j_summaries, n=1, cutoff=0.55)
        if close:
            matched_jira = j_map[close[0]]
            match_type = "Fuzzy"

    if matched_jira:
        j_key = matched_jira["key"]
        j_sum = matched_jira["fields"]["summary"]
        updates_to_perform[j_key] = {
            "key": j_key,
            "summary": j_sum,
            "planner_title": title,
            "planner_start": start_date,
            "planner_due": due_date,
            "match_type": match_type
        }

print(f"\nTotal Jira issues matched for date update: {len(updates_to_perform)}")

# 4. Perform updates on Jira
success_count = 0
fail_count = 0

with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0) as client:
    for j in jira_issues:
        key = j["key"]
        summary = j["fields"]["summary"]

        if key in updates_to_perform:
            info = updates_to_perform[key]
            p_start = info["planner_start"]
            p_due = info["planner_due"]
            date_target = os.environ.get("SYNC_DATE_TARGET", "planner")
            if date_target == "jira":
                payload = {
                    "fields": {
                        "customfield_10015": p_start, # Jira Start Date
                        "duedate": p_due              # Jira Due Date
                    }
                }
            else:
                payload = {
                    "fields": {
                        "customfield_10084": p_start, # Planner Start Date
                        "customfield_10083": p_due    # Planner Due Date
                    }
                }
            r = client.put(f"/rest/api/2/issue/{key}", json=payload)
            if r.status_code in (200, 204):
                print(f"  ✓ [{key}] Updated: Start={p_start}, Due={p_due} ({summary[:45]}...)")
                success_count += 1
                audit_records.append({
                    "key": key,
                    "summary": summary,
                    "status": "Updated",
                    "planner_title": info["planner_title"],
                    "planner_start": p_start,
                    "planner_due": p_due,
                    "match_type": info["match_type"]
                })
            else:
                print(f"  ✗ [{key}] FAILED: {r.status_code} {r.text}")
                fail_count += 1
                audit_records.append({
                    "key": key,
                    "summary": summary,
                    "status": f"Failed ({r.status_code})",
                    "error": r.text
                })
        else:
            # Leave blank as requested
            audit_records.append({
                "key": key,
                "summary": summary,
                "status": "Left Blank (Not in Planner)",
                "planner_start": None,
                "planner_due": None
            })
        time.sleep(0.08)

print(f"\n================ UPDATE SUMMARY ================")
print(f"Successfully updated: {success_count}")
print(f"Failed updates: {fail_count}")
print(f"Tasks left blank (Not in Teams Planner): {len(jira_issues) - len(updates_to_perform)}")

# 5. Save audit records to data/planner_jira_sync_audit.json
audit_path = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\data\planner_jira_sync_audit.json"
with open(audit_path, "w", encoding="utf-8") as f:
    json.dump({
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "plan_id": plan_id,
        "total_jira_issues": len(jira_issues),
        "total_planner_tasks": len(planner_tasks),
        "updated_count": success_count,
        "blank_count": len(jira_issues) - len(updates_to_perform),
        "records": audit_records
    }, f, indent=2)

print(f"Audit log saved to: {audit_path}")
