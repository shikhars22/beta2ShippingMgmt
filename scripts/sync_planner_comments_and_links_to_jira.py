"""Sync all comments and file links from Teams Planner tasks to their corresponding Jira issues.
Strictly deduplicates against existing Jira comments so previously transferred items are not duplicated.
"""
import sys
import os
import json
import re
import time
import html
import urllib.parse
from datetime import datetime
from pathlib import Path

sys.path.insert(0, r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp")
import httpx  # type: ignore[import-not-found]
from auth import check_status  # type: ignore[import-not-found]

# 1. Planner Auth
p_status = check_status()
if not p_status.get("authenticated"):
    print("Planner auth failed:", p_status)
    sys.exit(1)

planner_token = p_status["token"]
p_headers = {"Authorization": f"Bearer {planner_token}", "Content-Type": "application/json"}
PLAN_ID = "Z63IUvYBBkOqxD-6kzWT7-EAFK0m"

# 2. Jira Auth
JIRA_URL = "https://aether-semiconductors.atlassian.net"
JIRA_AUTH = (
    "shikharkumar.gupta@aethersemiconductors.com",
    os.environ.get("JIRA_API_TOKEN", "")
)

USER_NAMES = {
    "a72e59c5-05ab-48f6-aa75-f3fd1c7a42ea": "Shikhar Kumar Gupta",
    "92536735-c19f-4130-ad66-fe9390f9e82e": "Shashikant Pandey",
    "c3d4b6ca-6763-492c-81f1-1bb506501674": "Devatade Tarun",
    "ad6dab79-e214-4859-94c4-e52aa85fdebe": "Kunwar Pratap",
    "6b927674-b40a-427d-b234-7ee0d401efce": "Vimalan Francis",
    "3ed79bfd-9b9d-4187-a847-f42cd955d828": "Vikrant Kumar",
    "77f80dc5-242e-4edd-92dc-87671cbc100b": "Rajneesh Kumar",
    "98f71064-4f74-4373-9050-1bd3eab25ee5": "Abhijeet Singh",
}

MAP_FILE = Path(r"C:\Users\ShikharKumarGupta\.gemini\mcp\planner-mcp\planner_jira_map.json")
mapping = json.loads(MAP_FILE.read_text(encoding="utf-8"))

def html_to_clean_text(html_str: str) -> str:
    """Convert Planner HTML comment into clean markdown/text preserving links."""
    if not html_str:
        return ""
    # Extract hrefs and text: <a href="url">text</a> -> [text](url)
    def repl_link(m):
        href = html.unescape(m.group(1).strip())
        text = html.unescape(re.sub(r'<[^>]+>', '', m.group(2)).strip()) or href
        return f"[{text}]({href})"

    s = re.sub(r'<a\s+[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', repl_link, html_str, flags=re.IGNORECASE | re.DOTALL)
    # Remove mention placeholders
    s = re.sub(r'<span[^>]*itemtype="https://schema\.skype\.com/Mention/Person"[^>]*>.*?</span>', '', s, flags=re.IGNORECASE | re.DOTALL)
    # Replace br/div/p with newlines
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.IGNORECASE)
    s = re.sub(r'</?(?:div|p|span)[^>]*>', '\n', s, flags=re.IGNORECASE)
    # Strip any remaining tags
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s)
    # Normalize whitespace
    s = re.sub(r'[ \t]+', ' ', s)
    lines = [line.strip() for line in s.splitlines()]
    s = '\n'.join(line for line in lines if line)
    return s.strip()

def extract_urls(text: str) -> list[str]:
    return re.findall(r'https?://[^\s\)\]]+', text)

def is_comment_already_synced(clean_text: str, existing_bodies: list[str]) -> bool:
    """Check if a Planner comment's text or link already exists in Jira comments."""
    if not clean_text:
        return True
    # Check URLs inside the comment first
    urls = extract_urls(clean_text)
    if urls:
        for u in urls:
            if any(u in b for b in existing_bodies):
                return True
    # Normalize whitespace for text comparison
    norm_new = re.sub(r'\s+', ' ', clean_text).strip().lower()
    # Check full text or meaningful snippet (first 35 chars)
    snippet = norm_new[:35] if len(norm_new) > 35 else norm_new
    for body in existing_bodies:
        norm_body = re.sub(r'\s+', ' ', body).strip().lower()
        if snippet in norm_body:
            return True
    return False

def req_with_retry(client: httpx.Client, method: str, url: str, **kwargs):
    for attempt in range(3):
        try:
            return client.request(method, url, **kwargs)
        except (httpx.RemoteProtocolError, httpx.TransportError) as e:
            if attempt == 2:
                raise
            time.sleep(0.5 * (attempt + 1))

