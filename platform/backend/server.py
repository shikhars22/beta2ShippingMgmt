"""FastAPI backend for the Aether Project Command & Sync Platform.
Provides cached project snapshots (0 LLM tokens), Red/Green/Blue Gantt & dependency analysis,
dry-run sync diffs, Jira <-> Teams Planner sync execution, and .docx / Markdown report generation.
"""
import html
import io
import json
import os
import re
import subprocess
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx  # type: ignore[import-not-found]
from fastapi import FastAPI, HTTPException  # type: ignore[import-not-found]
from fastapi.middleware.cors import CORSMiddleware  # type: ignore[import-not-found]
from fastapi.responses import StreamingResponse  # type: ignore[import-not-found]
from pydantic import BaseModel  # type: ignore[import-not-found]

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
CONFIG_FILE = BASE_DIR / "config" / "projects_registry.json"
CACHE_DIR = BASE_DIR / "cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

PLANNER_MCP_DIR = Path(r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
MCP_CONFIG_FILE = Path(r"C:\Users\ShikharKumarGupta\.gemini\config\mcp_config.json")

app = FastAPI(title="Aether Project Command & Sync Platform", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProjectCreateRequest(BaseModel):
    id: str
    name: str
    code: str
    description: str = ""
    jira_url: str = "https://aether-semiconductors.atlassian.net"
    jira_username: str = "shikharkumar.gupta@aethersemiconductors.com"
    jira_project_key: str
    planner_plan_id: str = ""
    m365_group_id: str = ""


class ReportRequest(BaseModel):
    audience: str = "owner"  # "owner" or "standup"
    format: str = "markdown"  # "markdown" or "docx"


class UnifiedSyncRequest(BaseModel):
    direction: str = "planner-to-jira"  # "planner-to-jira" | "jira-to-planner" | "both"
    properties: list[str] = ["name", "start_date", "due_date", "comments", "assigned_to"]
    planner_to_jira_date_target: str = "planner"  # "jira" | "planner" (custom fields)
    jira_to_planner_date_source: str = "jira"  # "jira" | "planner" | "both"


class CreateJiraFromPlannerRequest(BaseModel):
    planner_task_ids: list[str]


class CreatePlannerFromJiraRequest(BaseModel):
    jira_keys: list[str]


def load_registry() -> dict[str, Any]:
    return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))


def save_registry(data: dict[str, Any]) -> None:
    CONFIG_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def get_project_config(project_id: str) -> dict[str, Any]:
    reg = load_registry()
    for p in reg.get("projects", []):
        if p["id"] == project_id:
            return p
    raise HTTPException(status_code=404, detail=f"Project '{project_id}' not found")


def get_jira_token() -> str:
    token = os.environ.get("JIRA_API_TOKEN", "")
    if token:
        return token
    if MCP_CONFIG_FILE.exists():
        try:
            cfg = json.loads(MCP_CONFIG_FILE.read_text(encoding="utf-8"))
            return cfg.get("mcpServers", {}).get("jira", {}).get("env", {}).get("JIRA_API_TOKEN", "")
        except Exception:
            pass
    return ""


def get_planner_token() -> str | None:
    if str(PLANNER_MCP_DIR) not in sys.path:
        sys.path.insert(0, str(PLANNER_MCP_DIR))
    try:
        from auth import check_status  # type: ignore[import-not-found]
        st = check_status()
        if st.get("authenticated"):
            return st.get("token")
    except Exception:
        pass
    return None


def get_cache_path(project_id: str) -> Path:
    return CACHE_DIR / f"{project_id}_snapshot.json"


def classify_task_rgb(issue: dict[str, Any], has_red_link: bool, today_iso: str) -> str:
    """Classify task into Red, Green, or Blue for executive & standup views."""
    status = issue.get("status", "")
    start = issue.get("start_date")
    due = issue.get("due_date")

    # Red: Dependency conflict, inverted dates, or overdue unfinished task
    if has_red_link:
        return "red"
    if start and due and start > due:
        return "red"
    if due and status != "Done" and due < today_iso:
        return "red"

    # Blue: Completed or future-scheduled (not yet In Progress), regardless of Wave
    if status == "Done":
        return "blue"
    if start and start > today_iso and status != "In Progress":
        return "blue"

    # Green: Active / In Progress or Start <= Today
    return "green"


def _adf_to_text(node: Any) -> str:
    """Recursively extract plain text (and link URLs) from Jira ADF or string comment bodies."""
    if not node:
        return ""
    if isinstance(node, str):
        return node.strip()
    if isinstance(node, list):
        return " ".join(_adf_to_text(item) for item in node).strip()
    if isinstance(node, dict):
        ntype = node.get("type", "")
        if ntype == "text":
            txt = node.get("text", "")
            for mark in node.get("marks", []):
                if mark.get("type") == "link":
                    href = (mark.get("attrs") or {}).get("href", "")
                    if href and href not in txt:
                        txt = f"{txt} ({href})"
            return txt
        if ntype == "hardBreak":
            return "\n"
        content = node.get("content", [])
        sep = "\n" if ntype in ("paragraph", "heading", "listItem", "bulletList", "orderedList", "doc") else ""
        parts = [_adf_to_text(c) for c in content]
        return sep.join(p for p in parts if p).strip()
    return ""


def _html_to_clean_text(html_str: str) -> str:
    """Convert Planner HTML comment into clean text preserving link URLs."""
    if not html_str:
        return ""
    def repl_link(m: re.Match) -> str:
        href = html.unescape(m.group(1).strip())
        text = html.unescape(re.sub(r"<[^>]+>", "", m.group(2)).strip()) or href
        return f"[{text}]({href})"
    s = re.sub(r'<a\s+[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', repl_link, html_str, flags=re.IGNORECASE | re.DOTALL)
    s = re.sub(r'<span[^>]*itemtype="https://schema\.skype\.com/Mention/Person"[^>]*>.*?</span>', "", s, flags=re.IGNORECASE | re.DOTALL)
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.IGNORECASE)
    s = re.sub(r"</?(?:div|p|span)[^>]*>", "\n", s, flags=re.IGNORECASE)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    s = re.sub(r"[ \t]+", " ", s)
    lines = [line.strip() for line in s.splitlines()]
    return "\n".join(line for line in lines if line).strip()


def get_raw_cache_path(project_id: str) -> Path:
    return CACHE_DIR / f"{project_id}_raw.json"


