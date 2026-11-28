import sys
import os
import httpx
import json
import time

# 1. Jira Auth
JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "")
)

# 2. Teams Planner Auth
sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
from auth import check_status
token = check_status().get("token")
planner_headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"

# Define tasks to tag: Gate & Wave taxonomy
# wave: "Wave1", "Wave2", or "Both"
# is_gate: True / False
# domain_cat: 'category2' (Packaging), 'category9' (Eng), 'category18' (Product), 'category21' (Cleaning)
TASKS_TAXONOMY = {
    # --- GATES 1 to 6 & SHIPPING ---
    # Gate 1
    "B2S-69": {"wave": "Wave1", "is_gate": True, "domain_cat": "category9", "gate_num": "GATE 1"},
    "B2S-40": {"wave": "Wave2", "is_gate": True, "domain_cat": "category9", "gate_num": "GATE 1"}, # Wave 2 Design Freeze Review
    
    # Gate 2
    "B2S-70": {"wave": "Wave1", "is_gate": True, "domain_cat": "category18", "gate_num": "GATE 2"},
    "B2S-77": {"wave": "Wave2", "is_gate": True, "domain_cat": "category18", "gate_num": "GATE 2"}, # Wave 2 PO & Procurement
    
    # Gate 3 (Shared Facility)
    "B2S-71": {"wave": "Both",  "is_gate": True, "domain_cat": None, "gate_num": "GATE 3"},
    
    # Gate 4
    "B2S-72": {"wave": "Wave1", "is_gate": True, "domain_cat": "category18", "gate_num": "GATE 4"},
    "B2S-78": {"wave": "Wave2", "is_gate": True, "domain_cat": "category21", "gate_num": "GATE 4"}, # Wave 2 Inward Staging & Cleaning
    
    # Gate 5
    "B2S-73": {"wave": "Wave1", "is_gate": True, "domain_cat": "category21", "gate_num": "GATE 5A"},
    "B2S-79": {"wave": "Wave2", "is_gate": True, "domain_cat": "category21", "gate_num": "GATE 5B"},
    
    # Gate 6
    "B2S-74": {"wave": "Wave1", "is_gate": True, "domain_cat": "category2", "gate_num": "GATE 6A"},
    "B2S-81": {"wave": "Wave2", "is_gate": True, "domain_cat": "category2", "gate_num": "GATE 6B"},
    
    # Shipping Gates
    "B2S-75": {"wave": "Wave1", "is_gate": True, "domain_cat": None, "gate_num": "SHIPPING GATE 1"},
    "B2S-82": {"wave": "Wave2", "is_gate": True, "domain_cat": None, "gate_num": "SHIPPING GATE 2"},

    # --- KEY OPERATIONAL STREAM TASKS ---
    "B2S-60": {"wave": "Wave1", "is_gate": False, "domain_cat": "category18"},
    "B2S-57": {"wave": "Wave1", "is_gate": False, "domain_cat": "category21"},
    "B2S-58": {"wave": "Wave1", "is_gate": False, "domain_cat": "category2"},
    "B2S-17": {"wave": "Wave1", "is_gate": False, "domain_cat": "category2"},
    "B2S-76": {"wave": "Wave1", "is_gate": False, "domain_cat": None},
    "B2S-41": {"wave": "Wave2", "is_gate": False, "domain_cat": "category9"},
    "B2S-80": {"wave": "Wave2", "is_gate": False, "domain_cat": "category2"},
    "B2S-65": {"wave": "Wave2", "is_gate": False, "domain_cat": None},
}

print("=== STEP 1: Updating Jira Labels ===")
with httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0) as jclient:
    for key, spec in TASKS_TAXONOMY.items():
        # Fetch current issue labels
        r_get = jclient.get(f"/rest/api/2/issue/{key}?fields=labels,summary")
        if r_get.status_code != 200:
            print(f"  ✗ Failed fetching Jira {key}: {r_get.status_code}")
            continue
        
        issue_data = r_get.json()
        current_labels = set(issue_data["fields"].get("labels", []))
        current_summary = issue_data["fields"].get("summary", "")

        # Target labels
        new_labels = set(current_labels)
        new_labels.add("Beta2")
        
        if spec["wave"] == "Wave1":
            new_labels.add("Wave1")
            new_labels.discard("Wave2")
        elif spec["wave"] == "Wave2":
            new_labels.add("Wave2")
            new_labels.discard("Wave1")
        elif spec["wave"] == "Both":
            new_labels.add("Wave1")
            new_labels.add("Wave2")
            new_labels.add("Shared")

        if spec["is_gate"]:
            new_labels.add("Gate")
            new_labels.add("Milestone")

        # Update if changed
        if new_labels != current_labels:
            r_put = jclient.put(
                f"/rest/api/2/issue/{key}",
                json={"fields": {"labels": sorted(list(new_labels))}}
            )
            if r_put.status_code in (200, 204):
                print(f"  ✓ Updated Jira {key} labels: {sorted(list(new_labels))}")
            else:
                print(f"  ✗ Failed updating Jira {key}: {r_put.status_code} {r_put.text}")
        else:
            print(f"  - Jira {key} labels already up-to-date: {sorted(list(current_labels))}")
        time.sleep(0.08)

