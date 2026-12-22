// Adds French titles (tf) and French one-line summaries (pf) to data/movies.json and data/series.json,
// from TMDB's French data. Run it after build-catalog.js or build-series.js:
//   node scripts/translate-catalog.js
// Needs the TMDB API key in .tmdb-key (never committed). Answers are cached in scripts/.cache (fr-*.json).
// A title is only added when it differs from the English one; films without a French summary keep the English.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const KEY = fs.readFileSync(path.join(root, ".tmdb-key"), "ascii").trim();
const cacheDir = path.join(__dirname, ".cache");
fs.mkdirSync(cacheDir, { recursive: true });

async function api(p, q = {}) {
  const u = new URL("https://api.themoviedb.org/3" + p);
  u.searchParams.set("api_key", KEY);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  for (let i = 0; i < 5; i++) {
    const r = await fetch(u);
    if (r.status === 429) { await new Promise(s => setTimeout(s, 1500)); continue; }
    if (r.status === 401) throw new Error("TMDB rejected the key (401)");
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("HTTP " + r.status + " for " + p);
    return r.json();
  }
  throw new Error("rate limited: " + p);
}
const blurb = s => {
  const parts = (s || "").replace(/\s+/g, " ").trim().match(/[^.!?…]+(?:[.!?…]+["”»]?|$)\s*/g) || [];
  let out = "";
  for (const p of parts) { if (out.length >= 50) break; out += p; }
  out = out.trim();
  return out.length > 160 ? out.slice(0, 157).replace(/[\s,;:]+\S*$/, "") + "…" : out;
};
async function french(type, id) {
  const f = path.join(cacheDir, `fr-${type}-${id}.json`);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const d = await api(`/${type}/${id}`, { language: "fr-FR" });
  const keep = d ? { t: type === "tv" ? d.name : d.title, o: d.overview || "" } : { t: null, o: "" };
  fs.writeFileSync(f, JSON.stringify(keep));
  return keep;
}
const same = (a, b) => a.toLowerCase().replace(/[^a-z0-9à-ÿ]/g, "") === b.toLowerCase().replace(/[^a-z0-9à-ÿ]/g, "");

async function run(file, listKey, type) {
  const full = path.join(root, file);
  const cat = JSON.parse(fs.readFileSync(full, "utf8"));
  const list = cat[listKey], jobs = [...list];
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (jobs.length) {
      const m = jobs.shift();
      if (!m.tmdb) continue;
      try {
        const fr = await french(type, m.tmdb);
        delete m.tf; delete m.pf;
        if (fr.t && !same(fr.t, m.t)) m.tf = fr.t;
        const pf = blurb(fr.o);
        if (pf) m.pf = pf;
      } catch (e) { console.log("ERROR:", m.t, e.message); if (/401/.test(e.message)) process.exit(1); }
    }
  }));
  const head = Object.entries(cat).filter(([k]) => k !== listKey).map(([k, v]) => JSON.stringify(k) + ":" + JSON.stringify(v) + ",\n").join("");
  fs.writeFileSync(full, "{" + head + JSON.stringify(listKey) + ":[\n" + list.map(o => JSON.stringify(o)).join(",\n") + "\n]}\n");
  console.log(file + ":", list.length, "french titles:", list.filter(m => m.tf).length, "french summaries:", list.filter(m => m.pf).length);
}

(async () => {
  await run("data/movies.json", "movies", "movie");
  await run("data/series.json", "series", "tv");
})();
