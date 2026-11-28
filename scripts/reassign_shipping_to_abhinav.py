"""Reassign shipping tasks (B2S-65, B2S-75, B2S-76, B2S-82) from Shikhar Kumar Gupta to Abhinav Ranjan
in both Jira Cloud (customfield_10077) and Microsoft Teams Planner (assignments).
"""
import os
import sys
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

SHIKHAR_AAD = "a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea"
ABHINAV_AAD = "807c96cc-8e00-404f-8b4f-64c41767c47e"

SHIPPING_KEYS = {
    "B2S-65": "jktYYkwMLU-bnWc9ZHbEE-EAD6Cn",
    "B2S-75": "DevkPch3UEyd7w-bFYo_s-EAG7mH",
    "B2S-76": "-o5vTNHkVE2PIpT0jAfwTuEAGcQS",
    "B2S-82": "gQl1fyu9c0KvExrmlGfK5uEACTPM",
}

with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0) as jclient, httpx.Client(timeout=30.0) as pclient:
    # Check allowedValues for customfield_10077
    meta = jclient.get("/rest/api/2/issue/B2S-75/editmeta").json()
    allowed = meta.get("fields", {}).get("customfield_10077", {}).get("allowedValues", [])
    abhinav_opt = next((o for o in allowed if "abhinav" in o.get("value", "").lower()), None)
    print("Jira AssignedTo option for Abhinav:", abhinav_opt)

    if abhinav_opt:
        for key in SHIPPING_KEYS:
            r = jclient.put(
                f"/rest/api/2/issue/{key}",
                json={"fields": {"customfield_10077": {"id": abhinav_opt["id"]}}},
            )
            print(f"Jira {key} -> {abhinav_opt['value']}: status={r.status_code}")

    # Update Teams Planner assignments (remove Shikhar, add Abhinav)
    for key, tid in SHIPPING_KEYS.items():
        rt = pclient.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}", headers=P_HEADERS)
        if rt.status_code == 200:
            tdata = rt.json()
            etag = tdata["@odata.etag"]
            assignments = dict(tdata.get("assignments") or {})
            if SHIKHAR_AAD in assignments:
                assignments[SHIKHAR_AAD] = None
            assignments[ABHINAV_AAD] = {
                "@odata.type": "#microsoft.graph.plannerAssignment",
                "orderHint": " !",
            }
            ph = dict(P_HEADERS)
            ph["If-Match"] = etag
            rp = pclient.patch(
                f"https://graph.microsoft.com/v1.0/planner/tasks/{tid}",
                headers=ph,
                json={"assignments": assignments},
            )
            print(f"Planner {key} ({tdata['title']}) -> Abhinav Ranjan: status={rp.status_code}")
