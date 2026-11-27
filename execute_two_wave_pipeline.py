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

print("--- STEP 1: Updating Existing Tasks for Wave 1 (90% Stream) ---")
wave1_updates = {
    "B2S-60": {
        "summary": "Procure Wave 1 parts (90% Baseline BOM)",
        "customfield_10015": "2026-11-30",
        "duedate": "2026-12-15"
    },
    "B2S-57": {
        "summary": "Clean and bag Wave 1 parts (90% Baseline)",
        "customfield_10015": "2026-12-16",
        "duedate": "2027-01-08"
    },
    "B2S-73": {
        "summary": "[GATE 5A] Sign Off on Wave 1 Part Cleanliness and Double Bagging",
        "customfield_10015": "2027-01-08",
        "duedate": "2027-01-08"
    },
    "B2S-58": {
        "summary": "Package Wave 1 assemblies into modules and shipping boxes",
        "customfield_10015": "2027-01-09",
        "duedate": "2027-01-14"
    },
    "B2S-74": {
        "summary": "[GATE 6A] Sign Off on Wave 1 Pre-Shipment Inspection (PSI)",
        "customfield_10015": "2027-01-14",
        "duedate": "2027-01-14"
    },
    "B2S-17": {
        "summary": "Cross-verify packed Wave 1 plasma system items against packing list",
        "customfield_10015": "2027-01-13",
        "duedate": "2027-01-14"
    },
    "B2S-41": {
        "summary": "Implement engineering changes in drawings for 10% custom parts",
        "customfield_10015": "2026-11-30",
        "duedate": "2026-12-18"
    },
    "B2S-40": {
        "summary": "Review 10% customer engineering changes with Rajneesh",
        "customfield_10015": "2026-12-19",
        "duedate": "2026-12-22"
    },
    "B2S-65": {
        "summary": "Ship finalized Wave 2 custom packages and complete project dispatch",
        "customfield_10015": "2027-02-05",
        "duedate": "2027-02-15"
    }
}

for key, fields in wave1_updates.items():
    r = httpx.put(f"{JIRA_URL}/rest/api/2/issue/{key}", auth=JIRA_AUTH, json={"fields": fields})
    if r.status_code in (200, 204):
        print(f"  ✓ Updated {key}: {fields['summary']} ({fields['customfield_10015']} -> {fields['duedate']})")
    else:
        print(f"  ✗ Failed {key}: {r.status_code} {r.text}")
    time.sleep(0.1)

print("\n--- STEP 2: Creating New Tasks for Wave 1 Shipping & Wave 2 Stream ---")
new_tasks = [
    # Wave 1 Shipping Tasks
    {
        "id_tag": "SG1",
        "summary": "[SHIPPING GATE 1] Release Dispatch Wave 1 (90% Core Sub-Assemblies)",
        "description": "Milestone Shipping Gate 1: Verification and sign-off for releasing Wave 1 baseline core sub-assemblies for early courier dispatch to customer site.",
        "parent_epic": "B2S-61",
        "start": "2027-01-15",
        "due": "2027-01-15",
        "labels": ["Milestone", "Gate", "Beta2", "Shipping", "Wave1"]
    },
    {
        "id_tag": "SHIP_W1",
        "summary": "Ship finalized Wave 1 packages and modules",
        "description": "Logistics pickup, carrier handover, and tracking distribution for Wave 1 core sub-assembly crates and packages.",
        "parent_epic": "B2S-61",
        "start": "2027-01-15",
        "due": "2027-01-20",
        "labels": ["Beta2", "Shipping", "Wave1"]
    },

    # Wave 2: 10% Customer Design-Change Stream
    {
        "id_tag": "PROC_W2",
        "summary": "Procure Wave 2 parts (10% Customer Design-Change Parts)",
        "description": "Place purchase orders, follow up on fabrication, and expedite manufacturing for the 10% customer engineering-change parts.",
        "parent_epic": "B2S-5",
        "start": "2026-12-23",
        "due": "2027-01-08",
        "labels": ["Beta2", "Procurement", "Wave2"]
    },
    {
        "id_tag": "CLEAN_W2",
        "summary": "Clean and bag Wave 2 parts (10% Customer-Modified Parts)",
        "description": "Precision ultrasonic cleaning, particle counting, and double PE vacuum packaging for the 10% customer-modified parts.",
        "parent_epic": "B2S-3",
        "start": "2027-01-09",
        "due": "2027-01-22",
        "labels": ["Beta2", "Cleaning", "Wave2"]
    },
    {
        "id_tag": "GATE5B",
        "summary": "[GATE 5B] Sign Off on Wave 2 Part Cleanliness and Final Integration",
        "description": "Milestone Gate 5B: Cleanliness validation and double-bagging inspection for Wave 2 custom parts before final integration into packages.",
        "parent_epic": "B2S-3",
        "start": "2027-01-22",
        "due": "2027-01-22",
        "labels": ["Milestone", "Gate", "Beta2", "Cleaning", "Wave2"]
    },
    {
        "id_tag": "PACK_W2",
        "summary": "Package Wave 2 custom assemblies and complete final crating",
        "description": "Final custom foam packaging, box strapping, module integration, and master crate packaging for Wave 2 parts.",
        "parent_epic": "B2S-2",
        "start": "2027-01-23",
        "due": "2027-02-02",
        "labels": ["Beta2", "Packaging", "Wave2"]
    },
    {
        "id_tag": "GATE6B",
        "summary": "[GATE 6B] Sign Off on Final Pre-Shipment Inspection (PSI) and Closeout",
        "description": "Milestone Gate 6B: Pre-Shipment Inspection (PSI) sign-off for Wave 2 custom assemblies: final packing check, manifests, and export paperwork.",
        "parent_epic": "B2S-2",
        "start": "2027-02-02",
        "due": "2027-02-02",
        "labels": ["Milestone", "Gate", "Beta2", "Packaging", "Wave2"]
    },
    {
        "id_tag": "SG2",
        "summary": "[SHIPPING GATE 2] Release Final Dispatch Wave 2 and Project Closeout",
        "description": "Milestone Shipping Gate 2: Final project dispatch release authorizing courier truck pickup for Wave 2 custom shipments and full project delivery closeout.",
        "parent_epic": "B2S-61",
        "start": "2027-02-05",
        "due": "2027-02-05",
        "labels": ["Milestone", "Gate", "Beta2", "Shipping", "Wave2"]
    }
]

