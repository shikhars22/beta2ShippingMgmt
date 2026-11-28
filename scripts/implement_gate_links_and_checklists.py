"""Implement Option 1 (Conflict-Free Blocks Links to Gates) and
Option 2 (Gate Sign-Off Checklists in Jira Sub-tasks & Teams Planner Checklists).
"""
import json
import os
import sys
import time
import uuid
from pathlib import Path

import httpx

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", ""),
)

sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
from auth import check_status  # type: ignore[import-not-found]

p_status = check_status()
if not p_status.get("authenticated"):
    print("Planner auth failed:", p_status)
    sys.exit(1)

P_HEADERS = {"Authorization": f"Bearer {p_status['token']}", "Content-Type": "application/json"}
PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"

# 3 specific verification checklist items per Gate
GATE_CHECKLISTS = {
    "B2S-69": [
        "Verify changed/unchanged BOM columns 100% populated",
        "Confirm Wave 1 CAD & assembly drawings frozen with zero open ECOs",
        "Record formal Engineering Readiness sign-off",
    ],
    "B2S-40": [
        "Review all Wave 2 customer engineering drawing redlines with Rajneesh",
        "Approve revised tolerances and helium line assembly updates",
        "Lock Wave 2 custom BOM for Dec 23 PO release",
    ],
    "B2S-70": [
        "Confirm all Wave 1 (<= 1.5 mo) POs issued and acknowledged by vendors",
        "Confirm long-lead (> 1.5 mo, no design change) POs placed",
        "Lock consolidated procurement tracker & delivery ETAs",
    ],
    "B2S-77": [
        "Issue RFQs and place POs for all Wave 2 customer-modified parts",
        "Confirm vendor fabrication & delivery schedule before Jan 14",
        "Verify incoming inspection readiness for Wave 2 deliveries",
    ],
    "B2S-71": [
        "Verify cleanroom HEPA filtration & air-change certification",
        "Validate ISO particle count & ESD flooring compliance",
        "Approve facility operational readiness for precision cleaning",
    ],
    "B2S-72": [
        "Complete inward QC & dimensional check on Wave 1 parts",
        "Segregate and bin-kit 100% Wave 1 parts in cleanroom racks",
        "Clear Wave 1 kits for ultrasonic cleaning entry",
    ],
    "B2S-78": [
        "Complete inward QC on arriving Wave 2 custom & long-lead parts",
        "Perform ultrasonic cleaning & particle scan per spec",
        "Double-bag and nitrogen-purge Wave 2 parts for Gate 5B",
    ],
    "B2S-73": [
        "Verify ultrasonic cleaning logs & tape/particle scan pass",
        "Confirm double PE vacuum bagging & nitrogen purge integrity",
        "Sign off Wave 1 cleanliness release for packaging",
    ],
    "B2S-79": [
        "Verify Wave 2 custom parts ultrasonic cleanliness pass",
        "Confirm double-bagging & integration readiness with Wave 2 kits",
        "Sign off Wave 2 cleanliness release for final crating",
    ],
    "B2S-74": [
        "Cross-verify 100% packed Wave 1 items against packing list",
        "Verify 900 GSM box labeling, gross/tare weights & ShockWatch",
        "Approve Wave 1 Pre-Shipment Inspection (PSI) & manifest",
    ],
    "B2S-81": [
        "Cross-verify Wave 2 custom crates against master packing list",
        "Verify final ShockWatch/TiltWatch & export/customs paperwork",
        "Sign off Final Pre-Shipment Inspection (PSI) & closeout",
    ],
    "B2S-75": [
        "Confirm carrier booking & pickup schedule for Wave 1 crates",
        "Verify shipping manifests & customer pre-alert sent",
        "Authorize Wave 1 physical dispatch release",
    ],
    "B2S-82": [
        "Confirm carrier handover for Wave 2 final custom crates",
        "Distribute AWB / tracking & final delivery dossier",
        "Sign off Beta 2 Shipping Milestone project closeout",
    ],
}

