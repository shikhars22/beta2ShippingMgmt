import os
import httpx
import json
import time

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

# 1. Assign existing Gates B2S-69 to B2S-72 to functional Epics
epic_assignments = {
    "B2S-69": "B2S-4",   # GATE 1 -> Ensure engineering readiness
    "B2S-70": "B2S-5",   # GATE 2 -> Realize the product (Buy or Make)
    "B2S-71": "B2S-46",  # GATE 3 -> Construct cleanrooms in the office
    "B2S-72": "B2S-5",   # GATE 4 -> Realize the product (Buy or Make)
}

print("Step 1: Assigning Gates 1-4 to functional Epics...")
for gate_key, epic_key in epic_assignments.items():
    res = httpx.put(
        f"{JIRA_URL}/rest/api/2/issue/{gate_key}",
        auth=JIRA_AUTH,
        json={"fields": {"parent": {"key": epic_key}}}
    )
    if res.status_code in (200, 204):
        print(f"  ✓ Assigned {gate_key} to Epic {epic_key}")
    else:
        print(f"  ✗ Failed {gate_key} -> {epic_key}: {res.status_code} {res.text}")
    time.sleep(0.15)

# 2. Create GATE 5 and GATE 6
new_gates = [
    {
        "id_tag": "GATE5",
        "summary": "[GATE 5] Sign Off on Part Cleanliness and Double Bagging",
        "description": "Milestone Gate 5: Inspection and sign-off verifying that all Beta 2 parts have completed ultrasonic cleaning, particle counting / tape scan meets ISO/SEMI standards, and double PE vacuum packaging with nitrogen purge is verified before physical crating.",
        "parent_epic": "B2S-3", # Complete cleaning of parts
        "start": "2027-01-28",
        "due": "2027-01-28",
        "labels": ["Milestone", "Gate", "Beta2", "Cleaning"]
    },
    {
        "id_tag": "GATE6",
        "summary": "[GATE 6] Sign Off on Pre-Shipment Inspection (PSI) and Dispatch Paperwork",
        "description": "Milestone Gate 6: Pre-Shipment Inspection (PSI) sign-off: 100% item-by-item verification against packing list (B2S-17), outer shipping box labeling and gross/tare weights (B2S-26), ShockWatch/TiltWatch indicators active, and customs/commercial manifests cleared before truck loading.",
        "parent_epic": "B2S-2", # Complete packaging of parts
        "start": "2027-02-05",
        "due": "2027-02-05",
        "labels": ["Milestone", "Gate", "Beta2", "Packaging", "Shipping"]
    }
]

created_new_gates = {}

print("\nStep 2: Creating GATE 5 and GATE 6...")
for g in new_gates:
    payload = {
        "fields": {
            "project": {"key": "B2S"},
            "summary": g["summary"],
            "description": {
                "type": "doc",
                "version": 1,
                "content": [
                    {
                        "type": "paragraph",
                        "content": [{"type": "text", "text": g["description"]}]
                    }
                ]
            },
            "issuetype": {"id": "10012"}, # Task
            "parent": {"key": g["parent_epic"]},
            "customfield_10015": g["start"], # Start date
            "duedate": g["due"],             # Due date
            "assignee": {"accountId": "712020:6fb0cf16-68ab-4400-babb-9473365d237e"}, # Shikhar
            "labels": g["labels"]
        }
    }
    r = httpx.post(f"{JIRA_URL}/rest/api/3/issue", auth=JIRA_AUTH, json=payload)
    if r.status_code in (200, 201):
        key = r.json()["key"]
        created_new_gates[g["id_tag"]] = key
        print(f"  ✓ Created {g['id_tag']}: {key} - {g['summary']} (Parent: {g['parent_epic']})")
    else:
        print(f"  ✗ Failed {g['id_tag']}: {r.status_code} {r.text}")
    time.sleep(0.15)

G5 = created_new_gates["GATE5"]
G6 = created_new_gates["GATE6"]

# 3. Align dates for B2S-17 (Cross-verify packed items) to run during final packaging (Feb 04 -> Feb 05)
print("\nStep 3: Aligning B2S-17 dates to feed into GATE 6...")
res = httpx.put(
    f"{JIRA_URL}/rest/api/2/issue/B2S-17",
    auth=JIRA_AUTH,
    json={"fields": {"customfield_10015": "2027-02-04", "duedate": "2027-02-05"}}
)
if res.status_code in (200, 204):
    print("  ✓ Updated B2S-17: 2027-02-04 -> 2027-02-05")
else:
    print(f"  ✗ Failed updating B2S-17: {res.status_code}")

# 4. Remove direct links replaced by Gate 5 and Gate 6
direct_links_to_remove = [
    ("B2S-57", "B2S-58"),
    ("B2S-58", "B2S-65"),
    ("B2S-17", "B2S-65"),
    ("B2S-56", "B2S-65"),
]

print("\nStep 4: Removing direct links superseded by Gate 5 & Gate 6...")
for src, tgt in direct_links_to_remove:
    r = httpx.get(f"{JIRA_URL}/rest/api/2/issue/{src}?fields=issuelinks", auth=JIRA_AUTH)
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
                del_res = httpx.delete(f"{JIRA_URL}/rest/api/2/issueLink/{link_id}", auth=JIRA_AUTH)
                if del_res.status_code in (200, 204):
                    print(f"  ✓ Deleted link {link_id}: {src} <-> {tgt}")
                else:
                    print(f"  ✗ Failed to delete link {link_id}: {del_res.status_code}")
    time.sleep(0.1)

# 5. Create Gate 5 and Gate 6 blocking links
new_gate_links = [
    # Gate 5: Cleaning Validation & Sign-off
    ("B2S-57", G5, "Actual cleaning of parts -> GATE 5"),
    (G5, "B2S-58", "GATE 5 -> Actual packaging of parts"),

    # Gate 6: Pre-Shipment Inspection (PSI) Sign-off
    ("B2S-58", G6, "Actual packaging of parts -> GATE 6"),
    ("B2S-17", G6, "Cross-verify packed items -> GATE 6"),
    (G6, "B2S-65", "GATE 6 -> Complete actual shipping")
]

print("\nStep 5: Creating blocking links for Gate 5 & Gate 6...")
for src, tgt, desc in new_gate_links:
    payload = {
        "type": {"name": "Blocks"},
        "inwardIssue": {"key": src},   # src BLOCKS tgt
        "outwardIssue": {"key": tgt}   # tgt is blocked by src
    }
    res = httpx.post(f"{JIRA_URL}/rest/api/2/issueLink", auth=JIRA_AUTH, json=payload)
    if res.status_code in (200, 201):
        print(f"  ✓ Created: {src} --[blocks]--> {tgt} ({desc})")
    else:
        print(f"  ✗ Failed {src} -> {tgt}: {res.status_code} {res.text}")
    time.sleep(0.1)

# Save updated gate keys
all_gates = {
    "GATE1": "B2S-69",
    "GATE2": "B2S-70",
    "GATE3": "B2S-71",
    "GATE4": "B2S-72",
    "GATE5": G5,
    "GATE6": G6
}
with open(r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\all_6_gates.json", "w") as f:
    json.dump(all_gates, f, indent=2)

print("\nComplete 6-Gate Architecture Finished successfully!")
