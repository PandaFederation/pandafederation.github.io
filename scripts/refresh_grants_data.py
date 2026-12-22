#!/usr/bin/env python3
"""Fetch every currently open (posted) US federal grant opportunity from the official Grants.gov API.

Source (official, unauthenticated US federal public API):
  - Grants.gov Search API v1: POST https://api.grants.gov/v1/api/search2
    body {"rows": 1000, "oppStatuses": "posted"} (paginated with startRecordNum until all hits are read)

Writes tools/us-federal-grants/grants-data.json.
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "tools", "us-federal-grants", "grants-data.json")
UA = "PandaFederation-USGrants/1.0 (+https://pandafederation.com)"

SEARCH_URL = "https://api.grants.gov/v1/api/search2"
DETAIL_URL = "https://www.grants.gov/search-results-detail/"
ROWS = 1000
SBIR_RE = re.compile(r"\b(SBIR|STTR)\b|Small Business Innovation Research|Small Business Technology Transfer", re.I)


def _post_json(url: str, body: dict, timeout: int = 40):
    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={"User-Agent": UA, "Accept": "application/json", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _clean(s: object, limit: int = 300) -> str:
    return " ".join(str(s or "").split())[:limit]


def _ymd(s: object) -> str:
    """Normalize MM/DD/YYYY (Grants.gov) to YYYY-MM-DD; pass through ISO; blank otherwise."""
    txt = str(s or "").strip()
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", txt)
    if m:
        return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
    return txt[:10] if len(txt) >= 10 and txt[4:5] == "-" else ""


def fetch_posted() -> tuple[list[dict], int]:
    hits: list[dict] = []
    seen_ids: set[str] = set()
    start = 0
    hit_count = None
    for _page in range(50):
        resp = _post_json(SEARCH_URL, {"rows": ROWS, "oppStatuses": "posted", "startRecordNum": start})
        if resp.get("errorcode") not in (0, "0", None):
            raise RuntimeError(f"search2 error: {resp.get('msg')}")
        data = resp.get("data") or {}
        hit_count = int(data.get("hitCount") or 0)
        page_hits = data.get("oppHits") or []
        if not page_hits:
            break
        for h in page_hits:
            hid = str(h.get("id") or "")
            if hid and hid not in seen_ids:
                seen_ids.add(hid)
                hits.append(h)
        start += len(page_hits)
        if start >= hit_count:
            break
        time.sleep(0.3)
    return hits, int(hit_count or 0)


def normalize(h: dict) -> dict | None:
    oid = _clean(h.get("id"), 20)
    title = _clean(h.get("title"), 300)
    if not oid or not title:
        return None
    number = _clean(h.get("number"), 80)
    cfda = [_clean(c, 12) for c in (h.get("cfdaList") or []) if c]
    return {
        "id": oid,
        "number": number,
        "title": title,
        "agencyCode": _clean(h.get("agencyCode"), 30),
        "agency": _clean(h.get("agency") or h.get("agencyCode"), 160),
        "openDate": _ymd(h.get("openDate")),
        "closeDate": _ymd(h.get("closeDate")),
        "oppStatus": _clean(h.get("oppStatus"), 20),
        "docType": _clean(h.get("docType"), 20),
        "cfdaList": cfda,
        "isSbir": bool(SBIR_RE.search(title) or SBIR_RE.search(number)),
        "url": DETAIL_URL + oid,
    }


def main() -> int:
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    try:
        hits, hit_count = fetch_posted()
        print(f"[ok] Grants.gov search2: {len(hits)} unique posted opportunities (hitCount {hit_count})")
    except Exception as exc:
        print(f"[error] Grants.gov search2 failed: {exc}; keeping existing snapshot.", file=sys.stderr)
        return 1

    items = [it for it in (normalize(h) for h in hits) if it]
    items = [it for it in items if it["oppStatus"] in ("", "posted")]

    # Soonest deadline first; opportunities with no close date go last.
    items.sort(key=lambda x: (x["closeDate"] == "", x["closeDate"], x["title"].lower()))

    if len(items) < 100 or (hit_count and len(items) < 0.95 * hit_count):
        print(f"[error] Incomplete fetch ({len(items)} of {hit_count}); refusing to overwrite snapshot.", file=sys.stderr)
        return 1

    agencies = {it["agencyCode"] or it["agency"] for it in items}
    payload = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "source": "Grants.gov Search API v1 (api.grants.gov/v1/api/search2), oppStatuses=posted",
        "sourceUrl": "https://www.grants.gov/",
        "totalCount": len(items),
        "sbirCount": sum(1 for it in items if it["isSbir"]),
        "agencyCount": len(agencies),
        "items": items,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {len(items)} open grants ({payload['sbirCount']} SBIR/STTR, {payload['agencyCount']} agencies) to {OUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
