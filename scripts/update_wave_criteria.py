import os
import httpx
import json
import time
import docx

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

# 1. Jira Task Updates
tasks_to_update = {
    # Wave 1 Tasks
    "B2S-60": {
        "summary": "Procure Wave 1 parts (No Changes, Lead Time <= 1.5 Mo)",
        "description": "Procure Wave 1 parts for Beta 2 system.\n\nCRITERIA FOR WAVE 1:\n1. Engineering Readiness: 100% frozen / ready to procure immediately with NO changes or rework required.\n2. Lead Time Threshold: Vendor fabrication and supply lead time is <= 1.5 months (<= 45 days).\n\nSchedule: Nov 30, 2026 to Dec 15, 2026. Enables inwarding, cleaning, and packaging to complete in time for early Wave 1 dispatch on Jan 15, 2027."
    },
    "B2S-57": {
        "summary": "Clean and bag Wave 1 parts (No Changes, Lead Time <= 1.5 Mo)",
        "description": "Inward ultrasonic cleaning, particle counting, and double PE bagging for Wave 1 parts (parts with no engineering changes and lead time <= 1.5 months).\n\nSchedule: Dec 16, 2026 to Jan 08, 2027.\nConcludes at [GATE 5A] Cleanliness Sign-off on Jan 08, 2027."
    },
    "B2S-58": {
        "summary": "Package Wave 1 assemblies into modules and shipping boxes",
        "description": "Package Wave 1 assemblies (fast-turn parts with lead time <= 1.5 months and no engineering changes) into 900 GSM plastic corrugated boxes with custom foam inserts.\n\nSchedule: Jan 09, 2027 to Jan 14, 2027.\nConcludes at [GATE 6A] PSI Sign-off on Jan 14, 2027."
    },
    "B2S-73": {
        "summary": "[GATE 5A] Sign Off on Wave 1 Part Cleanliness and Double Bagging",
        "description": "Quality Gate 5A: Formal cleanliness sign-off and particle count verification for Wave 1 parts (lead time <= 1.5 mo, no engineering changes) before module packaging."
    },
    "B2S-74": {
        "summary": "[GATE 6A] Sign Off on Wave 1 Pre-Shipment Inspection (PSI)",
        "description": "Quality Gate 6A: Formal Pre-Shipment Inspection (PSI) sign-off for packed Wave 1 sub-assemblies before releasing shipping dispatch."
    },
    "B2S-75": {
        "summary": "[SHIPPING GATE 1] Release Dispatch Wave 1 (Fast-Turn Baseline Sub-Assemblies)",
        "description": "Milestone Shipping Gate 1: Formal authorization and release of Wave 1 sub-assembly packages (fast-turn baseline parts, lead time <= 1.5 mo) for carrier dispatch on Jan 15, 2027."
    },
    "B2S-76": {
        "summary": "Ship finalized Wave 1 packages and modules",
        "description": "Courier pickup, logistics handover, and dispatch tracking for Wave 1 finalized packages and crates (Jan 15 to Jan 20, 2027)."
    },

    # Wave 2 Tasks
    "B2S-41": {
        "summary": "Implement engineering changes in drawings for Wave 2 custom parts",
        "description": "Implement drawing revisions and customer engineering design changes for Wave 2 components (Nov 30 to Dec 18, 2026)."
    },
    "B2S-40": {
        "summary": "Review Wave 2 customer engineering changes with Rajneesh",
        "description": "Engineering review and sign-off on customer design changes with Rajneesh Kumar (Dec 19 to Dec 22, 2026) prior to Wave 2 procurement release."
    },
    "B2S-77": {
        "summary": "Procure Wave 2 parts (Customer Changes & Long-Lead > 1.5 Mo)",
        "description": "Procure Wave 2 parts for Beta 2 system.\n\nCRITERIA FOR WAVE 2:\n1. Engineering Changes: Parts requiring drawing updates, customer modifications, or rework (3-week design window Nov 30 - Dec 18).\n2. Long Lead Time: Parts with vendor fabrication/procurement lead time > 1.5 months (> 45 days).\n\nNOTE ON PO PLACEMENT: For long-lead parts (> 1.5 mo) that require NO engineering changes, POs should be placed immediately in the initial procurement window (Nov 30 / Gate 2 freeze Dec 08). Their physical arrival, cleanroom cleaning, packaging, and dispatch are managed under Wave 2 (late Jan / early Feb).\n\nSchedule: Dec 23, 2026 to Jan 08, 2027."
    },
    "B2S-78": {
        "summary": "Clean and bag Wave 2 parts (Customer-Modified & Long-Lead Parts)",
        "description": "Ultrasonic cleaning, particle counting, and double PE vacuum packaging for Wave 2 components (customer-modified parts and long-lead > 1.5 mo parts).\n\nSchedule: Jan 09, 2027 to Jan 22, 2027.\nConcludes at [GATE 5B] Cleanliness Sign-off on Jan 22, 2027."
    },
    "B2S-79": {
        "summary": "[GATE 5B] Sign Off on Wave 2 Part Cleanliness and Final Integration",
        "description": "Quality Gate 5B: Cleanliness validation, residual wipe checks, and double-bagging inspection for Wave 2 parts before final master packaging and crating."
    },
    "B2S-80": {
        "summary": "Package Wave 2 custom assemblies and complete final crating",
        "description": "Final packaging of Wave 2 custom assemblies, module strapping, and complete master crating for the full Beta 2 system (Jan 23 to Feb 02, 2027).\n\nConcludes at [GATE 6B] Final PSI Sign-off on Feb 02, 2027."
    },
    "B2S-81": {
        "summary": "[GATE 6B] Sign Off on Final Pre-Shipment Inspection (PSI) and Closeout",
        "description": "Quality Gate 6B: Comprehensive Final Pre-Shipment Inspection (PSI), documentation bundle verification, and closeout sign-off for the entire Beta 2 system."
    },
    "B2S-82": {
        "summary": "[SHIPPING GATE 2] Release Final Dispatch Wave 2 and Project Closeout",
        "description": "Milestone Shipping Gate 2: Executive dispatch release authorizing final shipment of Wave 2 custom assemblies, crated system, and project completion (Feb 05, 2027)."
    },
    "B2S-65": {
        "summary": "Ship finalized Wave 2 custom packages and complete project dispatch",
        "description": "Final carrier dispatch, freight logistics pickup, transit monitoring, and customer delivery for Wave 2 custom packages and complete Beta 2 system (Feb 05 to Feb 15, 2027)."
    }
}

