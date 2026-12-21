#!/usr/bin/env python3
"""Fetch real official US product recalls from openFDA (food, drug, device) and CPSC SaferProducts.gov.

Sources (official, unauthenticated US federal public APIs):
  - openFDA Food Enforcement: https://api.fda.gov/food/enforcement.json
  - openFDA Drug Enforcement: https://api.fda.gov/drug/enforcement.json
  - openFDA Medical Device Enforcement: https://api.fda.gov/device/enforcement.json
  - CPSC SaferProducts.gov: https://www.saferproducts.gov/RestWebServices/Recall?format=json

Writes tools/us-product-recalls/recalls-data.json.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "tools", "us-product-recalls", "recalls-data.json")
UA = "PandaFederation-USRecalls/1.0 (+https://pandafederation.com)"

FDA_ENDPOINTS = {
    "Food": ("https://api.fda.gov/food/enforcement.json", 75),
    "Drug": ("https://api.fda.gov/drug/enforcement.json", 60),
    "Device": ("https://api.fda.gov/device/enforcement.json", 60),
}
CPSC_URL = "https://www.saferproducts.gov/RestWebServices/Recall"


def _get_json(url: str, timeout: int = 25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _clean(s: object, limit: int = 260) -> str:
    return " ".join(str(s or "").split())[:limit]


def _ymd(s: object) -> str:
    txt = str(s or "").strip()
    if re.fullmatch(r"\d{8}", txt):
        return f"{txt[:4]}-{txt[4:6]}-{txt[6:8]}"
    return txt[:10] if len(txt) >= 10 and txt[4:5] == "-" else ""


def fetch_fda(kind: str, base_url: str, limit: int) -> list[dict]:
    url = f"{base_url}?sort=report_date:desc&limit={limit}"
    data = _get_json(url)
    out = []
    for x in data.get("results") or []:
        num = _clean(x.get("recall_number") or x.get("event_id"), 40)
        product = _clean(x.get("product_description"), 240)
        if not product:
            continue
        loc = ", ".join(p for p in [x.get("city"), x.get("state"), x.get("country")] if p)
        event_id = x.get("event_id")
        official_url = (
            f"https://www.accessdata.fda.gov/scripts/ires/index.cfm?Event={urllib.parse.quote(str(event_id))}"
            if event_id else "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts"
        )
        out.append({
            "id": num or f"fda-{kind.lower()}-{len(out)}",
            "source": f"FDA {kind}",
            "agency": "FDA",
            "category": kind,
            "date": _ymd(x.get("report_date") or x.get("recall_initiation_date")),
            "classification": _clean(x.get("classification") or "Unclassified", 24),
            "status": _clean(x.get("status") or "Ongoing", 24),
            "product": product,
            "reason": _clean(x.get("reason_for_recall"), 260),
            "firm": _clean(x.get("recalling_firm"), 120),
            "location": _clean(loc, 80),
            "distribution": _clean(x.get("distribution_pattern"), 160),
            "quantity": _clean(x.get("product_quantity"), 80),
            "url": official_url,
        })
    return out


def fetch_cpsc(limit: int = 80) -> list[dict]:
    since = (datetime.now(timezone.utc) - timedelta(days=180)).strftime("%Y-%m-%d")
    url = f"{CPSC_URL}?format=json&RecallDateStart={since}"
    data = _get_json(url, timeout=30)
    if not isinstance(data, list):
        return []
    out = []
    for x in data[:limit]:
        products = x.get("Products") or []
        prod_name = _clean(x.get("Title") or (products[0].get("Name") if products else ""), 240)
        if not prod_name:
            continue
        hazards = "; ".join(_clean(h.get("Name"), 120) for h in (x.get("Hazards") or []) if h.get("Name"))
        firms = "; ".join(
            _clean(f.get("Name"), 80)
            for grp in ("Manufacturers", "Importers", "Distributors", "Retailers")
            for f in (x.get(grp) or [])
            if f.get("Name")
        )
        units = "; ".join(_clean(p.get("NumberOfUnits"), 50) for p in products if p.get("NumberOfUnits"))
        out.append({
            "id": _clean(x.get("RecallNumber") or x.get("RecallID"), 40),
            "source": "CPSC Consumer",
            "agency": "CPSC",
            "category": "Consumer Product",
            "date": _ymd(x.get("RecallDate")),
            "classification": "CPSC Recall",
            "status": "Active",
            "product": prod_name,
            "reason": _clean(hazards or x.get("Description"), 260),
            "firm": _clean(firms or "See CPSC notice", 120),
            "location": "United States",
            "distribution": "Nationwide (US retail/online)",
            "quantity": _clean(units, 80),
            "url": _clean(x.get("URL") or "https://www.cpsc.gov/Recalls", 300),
        })
    return out


def main() -> int:
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    items: list[dict] = []
    counts: dict[str, int] = {}

    for kind, (base_url, lim) in FDA_ENDPOINTS.items():
        try:
            rows = fetch_fda(kind, base_url, lim)
            counts[f"FDA {kind}"] = len(rows)
            items.extend(rows)
            print(f"[ok] FDA {kind}: {len(rows)} recalls")
        except Exception as exc:
            counts[f"FDA {kind}"] = 0
            print(f"[warn] FDA {kind} failed: {exc}", file=sys.stderr)

    try:
        rows = fetch_cpsc(80)
        counts["CPSC Consumer"] = len(rows)
        items.extend(rows)
        print(f"[ok] CPSC Consumer: {len(rows)} recalls")
    except Exception as exc:
        counts["CPSC Consumer"] = 0
        print(f"[warn] CPSC Consumer failed: {exc}", file=sys.stderr)

    seen = set()
    unique = []
    for it in items:
        key = (it["source"], it["id"])
        if key not in seen:
            seen.add(key)
            unique.append(it)

    unique.sort(key=lambda x: x.get("date") or "", reverse=True)

    if len(unique) < 30:
        print(f"[error] Too few recalls fetched ({len(unique)}); refusing to overwrite snapshot.", file=sys.stderr)
        return 1

    payload = {
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "sources": [
            "openFDA Food, Drug & Medical Device Enforcement API (api.fda.gov)",
            "US CPSC SaferProducts.gov Recall REST API (saferproducts.gov)",
        ],
        "counts": counts,
        "total": len(unique),
        "items": unique,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {len(unique)} recalls to {OUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
