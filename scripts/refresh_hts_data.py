#!/usr/bin/env python3
"""Fetch real official USITC Harmonized Tariff Schedule (HTS) data and build a
curated static JSON snapshot for /tools/hts-tariff-lookup/hts-data.json.

Source: https://hts.usitc.gov/reststop/exportList and /reststop/releaseList
Run weekly (or on demand) to refresh official USITC duty rates and revision info.
"""
from __future__ import annotations

import gzip
import html
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "tools", "hts-tariff-lookup", "hts-data.json")

HTS_BASE = "https://hts.usitc.gov"
EXPORT_URL = HTS_BASE + "/reststop/exportList?from=0100&to=9999&format=JSON&styles=false"
RELEASE_URL = HTS_BASE + "/reststop/releaseList"

# hts.usitc.gov (Akamai) blocks custom/browser User-Agents from server IPs,
# but accepts standard curl User-Agent.
HEADERS = {
    "User-Agent": "curl/8.5.0",
    "Accept": "application/json, */*",
    "Accept-Encoding": "gzip",
}

# Curated high-demand 4-digit/6-digit prefixes grouped by category.
# All records come 100% verbatim from the official USITC exportList response.
CATEGORY_PREFIXES: list[tuple[str, list[str], int]] = [
    ("Electronics & Computing", [
        "847130", "847141", "847150", "847160", "847170",
        "851713", "851714", "851762", "851830", "852589",
        "852852", "852872", "854231", "854232", "854442",
    ], 34),
    ("Solar, Batteries & Energy", [
        "850760", "850780", "854142", "854143", "850440",
        "850131", "850231",
    ], 24),
    ("Apparel & Textiles", [
        "610910", "610990", "611020", "611030", "620342",
        "620462", "620140", "620240", "611595", "650500",
    ], 32),
    ("Footwear & Bags", [
        "640299", "640399", "640411", "640419",
        "420212", "420222", "420292",
    ], 26),
    ("Automotive & EV Parts", [
        "870380", "870323", "870340", "870829", "870830",
        "870870", "401110", "871160", "871200",
    ], 28),
    ("Steel, Aluminum & Metals", [
        "720839", "721049", "721932", "730419", "731815",
        "760421", "760612", "760711", "740811",
    ], 28),
    ("Furniture & Home Goods", [
        "940131", "940161", "940320", "940330", "940360",
        "940542", "732393", "691110", "630221",
    ], 28),
    ("Toys, Games & Sports", [
        "950300", "950450", "950662", "950691", "950699",
    ], 26),
    ("Food, Coffee & Beverages", [
        "090111", "090121", "090230", "180631", "150920",
        "220421", "220300", "040900", "210111",
    ], 24),
    ("Machinery & Industrial", [
        "848520", "841370", "841480", "845710", "848180",
        "848210", "880622", "880623", "842489",
    ], 26),
    ("Medical & Lab Equipment", [
        "901831", "901890", "902214", "401512", "300490",
        "902789", "901819",
    ], 24),
    ("Plastics, Packaging & Beauty", [
        "392310", "392321", "392330", "330499", "330300",
        "481910", "392690",
    ], 24),
]

_TAG = re.compile(r"<[^>]+>")


def clean_text(v) -> str:
    if v is None:
        return ""
    s = html.unescape(_TAG.sub("", str(v)))
    return " ".join(s.split())


def digits_only(code: str) -> str:
    return re.sub(r"\D", "", code or "")


def _indent(v) -> int:
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return 0


def fetch_json(url: str) -> object:
    req = urllib.request.Request(url, headers=HEADERS, method="GET")
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read()
        if resp.headers.get("Content-Encoding", "").lower() == "gzip" or raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        return json.loads(raw.decode("utf-8"))


def build_schedule(rows: list[dict]) -> list[dict]:
    """Reconstruct parent hierarchy and inherited duty rates from USITC flat export."""
    entries: list[dict] = []
    stack: list[dict] = []
    for raw in rows:
        ind = _indent(raw.get("indent"))
        code = clean_text(raw.get("htsno"))
        desc = clean_text(raw.get("description"))
        while stack and stack[-1]["indent"] >= ind:
            stack.pop()
        parents = list(stack)
        node = {"indent": ind, "code": code, "description": desc, "raw": raw}
        stack.append(node)
        if not code:
            continue
        d = digits_only(code)
        if len(d) < 8:
            continue

        rate_src = raw
        if not any(clean_text(raw.get(k)) for k in ("general", "special", "other")):
            for p in reversed(parents):
                pr = p["raw"]
                if p["code"] and any(clean_text(pr.get(k)) for k in ("general", "special", "other")):
                    rate_src = pr
                    break

        general = clean_text(rate_src.get("general"))
        special = clean_text(rate_src.get("special"))
        col2 = clean_text(rate_src.get("other"))
        if not general and not special and not col2:
            continue

        units = raw.get("units") or []
        if not units:
            for p in reversed(parents):
                if p["code"] and p["raw"].get("units"):
                    units = p["raw"]["units"]
                    break
        units_clean = [clean_text(u) for u in units if clean_text(u)]

        chain = [p["description"] for p in parents if p["description"]]
        # Keep concise, readable parent context (up to 3 ancestor levels)
        context = " > ".join(chain[-3:]) if chain else ""
        full_desc = f"{context} > {desc}" if context else desc

        entries.append({
            "htsCode": code,
            "digits": d,
            "chapter": d[:2],
            "heading": d[:4],
            "subheading": d[:6],
            "description": desc,
            "context": context,
            "fullDescription": full_desc,
            "generalRate": general or "—",
            "specialRate": special or "—",
            "column2Rate": col2 or "—",
            "units": ", ".join(units_clean) if units_clean else "—",
            "isFree": general.lower() == "free",
            "usitcUrl": f"https://hts.usitc.gov/?query={urllib.parse.quote(code)}",
            "crossUrl": f"https://rulings.cbp.gov/search?term={urllib.parse.quote(code)}",
        })
    return entries