def build_snapshot_from_live(project: dict[str, Any], force_full: bool = False) -> dict[str, Any]:
    jira_token = get_jira_token()
    if not jira_token:
        raise HTTPException(status_code=400, detail="JIRA_API_TOKEN not configured")

    jira_url = project["jira_url"]
    jira_auth = (project["jira_username"], jira_token)
    cf = project["custom_fields"]
    today_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    raw_cache_path = get_raw_cache_path(project["id"])
    cached_raw: dict[str, Any] = {}
    last_sync_jql = None
    if not force_full and raw_cache_path.exists():
        try:
            rc = json.loads(raw_cache_path.read_text(encoding="utf-8"))
            cached_raw = rc.get("issues", {})
            last_sync_jql = rc.get("last_sync_jql")
        except Exception:
            cached_raw = {}

    jql_query = f"project = {project['jira_project_key']} ORDER BY key ASC"
    if last_sync_jql and cached_raw and not force_full:
        jql_query = f'project = {project["jira_project_key"]} AND updated >= "{last_sync_jql}" ORDER BY updated DESC'

    limits = httpx.Limits(max_keepalive_connections=0)
    fetched_issues: list[dict[str, Any]] = []
    with httpx.Client(base_url=jira_url, auth=jira_auth, timeout=30.0, limits=limits) as jclient:
        next_token = None
        while True:
            payload: dict[str, Any] = {
                "jql": jql_query,
                "maxResults": 100,
                "fields": [
                    "summary",
                    "status",
                    "priority",
                    "customfield_10021",
                    "duedate",
                    cf["start_date"],
                    cf["assigned_to"],
                    cf["planner_start"],
                    cf["planner_due"],
                    "issuelinks",
                    "parent",
                    "issuetype",
                    "labels",
                    "assignee",
                    "comment",
                ],
            }
            if next_token:
                payload["nextPageToken"] = next_token
            res = jclient.post("/rest/api/3/search/jql", json=payload)
            if res.status_code != 200:
                raise HTTPException(status_code=502, detail=f"Jira API error: {res.text[:300]}")
            data = res.json()
            fetched_issues.extend(data.get("issues", []))
            next_token = data.get("nextPageToken")
            if not next_token:
                break

    for item in fetched_issues:
        cached_raw[item["key"]] = item

    new_sync_jql = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
    raw_cache_path.write_text(
        json.dumps({"last_sync_jql": new_sync_jql, "delta_fetched": len(fetched_issues), "issues": cached_raw}),
        encoding="utf-8",
    )
    raw_issues = list(cached_raw.values())

    # Fetch Planner tasks if plan configured
    planner_tasks: list[dict[str, Any]] = []
    planner_token = get_planner_token()
    if planner_token and project.get("planner_plan_id"):
        p_headers = {"Authorization": f"Bearer {planner_token}"}
        with httpx.Client(timeout=30.0, limits=limits) as pclient:
            rp = pclient.get(
                f"https://graph.microsoft.com/v1.0/planner/plans/{project['planner_plan_id']}/tasks",
                headers=p_headers,
            )
            if rp.status_code == 200:
                planner_tasks = [
                    t for t in rp.json().get("value", [])
                    if not (t.get("appliedCategories", {}).get("category13") and not t.get("appliedCategories", {}).get("category1"))
                ]

    # Build owner lookup
    owners_by_email = {o["email"].lower(): o for o in project.get("owners", [])}
    owners_by_aad = {o["aad_id"]: o for o in project.get("owners", [])}

    # Parse issues
    issues_map: dict[str, dict[str, Any]] = {}
    for raw in raw_issues:
        key = raw["key"]
        f = raw["fields"]
        assigned_to_val = f.get(cf["assigned_to"])
        owner_email = ""
        if isinstance(assigned_to_val, dict):
            owner_email = assigned_to_val.get("value", "")
        elif isinstance(assigned_to_val, str):
            owner_email = assigned_to_val

        owner_obj = owners_by_email.get(owner_email.lower())
        owner_name = owner_obj["name"] if owner_obj else (owner_email or (f.get("assignee") or {}).get("displayName", "Unassigned"))

        labels = f.get("labels", []) or []
        wave = "Shared" if ("Wave1" in labels and "Wave2" in labels) else ("Wave 1" if "Wave1" in labels else ("Wave 2" if "Wave2" in labels else "General"))

        comments_list = (f.get("comment") or {}).get("comments", [])
        comment_texts = [t for t in (_adf_to_text(c.get("body")) for c in comments_list) if t]
        flagged_val = f.get("customfield_10021")
        is_flagged = bool(flagged_val) if isinstance(flagged_val, list) else bool(flagged_val)
        issues_map[key] = {
            "key": key,
            "summary": f.get("summary", ""),
            "status": (f.get("status") or {}).get("name", "To Do"),
            "priority": (f.get("priority") or {}).get("name", "Medium"),
            "flagged": is_flagged,
            "issuetype": (f.get("issuetype") or {}).get("name", "Task"),
            "parent_key": (f.get("parent") or {}).get("key"),
            "start_date": f.get(cf["start_date"]),
            "due_date": f.get("duedate"),
            "planner_start": f.get(cf["planner_start"]),
            "planner_due": f.get(cf["planner_due"]),
            "owner_name": owner_name,
            "owner_email": owner_email,
            "labels": labels,
            "wave": wave,
            "is_gate": "Gate" in labels or "[GATE" in f.get("summary", "").upper() or "[SHIPPING GATE" in f.get("summary", "").upper(),
            "comments_count": len(comments_list),
            "comments": comment_texts,
            "issuelinks": f.get("issuelinks", []),
        }

    # Check dependency conflicts (Red links)
    red_links: list[dict[str, Any]] = []
    red_keys: set[str] = set()
    total_links = 0
    seen_links: set[tuple[str, str, str]] = set()

    for key, iss in issues_map.items():
        for link in iss.get("issuelinks", []):
            ltype = (link.get("type") or {}).get("name", "")
            out_iss = link.get("outwardIssue")
            in_iss = link.get("inwardIssue")
            if out_iss:
                target_k = out_iss["key"]
                sig = (key, target_k, ltype)
                if sig not in seen_links and target_k in issues_map:
                    seen_links.add(sig)
                    total_links += 1
                    pred_due = iss.get("due_date")
                    succ_start = issues_map[target_k].get("start_date")
                    if pred_due and succ_start and pred_due > succ_start:
                        red_links.append({
                            "from": key,
                            "to": target_k,
                            "type": ltype,
                            "pred_due": pred_due,
                            "succ_start": succ_start,
                        })
                        red_keys.add(key)
                        red_keys.add(target_k)
            elif in_iss:
                src_k = in_iss["key"]
                sig = (src_k, key, ltype)
                if sig not in seen_links and src_k in issues_map:
                    seen_links.add(sig)
                    total_links += 1
                    pred_due = issues_map[src_k].get("due_date")
                    succ_start = iss.get("start_date")
                    if pred_due and succ_start and pred_due > succ_start:
                        red_links.append({
                            "from": src_k,
                            "to": key,
                            "type": ltype,
                            "pred_due": pred_due,
                            "succ_start": succ_start,
                        })
                        red_keys.add(src_k)
                        red_keys.add(key)

    # Build inward predecessor map for Gate Progress Rollup
    inward_preds: dict[str, set[str]] = {k: set() for k in issues_map}
    for key, iss in issues_map.items():
        for link in iss.get("issuelinks", []):
            out_iss = link.get("outwardIssue")
            in_iss = link.get("inwardIssue")
            if out_iss and out_iss["key"] in issues_map:
                inward_preds[out_iss["key"]].add(key)
            if in_iss and in_iss["key"] in issues_map:
                inward_preds[key].add(in_iss["key"])

    # Load explicit Jira <-> Planner mappings (standalone tasks & gate checklist items)
    jp_map_file = BASE_DIR / "config" / "jira_planner_map.json"
    jp_map: dict[str, Any] = {}
    if jp_map_file.exists():
        try:
            jp_map = json.loads(jp_map_file.read_text(encoding="utf-8"))
        except Exception:
            jp_map = {}

    chk_map_file = BASE_DIR / "config" / "planner_checklist_map.json"
    chk_keys: set[str] = set()
    if chk_map_file.exists():
        try:
            chk_keys = set(json.loads(chk_map_file.read_text(encoding="utf-8")).keys())
        except Exception:
            chk_keys = set()

    planner_by_lower = {
        (pt.get("title") or "").strip().lower(): pt["id"]
        for pt in planner_tasks
        if pt.get("id") and pt.get("title")
    }

    # Finalize RGB classification & clean raw issuelinks
    issues_list: list[dict[str, Any]] = []
    rgb_counts = {"red": 0, "green": 0, "blue": 0}
    status_counts = {"Done": 0, "In Progress": 0, "To Do": 0}
    core_issue_count = 0

    for key, iss in issues_map.items():
        iss.pop("issuelinks", None)
        rgb = classify_task_rgb(iss, key in red_keys, today_iso)
        iss["rgb"] = rgb
        iss["is_planner_checklist"] = key in chk_keys
        mapped_pid = (jp_map.get(key) or {}).get("planner_id")
        if not mapped_pid:
            mapped_pid = planner_by_lower.get((iss.get("summary") or "").strip().lower())
        iss["planner_task_id"] = mapped_pid
        if iss["issuetype"] not in ("Epic", "Sub-task"):
            core_issue_count += 1
            rgb_counts[rgb] += 1
            st = iss["status"]
            if st in status_counts:
                status_counts[st] += 1
            else:
                status_counts[st] = status_counts.get(st, 0) + 1
        issues_list.append(iss)

    GATE_CODES = {
        "B2S-69": "1A", "B2S-40": "1B",
        "B2S-70": "2A", "B2S-77": "2B",
        "B2S-71": "3",
        "B2S-72": "4A", "B2S-135": "4B",
        "B2S-73": "5A", "B2S-79": "5B",
        "B2S-74": "6A", "B2S-81": "6B",
        "B2S-75": "SG1", "B2S-82": "SG2",
    }

    # Gates summary with individual feeder + checklist progress rollup
    gates_out = []
    for g in project.get("gates", []):
        gkey = g["key"]
        g_iss = issues_map.get(gkey, {})
        g_parent = g_iss.get("parent_key")
        g_wave = g["wave"]

        feeders = {pk for pk in inward_preds.get(gkey, set()) if not issues_map[pk].get("is_gate") and issues_map[pk].get("issuetype") not in ("Epic", "Sub-task")}
        if g_parent:
            for k_cand, cand in issues_map.items():
                if k_cand == gkey or cand.get("is_gate") or cand.get("issuetype") in ("Epic", "Sub-task"):
                    continue
                if cand.get("parent_key") == g_parent:
                    if g_wave == "Shared" or cand.get("wave") in (g_wave, "General", "Shared"):
                        feeders.add(k_cand)

        subtasks_for_gate = [c for c in issues_map.values() if c.get("issuetype") == "Sub-task" and c.get("parent_key") == gkey]
        chk_total = len(subtasks_for_gate)
        chk_done = sum(1 for c in subtasks_for_gate if c["status"] == "Done")

        total_f = len(feeders)
        done_f = sum(1 for fk in feeders if issues_map[fk]["status"] == "Done")
        in_prog_f = sum(1 for fk in feeders if issues_map[fk]["status"] == "In Progress")
        pct = 100 if g_iss.get("status") == "Done" else (round((done_f / total_f) * 100) if total_f else 0)

        gates_out.append({
            "gate_code": GATE_CODES.get(gkey, gkey),
            "stage": g["stage"],
            "wave": g["wave"],
            "key": gkey,
            "summary": g_iss.get("summary", g["stage"]),
            "target_date": g_iss.get("due_date"),
            "status": g_iss.get("status", "To Do"),
            "rgb": g_iss.get("rgb", "green"),
            "owner": g_iss.get("owner_name", "Unassigned"),
            "progress_pct": pct,
            "total_feeders": total_f,
            "done_feeders": done_f,
            "in_progress_feeders": in_prog_f,
            "checklist_total": chk_total,
            "checklist_done": chk_done,
            "feeder_keys": sorted(list(feeders)),
        })

    # Ownership stats
    owner_stats: dict[str, dict[str, Any]] = {}
    for o in project.get("owners", []):
        owner_stats[o["name"]] = {
            "name": o["name"],
            "email": o["email"],
            "aad_id": o["aad_id"],
            "role": o["role"],
            "total": 0,
            "done": 0,
            "overdue": 0,
            "wave1": 0,
            "wave2": 0,
        }
    for iss in issues_list:
        if iss["issuetype"] == "Sub-task":
            continue
        oname = iss["owner_name"]
        if oname not in owner_stats:
            owner_stats[oname] = {
                "name": oname,
                "email": iss.get("owner_email", ""),
                "aad_id": "",
                "role": "Team Member",
                "total": 0,
                "done": 0,
                "overdue": 0,
                "wave1": 0,
                "wave2": 0,
            }
        st_row = owner_stats[oname]
        st_row["total"] += 1
        if iss["status"] == "Done":
            st_row["done"] += 1
        elif iss.get("due_date") and iss["due_date"] < today_iso:
            st_row["overdue"] += 1
        if iss["wave"] == "Wave 1":
            st_row["wave1"] += 1
        elif iss["wave"] == "Wave 2":
            st_row["wave2"] += 1

    # Fetch Planner task messages & file references concurrently for mapped tasks
    planner_msgs_map: dict[str, list[str]] = {}
    planner_refs_map: dict[str, list[dict[str, str]]] = {}
    mapped_pids = {iss["planner_task_id"] for iss in issues_list if iss.get("planner_task_id")}
    if planner_token and mapped_pids:
        p_hdrs = {"Authorization": f"Bearer {planner_token}"}
        def _fetch_pt_extras(pid: str) -> tuple[str, list[str], list[dict[str, str]]]:
            msgs_out: list[str] = []
            refs_out: list[dict[str, str]] = []
            try:
                with httpx.Client(timeout=15.0) as c:
                    mr = c.get(f"https://graph.microsoft.com/beta/planner/tasks/{pid}/messages", headers=p_hdrs)
                    if mr.status_code == 200:
                        for m in mr.json().get("value", []):
                            ct = _html_to_clean_text(m.get("content", ""))
                            if ct:
                                msgs_out.append(ct)
                    dr = c.get(f"https://graph.microsoft.com/v1.0/planner/tasks/{pid}/details", headers=p_hdrs)
                    if dr.status_code == 200:
                        for u_enc, robj in (dr.json().get("references") or {}).items():
                            refs_out.append({
                                "url": urllib.parse.unquote(u_enc),
                                "alias": (robj or {}).get("alias") or "Document",
                            })
            except Exception:
                pass
            return pid, msgs_out, refs_out

        with ThreadPoolExecutor(max_workers=10) as pool:
            for pid, msgs_out, refs_out in pool.map(_fetch_pt_extras, mapped_pids):
                planner_msgs_map[pid] = msgs_out
                planner_refs_map[pid] = refs_out

    # Detect duplicates in Teams Planner and Jira after every build/sync
    pt_groups: dict[str, list[dict[str, Any]]] = {}
    for pt in planner_tasks:
        norm = (pt.get("title") or "").strip().lower()
        if norm:
            pt_groups.setdefault(norm, []).append({
                "id": pt["id"],
                "title": pt.get("title", ""),
                "start": (pt.get("startDateTime") or "")[:10] or None,
                "due": (pt.get("dueDateTime") or "")[:10] or None,
                "percentComplete": pt.get("percentComplete", 0),
                "assignees": [owners_by_aad.get(uid, {}).get("name", uid) for uid in (pt.get("assignments") or {}).keys()],
            })
    planner_dups = [
        {"title": items[0]["title"], "count": len(items), "items": items}
        for items in pt_groups.values()
        if len(items) > 1
    ]
    planner_dups.sort(key=lambda d: d["title"].lower())

    j_groups: dict[str, list[dict[str, Any]]] = {}
    for iss in issues_list:
        norm = (iss.get("summary") or "").strip().lower()
        if norm:
            j_groups.setdefault(norm, []).append({
                "key": iss["key"],
                "summary": iss["summary"],
                "status": iss["status"],
                "issuetype": iss["issuetype"],
                "owner_name": iss["owner_name"],
            })
    jira_dups = [
        {"summary": items[0]["summary"], "count": len(items), "items": items}
        for items in j_groups.values()
        if len(items) > 1
    ]
    jira_dups.sort(key=lambda d: d["summary"].lower())

    phases_file = BASE_DIR / "config" / "project_phases.json"
    project_phases = []
    if phases_file.exists():
        try:
            project_phases = json.loads(phases_file.read_text(encoding="utf-8")).get("phases", [])
        except Exception:
            project_phases = []

    snapshot = {
        "project_id": project["id"],
        "project_name": project["name"],
        "project_code": project["code"],
        "synced_at": datetime.now(timezone.utc).isoformat(),
        "wave_targets": project.get("wave_targets", {}),
        "project_phases": project_phases,
        "metrics": {
            "total_issues": core_issue_count,
            "planner_tasks_count": len(planner_tasks),
            "total_links": total_links,
            "red_links_count": len(red_links),
            "rgb_counts": rgb_counts,
            "status_counts": status_counts,
        },
        "red_links": red_links,
        "gates": gates_out,
        "issues": issues_list,
        "planner_tasks": [
            {
                "id": pt["id"],
                "title": pt.get("title", ""),
                "start": (pt.get("startDateTime") or "")[:10] or None,
                "due": (pt.get("dueDateTime") or "")[:10] or None,
                "percentComplete": pt.get("percentComplete", 0),
                "assignees": [owners_by_aad.get(uid, {}).get("name", uid) for uid in (pt.get("assignments") or {}).keys()],
                "appliedCategories": [k for k, v in (pt.get("appliedCategories") or {}).items() if v],
                "messages": planner_msgs_map.get(pt["id"], []),
                "references": planner_refs_map.get(pt["id"], []),
            }
            for pt in planner_tasks
        ],
        "owners": list(owner_stats.values()),
        "duplicates": {
            "planner": planner_dups,
            "jira": jira_dups,
        },
    }
    get_cache_path(project["id"]).write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
    return snapshot


