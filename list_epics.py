import os
import httpx

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

res = httpx.post(
    f"{JIRA_URL}/rest/api/3/search/jql",
    auth=JIRA_AUTH,
    json={
        "jql": "project = B2S AND issuetype = Epic ORDER BY key ASC",
        "maxResults": 50,
        "fields": ["summary", "status", "duedate", "customfield_10015"]
    }
)

epics = res.json().get("issues", [])
print(f"Total Epics in B2S: {len(epics)}")
for e in epics:
    f = e["fields"]
    print(f"  {e['key']}: {f['summary']} | Dates: {f.get('customfield_10015')} -> {f.get('duedate')}")
