// Adds well-rated French films (original language French) from TMDB to data/source-list.json.
//   node scripts/add-french.js 50 && node scripts/build-catalog.js
// Or every feature film by one director (any language):
//   node scripts/add-french.js director "Quentin Dupieux" && node scripts/build-catalog.js
// Or the best films in every language (from 2000, TMDB 7+ with 1,000+ votes; animation only
// at 7.5+ with 2,000+ votes):
//   node scripts/add-french.js world && node scripts/build-catalog.js
// Needs the TMDB API key in .tmdb-key (never committed). Re-running only adds films not already listed.
// Rules: released 2000 or later, at least 150 TMDB votes, TMDB 6.3+ (above 3/5), no
// documentaries or TV films. Titles are kept in French; the one-line summary is in English.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const KEY = fs.readFileSync(path.join(root, ".tmdb-key"), "ascii").trim();
const file = path.join(root, "data/source-list.json");
const src = JSON.parse(fs.readFileSync(file, "utf8"));
const DIRECTOR = process.argv[2] === "director" ? process.argv[3] : null;
const WORLD = process.argv[2] === "world";
const WANT = DIRECTOR || WORLD ? Infinity : +(process.argv[2] || 150);
// TMDB ids never to add: Dupieux's short "Wrong Cops: Chapter 1" and 40-minute "Nonfilm".
// Gore and explicit films are welcome.
const SKIP = new Set([79956, 113216]);

// TMDB genre ids -> our letters
const GEN = { 27: "H", 28: "A", 37: "A", 12: "V", 878: "S", 14: "F", 35: "C", 16: "N", 80: "K", 53: "T", 9648: "M",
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

// one-line summary: whole sentences until it says something (50+ characters), at most about 150
const firstSentence = s => {
  const parts = (s || "").replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+["”»]?|$)\s*/g) || [];
  let out = "";
  for (const p of parts) { if (out.length >= 50) break; out += p; }
  out = out.trim();
  return out.length > 150 ? out.slice(0, 147).replace(/[\s,;:]+\S*$/, "") + "…" : out;
};

(async () => {
  const have = new Set(src.movies.map(m => m.tmdb).filter(Boolean));
  try { for (const m of JSON.parse(fs.readFileSync(path.join(root, "data/movies.json"), "utf8")).movies) if (m.tmdb) have.add(m.tmdb); } catch {}
  const add = [];
  const take = r => {
    if (have.has(r.id) || SKIP.has(r.id)) return;
    const g = [...new Set(r.genre_ids.map(i => GEN[i]).filter(Boolean))].slice(0, 3).join("");
    const p = firstSentence(r.overview);
    const y = +(r.release_date || "").slice(0, 4);
    if (!g || !p || !y) return;
    have.add(r.id);
    add.push({ t: r.original_language === "fr" ? r.original_title : r.title, y, g, p, tmdb: r.id });
  };
  if (DIRECTOR) {
    const who = (await api("/search/person", { query: DIRECTOR })).results.find(p => p.known_for_department === "Directing");
    if (!who) throw new Error("no director called " + DIRECTOR);
    const c = await api(`/person/${who.id}/movie_credits`, { language: "en-US" });
    // feature films only: released, not documentaries or TV, enough votes, at least an hour long
    const list = c.crew.filter(r => r.job === "Director" && r.release_date && r.release_date <= new Date().toISOString().slice(0, 10)
      && !r.genre_ids.some(i => i === 99 || i === 10770) && r.vote_count >= 20)
      .sort((a, b) => a.release_date.localeCompare(b.release_date));
    for (const r of list) {
      if (have.has(r.id)) continue;
      const { runtime } = await api("/movie/" + r.id);
      if (runtime >= 60) take(r); else console.log("short, skipped:", r.title, runtime + " min");
    }
  }
  if (WORLD) {
    const today = new Date().toISOString().slice(0, 10);
    for (let page = 1; page <= 100; page++) {
      const d = await api("/discover/movie", {
        language: "en-US", sort_by: "vote_count.desc", "primary_release_date.gte": "2000-01-01", "primary_release_date.lte": today,
        "vote_count.gte": 1000, "vote_average.gte": 7, without_genres: "99,10770", include_adult: "false", page
      });
      for (const r of d.results) {
        if (r.genre_ids.includes(16) && (r.vote_average < 7.5 || r.vote_count < 2000)) continue;   // only the top animation
        take(r);
      }
      if (page >= d.total_pages) break;
    }
  }
  for (let page = 1; !DIRECTOR && !WORLD && add.length < WANT && page <= 20; page++) {
    const d = await api("/discover/movie", {
      language: "en-US", with_original_language: "fr", sort_by: "vote_count.desc",
      "primary_release_date.gte": "2000-01-01", "vote_count.gte": 150, "vote_average.gte": 6.3,
      without_genres: "99,10770", include_adult: "false", page
    });
    for (const r of d.results) if (add.length < WANT) take(r);
    if (page >= d.total_pages) break;
  }
  src.movies.push(...add);
  const json = '{"genres":' + JSON.stringify(src.genres) + ',"movies":[' + src.movies.map(o => JSON.stringify(o)).join(",\n") + "]}\n";
  fs.writeFileSync(file, json);
  console.log("added:", add.length, "total:", src.movies.length);
  console.log(add.slice(0, 25).map(m => `${m.t} (${m.y}) ${m.g}`).join("\n"));
})();
