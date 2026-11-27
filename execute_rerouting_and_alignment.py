import os
import httpx
import json
import time

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

# Load created gate keys
with open(r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\created_gates.json") as f:
    gates = json.load(f)

G1 = gates["GATE1"] # B2S-69
G2 = gates["GATE2"] # B2S-70
G3 = gates["GATE3"] # B2S-71
G4 = gates["GATE4"] # B2S-72

print(f"Gates: G1={G1}, G2={G2}, G3={G3}, G4={G4}")

# 1. Update dates on connected tasks
date_updates = {
    "B2S-8":  {"customfield_10015": "2026-11-23", "duedate": "2026-11-27"},
    "B2S-16": {"customfield_10015": "2026-11-27", "duedate": "2026-11-30"},
    "B2S-7":  {"customfield_10015": "2026-11-30", "duedate": "2026-12-01"},
    "B2S-14": {"customfield_10015": "2026-12-01", "duedate": "2026-12-02"},
    "B2S-15": {"customfield_10015": "2026-11-27", "duedate": "2026-11-30"},
    "B2S-19": {"customfield_10015": "2026-11-27", "duedate": "2026-11-30"},
    "B2S-21": {"customfield_10015": "2026-11-27", "duedate": "2026-11-27"},
    "B2S-27": {"customfield_10015": "2026-11-28", "duedate": "2026-12-02"},
    "B2S-32": {"customfield_10015": "2026-11-27", "duedate": "2026-12-01"},
    "B2S-34": {"customfield_10015": "2026-11-28", "duedate": "2026-12-08"},
    "B2S-11": {"customfield_10015": "2026-12-03", "duedate": "2026-12-05"},
    "B2S-38": {"customfield_10015": "2026-12-06", "duedate": "2026-12-08"},
    "B2S-23": {"customfield_10015": "2026-11-28", "duedate": "2026-12-04"},
    "B2S-60": {"customfield_10015": "2026-12-08", "duedate": "2027-01-04"},
    "B2S-56": {"customfield_10015": "2027-01-05", "duedate": "2027-01-12"},
    "B2S-57": {"customfield_10015": "2027-01-05", "duedate": "2027-01-20"},
    "B2S-58": {"customfield_10015": "2027-01-21", "duedate": "2027-02-05"},
    "B2S-65": {"customfield_10015": "2027-02-06", "duedate": "2027-02-15"}
}

print("\nUpdating Dates on Connected Tasks...")
for key, fields in date_updates.items():
    res = httpx.put(f"{JIRA_URL}/rest/api/2/issue/{key}", auth=JIRA_AUTH, json={"fields": fields})
    if res.status_code in (200, 204):
        print(f"  ✓ Updated {key}: Start={fields['customfield_10015']}, Due={fields['duedate']}")
    else:
        print(f"  ✗ Failed {key}: {res.status_code} {res.text}")
    time.sleep(0.1)

# 2. Find and remove obsolete direct links that cause false FS conflicts
obsolete_links = [
    ("B2S-14", "B2S-15"),
    ("B2S-8", "B2S-60"),
    ("B2S-10", "B2S-60"),
    ("B2S-39", "B2S-11"),
    ("B2S-54", "B2S-57"),
    ("B2S-54", "B2S-58"),
    ("B2S-60", "B2S-56"),
    ("B2S-60", "B2S-57")
]

print("\nRemoving Obsolete Direct Links...")
for src, tgt in obsolete_links:
    # Get issue links on src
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

# 3. Create Gate Links (Source BLOCKS Target)
gate_links_to_create = [
    # Inward to Gate 1 (Design, Spec & BOM Freeze on Dec 02)
    ("B2S-14", G1, "Finalize cleaning spec -> GATE 1"),
    ("B2S-19", G1, "Packaging PPT -> GATE 1"),
    ("B2S-27", G1, "Outer boxes specs -> GATE 1"),
    ("B2S-39", G1, "Identify common parts Beta 1 vs Beta 2 -> GATE 1"),

    # Outward from Gate 1 to Procurement Preparation (starts Dec 03)
    (G1, "B2S-10", "GATE 1 -> Master procurement list"),
    (G1, "B2S-11", "GATE 1 -> Order common parts"),

    # Inward to Gate 2 (PO Placement Freeze on Dec 08)
    ("B2S-10", G2, "Master procurement list -> GATE 2"),
    ("B2S-36", G2, "Order packaging raw material -> GATE 2"),
    ("B2S-11", G2, "Order common parts -> GATE 2"),

    # Outward from Gate 2 to Supplier Procurement Deliveries (Dec 08 -> Jan 04)
    (G2, "B2S-60", "GATE 2 -> Procure parts from suppliers"),

    # Inward to Gate 3 (Cleanroom Ready & ISO Certified on Jan 04)
    ("B2S-54", G3, "Cleanroom construction & ISO test -> GATE 3"),

    # Inward to Gate 4 (100% Parts Staged & Inspected on Jan 04)
    ("B2S-60", G4, "Procure parts from suppliers -> GATE 4"),
    ("B2S-28", G4, "Develop custom foam packaging -> GATE 4"),
    ("B2S-34", G4, "Implement inventory tracking system -> GATE 4"),

    # Outward from Gate 3 & Gate 4 to Downstream Execution
    (G3, "B2S-57", "GATE 3 Cleanroom -> Actual cleaning of parts"),
    (G3, "B2S-58", "GATE 3 Cleanroom -> Actual packaging of parts"),
    (G4, "B2S-56", "GATE 4 Staged Parts -> Quality inspection"),
    (G4, "B2S-57", "GATE 4 Staged Parts -> Actual cleaning of parts"),
]

print("\nCreating Gate Blocking Links...")
for src, tgt, desc in gate_links_to_create:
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

print("\nRerouting & Alignment Finished!")
