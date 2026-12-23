// Dated Outlook-style discussion feed + detailed right-hand view (spec §3, §25).
// Cards show ONLY available fields -- no author, no "no data", no empty rows.

import { effectiveCategories } from "./filters.js?v=20261222a";

const fmtHeader = (iso) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

function field(label, value) {
  if (!value) return "";
  return `<div class="pd-field"><span>${label}</span> ${escapeHtml(value)}</div>`;
}

function projectField(projectName, projectLinks = {}, watchedSet = new Set()) {
  if (!projectName) return "";
  const linkInfo = projectLinks[projectName] || null;
  const searchHref = `https://slava.energy/uk-renewable-projects`;
  const pills = [];
  if (linkInfo?.repd) {
    pills.push(`<a class="pd-proj-link" href="https://slava.energy/uk-renewable-projects/repd-${encodeURIComponent(linkInfo.repd)}">REPD ${escapeHtml(linkInfo.repd)} &rarr;</a>`);
  }
  if (linkInfo?.oid != null) {
    pills.push(`<a class="pd-proj-link" href="https://slava.energy/#site=${encodeURIComponent(String(linkInfo.oid))}">Open on map &rarr;</a>`);
  } else {
    pills.push(`<a class="pd-proj-link" href="${searchHref}">UK directory &rarr;</a>`);
  }
  if (linkInfo?.ecu) {
    pills.push(`<a class="pd-proj-link" href="https://slava.energy${escapeHtml(linkInfo.ecu)}">ECU layout &rarr;</a>`);
  }
  const isWatched = watchedSet.has(projectName);
  pills.push(
    `<button type="button" class="pd-proj-watch${isWatched ? " is-watched" : ""}" data-watch-project="${escapeHtml(projectName)}">${isWatched ? "&#9733; Watching" : "&#9734; Watch"}</button>`
  );
  return `<div class="pd-field pd-field--project"><span>Project</span> <strong>${escapeHtml(projectName)}</strong> <span class="pd-proj-actions">${pills.join(" ")}</span></div>`;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
// Only allow http/https hrefs -- neutralises javascript:/data: URLs that
// escapeHtml alone would let through.
function safeUrl(u) {
  try {
    const parsed = new URL(String(u), window.location.href);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "#";
  } catch {
    return "#";
  }
}
function hostOf(u) {
  try {
    return new URL(u).hostname;
  } catch {
    return u;
  }
}

// externalSource is stored as a mechanically title-cased domain fragment
// (e.g. "Heraldscotland", "Bbc") -- this is a display-only cleanup of that
// same value for the ~40 most common sources in the archive, never a new
// fact. Anything not listed falls back to the stored value unchanged.
const PRETTY_SOURCE = {
  Telegraph: "The Telegraph",
  Scotsman: "The Scotsman",
  Bbc: "BBC",
  Heraldscotland: "The Herald (Scotland)",
  Thenational: "The National",
  Pressreader: "PressReader",
  Youtube: "YouTube",
  Energyconsents: "Energy Consents (Scottish Government)",
  "Davidturver Substack": "David Turver (Substack)",
  Energyvoice: "Energy Voice",
  Dailymail: "Daily Mail",
  Cumnockchronicle: "Cumnock Chronicle",
  Gov: "GOV.UK",
  Parliament: "UK Parliament",
  "Uk News Yahoo": "Yahoo UK News",
  Theguardian: "The Guardian",
  Scottishdailyexpress: "Scottish Daily Express",
  Pressandjournal: "Press and Journal",
  "Johnogroat-journal": "John O'Groat Journal",
  Midlothianview: "Midlothian View",
  Thecourier: "The Courier",
  Dailyrecord: "Daily Record",
  Bordertelegraph: "Border Telegraph",
  Change: "Change.org",
  Rechargenews: "Recharge News",
  Thetimes: "The Times",
  Express: "Daily Express",
  Eastlothiancourier: "East Lothian Courier",
  "Inverness-courier": "Inverness Courier",
  "Northern-times": "Northern Times",
  Msn: "MSN",
  Theferret: "The Ferret",
  "Sealetters Substack": "Sea Letters (Substack)",
  Shetlandtimes: "Shetland Times",
  Scotcourts: "Scottish Courts",
};
function prettySource(name) {
  return PRETTY_SOURCE[name] || name;
}

// Every record's provenance/verification status, computed from source.type --
// see item #4 of the 2026-09-25 brief: "call something a formal objection
// only when an official planning source supports that label." Every record
// today comes from source.type "facebook_group", so this always reads
// "Community discussion" for now; it reads "Formal objection" automatically
// the day a record from a real official planning source is added, with no
// template change needed here.
export function verificationLine(r) {
  const isOfficial = Boolean(r.source?.type) && r.source.type !== "facebook_group";
  const kind = isOfficial ? "Formal objection" : "Community discussion";
  return isOfficial
    ? `${kind} &middot; ${escapeHtml(r.source.label)} &middot; via an official planning source`
    : `${kind} &middot; ${escapeHtml(r.source.label)}`;
}
function truncate(s, n) {
  return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "…";
}
// Images from posts are never published (23 Dec 2026): no screenshots, no photos.
export function isScreenshotCard() {
  return true;
}
export function displayPhotos() {
  return [];
}
// Copied post text (23 Dec 2026, branch preview/no-card-images): while this is false the poster's own words are not shown --
// not on cards, not in search-result excerpts, not on the post page, not in the hand-mirrored "original post" panel.
// The group name, date, tags, place fields and the link to the
// original post stay.
export const SHOW_COPIED_TEXT = false;
// A card's preview line: prefer the AI summary when one was generated, else
// fall back to the poster's own captured words (real archive content, just
// never previously shown on the card) -- only omitted when neither exists.
function cardExcerpt(r) {
  if (r.summary) return r.summary;
  if (SHOW_COPIED_TEXT && r.bodyText) return truncate(r.bodyText.replace(/\s+/g, " ").trim(), 220);
  return "";
}
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
// Same tokenizer as filters.js's search predicate, duplicated rather than
// imported to keep feed.js's only dependency on filters.js's public API
// (no reach into an unexported helper) -- must stay in sync if that one changes.
function tokenizeForHighlight(s) {
  return (s || "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}
// A card's preview line while a search is active: centred on the first
// matched term (rather than always the post's first 220 characters, which
// may not even contain the match) and with matches safely highlighted --
// escape the raw text FIRST, then wrap the escaped, matched substrings in
// <mark>, so a query can never inject markup.
function searchExcerpt(r, query) {
  const terms = tokenizeForHighlight(query).filter((t) => t.length > 1);
  const text = (r.summary || (SHOW_COPIED_TEXT ? r.bodyText : "") || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (terms.length === 0) return escapeHtml(truncate(text, 220));

  const lower = text.toLowerCase();
  let firstIdx = -1;
  for (const t of terms) {
    const i = lower.indexOf(t);
    if (i >= 0 && (firstIdx === -1 || i < firstIdx)) firstIdx = i;
  }
  let start = 0;
  let end = Math.min(text.length, 180);
  if (firstIdx >= 0) {
    start = Math.max(0, firstIdx - 50);
    end = Math.min(text.length, start + 180);
  }
  // Trim both edges back to a whole-word boundary before adding the "…"
  // markers -- same cleanup truncate() already does for the plain-excerpt
  // case, just applied at both ends here. Without it, a window can end
  // mid-word (or immediately after a <mark>-wrapped word with no breathing
  // room), which reads as a broken cut rather than a clean truncation,
  // especially where the browser's own line-clamp ellipsis is unreliable
  // right after an inline element.
  if (start > 0) {
    const firstSpace = text.slice(start).search(/\s/);
    if (firstSpace > 0) start += firstSpace + 1;
  }
  if (end < text.length) {
    end = start + (text.slice(start, end).replace(/\s+\S*$/, "").length || end - start);
  }
  let windowed = text.slice(start, end);
  if (start > 0) windowed = "…" + windowed;
  if (end < text.length) windowed = windowed + "…";

  let safe = escapeHtml(windowed);
  const pattern = new RegExp("(" + [...terms].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|") + ")", "gi");
  return safe.replace(pattern, "<mark>$1</mark>");
}
// Whether a record contains the query as a literal phrase (not just all its
// words scattered anywhere) -- used to badge, never to reorder: sort stays
// strictly by date (see main.js's apply()), so an exact match is flagged,
// not promoted.
function isExactPhraseMatch(r, query) {
  const q = (query || "").trim().toLowerCase();
  if (tokenizeForHighlight(q).length < 2) return false; // single-word queries have no "phrase" to distinguish
  const blob = [r.title, r.summary, r.bodyText, r.location, r.project, r.developer, r.council, r.authority]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return blob.includes(q);
}

// Cards are plain <article>s activated by a click handler, which a
// keyboard-only or screen-reader user can't reach at all. Making a card a
// real interactive control (focusable, announced as a button, Enter/Space
// activates it) is the minimum for item #7 of the 2026-09-25 brief.
export function makeCardKeyboardAccessible(card, title, onActivate) {
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", title);
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onActivate();
    }
  });
}

export function renderFeed(container, records, { selectedId, onSelect, mirrorIds, query = "", totalCount, onLoadMore, projectLinks = {}, watchedSet = new Set(), onToggleWatch }) {
  container.innerHTML = "";
  if (records.length === 0) {
    container.innerHTML = query.trim()
      ? `<div class="pd-empty">No discussions match <b>&ldquo;${escapeHtml(query.trim())}&rdquo;</b>.<br>Try a different word, or clear the search to browse recent posts.</div>`
      : `<div class="pd-empty">No discussions match the current search and filters.<br>Try widening the date range or clearing a filter.</div>`;
    return;
  }

  let lastDate = null;
  for (const r of records) {
    if (r.date !== lastDate) {
      lastDate = r.date;
      const h = document.createElement("div");
      h.className = "pd-date-header";
      h.textContent = fmtHeader(r.date);
      container.appendChild(h);
    }

    const card = document.createElement("article");
    card.className = "pd-card" + (r.id === selectedId ? " is-selected" : "");
    card.dataset.id = r.id;
    const thumb = displayPhotos(r)[0] || r.previewImage;
    const isSearchCard = Boolean(query.trim());
    const excerpt = isSearchCard ? searchExcerpt(r, query) : escapeHtml(cardExcerpt(r));
    card.innerHTML = `
      ${SHOW_COPIED_TEXT && mirrorIds?.has(r.id) ? `<span class="pd-tag pd-tag--featured">&#9733; ${mirrorBadgeLabel(mirrorIds.size)}</span>` : ""}
      ${thumb ? `<img class="pd-card-thumb" src="${safeUrl(thumb)}" alt="" loading="lazy">` : ""}
      <h3 class="pd-card-title">${escapeHtml(r.title)}${isExactPhraseMatch(r, query) ? `<span class="pd-tag pd-tag--exact">Exact match</span>` : ""}</h3>
      ${excerpt ? `<p class="pd-card-summary${isSearchCard ? "" : " pd-clamp"}">${excerpt}</p>` : ""}
      <div class="pd-card-meta">
        ${effectiveCategories(r).map((c) => `<span class="pd-tag pd-tag--tech">${escapeHtml(c)}</span>`).join("")}
        ${(r.topics || []).slice(0, 3).map((t) => `<span class="pd-tag">${escapeHtml(t)}</span>`).join("")}
      </div>
      ${field("Location", r.location)}
      ${projectField(r.project, projectLinks, watchedSet)}
      ${field("Developer", r.developer)}
      ${field("Council", r.council)}
      ${field("Authority", r.authority)}
      <div class="pd-card-source">Source: Facebook</div>
    `;
    card.querySelectorAll(".pd-proj-link").forEach((a) => a.addEventListener("click", (ev) => ev.stopPropagation()));
    card.querySelectorAll("[data-watch-project]").forEach((btn) =>
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onToggleWatch) onToggleWatch(btn.dataset.watchProject);
      })
    );
    card.addEventListener("click", () => onSelect(r.id));
    makeCardKeyboardAccessible(card, r.title, () => onSelect(r.id));
    container.appendChild(card);
  }

  if (typeof totalCount === "number" && totalCount > records.length && onLoadMore) {
    const wrap = document.createElement("div");
    wrap.className = "pd-loadmore-wrap";
    const remaining = totalCount - records.length;
    wrap.innerHTML = `<button class="pd-loadmore" type="button">Load ${Math.min(50, remaining)} more (${remaining.toLocaleString()} remaining)</button>`;
    wrap.querySelector("button").addEventListener("click", onLoadMore);
    container.appendChild(wrap);
  }
}

export function scrollFeedTo(container, id) {
  const el = container.querySelector(`.pd-card[data-id="${CSS.escape(id)}"]`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
}

// The poster's own uploaded photo(s) always take priority; if there are none,
// fall back to the linked article's own preview image (still the source's own
// picture, not generated or guessed).
function detailPhotos(record) {
  const shown = displayPhotos(record);
  if (shown.length) {
    return `<div class="pd-detail-photos">${shown
      .map((p) => `<img src="${safeUrl(p)}" alt="Photo from the post">`)
      .join("")}</div>`;
  }
  if (record.previewImage) {
    return `<div class="pd-detail-photos"><img src="${safeUrl(record.previewImage)}" alt="Preview image from the linked article"></div>`;
  }
  return "";
}

// When the archive captured nothing to show (no body text, no summary, no
// mirror, no photo), fill the space with a clear, honest call to action
// instead of either a disclaimer paragraph or bare whitespace -- never
// invents content, just makes "go look on Facebook" the obvious, designed
// next step rather than something that reads as broken.
function detailTextNote(record, hasMirror) {
  if ((SHOW_COPIED_TEXT && (record.bodyText || hasMirror)) || record.summary) return "";
  const hasPhoto = displayPhotos(record).length || record.previewImage;
  if (hasPhoto) return ""; // a photo is already enough content on its own

  const context = record.externalSource
    ? `<p class="pd-detail-empty-context">Shared a link to an article from ${escapeHtml(prettySource(record.externalSource))}.</p>`
    : "";
  return `
    <div class="pd-detail-empty">
      ${context}
      <a class="pd-detail-empty-cta" href="${safeUrl(record.source.url)}" target="_blank" rel="noopener">View the original post on Facebook &#8599;</a>
    </div>`;
}

// Posts captured from 2 Oct 2026 carry record.links = [{text, url}]: the real address behind each URL shown in the post
// (Facebook abbreviates long ones). Turn exactly those spans of the text into live links; everything else stays plain
// text, and records without `links` (all older posts) render exactly as before.
function linkifiedBody(record) {
  const text = record.bodyText || "";
  const links = Array.isArray(record.links) ? record.links.filter((l) => l && l.text && l.url) : [];
  if (!links.length) return escapeHtml(text);
  let out = "";
  let i = 0;
  while (i < text.length) {
    let best = null;
    for (const l of links) {
      const at = text.indexOf(l.text, i);
      if (at !== -1 && (best === null || at < best.at || (at === best.at && l.text.length > best.l.text.length))) best = { at, l };
    }
    if (!best) break;
    out += escapeHtml(text.slice(i, best.at)) +
      `<a href="${escapeHtml(safeUrl(best.l.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(best.l.text)}</a>`;
    i = best.at + best.l.text.length;
  }
  return out + escapeHtml(text.slice(i));
}

export function renderDetail(panel, record, { onBack, hasMirror = false, projectLinks = {}, watchedSet = new Set(), onToggleWatch }) {
  // Every post has its own permanent address: this page + ?sel=<post id> (url-state.js opens that post on load).
  // Only `sel` is kept, so the link never carries the visitor's current search or filters.
  const permalink = `${location.origin}${location.pathname}?sel=${encodeURIComponent(record.id)}`;
  panel.innerHTML = `
    <button class="pd-back" type="button">&larr; Back to results</button>
    <article class="pd-detail">
      <div class="pd-detail-date">${fmtHeader(record.date)}</div>
      <h2>${escapeHtml(record.title)}</h2>
      ${detailPhotos(record)}
      ${SHOW_COPIED_TEXT && record.bodyText ? `<p class="pd-detail-body">${linkifiedBody(record)}</p>` : ""}
      ${record.summary ? `<p class="pd-detail-summary">${escapeHtml(record.summary)}</p>` : ""}
      ${detailTextNote(record, hasMirror)}
      <div class="pd-card-meta">
        ${effectiveCategories(record).map((c) => `<span class="pd-tag pd-tag--tech">${escapeHtml(c)}</span>`).join("")}
        ${(record.topics || []).map((t) => `<span class="pd-tag">${escapeHtml(t)}</span>`).join("")}
      </div>
      ${field("Location", record.location)}
      ${projectField(record.project, projectLinks, watchedSet)}
      ${field("Developer", record.developer)}
      ${field("Council", record.council)}
      ${field("Authority", record.authority)}
      ${field("Status", record.developmentStatus)}
      <div class="pd-detail-source">
        ${verificationLine(record)} &middot;
        <a href="${safeUrl(record.source.url)}" target="_blank" rel="noopener">View original post &#8599;</a>
      </div>
      <div class="pd-detail-permalink">
        Link to this post:
        <a class="pd-permalink" href="${escapeHtml(permalink)}">${escapeHtml(permalink.replace(/^https?:\/\//, ""))}</a>
        <button class="pd-copylink" type="button">Copy link</button>
      </div>
      ${
        (record.externalLinks || []).length
          ? `<div class="pd-detail-links">Referenced: ${record.externalLinks
              .map((u) => `<a href="${safeUrl(u)}" target="_blank" rel="noopener">${escapeHtml(hostOf(u))} &#8599;</a>`)
              .join(" · ")}</div>`
          : ""
      }
      <div id="pd-mirror-slot"></div>
    </article>`;
  panel.querySelector(".pd-back").addEventListener("click", onBack);
  panel.querySelectorAll("[data-watch-project]").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (onToggleWatch) onToggleWatch(btn.dataset.watchProject);
    })
  );
  const copyBtn = panel.querySelector(".pd-copylink");
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(permalink);
      copyBtn.textContent = "Link copied";
    } catch {
      // Clipboard blocked: select the address so the visitor can copy it by hand.
      const range = document.createRange();
      range.selectNodeContents(panel.querySelector(".pd-permalink"));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      copyBtn.textContent = "Press Ctrl/Cmd+C";
    }
    setTimeout(() => { copyBtn.textContent = "Copy link"; }, 2200);
  });
}

