import docx
import os
import shutil

doc_path = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\Beta2_Shipping_Standup_Agenda_and_Project_Health_Report 27-11-2026.docx"
backup_path = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\Beta2_Shipping_Standup_Agenda_and_Project_Health_Report 27-11-2026_Backup.docx"

if not os.path.exists(backup_path):
    shutil.copy2(doc_path, backup_path)
    print("Backup created.")

doc = docx.Document(doc_path)

# Update Table 3 (Overdue tasks)
t3 = doc.tables[3]
# Row 0 is header
# Row 1: B2S-16
t3.rows[1].cells[7].text = "Agreed in Stand-up: Updated draft due Monday Nov 30; final sign-off Dec 01. Incorporating process flowchart, images, polybag thickness, vacuum packing for vacuum parts, effluent management, and particle limits."
# Row 2: B2S-7
t3.rows[2].cells[7].text = "Agreed in Stand-up: Rajneesh Kumar to review within 1 day of Tarun submitting updated draft. Target review due date: Tuesday Dec 01, 2026."
# Row 3: B2S-15
t3.rows[3].cells[7].text = "Agreed in Stand-up: Initial material list shared with Vimalan. Final quantities and chemical specs locked by Monday Nov 30, 2026 alongside spec finalization."
# Row 4: B2S-6
t3.rows[4].cells[7].text = "Agreed in Stand-up: Supplier follow-up completed. Payment authorization pending with Manikya Vajpayee. Due date moved to Monday Nov 30, 2026."

# Update Table 5 (Section 7: Flagged Impediments)
t5 = doc.tables[5]
decisions_t5 = {
    1: "Agreed in Stand-up: Updated draft due Monday Nov 30; final sign-off Dec 01. Incorporating process flowchart, images, polybag thickness, vacuum packing, effluent management, and particle limits.",
    2: "Agreed in Stand-up: Rajneesh Kumar to review within 1 day of Tarun submitting updated draft. Target due date: Dec 01, 2026.",
    3: "Agreed in Stand-up: Cleaning materials list shared with Vimalan; final quantities and chemical specifications locked by Monday Nov 30, 2026.",
    4: "Agreed in Stand-up: Supplier follow-up completed. Payment authorization is pending with Manikya Vajpayee. New target due date: Monday Nov 30, 2026.",
    5: "Agreed in Stand-up: Blocked on final engineering inputs (screws, polymers) and packaging/cleaning data. Rajneesh to identify backup resource; Vimalan to train them.",
    6: "Agreed in Stand-up: Final sign-off rescheduled to Dec 02, 2026 following Tarun's update (Nov 30) and Rajneesh's review (Dec 01). Single spec number for cleaning & packaging.",
    7: "Agreed in Stand-up: First draft shared. Review with Manikya on clubbed SMDs at 7:00 PM today. Final packaging PPT due Monday Nov 30, 2026.",
    8: "Agreed in Stand-up: Completed (Done). Packaging bounding dimensions gathered.",
    9: "Agreed in Stand-up: Completed (Done). Packaging configuration decided (individual vs assembled SMDs).",
    10: "Agreed in Stand-up: Completed (Done). Part dimensions per box determined.",
    11: "Agreed in Stand-up: Completed (Done). Part categorization by cleaning type completed and referenced in draft.",
    12: "Agreed in Stand-up: Vikas Kumar to share all lower-level BOMs by Monday Nov 30. Shashikant Pandey to complete inventory check for common parts by Wednesday Dec 02. Beta 2 sensor hardware treated as consolidated kit.",
    13: "Agreed in Stand-up: Decided - No storage racks will be purchased; existing workshop tables will be used for inventory. Packaging venue will be office and partly Mandi.",
    14: "Agreed in Stand-up: In progress - Parts needing new design, revision, or new part numbers are identified and marked; target completion Monday Nov 30, 2026.",
    15: "Agreed in Stand-up: QuarkCity MEP drawings expected Monday Nov 30, 2026. Cleanroom reference photos (Prayo India) to be shared with Sanjeev to confirm no heavy machinery is installed.",
    16: "Agreed in Stand-up: Completed (Done). Internal cleanroom technical requirements defined.",
    17: "Agreed in Stand-up: Technical compliance responses to QuarkCity queries targeted for completion by Monday Nov 30, 2026.",
    18: "Agreed in Stand-up: Screws to be single-sourced and bought in one place. Engineering (Rajneesh) must finalize all screw and Altum hardware details upfront; no last-minute orders.",
    19: "Agreed in Stand-up: Polymer parts to be finalized and single-sourced. Procurement already includes 1-2 extra screws and 2-3 extra PEEK washers for Beta 2, which is confirmed sufficient."
}

for row_idx, decision in decisions_t5.items():
    if row_idx < len(t5.rows):
        t5.rows[row_idx].cells[6].text = decision

# Update Table 1 (Red Links)
t1 = doc.tables[1]
decisions_t1 = {
    1: "B2S-33 marked Done. B2S-16 due date shifted to Nov 30 (final sign-off Dec 01).",
    2: "B2S-33 marked Done. B2S-32 spec sheet alignment in progress.",
    3: "Tarun shared initial material list; B2S-15 final quantities aligned to Nov 30; B2S-14 due Dec 02.",
    4: "Initial cleaning materials shared with Vimalan; final quantities by Nov 30.",
    5: "B2S-24 marked Done (packaging configuration decided).",
    6: "B2S-29 marked Done (part dimensions determined).",
    7: "B2S-29 marked Done.",
    8: "B2S-21 marked Done (packaging dimensions gathered).",
    9: "B2S-21 marked Done; B2S-19 final PPT due Monday Nov 30 following 7 PM review with Manikya.",
    10: "Foam design aligned with gathered dimensions and packaging PPT.",
    11: "Engineering BOM release (B2S-59) in progress; Vikas sharing lower-level BOMs Nov 30.",
    12: "Procurement consolidation (B2S-58) waiting on final screw/polymer inputs; backup identified for Vimalan.",
    13: "Vendor follow-ups done; invoice payment approval with Manikya.",
    14: "Common parts order list linked to inventory check completion on Dec 02 (Shashikant).",
    15: "Foam materials procurement aligned with final packaging PPT on Nov 30.",
    16: "Cleanroom setup linked to QuarkCity MEP drawings arrival on Monday Nov 30.",
    17: "Cleanroom equipment procurement aligned to cleanroom setup schedule.",
    18: "Compliance dossier targeted for Monday Nov 30; photos of cleanroom to be shared with Sanjeev.",
    19: "Long-lead material procurement scheduled to complete in time for packaging.",
    20: "Final packaging execution aligned with Dec milestone.",
    21: "Paradise payment pending with Manikya; target resolution Monday Nov 30."
}

for row_idx, decision in decisions_t1.items():
    if row_idx < len(t1.rows):
        t1.rows[row_idx].cells[6].text = decision

doc.save(doc_path)
print("SUCCESS: Word document successfully updated and saved!")
