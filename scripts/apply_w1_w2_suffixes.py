import sys
import os
import httpx
import json
import time

# 1. Jira Auth
JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "")
)

# 2. Teams Planner Auth
sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
from auth import check_status
token = check_status().get("token")
planner_headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"

# Mapping of tasks to their suffix
# key -> (suffix, planner_task_id)
SUFFIX_MAPPING = {
    # Wave 1
    "B2S-69": (" - W1", "OGUo-qC3QUivUcPLwIyCN-EAAU6d"),
    "B2S-70": (" - W1", "RUcCtfNDbUScul70ZmCxx-EACbgt"),
    "B2S-60": (" - W1", "ZSSJPyt-8UGfVEoi1RkLuuEAEljK"),
    "B2S-72": (" - W1", "ZKfPdwrHRki-anBbptmdQeEADgut"),
    "B2S-57": (" - W1", "CxZ8I13lt0qzBJ5_IXV1aeEAGh9Q"),
    "B2S-73": (" - W1", "1JnUrJ_6CkyYYNzwXux0fOEAEYms"),
    "B2S-17": (" - W1", "ut1k4_Dsokq9sEleiRX27eEACYNP"),
    "B2S-58": (" - W1", "oBW5B4g7nkyD8kCeNvW7UOEAHTeL"),
    "B2S-74": (" - W1", "WW2XXdXz3kS6ZMBmtrPEg-EACRwh"),
    "B2S-75": (" - W1", "DevkPch3UEyd7w-bFYo_s-EAG7mH"),
    "B2S-76": (" - W1", "-o5vTNHkVE2PIpT0jAfwTuEAGcQS"),

    # Wave 2
    "B2S-41": (" - W2", "FH7-CyG9M02yq-_FBYvdWuEAE9rC"),
    "B2S-40": (" - W2", "lUwI6GV26ESfWd645pTO_-EAC-nL"),
    "B2S-77": (" - W2", "TXsC-SJlJE61w3SnWO_hUuEADw0P"),
    "B2S-78": (" - W2", "ZhUwa-PEW0iDHM-L-8-lQ-EAADBp"),
    "B2S-79": (" - W2", "1LvomWSOdkC_1YyfjcaVeeEACCB4"),
    "B2S-80": (" - W2", "K3663oSzXk6VVbNsPZzd3OEABxf1"),
    "B2S-81": (" - W2", "4-gZ8Iahj0awimPyvG0dReEAE3gJ"),
    "B2S-82": (" - W2", "gQl1fyu9c0KvExrmlGfK5uEACTPM"),
    "B2S-65": (" - W2", "jktYYkwMLU-bnWc9ZHbEE-EAD6Cn"),

    # Shared Gate 3
    "B2S-71": (" - W1 & W2", "E2MX6FzTz0yGVpSBYoF-LOEABWzS"),
}

print("=== STEP 1: Updating Jira Issue Summaries with Suffix ===")
with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0) as jclient:
    for key, (suffix, _) in SUFFIX_MAPPING.items():
        r = jclient.get(f"/rest/api/2/issue/{key}?fields=summary")
        if r.status_code == 200:
            current_summary = r.json()["fields"]["summary"]
            # Avoid duplicate suffix
            if current_summary.endswith(" - W1") or current_summary.endswith(" - W2") or current_summary.endswith(" - W1 & W2"):
                print(f"  - Jira {key} already has suffix: '{current_summary}'")
                continue
            new_summary = f"{current_summary}{suffix}"
            r_put = jclient.put(f"/rest/api/2/issue/{key}", json={"fields": {"summary": new_summary}})
            if r_put.status_code in (200, 204):
                print(f"  ✓ Updated Jira {key}: '{new_summary}'")
            else:
                print(f"  ✗ Failed Jira {key}: {r_put.status_code} {r_put.text}")
        else:
            print(f"  ✗ Could not fetch Jira {key}: {r.status_code}")
        time.sleep(0.08)

print("\n=== STEP 2: Updating Teams Planner Task Titles with Suffix ===")
with httpx.Client(timeout=30.0) as pclient:
    for key, (suffix, tid) in SUFFIX_MAPPING.items():
        r_get = pclient.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}", headers=planner_headers)
        if r_get.status_code == 200:
            task_data = r_get.json()
            current_title = task_data["title"]
            etag = task_data["@odata.etag"]

            if current_title.endswith(" - W1") or current_title.endswith(" - W2") or current_title.endswith(" - W1 & W2"):
                print(f"  - Planner task [{key}] already has suffix: '{current_title}'")
                continue

            new_title = f"{current_title}{suffix}"
            patch_headers = dict(planner_headers)
            patch_headers["If-Match"] = etag
            r_patch = pclient.patch(
                f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}",
                headers=patch_headers,
                json={"title": new_title}
            )
            if r_patch.status_code in (200, 204):
                print(f"  ✓ Updated Planner task [{key}]: '{new_title}'")
            else:
                print(f"  ✗ Failed Planner task [{key}]: {r_patch.status_code} {r_patch.text}")
        else:
            print(f"  ✗ Could not fetch Planner task {tid}: {r_get.status_code}")
        time.sleep(0.08)

print("\n=== Suffix Updates Completed Successfully ===")
