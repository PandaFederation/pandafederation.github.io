#!/usr/bin/env python3
"""Fetch real official public procurement notices from UK, Australia, and Canada.

Sources (all official, unauthenticated public government APIs / Open Data):
  - UK Find a Tender (OCDS): https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages
  - UK Contracts Finder (OCDS): https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search
  - Australia AusTender (OCDS): https://api.tenders.gov.au/ocds/findByDates/contractPublished/{start}/{end}
  - Canada CanadaBuys Open Data CSV: https://canadabuys.canada.ca/opendata/pub/newTenderNotice-nouvelAvisAppelOffres.csv

Writes tools/intl-public-tenders/tenders-data.json.
"""
from __future__ import annotations

import csv
import io
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "tools", "intl-public-tenders", "tenders-data.json")
UA = "PandaFederation-IntlTenders/1.0 (+https://pandafederation.com)"

UK_FTS_URL = "https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages"
UK_CF_URL = "https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search"
AU_AUSTENDER_BASE = "https://api.tenders.gov.au/ocds/findByDates/contractPublished"
CA_NEW_CSV_URL = "https://canadabuys.canada.ca/opendata/pub/newTenderNotice-nouvelAvisAppelOffres.csv"
CA_OPEN_CSV_URL = "https://canadabuys.canada.ca/opendata/pub/openTenderNotice-ouvertAvisAppelOffres.csv"


