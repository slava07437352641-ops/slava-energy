// Faceted filtering + full-text search with accurate UK renewable technology taxonomy (2026-12-22).
// Rule: OR within a filter group, AND between different groups.

export const TECH_CATEGORIES = [
  "Onshore Wind",
  "Offshore Wind",
  "Solar",
  "BESS",
  "Hydro & PSH",
  "OHL (Pylons)",
  "Substation",
  "Hybrid",
  "Data Centre",
];

const OFFSHORE_RX = /\b(?:offshore\s+wind|scotwind|intog|berwick\s+bank|seagreen|dogger\s+bank|bowdun|ossian\s+offshore|moray\s+west|moray\s+east|inch\s+cape|neart\s+na\s+gaoithe|hornsea|east\s+anglia\s+(?:one|two|three))\b/i;
const HYDRO_RX = /\b(?:pumped\s+storage|pumped-storage|\bpsh\b|hydro\s+scheme|hydroelectric|glen\s+earrach|coire\s+glas|earba\s+pumped|balliemeanoch|cruachan|foyers\s+pumped|loch\s+emp|fearna\s+pumped)\b/i;

export function effectiveCategories(r) {
  if (Array.isArray(r.tech)) return r.tech; // set by scripts/strip-copied-content.mjs
  const raw = new Set(r.categories || []);
  const projAndTitle = `${r.project || ""} ${r.title || ""}`;
  const full = `${projAndTitle} ${(r.bodyText || "").slice(0, 500)}`;

  if (raw.has("Offshore Wind") || OFFSHORE_RX.test(projAndTitle) || (/\boffshore\s+wind\b/i.test(full) && !/\bonshore\s+wind\b/i.test(projAndTitle))) {
    raw.add("Offshore Wind");
    // Pure offshore projects (e.g. Berwick Bank Offshore Wind Farm, Seagreen, Dogger Bank, Bowdun) were previously bucketed under Onshore Wind.
    if (OFFSHORE_RX.test(r.project || "") && !/\bonshore\b/i.test(r.project || "")) {
      raw.delete("Onshore Wind");
    }
  }
  if (HYDRO_RX.test(projAndTitle) || /\bpumped\s+storage\s+hydro\b/i.test(full)) {
    raw.add("Hydro & PSH");
  }
  return [...raw];
}

const ENGLAND_RX = /\b(?:england|english|norfolk|suffolk|essex|lincolnshire|yorkshire|sussex|kent|cornwall|devon|somerset|cumbria|northumberland|durham|lancashire|cheshire|nottinghamshire|cambridgeshire|oxfordshire|dorset|hampshire|east\s+pye|thorpe\s+marsh|rampion|sizewell|norwich\s+to\s+tilbury|kirkby\s+moor|scroby\s+sands|hornsea|dogger\s+bank|pins\b|nsip\b|planning\s+inspectorate)\b/i;
const WALES_RX = /\b(?:wales|welsh|powys|carmarthenshire|cardiff|gwynedd|ceredigion|pembrokeshire|monmouthshire|swansea|anglesey|ynys\s+m[oô]n|conwy|denbighshire|flintshire|mynydd\s+maen|foel\s+trawsnant|bryn\s+rhodyn|tryweryn|cymru)\b/i;
const SCOTLAND_RX = /\b(?:scotland|scottish|highland|aberdeenshire|fife|angus|perth|argyll|dumfries|galloway|borders|ayrshire|lanarkshire|caithness|sutherland|orkney|shetland|moray|stirling|renfrewshire|ecu\b|dpea\b|ssen\b|spen\b|scotwind|sanquhar|berwick\s+bank|seagreen|whitelee|glen\s+earrach|ditcher\s+law|hagshaw)\b/i;

export function detectNations(r) {
  if (Array.isArray(r.nations)) return r.nations;
  const blob = `${r.project || ""} ${r.council || ""} ${r.authority || ""} ${r.location || ""} ${r.title || ""} ${(r.bodyText || "").slice(0, 600)}`;
  const out = [];
  if (ENGLAND_RX.test(blob)) out.push("England");
  if (WALES_RX.test(blob)) out.push("Wales");
  if (SCOTLAND_RX.test(blob) || out.length === 0) out.push("Scotland");
  return out;
}

export const FACETS = {
  tech: (r) => effectiveCategories(r),
  topic: (r) => r.topics || [],
  council: (r) => (r.council ? [r.council] : []),
  nation: (r) => detectNations(r),
  project: (r) => (r.project ? [r.project] : []),
};

const PROJECT_ALIASES = {
  "Giant's Burn Wind Farm": ["Giants Burn Wind Farm", "Giants Burn"],
  "Giants Burn Wind Farm": ["Giant's Burn Wind Farm", "Giant's Burn"],
};

export function tokenize(s) {
  return (s || "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function searchBlob(r) {
  return [
    r.title,
    r.summary,
    r.bodyText,
    r.location,
    r.project,
    r.developer,
    r.council,
    r.authority,
    r.externalSource,
    ...(r.topics || []),
    ...effectiveCategories(r),
    ...(PROJECT_ALIASES[r.project] || []),
  ]
    .filter(Boolean)
    .join(" ");
}

export function matchesSearch(record, query) {
  const terms = tokenize(query);
  if (terms.length === 0) return true;
  const blob = tokenize(searchBlob(record)).join(" ");
  return terms.every((t) => blob.includes(t));
}

export function matchesFacets(record, active) {
  for (const [facet, getValues] of Object.entries(FACETS)) {
    const selected = active[facet] || [];
    if (selected.length === 0) continue;
    const has = new Set(getValues(record));
    if (!selected.some((v) => has.has(v))) return false;
  }
  return true;
}

const RANGE_DAYS = { "30d": 30, "3m": 91, "6m": 182, "1y": 365, all: Infinity };

export function withinRange(record, range, now = new Date()) {
  const days = RANGE_DAYS[range] ?? RANGE_DAYS["6m"];
  if (days === Infinity) return true;
  const d = new Date(record.date + "T00:00:00Z");
  return (now - d) / 86400000 <= days;
}

export function effectiveRange(state) {
  return tokenize(state.q).length > 0 || (state.watch && state.watch.length > 0 && state.onlyWatched) || (state.nation && state.nation.length > 0) ? "all" : state.range;
}

export function applyAll(records, state, now = new Date()) {
  const range = effectiveRange(state);
  const watchSet = state.onlyWatched && state.watch?.length ? new Set(state.watch) : null;
  return records.filter(
    (r) =>
      withinRange(r, range, now) &&
      (!watchSet || (r.project && watchSet.has(r.project))) &&
      matchesFacets(r, state) &&
      matchesSearch(r, state.q)
  );
}

export function facetCounts(records, state, now = new Date()) {
  const out = {};
  for (const facet of Object.keys(FACETS)) {
    const others = { ...state, [facet]: [] };
    const range = effectiveRange(others);
    const pool = records.filter(
      (r) => withinRange(r, range, now) && matchesFacets(r, others) && matchesSearch(r, others.q)
    );
    const counts = {};
    for (const r of pool) for (const v of FACETS[facet](r)) counts[v] = (counts[v] || 0) + 1;
    out[facet] = counts;
  }
  return out;
}