@app.get("/api/projects")
def list_projects():
    reg = load_registry()
    out = []
    for p in reg.get("projects", []):
        cp = get_cache_path(p["id"])
        synced_at = None
        if cp.exists():
            try:
                synced_at = json.loads(cp.read_text(encoding="utf-8")).get("synced_at")
            except Exception:
                pass
        out.append({
            "id": p["id"],
            "name": p["name"],
            "code": p["code"],
            "description": p.get("description", ""),
            "synced_at": synced_at,
        })
    return {"active_project_id": reg.get("active_project_id"), "projects": out}


@app.post("/api/projects")
def add_project(req: ProjectCreateRequest):
    reg = load_registry()
    if any(p["id"] == req.id for p in reg["projects"]):
        raise HTTPException(status_code=400, detail="Project ID already exists")
    new_proj = {
        "id": req.id,
        "name": req.name,
        "code": req.code,
        "description": req.description,
        "jira_url": req.jira_url,
        "jira_username": req.jira_username,
        "jira_project_key": req.jira_project_key,
        "custom_fields": {
            "start_date": "customfield_10015",
            "assigned_to": "customfield_10077",
            "planner_start": "customfield_10084",
            "planner_due": "customfield_10083",
        },
        "planner_plan_id": req.planner_plan_id,
        "m365_group_id": req.m365_group_id,
        "wave_targets": {},
        "categories": {},
        "owners": reg["projects"][0].get("owners", []) if reg["projects"] else [],
        "gates": [],
    }
    reg["projects"].append(new_proj)
    save_registry(reg)
    return {"status": "created", "project": new_proj}


