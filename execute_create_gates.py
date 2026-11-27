import os
import httpx
import json
import time

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

# 1. Create the 4 Gate Issues
gates_to_create = [
    {
        "id_tag": "GATE1",
        "summary": "[GATE 1] Freeze Design, Specs, and BOMs",
        "description": "Milestone Gate 1: All engineering designs, cleaning specification (B2S-14), packaging PPT (B2S-19), outer boxes specification (B2S-27), and common parts identification (B2S-39) are formally signed off and frozen for procurement.",
        "start": "2026-12-02",
        "due": "2026-12-02"
    },
    {
        "id_tag": "GATE2",
        "summary": "[GATE 2] Freeze Procurement Purchase Orders",
        "description": "Milestone Gate 2: Consolidated master procurement list approved (B2S-10), box POs negotiated (B2S-6/B2S-18), inventory space confirmed (B2S-8), and all vendor purchase orders placed.",
        "start": "2026-12-08",
        "due": "2026-12-08"
    },
    {
        "id_tag": "GATE3",
        "summary": "[GATE 3] Certify Cleanroom Facility and ISO Compliance",
        "description": "Milestone Gate 3: QuarkCity MEP layouts implemented, physical cleanroom constructed in office, and ISO particulate filtration certified.",
        "start": "2027-01-04",
        "due": "2027-01-04"
    },
    {
        "id_tag": "GATE4",
        "summary": "[GATE 4] Stage, Inspect, and Kit 100% Beta 2 Parts",
        "description": "Milestone Gate 4: All ~40 parts across Wave 1 (long-lead), Wave 2 (packaging materials), and Wave 3 (hardware/fasteners) delivered, received in workshop/office, quality-verified, and kitted.",
        "start": "2027-01-04",
        "due": "2027-01-04"
    }
]

created_gates = {}

print("Step 1: Creating 4 Gate Issues...")
for g in gates_to_create:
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
            "customfield_10015": g["start"], # Start date
            "duedate": g["due"],             # Due date
            "assignee": {"accountId": "712020:6fb0cf16-68ab-4400-babb-9473365d237e"}, # Shikhar
            "labels": ["Milestone", "Gate", "Beta2"]
        }
    }
    r = httpx.post(f"{JIRA_URL}/rest/api/3/issue", auth=JIRA_AUTH, json=payload)
    if r.status_code in (200, 201):
        key = r.json()["key"]
        created_gates[g["id_tag"]] = key
        print(f"  ✓ Created {g['id_tag']}: {key} - {g['summary']}")
    else:
        print(f"  ✗ Failed {g['id_tag']}: {r.status_code} {r.text}")

print(f"\nCreated Gates: {created_gates}")

# Save gate mapping
with open(r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\created_gates.json", "w") as f:
    json.dump(created_gates, f, indent=2)
