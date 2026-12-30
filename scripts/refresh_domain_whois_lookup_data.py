#!/usr/bin/env python3
"""Fetch the official IANA RDAP bootstrap directory for DNS domains.

Source (official, public, no API key): https://data.iana.org/rdap/dns.json

Writes tools/domain-whois-lookup/domain-whois-data.json, one entry per
top-level domain, and refreshes marked summary blocks in the page and its
listing cards. Domain registration records themselves are queried live by the
browser. If IANA fails or returns an implausible directory, the existing
snapshot is left unchanged.
Python 3 standard library only. Run weekly (or on demand) from anywhere:
  python3 scripts/refresh_domain_whois_lookup_data.py
"""
from __future__ import annotations

import argparse
import email.utils
import html
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import csp  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLUG = "domain-whois-lookup"
OUT_PATH = os.path.join(ROOT, "tools", SLUG, "domain-whois-data.json")
IANA_URL = "https://data.iana.org/rdap/dns.json"
UA = "PandaFederation-DomainWhois/1.0 (+https://pandafederation.com/tools/domain-whois-lookup/; mailto:support@pandafederation.com)"
POPULAR = "com net org ai app dev io uk ca au de fr co edu us gov xyz info biz eu nl in br".split()


class RefreshError(RuntimeError):
    def __init__(self, code: str, retry_after: int | None = None):
        self.payload = {
            "error_code": code,
            "retry_after_seconds": retry_after,
            "upstream_source": "data.iana.org",
        }
        super().__init__(json.dumps(self.payload))


def retry_delay(value: str | None, attempt: int, now: datetime | None = None) -> int:
    delay = 2 ** (attempt + 1)
    if value:
        value = value.strip()
        try:
            if value.isdigit():
                delay = max(delay, int(value))
            else:
                when = email.utils.parsedate_to_datetime(value)
                if when.tzinfo is None:
                    when = when.replace(tzinfo=timezone.utc)
                seconds = int((when - (now or datetime.now(timezone.utc))).total_seconds())
                delay = max(delay, seconds)
        except (TypeError, ValueError, OverflowError):
            pass
    return min(delay, 60)


def fetch_iana() -> dict:
    code, wait = "UPSTREAM_ERROR", None
    blocked_until: dict[str, float] = {}
    host_key = "data.iana.org|keyless"
    for attempt in range(4):
        remaining = blocked_until.get(host_key, 0) - time.monotonic()
        if remaining > 0:
            time.sleep(min(remaining, 60))
        wait = None
        req = urllib.request.Request(IANA_URL, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                data = json.loads(response.read().decode("utf-8"))
                if not isinstance(data, dict):
                    raise RefreshError("INVALID_RESPONSE")
                return data
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504):
                raise RefreshError(f"HTTP_{exc.code}") from None
            code = "RATE_LIMITED" if exc.code == 429 else f"HTTP_{exc.code}"
            wait = retry_delay(exc.headers.get("Retry-After") if exc.headers else None, attempt)
        except (urllib.error.URLError, TimeoutError, OSError):
            code = "NETWORK_ERROR"
            wait = retry_delay(None, attempt)
        except (json.JSONDecodeError, UnicodeDecodeError):
            code = "INVALID_RESPONSE"
            wait = retry_delay(None, attempt)
        if attempt < 3:
            print(f"[warn] IANA {code}; retrying in {wait}s", file=sys.stderr)
            blocked_until[host_key] = time.monotonic() + (wait or 0)
    raise RefreshError(code, wait)


def build_payload(data: dict, now: datetime) -> dict:
    services = data.get("services")
    publication = data.get("publication")
    if not isinstance(services, list) or not isinstance(publication, str):
        raise RefreshError("INVALID_BOOTSTRAP")
    try:
        datetime.fromisoformat(publication.replace("Z", "+00:00"))
    except ValueError:
        raise RefreshError("INVALID_BOOTSTRAP") from None
    entries: dict[str, dict] = {}
    enabled = set(csp.RDAP_HOSTS)
    for service in services:
        if not (isinstance(service, list) and len(service) == 2
                and all(isinstance(x, list) for x in service)):
            raise RefreshError("INVALID_BOOTSTRAP")
        tlds, urls = service
        valid = []
        for u in urls:
            if not isinstance(u, str):
                continue
            try:
                parts = urlsplit(u)
                port = parts.port
            except ValueError:
                continue
            if parts.scheme in ("http", "https") and parts.hostname and not parts.username and not port:
                valid.append(u if u.endswith("/") else u + "/")
        valid.sort(key=lambda u: not u.startswith("https://"))
        if not valid:
            continue
        base = valid[0]
        supported = base.startswith("https://") and urlsplit(base).hostname in enabled
        for raw in tlds:
            if not isinstance(raw, str):
                raise RefreshError("INVALID_BOOTSTRAP")
            try:
                tld = raw.strip().lower().encode("idna").decode("ascii")
            except UnicodeError:
                raise RefreshError("INVALID_BOOTSTRAP") from None
            if not re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)*", tld):
                raise RefreshError("INVALID_BOOTSTRAP")
            entry = {"tld": tld, "rdap": base, "supported": bool(supported)}
            if tld in entries and entries[tld] != entry:
                raise RefreshError("CONFLICTING_BOOTSTRAP")
            entries[tld] = entry
    items = [entries[k] for k in sorted(entries)]
    supported_items = [i for i in items if i["supported"]]
    if len(items) < 500 or len(supported_items) < 100 or not all(
        entries.get(t, {}).get("supported") for t in ("com", "net", "org")
    ):
        raise RefreshError("INCOMPLETE_BOOTSTRAP")
    return {
        "generatedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updated": now.astimezone(ZoneInfo("America/Phoenix")).date().isoformat(),
        "description": "IANA RDAP bootstrap directory mapping DNS top-level domains to official registry RDAP services.",
        "source": IANA_URL,
        "publication": publication,
        "totalCount": len(items),
        "supportedCount": len(supported_items),
        "supportedHosts": sorted(enabled),
        "items": items,
    }


