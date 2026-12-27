#!/usr/bin/env python3
"""Fetch US federal rules, comment deadlines and presidential documents from the official Federal Register API.

Source (official, unauthenticated US federal public API):
  - FederalRegister.gov API v1: https://www.federalregister.gov/api/v1/documents.json
  - Agency hierarchy:           https://www.federalregister.gov/api/v1/agencies.json

The snapshot is the deduplicated union of four complete queries:
  1. every document whose recorded comment period closes today or later;
  2. every document whose recorded effective date is today or later;
  3. every rule and proposed rule published in the last 30 days;
  4. every presidential document published in the last 90 days.

Writes tools/federal-register/federal-register-data.json and refreshes the marked
summary blocks in the page and its listing cards, if the page already exists.
Python 3 standard library only. Run weekly (or on demand) from anywhere:
  python3 scripts/refresh_federal_register_data.py
"""
from __future__ import annotations

import argparse
import gzip
import html
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "tools", "federal-register", "federal-register-data.json")
UA = "PandaFederation-FederalRegister/1.0 (+https://pandafederation.com)"
API = "https://www.federalregister.gov/api/v1/documents.json"
AGENCIES_API = "https://www.federalregister.gov/api/v1/agencies.json"
ROWS = 1000
FIELDS = [
    "document_number", "title", "type", "subtype", "abstract", "agencies",
    "publication_date", "effective_on", "comments_close_on", "docket_ids",
    "regulation_id_numbers", "html_url", "pdf_url", "significant", "action",
    "dates", "citation", "topics", "cfr_references", "executive_order_number",
]
TAG_RE = re.compile(r"</?(?:a|abbr|b|br|div|em|i|li|ol|p|span|strong|sub|sup|u|ul)(?:\s[^>]*)?/?>", re.I)


