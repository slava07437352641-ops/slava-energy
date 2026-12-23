// Bootstrap for the UK Renewable & Grid Public Discussions dashboard (2026-12-22 zero-login growth & welding edition).
import { readState, writeState } from "./url-state.js?v=20261222b";
import { applyAll, facetCounts, tokenize, TECH_CATEGORIES } from "./filters.js?v=20261222b";
import { renderFeed, renderDetail, renderMirror } from "./feed.js?v=20261222a";
import { buildShareWatchUrl, normalizeWatchList, readStoredWatch, toggleProjectWatch, writeStoredWatch } from "./watchlist.js?v=20261222a";

const NEWS_PANEL_LIMIT = 4;
const BATCH_SIZE = 50;
const BASE_TITLE = document.title;

const els = {
  feed: document.getElementById("pd-feed"),
  detail: document.getElementById("pd-detail"),
  search: document.getElementById("pd-search"),
  tech: document.getElementById("pd-tech"),
  count: document.getElementById("pd-count"),
  nation: document.getElementById("pd-nation"),
  range: document.getElementById("pd-range"),
  footerMirrorCaveat: document.getElementById("pd-footer-mirror-caveat"),
  newsPanel: document.querySelector(".pd-news-panel"),
  watchToggle: document.getElementById("pd-watch-toggle"),
  watchHub: document.getElementById("pd-watchlist-hub"),
};

let ALL = [];
let NEWS_IDS = new Set();
let MIRROR_IDS = new Set();
let PROJECT_LINKS = {};
let state = readState();
let watched = state.watch.length ? writeStoredWatch([...readStoredWatch(), ...state.watch]) : readStoredWatch();
state.watch = watched;
let savedRange = state.range;
let wasSearching = false;
let batchLimit = BATCH_SIZE;
let postPushed = false;

init();

async function init() {
  els.feed.innerHTML = `<div class="pd-empty">Loading discussions&hellip;</div>`;

  let index;
  try {
    const res = await fetch("data/discussions-index.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    index = await res.json();
  } catch {
    els.feed.innerHTML = `
      <div class="pd-empty">
        Discussions could not be loaded. Check your connection and try again.<br>
        <button id="pd-retry" type="button" class="pd-retry">Retry</button>
      </div>`;
    document.getElementById("pd-retry")?.addEventListener("click", init);
    return;
  }
  ALL = index.records;

  try {
    const pres = await fetch("data/project-links.json", { cache: "no-cache" });
    if (pres.ok) PROJECT_LINKS = await pres.json();
  } catch {
    PROJECT_LINKS = {};
  }

  try {
    const nres = await fetch("data/news-index.json", { cache: "no-cache" });
    if (nres.ok) {
      const newsIndex = await nres.json();
      NEWS_IDS = new Set((newsIndex.records || []).slice(0, NEWS_PANEL_LIMIT).map((r) => r.id));
    }
  } catch {
    // news panel optional
  }

  try {
    const mres = await fetch("data/mirror/manifest.json", { cache: "no-cache" });
    if (mres.ok) MIRROR_IDS = new Set(await mres.json());
  } catch {
    MIRROR_IDS = new Set();
  }
  if (els.footerMirrorCaveat) els.footerMirrorCaveat.hidden = MIRROR_IDS.size === 0;

  els.search.value = state.q;
  els.range.value = state.range;
  if (els.nation) {
    els.nation.value = state.nation[0] || "";
    els.nation.addEventListener("change", () => {
      state.nation = els.nation.value ? [els.nation.value] : [];
      state.sel = null;
      batchLimit = BATCH_SIZE;
      apply();
    });
  }
  els.search.addEventListener("input", debounce(() => {
    state.q = els.search.value.trim();
    state.sel = null;
    batchLimit = BATCH_SIZE;
    apply();
  }, 180));
  els.range.addEventListener("change", () => {
    state.range = els.range.value;
    savedRange = els.range.value;
    batchLimit = BATCH_SIZE;
    apply();
  });

  if (els.watchToggle && els.watchHub) {
    if (state.onlyWatched) {
      els.watchHub.hidden = false;
      els.watchToggle.setAttribute("aria-expanded", "true");
    }
    els.watchToggle.addEventListener("click", () => {
      const open = els.watchHub.hidden;
      els.watchHub.hidden = !open;
      els.watchToggle.setAttribute("aria-expanded", String(open));
    });
  }

  document.addEventListener("pd:open-post", (e) => {
    const id = e.detail && e.detail.id;
    if (id && ALL.some((r) => r.id === id)) {
      e.preventDefault();
      select(id);
    }
  });

  // Escape closes an open post detail overlay or the watchlist panel.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (document.body.classList.contains("pd-showing-detail")) {
        e.preventDefault();
        if (!postPushed) closeDetail();
        else {
          postPushed = false;
          history.back();
        }
      } else if (els.watchHub && !els.watchHub.hidden) {
        els.watchHub.hidden = true;
        els.watchToggle?.setAttribute("aria-expanded", "false");
      }
    }
  });

  window.addEventListener("popstate", () => {
    const sel = readState().sel;
    postPushed = !!sel;
    if (sel) select(sel, { silent: true });
    else if (document.body.classList.contains("pd-showing-detail")) closeDetail();
  });

  buildTechChips();
  syncWatchUI();
  apply({ initial: true });

  if (state.sel) select(state.sel, { silent: true });
}

