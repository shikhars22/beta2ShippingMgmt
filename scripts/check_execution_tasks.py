import os
import httpx

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

keys = ["B2S-10", "B2S-60", "B2S-40", "B2S-41", "B2S-57", "B2S-58", "B2S-65"]
res = httpx.post(
    f"{JIRA_URL}/rest/api/3/search/jql",
    auth=JIRA_AUTH,
    json={
        "jql": f"key in ({','.join(keys)})",
        "fields": ["summary", "status", "duedate", "customfield_10015", "parent"]
    }
)
for i in res.json().get("issues", []):
    f = i["fields"]
    p = f.get("parent", {}).get("key")
    print(f"  {i['key']} (parent: {p}): {f['summary']} | Start: {f.get('customfield_10015')} | Due: {f.get('duedate')}")
