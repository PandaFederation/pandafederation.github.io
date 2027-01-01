#!/usr/bin/env python3
"""Offline tests for the NPI provider snapshot refresh script."""

import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import csp
import refresh_npi_lookup_data as r


class Response(io.BytesIO):
    def __init__(self, data, headers=None):
        super().__init__(json.dumps(data).encode())
        self.headers = headers or {}


def cms():
    return {
        "number": 1679576722,
        "enumeration_type": "NPI-1",
        "basic": {
            "first_name": "DAVID",
            "last_name": "WIEBE",
            "status": "A",
            "enumeration_date": "2005-05-23",
            "last_updated": "2026-07-13",
        },
        "addresses": [
            {"address_purpose": "MAILING", "address_1": "PO BOX 1", "state": "NE"},
            {
                "address_purpose": "LOCATION",
                "address_1": "3500 CENTRAL AVE",
                "city": "KEARNEY",
                "state": "NE",
                "postal_code": "688472944",
            },
        ],
        "taxonomies": [
            {
                "code": "207X00000X",
                "desc": "Orthopaedic Surgery",
                "primary": True,
                "license": None,
            }
        ],
    }


def nlm():
    return [
        1,
        ["1679576722"],
        {
            "nm": [{"first": "DAVID", "last": "WIEBE", "full": "WIEBE, DAVID"}],
            "addr": [
                {
                    "full": "3500 CENTRAL AVE, KEARNEY, NE 68847",
                    "city": "KEARNEY",
                    "state": "NE",
                    "zip": "68847",
                }
            ],
            "lic": [
                [
                    {
                        "taxonomy": {
                            "code": "207X00000X",
                            "classification": "Orthopaedic Surgery",
                        },
                        "is_primary_taxonomy": "Y",
                    }
                ]
            ],
            "other": [None],
            "enumerated": ["05/23/2005"],
            "updated": ["07/13/2026"],
        },
        [["1679576722"]],
    ]


