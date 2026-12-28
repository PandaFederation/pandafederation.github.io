#!/usr/bin/env python3
"""Health check, drift detector, tamper verifier, and self-healing repair loop
for the Panda Federation free site search (/site-guide/).

100% Python standard library (zero third-party dependencies).

Usage:
  Check a local checkout:
    python3 site_guide_health.py --site /path/to/site
  Check and auto-repair from trusted repo sources & verified git history:
    python3 site_guide_health.py --site /path/to/site --repair --changed-files-out /tmp/repaired.txt
  Verify live HTTPS deployment against the trusted local repo:
    python3 site_guide_health.py --site /path/to/site --live-url https://pandafederation.com
  Verify live HTTPS deployment with bounded GitHub Pages recovery on drift/outage:
    python3 site_guide_health.py --site . --live-url https://pandafederation.com --recover-live --github-repo owner/repo
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import site_guide  # noqa: E402

WIDGET_SNIPPET = '<!-- site-guide --><script defer src="/site-guide/site-guide.js"></script><!-- /site-guide -->\n'
WIDGET_RE = re.compile(r'<script[^>]+src=["\']/site-guide/site-guide\.js(?:\?[^"\']*)?["\'][^>]*>\s*</script>', re.I)
REQUIRED_FILES = (
    "site-guide.js",
    "site-guide.css",
    "knowledge.json",
    "knowledge.backup.json",
    "manifest.json",
)
MAX_GIT_HISTORY_SCAN = 200


def _sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def _public_pages_with_meta(site: str) -> list[tuple[str, str, str]]:
    """Return (rel_path, canonical_url, raw_html) for every public indexable HTML page."""
    out: list[tuple[str, str, str]] = []
    seen_urls: set[str] = set()
    rels = list(site_guide.discover_public_html(site))
    if os.path.isfile(os.path.join(site, "faq", "index.html")) and "faq/index.html" not in rels:
        rels.append("faq/index.html")
    for rel in rels:
        full = os.path.join(site, rel)
        try:
            raw = open(full, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        p = site_guide._PageParser()
        p.feed(raw)
        p.close()
        if p.noindex or p.private_page or not p.has_main:
            continue
        url = site_guide._canonical_path(p.canonical, site_guide._page_path(site, full))
        safe = site_guide.sanitize_url(url, allow_external=False)
        if not safe or safe in seen_urls:
            continue
        seen_urls.add(safe)
        out.append((rel, safe, raw))
    return out


def check_local(
    site: str,
    *,
    min_pages: int = 20,
    min_docs: int = 50,
    require_core: bool = True,
    baseline_path: str | None = None,
) -> dict:
    """Inspect local site-guide files, pinned widget baseline, manifest hashes, schema/security, and page drift."""
    sg_dir = os.path.join(site, "site-guide")
    bpath = baseline_path or site_guide.default_baseline_path(site)
    issues: list[dict] = []

    def add(code: str, severity: str, detail: str) -> None:
        issues.append({"code": code, "severity": severity, "detail": detail})

    if not os.path.isdir(sg_dir):
        add("MISSING_DIR", "critical", f"Missing directory: {sg_dir}")
        return {"ok": False, "issues": issues}

    for fname in REQUIRED_FILES:
        if not os.path.exists(os.path.join(sg_dir, fname)):
            add("MISSING_FILE", "critical", f"Missing site-guide/{fname}")

    # Load and verify separately pinned trusted widget baseline
    baseline, b_errs = site_guide.load_widget_baseline(bpath)
    if b_errs or baseline is None:
        code = "MISSING_BASELINE" if not os.path.exists(bpath) else "BAD_BASELINE"
        for err in b_errs:
            add(code, "critical", err)
    else:
        for fname in site_guide.WIDGET_ASSETS:
            fpath = os.path.join(sg_dir, fname)
            expected = baseline[fname]["sha256"]
            if os.path.exists(fpath):
                actual = site_guide.file_sha256(fpath)
                if actual != expected:
                    add(
                        "WIDGET_BASELINE_MISMATCH",
                        "critical",
                        f"site-guide/{fname} does not match pinned baseline "
                        f"(expected {expected[:12]}, got {actual[:12]})",
                    )

    # Load and verify manifest.json
    manifest = None
    manifest_path = os.path.join(sg_dir, "manifest.json")
    if os.path.exists(manifest_path):
        try:
            manifest = json.loads(open(manifest_path, encoding="utf-8").read())
            if not isinstance(manifest, dict) or not isinstance(manifest.get("files"), dict):
                add("BAD_MANIFEST", "critical", "manifest.json is missing required 'files' object")
                manifest = None
        except (OSError, ValueError) as e:
            add("BAD_MANIFEST", "critical", f"manifest.json parse error: {e}")
            manifest = None

    if manifest:
        for fname in ("site-guide.js", "site-guide.css", "knowledge.json", "knowledge.backup.json"):
            fpath = os.path.join(sg_dir, fname)
            meta = manifest["files"].get(fname)
            if not meta or not isinstance(meta.get("sha256"), str):
                add("MANIFEST_INCOMPLETE", "high", f"manifest.json missing hash entry for {fname}")
                continue
            if baseline and fname in baseline and meta["sha256"] != baseline[fname]["sha256"]:
                add(
                    "MANIFEST_BASELINE_MISMATCH",
                    "critical",
                    f"manifest.json hash for site-guide/{fname} ({meta['sha256'][:12]}) "
                    f"does not match pinned baseline ({baseline[fname]['sha256'][:12]})",
                )
            if os.path.exists(fpath):
                actual = site_guide.file_sha256(fpath)
                if actual != meta["sha256"]:
                    sev = "critical" if fname.endswith((".js", ".css")) else "high"
                    code = "ASSET_HASH_MISMATCH" if fname.endswith((".js", ".css")) else "INDEX_HASH_MISMATCH"
                    add(code, sev, f"SHA-256 mismatch for site-guide/{fname} (expected {meta['sha256'][:12]}, got {actual[:12]})")

    # Validate knowledge.json and knowledge.backup.json
    primary_data = None
    for fname in ("knowledge.json", "knowledge.backup.json"):
        fpath = os.path.join(sg_dir, fname)
        if not os.path.exists(fpath):
            continue
        try:
            data = json.loads(open(fpath, encoding="utf-8").read())
        except (OSError, ValueError) as e:
            add("CORRUPT_INDEX", "critical", f"site-guide/{fname} is not valid JSON: {e}")
            continue
        errs = site_guide.validate_index(
            data,
            min_pages=min_pages,
            min_docs=min_docs,
            require_core=require_core,
            allow_shrink=True,
        )
        for err in errs:
            add("INVALID_INDEX", "critical", f"site-guide/{fname}: {err}")
        if fname == "knowledge.json" and not errs:
            primary_data = data

    # Compare public HTML pages against index coverage + widget tag presence
    public_pages = _public_pages_with_meta(site)
    public_urls = {url for _, url, _ in public_pages}

    for rel, url, raw in public_pages:
        if not WIDGET_RE.search(raw):
            add("MISSING_WIDGET_TAG", "medium", f"{rel} ({url}) is missing the /site-guide/site-guide.js script tag")

    if primary_data:
        indexed_site_urls = {
            d["url"] for d in primary_data.get("docs", [])
            if "#" not in d.get("url", "") and not d.get("external")
        }
        missing_from_index = sorted(public_urls - indexed_site_urls)
        stale_in_index = sorted(indexed_site_urls - public_urls)
        for u in missing_from_index:
            add("DRIFT_MISSING_PAGE", "high", f"Public page {u} is missing from knowledge.json")
        for u in stale_in_index:
            add("DRIFT_STALE_PAGE", "high", f"Index still contains deleted or non-public page {u}")

        if manifest and manifest.get("contentSha256") != primary_data.get("contentSha256"):
            add("MANIFEST_DRIFT", "high", "manifest.json contentSha256 does not match knowledge.json")

    return {
        "ok": len(issues) == 0,
        "public_page_count": len(public_pages),
        "doc_count": len(primary_data["docs"]) if primary_data else 0,
        "issues": issues,
    }


def _git_show_bytes(site: str, rev: str, rel_path: str) -> bytes | None:
    res = subprocess.run(
        ["git", "-C", site, "show", f"{rev}:{rel_path}"],
        capture_output=True,
    )
    if res.returncode != 0:
        return None
    return res.stdout


def _git_restore_verified_asset(site: str, rel_path: str, expected_sha256: str) -> tuple[bool, str]:
    """Restore a widget asset only from a git revision whose blob matches expected_sha256.

    Checks HEAD first, then walks git history (up to MAX_GIT_HISTORY_SCAN commits)
    so even committed corruption can be rolled back to the latest verified good blob.
    """
    if not os.path.isdir(os.path.join(site, ".git")):
        return False, "not a git repository"

    full_path = os.path.join(site, rel_path)

    # 1. Try HEAD first (fast path for working-tree tampering)
    blob = _git_show_bytes(site, "HEAD", rel_path)
    if blob is not None and _sha256_bytes(blob) == expected_sha256:
        site_guide._atomic_write_bytes(full_path, blob, mode=0o644)
        return True, "HEAD"

    # 2. Walk git history for the most recent commit matching the pinned baseline hash
    log = subprocess.run(
        ["git", "-C", site, "log", f"-n{MAX_GIT_HISTORY_SCAN}", "--format=%H", "--", rel_path],
        capture_output=True,
        text=True,
    )
    if log.returncode != 0:
        return False, "git log failed"

    for rev in [r.strip() for r in log.stdout.splitlines() if r.strip()]:
        blob = _git_show_bytes(site, rev, rel_path)
        if blob is not None and _sha256_bytes(blob) == expected_sha256:
            site_guide._atomic_write_bytes(full_path, blob, mode=0o644)
            return True, rev[:12]

    return False, f"no commit in last {MAX_GIT_HISTORY_SCAN} revisions matched pinned sha256 {expected_sha256[:12]}"


def _file_sig(path: str) -> str | None:
    if not os.path.exists(path):
        return None
    return site_guide.file_sha256(path)


def repair_local(
    site: str,
    *,
    min_pages: int = 20,
    min_docs: int = 50,
    require_core: bool = True,
    allow_shrink: bool = False,
    baseline_path: str | None = None,
) -> dict:
    """Self-healing repair from trusted repository sources and verified git history.

    Never restores an unverified or compromised backup or widget; always verifies
    widget assets against the separately pinned baseline (rolling back through git
    history if HEAD itself was corrupted), rebuilds the index cleanly from trusted
    site HTML + catalog sources, and records the exact repo-relative files modified.
    """
    actions: list[str] = []
    changed_files: set[str] = set()
    sg_dir = os.path.join(site, "site-guide")
    bpath = baseline_path or site_guide.default_baseline_path(site)
    os.makedirs(sg_dir, exist_ok=True)

    pre = check_local(
        site,
        min_pages=min_pages,
        min_docs=min_docs,
        require_core=require_core,
        baseline_path=bpath,
    )
    if pre["ok"]:
        return {"repaired": False, "actions": [], "changed_files": [], "after": pre}

    # 1. Verify widget assets against pinned baseline; restore from verified git history if needed
    baseline, b_errs = site_guide.load_widget_baseline(bpath)
    if b_errs or baseline is None:
        actions.append("ALERT: Cannot verify widget assets (baseline invalid): " + "; ".join(b_errs))
    else:
        for fname in site_guide.WIDGET_ASSETS:
            rel_asset = f"site-guide/{fname}"
            full_asset = os.path.join(site, rel_asset)
            expected = baseline[fname]["sha256"]
            before = _file_sig(full_asset)
            if before != expected:
                restored, detail = _git_restore_verified_asset(site, rel_asset, expected)
                if restored:
                    after = _file_sig(full_asset)
                    if after != before:
                        changed_files.add(rel_asset)
                    actions.append(f"Restored verified {rel_asset} from git commit {detail}")
                else:
                    actions.append(f"ALERT: Could not auto-restore {rel_asset} ({detail})")

    # 2. Inject widget script tag on any public HTML page missing it
    for rel, url, raw in _public_pages_with_meta(site):
        if not WIDGET_RE.search(raw) and "</body>" in raw:
            full = os.path.join(site, rel)
            before = _file_sig(full)
            updated = raw.replace("</body>", WIDGET_SNIPPET + "</body>", 1)
            site_guide._atomic_write_text(full, updated, mode=0o644)
            if _file_sig(full) != before:
                changed_files.add(rel.replace(os.sep, "/"))
            actions.append(f"Injected site-guide script tag into {rel}")

    # 3. Rebuild knowledge.json, knowledge.backup.json, and manifest.json cleanly from trusted source
    gen_files = ("site-guide/knowledge.json", "site-guide/knowledge.backup.json", "site-guide/manifest.json")
    before_gen = {rel: _file_sig(os.path.join(site, rel)) for rel in gen_files}

    ok, errs, _ = site_guide.build_and_publish(
        site,
        sg_dir,
        min_pages=min_pages,
        min_docs=min_docs,
        require_core=require_core,
        allow_shrink=allow_shrink,
        baseline_path=bpath,
    )
    for rel in gen_files:
        if _file_sig(os.path.join(site, rel)) != before_gen[rel]:
            changed_files.add(rel)

    if ok:
        actions.append("Rebuilt and re-verified knowledge.json, knowledge.backup.json, and manifest.json")
    else:
        actions.append("FAILED to rebuild index: " + "; ".join(errs))

    after = check_local(
        site,
        min_pages=min_pages,
        min_docs=min_docs,
        require_core=require_core,
        baseline_path=bpath,
    )
    return {
        "repaired": len(actions) > 0,
        "actions": actions,
        "changed_files": sorted(changed_files),
        "after": after,
    }


def check_live(
    base_url: str,
    *,
    trusted_site: str | None = None,
    baseline_path: str | None = None,
    min_pages: int = 20,
    min_docs: int = 50,
) -> dict:
    """Verify live deployed HTTPS /site-guide/ assets, hashes, and widget presence.

    When trusted_site is provided, also compares every live file directly against
    the trusted local repo checkout and pinned widget baseline to detect stale or
    diverged live deployments.
    """
    base = base_url.rstrip("/")
    issues: list[dict] = []

    def add(code: str, severity: str, detail: str) -> None:
        issues.append({"code": code, "severity": severity, "detail": detail})

    trusted_hashes: dict[str, str] = {}
    trusted_manifest: dict | None = None
    trusted_baseline: dict[str, dict] | None = None

    if trusted_site:
        bpath = baseline_path or site_guide.default_baseline_path(trusted_site)
        tb, b_errs = site_guide.load_widget_baseline(bpath)
        if b_errs or tb is None:
            for e in b_errs:
                add("TRUSTED_BASELINE_INVALID", "critical", e)
        else:
            trusted_baseline = tb

        sg_dir = os.path.join(trusted_site, "site-guide")
        for fname in REQUIRED_FILES:
            fpath = os.path.join(sg_dir, fname)
            if os.path.exists(fpath):
                trusted_hashes[fname] = site_guide.file_sha256(fpath)
            else:
                add("TRUSTED_REPO_MISSING", "critical", f"Trusted repo missing site-guide/{fname}")
        mpath = os.path.join(sg_dir, "manifest.json")
        if os.path.exists(mpath):
            try:
                trusted_manifest = json.loads(open(mpath, encoding="utf-8").read())
            except (OSError, ValueError) as e:
                add("TRUSTED_REPO_BAD_MANIFEST", "critical", f"Trusted repo manifest.json invalid: {e}")

    def fetch(path: str) -> bytes | None:
        url = base + path
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "PandaFederation-SiteGuide-Health/2.0",
                "Cache-Control": "no-cache",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                if resp.status != 200:
                    add("LIVE_HTTP", "critical", f"{url} returned HTTP {resp.status}")
                    return None
                return resp.read()
        except Exception as e:
            add("LIVE_FETCH", "critical", f"Failed to fetch {url}: {e}")
            return None

    home = fetch("/")
    if home is not None and not WIDGET_RE.search(home.decode("utf-8", errors="replace")):
        add("LIVE_MISSING_WIDGET", "critical", f"{base}/ does not include /site-guide/site-guide.js")

    m_raw = fetch("/site-guide/manifest.json")
    manifest = None
    if m_raw is not None:
        if "manifest.json" in trusted_hashes:
            got_m = _sha256_bytes(m_raw)
            if got_m != trusted_hashes["manifest.json"]:
                add(
                    "LIVE_DRIFT_FROM_REPO",
                    "critical",
                    f"Live manifest.json differs from trusted repo (repo {trusted_hashes['manifest.json'][:12]}, live {got_m[:12]})",
                )
        try:
            manifest = json.loads(m_raw.decode("utf-8"))
        except ValueError as e:
            add("LIVE_BAD_MANIFEST", "critical", f"Live manifest.json invalid JSON: {e}")

    if manifest and trusted_manifest:
        if manifest.get("contentSha256") != trusted_manifest.get("contentSha256"):
            add(
                "LIVE_DRIFT_FROM_REPO",
                "critical",
                f"Live contentSha256 ({str(manifest.get('contentSha256'))[:12]}) differs from trusted repo "
                f"({str(trusted_manifest.get('contentSha256'))[:12]})",
            )

    for fname in ("site-guide.js", "site-guide.css", "knowledge.json", "knowledge.backup.json"):
        raw = fetch(f"/site-guide/{fname}")
        if raw is None:
            continue
        got = _sha256_bytes(raw)
        if trusted_baseline and fname in trusted_baseline:
            pin = trusted_baseline[fname]["sha256"]
            if got != pin:
                add(
                    "LIVE_BASELINE_MISMATCH",
                    "critical",
                    f"Live {fname} does not match pinned baseline (expected {pin[:12]}, got {got[:12]})",
                )
        if fname in trusted_hashes and got != trusted_hashes[fname]:
            add(
                "LIVE_DRIFT_FROM_REPO",
                "critical",
                f"Live {fname} differs from trusted repo (repo {trusted_hashes[fname][:12]}, live {got[:12]})",
            )
        if manifest and isinstance(manifest.get("files"), dict) and fname in manifest["files"]:
            exp = manifest["files"][fname].get("sha256")
            if exp and got != exp:
                add("LIVE_HASH_MISMATCH", "critical", f"Live {fname} SHA-256 mismatch (expected {exp[:12]}, got {got[:12]})")
        if fname.endswith(".json"):
            try:
                data = json.loads(raw.decode("utf-8"))
                for err in site_guide.validate_index(data, min_pages=min_pages, min_docs=min_docs, allow_shrink=True):
                    add("LIVE_INVALID_INDEX", "critical", f"Live {fname}: {err}")
            except ValueError as e:
                add("LIVE_CORRUPT_INDEX", "critical", f"Live {fname} invalid JSON: {e}")

    return {"ok": len(issues) == 0, "issues": issues}


def _git_head_sha(site: str) -> str | None:
    if not site or not os.path.isdir(os.path.join(site, ".git")):
        return None
    res = subprocess.run(["git", "-C", site, "rev-parse", "HEAD"], capture_output=True, text=True)
    return res.stdout.strip() if res.returncode == 0 else None


def _parse_iso_utc(ts: str | None) -> datetime.datetime | None:
    if not ts or not isinstance(ts, str):
        return None
    try:
        return datetime.datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


def _github_api_json(method: str, url: str, token: str) -> tuple[int, dict | None, str]:
    req = urllib.request.Request(
        url,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "PandaFederation-SiteGuide-Health/2.0",
            "X-GitHub-Api-Version": "2022-11-28",
        },
        data=b"" if method == "POST" else None,
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            try:
                return resp.status, json.loads(body) if body else {}, ""
            except ValueError:
                return resp.status, None, body[:200]
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace") if e.fp else ""
        return e.code, None, body[:200]
    except Exception as e:
        return 0, None, str(e)


def recover_live_pages(
    base_url: str,
    *,
    trusted_site: str,
    github_repo: str,
    github_token: str | None = None,
    api_base: str = "https://api.github.com",
    cooldown_minutes: int = 15,
    poll_seconds: int = 180,
    poll_interval: int = 20,
    min_pages: int = 20,
    min_docs: int = 50,
    baseline_path: str | None = None,
) -> dict:
    """Safe, bounded live recovery via the GitHub Pages Builds API.

    Never creates empty commits and never loops:
    - Checks latest Pages build first; if already building/queued, waits instead of re-triggering.
    - Enforces a cooldown if HEAD was already built/errored recently.
    - Triggers at most ONE Pages rebuild via POST /repos/{repo}/pages/builds.
    - Polls check_live(base_url, trusted_site=trusted_site) up to poll_seconds.
    """
    token = github_token if github_token is not None else os.environ.get("GITHUB_TOKEN", "")
    if not token or not github_repo:
        return {
            "ok": False,
            "triggered": False,
            "reason": "missing_github_token_or_repo",
            "detail": "GITHUB_TOKEN and --github-repo are required for bounded Pages rebuild recovery",
        }

    api = api_base.rstrip("/")
    head_sha = _git_head_sha(trusted_site)
    latest_url = f"{api}/repos/{github_repo}/pages/builds/latest"
    status_code, latest, err_text = _github_api_json("GET", latest_url, token)

    already_building = False
    if status_code == 200 and isinstance(latest, dict):
        b_status = str(latest.get("status") or "").lower()
        b_commit = str(latest.get("commit") or "")
        b_time = _parse_iso_utc(latest.get("updated_at") or latest.get("created_at"))
        if b_status in ("building", "queued"):
            already_building = True
        elif head_sha and b_commit == head_sha and b_time is not None:
            age = (datetime.datetime.now(datetime.timezone.utc) - b_time).total_seconds()
            if age < cooldown_minutes * 60:
                return {
                    "ok": False,
                    "triggered": False,
                    "reason": "cooldown_active",
                    "detail": (
                        f"Pages already ran for HEAD {head_sha[:12]} ({b_status}) "
                        f"{int(age)}s ago (< {cooldown_minutes}m cooldown); refusing to loop"
                    ),
                }

    triggered = False
    if not already_building:
        post_url = f"{api}/repos/{github_repo}/pages/builds"
        p_code, _, p_err = _github_api_json("POST", post_url, token)
        if p_code not in (200, 201, 202):
            return {
                "ok": False,
                "triggered": False,
                "reason": f"api_http_{p_code}",
                "detail": f"POST {post_url} failed (HTTP {p_code}): {p_err}",
            }
        triggered = True

    deadline = time.monotonic() + max(0, poll_seconds)
    last_live: dict = {"ok": False, "issues": []}
    attempts = 0
    while True:
        attempts += 1
        last_live = check_live(
            base_url,
            trusted_site=trusted_site,
            baseline_path=baseline_path,
            min_pages=min_pages,
            min_docs=min_docs,
        )
        if last_live["ok"]:
            return {
                "ok": True,
                "triggered": triggered,
                "waited_for_existing_build": already_building,
                "attempts": attempts,
                "live": last_live,
            }
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            break
        time.sleep(min(poll_interval, remaining))

    return {
        "ok": False,
        "triggered": triggered,
        "waited_for_existing_build": already_building,
        "attempts": attempts,
        "reason": "timeout_still_unhealthy",
        "live": last_live,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Health check & self-healing repair for /site-guide/.")
    ap.add_argument("--site", help="Local site checkout directory to check (also used as trusted repo for --live-url)")
    ap.add_argument("--baseline", default=None, help="Path to pinned widget baseline JSON")
    ap.add_argument("--repair", action="store_true", help="Attempt self-healing repair on local site")
    ap.add_argument("--changed-files-out", default=None, help="Write repo-relative paths modified by --repair to this file")
    ap.add_argument("--live-url", help="Live HTTPS base URL to verify (e.g. https://pandafederation.com)")
    ap.add_argument("--recover-live", action="store_true", help="Trigger bounded GitHub Pages rebuild if live check fails")
    ap.add_argument("--github-repo", default=os.environ.get("GITHUB_REPOSITORY", ""), help="GitHub owner/repo for Pages rebuild API")
    ap.add_argument("--api-base", default="https://api.github.com", help="GitHub API base URL")
    ap.add_argument("--cooldown-minutes", type=int, default=15, help="Minimum minutes between Pages rebuilds for same HEAD")
    ap.add_argument("--poll-seconds", type=int, default=180, help="Max seconds to poll live site during recovery")
    ap.add_argument("--poll-interval", type=int, default=20, help="Seconds between live polls during recovery")
    ap.add_argument("--min-pages", type=int, default=20)
    ap.add_argument("--min-docs", type=int, default=50)
    ap.add_argument("--no-core-check", action="store_true")
    ap.add_argument("--allow-shrink", action="store_true")
    ap.add_argument("--json", action="store_true", help="Emit JSON output")
    a = ap.parse_args()

    if not a.site and not a.live_url:
        ap.error("Specify --site and/or --live-url")

    report: dict = {"ok": True}
    local_ok = True
    if a.site:
        if a.repair:
            res = repair_local(
                a.site,
                min_pages=a.min_pages,
                min_docs=a.min_docs,
                require_core=not a.no_core_check,
                allow_shrink=a.allow_shrink,
                baseline_path=a.baseline,
            )
            report["local"] = res
            if a.changed_files_out:
                site_guide._atomic_write_text(
                    a.changed_files_out,
                    "\n".join(res["changed_files"]) + ("\n" if res["changed_files"] else ""),
                    mode=0o644,
                )
            if not res["after"]["ok"]:
                report["ok"] = False
                local_ok = False
        else:
            res = check_local(
                a.site,
                min_pages=a.min_pages,
                min_docs=a.min_docs,
                require_core=not a.no_core_check,
                baseline_path=a.baseline,
            )
            report["local"] = res
            if not res["ok"]:
                report["ok"] = False
                local_ok = False

    if a.live_url:
        live = check_live(
            a.live_url,
            trusted_site=a.site,
            baseline_path=a.baseline,
            min_pages=a.min_pages,
            min_docs=a.min_docs,
        )
        report["live"] = live
        if not live["ok"]:
            if a.recover_live and a.site and local_ok:
                rec = recover_live_pages(
                    a.live_url,
                    trusted_site=a.site,
                    github_repo=a.github_repo,
                    api_base=a.api_base,
                    cooldown_minutes=a.cooldown_minutes,
                    poll_seconds=a.poll_seconds,
                    poll_interval=a.poll_interval,
                    min_pages=a.min_pages,
                    min_docs=a.min_docs,
                    baseline_path=a.baseline,
                )
                report["live_recovery"] = rec
                if rec.get("ok"):
                    report["live"] = rec.get("live", live)
                else:
                    report["ok"] = False
            else:
                report["ok"] = False

    if a.json:
        print(json.dumps(report, indent=2))
    else:
        if a.site:
            loc = report["local"]
            if a.repair:
                for act in loc["actions"]:
                    print("REPAIR:", act)
                if loc["changed_files"]:
                    print("CHANGED_FILES:", ", ".join(loc["changed_files"]))
                loc = loc["after"]
            status = "OK" if loc["ok"] else f"FAILED ({len(loc['issues'])} issue(s))"
            print(f"Local site-guide health: {status} (pages={loc.get('public_page_count', 0)}, docs={loc.get('doc_count', 0)})")
            for iss in loc["issues"]:
                print(f"  [{iss['severity'].upper()}] {iss['code']}: {iss['detail']}")
        if a.live_url:
            if "live_recovery" in report:
                rec = report["live_recovery"]
                print(f"Live recovery: ok={rec.get('ok')} triggered={rec.get('triggered')} reason={rec.get('reason', 'recovered')}")
                if rec.get("detail"):
                    print(f"  {rec['detail']}")
            lv = report["live"]
            status = "OK" if lv["ok"] else f"FAILED ({len(lv['issues'])} issue(s))"
            print(f"Live site-guide health: {status}")
            for iss in lv["issues"]:
                print(f"  [{iss['severity'].upper()}] {iss['code']}: {iss['detail']}")

    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