@app.get("/api/projects/{project_id}/snapshot")
def get_snapshot(project_id: str):
    project = get_project_config(project_id)
    cp = get_cache_path(project_id)
    if cp.exists():
        return json.loads(cp.read_text(encoding="utf-8"))
    return build_snapshot_from_live(project)


@app.post("/api/projects/{project_id}/refresh")
def refresh_snapshot(project_id: str, full: bool = False):
    project = get_project_config(project_id)
    return build_snapshot_from_live(project, force_full=full)


@app.get("/api/projects/{project_id}/sync-diff")
def get_sync_diff(project_id: str):
    cp = get_cache_path(project_id)
    if not cp.exists():
        snap = get_snapshot(project_id)
    else:
        snap = json.loads(cp.read_text(encoding="utf-8"))

    checklist_file = BASE_DIR / "config" / "planner_checklist_map.json"
    checklist_keys: set[str] = set()
    if checklist_file.exists():
        try:
            checklist_keys = set(json.loads(checklist_file.read_text(encoding="utf-8")).keys())
        except Exception:
            pass

    jp_map_file = BASE_DIR / "config" / "jira_planner_map.json"
    jp_keys: set[str] = set()
    mapped_pids: set[str] = set()
    if jp_map_file.exists():
        try:
            jp_data = json.loads(jp_map_file.read_text(encoding="utf-8"))
            jp_keys = set(jp_data.keys())
            mapped_pids = {v["planner_id"] for v in jp_data.values() if v.get("planner_id")}
        except Exception:
            pass

    planner_titles = {pt["title"].strip().lower() for pt in snap.get("planner_tasks", [])}
    jira_titles = {iss["summary"].strip().lower() for iss in snap.get("issues", [])}
    missing_not_done = []
    for iss in snap.get("issues", []):
        if iss["issuetype"] in ("Epic", "Sub-task") or iss["status"] == "Done" or iss["key"] in checklist_keys or iss["key"] in jp_keys or iss.get("planner_task_id"):
            continue
        if not iss.get("planner_start") and not iss.get("planner_due"):
            # Heuristic check if title not in planner
            if iss["summary"].strip().lower() not in planner_titles:
                missing_not_done.append({
                    "key": iss["key"],
                    "summary": iss["summary"],
                    "owner": iss["owner_name"],
                    "status": iss["status"],
                })

    project = get_project_config(project_id)
    proj_cat = project.get("planner_category_key", "category1" if project_id == "b2s" else "")
    planner_missing_in_jira = []
    for pt in snap.get("planner_tasks", []):
        cats = set(pt.get("appliedCategories") or [])
        if proj_cat and proj_cat not in cats:
            continue
        if pt["id"] not in mapped_pids and pt["title"].strip().lower() not in jira_titles:
            planner_missing_in_jira.append({
                "id": pt["id"],
                "title": pt["title"],
                "percentComplete": pt.get("percentComplete", 0),
                "due": pt.get("due"),
            })

    return {
        "project_id": project_id,
        "missing_not_done_for_planner": missing_not_done,
        "planner_missing_in_jira": planner_missing_in_jira,
        "planner_tasks_active": len(snap.get("planner_tasks", [])),
        "red_links_count": snap["metrics"]["red_links_count"],
    }


