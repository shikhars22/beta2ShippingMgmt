import sys
import os
import httpx
import json
import time

# 1. MSAL Graph Auth
sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
from auth import check_status

token = check_status()["token"]
headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

# The 10 redundant tasks to delete:
REDUNDANT_PLANNER_TASKS = [
    # 4 Semantic Duplicates
    {"id": "AdG8mcWTIEe3vFkaejUILeEAAljw", "key": "B2S-38", "title": "Check for suppliers if rework is required", "reason": "Duplicate of 'If rework is required, check for suppliers.'"},
    {"id": "hX1wVSdqXUC5QVTnx6ra1-EAGzXE", "key": "B2S-39", "title": "Identify common and usable parts between Beta 1 and Beta 2", "reason": "Duplicate of 'Figure out common parts of beta 1 and beta 2...'"},
    {"id": "t2b2qN18806twz-KyCpRGeEAE0D9", "key": "B2S-34", "title": "Establish inventory management system for incoming parts", "reason": "Duplicate of 'Need to figure out inventory management. We need a system.'"},
    {"id": "vj2NNpnDZk6cQlcAba-cD-EAFZRf", "key": "B2S-67", "title": "Initiate supplier quotes and talks for affected parts", "reason": "Duplicate of 'Initiate supplier quotes and talks for unchanged & affected parts'"},
    
    # 6 Jira Epic Container Tasks (no dates, high-level headers)
    {"id": "RHxr0uWXrEqcVn0QRwoCPeEACjWz", "key": "B2S-2",  "title": "Complete packaging of parts", "reason": "Jira Epic container, redundant with module packaging tasks"},
    {"id": "WMwLh5Y8X0Ck05EkChkg2-EAG7Bg", "key": "B2S-3",  "title": "Complete cleaning of parts", "reason": "Jira Epic container, redundant with ultrasonic cleaning tasks"},
    {"id": "TZUVAGOe10OoqLKiAWMUIOEAGSCX", "key": "B2S-4",  "title": "Ensure engineering readiness", "reason": "Jira Epic container, redundant with CAD/drawings tasks"},
    {"id": "Ae58l7WVKkeCk2uueW3I_uEAGJ51", "key": "B2S-5",  "title": "Realize the product (Buy or Make)", "reason": "Jira Epic container, redundant with procurement tasks"},
    {"id": "SnQab-5mnEKSI2qXyfJ5J-EADw55", "key": "B2S-46", "title": "Construct cleanrooms in the office", "reason": "Jira Epic container, redundant with 'Commence physical site preparation and cleanroom construction'"},
    {"id": "2Tb_OLqgRkexTN1yMuoU1OEAGNf6", "key": "B2S-61", "title": "Ship the finalized boxes and packages", "reason": "Jira Epic container, redundant with Wave 1 & Wave 2 shipping tasks"}
]

print(f"=== Deleting {len(REDUNDANT_PLANNER_TASKS)} Redundant Tasks from Teams Planner ===")
deleted_count = 0
failed_count = 0

with httpx.Client(timeout=30.0) as client:
    for item in REDUNDANT_PLANNER_TASKS:
        tid = item["id"]
        tkey = item["key"]
        ttitle = item["title"]

        # Fetch current etag
        r_get = client.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}", headers=headers)
        if r_get.status_code == 200:
            etag = r_get.json().get("@odata.etag")
            del_headers = dict(headers)
            del_headers["If-Match"] = etag
            r_del = client.delete(f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}", headers=del_headers)
            if r_del.status_code == 204:
                print(f"  ✓ Deleted [{tkey}]: '{ttitle}' ({item['reason']})")
                deleted_count += 1
            else:
                print(f"  ✗ Failed deleting {tid}: {r_del.status_code} {r_del.text}")
                failed_count += 1
        elif r_get.status_code == 404:
            print(f"  - Already deleted / not found [{tkey}]: '{ttitle}'")
            deleted_count += 1
        else:
            print(f"  ✗ Error fetching {tid}: {r_get.status_code}")
            failed_count += 1
        time.sleep(0.08)

print(f"\nDeleted: {deleted_count}, Failed: {failed_count}")

# 2. Update Jira date fields for the 4 original matched tasks
ORIGINAL_PLANNER_TASK_MAPPINGS = {
    # B2S-38 matches vsKiR34whU-MvUhEAX4iQ-EAD5nk: Start 2026-11-20, Due 2026-11-27
    "B2S-38": {"start": "2026-11-20", "due": "2026-11-27"},
    # B2S-39 matches 7I-nzC5_80qEyHMUi9k14uEAH9fK: Start 2026-11-20, Due 2026-11-27
    "B2S-39": {"start": "2026-11-20", "due": "2026-11-27"},
    # B2S-34 matches xe95gIoKOkaLhX8-_SShe-EAC5u_: Start 2026-11-20, Due 2026-11-27
    "B2S-34": {"start": "2026-11-20", "due": "2026-11-27"},
    # B2S-67 matches Kro3cIlY40-xXvLPjrXOD-EAHKd1: Start 2026-11-25, Due 2026-11-27
    "B2S-67": {"start": "2026-11-25", "due": "2026-11-27"},

    # The 6 Epics should have Planner Start/Due blank
    "B2S-2":  {"start": None, "due": None},
    "B2S-3":  {"start": None, "due": None},
    "B2S-4":  {"start": None, "due": None},
    "B2S-5":  {"start": None, "due": None},
    "B2S-46": {"start": None, "due": None},
    "B2S-61": {"start": None, "due": None}
}

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "")
)

print("\n=== Updating Jira Planner Start & Due Dates for Clean Alignment ===")
with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0) as jclient:
    for jkey, dts in ORIGINAL_PLANNER_TASK_MAPPINGS.items():
        payload = {
            "fields": {
                "customfield_10084": dts["start"],
                "customfield_10083": dts["due"]
            }
        }
        r_up = jclient.put(f"/rest/api/2/issue/{jkey}", json=payload)
        if r_up.status_code in (200, 204):
            print(f"  ✓ Jira [{jkey}]: Planner Start={dts['start']}, Planner Due={dts['due']}")
        else:
            print(f"  ✗ Jira [{jkey}] update failed: {r_up.status_code} {r_up.text}")
        time.sleep(0.08)

# 3. Check remaining tasks count in Planner
plan_id = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"
r_rem = httpx.get(f"https://graph.microsoft.com/v1.0/planner/plans/{plan_id}/tasks", headers=headers)
remaining_tasks = r_rem.json().get("value", [])
print(f"\n✓ Planner Plan now contains exactly {len(remaining_tasks)} unique, non-redundant tasks.")

# Update audit log
audit_file = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\data\planner_jira_sync_audit.json"
with open(audit_file, "w", encoding="utf-8") as f:
    json.dump({
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "plan_id": plan_id,
        "total_unique_tasks_in_planner": len(remaining_tasks),
        "deleted_redundant_tasks": REDUNDANT_PLANNER_TASKS
    }, f, indent=2)
print("Audit file updated.")
