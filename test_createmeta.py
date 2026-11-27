import os
import httpx

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

r = httpx.get(f"{JIRA_URL}/rest/api/2/issue/createmeta?projectKeys=B2S", auth=JIRA_AUTH)
data = r.json()
for p in data.get("projects", []):
    print("Project:", p.get("key"))
    for it in p.get("issuetypes", []):
        print(f"  Type ID: {it.get('id')} - Name: {it.get('name')} (subtask: {it.get('subtask')})")