def _run_repo_script(script_name: str, extra_env: dict[str, str] | None = None) -> dict[str, Any]:
    script_path = REPO_ROOT / "scripts" / script_name
    if not script_path.exists():
        raise HTTPException(status_code=404, detail=f"Script {script_name} not found")
    env = dict(os.environ)
    env["JIRA_API_TOKEN"] = get_jira_token()
    if extra_env:
        env.update(extra_env)
    proc = subprocess.run(
        ["uv", "run", "--with", "msal", "--with", "httpx", "python", str(script_path)],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )
    return {
        "returncode": proc.returncode,
        "stdout": proc.stdout,
        "stderr": proc.stderr,
    }


@app.post("/api/projects/{project_id}/create-jira-from-planner")
def create_jira_from_planner(project_id: str, req: CreateJiraFromPlannerRequest):
    project = get_project_config(project_id)
    jira_token = get_jira_token()
    planner_token = get_planner_token()
    if not jira_token or not planner_token:
        raise HTTPException(status_code=400, detail="Jira or Planner credentials missing")

    target_ids = set(req.planner_task_ids)
    if not target_ids:
        raise HTTPException(status_code=400, detail="No Planner task IDs selected")

    jira_url = project["jira_url"]
    jira_auth = (project["jira_username"], jira_token)
    plan_id = project.get("planner_plan_id", "")
    cf = project["custom_fields"]
    owners_by_aad = {o["aad_id"]: o for o in project.get("owners", []) if o.get("aad_id")}

    jp_file = BASE_DIR / "config" / "jira_planner_map.json"
    jp_map: dict[str, Any] = {}
    if jp_file.exists():
        try:
            jp_map = json.loads(jp_file.read_text(encoding="utf-8"))
        except Exception:
            jp_map = {}

    created: list[dict[str, str]] = []
    with httpx.Client(timeout=30.0) as client:
        p_tasks = (
            client.get(
                f"https://graph.microsoft.com/v1.0/planner/plans/{plan_id}/tasks",
                headers={"Authorization": f"Bearer {planner_token}"},
            )
            .json()
            .get("value", [])
        )
        p_by_id = {t["id"]: t for t in p_tasks}

        # Lookup allowedValues for AssignedTo custom field and transitions
        sample_res = client.post(
            f"{jira_url}/rest/api/3/search/jql",
            auth=jira_auth,
            json={"jql": f"project = {project['jira_project_key']} ORDER BY key DESC", "maxResults": 1, "fields": ["summary"]},
        )
        sample_key = (sample_res.json().get("issues") or [{}])[0].get("key")
        allowed_owners: list[dict[str, Any]] = []
        done_tid = None
        inprog_tid = None
        if sample_key:
            meta = client.get(f"{jira_url}/rest/api/2/issue/{sample_key}/editmeta", auth=jira_auth).json()
            allowed_owners = (meta.get("fields", {}).get(cf["assigned_to"], {}) or {}).get("allowedValues", [])
            tr = client.get(f"{jira_url}/rest/api/2/issue/{sample_key}/transitions", auth=jira_auth).json()
            for t in tr.get("transitions", []):
                if t["name"].lower() == "done":
                    done_tid = t["id"]
                elif "progress" in t["name"].lower():
                    inprog_tid = t["id"]

        for pid in req.planner_task_ids:
            pt = p_by_id.get(pid)
            if not pt:
                continue
            title = (pt.get("title") or "").strip() or pid
            p_start = (pt.get("startDateTime") or "")[:10] or None
            p_due = (pt.get("dueDateTime") or "")[:10] or None
            pct = pt.get("percentComplete", 0)

            fields: dict[str, Any] = {
                "project": {"key": project["jira_project_key"]},
                "issuetype": {"name": "Task"},
                "summary": title,
            }
            if p_start:
                fields[cf["start_date"]] = p_start
                fields[cf["planner_start"]] = p_start
            if p_due:
                fields["duedate"] = p_due
                fields[cf["planner_due"]] = p_due

            assign_aads = list((pt.get("assignments") or {}).keys())
            if assign_aads and assign_aads[0] in owners_by_aad:
                o_email = owners_by_aad[assign_aads[0]].get("email", "").lower()
                opt = next((o for o in allowed_owners if o_email and o_email in o.get("value", "").lower()), None)
                if opt:
                    fields[cf["assigned_to"]] = {"id": opt["id"]}

            jr = client.post(f"{jira_url}/rest/api/2/issue", auth=jira_auth, json={"fields": fields})
            if jr.status_code not in (200, 201):
                continue
            jkey = jr.json()["key"]

            if pct == 100 and done_tid:
                client.post(f"{jira_url}/rest/api/2/issue/{jkey}/transitions", auth=jira_auth, json={"transition": {"id": done_tid}})
            elif pct >= 50 and inprog_tid:
                client.post(f"{jira_url}/rest/api/2/issue/{jkey}/transitions", auth=jira_auth, json={"transition": {"id": inprog_tid}})

            client.post(
                f"{jira_url}/rest/api/2/issue/{jkey}/comment",
                auth=jira_auth,
                json={"body": f"Created in Jira from Teams Planner task `{pid}` (`{title}`)."},
            )
            jp_map[jkey] = {"planner_id": pid, "planner_title": title, "jira_summary": title}
            created.append({"key": jkey, "planner_id": pid, "summary": title})

    jp_file.write_text(json.dumps(jp_map, indent=2), encoding="utf-8")
    snapshot = build_snapshot_from_live(project, force_full=False)
    return {"status": "ok", "created": created, "snapshot": snapshot}