class RefreshTests(unittest.TestCase):
    def setUp(self):
        r.BLOCKED.clear()
        r.NEXT_REQUEST.clear()
        self.clock = [100.0]
        for patcher in (
            mock.patch.object(r.time, "monotonic", side_effect=lambda: self.clock[0]),
            mock.patch.object(r.time, "sleep", side_effect=self.sleep),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def sleep(self, seconds):
        self.clock[0] += seconds

    def test_checksum(self):
        self.assertTrue(r.valid_npi("1234567893"))
        self.assertTrue(r.valid_npi("1679576722"))
        for bad in ("1234567890", "123", "", "abcdefghij"):
            self.assertFalse(r.valid_npi(bad))

    def test_cms_record(self):
        rec = r.cms_record(cms(), "NE", "Family Medicine")
        self.assertEqual(rec["name"], "DAVID WIEBE")
        self.assertEqual(rec["address"], "3500 CENTRAL AVE, KEARNEY, NE 68847-2944")
        self.assertNotIn("PO BOX", json.dumps(rec))
        self.assertIsNone(r.cms_record(cms(), "AZ", "Family Medicine"))
        inactive = cms()
        inactive["basic"]["status"] = "D"
        self.assertIsNone(r.cms_record(inactive, "NE", "Family Medicine"))
        bad = cms()
        bad["number"] = 1
        with self.assertRaises(r.RefreshError):
            r.cms_record(bad, "NE", "Family Medicine")

    def test_retry_headers(self):
        now = datetime(2027, 1, 1, 12, 0, tzinfo=UTC)
        self.assertEqual(r.retry_delay({"Retry-After": "10"}, 0, now), 10)
        self.assertEqual(
            r.retry_delay({"Retry-After": "Fri, 01 Jan 2027 12:00:20 GMT"}, 0, now), 21
        )
        self.assertEqual(r.retry_delay({"Retry-After": "10000"}, 0, now), 60)
        self.assertEqual(r.retry_delay({"Retry-After": "invalid"}, 0, now), 2)
        self.assertEqual(r.retry_delay({"X-RateLimit-Reset": "15"}, 0, now), 15)

    def test_transient_retry_and_bounded_failure(self):
        err = urllib.error.HTTPError(
            r.CMS_URL, 429, "rate limited", {"Retry-After": "0"}, None
        )
        with (
            mock.patch.object(
                r.urllib.request, "urlopen", side_effect=[err, Response({"ok": 1})]
            ) as call,
            mock.patch.object(r.time, "sleep", side_effect=self.sleep),
            mock.patch("sys.stderr", new=io.StringIO()),
        ):
            self.assertEqual(r.fetch_json(r.CMS_URL), {"ok": 1})
            self.assertEqual(call.call_count, 2)
            self.assertIn(
                "PandaFederation", call.call_args[0][0].get_header("User-agent")
            )
        self.setUp()
        err = urllib.error.HTTPError(r.CMS_URL, 503, "unavailable", {}, None)
        with (
            mock.patch.object(r.urllib.request, "urlopen", side_effect=err) as call,
            mock.patch.object(r.time, "sleep", side_effect=self.sleep),
            mock.patch("sys.stderr", new=io.StringIO()),
        ):
            self.assertRaises(r.RefreshError, r.fetch_json, r.CMS_URL)
            self.assertEqual(call.call_count, 4)
            self.assertIn("npiregistry.cms.hhs.gov|keyless", r.BLOCKED)

    def test_fallback(self):
        err = r.RefreshError("HTTP_503", "npiregistry.cms.hhs.gov")
        with (
            mock.patch.object(r, "fetch_json", side_effect=[err, nlm()]),
            mock.patch("sys.stderr", new=io.StringIO()),
        ):
            rows = r.collect("NE", "Dentist", "NPI-1", "Dentist")
        self.assertEqual(rows[0]["source"], "NIH NLM")
        self.assertEqual(rows[0]["lastUpdated"], "2026-07-13")
        with (
            mock.patch.object(r, "fetch_json", side_effect=[err, {"bad": 1}]),
            mock.patch("sys.stderr", new=io.StringIO()),
        ):
            self.assertRaises(
                r.RefreshError, r.collect, "NE", "Dentist", "NPI-1", "Dentist"
            )

    def test_deduplicated_inflight(self):
        import threading

        started = threading.Event()
        release = threading.Event()

        def slow(url, mode):
            started.set()
            release.wait(5)
            return {"ok": True}

        with mock.patch.object(r, "_fetch", side_effect=slow) as call:
            with ThreadPoolExecutor(max_workers=2) as pool:
                a = pool.submit(r.fetch_json, r.CMS_URL)
                self.assertTrue(started.wait(5))
                b = pool.submit(r.fetch_json, r.CMS_URL)
                release.set()
                self.assertEqual(a.result(), b.result())
            self.assertLessEqual(call.call_count, 2)

    def test_committed_snapshot(self):
        with open(r.OUT_PATH, encoding="utf-8") as f:
            data = json.load(f)
        rebuilt = r.build_payload([("all", data["items"])], datetime.now(UTC))
        self.assertEqual(rebuilt["totalCount"], data["totalCount"])
        self.assertEqual(rebuilt["stateCount"], 51)
        self.assertTrue(all(r.valid_npi(x["npi"]) for x in data["items"]))
        dup = r.build_payload(
            [("all", data["items"]), ("again", data["items"][:5])], datetime.now(UTC)
        )
        self.assertEqual(dup["totalCount"], data["totalCount"])
        with self.assertRaises(r.RefreshError):
            r.build_payload([("AZ", [])], datetime.now(UTC))

    def test_failure_preserves_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "data.json")
            with open(out, "w", encoding="utf-8") as f:
                f.write('{"totalCount": 2000}')
            with (
                mock.patch.object(r, "OUT_PATH", out),
                mock.patch.object(
                    r, "collect", side_effect=r.RefreshError("HTTP_503", "test")
                ),
                mock.patch.object(sys, "argv", ["refresh"]),
                mock.patch("sys.stderr", new=io.StringIO()),
            ):
                self.assertEqual(r.main(), 1)
            with open(out, encoding="utf-8") as f:
                self.assertEqual(f.read(), '{"totalCount": 2000}')

    def test_csp_is_page_specific(self):
        page = (
            '<head><link rel="canonical" href="https://pandafederation.com/tools/npi-lookup/">'
            "</head>"
        )
        self.assertIn("https://clinicaltables.nlm.nih.gov", csp.policy(page))
        self.assertNotIn(
            "https://clinicaltables.nlm.nih.gov", csp.policy("<head></head>")
        )


if __name__ == "__main__":
    unittest.main()
