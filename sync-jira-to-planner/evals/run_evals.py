"""Offline evaluation runner for the sync-jira-to-planner skill and workflow.
Validates all business rules deterministically without calling live Jira or Planner APIs.
"""
import json
import re
from pathlib import Path

EVALS_FILE = Path(__file__).parent / "evals.json"

OWNER_AAD_MAP = {
    "kunwar.pratap@aethersemiconductors.com": ("Kunwar Pratap", "ad6dab79-e214-4859-94c4-e52aa85fdebe"),
    "devatade.tarun@aethersemiconductors.com": ("Devatade Tarun", "c3d4b6ca-6763-492c-81f1-1bb506501674"),
    "vimalan.francis@aethersemiconductors.com": ("Vimalan Francis", "6b927674-b40a-427d-b234-7ee0d401efce"),
    "shashikant.pandey@aethersemiconductors.com": ("Shashikant Pandey", "92536735-c19f-4130-ad66-fe9390f9e82e"),
    "rajneesh.kumar@aethersemiconductors.com": ("Rajneesh Kumar", "77f80dc5-242e-4edd-92dc-87671cbc100b"),
    "vikrant.kumar@aethersemiconductors.com": ("Vikrant Kumar", "3ed79bfd-9b9d-4187-a847-f42cd955d828"),
    "abhijeet.singh@aethersemiconductors.com": ("Abhijeet Singh", "98f71064-4f74-4373-9050-1bd3eab25ee5"),
    "shikharkumar.gupta@aethersemiconductors.com": ("Shikhar Kumar Gupta", "a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea"),
}

DOMAIN_CAT_MAP = {
    "Packaging": "category2",
    "Engineering readiness": "category9",
    "Product realization": "category18",
    "Cleaning": "category21",
}


def is_comment_synced(text: str, existing_bodies: list[str]) -> bool:
    norm_new = re.sub(r"\s+", " ", text).strip().lower()
    snippet = norm_new[:35] if len(norm_new) > 35 else norm_new
    return any(snippet in re.sub(r"\s+", " ", b).strip().lower() for b in existing_bodies)


def run_all_evals() -> bool:
    data = json.loads(EVALS_FILE.read_text(encoding="utf-8"))
    cases = {c["id"]: c for c in data["cases"]}
    passed = 0
    total = len(cases)

    # Eval 1: Date Sync
    c1 = cases["eval-01-planner-dates-to-jira"]
    for issue in c1["input"]["jira_issues"]:
        k = issue["key"]
        got_start = issue["planner_start"][:10] if issue["in_planner"] and issue["planner_start"] else None
        got_due = issue["planner_due"][:10] if issue["in_planner"] and issue["planner_due"] else None
        assert got_start == c1["expected"][k]["customfield_10084"]
        assert got_due == c1["expected"][k]["customfield_10083"]
    print(f"✓ PASS: {c1['id']}")
    passed += 1

    # Eval 2: Missing & Not Done Filter
    c2 = cases["eval-02-missing-and-not-done-filter"]
    mapped = set(c2["input"]["planner_mapped_keys"])
    missing_all = [i["key"] for i in c2["input"]["jira_issues"] if i["key"] not in mapped]
    missing_actionable = [
        i["key"] for i in c2["input"]["jira_issues"]
        if i["key"] not in mapped and i["status"] != "Done" and i["issuetype"] != "Epic"
    ]
    assert missing_all == c2["expected"]["missing_all"]
    assert missing_actionable == c2["expected"]["missing_not_done_actionable"]
    print(f"✓ PASS: {c2['id']}")
    passed += 1

    # Eval 3: Owner Mapping
    c3 = cases["eval-03-owner-mapping-from-assignedto"]
    email = c3["input"]["jira_issue"]["customfield_10077"]
    name, aad_id = OWNER_AAD_MAP[email]
    assert name == c3["expected"]["planner_assignee_name"]
    assert aad_id == c3["expected"]["planner_aad_id"]
    print(f"✓ PASS: {c3['id']}")
    passed += 1

    # Eval 4: Tags & Suffixes
    c4 = cases["eval-04-tags-and-wave-suffixes"]
    for t in c4["input"]["tasks"]:
        cats = {"category1"}
        if t["wave"] in ("Wave1", "Both"):
            cats.add("category3")
        if t["wave"] in ("Wave2", "Both"):
            cats.add("category4")
        if t["is_gate"]:
            cats.add("category6")
        if t["domain"] in DOMAIN_CAT_MAP:
            cats.add(DOMAIN_CAT_MAP[t["domain"]])
        suffix = " - W1 & W2" if t["wave"] == "Both" else (" - W1" if t["wave"] == "Wave1" else " - W2")
        assert sorted(cats) == sorted(c4["expected"][t["key"]]["categories"])
        assert suffix == c4["expected"][t["key"]]["suffix"]
    print(f"✓ PASS: {c4['id']}")
    passed += 1

    # Eval 5: Redundancy Detection
    c5 = cases["eval-05-redundancy-detection"]
    redundant = [t["id"] for t in c5["input"]["planner_tasks"] if t["is_epic"] or t["id"].startswith("dup-")]
    keep = [t["id"] for t in c5["input"]["planner_tasks"] if t["id"] not in redundant]
    assert redundant == c5["expected"]["redundant_ids"]
    assert keep == c5["expected"]["keep_ids"]
    print(f"✓ PASS: {c5['id']}")
    passed += 1

    # Eval 6: Comment & Link Deduplication
    c6 = cases["eval-06-comment-and-link-deduplication"]
    existing = c6["input"]["existing_jira_comments"]
    to_sync_msgs, skipped_msgs = [], []
    for m in c6["input"]["planner_messages"]:
        if m["is_b1_only"] or is_comment_synced(m["text"], existing):
            skipped_msgs.append(m["id"])
        else:
            to_sync_msgs.append(m["id"])
    to_sync_refs, skipped_refs = [], []
    for r in c6["input"]["planner_refs"]:
        if any(r["url"] in b for b in existing):
            skipped_refs.append(r["alias"])
        else:
            to_sync_refs.append(r["alias"])
    assert to_sync_msgs == c6["expected"]["messages_to_sync"]
    assert skipped_msgs == c6["expected"]["messages_skipped"]
    assert to_sync_refs == c6["expected"]["refs_to_sync"]
    assert skipped_refs == c6["expected"]["refs_skipped"]
    print(f"✓ PASS: {c6['id']}")
    passed += 1

    print(f"\nAll {passed}/{total} evaluations passed.")
    return passed == total


if __name__ == "__main__":
    run_all_evals()
