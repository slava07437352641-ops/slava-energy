"""Nothing copied from other people's posts may be in the published files, and the publisher's surname may not appear.
Run: python3 -m pytest -q tests/test_no_copied_content.py"""
import json
import os
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALLOWED = {"id", "date", "title", "source", "categories", "topics", "project", "location", "coordinates", "developer",
           "developmentStatus", "council", "authority", "tech", "nations"}
SURNAME = "".join(["zhm", "uts"])


def _tracked():
    out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True).stdout.decode()
    return [f for f in out.split("\0") if f]


def test_no_copied_folder_is_tracked():
    assert not [f for f in _tracked() if f.startswith(("media/", "data/mirror/", "reports/"))]


def test_records_hold_only_allowed_fields_and_neutral_titles():
    for name in ("discussions-index.json", "news-index.json"):
        for r in json.load(open(os.path.join(ROOT, "data", name), encoding="utf-8"))["records"]:
            assert set(r) <= ALLOWED, (r["id"], set(r) - ALLOWED)
            assert set(r["source"]) <= {"type", "name", "label", "url"}
            assert r["title"] == r["source"]["name"], r["id"]


def test_the_surname_is_in_no_published_file():
    hits = [f for f in _tracked() if os.path.isfile(os.path.join(ROOT, f))
            and SURNAME.encode() in open(os.path.join(ROOT, f), "rb").read().lower()]
    assert not hits, hits
