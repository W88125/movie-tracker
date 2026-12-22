// Builds data/series.json (TV series with their seasons and episode counts) from TMDB.
//   node scripts/build-series.js            (the most-voted series, plus French ones)
//   node scripts/build-series.js 400 80     (how many series in all, and how many of them French)
// Needs the TMDB API key in .tmdb-key (never committed). Answers are cached in scripts/.cache;
// series still running are asked again after a week, so new episodes show up.
// Only aired episodes are counted. Specials (season 0) are left out. No news, reality, talk
// shows, soaps, documentaries or kids' shows.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const KEY = fs.readFileSync(path.join(root, ".tmdb-key"), "ascii").trim();
const cacheDir = path.join(__dirname, ".cache");
fs.mkdirSync(cacheDir, { recursive: true });
const TOTAL = +(process.argv[2] || 320), FRENCH = +(process.argv[3] || 60);
const extraFile = path.join(root, "data/series-extra.json");   // optional: [tmdb ids] always included
const EXTRA = fs.existsSync(extraFile) ? JSON.parse(fs.readFileSync(extraFile, "utf8")) : [];
const NOT = "10763,10764,10767,10766,99,10762";

// TMDB TV genre ids -> our letters (same letters as the movies)
const GEN = { 10759: "AV", 16: "N", 35: "C", 80: "K", 18: "D", 10751: "L", 9648: "M", 10765: "SF", 10768: "W", 37: "A" };
const slug = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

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

async function discover(q, want, ids) {
  for (let page = 1; ids.size < want && page <= 30; page++) {
    const d = await api("/discover/tv", { language: "en-US", sort_by: "vote_count.desc", without_genres: NOT, page, ...q });
    for (const r of d.results) if (ids.size < want) ids.add(r.id);
    if (page >= d.total_pages) break;
  }
}

const blurb = s => {
  const parts = (s || "").replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+["”»]?|$)\s*/g) || [];
  let out = "";
  for (const p of parts) { if (out.length >= 50) break; out += p; }
  out = out.trim();
  return out.length > 150 ? out.slice(0, 147).replace(/[\s,;:]+\S*$/, "") + "…" : out;
};

async function details(id) {
  const f = path.join(cacheDir, "tv-" + id + ".json");
  if (fs.existsSync(f)) {
    const c = JSON.parse(fs.readFileSync(f, "utf8"));
    const old = Date.now() - fs.statSync(f).mtimeMs > 7 * 864e5;
    if (!(old && c.running)) return c;
  }
  const d = await api("/tv/" + id, { language: "en-US", append_to_response: "videos,aggregate_credits" });
  const vids = (d.videos?.results || []).filter(v => v.site === "YouTube");
  const tr = vids.find(v => v.type === "Trailer" && v.official) || vids.find(v => v.type === "Trailer") || vids.find(v => v.type === "Teaser");
  // aired episodes per season: seasons after the last aired episode are left out, and that season is cut at it
  const last = d.last_episode_to_air;
  const se = (d.seasons || []).filter(s => s.season_number > 0 && s.episode_count > 0)
    .map(s => [s.season_number, last && s.season_number === last.season_number ? last.episode_number : s.episode_count])
    .filter(([n]) => !last || n <= last.season_number);
  const genres = [...new Set((d.genres || []).flatMap(g => [...(GEN[g.id] || "")]))].slice(0, 3).join("");
  const keep = {
    tmdb: d.id, lang: d.original_language, title: d.original_language === "fr" ? d.original_name : d.name,
    first: d.first_air_date, lastAir: d.last_air_date, status: d.status, running: d.in_production || d.status === "Returning Series",
    poster: d.poster_path, yt: tr?.key || null, vote: d.vote_count >= 20 ? Math.round(d.vote_average * 10) / 10 : null, votes: d.vote_count,
    overview: blurb(d.overview), g: genres, se,
    run: d.episode_run_time?.[0] || last?.runtime || null,
    net: d.networks?.[0]?.name || null,
    creators: (d.created_by || []).map(c => c.name).slice(0, 3),
    cast: (d.aggregate_credits?.cast || []).sort((a, b) => b.total_episode_count - a.total_episode_count).slice(0, 8).map(c => c.name),
    next: d.next_episode_to_air ? { s: d.next_episode_to_air.season_number, e: d.next_episode_to_air.episode_number, d: d.next_episode_to_air.air_date } : null
  };
  fs.writeFileSync(f, JSON.stringify(keep));
  return keep;
}

(async () => {
  const ids = new Set(EXTRA);
  await discover({ with_original_language: "fr", "vote_count.gte": 30 }, EXTRA.length + FRENCH, ids);
  await discover({ "vote_count.gte": 300 }, TOTAL, ids);
  const list = [...ids], out = [];
  const jobs = [...list];
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (jobs.length) {
      const id = jobs.shift();
      try { const d = await details(id); if (d.se.length && d.first) out.push(d); }
      catch (e) { console.log("ERROR:", id, e.message); if (/401/.test(e.message)) process.exit(1); }
    }
  }));
  out.sort((a, b) => b.votes - a.votes);
  const seen = new Set();
  const shows = out.map(d => {
    const y = +d.first.slice(0, 4);
    let id = "tv-" + slug(d.title) + "-" + y;
    if (seen.has(id)) id += "-" + d.tmdb;
    seen.add(id);
    return {
      id, kind: "tv", t: d.title, y, y2: d.running ? null : +(d.lastAir || d.first).slice(0, 4),
      g: (d.g || "D") + (d.lang === "fr" ? "Z" : ""), p: d.overview || "", rt: null, tmdb: d.tmdb, date: d.first, poster: d.poster, yt: d.yt,
      vote: d.vote, votes: d.votes ?? null, runtime: d.run, cast: d.cast, dir: d.creators, net: d.net, status: d.status, se: d.se, next: d.next
    };
  });
  const json = '{"series":[\n' + shows.map(o => JSON.stringify(o)).join(",\n") + "\n]}\n";
  fs.writeFileSync(path.join(root, "data/series.json"), json);
  const eps = shows.reduce((a, s) => a + s.se.reduce((b, [, n]) => b + n, 0), 0);
  console.log("series:", shows.length, "french:", shows.filter(s => s.g.includes("Z")).length, "episodes:", eps,
    "posters:", shows.filter(s => s.poster).length, "size:", Math.round(json.length / 1024) + " KB");
})();