def long_date(s: str) -> str:
    d = datetime.strptime(s, "%Y-%m-%d")
    return f"{d:%B} {d.day}, {d.year}"


def atomic_write(path: str, content: str) -> None:
    folder = os.path.dirname(path)
    os.makedirs(folder, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".refresh-", dir=folder)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(content)
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def summary_values(p: dict) -> dict[str, str]:
    return {
        "total": f"{p['totalCount']:,}",
        "supported": f"{p['supportedCount']:,}",
        "hosts": f"{len(p['supportedHosts']):,}",
        "publication": p["publication"][:10],
        "updated": p["updated"],
        "updatedLong": long_date(p["updated"]),
    }


def static_overview(p: dict) -> str:
    e = html.escape
    by_tld = {i["tld"]: i for i in p["items"]}
    rows = []
    for t in POPULAR:
        item = by_tld.get(t)
        if not item:
            state, server = "No RDAP service listed by IANA; use ICANN Lookup", "—"
        else:
            state = "Live lookup on this page" if item["supported"] else "RDAP listed; use ICANN Lookup"
            server = item["rdap"]
        rows.append(
            f'<tr><th scope="row">.{e(t)}</th><td>{e(state)}</td>'
            f"<td><code>{e(server)}</code></td></tr>"
        )
    return (
        '<div class="fr-table-wrap"><table class="fr-table"><caption>Coverage for common domain endings</caption>'
        '<thead><tr><th scope="col">Ending</th><th scope="col">Availability in this tool</th>'
        '<th scope="col">Official RDAP service</th></tr></thead><tbody>'
        + "".join(rows) + "</tbody></table></div>"
    )


def update_pages(p: dict) -> None:
    vals = summary_values(p)
    page = os.path.join(ROOT, "tools", SLUG, "index.html")
    paths = [page, os.path.join(ROOT, "index.html"), os.path.join(ROOT, "tools", "index.html")]
    span = re.compile(r'(<span\b[^>]*\bdata-whois="([A-Za-z]+)"[^>]*>)(.*?)(</span>)', re.S)
    for path in paths:
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            old = f.read()

        def repl(m: re.Match) -> str:
            key = m.group(2)
            if key not in vals:
                raise RuntimeError(f"unknown data-whois marker: {key}")
            return m.group(1) + html.escape(vals[key]) + m.group(4)

        new = span.sub(repl, old)
        if path == page:
            new = re.sub(
                r"(<!-- whois-overview -->).*?(<!-- /whois-overview -->)",
                lambda m: m.group(1) + "\n" + static_overview(p) + "\n" + m.group(2),
                new, flags=re.S,
            )
            new = re.sub(
                r'("dateModified"\s*:\s*")\d{4}-\d{2}-\d{2}(")',
                lambda m: m.group(1) + p["updated"] + m.group(2),
                new,
            )
        if new != old:
            atomic_write(path, new)


def main() -> int:
    ap = argparse.ArgumentParser(description="Refresh the IANA RDAP bootstrap directory.")
    ap.add_argument("--out", default=OUT_PATH, help="output JSON path")
    ap.add_argument("--no-pages", action="store_true", help="do not update HTML pages")
    ap.add_argument("--pages-only", action="store_true", help="update HTML pages from the existing snapshot")
    args = ap.parse_args()
    if args.pages_only:
        with open(OUT_PATH, encoding="utf-8") as f:
            update_pages(json.load(f))
        return 0
    try:
        payload = build_payload(fetch_iana(), datetime.now(timezone.utc))
        if os.path.exists(OUT_PATH):
            with open(OUT_PATH, encoding="utf-8") as f:
                previous = json.load(f)
            if payload["totalCount"] < previous.get("totalCount", 0) * 0.8:
                raise RefreshError("UNEXPECTED_DIRECTORY_DROP")
    except Exception as exc:
        detail = exc.payload if isinstance(exc, RefreshError) else {
            "error_code": "REFRESH_FAILED", "retry_after_seconds": None, "upstream_source": "data.iana.org"
        }
        print(f"[error] RDAP directory refresh failed: {json.dumps(detail)}; keeping existing snapshot.", file=sys.stderr)
        return 1
    atomic_write(args.out, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    if not args.no_pages and os.path.abspath(args.out) == os.path.abspath(OUT_PATH):
        update_pages(payload)
    print(f"Wrote {payload['totalCount']} endings ({payload['supportedCount']} supported) to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
