#!/usr/bin/env python3
"""Offline tests for the IANA RDAP directory refresh script."""
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from datetime import datetime, timezone
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import refresh_domain_whois_lookup_data as r


class Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()


def sample():
    with open(r.OUT_PATH, encoding="utf-8") as f:
        data = json.load(f)
    return {
        "publication": data["publication"],
        "services": [[[i["tld"]], [i["rdap"]]] for i in data["items"]],
    }


class RefreshTests(unittest.TestCase):
    def test_build(self):
        p = r.build_payload(sample(), datetime(2026, 12, 30, tzinfo=timezone.utc))
        self.assertEqual(p["totalCount"], len(p["items"]))
        self.assertGreaterEqual(p["supportedCount"], 100)

    def test_incomplete(self):
        with self.assertRaises(r.RefreshError):
            r.build_payload({"publication": "2026-12-02T00:00:00Z", "services": []}, datetime.now(timezone.utc))

    def test_retry_after(self):
        now = datetime(2026, 12, 30, 12, 0, tzinfo=timezone.utc)
        self.assertEqual(r.retry_delay("10", 0, now), 10)
        self.assertEqual(r.retry_delay("Wed, 30 Dec 2026 12:00:20 GMT", 0, now), 20)
        self.assertEqual(r.retry_delay("10000", 0, now), 60)
        self.assertEqual(r.retry_delay("invalid", 0, now), 2)

    def test_transient_retry(self):
        err = urllib.error.HTTPError(r.IANA_URL, 429, "rate limited", {"Retry-After": "0"}, None)
        ok = Response(json.dumps(sample()).encode())
        with mock.patch.object(r.urllib.request, "urlopen", side_effect=[err, ok]) as call, \
             mock.patch.object(r.time, "sleep"), mock.patch("sys.stderr", new=io.StringIO()):
            self.assertIn("services", r.fetch_iana())
            self.assertEqual(call.call_count, 2)

    def test_failure_preserves_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "data.json")
            with open(out, "w", encoding="utf-8") as f:
                f.write("previous")
            err = urllib.error.HTTPError(r.IANA_URL, 503, "unavailable", {}, None)
            with mock.patch.object(r.urllib.request, "urlopen", side_effect=err) as call, \
                 mock.patch.object(r.time, "sleep") as sleep, \
                 mock.patch.object(sys, "argv", ["refresh", "--out", out, "--no-pages"]), \
                 mock.patch("sys.stderr", new=io.StringIO()):
                self.assertEqual(r.main(), 1)
                self.assertEqual(call.call_count, 4)
                self.assertEqual(sleep.call_count, 3)
            with open(out, encoding="utf-8") as f:
                self.assertEqual(f.read(), "previous")

    def test_csp_is_page_specific(self):
        page = "<head><meta charset=\"utf-8\">\n" + r.csp.RDAP_CANONICAL + "\n</head>"
        self.assertIn("https://data.iana.org", r.csp.policy(page))
        self.assertNotIn("https://data.iana.org", r.csp.policy("<head></head>"))


if __name__ == "__main__":
    unittest.main()
