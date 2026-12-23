"""Generate static indexable per-post permalink pages (/post/<id>.html) for slava.it.com with unique <title>,
meta description, OpenGraph/Twitter social cards, canonical URL, and direct REPD/map/ECU cross-links.

    python3 scripts/build_static_posts.py [--limit 200] [--out DIR]

Moved into the repository from the 22 Dec 2026 growth work, where it lived outside it. Reads data/ in this repository
and writes post/ here unless --out names another folder.
"""
import argparse
import datetime
import html
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_seo_geo import BLOCKED_POST_IDS  # noqa: E402  posts withheld from the site

ROOT = Path(__file__).resolve().parent.parent
INDEX_PATH = ROOT / "data" / "discussions-index.json"
LINKS_PATH = ROOT / "data" / "project-links.json"
OUT_DIR = ROOT / "post"
ID_RX = re.compile(r"^[A-Za-z0-9_-]{3,48}$")

# The poster's own words (bodyText) stay out of these pages. Turn on only with the owner's say-so.
SHOW_COPIED_TEXT = False


def esc(s):
    return html.escape(str(s or ""), quote=True)


def neutral_description(rec, limit=160):
    """Group, date and topics only: nothing written by the poster."""
    group = ((rec.get("source") or {}).get("name") or "").strip() or "a community group"
    raw = str(rec.get("date") or "").strip()
    try:
        when = datetime.date.fromisoformat(raw).strftime("%-d %b %Y")
    except ValueError:
        when = raw
    topics = ", ".join(str(c).strip() for c in (rec.get("categories") or []) if str(c).strip())
    text = f"Community discussion post, {when}, from {group}." if when else f"Community discussion post from {group}."
    if topics:
        text += f" Topics: {topics}."
    if len(text) > limit:
        text = text[: limit - 1].rsplit(" ", 1)[0].rstrip(",.;:") + "…"
    return text


def render_post(rec, link_info):
    pid = str(rec["id"])
    title_raw = (rec.get("title") or "UK energy public discussion").strip()
    proj = (rec.get("project") or "").strip()
    page_title = f"{proj + ': ' if proj else ''}{title_raw} · slava.it.com"
    if SHOW_COPIED_TEXT:
        excerpt = re.sub(r"\s+", " ", (rec.get("summary") or rec.get("bodyText") or title_raw)).strip()[:160]
    else:
        excerpt = re.sub(r"\s+", " ", rec.get("summary") or "").strip()[:160] or neutral_description(rec)
    canonical = f"https://slava.it.com/post/{pid}.html"
    app_url = f"https://slava.it.com/?sel={pid}"
    links_html = []
    if link_info:
        if link_info.get("repd"):
            links_html.append(f'<a href="https://slava.energy/uk-renewable-projects/repd-{esc(link_info["repd"])}">Official REPD record {esc(link_info["repd"])}</a>')
        if link_info.get("oid") is not None:
            links_html.append(f'<a href="https://slava.energy/#site={esc(link_info["oid"])}">Open on UK project map</a>')
        if link_info.get("ecu"):
            links_html.append(f'<a href="https://slava.energy{esc(link_info["ecu"])}">ECU application layout</a>')
    links_html.append(f'<a href="{esc(app_url)}">Open in interactive archive</a>')
    source_url = str((rec.get("source") or {}).get("url") or "")
    if source_url.startswith("https://"):
        links_html.insert(0, f'<a href="{esc(source_url)}" target="_blank" rel="noopener">View original post &#8599;</a>')
    body_text = (rec.get("bodyText") or rec.get("summary") or "") if SHOW_COPIED_TEXT else (rec.get("summary") or "")
    body_html = f'<p class="pd-detail-body">{esc(body_text)}</p>' if body_text else ""
    ld = {
        "@context": "https://schema.org",
        "@type": "DiscussionForumPosting",
        "headline": title_raw[:110],
        "datePublished": rec.get("date"),
        "url": canonical,
        "isAccessibleForFree": True,
        "publisher": {"@type": "Organization", "name": "slava.it.com", "url": "https://slava.it.com/"},
    }
    return f"""<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{esc(page_title)}</title>
  <meta name="description" content="{esc(excerpt)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="{esc(canonical)}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="slava.it.com" />
  <meta property="og:title" content="{esc(page_title)}" />
  <meta property="og:description" content="{esc(excerpt)}" />
  <meta property="og:url" content="{esc(canonical)}" />
  <meta property="og:image" content="https://slava.it.com/assets/share/slava-it-com.jpg" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{esc(page_title)}" />
  <meta name="twitter:description" content="{esc(excerpt)}" />
  <meta name="twitter:image" content="https://slava.it.com/assets/share/slava-it-com.jpg" />
  <link rel="stylesheet" href="/assets/css/public-discussions.css?v=20261223t" />
  <script type="application/ld+json">{json.dumps(ld, ensure_ascii=True).replace("<", "\\u003c")}</script>
</head>
<body>
  <nav class="pd-global-nav">
    <span class="pd-brand-wrap"><a href="/" class="pd-brand">slava.it.com</a><span class="pd-free-pill">Free &middot; No login</span></span>
    <div class="pd-nav-links">
      <a href="https://slava.energy/">Project map</a>
      <a href="https://slava.energy/uk-renewable-projects">Projects</a>
      <a href="https://slava.energy/weekly">Weekly</a>
      <a href="/">Discussions</a>
    </div>
  </nav>
  <main class="pd-header">
    <p class="pd-sub">{esc(rec.get("date"))} &middot; {esc((rec.get("source") or {}).get("label") or "Community discussion")} &middot; Free, no login</p>
    <h1>{esc(title_raw)}</h1>
    {f'<p class="pd-sub"><strong>Project:</strong> {esc(proj)}</p>' if proj else ''}
    {body_html}
    <p class="pd-sub">{' &middot; '.join(links_html)}</p>
  </main>
</body>
</html>
"""


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=200, help="newest N posts to pre-render as static /post/<id>.html pages")
    ap.add_argument("--out", type=Path, default=OUT_DIR, help="folder to write the pages to (default: post/ in this repository)")
    args = ap.parse_args(argv)
    all_recs = json.loads(INDEX_PATH.read_text(encoding="utf-8"))["records"]
    links = json.loads(LINKS_PATH.read_text(encoding="utf-8")) if LINKS_PATH.is_file() else {}
    # Posts withheld from the site (BLOCKED_POST_IDS) never get a page.
    recs = sorted((r for r in all_recs if ID_RX.fullmatch(str(r.get("id") or "")) and str(r.get("id")) not in BLOCKED_POST_IDS),
                  key=lambda r: (r.get("date") or "", str(r.get("id"))), reverse=True)
    args.out.mkdir(parents=True, exist_ok=True)
    written = 0
    for r in recs[: args.limit]:
        (args.out / f"{r['id']}.html").write_text(render_post(r, links.get(r.get("project") or "")), encoding="utf-8")
        written += 1
    print(f"wrote {written} static post permalink pages to {args.out}")
    # This never deletes anything. It reports pages the run did not write, and fails if one belongs to a withheld or removed post.
    wanted = {str(r["id"]) for r in recs[: args.limit]}
    known = {str(r.get("id")) for r in all_recs}
    left = sorted(p.stem for p in args.out.glob("*.html") if p.stem not in wanted)
    if left:
        print(f"{len(left)} existing page(s) were not rewritten by this run and are left in place")
    bad = [i for i in left if i in BLOCKED_POST_IDS or i not in known]
    if bad:
        print("WITHHELD OR REMOVED posts still have a page, delete these by hand: " + ", ".join(bad))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