@app.post("/api/projects/{project_id}/create-planner-from-jira")
def create_planner_from_jira(project_id: str, req: CreatePlannerFromJiraRequest):
    project = get_project_config(project_id)
    jira_token = get_jira_token()
    planner_token = get_planner_token()
    if not jira_token or not planner_token:
        raise HTTPException(status_code=400, detail="Jira or Planner credentials missing")
    if not req.jira_keys:
        raise HTTPException(status_code=400, detail="No Jira issue keys selected")

    jira_url = project["jira_url"]
    jira_auth = (project["jira_username"], jira_token)
    plan_id = project.get("planner_plan_id", "")
    cf = project["custom_fields"]
    p_hdrs = {"Authorization": f"Bearer {planner_token}", "Content-Type": "application/json"}
    owners_by_email = {o["email"].lower(): o for o in project.get("owners", []) if o.get("email")}

    jp_file = BASE_DIR / "config" / "jira_planner_map.json"
    jp_map: dict[str, Any] = {}
    if jp_file.exists():
        try:
            jp_map = json.loads(jp_file.read_text(encoding="utf-8"))
        except Exception:
            jp_map = {}

    hours_msg = (
        "You can come daily to this task and log your daily hours if it is an ongoing task.\n"
        "This is not your planned hours. This is actually the hours you spent, the actual hours.\n\n"
        "For example if it took 1 week for getting a information or completing a task. "
        "Add an estimate of the actual time completing in task. Like it took only 23 hours out of the week.\n\n"
        "Please log your hours for this task:\n"
        "Use the format: 2w 4d 6h 45m\n"
        "w = weeks\nd = days\nh = hours\nm = minutes"
    )

    created: list[dict[str, str]] = []
    with httpx.Client(timeout=30.0) as client:
        buckets = client.get(f"https://graph.microsoft.com/v1.0/planner/plans/{plan_id}/buckets", headers=p_hdrs).json().get("value", [])
        planned_bucket = next((b["id"] for b in buckets if "plan" in b["name"].lower()), buckets[0]["id"] if buckets else "")

        for jkey in req.jira_keys:
            ji = client.get(f"{jira_url}/rest/api/2/issue/{jkey}", auth=jira_auth)
            if ji.status_code != 200:
                continue
            f = ji.json().get("fields", {})
            summary = f.get("summary", jkey)
            start_d = f.get(cf["start_date"])
            due_d = f.get("duedate")
            status_name = (f.get("status") or {}).get("name", "")
            ato = f.get(cf["assigned_to"])
            email = ato.get("value", "").lower() if isinstance(ato, dict) else (str(ato).lower() if ato else "")
            aad_id = owners_by_email.get(email, {}).get("aad_id")

            payload: dict[str, Any] = {
                "planId": plan_id,
                "bucketId": planned_bucket,
                "title": summary,
            }
            if project.get("planner_category_key"):
                payload["appliedCategories"] = {project["planner_category_key"]: True}
            elif project_id == "b2s":
                payload["appliedCategories"] = {"category1": True}
            if status_name == "In Progress":
                payload["percentComplete"] = 50
            if start_d:
                payload["startDateTime"] = f"{start_d}T00:00:00Z"
            if due_d:
                payload["dueDateTime"] = f"{due_d}T23:59:59Z"
            if aad_id:
                payload["assignments"] = {aad_id: {"@odata.type": "#microsoft.graph.plannerAssignment", "orderHint": " !"}}

            pr = client.post("https://graph.microsoft.com/v1.0/planner/tasks", headers=p_hdrs, json=payload)
            if pr.status_code not in (200, 201):
                continue
            pid = pr.json()["id"]
            client.post(f"https://graph.microsoft.com/beta/planner/tasks/{pid}/messages", headers=p_hdrs, json={"content": hours_msg})
            jp_map[jkey] = {"planner_id": pid, "planner_title": summary, "jira_summary": summary}
            created.append({"key": jkey, "planner_id": pid, "summary": summary})

    jp_file.write_text(json.dumps(jp_map, indent=2), encoding="utf-8")
    snapshot = build_snapshot_from_live(project, force_full=False)
    return {"status": "ok", "created": created, "snapshot": snapshot}


@app.post("/api/projects/{project_id}/sync/jira-to-planner")
def sync_jira_to_planner(project_id: str):
    project = get_project_config(project_id)
    res_create = _run_repo_script("create_missing_planner_tasks.py")
    res_owners = _run_repo_script("reassign_planner_tasks_to_owners.py")
    snapshot = build_snapshot_from_live(project)
    return {"status": "ok", "logs": [res_create["stdout"], res_owners["stdout"]], "snapshot": snapshot}


@app.post("/api/projects/{project_id}/sync/planner-to-jira")
def sync_planner_to_jira(project_id: str):
    project = get_project_config(project_id)
    res_dates = _run_repo_script("sync_planner_dates_to_jira.py")
    res_comments = _run_repo_script("sync_planner_comments_and_links_to_jira.py")
    snapshot = build_snapshot_from_live(project)
    return {"status": "ok", "logs": [res_dates["stdout"], res_comments["stdout"]], "snapshot": snapshot}