function handleToggleWatch(projectName) {
  watched = writeStoredWatch(toggleProjectWatch(watched, projectName));
  state.watch = watched;
  if (!watched.length) state.onlyWatched = false;
  syncWatchUI();
  apply();
  if (state.sel) select(state.sel, { silent: true });
}

function syncWatchUI() {
  if (els.watchToggle) {
    els.watchToggle.textContent = watched.length ? `★ Watched (${watched.length})` : "☆ Watchlist";
  }
  if (!els.watchHub) return;
  els.watchHub.replaceChildren();
  const card = document.createElement("div");
  card.className = "pd-watch-box";
  const head = document.createElement("div");
  head.className = "pd-watch-head";
  const title = document.createElement("strong");
  title.textContent = `Watched UK projects (${watched.length}) — saved in this browser, free, no login`;
  head.appendChild(title);

  if (watched.length) {
    const filterBtn = document.createElement("button");
    filterBtn.type = "button";
    filterBtn.className = "pd-chip" + (state.onlyWatched ? " is-active" : "");
    filterBtn.textContent = state.onlyWatched ? "Showing watched only (click for all)" : "Filter feed to watched projects";
    filterBtn.addEventListener("click", () => {
      state.onlyWatched = !state.onlyWatched;
      batchLimit = BATCH_SIZE;
      syncWatchUI();
      apply();
    });
    head.appendChild(filterBtn);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "pd-chip";
    copyBtn.textContent = "Copy shareable watchlist link";
    copyBtn.addEventListener("click", async () => {
      const shareUrl = buildShareWatchUrl(location.origin, location.pathname, watched);
      try {
        await navigator.clipboard.writeText(shareUrl);
        copyBtn.textContent = "Watchlist link copied!";
      } catch {
        copyBtn.textContent = shareUrl;
      }
      setTimeout(() => { copyBtn.textContent = "Copy shareable watchlist link"; }, 2500);
    });
    head.appendChild(copyBtn);
  }
  card.appendChild(head);

  if (watched.length) {
    const list = document.createElement("div");
    list.className = "pd-watch-pills";
    for (const p of watched) {
      const chip = document.createElement("span");
      chip.className = "pd-watch-item";
      const searchBtn = document.createElement("button");
      searchBtn.type = "button";
      searchBtn.className = "pd-watch-jump";
      searchBtn.textContent = p;
      searchBtn.addEventListener("click", () => {
        state.q = p;
        els.search.value = p;
        batchLimit = BATCH_SIZE;
        apply();
      });
      chip.appendChild(searchBtn);
      const info = PROJECT_LINKS[p];
      if (info?.repd) {
        const a = document.createElement("a");
        a.href = `https://slava.energy/uk-renewable-projects/repd-${encodeURIComponent(info.repd)}`;
        a.className = "pd-proj-link";
        a.textContent = `REPD ${info.repd}`;
        chip.appendChild(a);
      }
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "pd-watch-rm";
      rm.setAttribute("aria-label", `Remove ${p} from watchlist`);
      rm.textContent = "×";
      rm.addEventListener("click", () => handleToggleWatch(p));
      chip.appendChild(rm);
      list.appendChild(chip);
    }
    card.appendChild(list);
  } else {
    const empty = document.createElement("p");
    empty.className = "pd-watch-empty";
    empty.textContent = "Click “☆ Watch” on any project card below to track UK wind, solar, BESS, hydro or grid projects in your browser and share a live portfolio link — 100% free, zero login.";
    card.appendChild(empty);
  }
  els.watchHub.appendChild(card);
}

