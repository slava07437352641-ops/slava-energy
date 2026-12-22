// Zero-login browser watchlist for slava.it.com (saved in localStorage + shareable via ?watch=ProjectA|ProjectB).
export const WATCH_STORAGE_KEY = "slava_it_watchlist_v1";
export const MAX_WATCH = 60;

export function normalizeWatchList(list) {
  const seen = new Set();
  const out = [];
  for (const item of list || []) {
    const s = String(item || "").trim();
    if (s && s.length <= 140 && !seen.has(s)) {
      seen.add(s);
      out.push(s);
      if (out.length >= MAX_WATCH) break;
    }
  }
  return out;
}

export function toggleProjectWatch(list, projectName) {
  const clean = String(projectName || "").trim();
  if (!clean) return normalizeWatchList(list);
  const cur = normalizeWatchList(list);
  return cur.includes(clean) ? cur.filter((x) => x !== clean) : normalizeWatchList([...cur, clean]);
}

export function buildShareWatchUrl(origin, pathname, list) {
  const cur = normalizeWatchList(list);
  if (!cur.length) return origin + pathname;
  const p = new URLSearchParams();
  p.set("watch", cur.join("|"));
  p.set("watched", "1");
  return `${origin}${pathname}?${p.toString()}`;
}

export function readStoredWatch() {
  try {
    return normalizeWatchList(JSON.parse(localStorage.getItem(WATCH_STORAGE_KEY) || "[]"));
  } catch {
    return [];
  }
}

export function writeStoredWatch(list) {
  const clean = normalizeWatchList(list);
  try {
    localStorage.setItem(WATCH_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // storage disabled
  }
  return clean;
}
