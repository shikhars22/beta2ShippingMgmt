import sys
import os
import httpx
import json
import time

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

# 2. Jira Credentials
JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)
SHIKHAR_JIRA_ACCOUNT_ID = "712020:6fb0cf16-68ab-4400-babb-9473365d237e"
SHIKHAR_M365_AAD_ID = "a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea"

PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"
BUCKET_PLANNED = "aiKYWgncGUyzIIJOlTG6zeEAEBDK"
BUCKET_IN_PROGRESS = "_sSooBP2o0G9HnW9_LRc6OEAHu4e"

# Mapping of domain to Planner category and Jira AssignedTo option
# Planner Category Descriptions:
# category1: 'B2'
# category2: 'Packaging'
# category9: 'Engineering readiness'
# category18: 'Product realization'
# category21: 'Cleaning'

# AssignedTo options in Jira (customfield_10077):
# 10020: arvind.kumar@aethersemiconductors.com
# 10021: vimalan.francis@aethersemiconductors.com
# 10022: vikas.kumar@aethersemiconductors.com
# 10024: shashikant.pandey@aethersemiconductors.com
# 10025: rajneesh.kumar@aethersemiconductors.com
# 10027: shikharkumar.gupta@aethersemiconductors.com
# 10030: vikrant.kumar@aethersemiconductors.com
# 10034: devatade.tarun@aethersemiconductors.com
# 10035: yadidya.suhas@aethersemiconductors.com
# 10038: abhijeet.singh@aethersemiconductors.com
# 10039: Kunwar.pratap@aethersemiconductors.com

TASK_CONFIG = {
    # Packaging Tasks & Epics
    "B2S-2":  {"owner_email": "Kunwar.pratap@aethersemiconductors.com", "cat": "category2"},
    "B2S-58": {"owner_email": "Kunwar.pratap@aethersemiconductors.com", "cat": "category2"},
    "B2S-59": {"owner_email": "Kunwar.pratap@aethersemiconductors.com", "cat": "category2"},
    "B2S-64": {"owner_email": "Kunwar.pratap@aethersemiconductors.com", "cat": "category2"},
    "B2S-74": {"owner_email": "Kunwar.pratap@aethersemiconductors.com", "cat": "category2"},
    "B2S-80": {"owner_email": "Kunwar.pratap@aethersemiconductors.com", "cat": "category2"},
    "B2S-81": {"owner_email": "Kunwar.pratap@aethersemiconductors.com", "cat": "category2"},

    # Cleaning Tasks & Epics
    "B2S-3":  {"owner_email": "devatade.tarun@aethersemiconductors.com", "cat": "category21"},
    "B2S-57": {"owner_email": "devatade.tarun@aethersemiconductors.com", "cat": "category21"},
    "B2S-73": {"owner_email": "devatade.tarun@aethersemiconductors.com", "cat": "category21"},
    "B2S-78": {"owner_email": "devatade.tarun@aethersemiconductors.com", "cat": "category21"},
    "B2S-79": {"owner_email": "devatade.tarun@aethersemiconductors.com", "cat": "category21"},

    # Engineering / CAD / Hardware
    "B2S-4":  {"owner_email": "rajneesh.kumar@aethersemiconductors.com", "cat": "category9"},
    "B2S-39": {"owner_email": "shashikant.pandey@aethersemiconductors.com", "cat": "category9"},
    "B2S-62": {"owner_email": "abhijeet.singh@aethersemiconductors.com", "cat": "category9"},
    "B2S-66": {"owner_email": "shashikant.pandey@aethersemiconductors.com", "cat": "category9"},
    "B2S-69": {"owner_email": "rajneesh.kumar@aethersemiconductors.com", "cat": "category9"},

    # Procurement & Realization
    "B2S-5":  {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},
    "B2S-34": {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},
    "B2S-38": {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},
    "B2S-56": {"owner_email": "rajneesh.kumar@aethersemiconductors.com", "cat": "category18"},
    "B2S-60": {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},
    "B2S-67": {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},
    "B2S-70": {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},
    "B2S-72": {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},
    "B2S-77": {"owner_email": "vimalan.francis@aethersemiconductors.com", "cat": "category18"},

    # Cleanrooms
    "B2S-46": {"owner_email": "vikrant.kumar@aethersemiconductors.com", "cat": "category21"},
    "B2S-50": {"owner_email": "vikrant.kumar@aethersemiconductors.com", "cat": "category21"},
    "B2S-71": {"owner_email": "vikrant.kumar@aethersemiconductors.com", "cat": "category21"},

    # Shipping, Dispatch & Project Governance
    "B2S-61": {"owner_email": "shikharkumar.gupta@aethersemiconductors.com", "cat": "category2"},
    "B2S-65": {"owner_email": "shikharkumar.gupta@aethersemiconductors.com", "cat": "category2"},
    "B2S-75": {"owner_email": "shikharkumar.gupta@aethersemiconductors.com", "cat": "category2"},
    "B2S-76": {"owner_email": "shikharkumar.gupta@aethersemiconductors.com", "cat": "category2"},
    "B2S-82": {"owner_email": "shikharkumar.gupta@aethersemiconductors.com", "cat": "category2"}
}

