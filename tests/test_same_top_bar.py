"""Every slava.it.com page shows the slava.energy top bar (owner 2026-12-25, plan docs/plans/2026-12-25-001).
Reads the committed pages and style sheets; writes nothing. Run: python3 -m pytest -q tests/test_same_top_bar.py"""
import glob
import importlib.util
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDER = ["Project map", "Site report", "Grid queue", "ECU maps", "Weekly digest", "Public discussions"]
BAR = re.compile(r'<nav class="pd-global-nav"[^>]*>(.*?)</nav>', re.S)


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def pages():
    rels = ["index.html"] + [p + "/index.html" for p in ("renewables-wind", "pylons-grid", "data-centres", "england", "wales")]
    rels += sorted(os.path.relpath(p, ROOT) for p in glob.glob(os.path.join(ROOT, "projects", "*.html")))
    rels += sorted(os.path.relpath(p, ROOT) for p in glob.glob(os.path.join(ROOT, "post", "*.html")))
    return rels


def bar_links(html):
    bars = BAR.findall(html)
    assert len(bars) == 1, "expected exactly one top bar"
    links = re.findall(r'<div[^>]*class="pd-nav-links"[^>]*>(.*?)</div>', bars[0], re.S)
    assert links, "bar has no link group"
    return bars[0], re.findall(r"<a ([^>]*)>([^<]+)</a>", links[0])


def test_every_page_has_the_six_link_bar_with_public_discussions_current():
    rels = pages()
    assert len(rels) == 1 + 5 + 36 + 200
    for rel in rels:
        bar, links = bar_links(read(rel))
        assert [label.strip() for _, label in links] == ORDER, rel
        current = [label for attrs, label in links if 'class="is-current"' in attrs]
        assert current == ["Public discussions"], rel
        assert '>slava.it.com</a>' in bar and "Free &middot; No login" in bar, rel


def test_home_shows_the_chip_and_watchlist_and_has_no_menu_button():
    html = read("index.html")
    assert re.search(r'<span class="pd-free-pill"(?![^>]*\shidden)[^>]*>', html)
    assert 'id="pd-menu-btn"' not in html
    assert 'id="pd-watch-toggle"' in html


def test_home_style_sheet_no_longer_restyles_the_bar():
    css = read("assets/css/discussions-home.css")
    for sel in (".pd-global-nav", ".pd-nav-links", ".pd-brand", ".pd-menu-btn", ".pd-watch-pill"):
        assert sel not in css, sel


def test_shared_bar_rules_match_slava_energy():
    css = read("assets/css/public-discussions.css")
    nav = re.search(r"\.pd-global-nav \{(.*?)\}", css, re.S).group(1)
    assert "border-bottom: 5px solid #C05630" in nav and "padding: 10px 20px" in nav
    assert "background: rgba(250, 246, 237, 0.9)" in nav
    assert re.search(r"\.pd-nav-links a\.is-current \{ background: #C05630; color: #fff; \}", css)
    assert re.search(r"\.pd-nav-links a \{[^}]*padding: 5px 10px; border-radius: 980px;", css, re.S)


def test_generated_pages_keep_the_bar_and_stay_script_free():
    spec = importlib.util.spec_from_file_location("sg", os.path.join(ROOT, "scripts", "build_seo_geo.py"))
    sg = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sg)
    assert [label for _, label in sg.BAR_LINKS] == ORDER
    for rel in ["pylons-grid/index.html", "projects/arecleoch.html"]:
        html = read(rel)
        assert sg.bar_html() in html and sg.BAR_CSS in html, rel
        assert html.index('class="pd-global-nav"') < html.index('<nav><a href="/">Archive</a>'), rel
        assert "<script src" not in html and 'rel="stylesheet"' not in html, rel


def test_post_pages_load_the_new_style_sheet_version():
    for rel in pages()[42:]:
        assert "public-discussions.css?v=20261225a" in read(rel), rel
