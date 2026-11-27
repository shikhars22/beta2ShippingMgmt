import os
import glob
import re

dir_path = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt"

token_pattern = re.compile(r'\os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")]+\"')
replacement = 'os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")'

for p in glob.glob(os.path.join(dir_path, "*.py")):
    with open(p, "r", encoding="utf-8") as f:
        content = f.read()
    if "ATATT3xFfGF0" in content:
        new_content = token_pattern.sub(replacement, content)
        if "import os" not in new_content:
            new_content = "import os\n" + new_content
        with open(p, "w", encoding="utf-8") as f:
            f.write(new_content)
        print(f"Sanitized: {os.path.basename(p)}")

# Create .gitignore
gitignore_content = """# Python
__pycache__/
*.py[cod]
*$py.class
*.env
.venv/
env/
venv/

# Temporary and Backups
*.tmp
*_Backup.docx
.DS_Store
Thumbs.db
"""

with open(os.path.join(dir_path, ".gitignore"), "w", encoding="utf-8") as f:
    f.write(gitignore_content)
print("Created .gitignore")

# Create README.md
readme_content = """# Beta 2 Semiconductor Shipping Management (`beta2ShippingMgmt`)

Project management repository for the **Aether Semiconductors Beta 2 Shipping Milestone**. This repository hosts meeting transcripts, minutes of meetings (MOM), standup reports, and automation scripts for Jira Cloud timeline synchronization and 2-wave staggered pipeline management.

---

## 🚀 Key Architectural Highlights

### 1. The 2-Wave Staggered Pipeline
Hardware and semiconductor manufacturing follows a pipelined continuous-flow model rather than a monolithic waterfall:
* **Wave 1: The 90% Baseline Stream (Starts Nov 30, 2026)**
  * **Procurement (`B2S-60`)**: Placed starting Nov 30, delivering Dec 15–22.
  * **Cleaning (`B2S-57`)**: Inward cleaning and double-bagging runs Dec 16 – Jan 08.
  * **Packaging (`B2S-58`)**: Module packaging into 900 GSM shipping boxes runs Jan 09 – Jan 14.
  * **`[SHIPPING GATE 1] (B2S-75)`**: Formal sign-off on Jan 15 for dispatching early core sub-assemblies.
  * **Dispatch (`B2S-76`)**: Jan 15 – Jan 20.
* **Wave 2: The 10% Customer Design-Change Stream**
  * **Customer Engineering (`B2S-41`)**: 3-week design window (Nov 30 – Dec 18) for customer change requests.
  * **Procurement (`B2S-77`)**: Dec 23 – Jan 08.
  * **Cleaning (`B2S-78`)**: Jan 14 – Jan 22.
  * **Packaging (`B2S-80`)**: Custom assembly packaging and master crating runs Jan 23 – Feb 02.
  * **`[SHIPPING GATE 2] (B2S-82)`**: Final project dispatch release on Feb 05.
  * **Dispatch (`B2S-65`)**: Feb 05 – Feb 15.

---

## 🏁 The Complete 6-Gate Governance Architecture

| Gate Key | Milestone Summary | Target Date | Parent Epic |
| :--- | :--- | :--- | :--- |
| **`B2S-69`** | `[GATE 1] Freeze Design, Specs, and BOMs` | **Dec 02, 2026** | `B2S-4` (*Ensure engineering readiness*) |
| **`B2S-70`** | `[GATE 2] Freeze Procurement Purchase Orders` | **Dec 08, 2026** | `B2S-5` (*Realize the product*) |
| **`B2S-71`** | `[GATE 3] Certify Cleanroom Facility & ISO Compliance` | **Jan 04, 2027** | `B2S-46` (*Construct cleanrooms in office*) |
| **`B2S-72`** | `[GATE 4] Stage, Inspect, and Kit 100% Beta 2 Parts` | **Jan 04, 2027** | `B2S-5` (*Realize the product*) |
| **`B2S-73`** | `[GATE 5A] Sign Off on Wave 1 Part Cleanliness & Bagging` | **Jan 08, 2027** | `B2S-3` (*Complete cleaning*) |
| **`B2S-74`** | `[GATE 6A] Sign Off on Wave 1 Pre-Shipment Inspection (PSI)`| **Jan 14, 2027** | `B2S-2` (*Complete packaging*) |
| **`B2S-75`** | `[SHIPPING GATE 1] Release Dispatch Wave 1` | **Jan 15, 2027** | `B2S-61` (*Ship finalized packages*) |
| **`B2S-79`** | `[GATE 5B] Sign Off on Wave 2 Part Cleanliness` | **Jan 22, 2027** | `B2S-3` (*Complete cleaning*) |
| **`B2S-81`** | `[GATE 6B] Sign Off on Final Pre-Shipment Inspection (PSI)` | **Feb 02, 2027** | `B2S-2` (*Complete packaging*) |
| **`B2S-82`** | `[SHIPPING GATE 2] Release Final Dispatch Wave 2` | **Feb 05, 2027** | `B2S-61` (*Ship finalized packages*) |

---

## 📁 Repository Structure

* `Transcripts/` — Plaintext verbatim transcripts archived directly from Wispr Flow.
* `MOM by AI/` — Minutes of Meeting (MOM) and executive AI summaries from standup meetings.
* `Beta2_Shipping_Standup_Agenda_and_Project_Health_Report 27-11-2026.docx` — Live Word agenda and status report with standup decisions.
* `execute_two_wave_pipeline.py` — Automation script implementing Wave 1 and Wave 2 pipeline in Jira.
* `verify_final_status.py` — Dependency validation script ensuring 0 red timeline conflicts.
"""

with open(os.path.join(dir_path, "README.md"), "w", encoding="utf-8") as f:
    f.write(readme_content)
print("Created README.md")
