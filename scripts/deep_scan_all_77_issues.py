import httpx
import json

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    "ATATT3xFfGF0FPbQgGR8Bo42RsQ5AEyDGmRZFz3mxr0QDwNUi6oXv4oXdDtbK3RjElQps_tRA5IXFJcDslNFDW6xacyaQg2Hh5XYJPzqI4G1tWjFd9cSSwF9UzVXz-TjJOcEGA1ciE5Bobenb1gTCi-G6gy99TTGkB31nLaX6NIut5xdjuuYoKY=7D56521D"
)

# 1. Fetch all 77 issues
res = httpx.post(
    f"{JIRA_URL}/rest/api/3/search/jql",
    auth=JIRA_AUTH,
    json={
        "jql": "project = B2S ORDER BY key ASC",
        "maxResults": 100,
        "fields": [
            "summary",
            "status",
            "duedate",
            "customfield_10015", # Start date
            "issuelinks",
            "parent",
            "issuetype"
        ]
    }
)

issues = {i["key"]: i for i in res.json().get("issues", [])}
print(f"Total issues fetched: {len(issues)}")

# Check for single-task date anomalies (Start > Due)
internal_date_conflicts = []
for k, iss in issues.items():
    f = iss["fields"]
    s = f.get("customfield_10015")
    d = f.get("duedate")
    if s and d and s > d:
        internal_date_conflicts.append((k, f.get("summary"), s, d))

print(f"\nInternal Task Inverted Dates (Start > Due): {len(internal_date_conflicts)}")
for c in internal_date_conflicts:
    print(f"  [ANOMALY] {c[0]}: Start {c[2]} > Due {c[3]} | {c[1]}")

# 2. Extract every single link of all types
all_links = []
seen = set()

for key, iss in issues.items():
    f = iss["fields"]
    for l in f.get("issuelinks", []):
        ltype = l.get("type", {})
        lid = l.get("id")
        
        # Outward link
        if "outwardIssue" in l:
            tgt = l["outwardIssue"]["key"]
            name = ltype.get("name")
            desc = ltype.get("outward")
            pair = (key, tgt, desc)
            if pair not in seen:
                seen.add(pair)
                all_links.append({
                    "id": lid,
                    "src": key,
                    "tgt": tgt,
                    "type_name": name,
                    "rel": desc,
                    "src_summary": f.get("summary"),
                    "tgt_summary": l["outwardIssue"]["fields"].get("summary")
                })
                
        # Inward link
        if "inwardIssue" in l:
            src = l["inwardIssue"]["key"]
            tgt = key
            name = ltype.get("name")
            desc = ltype.get("inward")
            pair = (src, tgt, desc)
            if pair not in seen:
                seen.add(pair)
                all_links.append({
                    "id": lid,
                    "src": src,
                    "tgt": tgt,
                    "type_name": name,
                    "rel": desc,
                    "src_summary": l["inwardIssue"]["fields"].get("summary"),
                    "tgt_summary": f.get("summary")
                })

print(f"\nTotal dependency links in project (all types): {len(all_links)}")

conflicts = []
clean = []

for l in sorted(all_links, key=lambda x: (x["src"], x["tgt"])):
    src_f = issues.get(l["src"], {}).get("fields", {})
    tgt_f = issues.get(l["tgt"], {}).get("fields", {})
    
    src_due = src_f.get("duedate")
    src_start = src_f.get("customfield_10015")
    src_status = src_f.get("status", {}).get("name")
    
    tgt_due = tgt_f.get("duedate")
    tgt_start = tgt_f.get("customfield_10015")
    tgt_status = tgt_f.get("status", {}).get("name")
    
    eff_src_end = src_due if src_due else src_start
    eff_tgt_start = tgt_start if tgt_start else tgt_due
    
    reasons = []
    # If it is a blocking link (Blocks / is blocked by):
    if "block" in l["rel"].lower() or "block" in l["type_name"].lower():
        if eff_src_end and eff_tgt_start and eff_src_end > eff_tgt_start:
            reasons.append(f"Predecessor ends {eff_src_end} AFTER successor starts {eff_tgt_start}")
        if src_due and tgt_due and src_due > tgt_due:
            reasons.append(f"Predecessor due {src_due} AFTER successor due {tgt_due}")
            
    entry = {
        "id": l["id"],
        "src": l["src"],
        "src_dates": f"{src_start} -> {src_due}",
        "src_status": src_status,
        "src_summary": l["src_summary"],
        "rel": l["rel"],
        "tgt": l["tgt"],
        "tgt_dates": f"{tgt_start} -> {tgt_due}",
        "tgt_status": tgt_status,
        "tgt_summary": l["tgt_summary"],
        "reasons": reasons
    }
    
    if reasons:
        conflicts.append(entry)
    else:
        clean.append(entry)

print(f"\n==========================================")
print(f"RED CONFLICT LINKS FOUND: {len(conflicts)}")
print(f"CLEAN LINKS: {len(clean)}")
print(f"==========================================")

if conflicts:
    for c in conflicts:
        print(f"\n[RED LINK #{c['id']}] {c['src']} ({c['src_dates']}) --{c['rel']}--> {c['tgt']} ({c['tgt_dates']})")
        print(f"  Src Summary: {c['src_summary']}")
        print(f"  Tgt Summary: {c['tgt_summary']}")
        for r in c['reasons']:
            print(f"  * Conflict: {r}")
else:
    print("\n✓ ZERO RED LINKS EXIST IN PROJECT B2S!")

with open(r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\deep_scan_results.json", "w", encoding="utf-8") as f:
    json.dump({"conflicts": conflicts, "clean_count": len(clean), "anomalies": internal_date_conflicts}, f, indent=2)