def _get(url: str, timeout: int = 25) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json, text/csv, */*"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _clean(s: object, limit: int = 240) -> str:
    txt = " ".join(str(s or "").split())
    return txt[:limit]


def _iso_date(s: object) -> str:
    txt = str(s or "").strip()
    return txt[:10] if len(txt) >= 10 and txt[4:5] == "-" else ""


def _parse_ocds_release(rel: dict, source_label: str, country: str, cc: str, default_ccy: str, fallback_url: str) -> dict | None:
    tender = rel.get("tender") or {}
    buyer = rel.get("buyer") or {}
    awards = rel.get("awards") or []
    contracts = rel.get("contracts") or []

    title = _clean(tender.get("title") or (awards[0].get("title") if awards else "") or (contracts[0].get("title") if contracts else ""), 200)
    if not title:
        return None

    buyer_name = _clean(buyer.get("name"), 120)
    if not buyer_name:
        for p in rel.get("parties") or []:
            if "buyer" in (p.get("roles") or []) or "procuringEntity" in (p.get("roles") or []):
                buyer_name = _clean(p.get("name"), 120)
                if buyer_name:
                    break

    val_obj = tender.get("value") or (awards[0].get("value") if awards else None) or (contracts[0].get("value") if contracts else None) or {}
    amount = val_obj.get("amount")
    try:
        amount = round(float(amount), 2) if amount is not None and str(amount) != "" else None
    except (ValueError, TypeError):
        amount = None
    currency = str(val_obj.get("currency") or default_ccy).upper()[:6]

    category = _clean(tender.get("mainProcurementCategory") or "", 40).lower()
    if not category:
        cls = (tender.get("classification") or {}).get("description")
        category = _clean(cls, 50) or "general"

    status = _clean(tender.get("status") or (awards[0].get("status") if awards else "") or (contracts[0].get("status") if contracts else "") or "active", 30).lower()
    published = _iso_date(rel.get("date") or (tender.get("tenderPeriod") or {}).get("startDate") or (contracts[0].get("dateSigned") if contracts else ""))
    deadline = _iso_date((tender.get("tenderPeriod") or {}).get("endDate"))

    ocid = _clean(rel.get("ocid") or rel.get("id"), 80)
    url = ""
    for doc in (tender.get("documents") or []):
        if doc.get("url"):
            url = str(doc["url"]).strip()
            break
    if not url:
        if source_label == "UK Find a Tender" and rel.get("id"):
            url = f"https://www.find-tender.service.gov.uk/Notice/{urllib.parse.quote(str(rel['id']))}"
        elif source_label == "UK Contracts Finder" and ocid:
            url = f"https://www.contractsfinder.service.gov.uk/Notice/{urllib.parse.quote(ocid.split('-')[-1])}"
        elif source_label == "Australia AusTender" and ocid:
            cn = ocid.replace("ocds-2002-", "")
            url = f"https://www.tenders.gov.au/Cn/Show/{urllib.parse.quote(cn)}"
        else:
            url = fallback_url

    return {
        "id": ocid or _clean(rel.get("id"), 80) or title[:40],
        "source": source_label,
        "country": country,
        "countryCode": cc,
        "title": title,
        "buyer": buyer_name or "Government Procuring Entity",
        "category": category,
        "status": status,
        "value": amount,
        "currency": currency,
        "published": published,
        "deadline": deadline,
        "url": url,
    }


def fetch_uk_fts(limit: int = 80) -> list[dict]:
    since = (datetime.now(timezone.utc) - timedelta(days=21)).strftime("%Y-%m-%dT%H:%M:%S")
    url = f"{UK_FTS_URL}?updatedFrom={urllib.parse.quote(since)}&limit={limit}"
    data = json.loads(_get(url))
    out = []
    for rel in data.get("releases") or []:
        row = _parse_ocds_release(rel, "UK Find a Tender", "United Kingdom", "UK", "GBP", "https://www.find-tender.service.gov.uk/")
        if row:
            out.append(row)
        if len(out) >= limit:
            break
    return out


def fetch_uk_cf(limit: int = 60) -> list[dict]:
    since = (datetime.now(timezone.utc) - timedelta(days=21)).strftime("%Y-%m-%dT%H:%M:%S")
    url = f"{UK_CF_URL}?publishedFrom={urllib.parse.quote(since)}&size={limit}"
    data = json.loads(_get(url))
    out = []
    for rel in data.get("releases") or []:
        row = _parse_ocds_release(rel, "UK Contracts Finder", "United Kingdom", "UK", "GBP", "https://www.contractsfinder.service.gov.uk/")
        if row:
            out.append(row)
        if len(out) >= limit:
            break
    return out


def fetch_au(limit: int = 80) -> list[dict]:
    now = datetime.now(timezone.utc)
    start = (now - timedelta(days=21)).strftime("%Y-%m-%dT%H:%M:%SZ")
    end = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    url = f"{AU_AUSTENDER_BASE}/{start}/{end}"
    data = json.loads(_get(url, timeout=30))
    out = []
    for rel in data.get("releases") or []:
        row = _parse_ocds_release(rel, "Australia AusTender", "Australia", "AU", "AUD", "https://www.tenders.gov.au/")
        if row:
            out.append(row)
        if len(out) >= limit:
            break
    return out


def fetch_ca(limit: int = 90) -> list[dict]:
    raw = None
    for csv_url in (CA_OPEN_CSV_URL, CA_NEW_CSV_URL):
        try:
            raw = _get(csv_url, timeout=30)
            if raw and len(raw) > 200:
                break
        except Exception:
            continue
    if not raw:
        return []
    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    out = []
    seen = set()
    for r in reader:
        title = _clean(r.get("title-titre-eng") or r.get("title-titre-fra") or r.get("title"), 200)
        if not title:
            continue
        rid = _clean(r.get("referenceNumber-numeroReference") or r.get("solicitationNumber-numeroSollicitation") or title[:40], 80)
        if rid in seen:
            continue
        seen.add(rid)
        buyer = _clean(r.get("contractingEntityName-nomEntitContractante-eng") or r.get("endUserEntitiesName-nomEntitesUtilisateurFinal-eng") or "Government of Canada", 120)
        cat = _clean(r.get("procurementCategory-categorieApprovisionnement") or r.get("gsinDescription-descriptionNIBS-eng") or "general", 50).lower()
        status = _clean(r.get("tenderStatus-statutAppelOffres-eng") or "open", 30).lower()
        pub = _iso_date(r.get("publicationDate-datePublication") or r.get("amendmentDate-dateModification"))
        dead = _iso_date(r.get("tenderClosingDate-appelOffresDateCloture"))
        url = _clean(r.get("noticeURL-URLavis-eng") or "https://canadabuys.canada.ca/en/tender-opportunities", 300)
        out.append({
            "id": rid,
            "source": "CanadaBuys Open Data",
            "country": "Canada",
            "countryCode": "CA",
            "title": title,
            "buyer": buyer,
            "category": cat,
            "status": status,
            "value": None,
            "currency": "CAD",
            "published": pub,
            "deadline": dead,
            "url": url,
        })
        if len(out) >= limit:
            break
    return out


def main() -> int:
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    items: list[dict] = []
    errors: list[str] = []
    counts: dict[str, int] = {}

    for name, fn in [
        ("UK Find a Tender", fetch_uk_fts),
        ("UK Contracts Finder", fetch_uk_cf),
        ("Australia AusTender", fetch_au),
        ("CanadaBuys Open Data", fetch_ca),
    ]:
        try:
            rows = fn()
            counts[name] = len(rows)
            items.extend(rows)
            print(f"[ok] {name}: {len(rows)} tenders")
        except Exception as exc:
            counts[name] = 0
            errors.append(f"{name}: {exc}")
            print(f"[warn] {name} failed: {exc}", file=sys.stderr)

    # Dedupe by (countryCode, id)
    seen = set()
    unique = []
    for it in items:
        key = (it["countryCode"], it["id"])
        if key not in seen:
            seen.add(key)
            unique.append(it)

    unique.sort(key=lambda x: (x.get("published") or "", x.get("deadline") or ""), reverse=True)

    if len(unique) < 20:
        print(f"[error] Too few tenders fetched ({len(unique)}); refusing to overwrite snapshot.", file=sys.stderr)
        return 1

    payload = {
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "sources": [
            "UK Find a Tender Service (OCDS API)",
            "UK Contracts Finder (OCDS API)",
            "Australia AusTender (OCDS API)",
            "CanadaBuys Open Government Portal (CSV)",
        ],
        "counts": counts,
        "total": len(unique),
        "items": unique,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {len(unique)} tenders to {OUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
