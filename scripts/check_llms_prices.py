#!/usr/bin/env python3
"""Fail if llms.txt or llms-full.txt list rates differ from pricing.md.

pricing.md is rebuilt from the Apify Store API. llms.txt lists the same
"USD per" list rates beside each Actor URL. llms-full.txt repeats pricing.md
and also has "Transparent pricing" sentences on Actor pages.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ACTOR = re.compile(r"https://apify\.com/pandadad0214/[a-z0-9-]+")
RATE = re.compile(r"\$?([0-9]+(?:\.[0-9]+)?) USD per")

def list_rate_lines(text):
    out = {}
    for line in text.splitlines():
        if "List rate:" not in line and "USD per" not in line:
            continue
        m = ACTOR.search(line)
        if not m:
            continue
        rates = RATE.findall(line)
        if rates:
            out[m.group(0)] = rates
    return out

def transparent_rates(text):
    out = {}
    lines = text.splitlines()
    for i, line in enumerate(lines):
        if "Transparent pricing:" not in line:
            continue
        window = "\n".join(lines[i:i + 3])
        actor = ACTOR.search(window)
        rates = RATE.findall(line)
        if actor and rates:
            out.setdefault(actor.group(0), [])
            for rate in rates:
                if rate not in out[actor.group(0)]:
                    out[actor.group(0)].append(rate)
    return out

def main():
    base = list_rate_lines((ROOT / "pricing.md").read_text(encoding="utf-8"))
    errors = []
    priced = {u: r for u, r in base.items() if r}
    if len(priced) < 40:
        errors.append(f"pricing.md: only {len(priced)} actor list rates found")
    llms = list_rate_lines((ROOT / "llms.txt").read_text(encoding="utf-8"))
    full = list_rate_lines((ROOT / "llms-full.txt").read_text(encoding="utf-8"))
    for name, got in (("llms.txt", llms), ("llms-full.txt", full)):
        for url, rates in priced.items():
            if url not in got:
                errors.append(f"{name}: missing list rates for {url}")
            elif got[url] != rates:
                errors.append(f"{name}: {url} has {got[url]} but pricing.md has {rates}")
    for url, rates in transparent_rates((ROOT / "llms-full.txt").read_text(encoding="utf-8")).items():
        if url in priced and any(rate not in priced[url] for rate in rates):
            errors.append(f"llms-full.txt transparent pricing: {url} has {rates} but pricing.md has {priced[url]}")
    llms_text = (ROOT / "llms.txt").read_text(encoding="utf-8")
    for token in ("$19", "$39", "$15", "$29", "$9 per month"):
        if token not in llms_text:
            errors.append(f"llms.txt: missing Stripe price {token}")
    if errors:
        print("FAIL")
        for e in errors:
            print(e)
        return 1
    print(f"OK llms prices match pricing.md for {len(priced)} priced Actors")
    return 0

if __name__ == "__main__":
    sys.exit(main())
