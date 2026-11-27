import os
import httpx
import json

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "YOUR_JIRA_API_TOKEN")
)

# Fetch all issues in B2S
res = httpx.post(
    f"{JIRA_URL}/rest/api/3/search/jql",
    auth=JIRA_AUTH,
    json={
        "jql": "project = B2S ORDER BY key ASC",
        "maxResults": 100,
        "fields": ["summary", "status", "duedate", "customfield_10015", "issuelinks"]
    }
)

issues = {i["key"]: i for i in res.json().get("issues", [])}
print(f"Total issues fetched in B2S: {len(issues)}")

# Collect all unique blocking links
links = []
seen = set()
for key, iss in issues.items():
    f = iss["fields"]
    for l in f.get("issuelinks", []):
        if "outwardIssue" in l and l.get("type", {}).get("outward") == "blocks":
            src = key
            tgt = l["outwardIssue"]["key"]
            if (src, tgt) not in seen:
                seen.add((src, tgt))
                links.append((src, tgt))
        elif "inwardIssue" in l and l.get("type", {}).get("inward") == "is blocked by":
            src = l["inwardIssue"]["key"]
            tgt = key
            if (src, tgt) not in seen:
                seen.add((src, tgt))
                links.append((src, tgt))

print(f"Total active blocking links: {len(links)}")

conflicts = []
clean = []

for src, tgt in sorted(links):
    src_f = issues.get(src, {}).get("fields", {})
    tgt_f = issues.get(tgt, {}).get("fields", {})
    
    src_due = src_f.get("duedate")
    src_start = src_f.get("customfield_10015")
    tgt_due = tgt_f.get("duedate")
    tgt_start = tgt_f.get("customfield_10015")
    
    eff_src_end = src_due if src_due else src_start
    eff_tgt_start = tgt_start if tgt_start else tgt_due
    
    conflict_reasons = []
    if eff_src_end and eff_tgt_start and eff_src_end > eff_tgt_start:
        conflict_reasons.append(f"Source end ({eff_src_end}) > Target start ({eff_tgt_start})")
    if src_due and tgt_due and src_due > tgt_due:
        conflict_reasons.append(f"Source due ({src_due}) > Target due ({tgt_due})")
        
    entry = {
        "src": src,
        "src_summary": src_f.get("summary"),
        "src_dates": f"{src_start} -> {src_due}",
        "src_status": src_f.get("status", {}).get("name"),
        "tgt": tgt,
        "tgt_summary": tgt_f.get("summary"),
        "tgt_dates": f"{tgt_start} -> {tgt_due}",
        "tgt_status": tgt_f.get("status", {}).get("name"),
        "reasons": conflict_reasons
    }
    
    if conflict_reasons:
        conflicts.append(entry)
    else:
        clean.append(entry)

print(f"\n==========================================")
print(f"RESULT: {len(clean)} Clean Links, {len(conflicts)} Red/Conflicting Links")
print(f"==========================================")

if conflicts:
    print("\nCONFLICTS REMAINING:")
    for c in conflicts:
        print(f"  [RED] {c['src']} ({c['src_dates']}) --BLOCKS--> {c['tgt']} ({c['tgt_dates']})")
        print(f"        Reasons: {'; '.join(c['reasons'])}")
else:
    print("\n🎉 ALL 100% OF DEPENDENCY LINKS ARE CLEAN AND CONFLICT-FREE! NO RED LINKS REMAIN!")

print(f"\nBreakdown of Clean Links ({len(clean)} total):")
for cl in clean:
    print(f"  [OK] {cl['src']} ({cl['src_dates']}) --BLOCKS--> {cl['tgt']} ({cl['tgt_dates']}) | {cl['src_summary'][:35]} -> {cl['tgt_summary'][:35]}")
