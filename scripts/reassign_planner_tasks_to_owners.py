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

# 2. Email to Azure AD ID mapping
EMAIL_TO_AAD = {
    "kunwar.pratap@aethersemiconductors.com": "ad6dab79-e214-4859-94c4-e52aa85fdebe",
    "devatade.tarun@aethersemiconductors.com": "c3d4b6ca-6763-492c-81f1-1bb506501674",
    "vimalan.francis@aethersemiconductors.com": "6b927674-b40a-427d-b234-7ee0d401efce",
    "shashikant.pandey@aethersemiconductors.com": "92536735-c19f-4130-ad66-fe9390f9e82e",
    "rajneesh.kumar@aethersemiconductors.com": "77f80dc5-242e-4edd-92dc-87671cbc100b",
    "vikrant.kumar@aethersemiconductors.com": "3ed79bfd-9b9d-4187-a847-f42cd955d828",
    "soumyajyoti.dey@aethersemiconductors.com": "322eb233-6d6e-4e71-8185-4ba690bc80d6",
    "abhijeet.singh@aethersemiconductors.com": "98f71064-4f74-4373-9050-1bd3eab25ee5",
    "yadidya.suhas@aethersemiconductors.com": "0306ac31-06d0-425a-8e1a-f92d46f22144",
    "shikharkumar.gupta@aethersemiconductors.com": "a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea"
}
SHIKHAR_AAD_ID = "a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea"

# 3. Read audit log of created tasks
audit_file = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\data\planner_jira_sync_audit.json"
with open(audit_file, "r", encoding="utf-8") as f:
    audit = json.load(f)

created_tasks = audit.get("created_tasks", [])
print(f"Total created tasks to check/reassign: {len(created_tasks)}")

# 4. Fetch Jira AssignedTo for each task
JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)
jira_client = httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0)

reassigned = []
already_correct = []
failed = []

with httpx.Client(timeout=30.0) as graph_client:
    for idx, item in enumerate(created_tasks, 1):
        key = item["key"]
        planner_id = item["planner_id"]
        summary = item["summary"]

        # Get Jira AssignedTo
        r_j = jira_client.get(f"/rest/api/3/issue/{key}?fields=customfield_10077")
        if r_j.status_code != 200:
            print(f"Error fetching Jira {key}: {r_j.status_code}")
            failed.append(key)
            continue

        assigned_val = r_j.json()["fields"].get("customfield_10077")
        owner_email = assigned_val.get("value") if assigned_val else None
        if not owner_email:
            print(f"[{idx}] {key}: No AssignedTo email found in Jira.")
            continue

        owner_email_lower = owner_email.strip().lower()
        target_aad_id = EMAIL_TO_AAD.get(owner_email_lower)
        if not target_aad_id:
            print(f"[{idx}] {key}: No AAD ID mapped for email '{owner_email}'")
            failed.append(key)
            continue

        # Get current Planner task to check etag and current assignments
        r_t = graph_client.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{planner_id}", headers=headers)
        if r_t.status_code != 200:
            print(f"[{idx}] {key}: Error fetching Planner task {planner_id}: {r_t.status_code}")
            failed.append(key)
            continue

        task_data = r_t.json()
        etag = task_data.get("@odata.etag")
        current_assignments = task_data.get("assignments", {})

        # If already assigned only to target_aad_id, skip
        if list(current_assignments.keys()) == [target_aad_id]:
            print(f"[{idx}] {key}: Already correctly assigned to {owner_email}")
            already_correct.append(key)
            continue

        # Prepare new assignments payload
        assignments_payload = {}
        for curr_uid in current_assignments.keys():
            if curr_uid != target_aad_id:
                assignments_payload[curr_uid] = None # Unassign
        assignments_payload[target_aad_id] = {
            "@odata.type": "#microsoft.graph.plannerAssignment",
            "orderHint": " !"
        }

        patch_headers = dict(headers)
        patch_headers["If-Match"] = etag

        r_patch = graph_client.patch(
            f"https://graph.microsoft.com/v1.0/planner/tasks/{planner_id}",
            headers=patch_headers,
            json={"assignments": assignments_payload}
        )
        if r_patch.status_code in (200, 204):
            print(f"[{idx}] ✓ {key}: Reassigned to '{owner_email}' in Teams Planner")
            reassigned.append({"key": key, "owner_email": owner_email, "planner_id": planner_id})
        else:
            print(f"[{idx}] ✗ {key}: Failed reassigning: {r_patch.status_code} {r_patch.text}")
            failed.append(key)

        time.sleep(0.08)

print("\n================ REASSIGNMENT SUMMARY ================")
print(f"Successfully reassigned: {len(reassigned)}")
print(f"Already correctly assigned: {len(already_correct)}")
print(f"Failed: {len(failed)}")
