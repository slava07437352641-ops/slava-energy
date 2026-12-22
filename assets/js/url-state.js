// Shareable, human-readable URL <-> app state (including zero-login ?watch=ProjectA|ProjectB portfolio links).

const KEYS = {
  q: "q",
  tech: "tech",
  topic: "topic",
  council: "council",
  nation: "nation",
  range: "range",
  sel: "sel",
  watch: "watch",
  watched: "watched",
};

export function readState(search = location.search) {
  const p = new URLSearchParams(search);
  const csv = (k) => (p.get(k) ? p.get(k).split(",").map((s) => s.trim()).filter(Boolean) : []);
  const pipe = (k) => (p.get(k) ? p.get(k).split("|").map((s) => s.trim()).filter(Boolean) : []);
  return {
    q: p.get(KEYS.q) || "",
    tech: csv(KEYS.tech),
    topic: csv(KEYS.topic),
    council: csv(KEYS.council),
    nation: csv(KEYS.nation),
    range: p.get(KEYS.range) || "6m",
    sel: p.get(KEYS.sel) || null,
    watch: pipe(KEYS.watch),
    onlyWatched: p.get(KEYS.watched) === "1",
  };
}

export function writeState(state, { replace = true } = {}) {
  const p = new URLSearchParams();
  if (state.q) p.set(KEYS.q, state.q);
  if (state.tech?.length) p.set(KEYS.tech, state.tech.join(","));
  if (state.topic?.length) p.set(KEYS.topic, state.topic.join(","));
  if (state.council?.length) p.set(KEYS.council, state.council.join(","));
  if (state.nation?.length) p.set(KEYS.nation, state.nation.join(","));
  if (state.range && state.range !== "6m") p.set(KEYS.range, state.range);
  if (state.sel) p.set(KEYS.sel, state.sel);
  if (state.onlyWatched) p.set(KEYS.watched, "1");
  const url = `${location.pathname}${p.toString() ? "?" + p.toString() : ""}`;
  history[replace ? "replaceState" : "pushState"](null, "", url);
}
