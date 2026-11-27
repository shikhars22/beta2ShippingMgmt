import os
import httpx
import json
import time

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)
client = httpx.Client(timeout=30.0)

# Delete obsolete links:
links_to_delete = [
    ("B2S-56", "B2S-57"),
    ("B2S-70", "B2S-60"),
    ("B2S-71", "B2S-57"),
    ("B2S-72", "B2S-57"),
    ("B2S-74", "B2S-65"),
    ("B2S-71", "B2S-58") # Gate 3 cleanroom was linked to Wave 1 packaging; Wave 1 packaging is Jan 09-14
]

print("Deleting obsolete links...")
for src, tgt in links_to_delete:
    r = client.get(f"{JIRA_URL}/rest/api/2/issue/{src}?fields=issuelinks", auth=JIRA_AUTH)
    if r.status_code == 200:
        links = r.json()["fields"].get("issuelinks", [])
        for l in links:
            link_id = l["id"]
            is_match = False
            if "outwardIssue" in l and l["outwardIssue"]["key"] == tgt:
                is_match = True
            elif "inwardIssue" in l and l["inwardIssue"]["key"] == tgt:
                is_match = True
            if is_match:
                del_res = client.delete(f"{JIRA_URL}/rest/api/2/issueLink/{link_id}", auth=JIRA_AUTH)
                if del_res.status_code in (200, 204):
                    print(f"  ✓ Deleted link {link_id}: {src} <-> {tgt}")
                else:
                    print(f"  ✗ Failed deleting {link_id}: {del_res.status_code}")
    time.sleep(0.1)

# Add correct Wave 2 links:
# B2S-70 (Gate 2: PO Freeze) -> B2S-77 (Wave 2 Procure)
# B2S-71 (Gate 3: Cleanroom) -> B2S-78 (Wave 2 Clean)
# B2S-72 (Gate 4: 100% Staged) -> B2S-78 (Wave 2 Clean)
# B2S-56 (Quality Inspection) -> B2S-78 (Wave 2 Clean)
# B2S-60 (Wave 1 Procure) -> B2S-70 (Gate 2 PO Freeze)
new_correct_links = [
    ("B2S-70", "B2S-77", "Gate 2 PO Freeze -> Wave 2 Procure"),
    ("B2S-71", "B2S-78", "Gate 3 Cleanroom -> Wave 2 Clean"),
    ("B2S-72", "B2S-78", "Gate 4 100% Staged -> Wave 2 Clean"),
    ("B2S-56", "B2S-78", "Quality Inspection -> Wave 2 Clean"),
    ("B2S-14", "B2S-69", "Cleaning spec -> Gate 1")
]

print("\nAdding clean Wave 2 links...")
for src, tgt, desc in new_correct_links:
    payload = {
        "type": {"name": "Blocks"},
        "inwardIssue": {"key": src},
        "outwardIssue": {"key": tgt}
    }
    res = client.post(f"{JIRA_URL}/rest/api/2/issueLink", auth=JIRA_AUTH, json=payload)
    if res.status_code in (200, 201):
        print(f"  ✓ Linked: {src} --[blocks]--> {tgt} ({desc})")
    else:
        print(f"  (Link {src}->{tgt} may already exist or status {res.status_code})")
    time.sleep(0.1)

print("\nLink cleanup finished!")
