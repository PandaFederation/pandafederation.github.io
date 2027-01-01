#!/usr/bin/env python3
"""Fetch a nationwide sample of US healthcare providers from the official CMS NPPES API.

For each of the 50 states and the District of Columbia, query four selected
provider categories. The result is a sample, not the complete NPI registry.
The official NIH National Library of Medicine Clinical Tables service is used
as a fallback for any query that CMS cannot answer. If either source cannot
complete a query, the existing snapshot is left unchanged.

Python 3 standard library only. Run weekly (or on demand) from anywhere:
  python3 scripts/refresh_npi_lookup_data.py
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
import threading
import time
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import UTC, datetime
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLUG = "npi-lookup"
OUT_PATH = os.path.join(ROOT, "tools", SLUG, "npi-data.json")
CMS_URL = "https://npiregistry.cms.hhs.gov/api/"
NLM_URL = "https://clinicaltables.nlm.nih.gov/api/"
UA = (
    "PandaFederation-NPILookup/1.0 (+https://pandafederation.com/tools/npi-lookup/; "
    "mailto:support@pandafederation.com)"
)
STATES = [
    "AL",
    "AK",
    "AZ",
    "AR",
    "CA",
    "CO",
    "CT",
    "DE",
    "DC",
    "FL",
    "GA",
    "HI",
    "ID",
    "IL",
    "IN",
    "IA",
    "KS",
    "KY",
    "LA",
    "ME",
    "MD",
    "MA",
    "MI",
    "MN",
    "MS",
    "MO",
    "MT",
    "NE",
    "NV",
    "NH",
    "NJ",
    "NM",
    "NY",
    "NC",
    "ND",
    "OH",
    "OK",
    "OR",
    "PA",
    "RI",
    "SC",
    "SD",
    "TN",
    "TX",
    "UT",
    "VT",
    "VA",
    "WA",
    "WV",
    "WI",
    "WY",
]
CATEGORIES = [
    ("Family Medicine", "NPI-1", "Family Medicine"),
    ("Dentist", "NPI-1", "Dentist"),
    ("Hospital", "NPI-2", "General Acute Care Hospital"),
    ("Pharmacy", "NPI-2", "Pharmacy"),
]
PER_QUERY = 15
NLM_FIELDS = {
    "family medicine": 'licenses.taxonomy.classification:"Family Medicine"',
    "dentist": "licenses.taxonomy.classification:Dentist",
    "general acute care hospital": (
        'licenses.taxonomy.classification:"General Acute Care Hospital"'
    ),
    "pharmacy": "licenses.taxonomy.classification:Pharmacy",
}

LOCK = threading.RLock()
INFLIGHT: dict[str, Future] = {}
BLOCKED: dict[str, float] = {}
NEXT_REQUEST: dict[str, float] = {}


class RefreshError(RuntimeError):
    def __init__(self, code: str, source: str, retry_after: int | None = None):
        self.payload = {
            "error_code": code,
            "retry_after_seconds": retry_after,
            "upstream_source": source,
        }
        super().__init__(json.dumps(self.payload))


def retry_delay(headers, attempt: int, now: datetime | None = None) -> int:
    delay = 2 ** (attempt + 1)
    now = now or datetime.now(UTC)
    h = {
        str(k).lower(): str(v).strip() for k, v in (headers.items() if headers else [])
    }
    values: list[int] = []
    value = h.get("retry-after", "")
    if value:
        try:
            if value.isdigit():
                values.append(int(value))
            else:
                when = email.utils.parsedate_to_datetime(value)
                if when.tzinfo is None:
                    when = when.replace(tzinfo=UTC)
                values.append(int((when - now).total_seconds()) + 1)
        except (TypeError, ValueError, OverflowError):
            pass
    for key in ("x-ratelimit-reset", "ratelimit-reset"):
        value = h.get(key, "")
        if value.isdigit():
            reset = int(value)
            if reset > 1_000_000_000:
                reset = int(reset - now.timestamp()) + 1
            values.append(reset)
    for value in values:
        delay = max(delay, value)
    return max(0, min(delay, 60))


def valid_npi(value: str) -> bool:
    if not re.fullmatch(r"[0-9]{10}", value or ""):
        return False
    total = 0
    for i, ch in enumerate(reversed("80840" + value)):
        d = int(ch)
        if i % 2:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def _fetch(url: str, auth_mode: str = "keyless"):
    host = urlsplit(url).netloc
    key = f"{host}|{auth_mode}"
    code, wait = "UPSTREAM_ERROR", None
    for attempt in range(4):
        while True:
            with LOCK:
                now = time.monotonic()
                ready = max(BLOCKED.get(key, 0), NEXT_REQUEST.get(key, 0))
                if ready <= now:
                    NEXT_REQUEST[key] = now + 0.25
                    break
            time.sleep(min(ready - now, 1))
        wait = None
        req = urllib.request.Request(
            url, headers={"User-Agent": UA, "Accept": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                data = json.loads(response.read().decode("utf-8"))
                h = response.headers
                remaining = h.get("X-RateLimit-Remaining", h.get("RateLimit-Remaining"))
                if remaining is not None and str(remaining).strip() == "0":
                    with LOCK:
                        BLOCKED[key] = max(
                            BLOCKED.get(key, 0), time.monotonic() + retry_delay(h, 0)
                        )
                if isinstance(data, dict) and data.get("Errors"):
                    raise RefreshError("API_ERROR", host)
                return data
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504):
                raise RefreshError(f"HTTP_{exc.code}", host) from None
            code = "RATE_LIMITED" if exc.code == 429 else f"HTTP_{exc.code}"
            wait = retry_delay(exc.headers, attempt)
        except (urllib.error.URLError, TimeoutError, OSError):
            code = "NETWORK_ERROR"
            wait = retry_delay(None, attempt)
        except (json.JSONDecodeError, UnicodeDecodeError):
            code = "INVALID_RESPONSE"
            wait = retry_delay(None, attempt)
        with LOCK:
            BLOCKED[key] = max(BLOCKED.get(key, 0), time.monotonic() + (wait or 0))
        if attempt < 3:
            print(f"[warn] {url} -> {code}; retrying in {wait}s", file=sys.stderr)
    raise RefreshError(code, host, wait)


def fetch_json(url: str, auth_mode: str = "keyless"):
    key = f"{auth_mode}|{url}"
    with LOCK:
        future = INFLIGHT.get(key)
        owner = future is None
        if owner:
            future = Future()
            INFLIGHT[key] = future
    if not owner:
        return future.result()
    try:
        result = _fetch(url, auth_mode)
        future.set_result(result)
        return result
    except BaseException as exc:
        future.set_exception(exc)
        raise
    finally:
        with LOCK:
            INFLIGHT.pop(key, None)


def clean(value) -> str:
    if value is None:
        return ""
    text = " ".join(str(value).split())
    return "" if text in ("--", "<UNAVAIL>") else text


def join(*values) -> str:
    return " ".join(x for x in (clean(v) for v in values) if x)


def zip_code(value) -> str:
    text = clean(value)
    if re.fullmatch(r"[0-9]{9}", text):
        return text[:5] + "-" + text[5:]
    return text


def cms_record(r: dict, state: str, category: str) -> dict | None:
    if not isinstance(r, dict):
        raise RefreshError("INVALID_RECORD", "npiregistry.cms.hhs.gov")
    npi = str(r.get("number", ""))
    basic = r.get("basic")
    if not isinstance(basic, dict) or not valid_npi(npi):
        raise RefreshError("INVALID_RECORD", "npiregistry.cms.hhs.gov")
    if basic.get("status") != "A":
        return None
    kind = r.get("enumeration_type")
    locations = [
        a for a in r.get("addresses") or [] if a.get("address_purpose") == "LOCATION"
    ]
    locations += list(r.get("practiceLocations") or [])
    loc = next((a for a in locations if a.get("state") == state), None)
    if loc is None:
        return None
    if kind == "NPI-2":
        name = clean(basic.get("organization_name"))
    elif kind == "NPI-1":
        name = join(
            basic.get("first_name"),
            basic.get("middle_name"),
            basic.get("last_name"),
            basic.get("name_suffix"),
        )
    else:
        raise RefreshError("INVALID_RECORD", "npiregistry.cms.hhs.gov")
    if not name:
        raise RefreshError("INVALID_RECORD", "npiregistry.cms.hhs.gov")
    taxes = sorted(r.get("taxonomies") or [], key=lambda t: not t.get("primary"))
    others = []
    for o in r.get("other_names") or []:
        other = clean(o.get("organization_name")) or join(
            o.get("first_name"), o.get("middle_name"), o.get("last_name")
        )
        if other and other not in others:
            others.append(other)
    return {
        "npi": npi,
        "name": name,
        "credential": clean(basic.get("credential")),
        "type": kind,
        "category": category,
        "address": ", ".join(
            x
            for x in (
                join(loc.get("address_1"), loc.get("address_2")),
                clean(loc.get("city")),
                join(loc.get("state"), zip_code(loc.get("postal_code"))),
            )
            if x
        ),
        "city": clean(loc.get("city")),
        "state": state,
        "zip": clean(loc.get("postal_code"))[:5],
        "phone": clean(loc.get("telephone_number")),
        "taxonomies": [
            {
                "code": clean(t.get("code")),
                "desc": clean(t.get("desc")),
                "primary": bool(t.get("primary")),
                "license": clean(t.get("license")),
                "licenseState": clean(t.get("state")),
            }
            for t in taxes
        ],
        "otherNames": others,
        "enumerated": clean(basic.get("enumeration_date")),
        "lastUpdated": clean(basic.get("last_updated")),
        "source": "CMS NPPES",
    }


def iso_date(value) -> str:
    text = clean(value)
    try:
        return datetime.strptime(text, "%m/%d/%Y").date().isoformat()
    except ValueError:
        return text


def nlm_fallback(state: str, category: str, kind: str, taxonomy: str) -> list[dict]:
    service = "npi_idv" if kind == "NPI-1" else "npi_org"
    params = {
        "terms": "",
        "q": f"addr_practice.state:{state} AND {NLM_FIELDS[taxonomy.lower()]}",
        "count": 60,
        "offset": 0,
        "df": "NPI",
        "ef": (
            "provider_type:pt,name:nm,addr_practice:addr,licenses:lic,"
            "name_other:other,misc.enumeration_date:enumerated,misc.last_update_date:updated"
        ),
    }
    data = fetch_json(NLM_URL + service + "/v3/search?" + urlencode(params))
    host = "clinicaltables.nlm.nih.gov"
    if (
        not isinstance(data, list)
        or len(data) < 3
        or not isinstance(data[1], list)
        or not isinstance(data[0], int)
    ):
        raise RefreshError("INVALID_RESPONSE", host)
    extra = data[2] or {}
    out = []
    try:
        for i, code in enumerate(data[1]):

            def get(field, default, i=i):
                arr = extra.get(field) or []
                value = arr[i] if i < len(arr) else None
                return default if value is None else value

            npi = str(code)
            if not valid_npi(npi):
                raise ValueError("invalid NPI")
            nm, addr = get("nm", {}), get("addr", {})
            if isinstance(nm, list):
                nm = nm[0] if nm else {}
            if addr.get("state") != state:
                continue
            if kind == "NPI-2":
                name = clean(nm.get("full"))
            else:
                name = join(
                    nm.get("first"), nm.get("middle"), nm.get("last"), nm.get("suffix")
                )
                name = name or clean(nm.get("full"))
            if not name:
                raise ValueError("missing name")
            licenses = sorted(
                get("lic", []), key=lambda t: t.get("is_primary_taxonomy") != "Y"
            )
            other = get("other", [])
            if isinstance(other, dict):
                other = [other]
            z = clean(addr.get("zip"))
            z4 = clean(addr.get("zip4"))
            out.append(
                {
                    "npi": npi,
                    "name": name,
                    "credential": clean(nm.get("credential")),
                    "type": kind,
                    "category": category,
                    "address": clean(addr.get("full")),
                    "city": clean(addr.get("city")),
                    "state": state,
                    "zip": z[:5],
                    "phone": clean(addr.get("phone")),
                    "taxonomies": [
                        {
                            "code": clean((t.get("taxonomy") or {}).get("code")),
                            "desc": ", ".join(
                                x
                                for x in (
                                    clean(
                                        (t.get("taxonomy") or {}).get("classification")
                                    ),
                                    clean(
                                        (t.get("taxonomy") or {}).get("specialization")
                                    ),
                                )
                                if x
                            ),
                            "primary": t.get("is_primary_taxonomy") == "Y",
                            "license": clean(t.get("lic_number")),
                            "licenseState": clean(t.get("lic_state")),
                        }
                        for t in licenses
                    ],
                    "otherNames": [
                        clean(o.get("full"))
                        for o in other
                        if isinstance(o, dict) and o.get("full")
                    ],
                    "enumerated": iso_date(get("enumerated", "")),
                    "lastUpdated": iso_date(get("updated", "")),
                    "source": "NIH NLM",
                }
            )
            if z and z4:
                current = out[-1]["address"]
                if current.endswith(z):
                    out[-1]["address"] = current + "-" + z4
            if len(out) >= PER_QUERY:
                break
    except (AttributeError, TypeError, ValueError, IndexError):
        raise RefreshError("INVALID_RECORD", host) from None
    return out


def collect(state: str, category: str, kind: str, taxonomy: str) -> list[dict]:
    params = {
        "version": "2.1",
        "state": state,
        "enumeration_type": kind,
        "taxonomy_description": taxonomy,
        "address_purpose": "LOCATION",
        "limit": 60,
    }
    try:
        data = fetch_json(CMS_URL + "?" + urlencode(params))
        if not isinstance(data, dict) or not isinstance(data.get("results", []), list):
            raise RefreshError("INVALID_RESPONSE", "npiregistry.cms.hhs.gov")
        if "results" not in data and data.get("result_count") != 0:
            raise RefreshError("INVALID_RESPONSE", "npiregistry.cms.hhs.gov")
        out = []
        for r in data.get("results") or []:
            rec = cms_record(r, state, category)
            if rec and rec["type"] == kind:
                out.append(rec)
            if len(out) >= PER_QUERY:
                break
        return out
    except RefreshError as exc:
        print(
            f"[warn] {state} {category}: {exc}; using NIH NLM fallback",
            file=sys.stderr,
        )
        return nlm_fallback(state, category, kind, taxonomy)


def build_payload(results: list[tuple[str, list[dict]]], now: datetime) -> dict:
    items: dict[str, dict] = {}
    for _, records in results:
        for rec in records:
            items.setdefault(rec["npi"], rec)
    ordered = sorted(items.values(), key=lambda r: (r["state"], r["name"], r["npi"]))
    by_state = Counter(r["state"] for r in ordered)
    missing = [s for s in STATES if not by_state[s]]
    if len(ordered) < 1000 or missing:
        raise RefreshError("INCOMPLETE_SNAPSHOT", "npiregistry.cms.hhs.gov")
    return {
        "generatedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updated": now.astimezone(ZoneInfo("America/Phoenix")).date().isoformat(),
        "description": (
            "Sample of active US healthcare provider records: up to 15 individual Family Medicine "
            "providers, 15 individual dentists, 15 hospital organizations, and 15 pharmacy "
            "organizations in each of the 50 states and the District of Columbia. Not the "
            "complete NPI registry."
        ),
        "source": CMS_URL,
        "fallbackSource": NLM_URL,
        "totalCount": len(ordered),
        "stateCount": len(by_state),
        "individualCount": sum(r["type"] == "NPI-1" for r in ordered),
        "organizationCount": sum(r["type"] == "NPI-2" for r in ordered),
        "fallbackCount": sum(r["source"] != "CMS NPPES" for r in ordered),
        "items": ordered,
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
        "states": str(p["stateCount"]),
        "individuals": f"{p['individualCount']:,}",
        "organizations": f"{p['organizationCount']:,}",
        "updated": p["updated"],
        "updatedLong": long_date(p["updated"]),
    }


def static_overview(p: dict) -> str:
    e = html.escape
    counts: dict[str, Counter] = {s: Counter() for s in STATES}
    for r in p["items"]:
        counts[r["state"]][r["category"]] += 1
    rows = []
    for s in STATES:
        c = counts[s]
        cells = "".join(f"<td>{c[name]}</td>" for name, _, _ in CATEGORIES)
        rows.append(
            f'<tr><th scope="row">{e(s)}</th>{cells}<td>{sum(c.values())}</td></tr>'
        )
    heads = "".join(f'<th scope="col">{e(name)}</th>' for name, _, _ in CATEGORIES)
    return (
        '<details class="fr-more-filters"><summary>Saved snapshot counts by state</summary>'
        '<div class="fr-table-wrap"><table class="fr-table">'
        "<caption>Provider records in the saved snapshot</caption>"
        f'<thead><tr><th scope="col">State</th>{heads}<th scope="col">Total</th></tr></thead>'
        "<tbody>" + "".join(rows) + "</tbody></table></div></details>"
    )


def update_pages(p: dict) -> None:
    vals = summary_values(p)
    page = os.path.join(ROOT, "tools", SLUG, "index.html")
    paths = [
        page,
        os.path.join(ROOT, "index.html"),
        os.path.join(ROOT, "tools", "index.html"),
    ]
    span = re.compile(
        r'(<span\b[^>]*\bdata-npi="([A-Za-z]+)"[^>]*>)(.*?)(</span>)', re.DOTALL
    )
    for path in paths:
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            old = f.read()

        def repl(m: re.Match) -> str:
            key = m.group(2)
            if key not in vals:
                raise RuntimeError(f"unknown data-npi marker: {key}")
            return m.group(1) + html.escape(vals[key]) + m.group(4)

        new = span.sub(repl, old)
        if path == page:
            new = re.sub(
                r"(<!-- npi-overview -->).*?(<!-- /npi-overview -->)",
                lambda m: m.group(1) + "\n" + static_overview(p) + "\n" + m.group(2),
                new,
                flags=re.DOTALL,
            )
            new = re.sub(
                r'("dateModified"\s*:\s*")\d{4}-\d{2}-\d{2}(")',
                lambda m: m.group(1) + p["updated"] + m.group(2),
                new,
            )
            new = re.sub(
                r'("numberOfItems"\s*:\s*)\d+',
                lambda m: m.group(1) + str(p["totalCount"]),
                new,
            )
            new = re.sub(
                r'("size"\s*:\s*")[0-9,]+ provider records(")',
                lambda m: (
                    m.group(1) + f"{p['totalCount']} provider records" + m.group(2)
                ),
                new,
            )
        if new != old:
            atomic_write(path, new)


def main() -> int:
    ap = argparse.ArgumentParser(description="Refresh the NPI provider snapshot.")
    ap.add_argument("--out", default=OUT_PATH, help="output JSON path")
    ap.add_argument("--no-pages", action="store_true", help="do not update HTML pages")
    ap.add_argument(
        "--pages-only",
        action="store_true",
        help="update HTML pages from the existing snapshot",
    )
    args = ap.parse_args()
    if args.pages_only:
        with open(OUT_PATH, encoding="utf-8") as f:
            update_pages(json.load(f))
        return 0
    try:
        jobs = [(s, *c) for s in STATES for c in CATEGORIES]
        previous = None
        if os.path.exists(OUT_PATH):
            with open(OUT_PATH, encoding="utf-8") as f:
                previous = json.load(f)
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = [pool.submit(collect, *job) for job in jobs]
            try:
                results = [
                    (job[0], future.result())
                    for job, future in zip(jobs, futures, strict=True)
                ]
            except Exception:
                for future in futures:
                    future.cancel()
                raise
        payload = build_payload(results, datetime.now(UTC))
        if previous and payload["totalCount"] < previous.get("totalCount", 0) * 0.8:
            raise RefreshError("UNEXPECTED_SNAPSHOT_DROP", "npiregistry.cms.hhs.gov")
    except Exception as exc:  # noqa: BLE001 - preserve the previous snapshot on any failure
        detail = (
            exc.payload
            if isinstance(exc, RefreshError)
            else {
                "error_code": "REFRESH_FAILED",
                "retry_after_seconds": None,
                "upstream_source": "npiregistry.cms.hhs.gov",
            }
        )
        print(
            f"[error] NPI refresh failed: {json.dumps(detail)}; keeping existing snapshot.",
            file=sys.stderr,
        )
        return 1
    atomic_write(
        args.out, json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    )
    if not args.no_pages and os.path.abspath(args.out) == os.path.abspath(OUT_PATH):
        update_pages(payload)
    print(f"Wrote {payload['totalCount']} provider records to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