def _eliminate_planner_duplicates(project: dict[str, Any]) -> str:
    """Detect and remove duplicate Planner tasks (keeping mapped or newest task)."""
    token = get_planner_token()
    plan_id = project.get("planner_plan_id", "")
    if not token or not plan_id:
        return "Duplicate check skipped (no Planner token/plan)."
    hdrs = {"Authorization": f"Bearer {token}"}
    jp_file = BASE_DIR / "config" / "jira_planner_map.json"
    mapped_pids: set[str] = set()
    if jp_file.exists():
        try:
            jp = json.loads(jp_file.read_text(encoding="utf-8"))
            mapped_pids = {v["planner_id"] for v in jp.values() if v.get("planner_id")}
        except Exception:
            pass
    deleted = 0
    try:
        with httpx.Client(timeout=25.0) as c:
            tasks = c.get(f"https://graph.microsoft.com/v1.0/planner/plans/{plan_id}/tasks", headers=hdrs).json().get("value", [])
            groups: dict[str, list[dict[str, Any]]] = {}
            for t in tasks:
                norm = (t.get("title") or "").strip().lower()
                if norm:
                    groups.setdefault(norm, []).append(t)
            for items in groups.values():
                if len(items) < 2:
                    continue
                keep = next((t for t in items if t["id"] in mapped_pids), None)
                if not keep:
                    keep = sorted(items, key=lambda x: x.get("createdDateTime", ""), reverse=True)[0]
                for t in items:
                    if t["id"] == keep["id"]:
                        continue
                    dr = c.delete(
                        f"https://graph.microsoft.com/v1.0/planner/tasks/{t['id']}",
                        headers={**hdrs, "If-Match": t.get("@odata.etag", "")},
                    )
                    if dr.status_code in (200, 204):
                        deleted += 1
    except Exception as exc:
        return f"Duplicate cleanup error: {exc}"
    return f"Post-sync duplicate cleanup: removed {deleted} duplicate Planner task(s)."


@app.post("/api/projects/{project_id}/sync")
def unified_sync(project_id: str, req: UnifiedSyncRequest):
    project = get_project_config(project_id)
    # Always refresh cache before executing sync so we operate on latest live data
    build_snapshot_from_live(project, force_full=False)
    logs: list[str] = []
    props = set(req.properties)

    if req.direction in ("planner-to-jira", "both"):
        if "start_date" in props or "due_date" in props:
            logs.append(
                _run_repo_script(
                    "sync_planner_dates_to_jira.py",
                    {"SYNC_DATE_TARGET": req.planner_to_jira_date_target},
                )["stdout"]
            )
        if "comments" in props:
            logs.append(_run_repo_script("sync_planner_comments_and_links_to_jira.py")["stdout"])

    if req.direction in ("jira-to-planner", "both"):
        logs.append(_run_repo_script("create_missing_planner_tasks.py")["stdout"])
        if any(p in props for p in ("start_date", "due_date", "planner_start_date", "planner_due_date")):
            logs.append(
                _run_repo_script(
                    "sync_jira_dates_to_planner.py",
                    {"SYNC_PROPS": ",".join(sorted(props))},
                )["stdout"]
            )
        if "assigned_to" in props:
            logs.append(_run_repo_script("reassign_planner_tasks_to_owners.py")["stdout"])
        if "comments" in props:
            logs.append(_run_repo_script("sync_jira_comments_to_planner.py")["stdout"])

    logs.append(_eliminate_planner_duplicates(project))
    snapshot = build_snapshot_from_live(project, force_full=True)
    return {"status": "ok", "logs": logs, "snapshot": snapshot}


def _fmt_dmy(iso: str | None) -> str:
    if not iso:
        return "TBD"
    parts = iso[:10].split("-")
    return f"{parts[2]}-{parts[1]}-{parts[0]}" if len(parts) == 3 else iso


