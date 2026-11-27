import os
import httpx
import json
import time

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)
SHIKHAR_ACCOUNT_ID = "712020:6fb0cf16-68ab-4400-babb-9473365d237e"

client = httpx.Client(timeout=30.0)

# 1. Create SG2
payload = {
    "fields": {
        "project": {"key": "B2S"},
        "summary": "[SHIPPING GATE 2] Release Final Dispatch Wave 2 and Project Closeout",
        "description": {
            "type": "doc",
            "version": 1,
            "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Milestone Shipping Gate 2: Final project dispatch release authorizing courier truck pickup for Wave 2 custom shipments and full project delivery closeout."}]}]
        },
        "issuetype": {"id": "10012"}, # Task
        "parent": {"key": "B2S-61"},
        "customfield_10015": "2027-02-05",
        "duedate": "2027-02-05",
        "assignee": {"accountId": SHIKHAR_ACCOUNT_ID},
        "labels": ["Milestone", "Gate", "Beta2", "Shipping", "Wave2"]
    }
}
r = client.post(f"{JIRA_URL}/rest/api/3/issue", auth=JIRA_AUTH, json=payload)
if r.status_code in (200, 201):
    SG2 = r.json()["key"]
    print(f"✓ Created SG2: {SG2}")
else:
    print(f"✗ Failed SG2: {r.status_code} {r.text}")
    exit(1)

SG1 = "B2S-75"
SHIP_W1 = "B2S-76"
PROC_W2 = "B2S-77"
CLEAN_W2 = "B2S-78"
GATE5B = "B2S-79"
PACK_W2 = "B2S-80"
GATE6B = "B2S-81"

# 2. Establish Wave 1 & Wave 2 Links
links_to_create = [
    # Wave 1 Flow:
    ("B2S-60", "B2S-57", "Wave 1 Procure -> Wave 1 Clean"),
    ("B2S-74", SG1, "[GATE 6A] -> [SHIPPING GATE 1]"),
    (SG1, SHIP_W1, "[SHIPPING GATE 1] -> Ship Wave 1"),

    # Wave 2 Flow:
    ("B2S-41", "B2S-40", "Customer Eng Changes -> Review Changes with Rajneesh"),
    ("B2S-40", PROC_W2, "Review Changes -> Wave 2 Procure"),
    (PROC_W2, CLEAN_W2, "Wave 2 Procure -> Wave 2 Clean"),
    (CLEAN_W2, GATE5B, "Wave 2 Clean -> [GATE 5B]"),
    (GATE5B, PACK_W2, "[GATE 5B] -> Wave 2 Package"),
    (PACK_W2, GATE6B, "Wave 2 Package -> [GATE 6B]"),
    (GATE6B, SG2, "[GATE 6B] -> [SHIPPING GATE 2]"),
    (SG2, "B2S-65", "[SHIPPING GATE 2] -> Ship Wave 2 Final Dispatch")
]

print("\nCreating Blocking Links...")
for src, tgt, desc in links_to_create:
    payload = {
        "type": {"name": "Blocks"},
        "inwardIssue": {"key": src},   # src BLOCKS tgt
        "outwardIssue": {"key": tgt}   # tgt is blocked by src
    }
    res = client.post(f"{JIRA_URL}/rest/api/2/issueLink", auth=JIRA_AUTH, json=payload)
    if res.status_code in (200, 201):
        print(f"  ✓ Linked: {src} --[blocks]--> {tgt} ({desc})")
    else:
        print(f"  ✗ Failed link {src} -> {tgt}: {res.status_code} {res.text}")
    time.sleep(0.15)

print("\nSetup finished successfully!")
