#!/usr/bin/env python3
"""Fetch official US DOT NHTSA vehicle safety recall campaigns and write a compact JSON snapshot.

Source (official, unauthenticated US federal flat file published by NHTSA Office of Defects Investigation):
  - Recalls flat file: https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_POST_2010.zip
    (tab-delimited FLAT_RCL_POST_2010.txt; the older FLAT_RCL.zip name now returns 404, so it is
    tried first only as a fallback-compatible alias)
  - Column schema: https://static.nhtsa.gov/odi/ffdd/rcl/RCL.txt (29 fields, verified May 2025 layout)

Keeps vehicle recalls (RCLTYPECD = V) whose Part 573 report received date (RCDATE) falls in the
latest years (default: the current and previous calendar year), aggregates every make/model/year row
into one record per NHTSA campaign number, and writes tools/vin-recall-lookup/recalls-data.json.

Python 3 standard library only. Run from anywhere:  python3 scripts/refresh_vin_recalls_data.py
"""
from __future__ import annotations

import argparse
import html
import io
import json
import os
import re
import sys
import urllib.request
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "tools", "vin-recall-lookup", "recalls-data.json")
UA = "PandaFederation-VINRecalls/1.0 (+https://pandafederation.com)"

SOURCE_URLS = [
    "https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL.zip",
    "https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_POST_2010.zip",
]
SCHEMA_URL = "https://static.nhtsa.gov/odi/ffdd/rcl/RCL.txt"

# 0-based column indices from NHTSA RCL.txt (Field# minus 1).
C_CAMPNO = 1
C_MAKE = 2
C_MODEL = 3
C_YEAR = 4
C_COMPNAME = 6
C_MFGNAME = 7
C_RCLTYPE = 10
C_POTAFF = 11
C_MFGTXT = 14
C_RCDATE = 15
C_DESC = 19
C_CONSEQ = 20
C_REMEDY = 21
C_DO_NOT_DRIVE = 27
C_PARK_OUTSIDE = 28
MIN_COLS = 29

SUMMARY_MAX = 320
CONSEQ_MAX = 240
REMEDY_MAX = 240
MODELS_MAX = 12
MAKES_MAX = 6

# Words kept uppercase when title-casing NHTSA make/model names.
KEEP_UPPER = {
    "BMW", "GMC", "RAM", "GM", "RV", "USA", "SUV", "EV", "HD", "LTD", "II", "III", "IV", "TT", "MH",
    "INC", "LLC", "IC", "MINI", "AM", "XL", "GT", "SE", "LE", "RS", "SRT", "HV", "US", "UK", "ATI",
}
SMALL_WORDS = {"of", "and", "the", "de"}
# Short model/make codes that NHTSA writes in capitals but that contain vowels.
ACRONYMS = {
    "AMG", "ATS", "CTS", "ELR", "SRX", "XTS", "ESV", "EQB", "EQE", "EQA", "EQS", "GLA", "GLB", "GLC",
    "GLE", "GLS", "CLA", "CLE", "MDX", "RDX", "TLX", "ILX", "ZDX", "MKC", "MKT", "MKX", "MKZ", "GX",
    "LX", "RX", "NX", "TX", "UX", "RZ", "GR", "GTI", "JCW", "MCI", "NPR", "NRR", "VNL", "VNR", "LCF",
    "PHEV", "BEV", "FCEV", "DRW", "KTM", "DBX", "XLR", "LS", "ES", "GS", "IS", "RC", "LC", "XE", "XF",
}
VOWELS = set("AEIOUY")


def _get(url: str, timeout: int = 180) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def download_flat_file(local: str | None = None) -> tuple[bytes, str]:
    """Return (flat file bytes, source URL or path)."""
    if local:
        if local.endswith(".zip"):
            with zipfile.ZipFile(local) as zf:
                return _txt_from_zip(zf), local
        with open(local, "rb") as f:
            return f.read(), local
    errors = []
    for url in SOURCE_URLS:
        try:
            data = _get(url)
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                return _txt_from_zip(zf), url
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{url}: {exc}")
    raise RuntimeError("Could not download the NHTSA recalls flat file; " + "; ".join(errors))