print("\n=== STEP 2: Updating Teams Planner Category Tags ===")
with httpx.Client(timeout=30.0) as pclient:
    # 1. Fetch all tasks in Planner plan
    r_plan = pclient.get(f"https://graph.microsoft.com/v1.0/planner/plans/{PLAN_ID}/tasks", headers=planner_headers)
    planner_tasks = r_plan.json().get("value", [])
    print(f"Fetched {len(planner_tasks)} tasks from Teams Planner.")

    # Match tasks by title or key substring
    updated_count = 0
    for pt in planner_tasks:
        ptid = pt["id"]
        title = pt["title"]
        app_cats = pt.get("appliedCategories", {})

        # Find matching task in taxonomy
        matched_key = None
        matched_spec = None
        for key, spec in TASKS_TAXONOMY.items():
            # Check key or gate title or summary match
            if key.lower() in title.lower():
                matched_key = key
                matched_spec = spec
                break
            # Or match gate num if gate
            if spec.get("gate_num") and f"[{spec['gate_num']}]".lower() in title.lower():
                matched_key = key
                matched_spec = spec
                break
            # Or match title substring
            # Check exact summary keywords
            if spec.get("gate_num") == "GATE 1" and spec["wave"] == "Wave1" and "Freeze Baseline Design" in title:
                matched_key = key
                matched_spec = spec
                break
            if spec.get("gate_num") == "GATE 2" and spec["wave"] == "Wave1" and "Freeze Wave 1 & Long-Lead" in title:
                matched_key = key
                matched_spec = spec
                break
            if spec.get("gate_num") == "GATE 3" and "Certify Cleanroom" in title:
                matched_key = key
                matched_spec = spec
                break
            if spec.get("gate_num") == "GATE 4" and spec["wave"] == "Wave1" and "Stage, Inspect, and Kit Wave 1" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-40" and "Review Wave 2 customer engineering changes" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-77" and "Procure Wave 2 parts" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-78" and "Clean and bag Wave 2 parts" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-60" and "Procure Wave 1 parts" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-57" and "Clean and bag Wave 1 parts" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-58" and "Package Wave 1 assemblies" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-17" and "Cross-verify packed Wave 1" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-76" and "Ship finalized Wave 1" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-41" and "Implement engineering changes in drawings for Wave 2" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-80" and "Package Wave 2 custom assemblies" in title:
                matched_key = key
                matched_spec = spec
                break
            if key == "B2S-65" and "Ship finalized Wave 2" in title:
                matched_key = key
                matched_spec = spec
                break

        if not matched_key:
            continue

        # Prepare new categories
        target_cats = dict(app_cats)
        target_cats["category1"] = True # Always B2 tag
        
        # Wave tags
        if matched_spec["wave"] == "Wave1":
            target_cats["category3"] = True  # Wave 1
            target_cats["category4"] = False # Not Wave 2
        elif matched_spec["wave"] == "Wave2":
            target_cats["category4"] = True  # Wave 2
            target_cats["category3"] = False # Not Wave 1
        elif matched_spec["wave"] == "Both":
            target_cats["category3"] = True  # Wave 1
            target_cats["category4"] = True  # Wave 2

        # Gate tag
        if matched_spec["is_gate"]:
            target_cats["category6"] = True  # Gate

        # Domain category
        if matched_spec.get("domain_cat"):
            target_cats[matched_spec["domain_cat"]] = True

        # Check if actual changes
        needs_patch = False
        for c_k, c_v in target_cats.items():
            if app_cats.get(c_k) != c_v:
                needs_patch = True
                break

        if needs_patch:
            # Fetch latest etag
            r_get = pclient.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{ptid}", headers=planner_headers)
            etag = r_get.json().get("@odata.etag")
            patch_headers = dict(planner_headers)
            patch_headers["If-Match"] = etag
            
            patch_body = {"appliedCategories": target_cats}
            r_patch = pclient.patch(f"https://graph.microsoft.com/v1.0/planner/tasks/{ptid}", headers=patch_headers, json=patch_body)
            if r_patch.status_code in (200, 204):
                tag_names = []
                if target_cats.get("category1"): tag_names.append("B2")
                if target_cats.get("category3"): tag_names.append("Wave 1")
                if target_cats.get("category4"): tag_names.append("Wave 2")
                if target_cats.get("category6"): tag_names.append("Gate")
                print(f"  ✓ Updated Planner task [{matched_key}]: '{title}' -> Tags: {tag_names}")
                updated_count += 1
            else:
                print(f"  ✗ Failed Planner task {ptid}: {r_patch.status_code} {r_patch.text}")
            time.sleep(0.08)
        else:
            print(f"  - Planner task [{matched_key}] already has correct tags: '{title}'")

    print(f"\nTeams Planner tagging complete: {updated_count} tasks updated.")