print("=== 1. Updating Jira Tasks with Wave 1 & 2 Criteria ===")
with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=20.0) as client:
    for key, fields in tasks_to_update.items():
        payload = {"fields": fields}
        r = client.put(f"/rest/api/2/issue/{key}", json=payload)
        if r.status_code in (200, 204):
            print(f"  ✓ Updated {key}: {fields['summary']}")
        else:
            print(f"  ✗ Failed {key}: {r.status_code} {r.text}")
        time.sleep(0.1)

print("\n=== 2. Updating Standup Word Document ===")
doc_path = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\Beta2_Shipping_Standup_Agenda_and_Project_Health_Report 27-11-2026.docx"
doc = docx.Document(doc_path)

# Let's locate Section 5 paragraph and insert a rich Wave Strategy subsection
target_p_idx = None
for i, p in enumerate(doc.paragraphs):
    if "5. Recommended Schedule Realignment" in p.text:
        target_p_idx = i
        break

if target_p_idx is not None:
    # Add a dedicated paragraph before Section 6
    sec6_idx = None
    for i in range(target_p_idx, len(doc.paragraphs)):
        if "6. Key Executive Decisions" in doc.paragraphs[i].text:
            sec6_idx = i
            break
    
    insert_point = doc.paragraphs[sec6_idx] if sec6_idx is not None else doc.paragraphs[-1]
    
    # We insert explanation paragraph right before section 6
    p_wave = insert_point.insert_paragraph_before()
    p_wave.add_run("5.1 Two-Wave Staggered Delivery & Lead-Time Governance Model\n").bold = True
    p_wave.add_run(
        "To establish a realistic, conflict-free delivery timeline, parts and shipments are governed under two distinct operational waves based on Engineering Readiness and Supply Chain Lead Times:\n\n"
        "• Wave 1 Stream (Fast-Turn Baseline):\n"
        "   1. Engineering Status: 100% frozen / ready to procure immediately with NO design changes or rework.\n"
        "   2. Lead Time Threshold: Vendor fabrication and supply lead time is <= 1.5 months (<= 45 days).\n"
        "   3. Flow: Ordered starting Nov 30; cleaned Dec 16 – Jan 08; packaged Jan 09 – Jan 14; [SHIPPING GATE 1] released on Jan 15 for early sub-assembly dispatch (Jan 15–20).\n\n"
        "• Wave 2 Stream (Custom Rework & Long-Lead Staging):\n"
        "   1. Engineering Status: Components requiring customer design updates, drawing revisions, or rework (3-week design window Nov 30 – Dec 18).\n"
        "   2. Lead Time Threshold: Parts with supplier lead times > 1.5 months (> 45 days).\n"
        "   3. PO Placement Rule: For long-lead parts (> 1.5 mo) that require NO engineering changes, Purchase Orders are placed immediately in the initial procurement window (Nov 30 / Gate 2 freeze Dec 08) to minimize fabrication delay. However, because their physical delivery arrives in mid-to-late January, their inward QC, cleanroom cleaning, packaging, and final dispatch are formally managed under Wave 2 (late Jan / early Feb).\n"
        "   4. Flow: Cleaned Jan 09 – Jan 22; custom packaging & master crating Jan 23 – Feb 02; [SHIPPING GATE 2] released on Feb 05 for complete project dispatch (Feb 05–15)."
    )
    print("  ✓ Added Wave Strategy subsection to Word document.")

doc.save(doc_path)
print("  ✓ Saved updated Word document.")