def _txt_from_zip(zf: zipfile.ZipFile) -> bytes:
    names = [n for n in zf.namelist() if n.lower().endswith(".txt")]
    if not names:
        raise RuntimeError("zip archive has no .txt file")
    return zf.read(names[0])


def _strip_html(s: str) -> str:
    s = re.sub(r"<[^>]*>", " ", s)
    return html.unescape(s)


def clean(s: object, limit: int) -> str:
    txt = " ".join(_strip_html(str(s or "")).split())
    if len(txt) <= limit:
        return txt
    cut = txt[: limit - 1]
    if " " in cut[limit // 2:]:
        cut = cut[: cut.rfind(" ")]
    return cut.rstrip(" ,;:.") + "\u2026"


def pretty(name: str) -> str:
    """Title-case an uppercase NHTSA name while keeping acronyms and model codes readable."""
    out = []
    for i, w in enumerate(name.split()):
        core = w.strip("(),.")
        if (core.upper() in KEEP_UPPER or core.upper() in ACRONYMS
                or (core.isalpha() and 2 <= len(core) <= 4 and not (set(core.upper()) & VOWELS))) or (any(ch.isdigit() for ch in core) and len(core) <= 6):
            out.append(w.upper())
        elif i > 0 and w.lower() in SMALL_WORDS:
            out.append(w.lower())
        elif "-" in w:
            out.append("-".join(p[:1].upper() + p[1:].lower() for p in w.split("-")))
        else:
            out.append(w[:1].upper() + w[1:].lower())
    return " ".join(out)


def ymd(s: str) -> str:
    s = (s or "").strip()
    return f"{s[:4]}-{s[4:6]}-{s[6:8]}" if re.fullmatch(r"\d{8}", s) else ""


def years_label(years: list[int]) -> str:
    if not years:
        return ""
    lo, hi = min(years), max(years)
    return str(lo) if lo == hi else f"{lo}\u2013{hi}"


def parse_rows(raw: bytes):
    text = raw.decode("latin-1")
    for line in text.splitlines():
        if not line.strip():
            continue
        cols = line.rstrip("\r").split("\t")
        if len(cols) >= MIN_COLS:
            yield cols


def build(raw: bytes, source: str, since_year: int, max_campaigns: int) -> dict:
    groups: dict[str, list[list[str]]] = defaultdict(list)
    total_rows = 0
    for cols in parse_rows(raw):
        total_rows += 1
        if cols[C_RCLTYPE].strip().upper() != "V":
            continue
        rc = cols[C_RCDATE].strip()
        if not re.fullmatch(r"\d{8}", rc) or int(rc[:4]) < since_year:
            continue
        camp = cols[C_CAMPNO].strip().upper()
        if camp:
            groups[camp].append(cols)

    items = []
    for camp, rows in groups.items():
        first = rows[0]
        dates = sorted({ymd(r[C_RCDATE]) for r in rows if ymd(r[C_RCDATE])})
        makes = sorted({" ".join(r[C_MAKE].split()).upper() for r in rows if r[C_MAKE].strip()})
        models = sorted({" ".join(r[C_MODEL].split()).upper() for r in rows if r[C_MODEL].strip()})
        years = sorted({int(r[C_YEAR]) for r in rows if r[C_YEAR].strip().isdigit() and 1900 < int(r[C_YEAR]) < 2100})
        units = max((int(r[C_POTAFF]) for r in rows if r[C_POTAFF].strip().isdigit()), default=0)
        mfr = " ".join((first[C_MFGNAME] or first[C_MFGTXT]).split())
        summary = clean(first[C_DESC], SUMMARY_MAX)
        consequence = clean(first[C_CONSEQ], CONSEQ_MAX)
        remedy = clean(first[C_REMEDY], REMEDY_MAX)
        dnd = any(r[C_DO_NOT_DRIVE].strip().lower() == "yes" for r in rows) or bool(
            re.search(r"do not drive", summary + " " + first[C_DESC], re.I))
        park = any(r[C_PARK_OUTSIDE].strip().lower() == "yes" for r in rows) or bool(
            re.search(r"park (?:it |the vehicle |their vehicle )?outside", summary + " " + first[C_DESC], re.I))
        models_pretty = [pretty(m) for m in models]
        makes_pretty = [pretty(m) for m in makes]
        rec = {
            "campaign": camp,
            "date": dates[0] if dates else "",
            "mfr": mfr,
            "make": ", ".join(makes_pretty[:MAKES_MAX]) + (f" +{len(makes_pretty) - MAKES_MAX} more" if len(makes_pretty) > MAKES_MAX else ""),
            "makes": makes_pretty,
            "models": ", ".join(models_pretty[:MODELS_MAX]) + (f" +{len(models_pretty) - MODELS_MAX} more" if len(models_pretty) > MODELS_MAX else ""),
            "model_list": models_pretty,
            "years": years_label(years),
            "year_list": years,
            "component": " ".join(first[C_COMPNAME].split()),
            "units": units,
            "do_not_drive": dnd,
            "park_outside": park,
            "summary": summary,
            "consequence": consequence,
            "remedy": remedy,
            "url": f"https://www.nhtsa.gov/recalls?nhtsaId={camp}",
        }
        items.append(rec)

    items.sort(key=lambda x: (x["date"], x["campaign"]), reverse=True)
    if max_campaigns and len(items) > max_campaigns:
        items = items[:max_campaigns]

    make_counts: Counter = Counter()
    for it in items:
        for m in set(it["makes"]):
            make_counts[m] += 1
    dates = sorted(it["date"] for it in items if it["date"])
    now = datetime.now(timezone.utc)
    return {
        "updated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updated": now.strftime("%Y-%m-%d"),
        "source": "NHTSA Office of Defects Investigation safety recalls flat file (FLAT_RCL), vehicle recalls (RCLTYPECD=V)",
        "source_url": source,
        "schema_url": SCHEMA_URL,
        "since_year": since_year,
        "total_campaigns": len(items),
        "total_units": sum(it["units"] for it in items),
        "do_not_drive_count": sum(1 for it in items if it["do_not_drive"]),
        "park_outside_count": sum(1 for it in items if it["park_outside"]),
        "date_range": {"from": dates[0] if dates else "", "to": dates[-1] if dates else ""},
        "top_makes": [{"make": m, "campaigns": n} for m, n in make_counts.most_common(15)],
        "items": items,
    }, total_rows


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--since-year", type=int, default=datetime.now(timezone.utc).year - 1,
                    help="keep campaigns with report received date in this year or later (default: previous calendar year)")
    ap.add_argument("--max-campaigns", type=int, default=1125,
                    help="keep only the newest N campaigns so the browser snapshot stays compact (0 = no cap; default 1125)")
    ap.add_argument("--input", help="use a local FLAT_RCL .zip/.txt instead of downloading")
    ap.add_argument("--out", default=OUT_PATH)
    args = ap.parse_args()

    try:
        raw, source = download_flat_file(args.input)
    except Exception as exc:  # noqa: BLE001
        print(f"[error] {exc}; keeping existing snapshot.", file=sys.stderr)
        return 1

    payload, total_rows = build(raw, source, args.since_year, args.max_campaigns)
    print(f"[ok] parsed {total_rows} flat-file rows from {source}")
    if payload["total_campaigns"] < 200:
        print(f"[error] only {payload['total_campaigns']} campaigns; refusing to overwrite snapshot.", file=sys.stderr)
        return 1
    missing = [it["campaign"] for it in payload["items"] if not (it["date"] and it["summary"] and it["make"])]
    if missing:
        print(f"[warn] {len(missing)} campaigns missing date/summary/make, e.g. {missing[:5]}", file=sys.stderr)

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    tmp = args.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, args.out)
    size = os.path.getsize(args.out)
    print(f"Wrote {payload['total_campaigns']} campaigns ({payload['total_units']:,} units, "
          f"{payload['date_range']['from']} to {payload['date_range']['to']}, {size:,} bytes) to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
