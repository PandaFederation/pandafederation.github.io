#!/usr/bin/env python3
"""Regression tests for demo video rendering and VideoObject validation."""
import json
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import videos  # noqa: E402


class VideoTests(unittest.TestCase):
    def setUp(self):
        self.old = os.getcwd()
        self.tmp = tempfile.mkdtemp()
        os.chdir(self.tmp)
        os.mkdir("data")
        self.v = {
            "id": "AvUplnaEdLY",
            "page": "agensi.html",
            "card": "card-pdf",
            "title": "Demo: PDF Tables & CSV",
            "description": "Real runs of Panda Federation tools.",
            "uploadDate": "2027-01-01T00:51:05-08:00",
            "visibility": "public",
        }
        self.base = (
            '<html><head><meta charset="utf-8">\n</head><body><main>'
            '<article class="card" id="card-pdf"><h3>PDF Tables</h3>'
            '<p>Extract tables.</p><div class="links"><a href="https://www.agensi.io/">Try it</a></div>'
            '</article></main></body></html>'
        )
        self.write_manifest()

    def tearDown(self):
        os.chdir(self.old)
        shutil.rmtree(self.tmp)

    def write_manifest(self):
        with open(videos.DATA, "w", encoding="utf-8") as f:
            f.write(json.dumps(self.v) + "\n")

    def render(self, s=None):
        out = videos.render_page(self.base if s is None else s, [self.v])
        videos._write(self.v["page"], out)
        return out

    def errors_for(self, s):
        videos._write(self.v["page"], s)
        return videos.check_videos(self.tmp)

    def test_render_is_lazy_and_idempotent(self):
        out = self.render()
        self.assertEqual(videos.check_videos(self.tmp), [])
        self.assertEqual(self.render(out), out)
        self.assertLess(out.index(">Try it</a>"), out.index('<figure class="demo-video"'))
        self.assertNotIn("<iframe", out)
        self.assertIn('loading="lazy"', out)
        self.assertEqual(videos.render_page(out, []).count("<figure"), 0)

    def test_detects_mismatched_or_missing_metadata(self):
        out = self.render()
        mutations = {
            "description": out.replace(
                '<p class="demo-video-description">Real runs', '<p class="demo-video-description">Different runs'
            ),
            "date": out.replace('"uploadDate": "2027-01-01T00:51:05-08:00"', '"uploadDate": "not-a-date"'),
            "embed": out.replace(
                '"embedUrl": "https://www.youtube-nocookie.com/', '"embedUrl": "https://www.youtube.com/'
            ),
            "aria": out.replace('aria-label="Play demo video:', 'data-label="Play demo video:'),
            "missing": out.replace('"@type": "VideoObject"', '"@type": "Thing"'),
            "iframe": out.replace(
                "</main>", '<iframe src="https://www.youtube-nocookie.com/embed/AvUplnaEdLY"></iframe></main>'
            ),
            "csp": out.replace("frame-src https://www.youtube-nocookie.com", "frame-src 'none'"),
        }
        for name, changed in mutations.items():
            with self.subTest(name=name):
                self.assertNotEqual(changed, out)
                self.assertTrue(self.errors_for(changed))

    def test_rejects_non_public_videos(self):
        self.v["visibility"] = "unlisted"
        self.write_manifest()
        with self.assertRaises(SystemExit):
            videos.load()

    def test_default_tool_page_position(self):
        v = dict(self.v, page="index.html")
        v.pop("card")
        s = (
            '<html><head><meta charset="utf-8">\n</head><body><main><h1>Tool</h1>'
            '<p class="lead">What it is.</p><p class="note">What it is not. Try it fast.</p>'
            '<section>Search</section></main></body></html>'
        )
        out = videos.render_page(s, [v])
        self.assertLess(out.index("Try it fast."), out.index('<figure class="demo-video"'))
        self.assertLess(out.index('<figure class="demo-video"'), out.index("<section>Search"))


    def test_same_video_in_several_cards(self):
        self.v["also_cards"] = ["card-second"]
        self.write_manifest()
        base = self.base.replace(
            "</main>",
            '<article class="card" id="card-second"><h3>Second</h3>'
            '<div class="links"><a href="/">Try second</a></div></article></main>',
        )
        out = self.render(base)
        self.assertEqual(out.count('<figure class="demo-video"'), 2)
        self.assertEqual(out.count('"@type": "VideoObject"'), 1)
        self.assertEqual(videos.check_videos(self.tmp), [])
        self.assertEqual(self.render(out), out)
        changed = out.replace(
            '<figure class="demo-video" id="demo-video-AvUplnaEdLY-copy-2"',
            '<figure hidden class="demo-video" id="demo-video-AvUplnaEdLY-copy-2"',
        )
        self.assertTrue(self.errors_for(changed))

if __name__ == "__main__":
    unittest.main()
