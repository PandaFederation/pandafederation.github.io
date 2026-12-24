#!/usr/bin/env python3
"""Build the H-1B LCA Visa Sponsor & Wage Explorer snapshot from official DOL OFLC disclosure data.

Source (official, public U.S. Department of Labor quarterly LCA Programs disclosure Excel files):
  - Listing: https://www.dol.gov/agencies/eta/foreign-labor/performance
  - Files:   https://www.dol.gov/media/LCA_Disclosure_Data_FY<YYYY>_Q<n>.xlsx  (H-1B, H-1B1, E-3)
dol.gov blocks generic clients, so requests send the same browser-style User-Agent as the
Panda Federation H-1B LCA Sponsor Leads Apify Actor.

Picks the newest available FY/quarter file (or --file for a local copy), streams the sheet with
openpyxl in read-only mode, aggregates certified LCA cases per employer, and writes a compact
column-oriented JSON snapshot to tools/h1b-visa-sponsors/h1b-data.json.

Requires: openpyxl (pip install openpyxl). Run from anywhere:
  python3 scripts/refresh_h1b_data.py
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from datetime import date, datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "tools", "h1b-visa-sponsors", "h1b-data.json")
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/120.0.0.0 Safari/537.36 PandaFederation-H1BLCA/1.0 "
      "(https://apify.com/pandadad0214/h1b-lca-sponsor-leads)")
FILE_URL = "https://www.dol.gov/media/LCA_Disclosure_Data_FY{fy}_Q{q}.xlsx"
LISTING_URL = "https://www.dol.gov/agencies/eta/foreign-labor/performance"

TOP_N = 1500
TOP_TITLES = 8
TOP_STATES = 60
ANNUAL = {"year": 1, "hour": 2080, "week": 52, "bi-weekly": 26, "biweekly": 26, "month": 12}


def _req(url: str, method: str = "GET"):
    req = urllib.request.Request(url, method=method, headers={
        "User-Agent": UA,
        "Accept": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/html,*/*",
    })
    return urllib.request.urlopen(req, timeout=600)


def candidates() -> list[tuple[int, int]]:
    today = date.today()
    fy_now = today.year + 1 if today.month >= 10 else today.year
    out = []
    for fy in range(fy_now + 1, fy_now - 3, -1):
        for q in (4, 3, 2, 1):
            out.append((fy, q))
    return out


def find_latest() -> tuple[str, str]:
    listed = set()
    try:
        html = _req(LISTING_URL).read().decode("utf-8", "replace")
        listed = {(int(a), int(b)) for a, b in re.findall(r"LCA_Disclosure_Data_FY(\d{4})_Q(\d)\.xlsx", html)}
    except Exception as e:  # listing blocked: fall back to probing file names
        print("listing unavailable:", e, file=sys.stderr)
    order = candidates()
    if listed:
        order = sorted(listed, reverse=True) + [c for c in order if c not in listed]
    for fy, q in order:
        url = FILE_URL.format(fy=fy, q=q)
        try:
            with _req(url, "HEAD") as r:
                if r.status == 200 and "spreadsheet" in (r.headers.get("content-type") or ""):
                    return url, f"FY{fy}_Q{q}"
        except urllib.error.HTTPError:
            continue
        except Exception as e:
            print("probe failed", url, e, file=sys.stderr)
    raise SystemExit("No DOL LCA disclosure file found")


def download(url: str, dest: str) -> None:
    with _req(url) as r, open(dest, "wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)


def num(v):
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(str(v).replace(",", "").replace("$", "").strip())
    except ValueError:
        return None


def annualize(amount, unit):
    a = num(amount)
    if a is None or a <= 0:
        return None
    f = ANNUAL.get(str(unit or "Year").strip().lower())
    if not f:
        return None
    v = a * f
    if v < 1000 or v > 5_000_000:  # drop obviously bad entries (e.g. hourly typed as yearly)
        return None
    return v


def median(vals: list[float]):
    if not vals:
        return None
    s = sorted(vals)
    n = len(s)
    m = s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2
    return int(round(m))


def title_case_city(s: str) -> str:
    s = (s or "").strip()
    return s.title() if s.isupper() or s.islower() else s


def build(path: str, period: str, source_url: str, top_n: int) -> dict:
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True)
    ws = wb.worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(h or "").strip().upper() for h in next(rows)]
    ix = {h: i for i, h in enumerate(header)}
    need = ["CASE_NUMBER", "CASE_STATUS", "DECISION_DATE", "VISA_CLASS", "JOB_TITLE", "SOC_CODE", "SOC_TITLE",
            "TOTAL_WORKER_POSITIONS", "EMPLOYER_NAME", "EMPLOYER_CITY", "EMPLOYER_STATE", "WORKSITE_STATE",
            "WAGE_RATE_OF_PAY_FROM", "WAGE_UNIT_OF_PAY", "PREVAILING_WAGE", "PW_UNIT_OF_PAY", "PW_WAGE_LEVEL"]
    missing = [k for k in need if k not in ix]
    if missing:
        raise SystemExit(f"Missing columns: {missing}")

    status = Counter()
    visa_all = Counter()
    total_cases = 0
    decisions = []
    emp = {}
    all_cert_employers = set()
    cert_workers = 0
    state_cert = Counter()
    soc_cert = Counter()
    soc_titles = {}
    soc_wages = defaultdict(list)
    all_wages = []

    for r in rows:
        st = r[ix["CASE_STATUS"]]
        if st is None:
            continue
        st = str(st).strip()
        total_cases += 1
        status[st] += 1
        visa = str(r[ix["VISA_CLASS"]] or "").strip()
        visa_all[visa] += 1
        d = r[ix["DECISION_DATE"]]
        if isinstance(d, datetime):
            decisions.append(d.date())
        elif isinstance(d, date):
            decisions.append(d)
        if st != "Certified":
            continue
        name_raw = str(r[ix["EMPLOYER_NAME"]] or "").strip()
        if not name_raw:
            continue
        key = re.sub(r"\s+", " ", name_raw).upper()
        all_cert_employers.add(key)
        e = emp.get(key)
        if e is None:
            e = emp[key] = {
                "names": Counter(), "hq": Counter(), "cases": 0, "workers": 0, "visa": Counter(),
                "titles": Counter(), "states": Counter(), "wages": [], "pw": [], "levels": Counter(),
            }
        e["names"][name_raw] += 1
        e["hq"][(title_case_city(str(r[ix["EMPLOYER_CITY"]] or "")), str(r[ix["EMPLOYER_STATE"]] or "").strip().upper())] += 1
        e["cases"] += 1
        w = num(r[ix["TOTAL_WORKER_POSITIONS"]]) or 0
        e["workers"] += int(w)
        cert_workers += int(w)
        e["visa"][visa] += 1
        soc_title = str(r[ix["SOC_TITLE"]] or "").strip()
        soc_code = str(r[ix["SOC_CODE"]] or "").strip()
        job = str(r[ix["JOB_TITLE"]] or "").strip()
        label = soc_title or job
        if label:
            e["titles"][label] += 1
        ws_state = str(r[ix["WORKSITE_STATE"]] or "").strip().upper()
        if ws_state:
            e["states"][ws_state] += 1
            state_cert[ws_state] += 1
        wage = annualize(r[ix["WAGE_RATE_OF_PAY_FROM"]], r[ix["WAGE_UNIT_OF_PAY"]])
        if wage:
            e["wages"].append(wage)
            all_wages.append(wage)
        pw = annualize(r[ix["PREVAILING_WAGE"]], r[ix["PW_UNIT_OF_PAY"]])
        if pw:
            e["pw"].append(pw)
        lvl = str(r[ix["PW_WAGE_LEVEL"]] or "").strip().upper()
        if lvl in ("I", "II", "III", "IV"):
            e["levels"][lvl] += 1
        if soc_code:
            soc_cert[(soc_code, soc_title)] += 1
            if wage:
                soc_wages[(soc_code, soc_title)].append(wage)

    ranked = sorted(emp.items(), key=lambda kv: (-kv[1]["cases"], kv[0]))[:top_n]
    cols = ["name", "hq_city", "hq_state", "certified", "workers", "h1b", "h1b1", "e3",
            "median_wage", "median_pw", "min_wage", "max_wage", "levels", "titles", "states"]
    out_rows = []
    covered = 0
    for key, e in ranked:
        covered += e["cases"]
        hq = e["hq"].most_common(1)[0][0]
        name = e["names"].most_common(1)[0][0]
        h1b = e["visa"].get("H-1B", 0)
        h1b1 = sum(v for k, v in e["visa"].items() if k.startswith("H-1B1"))
        e3 = sum(v for k, v in e["visa"].items() if k.startswith("E-3"))
        out_rows.append([
            name, hq[0], hq[1], e["cases"], e["workers"], h1b, h1b1, e3,
            median(e["wages"]), median(e["pw"]),
            int(round(min(e["wages"]))) if e["wages"] else None,
            int(round(max(e["wages"]))) if e["wages"] else None,
            [e["levels"].get(x, 0) for x in ("I", "II", "III", "IV")],
            [[t, c] for t, c in e["titles"].most_common(TOP_TITLES)],
            [[s, c] for s, c in e["states"].most_common(TOP_STATES)],
        ])

    socs = [[code, title, c, median(soc_wages[(code, title)])]
            for (code, title), c in soc_cert.most_common(25)]
    certified = status.get("Certified", 0)
    label = period.replace("_", " ")
    return {
        "title": "H-1B LCA Visa Sponsor & Wage Explorer snapshot",
        "source": "U.S. Department of Labor, Employment and Training Administration, Office of Foreign Labor Certification (OFLC), LCA Programs disclosure data",
        "source_url": source_url,
        "listing_url": LISTING_URL,
        "source_file": os.path.basename(source_url),
        "period": label,
        "decision_date_range": {
            "from": min(decisions).isoformat() if decisions else None,
            "to": max(decisions).isoformat() if decisions else None,
        },
        "updated": datetime.now(timezone.utc).date().isoformat(),
        "license": "https://www.usa.gov/government-works",
        "notes": [
            "Counts are LCA cases with CASE_STATUS = 'Certified' (Certified - Withdrawn, Withdrawn and Denied are excluded from sponsor counts).",
            "Wages are annualized: Hour x 2080, Week x 52, Bi-Weekly x 26, Month x 12. Offered wage uses WAGE_RATE_OF_PAY_FROM.",
            f"employers lists the top {len(out_rows)} employers by certified LCA cases in this file.",
            "Worksite state is the primary place of employment (WORKSITE_STATE) on the LCA.",
        ],
        "totals": {
            "cases_in_file": total_cases,
            "certified": certified,
            "status_counts": dict(status.most_common()),
            "visa_counts": dict(visa_all.most_common()),
            "certified_employers": len(all_cert_employers),
            "certified_worker_positions": cert_workers,
            "median_offered_wage": median(all_wages),
            "top_employers_listed": len(out_rows),
            "certified_cases_covered_by_listed": covered,
        },
        "states": [[s, c] for s, c in state_cert.most_common()],
        "top_occupations": socs,
        "columns": cols,
        "employers": out_rows,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--file", help="local LCA disclosure .xlsx (skip download)")
    ap.add_argument("--period", help="period label for --file, e.g. FY2026_Q4")
    ap.add_argument("--out", default=OUT_PATH)
    ap.add_argument("--top", type=int, default=TOP_N)
    a = ap.parse_args()
    if a.file:
        path = a.file
        m = re.search(r"FY(\d{4})_Q(\d)", a.period or a.file)
        period = f"FY{m.group(1)}_Q{m.group(2)}" if m else "unknown"
        source_url = FILE_URL.format(fy=m.group(1), q=m.group(2)) if m else a.file
        payload = build(path, period, source_url, a.top)
    else:
        url, period = find_latest()
        print("latest:", url)
        with tempfile.TemporaryDirectory() as td:
            path = os.path.join(td, os.path.basename(url))
            download(url, path)
            payload = build(path, period, url, a.top)
    if not payload["employers"]:
        raise SystemExit("No employers aggregated; refusing to write empty snapshot")
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    tmp = a.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, a.out)
    t = payload["totals"]
    print(f"wrote {a.out}: {payload['period']} cases={t['cases_in_file']} certified={t['certified']} "
          f"employers_listed={t['top_employers_listed']} size={os.path.getsize(a.out)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