# Planner Gate Task IDs
PLANNER_GATE_IDS = {
    "B2S-69": "OGUo-qC3QUivUcPLwIyCN-EAAU6d",
    "B2S-40": "lUwI6GV26ESfWd645pTO_-EAC-nL",
    "B2S-70": "RUcCtfNDbUScul70ZmCxx-EACbgt",
    "B2S-77": "TXsC-SJlJE61w3SnWO_hUuEADw0P",
    "B2S-71": "E2MX6FzTz0yGVpSBYoF-LOEABWzS",
    "B2S-72": "ZKfPdwrHRki-anBbptmdQeEADgut",
    "B2S-78": "ZhUwa-PEW0iDHM-L-8-lQ-EAADBp",
    "B2S-73": "1JnUrJ_6CkyYYNzwXux0fOEAEYms",
    "B2S-79": "1LvomWSOdkC_1YyfjcaVeeEACCB4",
    "B2S-74": "WW2XXdXz3kS6ZMBmtrPEg-EACRwh",
    "B2S-81": "4-gZ8Iahj0awimPyvG0dReEAE3gJ",
    "B2S-75": "DevkPch3UEyd7w-bFYo_s-EAG7mH",
    "B2S-82": "gQl1fyu9c0KvExrmlGfK5uEACTPM",
}


def determine_target_gate(iss: dict) -> str | None:
    key = iss["key"]
    f = iss["fields"]
    itype = (f.get("issuetype") or {}).get("name")
    if itype in ("Epic", "Sub-task"):
        return None
    labels = f.get("labels") or []
    summary = f.get("summary") or ""
    if "Gate" in labels or "[GATE" in summary.upper() or "[SHIPPING GATE" in summary.upper():
        return None

    parent_key = (f.get("parent") or {}).get("key")
    if parent_key == "B2S-4":
        return "B2S-40" if "Wave2" in labels else "B2S-69"
    if parent_key == "B2S-5":
        if "Wave2" in labels or key == "B2S-67":
            return "B2S-77"
        if key in ("B2S-8", "B2S-34", "B2S-28", "B2S-60"):
            return "B2S-72"
        return "B2S-70"
    if parent_key == "B2S-46":
        return "B2S-71"
    if parent_key == "B2S-3":
        return "B2S-79" if "Wave2" in labels else "B2S-73"
    if parent_key == "B2S-2":
        return "B2S-81" if "Wave2" in labels else "B2S-74"
    return None


