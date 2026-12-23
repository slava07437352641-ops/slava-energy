"""Tests for scripts/build_static_posts.py: the static /post/ pages must not carry the poster's own words.
Reads the real data and the committed pages; the render tests use invented records.
Run: python3 -m pytest -q tests/test_build_static_posts.py"""
import html as htmllib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import build_seo_geo as sg  # noqa: E402
import build_static_posts as sp  # noqa: E402

RUN = 30  # a run this long taken from a post counts as copied text
POST_DIR = os.path.join(ROOT, "post")


def _records():
    return json.load(open(os.path.join(ROOT, "data", "discussions-index.json"), encoding="utf-8"))["records"]


def _flat(s):
    return re.sub(r"\s+", " ", htmllib.unescape(s or "")).strip()


def _has_run(text, page):
    text = _flat(text)
    return bool(text) and any(text[i:i + RUN] in page for i in range(0, max(1, len(text) - RUN + 1)))


def _stems():
    return [n[:-5] for n in sorted(os.listdir(POST_DIR)) if n.endswith(".html")]


def _rec(pid="1000000000000001"):
    return {"id": pid, "date": "2026-12-12", "title": "Example Group",
            "bodyText": "An example sentence written by a poster, long enough to be spotted.",
            "source": {"name": "Example Group", "label": "Facebook · Example Group",
                       "url": f"https://www.facebook.com/groups/example/posts/{pid}/"},
            "categories": ["Onshore Wind"]}


def test_no_static_page_carries_the_posters_text():
    by = {str(r["id"]): r for r in _records()}
    leaks = [i for i in _stems()
             if _has_run((by.get(i) or {}).get("bodyText"), _flat(open(os.path.join(POST_DIR, i + ".html"), encoding="utf-8").read()))]
    assert not leaks, leaks[:5]


def test_no_static_page_for_a_withheld_or_removed_post():
    known = {str(r["id"]) for r in _records()}
    assert not [i for i in _stems() if i in sg.BLOCKED_POST_IDS or i not in known]


def test_render_hides_the_text_and_keeps_group_date_topics_and_source_link():
    out = sp.render_post(_rec(), None)
    assert "example sentence" not in out.lower()
    assert "12 Dec 2026" in out and "Example Group" in out and "Topics: Onshore Wind." in out
    assert 'href="https://www.facebook.com/groups/example/posts/1000000000000001/"' in out


def test_render_shows_the_text_only_when_the_switch_is_on(monkeypatch):
    # Control: proves the checks above can fail, and that the switch is what hides the text.
    monkeypatch.setattr(sp, "SHOW_COPIED_TEXT", True)
    assert "example sentence" in sp.render_post(_rec(), None).lower()


def test_a_withheld_post_gets_no_page(tmp_path, monkeypatch):
    blocked = str(sorted(sg.BLOCKED_POST_IDS)[0])
    idx = tmp_path / "index.json"
    idx.write_text(json.dumps({"records": [_rec(blocked), _rec("1000000000000002")]}), encoding="utf-8")
    monkeypatch.setattr(sp, "INDEX_PATH", idx)
    monkeypatch.setattr(sp, "LINKS_PATH", tmp_path / "none.json")
    out = tmp_path / "out"
    assert sp.main(["--out", str(out)]) == 0
    assert sorted(p.name for p in out.glob("*.html")) == ["1000000000000002.html"]


def test_a_leftover_page_for_a_withheld_post_is_reported_not_deleted(tmp_path, monkeypatch, capsys):
    blocked = str(sorted(sg.BLOCKED_POST_IDS)[0])
    idx = tmp_path / "index.json"
    idx.write_text(json.dumps({"records": [_rec("1000000000000002")]}), encoding="utf-8")
    monkeypatch.setattr(sp, "INDEX_PATH", idx)
    monkeypatch.setattr(sp, "LINKS_PATH", tmp_path / "none.json")
    out = tmp_path / "out"
    out.mkdir()
    (out / f"{blocked}.html").write_text("old page", encoding="utf-8")
    assert sp.main(["--out", str(out)]) == 1
    assert "WITHHELD OR REMOVED" in capsys.readouterr().out
    assert (out / f"{blocked}.html").exists()
