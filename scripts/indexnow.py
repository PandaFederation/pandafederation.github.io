
"""Notify IndexNow about pandafederation.com pages changed by recent commits.

Used by .github/workflows/indexnow.yml. Standard library only.

Modes (INDEXNOW_EVENT):
  push           diff INDEXNOW_BEFORE..INDEXNOW_SHA (falls back to SHA~1..SHA)
  workflow_run   diff INDEXNOW_TRIGGER_SHA..origin/main, but only when the
                 "Rebuild generated site data" run pushed its own commit
                 (github-actions[bot]); otherwise the push run already pinged
  dispatch       use INDEXNOW_URLS (whitespace/comma separated) or, if empty,
                 every HTML page in sitemap.xml

Only canonical HTML pages are submitted (.md/.txt/.json mirrors, 404.html and
verification files are left out). INDEXNOW_DRY_RUN=1 prints the payload and
never contacts IndexNow.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

SITE = "https://pandafederation.com"
HOST = "pandafederation.com"
KEY = "269f9da07fe007b1f8312afc02fee2c4"
KEY_LOCATION = f"{SITE}/{KEY}.txt"
ENDPOINT = "https://api.indexnow.org/indexnow"
ZERO = "0" * 40
BOT = "github-actions[bot]"
POLL_SECONDS = 15
POLL_TIMEOUT = 600  # 10 minutes for the Pages deploy
UA = {"User-Agent": "pandafederation-indexnow-workflow"}


def git(*args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout


def exists(rev: str) -> bool:
    if not rev or rev == ZERO:
        return False
    return subprocess.run(["git", "cat-file", "-e", f"{rev}^{{commit}}"],
                          capture_output=True).returncode == 0


def parent_or_empty(sha: str) -> str | None:
    try:
        return git("rev-parse", f"{sha}~1").strip()
    except subprocess.CalledProcessError:
        return None  # root commit: treat every file as added


def changed_files(base: str | None, head: str) -> list[tuple[str, str]]:
    """[(status, path)] between base and head; status A/M/D/R..."""
    if base is None:
        out = git("ls-tree", "-r", "--name-only", head)
        return [("A", p) for p in out.splitlines()]
    out = git("diff", "--name-status", "--no-renames", base, head)
    rows = []
    for line in out.splitlines():
        parts = line.split("\t")
        if len(parts) >= 2:
            rows.append((parts[0][0], parts[-1]))
    return rows


def page_url(path: str) -> str | None:
    """Canonical public URL for an HTML page file, or None if not a page."""
    if not path.endswith(".html"):
        return None
    name = os.path.basename(path)
    if name == "404.html" or re.fullmatch(r"naver[0-9a-f]+\.html", name):
        return None
    if path.startswith((".", "scripts/")):
        return None
    if path == "index.html":
        return f"{SITE}/"
    if path.endswith("/index.html"):
        return f"{SITE}/" + path[: -len("index.html")]
    return f"{SITE}/{path}"


def sitemap_pages(text: str) -> set[str]:
    urls = set(re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", text))
    return {u for u in urls if u.startswith(SITE + "/") and (u.endswith("/") or u.endswith(".html"))
            and not u.endswith("/404.html")}


def show(rev: str, path: str) -> str:
    r = subprocess.run(["git", "show", f"{rev}:{path}"], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else ""


def urls_for_range(base: str | None, head: str) -> tuple[list[str], list[str]]:
    """Return (live page urls to ping, deleted page urls to ping)."""
    live: set[str] = set()
    gone: set[str] = set()
    rows = changed_files(base, head)
    for status, path in rows:
        if path == "sitemap.xml":
            before = sitemap_pages(show(base, path)) if base else set()
            after = sitemap_pages(show(head, path))
            live |= after - before
            gone |= before - after
            continue
        u = page_url(path)
        if not u:
            continue
        if status == "D":
            gone.add(u)
        else:
            live.add(u)
    gone -= live
    return sorted(live), sorted(gone)


def bot_commits_after(trigger: str, tip: str) -> list[str]:
    """github-actions[bot] commits in trigger..tip, newest first."""
    if not exists(trigger):
        return []
    out = git("log", "--format=%H%x09%an", f"{trigger}..{tip}")
    bots = []
    for line in out.splitlines():
        sha, _, author = line.partition("\t")
        if author == BOT:
            bots.append(sha)
    return bots


def http_status(url: str) -> int:
    req = urllib.request.Request(url, headers=UA, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:  # noqa: BLE001
        return 0


def wait_until_live(urls: list[str], gone: list[str]) -> bool:
    pending = set(urls)
    pending_gone = set(gone)
    deadline = time.time() + POLL_TIMEOUT
    while True:
        pending = {u for u in pending if http_status(u) != 200}
        pending_gone = {u for u in pending_gone if http_status(u) not in (404, 410)}
        if not pending and not pending_gone:
            print("All changed URLs are live on the site.")
            return True
        if time.time() > deadline:
            print(f"Timed out waiting for deploy; not yet 200: {sorted(pending)}; "
                  f"not yet gone: {sorted(pending_gone)}")
            return False
        print(f"Waiting for Pages deploy: {len(pending) + len(pending_gone)} URL(s) not ready")
        time.sleep(POLL_SECONDS)


def post(urls: list[str]) -> int:
    payload = {"host": HOST, "key": KEY, "keyLocation": KEY_LOCATION, "urlList": urls}
    body = json.dumps(payload).encode()
    req = urllib.request.Request(ENDPOINT, data=body, method="POST",
                                 headers={**UA, "Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            status, text = r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        status, text = e.code, e.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        print(f"IndexNow request failed: {e}")
        return 1
    print(f"IndexNow HTTP {status}; response body: {text.strip() or '(empty)'}")
    # 200 = accepted, 202 = accepted, key validation pending
    return 0 if status in (200, 202) else 1


def manual_urls(raw: str) -> list[str]:
    out = []
    for tok in re.split(r"[\s,]+", raw.strip()):
        if not tok:
            continue
        if tok.startswith("/"):
            tok = SITE + tok
        if not tok.startswith(SITE + "/"):
            print(f"Skipping URL outside {SITE}/: {tok}")
            continue
        out.append(tok)
    return sorted(set(out))


def main() -> int:
    event = os.environ.get("INDEXNOW_EVENT", "push")
    dry = os.environ.get("INDEXNOW_DRY_RUN", "") not in ("", "0", "false")
    head = git("rev-parse", "HEAD").strip()
    live: list[str] = []
    gone: list[str] = []

    if event == "dispatch":
        raw = os.environ.get("INDEXNOW_URLS", "")
        if raw.strip():
            live = manual_urls(raw)
        else:
            live = sorted(sitemap_pages(open("sitemap.xml", encoding="utf-8").read()))
        print(f"Manual run: {len(live)} URL(s)")
    elif event == "workflow_run":
        trigger = os.environ.get("INDEXNOW_TRIGGER_SHA", "")
        bots = bot_commits_after(trigger, head)
        if not bots:
            print("Rebuild pushed no commit of its own; the push-triggered run covers this change. Nothing to do.")
            return 0
        # Only the rebuild's own commits: the triggering push (if any) was
        # already handled by the push-triggered run of this workflow.
        live_set: set[str] = set()
        gone_set: set[str] = set()
        for bot in reversed(bots):  # oldest first
            print(f"Rebuild commit {bot[:7]} (triggered by {trigger[:7]})")
            l, g = urls_for_range(parent_or_empty(bot), bot)
            live_set |= set(l)
            gone_set |= set(g)
        gone_set -= live_set
        live, gone = sorted(live_set), sorted(gone_set)
    else:  # push
        sha = os.environ.get("INDEXNOW_SHA", "") or head
        before = os.environ.get("INDEXNOW_BEFORE", "")
        if not exists(sha):
            sha = head
        base = before if exists(before) else parent_or_empty(sha)
        print(f"Push diff {(base or '(root)')[:7]}..{sha[:7]}")
        live, gone = urls_for_range(base, sha)

    urls = live + gone
    print(f"Changed page URLs: {len(urls)}")
    for u in urls:
        print("  " + u + (" (deleted)" if u in gone else ""))
    if not urls:
        print("No public page changed; skipping IndexNow.")
        return 0
    if dry:
        print("Dry run: payload that would be POSTed to " + ENDPOINT)
        print(json.dumps({"host": HOST, "key": KEY, "keyLocation": KEY_LOCATION, "urlList": urls}, indent=2))
        return 0

    if http_status(KEY_LOCATION) != 200:
        print(f"IndexNow key file {KEY_LOCATION} is not returning 200; not submitting.")
        return 1
    if not wait_until_live(live, gone):
        return 1
    return post(urls)


if __name__ == "__main__":
    sys.exit(main())