jira_client = httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0)

# Fetch latest issues data from Jira
print("=== Fetching Details for the 34 Tasks from Jira ===")
tasks_to_process = []
for key, cfg in TASK_CONFIG.items():
    r = jira_client.get(f"/rest/api/3/issue/{key}?fields=summary,status,customfield_10015,duedate")
    if r.status_code == 200:
        f = r.json()["fields"]
        tasks_to_process.append({
            "key": key,
            "summary": f.get("summary"),
            "status": f.get("status", {}).get("name"),
            "start": f.get("customfield_10015"),
            "due": f.get("duedate"),
            "owner_email": cfg["owner_email"],
            "cat": cfg["cat"]
        })
    else:
        print(f"Error fetching {key}: {r.status_code}")

print(f"Loaded {len(tasks_to_process)} tasks to process.")

created_in_planner = []
updated_in_jira = []

# Process each task
with httpx.Client(timeout=30.0) as http_client:
    for idx, item in enumerate(tasks_to_process, 1):
        key = item["key"]
        summary = item["summary"]
        status = item["status"]
        start_date = item["start"]
        due_date = item["due"]
        owner_email = item["owner_email"]
        cat = item["cat"]

        print(f"\n[{idx}/34] Processing {key}: '{summary[:50]}'")

        # 1. Create in Teams Planner
        bucket_id = BUCKET_IN_PROGRESS if status == "In Progress" else BUCKET_PLANNED
        categories = {
            "category1": True # B2 tag
        }
        if cat:
            categories[cat] = True

        planner_payload = {
            "planId": PLAN_ID,
            "bucketId": bucket_id,
            "title": summary,
            "appliedCategories": categories,
            "assignments": {
                SHIKHAR_M365_AAD_ID: {
                    "@odata.type": "#microsoft.graph.plannerAssignment",
                    "orderHint": " !"
                }
            }
        }
        if start_date:
            planner_payload["startDateTime"] = f"{start_date}T00:00:00Z"
        if due_date:
            planner_payload["dueDateTime"] = f"{due_date}T00:00:00Z"

        r_create = http_client.post(
            "https://graph.microsoft.com/v1.0/planner/tasks",
            headers=planner_headers,
            json=planner_payload
        )
        planner_task_id = None
        if r_create.status_code in (200, 201):
            planner_task_id = r_create.json().get("id")
            print(f"   ✓ Planner: Created task '{planner_task_id}' (Tags: B2 + {cat}, Assigned: Shikhar)")
            created_in_planner.append({"key": key, "planner_id": planner_task_id, "summary": summary})
            hours_msg = (
                "You can come daily to this task and log your daily hours if it is an ongoing task.\n"
                "This is not your planned hours. This is actually the hours you spent, the actual hours.\n\n"
                "For example if it took 1 week for getting a information or completing a task. "
                "Add an estimate of the actual time completing in task. Like it took only 23 hours out of the week.\n\n"
                "Please log your hours for this task:\n"
                "Use the format: 2w 4d 6h 45m\n"
                "w = weeks\nd = days\nh = hours\nm = minutes"
            )
            http_client.post(
                f"https://graph.microsoft.com/beta/planner/tasks/{planner_task_id}/messages",
                headers=planner_headers,
                json={"content": hours_msg},
            )
        else:
            print(f"   ✗ Planner creation failed: {r_create.status_code} {r_create.text}")

        # 2. Update Jira Task
        jira_payload = {
            "fields": {
                "assignee": {"accountId": SHIKHAR_JIRA_ACCOUNT_ID},
                "customfield_10077": {"value": owner_email}
            }
        }
        if start_date:
            jira_payload["fields"]["customfield_10084"] = start_date # Planner Start Date 
        if due_date:
            jira_payload["fields"]["customfield_10083"] = due_date   # Planner due date

        r_jira_update = jira_client.put(f"/rest/api/2/issue/{key}", json=jira_payload)
        if r_jira_update.status_code in (200, 204):
            print(f"   ✓ Jira: Assigned to Shikhar, AssignedTo='{owner_email}', Dates synced ({start_date} to {due_date})")
            updated_in_jira.append(key)
        else:
            print(f"   ✗ Jira update failed: {r_jira_update.status_code} {r_jira_update.text}")

        time.sleep(0.1)

print("\n================ COMPLETED SUMMARY ================")
print(f"Total tasks created in Planner: {len(created_in_planner)}/34")
print(f"Total tasks updated in Jira: {len(updated_in_jira)}/34")

# Update audit log
audit_file = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\data\planner_jira_sync_audit.json"
with open(audit_file, "w", encoding="utf-8") as f:
    json.dump({
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "plan_id": PLAN_ID,
        "total_jira_issues": 77,
        "planner_created_count": len(created_in_planner),
        "jira_updated_count": len(updated_in_jira),
        "created_tasks": created_in_planner
    }, f, indent=2)

print(f"Updated audit file saved at: {audit_file}")