// Renders a curated original-post mirror (data/mirror/<id>.json -- see
// data/mirror/README.md) into the slot left by renderDetail above. Never
// called unless the site owner has explicitly published that record's
// mirror file -- either by hand (a screenshot) or via promote-to-mirror.mjs
// (U10-C), always a deliberate per-record decision either way.
const MIRROR_CONTACT_EMAIL = "bd@slava.energy";

// "Featured" is honest while mirrors are the hand-picked few the 2026-09-11
// decision scoped this to; past a rough threshold the same badge would
// misleadingly imply every post might get one. Recomputed from the
// manifest's actual size on every render (plan U10-D) so this can't
// silently go stale as coverage grows -- never a one-time copy edit.
const FEATURED_THRESHOLD = 15;
function mirrorBadgeLabel(totalMirrorCount) {
  return totalMirrorCount <= FEATURED_THRESHOLD ? "Featured original post" : "Original post available";
}

function provenanceLine(mirror) {
  const label =
    mirror.capturedMethod === "rescrape_pipeline"
      ? "Captured via an authorized archive re-scrape"
      : "Manually captured by the site owner from Facebook";
  return `${label}${mirror.capturedAt ? ` on ${escapeHtml(mirror.capturedAt)}` : ""} &mdash; published individually, never automatically or in bulk.`;
}