@app.post("/api/projects/{project_id}/report")
def generate_report(project_id: str, req: ReportRequest):
    snap = get_snapshot(project_id)
    m = snap["metrics"]
    rgb = m["rgb_counts"]
    today_dmy = datetime.now(timezone.utc).strftime("%d-%m-%Y")
    today_long = datetime.now(timezone.utc).strftime("%A, %B %d, %Y")

    red_issues = [i for i in snap["issues"] if i["rgb"] == "red" and i.get("issuetype") not in ("Epic", "Sub-task")]

    lines = [
        f"# {snap['project_name']} ({snap['project_code']}) — Project Stand-Up Brief & Health Report",
        f"**Meeting Date:** {today_long} | **Prepared for:** {'Company Owner & Executive Review' if req.audience == 'owner' else 'Shikhar Kumar Gupta & Core Team'}",
        "",
        "## 1. Executive Health & Timeline Integrity",
        f"- **Core Issues:** {m['total_issues']} | **Active Planner Tasks:** {m['planner_tasks_count']}",
        f"- **Red / Green / Blue Pulse:** {rgb['red']} Red | {rgb['green']} Green | {rgb['blue']} Blue",
        f"- **Dependency Integrity:** {m['total_links']} Links Verified ({m['red_links_count']} Red Conflicts)",
        "",
        "## 2. Stage-Gate Progress (Gates 1–6 & Shipping)",
        "| Gate | Stage | Wave | Jira Key | Target Date | Feeder Progress | Status |",
        "| :--- | :--- | :---: | :--- | :--- | :---: | :--- |",
    ]
    for g in snap.get("gates", []):
        lines.append(
            f"| {g.get('gate_code', g['key'])} | {g['stage']} | {g['wave']} | {g['key']} | {_fmt_dmy(g['target_date'])} | {g.get('progress_pct', 0)}% ({g.get('done_feeders', 0)}/{g.get('total_feeders', 0)}) | {g['status']} |"
        )

    lines.extend(["", f"## 3. Critical Bottlenecks & Red Risks ({len(red_issues)})"])
    if not red_issues:
        lines.append("- Zero Red risks or overdue blockers detected.")
    else:
        for ri in red_issues[:25]:
            lines.append(f"- **{ri['key']}**: {ri['summary']} *(Due: {_fmt_dmy(ri.get('due_date'))} | Owner: {ri['owner_name']})*")

    lines.extend(["", "## 4. Owner-by-Owner Stand-Up Agenda", "| Owner | Role | Total | Done | Wave 1 | Wave 2 | Overdue |", "| :--- | :--- | :---: | :---: | :---: | :---: | :---: |"])
    for o in snap.get("owners", []):
        lines.append(f"| {o['name']} | {o['role']} | {o['total']} | {o['done']} | {o['wave1']} | {o['wave2']} | {o['overdue']} |")

    md_content = "\n".join(lines)
    if req.format == "markdown":
        return {"format": "markdown", "filename": f"{snap['project_code']}_Standup_Health_Report_{today_dmy}.md", "content": md_content}

    # Build .docx matching Beta2_Shipping_Standup_Agenda_and_Project_Health_Report 27-11-2026_Backup.docx
    import docx  # type: ignore[import-not-found]
    from docx.shared import Inches, Pt, RGBColor as DocxRGB  # type: ignore[import-not-found]
    from docx.oxml import parse_xml  # type: ignore[import-not-found]
    from docx.oxml.ns import nsdecls  # type: ignore[import-not-found]

    doc = docx.Document()
    for sec in doc.sections:
        sec.top_margin = Inches(0.8)
        sec.bottom_margin = Inches(0.8)
        sec.left_margin = Inches(0.8)
        sec.right_margin = Inches(0.8)

    NAVY = DocxRGB(0x00, 0x33, 0x66)
    TEAL = DocxRGB(0x00, 0x66, 0x99)
    GRAY = DocxRGB(0x4B, 0x55, 0x63)
    WHITE = DocxRGB(0xFF, 0xFF, 0xFF)

    def _shade_cell(cell, hex_color: str):
        shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
        cell._tc.get_or_add_tcPr().append(shading)

    def _add_callout(text: str, fill_hex: str):
        t = doc.add_table(rows=1, cols=1)
        t.style = "Table Grid"
        c = t.rows[0].cells[0]
        _shade_cell(c, fill_hex)
        p = c.paragraphs[0]
        r = p.add_run(text)
        r.font.size = Pt(9.5)
        r.font.color.rgb = NAVY
        doc.add_paragraph()

    def _add_sec_heading(text: str):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run(text)
        r.bold = True
        r.font.size = Pt(14)
        r.font.color.rgb = NAVY

    def _style_table(tbl, headers: list[str]):
        tbl.style = "Table Grid"
        hdr = tbl.rows[0].cells
        for idx, h in enumerate(headers):
            hdr[idx].text = h
            _shade_cell(hdr[idx], "003366")
            for p in hdr[idx].paragraphs:
                for r in p.runs:
                    r.bold = True
                    r.font.size = Pt(9)
                    r.font.color.rgb = WHITE

    p0 = doc.add_paragraph()
    r0 = p0.add_run("AETHER SEMICONDUCTORS")
    r0.bold = True
    r0.font.size = Pt(10)
    r0.font.color.rgb = TEAL

    p1 = doc.add_paragraph()
    r1 = p1.add_run(f"{snap['project_name']}: Project Stand-Up Meeting Brief & Health Report")
    r1.bold = True
    r1.font.size = Pt(20)
    r1.font.color.rgb = NAVY

    p2 = doc.add_paragraph()
    r2 = p2.add_run(
        f"Meeting Date: {today_long}  |  Prepared for: "
        f"{'Company Owner & Executive Review' if req.audience == 'owner' else 'Shikhar Kumar Gupta & Core Team'}"
    )
    r2.font.size = Pt(10)
    r2.font.color.rgb = GRAY

    _add_callout(
        f"📌 STAND-UP PURPOSE & OBJECTIVES: Consolidates live Jira ({m['total_issues']} core issues) & Teams Planner "
        f"({m['planner_tasks_count']} tasks) health, {m['red_links_count']} Red dependency conflicts, "
        f"{len(red_issues)} overdue/risk deliverables, Stage-Gate progress (1A–6B), and owner-by-owner stand-up agendas.",
        "EFF6FF",
    )

    _add_sec_heading("1. Executive Health Pulse & Timeline Integrity")
    doc.add_paragraph(
        f"• Red / Green / Blue Distribution:  {rgb['red']} Red (Risk/Overdue)  |  {rgb['green']} Green (Active On-Track)  |  {rgb['blue']} Blue (Completed / Future Wave 2)\n"
        f"• Dependency Integrity:  {m['total_links']} Verified Dependency Links ({m['red_links_count']} Red Conflicts)\n"
        f"• Realistic Release Targets:  Wave 1 = {_fmt_dmy(snap.get('wave_targets', {}).get('wave1_release'))}  |  Wave 2 = {_fmt_dmy(snap.get('wave_targets', {}).get('wave2_release'))}"
    )

    _add_sec_heading("2. Stage-Gate Governance & Feeder Progress (Gates 1–6 & Shipping)")
    gtbl = doc.add_table(rows=1, cols=7)
    _style_table(gtbl, ["Gate", "Stage", "Wave", "Jira Key", "Target Date", "Feeder %", "Status"])
    for idx, g in enumerate(snap.get("gates", [])):
        row = gtbl.add_row().cells
        vals = [
            g.get("gate_code", g["key"]),
            g["stage"],
            g["wave"],
            g["key"],
            _fmt_dmy(g.get("target_date")),
            f"{g.get('progress_pct', 0)}% ({g.get('done_feeders', 0)}/{g.get('total_feeders', 0)})",
            g["status"],
        ]
        for ci, val in enumerate(vals):
            row[ci].text = val
            if idx % 2 == 1:
                _shade_cell(row[ci], "F8FAFC")
            for p in row[ci].paragraphs:
                for r in p.runs:
                    r.font.size = Pt(8.5)

    _add_sec_heading(f"3. Critical Bottlenecks & Overdue Deliverables ({len(red_issues)})")
    if red_issues:
        _add_callout(
            f"📌 ATTENTION: {len(red_issues)} task(s) are currently flagged Red (overdue or conflicting). Immediate resolution is required during stand-up.",
            "FEF2F2",
        )
        rtbl = doc.add_table(rows=1, cols=6)
        _style_table(rtbl, ["Issue Key", "Task Summary", "Lead Owner", "Due Date", "Status", "What was decided in the meeting?"])
        for idx, ri in enumerate(red_issues[:20]):
            row = rtbl.add_row().cells
            vals = [ri["key"], ri["summary"], ri["owner_name"], _fmt_dmy(ri.get("due_date")), ri["status"], ""]
            for ci, val in enumerate(vals):
                row[ci].text = val
                if idx % 2 == 1:
                    _shade_cell(row[ci], "F8FAFC")
                for p in row[ci].paragraphs:
                    for r in p.runs:
                        r.font.size = Pt(8.5)
    else:
        doc.add_paragraph("Zero Red risks or overdue deliverables detected across the project.")

    _add_sec_heading("4. Owner-by-Owner Stand-Up Agenda & Discussion Items")
    for o in snap.get("owners", []):
        if o["total"] == 0:
            continue
        po = doc.add_paragraph()
        po.paragraph_format.space_before = Pt(8)
        ro = po.add_run(f"{o['name']} ({o['role']}) — {o['total']} Tasks | {o['done']} Done | {o['overdue']} Overdue")
        ro.bold = True
        ro.font.size = Pt(11.5)
        ro.font.color.rgb = TEAL

        owner_active = [
            i for i in snap["issues"]
            if i["owner_name"] == o["name"] and i["status"] != "Done" and i.get("issuetype") not in ("Epic", "Sub-task")
        ][:5]
        for oa in owner_active:
            pb = doc.add_paragraph(style="List Bullet")
            rb = pb.add_run(f"[{oa['key']}] {oa['summary']} (Due: {_fmt_dmy(oa.get('due_date'))} | {oa['status']})")
            rb.font.size = Pt(9.5)
            rb.font.color.rgb = NAVY

    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{snap["project_code"]}_Standup_and_Health_Report_{today_dmy}.docx"'},
    )