def _get_json(url: str, timeout: int = 90):
    last: Exception | None = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(
                url, headers={"User-Agent": UA, "Accept": "application/json", "Accept-Encoding": "gzip"}
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                if resp.headers.get("Content-Encoding", "").lower() == "gzip":
                    raw = gzip.decompress(raw)
                return json.loads(raw.decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
            last = exc
            if isinstance(exc, urllib.error.HTTPError) and exc.code not in (429, 500, 502, 503, 504):
                raise
            if attempt < 3:
                time.sleep(2 ** (attempt + 1))
    raise RuntimeError(f"request failed after retries: {last}")


def _clean(s: object) -> str:
    txt = html.unescape(TAG_RE.sub(" ", str(s or "")))
    return " ".join(txt.split())


def _ymd(s: object) -> str:
    txt = str(s or "").strip()
    return txt if re.fullmatch(r"\d{4}-\d{2}-\d{2}", txt) else ""


def _safe_url(s: object, hosts: tuple[str, ...]) -> str:
    txt = str(s or "").strip()
    p = urllib.parse.urlsplit(txt)
    return txt if p.scheme == "https" and p.hostname in hosts else ""


def fetch_query(name: str, conditions: list[tuple[str, str]]) -> tuple[list[dict], int]:
    """Read every page of one query; fail rather than return a partial result."""
    params = [("per_page", str(ROWS)), ("order", "oldest")] + conditions + [("fields[]", f) for f in FIELDS]
    url = API + "?" + urllib.parse.urlencode(params)
    docs: dict[str, dict] = {}
    expected = 0
    for _page in range(30):
        data = _get_json(url)
        if not isinstance(data, dict) or data.get("errors"):
            raise RuntimeError(f"{name}: unexpected API response")
        expected = int(data.get("count") or 0)
        for d in data.get("results") or []:
            num = str(d.get("document_number") or "")
            if num:
                docs[num] = d
        nxt = data.get("next_page_url")
        if not nxt:
            break
        p = urllib.parse.urlsplit(nxt)
        if p.scheme != "https" or p.hostname != "www.federalregister.gov":
            raise RuntimeError(f"{name}: unexpected pagination URL")
        url = nxt
        time.sleep(0.3)
    else:
        raise RuntimeError(f"{name}: too many pages")
    if len(docs) != expected:
        raise RuntimeError(f"{name}: incomplete fetch ({len(docs)} of {expected})")
    print(f"[ok] {name}: {len(docs)} documents")
    return list(docs.values()), expected


def load_agencies() -> dict[int, dict]:
    data = _get_json(AGENCIES_API)
    if not isinstance(data, list) or not data:
        raise RuntimeError("agency list is empty")
    return {a["id"]: a for a in data if a.get("id") is not None}


def normalize(d: dict, agencies: dict[int, dict], by_name: dict[str, dict]) -> dict | None:
    num = _clean(d.get("document_number"))
    title = _clean(d.get("title"))
    url = _safe_url(d.get("html_url"), ("www.federalregister.gov", "federalregister.gov"))
    if not num or not title or not url:
        return None
    names: list[str] = []
    parents: list[str] = []
    for a in d.get("agencies") or []:
        name = _clean(a.get("name"))
        meta = agencies.get(a.get("id")) if a.get("id") is not None else None
        if not name:
            raw = _clean(a.get("raw_name")).strip(" `;,")
            meta = by_name.get(raw.casefold())
            # "DEPARTMENT OF HOMELAND SECURITY" is listed by FederalRegister.gov
            # as "Homeland Security Department".
            dep = re.fullmatch(r"(?:u\.?s\.? )?department of (.+)", raw.casefold())
            if not meta and dep:
                meta = by_name.get(dep.group(1) + " department")
            name = _clean(meta.get("name")) if meta else raw
        if name and name not in names:
            names.append(name)
        seen: set[int] = set()
        while meta and meta.get("parent_id") is not None and meta["parent_id"] not in seen:
            pid = meta["parent_id"]
            seen.add(pid)
            meta = agencies.get(pid)
            if meta:
                parent = _clean(meta.get("name"))
                if parent and parent not in parents:
                    parents.append(parent)
    cfr: list[str] = []
    for c in d.get("cfr_references") or []:
        if c.get("title") is None:
            continue
        ref = f"{c['title']} CFR"
        if c.get("part"):
            ref += f" {c['part']}"
        if ref not in cfr:
            cfr.append(ref)
    rins = []
    for r in d.get("regulation_id_numbers") or []:
        val = r.get("regulation_id_number") if isinstance(r, dict) else r
        if val:
            rins.append(_clean(val))
    return {
        "id": num,
        "title": title,
        "type": _clean(d.get("type")),
        "subtype": _clean(d.get("subtype")),
        "agencies": names,
        "parents": [p for p in parents if p not in names],
        "published": _ymd(d.get("publication_date")),
        "effective": _ymd(d.get("effective_on")),
        "comments": _ymd(d.get("comments_close_on")),
        "significant": d.get("significant") is True,
        "action": _clean(d.get("action")),
        "dates": _clean(d.get("dates")),
        "abstract": _clean(d.get("abstract")),
        "citation": _clean(d.get("citation")),
        "dockets": [_clean(x) for x in d.get("docket_ids") or [] if _clean(x)],
        "rins": rins,
        "cfr": cfr,
        "topics": [_clean(x) for x in d.get("topics") or [] if _clean(x)],
        "eo": _clean(d.get("executive_order_number")),
        "url": url,
        "pdf": _safe_url(d.get("pdf_url"), ("www.govinfo.gov", "govinfo.gov", "www.federalregister.gov")),
    }


def _atomic_write(path: str, text: str) -> None:
    directory = os.path.dirname(path)
    os.makedirs(directory, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".fr-", suffix=".tmp", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def long_date(ymd: str) -> str:
    dt = datetime.strptime(ymd, "%Y-%m-%d")
    return f"{dt.strftime('%B')} {dt.day}, {dt.year}"


def summary_values(p: dict) -> dict[str, str]:
    c = p["counts"]
    return {
        "total": f"{p['totalCount']:,}",
        "comments": f"{c['comments']:,}",
        "effective": f"{c['effective']:,}",
        "rules": f"{c['rules']:,}",
        "proposed": f"{c['proposed']:,}",
        "presidential": f"{c['presidential']:,}",
        "significant": f"{c['significant']:,}",
        "agencies": f"{c['agencies']:,}",
        "updated": p["updated"],
        "updatedLong": long_date(p["updated"]),
        "recentSince": long_date(p["windows"]["recentSince"]),
        "presidentialSince": long_date(p["windows"]["presidentialSince"]),
    }


def static_overview(p: dict) -> str:
    """Crawlable, no-JavaScript overview generated from the same snapshot."""
    items = p["items"]
    today = p["updated"]
    e = html.escape

    def link(it: dict) -> str:
        return f'<a href="{e(it["url"], quote=True)}" rel="noopener">{e(it["title"])}</a>'

    def agency(it: dict) -> str:
        return e(", ".join(it["agencies"]) or "Not listed")

    months: dict[str, list[dict]] = {}
    for it in items:
        if it["type"] == "Rule" and it["effective"] >= today:
            months.setdefault(it["effective"][:7], []).append(it)
    month_rows = []
    for m in sorted(months)[:8]:
        label = datetime.strptime(m + "-01", "%Y-%m-%d").strftime("%B %Y")
        group = months[m]
        month_rows.append(
            f'<tr><th scope="row">{label}</th><td>{len(group):,}</td>'
            f'<td>{sum(1 for x in group if x["significant"]):,}</td></tr>'
        )
    agency_counts: Counter = Counter()
    for it in items:
        agency_counts.update(set(it["agencies"]) | set(it["parents"]))
    agency_rows = []
    for name, n in sorted(agency_counts.items(), key=lambda x: (-x[1], x[0]))[:12]:
        group = [it for it in items if name in it["agencies"] or name in it["parents"]]
        agency_rows.append(
            f'<tr><th scope="row">{e(name)}</th><td>{n:,}</td>'
            f'<td>{sum(1 for x in group if x["comments"] >= today):,}</td>'
            f'<td>{sum(1 for x in group if x["type"] == "Rule" and x["effective"] >= today):,}</td></tr>'
        )
    upcoming = sorted(
        (it for it in items if it["type"] == "Rule" and it["effective"] >= today),
        key=lambda x: (not x["significant"], x["effective"], x["title"]),
    )[:10]
    closing = sorted(
        (it for it in items if it["type"] == "Proposed Rule" and it["comments"] >= today),
        key=lambda x: (x["comments"], not x["significant"], x["title"]),
    )[:10]

    def table(caption: str, heads: list[str], rows: list[str]) -> str:
        h = "".join(f'<th scope="col">{e(x)}</th>' for x in heads)
        return (
            '<div class="fr-table-wrap"><table class="fr-table">'
            f"<caption>{e(caption)}</caption><thead><tr>{h}</tr></thead>"
            f"<tbody>{''.join(rows)}</tbody></table></div>"
        )

    rule_rows = [
        f'<tr><td>{e(long_date(it["effective"]))}</td><td>{link(it)}</td><td>{agency(it)}</td>'
        f'<td>{"Yes" if it["significant"] else "—"}</td></tr>'
        for it in upcoming
    ]
    close_rows = [
        f'<tr><td>{e(long_date(it["comments"]))}</td><td>{link(it)}</td><td>{agency(it)}</td></tr>'
        for it in closing
    ]
    parts = [
        f'<p class="fr-muted">Figures below describe the snapshot taken {e(long_date(today))}.</p>',
        '<div class="fr-two">',
        table("Final rules by upcoming effective month", ["Effective month", "Final rules", "Marked significant"], month_rows),
        table("Agencies with the most documents in this snapshot", ["Agency (including subagencies)", "Documents", "Open comments", "Upcoming final rules"], agency_rows),
        "</div>",
        '<p class="fr-muted">A document can name more than one agency, and subagencies are counted under their parent departments, so agency rows overlap.</p>',
        table("Upcoming final rules: significant rules first, then earliest effective dates", ["Effective", "Document", "Agency", "Significant"], rule_rows),
        table("Proposed rules with the earliest comment deadlines at the time of the snapshot", ["Comments close", "Document", "Agency"], close_rows),
    ]
    return "\n".join(parts)


def update_pages(p: dict) -> None:
    """Keep crawlable HTML counts and overview tables in sync with the snapshot."""
    vals = summary_values(p)
    page = os.path.join(ROOT, "tools", "federal-register", "index.html")
    paths = [page, os.path.join(ROOT, "index.html"), os.path.join(ROOT, "tools", "index.html")]
    span = re.compile(r'(<span\b[^>]*\bdata-fr="([A-Za-z]+)"[^>]*>)(.*?)(</span>)', re.S)
    for path in paths:
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            old = f.read()

        def repl(m: re.Match) -> str:
            key = m.group(2)
            if key not in vals:
                raise RuntimeError(f"unknown data-fr marker: {key}")
            return m.group(1) + html.escape(vals[key]) + m.group(4)

        new = span.sub(repl, old)
        if path == page:
            new = re.sub(
                r"(<!-- fr-overview -->).*?(<!-- /fr-overview -->)",
                lambda m: m.group(1) + "\n" + static_overview(p) + "\n" + m.group(2),
                new,
                flags=re.S,
            )
            new = re.sub(
                r'("dateModified"\s*:\s*")\d{4}-\d{2}-\d{2}(")',
                lambda m: m.group(1) + p["updated"] + m.group(2),
                new,
            )
        if new != old:
            _atomic_write(path, new)


def main() -> int:
    ap = argparse.ArgumentParser(description="Refresh the Federal Register snapshot.")
    ap.add_argument("--out", default=OUT_PATH, help="output JSON path")
    ap.add_argument("--no-pages", action="store_true", help="do not update HTML pages")
    args = ap.parse_args()

    now = datetime.now(timezone.utc)
    day = now.astimezone(ZoneInfo("America/Phoenix")).date()
    today = day.isoformat()
    recent = (day - timedelta(days=30)).isoformat()
    presidential = (day - timedelta(days=90)).isoformat()
    queries = [
        ("open comment periods", [("conditions[comment_date][gte]", today)]),
        ("upcoming effective dates", [("conditions[effective_date][gte]", today)]),
        ("recent rules and proposed rules", [
            ("conditions[publication_date][gte]", recent),
            ("conditions[type][]", "RULE"),
            ("conditions[type][]", "PRORULE"),
        ]),
        ("recent presidential documents", [
            ("conditions[publication_date][gte]", presidential),
            ("conditions[type][]", "PRESDOCU"),
        ]),
    ]
    try:
        agencies = load_agencies()
        by_name: dict[str, dict] = {}
        for a in agencies.values():
            if a.get("name"):
                by_name[a["name"].casefold()] = a
        merged: dict[str, dict] = {}
        query_counts = {}
        for name, cond in queries:
            docs, expected = fetch_query(name, cond)
            query_counts[name] = expected
            for d in docs:
                merged[str(d["document_number"])] = d
        items = []
        for d in merged.values():
            it = normalize(d, agencies, by_name)
            if it is None:
                raise RuntimeError(f"document missing required fields: {d.get('document_number')}")
            items.append(it)
        if len(items) < 100:
            raise RuntimeError(f"only {len(items)} documents returned")
        # Verify that the API actually applied the date filters.
        for it in items:
            in_scope = (
                it["comments"] >= today
                or it["effective"] >= today
                or (it["type"] in ("Rule", "Proposed Rule") and it["published"] >= recent)
                or (it["type"] == "Presidential Document" and it["published"] >= presidential)
            )
            if not in_scope:
                raise RuntimeError(f"document outside requested scope: {it['id']}")
    except Exception as exc:
        print(f"[error] Federal Register fetch failed: {exc}; keeping existing snapshot.", file=sys.stderr)
        return 1

    items.sort(key=lambda x: (x["published"], x["id"]), reverse=True)
    all_agencies: set[str] = set()
    for it in items:
        all_agencies.update(it["agencies"])
    payload = {
        "generatedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updated": today,
        "source": "FederalRegister.gov API v1 (Office of the Federal Register, National Archives)",
        "sourceUrl": "https://www.federalregister.gov/",
        "apiUrl": API,
        "license": "https://www.federalregister.gov/reader-aids/developer-resources/policy",
        "windows": {"recentSince": recent, "presidentialSince": presidential},
        "queryCounts": query_counts,
        "totalCount": len(items),
        "counts": {
            "comments": sum(1 for it in items if it["comments"] >= today),
            "effective": sum(1 for it in items if it["type"] == "Rule" and it["effective"] >= today),
            "rules": sum(1 for it in items if it["type"] == "Rule"),
            "proposed": sum(1 for it in items if it["type"] == "Proposed Rule"),
            "presidential": sum(1 for it in items if it["type"] == "Presidential Document"),
            "significant": sum(1 for it in items if it["significant"]),
            "agencies": len(all_agencies),
        },
        "items": items,
    }
    _atomic_write(args.out, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    if not args.no_pages and os.path.abspath(args.out) == os.path.abspath(OUT_PATH):
        update_pages(payload)
    print(f"Wrote {len(items)} Federal Register documents to {args.out} ({os.path.getsize(args.out):,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
