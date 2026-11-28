import sys
import os
import httpx
import json
import time

# Jira configuration
JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "")
)

# Teams Planner configuration
sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
try:
    from auth import check_status
    token = check_status().get("token")
    planner_headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
except Exception as e:
    planner_headers = None
    print(f"Warning: Planner auth not loaded: {e}")

PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"

# Gate definitions for Option 1
OPTION1_GATES = {
    "B2S-69": {
        "summary": "[GATE 1] Freeze Baseline Design, Specs, and BOMs",
        "description": "Milestone Gate 1: Formal sign-off on 100% frozen baseline engineering drawings, specifications, and Bill of Materials (BOM) with no required customer changes, clearing procurement for Wave 1 parts.",
    },
    "B2S-70": {
        "summary": "[GATE 2] Freeze Wave 1 & Long-Lead Purchase Orders",
        "description": "Milestone Gate 2: Formal procurement freeze ensuring all purchase orders for Wave 1 parts (lead time <= 1.5 mo) and long-lead parts (> 1.5 mo with no design changes) are fully placed and confirmed with suppliers.",
    },
    "B2S-71": {
        "summary": "[GATE 3] Certify Cleanroom Facility & ISO Compliance",
        "description": "Milestone Gate 3: Final facility-wide cleanroom certification and ISO compliance validation for the office site, verifying cleanroom environment, HEPA filtration, particle count standards, and ESD compliance for all downstream assembly and cleaning.",
    },
    "B2S-72": {
        "summary": "[GATE 4] Stage, Inspect, and Kit Wave 1 Baseline Parts",
        "description": "Milestone Gate 4: Receiving, inward quality control (IQC) inspection, staging, and kitting sign-off for Wave 1 baseline parts (arrived by Dec 22) prior to ultrasonic cleaning and packaging. (Wave 2 custom/modified parts are staged upon arrival in mid-January under Wave 2 assembly).",
    }
}

print("=== Step 1: Updating Gate 1-4 in Jira Cloud ===")
with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0) as jclient:
    for key, data in OPTION1_GATES.items():
        payload = {
            "fields": {
                "summary": data["summary"],
                "description": data["description"]
            }
        }
        r = jclient.put(f"/rest/api/2/issue/{key}", json=payload)
        if r.status_code in (200, 204):
            print(f"  ✓ Updated Jira {key}: '{data['summary']}'")
        else:
            print(f"  ✗ Failed Jira {key}: {r.status_code} {r.text}")
        time.sleep(0.1)

print("\n=== Step 2: Checking & Updating Gates in Teams Planner ===")
if planner_headers:
    with httpx.Client(timeout=30.0) as pclient:
        r_tasks = pclient.get(f"https://graph.microsoft.com/v1.0/planner/plans/{PLAN_ID}/tasks", headers=planner_headers)
        if r_tasks.status_code == 200:
            planner_tasks = r_tasks.json().get("value", [])
            print(f"Found {len(planner_tasks)} active tasks in Teams Planner.")
            for pt in planner_tasks:
                title = pt.get("title", "")
                tid = pt.get("id")
                # Check if this task matches Gate 1, 2, 3, or 4
                for gkey, gdata in OPTION1_GATES.items():
                    gate_tag = gdata["summary"].split("]")[0] + "]" # e.g. [GATE 1]
                    if gate_tag.lower() in title.lower() or gkey.lower() in title.lower():
                        print(f"  Found matching Planner task for {gkey}: '{title}' (ID: {tid})")
                        # Fetch etag to update title
                        r_get = pclient.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}", headers=planner_headers)
                        etag = r_get.json().get("@odata.etag")
                        up_headers = dict(planner_headers)
                        up_headers["If-Match"] = etag
                        patch_payload = {"title": gdata["summary"]}
                        r_patch = pclient.patch(f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}", headers=up_headers, json=patch_payload)
                        if r_patch.status_code in (200, 204):
                            print(f"    ✓ Updated Planner task title to: '{gdata['summary']}'")
                        else:
                            print(f"    ✗ Failed to update Planner task {tid}: {r_patch.status_code} {r_patch.text}")
                        time.sleep(0.1)
        else:
            print(f"Failed to fetch Planner tasks: {r_tasks.status_code} {r_tasks.text}")
else:
    print("Skipping Planner update (no auth).")

print("\n=== Option 1 Gate Updates Finished ===")