limits = httpx.Limits(max_keepalive_connections=0)
with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0, limits=limits) as jclient, httpx.Client(timeout=30.0, limits=limits) as pclient:
    # 1. Fetch all Jira issues
    res = jclient.post(
        "/rest/api/3/search/jql",
        json={
            "jql": "project = B2S ORDER BY key ASC",
            "maxResults": 200,
            "fields": ["summary", "issuetype", "parent", "labels", "customfield_10015", "duedate", "issuelinks", "subtasks"],
        },
    )
    issues = {i["key"]: i for i in res.json().get("issues", [])}
    print(f"Loaded {len(issues)} Jira issues.", flush=True)

    # Track existing Blocks links
    existing_blocks = set()
    for k, iss in issues.items():
        for lnk in iss["fields"].get("issuelinks", []):
            if (lnk.get("type") or {}).get("name") == "Blocks":
                if lnk.get("outwardIssue"):
                    existing_blocks.add((k, lnk["outwardIssue"]["key"]))
                if lnk.get("inwardIssue"):
                    existing_blocks.add((lnk["inwardIssue"]["key"], k))

    # --- OPTION 1: Add Conflict-Free Blocks Links to Gates ---
    print("\n=== OPTION 1: Adding Conflict-Free Blocks Links to Gates ===", flush=True)
    links_created = 0
    links_skipped_date = 0
    for k, iss in issues.items():
        target_gate = determine_target_gate(iss)
        if not target_gate or target_gate not in issues:
            continue
        if (k, target_gate) in existing_blocks:
            continue

        task_due = iss["fields"].get("duedate")
        gate_start = issues[target_gate]["fields"].get("customfield_10015") or issues[target_gate]["fields"].get("duedate")

        # Strict Zero-Red-Link Guard
        if task_due and gate_start and task_due > gate_start:
            print(f"  [SKIP - Date Guard] {k} (due {task_due}) > {target_gate} (start {gate_start})", flush=True)
            links_skipped_date += 1
            continue

        r_lnk = jclient.post(
            "/rest/api/2/issueLink",
            json={
                "type": {"name": "Blocks"},
                "inwardIssue": {"key": k},
                "outwardIssue": {"key": target_gate},
            },
        )
        if r_lnk.status_code in (200, 201, 204):
            print(f"  ✓ Linked {k} --[Blocks]--> {target_gate}", flush=True)
            existing_blocks.add((k, target_gate))
            links_created += 1
        else:
            print(f"  ✗ Failed link {k} -> {target_gate}: {r_lnk.status_code} {r_lnk.text}", flush=True)
        time.sleep(0.06)

    print(f"Option 1 Complete: {links_created} new Blocks links created, {links_skipped_date} skipped by zero-red-link guard.", flush=True)

    # --- OPTION 2: Gate Sign-Off Checklists (Jira Sub-tasks + Planner Checklists) ---
    print("\n=== OPTION 2: Creating Gate Sign-Off Checklists (Jira Sub-tasks & Planner) ===", flush=True)
    jira_subtasks_created = 0
    planner_checklists_updated = 0

    for gkey, items in GATE_CHECKLISTS.items():
        if gkey not in issues:
            continue
        g_fields = issues[gkey]["fields"]
        existing_subs = g_fields.get("subtasks") or []

        # 2a. Jira Sub-tasks
        if len(existing_subs) == 0:
            for idx, title in enumerate(items, start=1):
                sub_payload = {
                    "fields": {
                        "project": {"key": "B2S"},
                        "parent": {"key": gkey},
                        "summary": f"[{gkey} Check {idx}] {title}",
                        "issuetype": {"id": "10010"},
                    }
                }
                r_sub = jclient.post("/rest/api/2/issue", json=sub_payload)
                if r_sub.status_code == 201:
                    sub_key = r_sub.json().get("key")
                    print(f"  ✓ Created Jira Sub-task {sub_key} under {gkey}: '{title}'", flush=True)
                    jira_subtasks_created += 1
                else:
                    print(f"  ✗ Failed Sub-task under {gkey}: {r_sub.status_code} {r_sub.text[:150]}", flush=True)
                time.sleep(0.06)
        else:
            print(f"  - Jira {gkey} already has {len(existing_subs)} sub-tasks.", flush=True)

        # 2b. Teams Planner Checklists
        ptid = PLANNER_GATE_IDS.get(gkey)
        if ptid:
            r_det = pclient.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{ptid}/details", headers=P_HEADERS)
            if r_det.status_code == 200:
                det = r_det.json()
                existing_chk = det.get("checklist") or {}
                if len(existing_chk) == 0:
                    etag = det.get("@odata.etag")
                    chk_payload = {}
                    for idx, title in enumerate(items):
                        chk_payload[str(uuid.uuid4())] = {
                            "@odata.type": "#microsoft.graph.plannerChecklistItem",
                            "title": title,
                            "isChecked": False,
                            "orderHint": " !" * (idx + 1),
                        }
                    patch_headers = dict(P_HEADERS)
                    patch_headers["If-Match"] = etag
                    r_p = pclient.patch(
                        f"https://graph.microsoft.com/v1.0/planner/tasks/{ptid}/details",
                        headers=patch_headers,
                        json={"checklist": chk_payload},
                    )
                    if r_p.status_code in (200, 204):
                        print(f"  ✓ Added 3 Planner checklist items to {gkey} ({ptid})", flush=True)
                        planner_checklists_updated += 1
                    else:
                        print(f"  ✗ Failed Planner checklist {gkey}: {r_p.status_code} {r_p.text[:150]}", flush=True)
                else:
                    print(f"  - Planner {gkey} already has {len(existing_chk)} checklist items.", flush=True)
            time.sleep(0.06)

    print(f"\nOption 2 Complete: {jira_subtasks_created} Jira sub-tasks created, {planner_checklists_updated} Planner gate checklists populated.", flush=True)
