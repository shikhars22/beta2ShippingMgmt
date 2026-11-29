"""Sync comments from Jira issues to their corresponding Teams Planner tasks.
Includes metadata indicating the comment came from Jira, and strictly skips comments
already present in Teams Planner (whether originally from Planner or previously synced).
"""
import html
import json
import os
import re
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
import httpx  # type: ignore[import-not-found]
from auth import check_status  # type: ignore[import-not-found]

p_status = check_status()
if not p_status.get("authenticated"):
    print("Planner auth failed:", p_status)
    sys.exit(1)

planner_token = p_status["token"]
p_headers = {"Authorization": f"Bearer {planner_token}", "Content-Type": "application/json"}
PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"
GROUP_ID = "c8279cd8-9b7a-485a-b488-799f62f2bbda"

JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", ""),
)

REPO_ROOT = Path(__file__).resolve().parent.parent
MAP_FILE = REPO_ROOT / "platform" / "config" / "jira_planner_map.json"
mapping = json.loads(MAP_FILE.read_text(encoding="utf-8"))


def html_to_clean_text(html_str: str) -> str:
    if not html_str:
        return ""
    s = re.sub(r"<br\s*/?>", "\n", html_str, flags=re.IGNORECASE)
    s = re.sub(r"</?(?:div|p|span|b|strong|i|em)[^>]*>", " ", s, flags=re.IGNORECASE)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def normalize(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().lower()


def is_comment_in_planner(jira_body: str, planner_texts: list[str], planner_urls: list[str]) -> bool:
    """Return True if this Jira comment was synced from Planner or its content is already in Planner."""
    norm_j = normalize(jira_body)
    if not norm_j:
        return True
    # Skip comments originally synced from Teams Planner
    if "synced from teams planner task" in norm_j or "deliverable attached in teams planner task" in norm_j:
        return True
    # Check URL overlap
    urls = re.findall(r"https?://[^\s\)\]]+", jira_body)
    if urls and any(any(u in pt or u in planner_urls for pt in planner_texts) for u in urls):
        return True
    # Containment check (full body or meaningful 35-char snippet)
    snippet = norm_j[:35] if len(norm_j) > 35 else norm_j
    for pt in planner_texts:
        norm_p = normalize(pt)
        if norm_j in norm_p or snippet in norm_p:
            return True
    return False


def req_with_retry(client: httpx.Client, method: str, url: str, **kwargs):
    for attempt in range(3):
        try:
            return client.request(method, url, **kwargs)
        except (httpx.RemoteProtocolError, httpx.TransportError):
            if attempt == 2:
                raise
            time.sleep(0.5 * (attempt + 1))


limits = httpx.Limits(max_keepalive_connections=0)
synced = 0
skipped = 0

with httpx.Client(timeout=30.0, limits=limits) as pclient, httpx.Client(
    base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0, limits=limits
) as jclient:
    tasks_res = req_with_retry(
        pclient, "GET", f"https://graph.microsoft.com/v1.0/planner/plans/{PLAN_ID}/tasks", headers=p_headers
    )
    all_tasks = {t["id"]: t for t in tasks_res.json().get("value", [])}

    for jkey, minfo in mapping.items():
        pid = minfo.get("planner_id")
        if not pid or pid not in all_tasks:
            continue

        c_res = req_with_retry(jclient, "GET", f"/rest/api/2/issue/{jkey}/comment")
        if c_res.status_code != 200:
            continue
        jira_comments = c_res.json().get("comments", [])
        if not jira_comments:
            continue

        msg_res = req_with_retry(
            pclient, "GET", f"https://graph.microsoft.com/beta/planner/tasks/{pid}/messages", headers=p_headers
        )
        p_msgs = msg_res.json().get("value", []) if msg_res.status_code == 200 else []
        p_texts = [html_to_clean_text(m.get("content", "")) for m in p_msgs]

        d_res = req_with_retry(
            pclient, "GET", f"https://graph.microsoft.com/v1.0/planner/tasks/{pid}/details", headers=p_headers
        )
        refs = (d_res.json().get("references") or {}) if d_res.status_code == 200 else {}
        p_urls = [u for u in refs.keys()]

        pt = all_tasks[pid]
        thread_id = pt.get("conversationThreadId")

        for jc in jira_comments:
            body = (jc.get("body") or "").strip()
            if is_comment_in_planner(body, p_texts, p_urls):
                skipped += 1
                continue

            author = (jc.get("author") or {}).get("displayName", "Jira User")
            created_raw = jc.get("created", "")
            try:
                dt = datetime.fromisoformat(created_raw.replace("Z", "+00:00"))
                created_fmt = dt.strftime("%Y-%m-%d %H:%M UTC")
            except Exception:
                created_fmt = created_raw

            escaped_body = html.escape(body).replace("\n", "<br/>")
            html_payload = (
                f"<p><b>💬 Comment from Jira ({jkey})</b><br/>"
                f"<b>Author:</b> {html.escape(author)} ({html.escape(created_fmt)})</p>"
                f"<p>{escaped_body}</p>"
                f"<p><i>Synced from Jira issue {jkey}</i></p>"
            )

            posted = False
            if thread_id:
                r = req_with_retry(
                    pclient,
                    "POST",
                    f"https://graph.microsoft.com/v1.0/groups/{GROUP_ID}/threads/{thread_id}/reply",
                    headers=p_headers,
                    json={"post": {"body": {"contentType": "html", "content": html_payload}}},
                )
                posted = r.status_code in (200, 201, 202, 204)
                if not posted:
                    print(f"  ✗ [FAILED Reply -> {jkey}/{pid}] {r.status_code} {r.text[:200]}", flush=True)
            else:
                r = req_with_retry(
                    pclient,
                    "POST",
                    f"https://graph.microsoft.com/v1.0/groups/{GROUP_ID}/threads",
                    headers=p_headers,
                    json={
                        "topic": pt.get("title", jkey),
                        "posts": [{"body": {"contentType": "html", "content": html_payload}}],
                    },
                )
                if r.status_code in (200, 201):
                    new_tid = r.json().get("id")
                    if new_tid:
                        etag = pt.get("@odata.etag", "")
                        req_with_retry(
                            pclient,
                            "PATCH",
                            f"https://graph.microsoft.com/v1.0/planner/tasks/{pid}",
                            headers={**p_headers, "If-Match": etag},
                            json={"conversationThreadId": new_tid},
                        )
                        thread_id = new_tid
                        posted = True
                else:
                    print(f"  ✗ [FAILED Thread -> {jkey}/{pid}] {r.status_code} {r.text[:200]}", flush=True)

            if posted:
                print(f"  ✓ [SYNCED Jira Comment {jkey} -> Planner] {author}: '{body[:60]}...'", flush=True)
                p_texts.append(body)
                synced += 1
            time.sleep(0.1)

print(f"\n=== Jira -> Planner Comment Sync Summary ===")
print(f"  New Comments Synced: {synced}")
print(f"  Duplicates Skipped:  {skipped}")