created_keys = {}
for t in new_tasks:
    payload = {
        "fields": {
            "project": {"key": "B2S"},
            "summary": t["summary"],
            "description": {
                "type": "doc",
                "version": 1,
                "content": [{"type": "paragraph", "content": [{"type": "text", "text": t["description"]}]}]
            },
            "issuetype": {"id": "10012"}, # Task
            "parent": {"key": t["parent_epic"]},
            "customfield_10015": t["start"],
            "duedate": t["due"],
            "assignee": {"accountId": SHIKHAR_ACCOUNT_ID},
            "labels": t["labels"]
        }
    }
    r = httpx.post(f"{JIRA_URL}/rest/api/3/issue", auth=JIRA_AUTH, json=payload)
    if r.status_code in (200, 201):
        k = r.json()["key"]
        created_keys[t["id_tag"]] = k
        print(f"  ✓ Created {t['id_tag']}: {k} - {t['summary']} (Parent: {t['parent_epic']})")
    else:
        print(f"  ✗ Failed {t['id_tag']}: {r.status_code} {r.text}")
    time.sleep(0.15)

# Save keys for verification
with open(r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\created_wave_tasks.json", "w") as f:
    json.dump(created_keys, f, indent=2)

SG1 = created_keys["SG1"]
SHIP_W1 = created_keys["SHIP_W1"]
PROC_W2 = created_keys["PROC_W2"]
CLEAN_W2 = created_keys["CLEAN_W2"]
GATE5B = created_keys["GATE5B"]
PACK_W2 = created_keys["PACK_W2"]
GATE6B = created_keys["GATE6B"]
SG2 = created_keys["SG2"]

print("\n--- STEP 3: Linking Wave 1 & Wave 2 Dependency Chains ---")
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

for src, tgt, desc in links_to_create:
    payload = {
        "type": {"name": "Blocks"},
        "inwardIssue": {"key": src},   # src BLOCKS tgt
        "outwardIssue": {"key": tgt}   # tgt is blocked by src
    }
    res = httpx.post(f"{JIRA_URL}/rest/api/2/issueLink", auth=JIRA_AUTH, json=payload)
    if res.status_code in (200, 201):
        print(f"  ✓ Linked: {src} --[blocks]--> {tgt} ({desc})")
    else:
        print(f"  ✗ Failed link {src} -> {tgt}: {res.status_code} {res.text}")
    time.sleep(0.12)

print("\nExecution of 2-Wave Pipeline Complete!")
