// Builds data/movies.json from data/source-list.json using TMDB.
//   node scripts/build-catalog.js
// Needs the TMDB API key in .tmdb-key at the repo root (never committed).
// Answers are cached in scripts/.cache, so re-running only asks TMDB about new movies.
// To add a movie: add it to data/source-list.json and run this again. If TMDB picks the
// wrong film, put the right TMDB id in the movie's "tmdb" field.
// Films whose original language is French also get the "French" genre (Z). scripts/add-french.js adds more.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const KEY = fs.readFileSync(path.join(root, ".tmdb-key"), "ascii").trim();
const src = JSON.parse(fs.readFileSync(path.join(root, "data/source-list.json"), "utf8"));
const cacheDir = path.join(__dirname, ".cache");
fs.mkdirSync(cacheDir, { recursive: true });

const slug = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const norm = s => slug(s).replace(/-/g, "");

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

async function findId(t, y) {
  let s = await api("/search/movie", { query: t, year: y });
  if (!s.results.length) s = await api("/search/movie", { query: t });
  const inYear = r => (r.release_date || "").startsWith(String(y));
  const same = r => norm(r.title) === norm(t) || norm(r.original_title || "") === norm(t);
  const byPop = [...s.results].sort((a, b) => b.popularity - a.popularity);
  const hit = byPop.find(r => same(r) && inYear(r)) || byPop.find(same) || s.results.find(inYear) || s.results[0];
  return hit ? hit.id : null;
}

async function details(id) {
  const f = path.join(cacheDir, id + ".json");
  if (fs.existsSync(f)) { const c = JSON.parse(fs.readFileSync(f, "utf8")); if (c.lang) return c; } // older cache entries lack the language
  const d = await api("/movie/" + id, { append_to_response: "videos,credits" });
  const vids = (d.videos?.results || []).filter(v => v.site === "YouTube");
  const tr = vids.find(v => v.type === "Trailer" && v.official) || vids.find(v => v.type === "Trailer") || vids.find(v => v.type === "Teaser");
  const keep = {
    tmdb: d.id, title: d.title, lang: d.original_language || null, date: d.release_date, poster: d.poster_path, backdrop: d.backdrop_path,
    yt: tr?.key || null, vote: d.vote_count >= 20 ? Math.round(d.vote_average * 10) / 10 : null,
    votes: d.vote_count, runtime: d.runtime || null,
    cast: (d.credits?.cast || []).slice(0, 8).map(c => c.name),
    director: (d.credits?.crew || []).filter(c => c.job === "Director").map(c => c.name)
  };
  fs.writeFileSync(f, JSON.stringify(keep));
  return keep;
}

(async () => {
  const out = new Array(src.movies.length);
  const jobs = src.movies.map((m, i) => [m, i]);
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (jobs.length) {
      const [m, i] = jobs.shift();
      const id = slug(m.t) + "-" + m.y;
      try {
        const tid = m.tmdb || await findId(m.t, m.y);
        const d = tid ? await details(tid) : {};
        out[i] = { id, t: m.t, y: m.y, g: m.g + (d.lang === "fr" && !m.g.includes("Z") ? "Z" : ""), p: m.p, rt: m.rt || null, tmdb: d.tmdb || null, date: d.date || null, poster: d.poster || null,
          yt: d.yt || null, vote: d.vote ?? null, votes: d.votes ?? null, runtime: d.runtime || null, cast: d.cast || [], dir: d.director || [] };
        if (!tid) console.log("NOT FOUND:", m.t, m.y);
      } catch (e) { console.log("ERROR:", m.t, e.message); if (/401/.test(e.message)) process.exit(1); out[i] = { id, t: m.t, y: m.y, g: m.g, p: m.p, rt: m.rt || null, cast: [], dir: [] }; }
    }
  }));
  const json = '{"genres":' + JSON.stringify({ Z: "French", ...src.genres }) + ',\n"movies":[\n' + out.map(o => JSON.stringify(o)).join(",\n") + "\n]}\n";
  fs.writeFileSync(path.join(root, "data/movies.json"), json);
  console.log("movies:", out.length, "posters:", out.filter(o => o.poster).length, "trailers:", out.filter(o => o.yt).length, "size:", Math.round(json.length / 1024) + " KB");
})();
