// Discussions home page only (index.html): the Menu and Filters toggles, the active-filter count and Escape-to-close.
// It only reads and toggles elements that are already on the page. Search, filters, results and the cards stay with
// main.js, filters.js and feed.js, which are not changed.

const menuBtn = document.getElementById("pd-menu-btn");
const navLinks = document.getElementById("pd-nav-links");
const filtersBtn = document.getElementById("pd-filters-btn");
const options = document.getElementById("pd-options");
const nation = document.getElementById("pd-nation");
const range = document.getElementById("pd-range");
const tech = document.getElementById("pd-tech");
const count = document.getElementById("pd-count");

function setExpanded(btn, on) {
  btn.setAttribute("aria-expanded", String(on));
}
function isExpanded(btn) {
  return !!btn && btn.getAttribute("aria-expanded") === "true";
}

if (menuBtn && navLinks) {
  menuBtn.addEventListener("click", () => setExpanded(menuBtn, !isExpanded(menuBtn)));
}

// Filters open and close inline. The panel is only hidden, never emptied, so the selections stay when it closes.
if (filtersBtn && options) {
  filtersBtn.addEventListener("click", () => {
    options.hidden = !options.hidden;
    setExpanded(filtersBtn, !options.hidden);
  });
}

// Active filters: each technology chip that is on, the nation, and a date range the visitor changed from the default.
// A search switches the range to "all time" by itself (main.js adds .is-auto); that is not a choice, so it is not counted.
const defaultRange = range ? ([...range.options].find((o) => o.defaultSelected) || {}).value || "" : "";
function updateCount() {
  if (!filtersBtn) return;
  let n = tech ? tech.querySelectorAll('.pd-chip.is-active[data-tech]:not([data-tech=""])').length : 0;
  if (nation && nation.value) n += 1;
  if (range && range.value !== defaultRange && !range.classList.contains("is-auto")) n += 1;
  filtersBtn.dataset.active = n ? String(n) : "";
  filtersBtn.setAttribute("aria-label", n ? "Filters, " + n + " active" : "Filters");
}
// main.js rewrites the result count at the end of every filter or search update, so that is the cue to recount.
if (count) new MutationObserver(updateCount).observe(count, { childList: true, characterData: true, subtree: true });
if (nation) nation.addEventListener("change", updateCount);
if (range) range.addEventListener("change", updateCount);
updateCount();

// Escape closes the open Filters panel or Menu when focus is inside it and returns focus to its button.
// An open post detail keeps its own Escape handling in main.js, so it is left alone here.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.body.classList.contains("pd-showing-detail")) return;
  const active = document.activeElement;
  if (isExpanded(filtersBtn) && (active === filtersBtn || options.contains(active))) {
    options.hidden = true;
    setExpanded(filtersBtn, false);
    filtersBtn.focus();
  } else if (isExpanded(menuBtn) && (active === menuBtn || navLinks.contains(active))) {
    setExpanded(menuBtn, false);
    menuBtn.focus();
  }
});

// The archive in figures under the title: the HTML carries the figures of the 24 Dec build so the strip reads without
// JavaScript; here they are refreshed from the same index the cards come from, so every Facebook update keeps them current.
const TOPICS = [["Onshore Wind", "Onshore wind"], ["Data Centre", "Data centres"], ["OHL (Pylons)", "Pylons"], ["Substation", "Substations"], ["BESS", "Battery"], ["Solar", "Solar"]];
const nf = new Intl.NumberFormat("en-GB");
async function refreshStats() {
  const box = document.getElementById("pd-stats");
  if (!box) return;
  try {
    const res = await fetch("data/discussions-index.json");
    if (!res.ok) return;
    const d = await res.json();
    const recs = Array.isArray(d.records) ? d.records : [];
    if (!recs.length) return;
    const set = (k, v) => { const el = box.querySelector('[data-stat="' + k + '"]'); if (el && v) el.textContent = v; };
    set("posts", nf.format((d.counts && d.counts.records) || recs.length));
    set("sources", nf.format(new Set(recs.map((r) => r.source && r.source.name).filter(Boolean)).size));
    const from = d.dateRange && d.dateRange.from ? new Date(d.dateRange.from + "T00:00:00Z") : null;
    if (from && !isNaN(from)) set("from", from.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }));
    const n = {};
    for (const r of recs) for (const c of r.categories || []) n[c] = (n[c] || 0) + 1;
    set("topics", TOPICS.filter(([k]) => n[k]).map(([k, label]) => label + " " + nf.format(n[k])).join(" \u00b7 "));
  } catch {
    // the figures in the HTML stay
  }
}
refreshStats();
