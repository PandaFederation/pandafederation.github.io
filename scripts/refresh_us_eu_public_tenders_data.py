#!/usr/bin/env python3
"""Fetch open US federal and EU public procurement notices from official sources.

Sources (official, public, no API key):
  - SAM.gov public Contract Opportunities extract (US General Services Administration)
  - TED (Tenders Electronic Daily) Search API v3 (Publications Office of the EU)

Keeps the newest eligible notices from each source that have a future response
deadline. Award notices, justifications and personal contact fields are excluded.

Writes tools/us-eu-public-tenders/us-eu-tenders-data.json and refreshes marked
summary blocks in the page and its listing cards. If either source fails, the
existing snapshot is left unchanged.
Python 3 standard library only. Run weekly (or on demand) from anywhere:
  python3 scripts/refresh_us_eu_public_tenders_data.py
"""
from __future__ import annotations

import argparse
import csv
import email.utils
import gzip
import html
import json
import os
import re
import shutil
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
SLUG = "us-eu-public-tenders"
OUT_PATH = os.path.join(ROOT, "tools", SLUG, "us-eu-tenders-data.json")
UA = "PandaFederation-USEuTenders/1.0 (+https://pandafederation.com)"
SAM_URL = ("https://sam.gov/api/prod/fileextractservices/v1/api/download/Contract%20Opportunities/"
           "datagov/ContractOpportunitiesFullCSV.csv?privacy=Public")
SAM_PAGE = "https://sam.gov/data-services/Contract%20Opportunities/datagov?privacy=Public"
TED_API = "https://api.ted.europa.eu/v3/notices/search"
ET = ZoneInfo("America/New_York")
PER_SOURCE = 2000
US_TYPES = {
    "Solicitation", "Combined Synopsis/Solicitation", "Presolicitation",
    "Sources Sought", "Special Notice",
}
TED_FIELDS = [
    "publication-number", "notice-title", "title-proc", "publication-date",
    "buyer-country", "buyer-name", "notice-type", "contract-nature-main-proc",
    "classification-cpv", "deadline-receipt-tender-date-lot",
    "deadline-receipt-tender-time-lot", "procedure-type", "procedure-identifier",
    "estimated-value-proc", "estimated-value-cur-proc", "description-proc",
]
SET_ASIDES = {
    "SBA": "Small business (total)",
    "SBP": "Small business (partial)",
    "8A": "8(a)",
    "8AN": "8(a) sole source",
    "HZC": "HUBZone",
    "HZS": "HUBZone sole source",
    "SDVOSBC": "Service-disabled veteran-owned small business",
    "SDVOSBS": "Service-disabled veteran-owned sole source",
    "WOSB": "Women-owned small business",
    "WOSBSS": "Women-owned small business sole source",
    "EDWOSB": "Economically disadvantaged women-owned small business",
    "EDWOSBSS": "Economically disadvantaged women-owned sole source",
    "VSA": "Veteran-owned small business (VA)",
    "VSS": "Veteran-owned sole source (VA)",
    "LAS": "Local area set-aside",
    "IEE": "Indian Economic Enterprise",
    "ISBEE": "Indian Small Business Economic Enterprise",
    "BICIV": "Buy Indian",
}
COUNTRIES = {
    "AUT": "Austria", "BEL": "Belgium", "BGR": "Bulgaria", "HRV": "Croatia",
    "CYP": "Cyprus", "CZE": "Czechia", "DNK": "Denmark", "EST": "Estonia",
    "FIN": "Finland", "FRA": "France", "DEU": "Germany", "GRC": "Greece",
    "HUN": "Hungary", "IRL": "Ireland", "ITA": "Italy", "LVA": "Latvia",
    "LTU": "Lithuania", "LUX": "Luxembourg", "MLT": "Malta", "NLD": "Netherlands",
    "POL": "Poland", "PRT": "Portugal", "ROU": "Romania", "SVK": "Slovakia",
    "SVN": "Slovenia", "ESP": "Spain", "SWE": "Sweden", "ISL": "Iceland",
    "LIE": "Liechtenstein", "NOR": "Norway", "GBR": "United Kingdom",
    "CHE": "Switzerland", "MKD": "North Macedonia", "MNE": "Montenegro",
    "ALB": "Albania", "SRB": "Serbia", "TUR": "Türkiye",
    "BIH": "Bosnia and Herzegovina", "UKR": "Ukraine", "MDA": "Moldova",
    "XKX": "Kosovo", "GEO": "Georgia", "USA": "United States",
}
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
TAG_RE = re.compile(r"</?(?:a|abbr|b|br|div|em|i|li|ol|p|span|strong|sub|sup|u|ul|table|tr|td|th|h[1-6])(?:\s[^>]*)?/?>", re.I)


