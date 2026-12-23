#!/usr/bin/env node
// Removes everything copied from other people's posts from the public data files. Run it after every sync, before commit.
//   node scripts/strip-copied-content.mjs           rewrite data/discussions-index.json and data/news-index.json
//   node scripts/strip-copied-content.mjs --check   change nothing; exit 1 if copied content is present
// It is an allowlist: a field that is not named here is dropped, so a new capture field cannot leak by accident.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { effectiveCategories, detectNations } from "../assets/js/filters.js";

const KEEP = ["id", "date", "categories", "topics", "project", "location", "coordinates", "developer",
  "developmentStatus", "council", "authority"];
const WITHHELD = new Set(["29510992631836418", "1814323132941267", "1814270869613160", "1098654185897696",
  "1813753316331582", "1828353354871578", "29488742940728054"]);

export function publicRecord(r) {
  const out = {};
  for (const k of KEEP) if (r[k] !== undefined && r[k] !== null) out[k] = r[k];
  const s = r.source || {};
  out.title = s.name || "Community group"; // never the post's own headline: it can name people
  out.source = { type: s.type, name: s.name, label: s.label, url: s.url };
  // Worked out while the text is still to hand, so the technology and nation filters keep working without it.
  out.tech = r.tech || effectiveCategories(r);
  out.nations = r.nations || detectNations(r);
  return out;
}

export function publicIndex(doc) {
  const records = doc.records.filter((r) => !WITHHELD.has(String(r.id))).map(publicRecord);
  const out = { generated: doc.generated, counts: { records: records.length }, dateRange: doc.dateRange, records };
  if (doc.selection) out.selection = doc.selection;
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL("../", import.meta.url);
  const check = process.argv.includes("--check");
  let bad = 0;
  for (const rel of ["data/discussions-index.json", "data/news-index.json"]) {
    const path = new URL(rel, root);
    const doc = JSON.parse(readFileSync(path, "utf8"));
    const clean = publicIndex(doc);
    if (check) {
      const same = JSON.stringify(doc) === JSON.stringify(clean);
      console.log(`${rel}: ${same ? "clean" : "COPIED CONTENT PRESENT"}`);
      if (!same) bad++;
    } else {
      writeFileSync(path, JSON.stringify(clean) + "\n");
      console.log(`${rel}: ${clean.records.length} records written`);
    }
  }
  for (const rel of ["media", "data/mirror", "reports"]) {
    if (existsSync(new URL(rel, root))) { console.log(`${rel}/ exists and must not be published`); bad++; }
  }
  process.exit(bad ? 1 : 0);
}