function buildTechChips() {
  els.tech.innerHTML =
    `<button class="pd-chip" data-tech="" type="button">All</button>` +
    TECH_CATEGORIES.map((c) => `<button class="pd-chip" data-tech="${c}" type="button">${c}</button>`).join("");
  els.tech.querySelectorAll(".pd-chip").forEach((b) => {
    b.addEventListener("click", () => {
      const v = b.dataset.tech;
      if (!v) state.tech = [];
      else state.tech = state.tech.length === 1 && state.tech[0] === v ? [] : [v];
      state.sel = null;
      batchLimit = BATCH_SIZE;
      apply();
    });
  });
}

function apply() {
  const isSearching = tokenize(state.q).length > 0 || state.onlyWatched || (state.nation && state.nation.length > 0);

  if (isSearching && !wasSearching) {
    savedRange = state.range;
    state.range = "all";
    els.range.value = "all";
  } else if (!isSearching && wasSearching) {
    state.range = savedRange;
    els.range.value = state.range;
  }
  wasSearching = isSearching;
  els.range.classList.toggle("is-auto", isSearching);

  const pool = isSearching ? ALL : ALL.filter((r) => !NEWS_IDS.has(r.id));
  const filtered = applyAll(pool, state).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const counts = facetCounts(pool, state);

  if (els.newsPanel) els.newsPanel.hidden = isSearching;

  els.tech.querySelectorAll(".pd-chip").forEach((b) => {
    const v = b.dataset.tech;
    b.classList.toggle("is-active", v ? state.tech.includes(v) : state.tech.length === 0);
    if (v) {
      const n = counts.tech[v] || 0;
      b.dataset.count = n;
    }
  });

  const shown = Math.min(batchLimit, filtered.length);
  els.count.textContent =
    `${filtered.length.toLocaleString()} discussion${filtered.length === 1 ? "" : "s"}` +
    (state.onlyWatched ? " · watched projects" : isSearching ? " · all dates" : "") +
    (filtered.length > shown ? ` (showing ${shown})` : "");

  renderFeed(els.feed, filtered.slice(0, batchLimit), {
    selectedId: state.sel,
    onSelect: (id) => select(id),
    mirrorIds: MIRROR_IDS,
    query: state.q,
    totalCount: filtered.length,
    projectLinks: PROJECT_LINKS,
    watchedSet: new Set(watched),
    onToggleWatch: handleToggleWatch,
    onLoadMore: () => {
      batchLimit += BATCH_SIZE;
      apply();
    },
  });

  writeState(state);
}

function select(id, { silent = false } = {}) {
  const rec = ALL.find((r) => r.id === id);
  if (!rec) return;
  state.sel = id;
  if (!silent && !document.body.classList.contains("pd-showing-detail")) {
    history.pushState(null, "", location.href);
    postPushed = true;
  }
  document.body.classList.add("pd-showing-detail");
  document.title = `${rec.project ? rec.project + ": " : ""}${rec.title || "Discussion"} · slava.it.com`;
  renderDetail(els.detail, rec, {
    hasMirror: MIRROR_IDS.has(id),
    projectLinks: PROJECT_LINKS,
    watchedSet: new Set(watched),
    onToggleWatch: handleToggleWatch,
    onBack: () => {
      if (!postPushed) return closeDetail();
      postPushed = false;
      history.back();
    },
  });
  if (MIRROR_IDS.has(id)) loadMirror(id);
  els.feed.querySelectorAll(".pd-card").forEach((c) => c.classList.toggle("is-selected", c.dataset.id === id));
  if (!silent) writeState(state);
}

function closeDetail() {
  state.sel = null;
  document.title = BASE_TITLE;
  document.body.classList.remove("pd-showing-detail");
  writeState(state);
  apply();
}

async function loadMirror(id) {
  try {
    const res = await fetch(`data/mirror/${id}.json`, { cache: "no-cache" });
    if (!res.ok) return;
    const mirror = await res.json();
    if (state.sel === id) renderMirror(els.detail, mirror, { totalMirrorCount: MIRROR_IDS.size });
  } catch {
    // optional mirror
  }
}

function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}