def clean(v: object, limit: int = 0) -> str:
    if v is None:
        return ""
    txt = html.unescape(TAG_RE.sub(" ", str(v)))
    txt = EMAIL_RE.sub("[email on official notice]", txt)
    txt = " ".join(txt.split())
    if txt in ("NULL", "None", "nan"):
        return ""
    if limit and len(txt) > limit:
        cut = txt[: limit - 1]
        if " " in cut[limit // 2:]:
            cut = cut.rsplit(" ", 1)[0]
        txt = cut.rstrip(" ,;:") + "…"
    return txt


def flat(v: object) -> list[str]:
    if v is None:
        return []
    if isinstance(v, list):
        out: list[str] = []
        for x in v:
            out.extend(flat(x))
        return out
    if isinstance(v, dict):
        out = []
        for x in v.values():
            out.extend(flat(x))
        return out
    t = str(v).strip()
    return [t] if t else []


def unique(vals) -> list[str]:
    return list(dict.fromkeys(v for v in vals if v))


def multilingual(v: object) -> list[str]:
    if isinstance(v, dict):
        for k in ("eng", "ENG", "en", "EN"):
            vals = unique(clean(x) for x in flat(v.get(k)))
            if vals:
                return vals
        for x in v.values():
            vals = unique(clean(y) for y in flat(x))
            if vals:
                return vals
        return []
    return unique(clean(x) for x in flat(v))


def first(v: object) -> str:
    vals = multilingual(v)
    return vals[0] if vals else ""


def retry(fn, label: str):
    last: Exception | None = None
    for attempt in range(4):
        try:
            return fn()
        except urllib.error.HTTPError as exc:
            last = exc
            if exc.code not in (429, 500, 502, 503, 504):
                detail = exc.read().decode("utf-8", "replace")[:300]
                raise RuntimeError(f"{label}: HTTP {exc.code}: {detail}") from None
            delay = 2 ** (attempt + 1)
            ra = exc.headers.get("Retry-After") if exc.headers else None
            if ra:
                try:
                    delay = max(delay, int(ra))
                except ValueError:
                    try:
                        delay = max(delay, int((email.utils.parsedate_to_datetime(ra) - datetime.now(timezone.utc)).total_seconds()))
                    except (TypeError, ValueError):
                        pass
            wait = min(delay, 60)
        except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
            last = exc
            wait = 2 ** (attempt + 1)
        if attempt < 3:
            print(f"[warn] {label} failed ({type(last).__name__}); retrying in {wait}s", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError(f"{label} failed after retries: {type(last).__name__}")


def parse_sam_deadline(v: str) -> tuple[str, datetime] | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
            d = datetime.fromisoformat(v).replace(hour=23, minute=59, second=59, tzinfo=ET)
            return v, d
        d = datetime.fromisoformat(v.replace("Z", "+00:00"))
        if d.tzinfo is None:
            d = d.replace(tzinfo=ET)
        return d.isoformat(), d
    except ValueError:
        return None


def fetch_sam(now: datetime) -> tuple[list[dict], dict]:
    csv.field_size_limit(10 ** 8)
    fd, path = tempfile.mkstemp(prefix="sam-opportunities-", suffix=".csv")
    os.close(fd)
    try:
        meta: dict = {}

        def download():
            req = urllib.request.Request(SAM_URL, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as resp, open(path, "wb") as out:
                meta["sourceLastModified"] = resp.headers.get("Last-Modified") or ""
                shutil.copyfileobj(resp, out, length=1024 * 1024)

        retry(download, "SAM.gov download")
        rows: dict[str, dict] = {}
        order: dict[str, str] = {}
        scanned = 0
        with open(path, encoding="cp1252", errors="replace", newline="") as f:
            reader = csv.DictReader(f)
            required = {"NoticeId", "Title", "PostedDate", "Type", "ResponseDeadLine", "Active"}
            if not required.issubset(set(reader.fieldnames or [])):
                raise RuntimeError("SAM.gov extract is missing expected columns")
            for x in reader:
                scanned += 1
                if x.get("Active") != "Yes" or x.get("Type") not in US_TYPES:
                    continue
                nid = (x.get("NoticeId") or "").strip()
                title = clean(x.get("Title"), 300)
                parsed = parse_sam_deadline(x.get("ResponseDeadLine") or "")
                if not re.fullmatch(r"[A-Za-z0-9]+", nid) or not title or not parsed:
                    continue
                deadline, end = parsed
                if end <= now:
                    continue
                posted = (x.get("PostedDate") or "").strip()
                department = clean(x.get("Department/Ind.Agency"))
                sub = clean(x.get("Sub-Tier"))
                office = clean(x.get("Office"))
                code = re.sub(r'[\[\]"\s]', "", x.get("SetASideCode") or "").split(",")[0].upper()
                if code == "NONE":
                    setaside = "No set-aside used"
                elif code:
                    setaside = SET_ASIDES.get(code) or clean(x.get("SetASide")) or code
                else:
                    setaside = clean(x.get("SetASide"))
                state = clean(x.get("PopState")).upper()
                location = ", ".join(unique([clean(x.get("PopCity")), state]))
                pop_country = clean(x.get("PopCountry")).upper()
                if pop_country and pop_country != "USA":
                    location = ", ".join(unique([location, COUNTRIES.get(pop_country, pop_country)]))
                item = {
                    "id": "us-" + nid,
                    "source": "US",
                    "noticeId": nid,
                    "title": title,
                    "buyer": sub or department,
                    "department": department,
                    "office": office,
                    "countries": ["USA"],
                    "state": state,
                    "location": location,
                    "officeState": clean(x.get("State")).upper(),
                    "officeLocation": ", ".join(unique([clean(x.get("City")), clean(x.get("State")).upper()])),
                    "type": x.get("Type") or "",
                    "published": posted[:10],
                    "deadline": deadline,
                    "codes": unique([clean(x.get("NaicsCode"))]),
                    "psc": clean(x.get("ClassificationCode")),
                    "setAsideCode": code,
                    "setAside": setaside,
                    "reference": clean(x.get("Sol#")),
                    "description": clean(x.get("Description"), 420),
                    "url": f"https://sam.gov/opp/{nid}/view",
                }
                if nid not in rows or posted > order[nid]:
                    rows[nid] = {k: v for k, v in item.items() if v not in ("", None, [])}
                    order[nid] = posted
        items = sorted(rows.values(), key=lambda r: (order[r["noticeId"]], r["noticeId"]), reverse=True)
        meta.update({
            "name": "SAM.gov Contract Opportunities public data extract",
            "publisher": "US General Services Administration",
            "url": SAM_PAGE,
            "dataUrl": SAM_URL,
            "rowsScanned": scanned,
            "eligible": len(items),
        })
        selected = items[:PER_SOURCE]
        meta["included"] = len(selected)
        return selected, meta
    finally:
        if os.path.exists(path):
            os.remove(path)


def ted_deadlines(n: dict) -> list[tuple[str, datetime]]:
    dates = unique(flat(n.get("deadline-receipt-tender-date-lot")))
    times = unique(flat(n.get("deadline-receipt-tender-time-lot")))
    out: dict[str, datetime] = {}
    for raw in dates:
        m = re.fullmatch(r"(\d{4}-\d{2}-\d{2})(Z|[+-]\d{2}:?\d{2})?", raw)
        if not m:
            continue
        day, tz = m.group(1), m.group(2) or "+01:00"
        try:
            if len(dates) == 1 and len(times) == 1 and re.fullmatch(r"\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?", times[0]):
                t = times[0]
                if not re.search(r"(?:Z|[+-]\d{2}:?\d{2})$", t):
                    t += tz
                d = datetime.fromisoformat(f"{day}T{t}".replace("Z", "+00:00"))
                value = d.isoformat()
            else:
                d = datetime.fromisoformat(f"{day}T23:59:59{tz}".replace("Z", "+00:00"))
                value = day
        except ValueError:
            continue
        out[value] = d
    return sorted(out.items(), key=lambda p: p[1])


def fetch_ted(now: datetime) -> tuple[list[dict], dict]:
    today = now.astimezone(ZoneInfo("Europe/Brussels")).date()
    since = today - timedelta(days=60)
    query = (
        f"publication-date >= {since:%Y%m%d} AND notice-type IN (cn-standard cn-social) "
        f"AND deadline-receipt-tender-date-lot >= {today:%Y%m%d} SORT BY publication-date DESC"
    )
    rows: list[dict] = []
    seen_ids: set[str] = set()
    seen_proc: set[str] = set()
    total = 0
    scanned = 0
    token = None
    page = 1
    while len(rows) < PER_SOURCE and page <= 20:
        body: dict = {
            "query": query,
            "limit": 250,
            "fields": TED_FIELDS,
            "paginationMode": "ITERATION",
        }
        if token:
            body["iterationNextToken"] = token

        def post(body=body):
            req = urllib.request.Request(
                TED_API,
                data=json.dumps(body).encode("utf-8"),
                headers={"User-Agent": UA, "Content-Type": "application/json",
                         "Accept": "application/json", "Accept-Encoding": "gzip"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=90) as resp:
                raw = resp.read()
                if resp.headers.get("Content-Encoding", "").lower() == "gzip":
                    raw = gzip.decompress(raw)
                return json.loads(raw.decode("utf-8"))

        data = retry(post, f"TED page {page}")
        if data.get("timedOut"):
            raise RuntimeError(f"TED page {page} timed out")
        notices = data.get("notices") or []
        total = int(data.get("totalNoticeCount") or total)
        scanned += len(notices)
        before = len(seen_ids)
        for n in notices:
            nid = str(n.get("publication-number") or "").strip()
            if not re.fullmatch(r"\d+-\d{4}", nid) or nid in seen_ids:
                continue
            seen_ids.add(nid)
            deadlines = ted_deadlines(n)
            future = [(v, d) for v, d in deadlines if d > now]
            if not future:
                continue
            proc = str(n.get("procedure-identifier") or "").strip()
            if proc and proc in seen_proc:
                continue
            title = first(n.get("notice-title")) or first(n.get("title-proc"))
            if not title:
                continue
            if proc:
                seen_proc.add(proc)
            buyers = unique(clean(x) for x in flat(n.get("buyer-name")))
            # Multilingual duplicates of the same buyer are uncommon; use one language.
            buyer_values = n.get("buyer-name")
            if isinstance(buyer_values, dict) and buyer_values:
                buyers = unique(clean(x) for x in flat(next(iter(buyer_values.values()))))
            value = None
            vals = unique(flat(n.get("estimated-value-proc")))
            curs = unique(flat(n.get("estimated-value-cur-proc")))
            if len(vals) == 1 and len(curs) == 1:
                try:
                    num = float(vals[0])
                    if num > 0 and num < float("inf"):
                        value = int(num) if num.is_integer() else num
                except ValueError:
                    pass
            original = ""
            titles = n.get("title-proc")
            if isinstance(titles, dict):
                original = next((clean(x) for x in flat(titles) if clean(x)), "")
            item = {
                "id": "eu-" + nid,
                "source": "EU",
                "noticeId": nid,
                "title": clean(title, 400),
                "buyer": clean("; ".join(buyers), 300),
                "countries": unique(flat(n.get("buyer-country"))),
                "type": "Contract notice (social services)" if n.get("notice-type") == "cn-social" else "Contract notice",
                "published": str(n.get("publication-date") or "")[:10],
                "deadline": future[0][0],
                "otherDeadlines": [v for v, _ in future[1:]],
                "codes": unique(flat(n.get("classification-cpv"))),
                "contractType": "; ".join(unique(flat(n.get("contract-nature-main-proc")))),
                "procedure": "; ".join(unique(flat(n.get("procedure-type")))),
                "value": value,
                "currency": curs[0] if value is not None else "",
                "description": clean(first(n.get("description-proc")), 420),
                "url": f"https://ted.europa.eu/en/notice/-/detail/{urllib.parse.quote(nid)}",
            }
            if original and original.casefold() not in item["title"].casefold():
                item["originalTitle"] = clean(original, 300)
            rows.append({k: v for k, v in item.items() if v not in ("", None, [])})
            if len(rows) >= PER_SOURCE:
                break
        print(f"[ok] TED page {page}: {len(notices)} notices, {len(rows)} kept")
        token = data.get("iterationNextToken")
        if not notices or not token:
            break
        if len(seen_ids) == before:
            raise RuntimeError("TED pagination returned no new notices")
        page += 1
    rows.sort(key=lambda r: (r["published"], int(r["noticeId"].split("-")[0])), reverse=True)
    meta = {
        "name": "TED (Tenders Electronic Daily) Search API v3",
        "publisher": "Publications Office of the European Union",
        "url": "https://ted.europa.eu/",
        "dataUrl": TED_API,
        "query": query,
        "eligible": total,
        "rowsScanned": scanned,
        "included": len(rows),
    }
    return rows, meta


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
    items = p["items"]
    us = [i for i in items if i["source"] == "US"]
    eu = [i for i in items if i["source"] == "EU"]
    countries = {c for i in eu for c in i.get("countries", [])}

    def span(rows: list[dict]) -> str:
        dates = sorted(r["published"] for r in rows if r.get("published"))
        return f"{long_date(dates[0])} to {long_date(dates[-1])}" if dates else "not available"

    return {
        "total": f"{len(items):,}",
        "us": f"{len(us):,}",
        "eu": f"{len(eu):,}",
        "countries": f"{len(countries):,}",
        "usEligible": f"{p['sources']['US']['eligible']:,}",
        "euEligible": f"{p['sources']['EU']['eligible']:,}",
        "usSetAside": f"{sum(1 for i in us if i.get('setAsideCode') not in (None, '', 'NONE')):,}",
        "usRange": span(us),
        "euRange": span(eu),
        "updated": p["updated"],
        "updatedLong": long_date(p["updated"]),
    }


def static_overview(p: dict) -> str:
    e = html.escape
    items = p["items"]

    def table(caption: str, headers: list[str], rows: list[list[str]], raw_first: bool = False) -> str:
        head = "".join(f'<th scope="col">{e(h)}</th>' for h in headers)
        body = []
        for r in rows:
            cells = f'<th scope="row">{r[0] if raw_first else e(r[0])}</th>'
            cells += "".join(f"<td>{e(c)}</td>" for c in r[1:])
            body.append(f"<tr>{cells}</tr>")
        return (f'<div class="fr-table-wrap"><table class="fr-table"><caption>{e(caption)}</caption>'
                f"<thead><tr>{head}</tr></thead><tbody>{''.join(body)}</tbody></table></div>")

    agencies = Counter(i.get("department") or i.get("buyer") or "Not listed" for i in items if i["source"] == "US")
    countries = Counter(c for i in items if i["source"] == "EU" for c in i.get("countries", []))
    names = p.get("countryNames", {})
    parts = [f'<p class="fr-muted">Figures below describe the snapshot taken {e(long_date(p["updated"]))}.</p>']
    parts.append(table("US federal departments with the most notices in this snapshot",
                       ["Department", "Notices"],
                       [[k, f"{v:,}"] for k, v in agencies.most_common(10)]))
    parts.append(table("European buyer countries with the most notices in this snapshot",
                       ["Buyer country", "Notices"],
                       [[names.get(k, k), f"{v:,}"] for k, v in countries.most_common(10)]))
    for src, caption in (("US", "Recently published US opportunities"), ("EU", "Recently published European tenders")):
        rows = []
        for i in [x for x in items if x["source"] == src][:8]:
            link = f'<a href="{e(i["url"], quote=True)}" rel="noopener">{e(i["title"])}</a>'
            rows.append([link, i.get("buyer") or "Not listed", i["deadline"][:10]])
        parts.append(table(caption, ["Notice", "Buyer", "Deadline"], rows, raw_first=True))
    return "\n".join(parts)


def update_pages(p: dict) -> None:
    vals = summary_values(p)
    page = os.path.join(ROOT, "tools", SLUG, "index.html")
    paths = [page, os.path.join(ROOT, "index.html"), os.path.join(ROOT, "tools", "index.html")]
    span = re.compile(r'(<span\b[^>]*\bdata-uet="([A-Za-z]+)"[^>]*>)(.*?)(</span>)', re.S)
    for path in paths:
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            old = f.read()

        def repl(m: re.Match) -> str:
            key = m.group(2)
            if key not in vals:
                raise RuntimeError(f"unknown data-uet marker: {key}")
            return m.group(1) + html.escape(vals[key]) + m.group(4)

        new = span.sub(repl, old)
        if path == page:
            new = re.sub(
                r"(<!-- uet-overview -->).*?(<!-- /uet-overview -->)",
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
    ap = argparse.ArgumentParser(description="Refresh the US and EU public tenders snapshot.")
    ap.add_argument("--out", default=OUT_PATH, help="output JSON path")
    ap.add_argument("--no-pages", action="store_true", help="do not update HTML pages")
    ap.add_argument("--pages-only", action="store_true", help="update HTML pages from the existing snapshot")
    args = ap.parse_args()

    if args.pages_only:
        with open(OUT_PATH, encoding="utf-8") as f:
            update_pages(json.load(f))
        return 0

    now = datetime.now(timezone.utc)
    try:
        us, us_meta = fetch_sam(now)
        print(f"[ok] SAM.gov: {len(us)} kept of {us_meta['eligible']} eligible")
        eu, eu_meta = fetch_ted(now)
        if len(us) < 100 or len(eu) < 100:
            raise RuntimeError(f"too few notices returned (US {len(us)}, EU {len(eu)})")
    except Exception as exc:
        print(f"[error] Tender refresh failed: {exc}; keeping existing snapshot.", file=sys.stderr)
        return 1

    items = sorted(us + eu, key=lambda r: (r.get("published", ""), r["id"]), reverse=True)
    used = sorted({c for i in items for c in i.get("countries", [])})
    payload = {
        "generatedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updated": now.astimezone(ZoneInfo("America/Phoenix")).date().isoformat(),
        "description": "Newest open US federal contract opportunities and European contract notices with future deadlines, selected separately from each official source.",
        "sources": {"US": us_meta, "EU": eu_meta},
        "licenses": {
            "US": "https://www.usa.gov/government-works",
            "EU": "https://ted.europa.eu/en/legal-notice",
        },
        "totalCount": len(items),
        "countryNames": {c: COUNTRIES.get(c, c) for c in used},
        "items": items,
    }
    atomic_write(args.out, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    if not args.no_pages and os.path.abspath(args.out) == os.path.abspath(OUT_PATH):
        update_pages(payload)
    print(f"Wrote {len(items)} notices to {args.out} ({os.path.getsize(args.out):,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
