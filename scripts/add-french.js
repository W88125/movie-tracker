// Adds well-rated French films (original language French) from TMDB to data/source-list.json.
//   node scripts/add-french.js && node scripts/build-catalog.js
// Needs the TMDB API key in .tmdb-key (never committed). Re-running only adds films not already listed.
// Rules: released 2000 or later, at least 150 TMDB votes, TMDB 6.3+ (above 3/5), no horror,
// documentaries or TV films. Titles are kept in French; the one-line summary is in English.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const KEY = fs.readFileSync(path.join(root, ".tmdb-key"), "ascii").trim();
const file = path.join(root, "data/source-list.json");
const src = JSON.parse(fs.readFileSync(file, "utf8"));
const WANT = +(process.argv[2] || 150);
// Never added: very explicit or very violent films (Irréversible, Love, Q).
const SKIP = new Set([979, 292431, 86331]);

// TMDB genre ids -> our letters
const GEN = { 28: "A", 37: "A", 12: "V", 878: "S", 14: "F", 35: "C", 16: "N", 80: "K", 53: "T", 9648: "M",
  18: "D", 36: "D", 10749: "R", 10752: "W", 10402: "Y", 10751: "L" };

async function api(p, q = {}) {
  const u = new URL("https://api.themoviedb.org/3" + p);
  u.searchParams.set("api_key", KEY);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  for (let i = 0; i < 5; i++) {
    const r = await fetch(u);
    if (r.status === 429) { await new Promise(s => setTimeout(s, 1500)); continue; }
    if (r.status === 401) throw new Error("TMDB rejected the key (401)");
    if (!r.ok) throw new Error("HTTP " + r.status + " for " + p);
    return r.json();
  }
  throw new Error("rate limited: " + p);
}

const firstSentence = s => {
  s = (s || "").replace(/\s+/g, " ").trim();
  const m = s.match(/^.{20,}?[.!?](?=\s|$)/);
  s = m ? m[0] : s;
  return s.length > 130 ? s.slice(0, 127).replace(/\s+\S*$/, "") + "…" : s;
};

(async () => {
  const have = new Set(src.movies.map(m => m.tmdb).filter(Boolean));
  try { for (const m of JSON.parse(fs.readFileSync(path.join(root, "data/movies.json"), "utf8")).movies) if (m.tmdb) have.add(m.tmdb); } catch {}
  const add = [];
  for (let page = 1; add.length < WANT && page <= 20; page++) {
    const d = await api("/discover/movie", {
      language: "en-US", with_original_language: "fr", sort_by: "vote_count.desc",
      "primary_release_date.gte": "2000-01-01", "vote_count.gte": 150, "vote_average.gte": 6.3,
      without_genres: "99,27,10770", include_adult: "false", page
    });
    for (const r of d.results) {
      if (add.length >= WANT || have.has(r.id) || SKIP.has(r.id)) continue;
      const g = [...new Set(r.genre_ids.map(i => GEN[i]).filter(Boolean))].slice(0, 3).join("");
      const p = firstSentence(r.overview);
      const y = +(r.release_date || "").slice(0, 4);
      if (!g || !p || !y) continue;
      have.add(r.id);
      add.push({ t: r.original_title || r.title, y, g, p, tmdb: r.id });
    }
    if (page >= d.total_pages) break;
  }
  src.movies.push(...add);
  const json = '{"genres":' + JSON.stringify(src.genres) + ',"movies":[' + src.movies.map(o => JSON.stringify(o)).join(",\n") + "]}\n";
  fs.writeFileSync(file, json);
  console.log("added:", add.length, "total:", src.movies.length);
  console.log(add.slice(0, 25).map(m => `${m.t} (${m.y}) ${m.g}`).join("\n"));
})();