def select_curated(entries: list[dict]) -> list[dict]:
    """Select balanced, high-signal 8- and 10-digit tariff lines across curated categories."""
    by_prefix: dict[str, list[dict]] = {}
    for e in entries:
        by_prefix.setdefault(e["subheading"], []).append(e)

    selected: list[dict] = []
    seen_codes: set[str] = set()

    for category, prefixes, cap in CATEGORY_PREFIXES:
        cat_rows: list[dict] = []
        # Round-robin across prefixes so every product type in the category is represented
        buckets: list[list[dict]] = []
        for pfx in prefixes:
            matches = by_prefix.get(pfx, [])
            # Prefer 10-digit statistical lines with specific descriptions, fallback to 8-digit tariff lines
            ten_digit = [m for m in matches if len(m["digits"]) == 10]
            eight_digit = [m for m in matches if len(m["digits"]) == 8]
            ordered = ten_digit if ten_digit else eight_digit
            if ordered:
                buckets.append(ordered)

        idx = 0
        while len(cat_rows) < cap and buckets:
            progressed = False
            for b in buckets:
                if idx < len(b):
                    row = b[idx]
                    if row["htsCode"] not in seen_codes:
                        seen_codes.add(row["htsCode"])
                        item = dict(row)
                        item["category"] = category
                        cat_rows.append(item)
                        progressed = True
                        if len(cat_rows) >= cap:
                            break
            if not progressed:
                break
            idx += 1

        selected.extend(cat_rows)

    selected.sort(key=lambda r: r["digits"])
    return selected


def main() -> int:
    print("Fetching official USITC HTS schedule from hts.usitc.gov...", file=sys.stderr)
    rows = fetch_json(EXPORT_URL)
    if not isinstance(rows, list) or len(rows) < 1000:
        raise SystemExit(f"Unexpected USITC exportList response (len={len(rows) if isinstance(rows, list) else type(rows)})")

    revision_title = "Current USITC HTS"
    release_name = ""
    release_date = ""
    try:
        rels = fetch_json(RELEASE_URL)
        if isinstance(rels, list):
            cur = next((r for r in rels if isinstance(r, dict) and r.get("status") == "current"), None)
            if cur:
                revision_title = cur.get("title") or cur.get("description") or revision_title
                release_name = cur.get("name") or ""
                release_date = cur.get("releaseStartDate") or cur.get("date") or ""
    except Exception as e:
        print(f"Warning: releaseList lookup failed ({e}); continuing with schedule.", file=sys.stderr)

    all_entries = build_schedule(rows)
    curated = select_curated(all_entries)

    cat_counts: dict[str, int] = {}
    for r in curated:
        cat_counts[r["category"]] = cat_counts.get(r["category"], 0) + 1

    payload = {
        "source": "USITC Harmonized Tariff Schedule (hts.usitc.gov)",
        "source_url": "https://hts.usitc.gov/",
        "export_endpoint": EXPORT_URL,
        "revision": revision_title,
        "release_name": release_name,
        "release_date": release_date,
        "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "total_usitc_tariff_lines": len(all_entries),
        "record_count": len(curated),
        "categories": [{"name": name, "count": cat_counts.get(name, 0)} for name, _, _ in CATEGORY_PREFIXES],
        "disclaimer": (
            "Official reference data from the USITC Harmonized Tariff Schedule of the United States. "
            "Not legal, customs, or classification advice. Rates shown are Column 1 General (MFN), "
            "Column 1 Special, and Column 2 base schedule rates; additional Chapter 99 duties (e.g. Section 301/232), "
            "quotas, AD/CVD orders, and merchandise processing fees are not calculated. Confirm with CBP or a licensed customs broker."
        ),
        "records": curated,
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")

    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Wrote {len(curated)} official USITC records ({size_kb:.1f} KB) from {revision_title} ({release_name}) -> {OUT_PATH}")
    for c in payload["categories"]:
        print(f"  - {c['name']}: {c['count']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