export function renderMirror(panel, mirror, { totalMirrorCount = 1 } = {}) {
  const slot = panel.querySelector("#pd-mirror-slot");
  if (!slot) return; // panel has moved on (user navigated back) -- drop it
  const photos = (mirror.photos || [])
    .filter((p) => !isScreenshotCard(p))
    .map((p) => `<img src="${escapeHtml(p)}" alt="Photo from the original Facebook post" loading="lazy">`)
    .join("");
  const comments = (SHOW_COPIED_TEXT ? mirror.comments || [] : [])
    .map(
      (c) => `<div class="pd-mirror-comment">
        <div class="pd-mirror-comment-author">${escapeHtml(c.author)}</div>
        <div class="pd-mirror-comment-text">${escapeHtml(c.text)}</div>
        ${c.timestampLabel ? `<div class="pd-mirror-comment-time">${escapeHtml(c.timestampLabel)}</div>` : ""}
      </div>`
    )
    .join("");
  // With copied text switched off there is nothing left to show unless the mirror has a real photo.
  if (!SHOW_COPIED_TEXT && !photos) { slot.innerHTML = ""; return; }
  slot.innerHTML = `
    <section class="pd-mirror">
      <span class="pd-tag pd-tag--featured">&#9733; ${mirrorBadgeLabel(totalMirrorCount)}</span>
      <h4 class="pd-mirror-heading">Original Facebook post</h4>
      ${SHOW_COPIED_TEXT && mirror.postText ? `<p class="pd-mirror-text">${escapeHtml(mirror.postText)}</p>` : ""}
      ${photos ? `<div class="pd-mirror-photos">${photos}</div>` : ""}
      ${comments ? `<div class="pd-mirror-comments">${comments}</div>` : ""}
      ${
        comments
          ? `<p class="pd-mirror-removal">Commenter named above and want this removed? Contact <a href="mailto:${MIRROR_CONTACT_EMAIL}">${MIRROR_CONTACT_EMAIL}</a>.</p>`
          : ""
      }
      <p class="pd-mirror-provenance">${provenanceLine(mirror)}</p>
    </section>`;
}
