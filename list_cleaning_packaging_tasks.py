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
        "jql": "parent in (B2S-3, B2S-2, B2S-61) ORDER BY key ASC",
        "maxResults": 50,
        "fields": ["summary", "status", "duedate", "customfield_10015", "parent"]
    }
)

issues = res.json().get("issues", [])
print(f"Total child tasks in B2S-3, B2S-2, B2S-61: {len(issues)}")
for i in issues:
    f = i["fields"]
    p = f.get("parent", {}).get("key")
    print(f"  {i['key']} (parent: {p}): {f['summary']} | {f.get('customfield_10015')} -> {f.get('duedate')}")