limits = httpx.Limits(max_keepalive_connections=0)
with httpx.Client(timeout=30.0, limits=limits) as pclient, httpx.Client(base_url=JIRA_URL, auth=JIRA_AUTH, timeout=30.0, limits=limits) as jclient:
    all_tasks_res = req_with_retry(pclient, "GET", f"https://graph.microsoft.com/v1.0/planner/plans/{PLAN_ID}/tasks", headers=p_headers)
    all_planner_tasks = {t["id"]: t for t in all_tasks_res.json().get("value", [])}

    print(f"Total Planner tasks: {len(all_planner_tasks)}", flush=True)
    print(f"Total Mapped tasks: {len(mapping)}\n", flush=True)

    synced_comments = 0
    synced_links = 0
    skipped_duplicates = 0

    for pid, m_info in mapping.items():
        jkey = m_info["jira_key"]
        if pid not in all_planner_tasks:
            continue

        pt = all_planner_tasks[pid]
        cats = pt.get("appliedCategories", {})
        # Skip B1-only tasks
        if cats.get("category13") and not cats.get("category1"):
            continue

        # 1. Fetch Planner comments via /beta/planner/tasks/{pid}/messages
        msg_res = req_with_retry(pclient, "GET", f"https://graph.microsoft.com/beta/planner/tasks/{pid}/messages", headers=p_headers)
        planner_messages = msg_res.json().get("value", []) if msg_res.status_code == 200 else []
        planner_messages.sort(key=lambda m: m.get("createdDateTime", ""))

        # 2. Fetch Planner attached file references
        d_res = req_with_retry(pclient, "GET", f"https://graph.microsoft.com/v1.0/planner/tasks/{pid}/details", headers=p_headers)
        refs = d_res.json().get("references", {}) if d_res.status_code == 200 else {}
        refs = refs or {}

        if not planner_messages and not refs:
            continue

        # Fetch existing Jira comments only if there are messages or refs to sync
        c_res = req_with_retry(jclient, "GET", f"/rest/api/2/issue/{jkey}/comment")
        existing_comments = c_res.json().get("comments", []) if c_res.status_code == 200 else []
        existing_bodies = [c.get("body", "") for c in existing_comments]

        for msg in planner_messages:
            clean_text = html_to_clean_text(msg.get("content", ""))
            if not clean_text:
                continue

            if is_comment_already_synced(clean_text, existing_bodies):
                print(f"  [SKIP - Already in {jkey}] Comment: '{clean_text[:60]}...'", flush=True)
                skipped_duplicates += 1
                continue

            creator_id = msg.get("createdBy", {}).get("user", {}).get("id")
            author_name = USER_NAMES.get(creator_id, "Teams Planner User")
            msg_time_str = msg.get("createdDateTime", "")
            try:
                dt = datetime.fromisoformat(msg_time_str.replace("Z", "+00:00"))
                formatted_time = dt.strftime("%Y-%m-%d %H:%M UTC")
            except Exception:
                formatted_time = msg_time_str

            jira_comment_body = (
                f"💬 **Comment from Teams Planner**\n"
                f"**Author:** {author_name} ({formatted_time})\n\n"
                f"{clean_text}\n\n"
                f"----\n*Synced from Teams Planner task `{pid}`*"
            )
            post_res = req_with_retry(jclient, "POST", f"/rest/api/2/issue/{jkey}/comment", json={"body": jira_comment_body})
            if post_res.status_code == 201:
                print(f"  ✓ [SYNCED Comment -> {jkey}] {author_name}: '{clean_text[:60]}...'", flush=True)
                existing_bodies.append(jira_comment_body)
                synced_comments += 1
            else:
                print(f"  ✗ [FAILED Comment -> {jkey}] {post_res.status_code} {post_res.text}", flush=True)
            time.sleep(0.08)

        for r_url_enc, r_obj in refs.items():
            r_url = urllib.parse.unquote(r_url_enc)
            alias = r_obj.get("alias") or "Attached Deliverable / Document"
            if any(r_url in b for b in existing_bodies):
                print(f"  [SKIP - Already in {jkey}] File Link: '{alias}'", flush=True)
                skipped_duplicates += 1
                continue

            doc_comment_body = (
                f"📎 **Deliverable / Document Link from Teams Planner**\n\n"
                f"**Document:** [{alias}]({r_url})\n\n"
                f"----\n*Deliverable attached in Teams Planner task `{pid}`*"
            )
            post_res = req_with_retry(jclient, "POST", f"/rest/api/2/issue/{jkey}/comment", json={"body": doc_comment_body})
            if post_res.status_code == 201:
                print(f"  ✓ [SYNCED File Link -> {jkey}] '{alias}'", flush=True)
                existing_bodies.append(doc_comment_body)
                synced_links += 1
            else:
                print(f"  ✗ [FAILED File Link -> {jkey}] {post_res.status_code} {post_res.text}", flush=True)
            time.sleep(0.08)

print(f"\n=== Sync Summary ===")
print(f"  New Comments Synced:   {synced_comments}")
print(f"  New File Links Synced: {synced_links}")
print(f"  Duplicates Skipped:    {skipped_duplicates}")
