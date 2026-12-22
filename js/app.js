import { makeBackend } from "./backend.js";
import * as Inst from "./install.js";
import { LANG, setLang, tr, start as startFrench } from "./i18n.js";

// shown in feedback so we know which version a report is about
const APP_VERSION = "2026-12-22";
// the last few errors, attached to bug reports (only if the person leaves "include details" on)
const recentErrors = [];
const keepError = m => { recentErrors.push(String(m).slice(0, 200)); if (recentErrors.length > 5) recentErrors.shift(); };
addEventListener("error", e => keepError(e.message + (e.filename ? " @" + e.filename.split("/").pop() + ":" + e.lineno : "")));
addEventListener("unhandledrejection", e => keepError("promise: " + (e.reason?.message || e.reason)));

// language: French or English, per device (default: the phone's language). See js/i18n.js.
document.documentElement.lang = LANG;
startFrench();
const GENRES_FR = { Z: "Français", A: "Action", V: "Aventure", S: "Science-fiction", F: "Fantastique", C: "Comédie", N: "Animation", K: "Policier et casse",
  T: "Thriller", M: "Mystère", D: "Drame", R: "Romance", H: "Horreur", U: "Super-héros", W: "Guerre", X: "Arts martiaux", Y: "Comédie musicale", L: "Famille" };
document.getElementById("langBtn").textContent = LANG === "fr" ? "EN" : "FR";
document.getElementById("langBtn").onclick = () => setLang(LANG === "fr" ? "en" : "fr");

const C = window.MT_CONFIG || {};
let B;
try { B = makeBackend(C); } catch (e) { document.getElementById("view").innerHTML = `<p class="err">${e.message}</p>`; throw e; }

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const IMG = (p, w = "w342") => p ? `https://image.tmdb.org/t/p/${w}${p}` : "";
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const ERR = {
  bad_code: "That code or invite link isn't right (or it was replaced by a new one).", too_many: "Too many wrong codes. Try again in an hour.",
  bad_pin: "Wrong PIN.", pin_locked: "Too many wrong PINs. Wait 15 minutes.", pin_format: "The PIN is 4 digits.",
  name_required: "Type a name.", name_taken: "That name is already taken. Add an initial, like “Alex B.”", not_allowed: "That isn't allowed.",
  not_joined: "You were signed out. Sign in again.", last_group: "You can't leave your only group.",
  too_many_groups: "You've started 10 groups already.",
  bad_input: "Something in that didn't look right. Try again.", bad_kind: "Pick Bug, Idea or Other.",
  feedback_short: "Write a few words first.", feedback_limit: "That's 10 messages today, thank you! Send more tomorrow."
};
const msg = e => ERR[e?.message] || e?.message || String(e);
const fail = (e, before = "") => toast(esc(before + msg(e)));   // toasts render HTML: escape error text

let G = {}, MOVIES = [], SERIES = [], BY = new Map();
// Movies or Series, on Tonight, Swipe and Lists
let kind = localStorage.getItem("mt.kind") === "tv" ? "tv" : "movie";
let EP = new Map();           // "person|series" -> Map(season -> Set(episode numbers))
let S = null;                 // { me, people, groups, marks, log }
let MK = new Map();           // "person|movie" -> mark
// app shortcuts (long-press the icon) open ?view=tonight or ?view=swipe
let view = [new URLSearchParams(location.search).get("view"), localStorage.getItem("mt.view")].find(v => ["tonight", "swipe", "lists", "me"].includes(v)) || "tonight";
if (/[?&]view=/.test(location.search)) history.replaceState(null, "", location.pathname + location.search.replace(/([?&])view=[^&]*&?/, "$1").replace(/[?&]$/, "") + location.hash);
let gsel = JSON.parse(localStorage.getItem("mt.genres") || "[]");
let hist = [];                // swipe undo stack
let watchers = null;          // people chosen on Tonight (null = me + my Home group)
let notTonight = new Set();
let listSeg = "want", query = "", shown = 3, jitter = 0;
// invite links look like …/movie-tracker/#join=CODE
let invite = decodeURIComponent((location.hash.match(/join=([^&]+)/) || [])[1] || "") || null;
if (invite) history.replaceState(null, "", location.pathname + location.search);

/* ------------------------------ data helpers ------------------------------ */
const mark = (p, m) => MK.get(p + "|" + m);
const status = (p, m) => mark(p, m)?.s || null;
const person = id => S.people.find(p => p.id === id);
const others = () => S.people.filter(p => p.id !== S.me);
const homeGroup = () => S.groups?.find(g => g.home) || S.groups?.[0];
// me plus my Home group: the people Lists compares and Tonight picks for by default
const closeIds = () => [...new Set([S.me, ...(homeGroup()?.members || []).map(m => m.id)])].filter(id => person(id));
const close = () => closeIds().map(person);
const face = p => (p?.prefs?.emoji ? p.prefs.emoji + " " : "");
const label = p => p.id === S.me ? "Me" : p.name;
const inviteUrl = code => location.origin + location.pathname + "#join=" + encodeURIComponent(code);
function index() {
  MK = new Map(S.marks.map(x => [x.p + "|" + x.m, x]));
  EP = new Map();
  for (const x of S.eps || []) {
    const k = x.p + "|" + x.m;
    if (!EP.has(k)) EP.set(k, new Map());
    EP.get(k).set(+x.s, new Set(x.e.map(Number)));
  }
}

/* ---------- series and episodes ---------- */
const isTV = m => m?.kind === "tv";
const pool = () => kind === "tv" ? SERIES : MOVIES;
const word = (n, one, many) => n + " " + (n === 1 ? one : many);
const things = () => kind === "tv" ? "series" : "movies";
const yearOf = m => !isTV(m) ? String(m.y) : m.y2 ? (m.y2 === m.y ? String(m.y) : m.y + "–" + m.y2) : m.y + "–";
const totalEps = m => m.se.reduce((a, x) => a + x[1], 0);
const SE = (s, e) => "S" + s + " E" + e;
const epsOf = (p, id) => EP.get(p + "|" + id) || new Map();
function watchedCount(p, m) {
  let n = 0;
  const w = epsOf(p, m.id);
  for (const [s, max] of m.se) for (const e of w.get(s) || []) if (e <= max) n++;
  return n;
}
// the episode after the last one watched; S1 E1 if none. Past the end, the first one skipped.
// null only when every aired episode is watched.
function nextEp(p, m) {
  const w = epsOf(p, m.id);
  let li = -1, le = 0;
  m.se.forEach(([s, max], i) => { for (const e of w.get(s) || []) if (e <= max && (i > li || (i === li && e > le))) { li = i; le = e; } });
  if (li < 0) return [m.se[0][0], 1];
  if (le < m.se[li][1]) return [m.se[li][0], le + 1];
  if (m.se[li + 1]) return [m.se[li + 1][0], 1];
  for (const [s, max] of m.se) { const got = w.get(s); for (let e = 1; e <= max; e++) if (!got?.has(e)) return [s, e]; }
  return null;
}
// series I touched lately come first in "Continue watching"
const recentTV = () => JSON.parse(localStorage.getItem("mt.recentTV") || "[]");
const touchTV = id => localStorage.setItem("mt.recentTV", JSON.stringify([id, ...recentTV().filter(x => x !== id)].slice(0, 50)));
const epChain = new Map();    // one save at a time per series, in order
function saveEps(m, seasons) {
  const k = S.me + "|" + m.id, map = new Map(epsOf(S.me, m.id));
  for (const [sn, list] of Object.entries(seasons)) list.length ? map.set(+sn, new Set(list)) : map.delete(+sn);
  EP.set(k, map);
  touchTV(m.id);
  // watching any episode counts as having seen the series
  if (watchedCount(S.me, m) && status(S.me, m.id) !== "seen") save(m.id, { s: "seen" });
  const p = (epChain.get(m.id) || Promise.resolve())
    .then(() => B.setEps(m.id, seasons))
    .catch(async e => { fail(e, "Not saved: "); await refresh(); });
  epChain.set(m.id, p);
}
const fullSeason = n => Array.from({ length: n }, (_, i) => i + 1);
function markNext(m) {
  const nx = nextEp(S.me, m); if (!nx) return null;
  const [sn, e] = nx;
  saveEps(m, { [sn]: [...(epsOf(S.me, m.id).get(sn) || []), e] });
  return nx;
}
function kindSwitch() {
  return `<div class="seg kind" id="kind" aria-label="Movies or series">
    <button data-k="movie" aria-pressed="${kind === "movie"}">🎬 Movies</button><button data-k="tv" aria-pressed="${kind === "tv"}">📺 Series</button></div>`;
}
function bindKind() {
  $("kind").onclick = e => {
    const b = e.target.closest("button"); if (!b || b.dataset.k === kind) return;
    kind = b.dataset.k; localStorage.setItem("mt.kind", kind); shown = 3; hist = []; render(); scrollTo(0, 0);
  };
}
function localMark(m, o) {
  const k = S.me + "|" + m;
  let x = MK.get(k);
  if (o.clear) { S.marks = S.marks.filter(y => y !== x); MK.delete(k); return; }
  if (!x) { x = { p: S.me, m, s: null, r: null, w: false, n: null }; S.marks.push(x); MK.set(k, x); }
  const keep = o.keep !== false;
  if ("s" in o && (o.s !== null || !keep)) x.s = o.s;
  if ("r" in o && (o.r !== null || !keep)) x.r = o.r;
  if ("w" in o && o.w !== null) x.w = o.w;
  if ("n" in o && o.n !== null) x.n = o.n || null;
}
async function save(m, o) {
  localMark(m, o);
  try { await B.mark(m, o); }
  catch (e) { fail(e, "Not saved: "); await refresh(); }
}
async function refresh() {
  try { S = await B.state(); } catch (e) { fail(e); return; }
  if (S) index();
  render();
  if (S && invite) { const c = invite; invite = null; inviteSheet(c); }
}

// signed in and opened an invite link: offer to join that group too
async function inviteSheet(code) {
  let info;
  try { info = await B.names(code); } catch (e) { return fail(e); }
  if (info.people.some(p => p.id === S.me)) return toast(`You're already in ${esc(info.group)}`);
  $("sheetBody").innerHTML = `<button class="close" id="x" aria-label="Close">✕</button>
    <h2>Join ${esc(info.group)}?</h2>
    <p style="margin:0">You'll see each other's seen movies, ratings and watchlists, and can pick movies together on Tonight.
      People in your other groups won't see them.</p>
    <p class="small" style="margin:0">Members: ${esc(info.people.map(p => p.name).join(", ") || "nobody yet")}</p>
    <div class="row"><button class="primary" id="ok">Join</button><button class="ghost" id="no">Not now</button></div>`;
  const d = $("sheet"); if (!d.open) d.showModal();
  $("x").onclick = $("no").onclick = () => d.close();
  $("ok").onclick = async () => {
    try { const r = await B.joinGroup(code); d.close(); toast(`Welcome to ${esc(r.name)}`); await refresh(); }
    catch (e) { fail(e); }
  };
}

/* ------------------------------ rendering ------------------------------ */
function render() {
  installBar();
  $("mode").textContent = B.kind === "demo" ? " Demo mode: data stays in this browser." : "";
  if (!S) { $("tabs").hidden = true; $("who").textContent = ""; $("who").hidden = true; return renderSignIn(); }
  $("who").hidden = false;
  $("tabs").hidden = false;
  $("who").textContent = face(person(S.me)) + (person(S.me)?.name || "");
  for (const b of $("tabs").querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.v === view);
  ({ tonight: renderTonight, swipe: renderSwipe, lists: renderLists, me: renderMe }[view] || renderTonight)();
}

/* ---------- sign in ---------- */
let signin = { step: "code", code: sessionStorage.getItem("mt.code") || "", group: "", people: [], person: null, name: "" };
async function openCode(code, errEl) {
  try {
    const r = await B.names(code);
    Object.assign(signin, { code, group: r.group, people: r.people, step: "who" });
    sessionStorage.setItem("mt.code", code); render();
  } catch (err) { if (errEl) errEl.textContent = msg(err); else { signin.step = "code"; render(); fail(err); } }
}
function renderSignIn() {
  const v = $("view");
  if (signin.step === "code" && invite) { const c = invite; invite = null; v.innerHTML = `<p class="small">Opening the invite…</p>`; return openCode(c); }
  if (signin.step === "code") {
    v.innerHTML = `<form class="panel" id="f">
      <h2>Welcome</h2>
      <p class="small" style="margin:0">Type your household code, or open the invite link someone sent you.${B.kind === "demo" ? " In demo mode the code is <b>demo</b>." : ""}</p>
      <label>Household or group code<input id="code" autocomplete="off" autocapitalize="off" value="${esc(signin.code)}" required></label>
      <p class="err" id="e"></p>
      <button class="primary">Continue</button></form>`;
    $("f").onsubmit = e => {
      e.preventDefault(); $("e").textContent = "";
      let c = $("code").value.trim();
      const m = c.match(/join=([^&\s]+)/); if (m) c = decodeURIComponent(m[1]);   // a pasted invite link works too
      openCode(c, $("e"));
    };
    return;
  }
  if (signin.step === "who") {
    v.innerHTML = `<div class="panel"><h2>${esc(signin.group || "Welcome")}</h2>
      ${signin.people.length ? `<p class="small" style="margin:0">Who are you?</p>
      <div class="names">${signin.people.map(p => `<button data-id="${p.id}">${esc((p.emoji ? p.emoji + " " : "") + p.name)}</button>`).join("")}</div>` :
      `<p class="small" style="margin:0">You're the first one here.</p>`}
      <form id="nf" class="row"><input id="nn" placeholder="Your name" maxlength="40" style="flex:1" aria-label="Your name"><button class="ghost">I'm new</button></form>
      <button class="ghost" id="back">Back</button></div>`;
    v.querySelectorAll(".names button").forEach(b => b.onclick = () => { signin.person = signin.people.find(p => p.id === b.dataset.id); signin.name = ""; signin.step = "pin"; render(); });
    $("nf").onsubmit = e => { e.preventDefault(); const n = $("nn").value.trim(); if (!n) return; signin.person = null; signin.name = n; signin.step = "pin"; render(); };
    $("back").onclick = () => { signin.step = "code"; render(); };
    return;
  }
  const first = !signin.person || !signin.person.has_pin;
  v.innerHTML = `<form class="panel" id="f"><h2>${esc(signin.person?.name || signin.name)}</h2>
    <label>${first ? "Choose a 4-digit PIN. You'll use it on each new phone or computer." : "Your PIN"}
      <input id="pin" class="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required></label>
    <p class="err" id="e"></p>
    <div class="row"><button class="primary">Sign in</button><button type="button" class="ghost" id="back">Back</button></div></form>`;
  $("pin").focus();
  $("back").onclick = () => { signin.step = "who"; render(); };
  $("f").onsubmit = async e => {
    e.preventDefault(); $("e").textContent = "";
    try { await B.join(signin.code, signin.person?.id, signin.name, $("pin").value); sessionStorage.removeItem("mt.code"); signin.step = "code"; await refresh(); }
    catch (err) { $("e").textContent = msg(err); }
  };
}

/* ---------- shared bits ---------- */
const genreTags = m => [...m.g].map(c => `<span class="tag">${esc(G[c])}</span>`).join("");
const scores = m => isTV(m)
  ? [m.vote ? `TMDB ${m.vote}/10${nVotes(m)}` : "", word(m.se.length, "season", "seasons"), word(totalEps(m), "episode", "episodes"),
     m.status === "Canceled" ? "cancelled" : m.y2 ? "ended" : "ongoing"].filter(Boolean).join(" · ")
  : [m.rt ? `RT ${m.rt}%` : "", m.vote ? `TMDB ${m.vote}/10${nVotes(m)}` : "", m.runtime ? `${Math.floor(m.runtime / 60)}h${String(m.runtime % 60).padStart(2, "0")}` : ""].filter(Boolean).join(" · ");
const trailer = m => m.yt ? "https://www.youtube.com/watch?v=" + m.yt : "https://www.youtube.com/results?search_query=" + encodeURIComponent(`${m.ten || m.t} ${m.y}${isTV(m) ? " series" : ""} official trailer`);
// how many people rated it on TMDB: " (12k)"
const nVotes = m => !m.votes ? "" : m.votes >= 1000 ? ` (${m.votes >= 9500 ? Math.round(m.votes / 1000) : (m.votes / 1000).toFixed(1).replace(".0", "")}k)` : ` (${m.votes})`;
// chosen genre chips combine: French + Action = French action films
const inGenres = m => gsel.every(c => m.g.includes(c));

// order and filter by TMDB rating and number of votes, on Swipe and Lists (remembered per device)
let sortBy = localStorage.getItem("mt.sort") || "votes";
let fRate = +(localStorage.getItem("mt.minrate") || 0), fVotes = +(localStorage.getItem("mt.minvotes") || 0);
const passes = m => (!fRate || (m.vote ?? 0) >= fRate) && (!fVotes || (m.votes ?? 0) >= fVotes);
const inFilter = m => inGenres(m) && passes(m);
const dateOf = m => m.date || String(m.y);
const SORTS = {
  votes: (a, b) => (b.votes || 0) - (a.votes || 0),
  rating: (a, b) => (b.vote || 0) - (a.vote || 0) || (b.votes || 0) - (a.votes || 0),
  new: (a, b) => dateOf(b).localeCompare(dateOf(a)),
  old: (a, b) => dateOf(a).localeCompare(dateOf(b))
};
const sorted = list => list.sort(SORTS[sortBy] || SORTS.votes);
const SORT_NAMES = { votes: "Popular", rating: "Top rated", new: "Newest", old: "Oldest" };
const opt = (v, cur, n) => `<option value="${v}"${String(v) === String(cur) ? " selected" : ""}>${n}</option>`;
// full: one labelled choice per line (the sheet Swipe opens); otherwise three small selects in a row (Lists)
function sortBar(full) {
  const sel = (id, label, cur, list) => { const h = `<select data-k="${id}" aria-label="${label}">${list.map(([v, n]) => opt(v, cur, n)).join("")}</select>`; return full ? `<label>${label}${h}</label>` : h; };
  return `<div class="sortbar${full ? " full" : ""}">
    ${sel("sortBy", "Order", sortBy, Object.entries(SORT_NAMES))}
    ${sel("fRate", "Minimum TMDB rating", fRate, [[0, "★ Any"], [6, "★ 6+"], [7, "★ 7+"], [7.5, "★ 7.5+"], [8, "★ 8+"]])}
    ${sel("fVotes", "Minimum number of TMDB votes", fVotes, [[0, "👥 Any"], [1000, "👥 1k+"], [5000, "👥 5k+"], [10000, "👥 10k+"]])}</div>`;
}
// Swipe's chip in the genre row: "⇅ Popular · ★ 7+ · 👥 1k+"
const sortChip = () => `<button id="sortChip" aria-pressed="${!!(fRate || fVotes || sortBy !== "votes")}" aria-label="Order and filters">⇅ ${SORT_NAMES[sortBy] || SORT_NAMES.votes}${fRate ? ` · ★ ${fRate}+` : ""}${fVotes ? ` · 👥 ${fVotes / 1000}k+` : ""}</button>`;
function openSortSheet() {
  $("sheetBody").innerHTML = `<button class="close" id="x" aria-label="Close">✕</button><h2>Order and filters</h2>
    ${sortBar(true)}
    <p class="small" style="margin:0">Ratings and vote counts come from TMDB. Fewer votes means a less-known film.</p>
    <button class="primary" id="sortDone">Done</button>`;
  const d = $("sheet"); if (!d.open) d.showModal();
  bindSortBar($("sheetBody").querySelector(".sortbar"));
  $("x").onclick = $("sortDone").onclick = () => d.close();
}
function bindSortBar(root) {
  root.onchange = e => {
    const k = e.target.dataset.k;
    if (k === "sortBy") localStorage.setItem("mt.sort", sortBy = e.target.value);
    if (k === "fRate") localStorage.setItem("mt.minrate", fRate = +e.target.value);
    if (k === "fVotes") localStorage.setItem("mt.minvotes", fVotes = +e.target.value);
    render();
  };
}
function genreChips(counter, lead = "") {
  return `<div class="scroll" id="genres" aria-label="Filter by genre">${lead}<button data-g="" aria-pressed="${!gsel.length}">All genres</button>${
    // only genres this catalog has (series have no Horror or Musical, for example)
    Object.entries(G).filter(([c]) => gsel.includes(c) || pool().some(m => m.g.includes(c))).sort(([a], [b]) => gsel.includes(b) - gsel.includes(a)).map(([c, n]) => `<button data-g="${c}" aria-pressed="${gsel.includes(c)}">${esc(n)}${counter ? ` <span class="small">${counter(c)}</span>` : ""}</button>`).join("")}</div>`;
}
function bindGenres() {
  $("genres").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "sortChip") return openSortSheet();
    const c = b.dataset.g;
    gsel = !c ? [] : gsel.includes(c) ? gsel.filter(x => x !== c) : [...gsel, c];
    localStorage.setItem("mt.genres", JSON.stringify(gsel)); shown = 3; render();
  };
}
function marksBadges(m) {
  return close().map(p => {
    const x = mark(p.id, m.id); if (!x) return "";
    const label = face(p) + (p.id === S.me ? "Me" : p.name);
    const n = isTV(m) ? watchedCount(p.id, m) : 0;
    const bits = [x.s === "seen" ? "✓" : x.s === "unseen" ? "✗" : x.s === "skip" ? "?" : x.s === "nope" ? "🚫" : "", n ? n + "/" + totalEps(m) : "", x.r ? x.r + "/10" : "", x.w ? "♥" : ""].filter(Boolean).join(" ");
    if (!bits) return "";
    return `<span class="mk ${x.s === "seen" ? "seen" : x.w ? "want" : x.s === "unseen" ? "unseen" : ""}">${esc(label)} ${bits}</span>`;
  }).join("");
}

/* ---------- swipe ---------- */
const queue = () => sorted(pool().filter(m => inFilter(m) && !status(S.me, m.id)));
function renderSwipe() {
  const all = pool().filter(inFilter), q = queue(), done = all.length - q.length;
  const left = c => pool().filter(m => m.g.includes(c) && inFilter(m) && !status(S.me, m.id)).length;
  $("view").innerHTML = `${kindSwitch()}${genreChips(left, sortChip())}
    <div class="meterrow"><div class="meter"><div style="width:${all.length ? done / all.length * 100 : 0}%"></div></div><span class="small">${done} of ${all.length} sorted</span></div>
    <div id="deck">${q.length ? (q[1] ? card(q[1], true) : "") + card(q[0]) :
      !all.length && (gsel.length || fRate || fVotes) ? `<div class="empty"><h2>Nothing matches</h2><p class="small">${gsel.length ? `No ${kind === "tv" ? "series" : "movie"} is ${esc(gsel.map(c => G[c]).join(" + "))}${fRate || fVotes ? " with this rating and vote filter" : ""}.` : "No title passes this rating and vote filter."}</p><button class="primary" id="clearFilters">Show everything</button></div>`
      : `<div class="empty"><h2>All sorted here!</h2><p class="small">Pick another genre, or open Tonight to find something nobody has seen.</p></div>`}</div>
    <div class="acts">
      <button class="b-no" data-a="unseen">← Not seen</button>
      <button class="b-undo" data-a="undo" ${hist.length ? "" : "disabled"} aria-label="Undo last swipe">↶</button>
      <button class="b-want" data-a="want" aria-pressed="${!!(q[0] && mark(S.me, q[0].id)?.w)}" ${q.length ? "" : "disabled"} aria-label="Add to my watchlist">♥ Want</button>
      <button class="b-yes" data-a="seen">Seen →</button>
    </div>
    <div class="acts acts-more">
      <button class="ghost" data-a="skip">🤔 Not sure</button>
      <button class="ghost" data-a="nope">🚫 Not interested</button>
    </div>
    <p class="small keyhint" style="margin:0">Keys: → seen, ← not seen, ↓ not sure, ↑ not interested, W want, Backspace undo.</p>`;
  bindGenres(); bindKind();
  if ($("clearFilters")) $("clearFilters").onclick = () => {
    gsel = []; fRate = fVotes = 0;
    localStorage.setItem("mt.genres", "[]"); localStorage.setItem("mt.minrate", "0"); localStorage.setItem("mt.minvotes", "0");
    render();
  };
  if (!q.length) document.querySelectorAll(".acts button:not(.b-undo)").forEach(b => b.disabled = true);
  document.querySelectorAll(".acts").forEach(r => r.onclick = e => { const b = e.target.closest("button"); if (b) act(b.dataset.a); });
  // long titles or summaries, or a short screen: give things up until the card fits its frame
  // (summary to 2 lines, then 1, then the cast, then the genre tags)
  for (const c of document.querySelectorAll(".card")) {
    const p = c.querySelector("p"), g = c.querySelector(".gen"), cast = c.querySelector(".cast");
    const steps = [() => p.style.webkitLineClamp = 2, () => p.style.webkitLineClamp = 1, () => cast && (cast.hidden = true), () => g.style.display = "none"];
    for (const step of steps) { if (g.offsetTop >= 0) break; step(); }
  }
  const top = document.querySelector(".card:not(.under)");
  if (top) bindDrag(top);
}
function card(m, under) {
  return `<div class="card${under ? " under" : ""}" data-id="${m.id}">
    ${m.poster ? `<img class="poster" src="${IMG(m.poster)}" alt="" draggable="false" ${under ? 'loading="lazy"' : ""}>` : ""}
    <div class="gen">${genreTags(m)}</div>
    <div class="stamp s">Seen</div><div class="stamp n">Not seen</div><div class="stamp x">Not interested</div>
    <h2 class="${m.t.length > 34 ? "xlong" : m.t.length > 20 ? "long" : ""}">${esc(m.t)} <span class="y">${yearOf(m)}</span></h2><p>${esc(m.p)}</p>
    <div class="facts">${esc(scores(m))}</div>
    ${m.cast.length ? `<div class="cast">${esc(m.cast.slice(0, 3).join(", "))}</div>` : ""}
    <a class="trailer" href="${trailer(m)}" target="_blank" rel="noopener">▶ Trailer</a></div>`;
}
function act(a) {
  if (a === "undo") return undo();
  const m = queue()[0]; if (!m) return;
  const prev = mark(S.me, m.id);
  if (a === "want") {
    const w = !prev?.w;
    save(m.id, { w });
    toast(w ? "Added to your watchlist" : "Removed from your watchlist");
    return renderSwipe();
  }
  hist.push({ m: m.id, prev: prev ? { ...prev } : null });
  if (hist.length > 50) hist.shift();
  save(m.id, { s: a, ...(a === "seen" || a === "nope" ? { w: false } : {}) });
  if (a === "seen") offerRating(m);
  if (a === "nope") toast(tr(`Won't suggest <b>${esc(m.t)}</b> when you're watching`));
  renderSwipe();
}
function undo() {
  const h = hist.pop(); if (!h) return;
  $("toast").hidden = true;
  if (!h.prev) save(h.m, { clear: true });
  else save(h.m, { s: h.prev.s, r: h.prev.r, w: !!h.prev.w, keep: false });
  renderSwipe();
}
function offerRating(m) {
  toast(`<span class="tmsg">Seen <b>${esc(m.t)}</b></span><button data-rate="${m.id}">${isTV(m) ? "Rate and track episodes" : "Rate it"}</button>`, true);
}
function bindDrag(el) {
  // right: seen, left: not seen, up: not interested
  let x0 = null, y0 = 0, dx = 0, dy = 0;
  const s = el.querySelector(".stamp.s"), n = el.querySelector(".stamp.n"), x = el.querySelector(".stamp.x");
  const up = () => -dy > 110 && -dy > Math.abs(dx) * 1.3;
  el.addEventListener("pointerdown", e => { if (e.target.closest("a")) return; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; el.classList.add("drag"); el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", e => {
    if (x0 === null) return; dx = e.clientX - x0; dy = Math.min(0, e.clientY - y0);
    el.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
    const vert = -dy > Math.abs(dx) * 1.3;
    s.style.opacity = vert ? 0 : Math.max(0, Math.min(1, dx / 90)); n.style.opacity = vert ? 0 : Math.max(0, Math.min(1, -dx / 90));
    x.style.opacity = vert ? Math.max(0, Math.min(1, -dy / 110)) : 0;
  });
  const end = () => {
    if (x0 === null) return; x0 = null; el.classList.remove("drag");
    if (up()) act("nope");
    else if (Math.abs(dx) > 90) act(dx > 0 ? "seen" : "unseen");
    else { el.style.transform = ""; s.style.opacity = n.style.opacity = x.style.opacity = 0; }
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}

/* ---------- tonight ---------- */
function picks() {
  const who = (watchers || closeIds()).map(person).filter(Boolean);
  const minRt = Math.max(0, ...who.map(p => p.min_rt ?? 50));
  const minVote = Math.max(0, ...who.map(p => +(p.min_vote ?? 5)));
  const avoid = new Set(who.flatMap(p => p.avoid || []).map(a => a.toLowerCase()));
  const maxRun = Math.min(Infinity, ...who.map(p => p.prefs?.max_runtime || Infinity));
  const loveBy = {}, dislikeBy = {}, fav = new Map();   // genre -> [people], name -> person
  for (const p of who) {
    for (const c of p.prefs?.love || []) (loveBy[c] ||= []).push(p);
    for (const c of p.prefs?.dislike || []) (dislikeBy[c] ||= []).push(p);
    for (const f of p.prefs?.fav || []) fav.set(f.toLowerCase(), p);
  }
  const eraBonus = age => {
    const b = who.map(p => ({ recent: age <= 1 ? 1 : age <= 4 ? .6 : age <= 10 ? 0 : -.6, any: 0, classic: age >= 20 ? .8 : age >= 10 ? .3 : -.2 }[p.prefs?.era || "recent"]));
    return b.reduce((a, x) => a + x, 0) / (b.length || 1);
  };
  // genre taste from ratings: 8+ pulls a genre up, 5- pushes it down
  const taste = {}, loved = [];
  for (const p of who) for (const x of S.marks) {
    if (x.p !== p.id || !x.r) continue;
    const m = BY.get(x.m); if (!m) continue;
    for (const c of m.g) taste[c] = (taste[c] || 0) + (x.r - 6.5) / 3.5;
    if (x.r >= 8) loved.push({ m, r: x.r, p });
  }
  loved.sort((a, b) => b.r - a.r);
  const out = [], hidden = { avoid: 0, score: 0, long: 0, nope: 0 };
  for (const m of pool()) {
    if (!inGenres(m) || notTonight.has(m.id)) continue;
    if (m.date && m.date > today()) continue;
    if (who.some(p => status(p.id, m.id) === "seen")) continue;
    if (who.some(p => status(p.id, m.id) === "nope")) { hidden.nope++; continue; }
    if (m.cast.some(c => avoid.has(c.toLowerCase()))) { hidden.avoid++; continue; }
    if ((m.rt != null && m.rt < minRt) || (m.vote != null && m.vote < minVote)) { hidden.score++; continue; }
    if (!isTV(m) && m.runtime && m.runtime > maxRun) { hidden.long++; continue; }
    const why = [];
    let sc = (m.vote ?? 6.3) + (m.rt != null ? (m.rt - 70) / 30 : 0);
    const wanted = who.filter(p => mark(p.id, m.id)?.w);
    if (wanted.length) { sc += 1.5 * wanted.length; why.push(`On ${wanted.map(p => p.id === S.me ? "your" : esc(p.name) + "'s").join(" and ")} watchlist`); }
    const tg = [...m.g].reduce((a, c) => a + (taste[c] || 0), 0);
    sc += Math.max(-2, Math.min(2.5, tg * .5));
    const like = loved.find(l => l.m.id !== m.id && [...l.m.g].some(c => m.g.includes(c)));
    if (like && tg > 0) why.push(`${like.p.id === S.me ? "You" : esc(like.p.name)} rated ${esc(like.m.t)} ${like.r}/10`);
    // taste profiles: loved / disliked genres, favourite actors and directors
    const lovers = [...new Set([...m.g].flatMap(c => loveBy[c] || []))];
    const haters = [...new Set([...m.g].flatMap(c => dislikeBy[c] || []))];
    sc += Math.min(1.8, .6 * [...m.g].reduce((a, c) => a + (loveBy[c]?.length || 0), 0));
    sc -= 1.2 * [...m.g].reduce((a, c) => a + (dislikeBy[c]?.length || 0), 0);
    if (lovers.length) why.push(lovers.map(p => {
      const c = [...m.g].find(c => (p.prefs?.love || []).includes(c));
      return p.id === S.me ? `You love ${esc(G[c])}` : `${esc(p.name)} loves ${esc(G[c])}`;
    }).join(" · "));
    if (haters.length) why.push(`Heads-up: ${haters.map(p => p.id === S.me ? "you" : esc(p.name)).join(" and ")} usually skip ${esc([...m.g].filter(c => dislikeBy[c]).map(c => G[c]).join(", "))}`);
    const star = m.cast.find(c => fav.has(c.toLowerCase())), director = m.dir.find(c => fav.has(c.toLowerCase()));
    if (star) { sc += 1.2; why.push(`With ${esc(star)}`); }
    if (director) { sc += 1.2; why.push(`${isTV(m) ? "Created" : "Directed"} by ${esc(director)}`); }
    const age = new Date().getFullYear() - m.y;
    sc += eraBonus(age);
    if (age <= 1) why.push("New this year");
    if (m.vote >= 7.5 || m.rt >= 90) why.push("Very well rated");
    const notSeenBy = who.filter(p => status(p.id, m.id) === "unseen").length;   // "not interested" never gets here
    if (notSeenBy === who.length && who.length > 1) why.push("Nobody here has seen it");
    if (jitter) sc += (Math.sin(jitter * 997 + m.id.length * 31 + m.y) + 1) * 1.2;
    out.push({ m, sc, why });
  }
  out.sort((a, b) => b.sc - a.sc);
  return { out, hidden, who, minRt, minVote, maxRun };
}
function renderTonight() {
  const { out, hidden, who, minRt, minVote, maxRun } = picks();
  const ids = who.map(p => p.id);
  // Home people first, then everyone else I share a group with
  const order = [...close(), ...S.people.filter(p => !closeIds().includes(p.id))];
  $("view").innerHTML = `${continuePanel()}<div class="panel" style="gap:8px">
      <h2>What should we watch?</h2>
      ${kindSwitch()}
      <div class="row" id="watchers"><span class="small">Watching:</span>${order.map(p =>
        `<button data-p="${p.id}" aria-pressed="${ids.includes(p.id)}">${esc(face(p) + label(p))}</button>`).join("")}</div>
      ${genreChips()}
      <p class="small" style="margin:0">Only ${kind === "tv" ? "series" : "films"} nobody watching has seen, with ${kind === "tv" ? "" : `RT ${minRt}%+ and `}TMDB ${minVote}+ (${(minVote / 2).toFixed(1).replace(".0", "")}/5) when known${maxRun < Infinity && kind !== "tv" ? `, up to ${Math.floor(maxRun / 60)}h${String(maxRun % 60).padStart(2, "0")}` : ""}.
      ${hidden.nope ? ` ${hidden.nope} hidden: someone isn't interested.` : ""}${hidden.avoid ? ` ${hidden.avoid} hidden for actors someone avoids.` : ""}${hidden.long ? ` ${hidden.long} too long.` : ""}</p>
    </div>
    <div id="picks" style="display:flex;flex-direction:column;gap:10px">${out.slice(0, shown).map((x, i) => bigCard(x, i)).join("") ||
      `<div class="panel"><p style="margin:0">Nothing left with these filters. Try all genres, or swipe more ${things()}.</p></div>`}</div>
    <div class="row">${out.length > shown ? `<button id="more">More ideas</button>` : ""}<button id="shuffle" class="ghost">Shuffle</button>
      ${notTonight.size ? `<button id="reset" class="ghost">Bring back ${notTonight.size} skipped</button>` : ""}</div>`;
  bindGenres(); bindKind(); bindContinue();
  $("watchers").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const set = new Set(ids); set.has(b.dataset.p) ? set.delete(b.dataset.p) : set.add(b.dataset.p);
    watchers = set.size ? [...set] : null; shown = 3; renderTonight();
  };
  $("more") && ($("more").onclick = () => { shown += 5; renderTonight(); });
  $("shuffle").onclick = () => { jitter = Math.random() * 1000 + 1; shown = 3; renderTonight(); };
  $("reset") && ($("reset").onclick = () => { notTonight.clear(); renderTonight(); });
  $("picks").onclick = e => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const id = b.dataset.id, m = BY.get(id);
    if (b.dataset.a === "open") openSheet(id);
    if (b.dataset.a === "skip") { notTonight.add(id); renderTonight(); }
    if (b.dataset.a === "seen") { save(id, { s: "seen", w: false }); toast(`Marked ${esc(m.t)} as seen by you`); renderTonight(); }
    if (b.dataset.a === "watched") watchedSheet(id, ids);
  };
}
// series I'm in the middle of, with a button for the next episode
function continuePanel() {
  const order = recentTV();
  const list = SERIES.map(m => ({ m, n: watchedCount(S.me, m), nx: nextEp(S.me, m) })).filter(x => x.n && x.nx)
    .sort((a, b) => ((order.indexOf(a.m.id) + 1) || 999) - ((order.indexOf(b.m.id) + 1) || 999));
  if (!list.length) return "";
  return `<div class="panel cont"><h3>Continue watching</h3><ul class="items">${list.slice(0, 4).map(({ m, n, nx }) => `<li>
    <button data-id="${m.id}"><img class="thumb" src="${IMG(m.poster, "w92")}" alt="" loading="lazy">
      <span><b>${esc(m.t)}</b><span class="small">Next: ${SE(...nx)} · ${n}/${totalEps(m)} watched</span></span></button>
    <button class="primary epnext" data-next="${m.id}" aria-label="Mark ${SE(...nx)} of ${esc(m.t)} as watched">✓ ${SE(...nx)}</button></li>`).join("")}</ul>
    ${list.length > 4 ? `<p class="small" style="margin:0">${list.length - 4} more under Lists → Series → Watching.</p>` : ""}</div>`;
}
function bindContinue() {
  document.querySelectorAll(".cont [data-id]").forEach(b => b.onclick = () => openSheet(b.dataset.id));
  document.querySelectorAll(".cont [data-next]").forEach(b => b.onclick = () => {
    const m = BY.get(b.dataset.next), nx = markNext(m);
    if (nx) toast(`${esc(m.t)}: ${SE(...nx)} watched`);
    render();
  });
}
function bigCard({ m, why }, i) {
  return `<article class="big">
    <button data-a="open" data-id="${m.id}" style="padding:0;border-radius:12px;background:none" aria-label="Details for ${esc(m.t)}"><img src="${IMG(m.poster)}" alt="" loading="lazy"></button>
    <div class="body">
      <span class="rank">#${i + 1}</span>
      <h3>${esc(m.t)} <span class="y">${yearOf(m)}</span></h3>
      <div class="small">${esc([...m.g].map(c => G[c]).join(" · "))}</div>
      <div style="font-size:15px">${esc(m.p)}</div>
      <div class="facts">${esc(scores(m))}</div>
      ${why.length ? `<ul class="why">${why.slice(0, 4).map(w => `<li>${w}</li>`).join("")}</ul>` : ""}
    </div>
      <div class="row acts2">
        <a class="trailer" href="${trailer(m)}" target="_blank" rel="noopener">▶ Trailer</a>
        ${isTV(m) ? `<button class="primary" data-a="open" data-id="${m.id}">📺 Track episodes</button>` : `<button class="primary" data-a="watched" data-id="${m.id}">We watched it</button>`}
        <button data-a="seen" data-id="${m.id}">I've seen it</button>
        <button class="ghost" data-a="skip" data-id="${m.id}">Not tonight</button>
      </div></article>`;
}

/* ---------- lists ---------- */
function segments() {
  const seg = kind === "tv" ? [["watching", "Watching"], ["want", "Watchlist"], ["done", "Finished"], ["none", "Nobody has seen"], ["me", "I've seen"]]
    : [["want", "Watchlist"], ["none", "Nobody has seen"], ["me", "I've seen"]];
  for (const p of close().filter(p => p.id !== S.me)) seg.push(["p:" + p.id, `${p.name} has seen`]);
  if (closeIds().length > 1) seg.push(["all", "Seen by all"]);
  seg.push(["rated", "Ratings"]);
  if (kind !== "tv") seg.push(["log", "Movie nights"]);
  return seg;
}
function listFor(seg) {
  const ppl = closeIds();
  const seenBy = m => ppl.filter(p => status(p, m.id) === "seen");
  const f = {
    want: m => ppl.some(p => mark(p, m.id)?.w),
    none: m => !seenBy(m).length && ppl.some(p => ["unseen", "nope"].includes(status(p, m.id))),
    me: m => status(S.me, m.id) === "seen",
    all: m => seenBy(m).length === ppl.length,
    rated: m => ppl.some(p => mark(p, m.id)?.r),
    watching: m => watchedCount(S.me, m) > 0 && !!nextEp(S.me, m),
    done: m => watchedCount(S.me, m) > 0 && !nextEp(S.me, m)
  }[seg] || (seg.startsWith("p:") ? (m => status(seg.slice(2), m.id) === "seen") : () => true);
  let list = pool().filter(m => f(m) && passes(m));
  // Watching keeps the last-watched order, Ratings the best-rated order
  if (seg !== "watching" && seg !== "rated") sorted(list);
  if (seg === "watching") { const o = recentTV(); list.sort((a, b) => ((o.indexOf(a.id) + 1) || 999) - ((o.indexOf(b.id) + 1) || 999)); }
  if (seg === "rated") list.sort((a, b) => Math.max(...ppl.map(p => mark(p, b.id)?.r || 0)) - Math.max(...ppl.map(p => mark(p, a.id)?.r || 0)));
  return list;
}
function renderLists() {
  const segs = segments();
  if (!segs.some(s => s[0] === listSeg)) listSeg = segs[0][0];
  const q = query.trim().toLowerCase();
  let body;
  if (q) {
    // search finds movies and series alike
    const hits = sorted([...MOVIES, ...SERIES].filter(m => passes(m) && (m.t + " " + (m.ten || "") + " " + m.y + " " + m.cast.join(" ") + " " + m.dir.join(" ")).toLowerCase().includes(q))).slice(0, 60);
    body = `<p class="small" style="margin:0">${hits.length} found in the catalog</p>` + rows(hits);
  } else if (listSeg === "log") {
    body = S.log.length ? `<ul class="items">${S.log.map(l => {
      const m = BY.get(l.m); if (!m) return "";
      return `<li><button data-id="${m.id}"><img class="thumb" src="${IMG(m.poster, "w92")}" alt="" loading="lazy">
        <span><b>${esc(m.t)}</b><span class="small">${esc(niceDate(l.d))} · ${esc(l.people.map(p => p === S.me ? "Me" : person(p)?.name || "?").join(", "))}</span></span>
        <span class="marks">${marksBadges(m)}</span></button></li>`;
    }).join("")}</ul>` : `<p class="small">No movie nights yet. Use “We watched it” on Tonight, or “Log a movie night” on a movie.</p>`;
  } else {
    const list = listFor(listSeg);
    body = `<p class="small" style="margin:0">${word(list.length, kind === "tv" ? "series" : "movie", things())}</p>` + (list.length ? rows(list) : "");
  }
  $("view").innerHTML = `${kindSwitch()}<input id="q" type="search" placeholder="Search titles, actors, directors" value="${esc(query)}" style="width:100%">
    <div class="scroll" id="segs">${segs.map(([k, n]) => `<button data-s="${k}" aria-pressed="${!q && k === listSeg}">${esc(n)}</button>`).join("")}</div>
    ${listSeg === "log" && !q ? "" : sortBar()}
    <div id="list" style="display:flex;flex-direction:column;gap:8px">${body}</div>`;
  bindKind(); const sb = $("view").querySelector(".sortbar"); if (sb) bindSortBar(sb);
  const qi = $("q");
  qi.oninput = () => { query = qi.value; const pos = qi.selectionStart; renderLists(); const n = $("q"); n.focus(); n.setSelectionRange(pos, pos); };
  $("segs").onclick = e => { const b = e.target.closest("button"); if (!b) return; listSeg = b.dataset.s; query = ""; renderLists(); };
  $("list").onclick = e => { const b = e.target.closest("button[data-id]"); if (b) openSheet(b.dataset.id); };
}
function rows(list) {
  return `<ul class="items">${list.map(m => `<li><button data-id="${m.id}">
    <img class="thumb" src="${IMG(m.poster, "w92")}" alt="" loading="lazy">
    <span><b>${esc(m.t)}</b><span class="small">${isTV(m) ? "📺 " : ""}${yearOf(m)} · ${esc([...m.g].filter(c => c !== "Z").map(c => G[c]).slice(0, 2).join(", "))}${isTV(m) && watchedCount(S.me, m) ? ` · ${nextEp(S.me, m) ? "next " + SE(...nextEp(S.me, m)) : "all watched"}` : ""}</span></span>
    <span class="marks">${marksBadges(m)}</span></button></li>`).join("")}</ul>`;
}

/* ---------- movie sheet ---------- */
let sheetNext = false;   // opened from "Rate it" while swiping: the bottom button says Next
let sheetId = null, openSeasons = new Set(), tapUpTo = false;
function openSheet(id) {
  const m = BY.get(id); if (!m) return;
  const keepScroll = sheetId === id && $("sheet").open ? $("sheet").scrollTop : 0;
  if (sheetId !== id || !$("sheet").open) { openSeasons = new Set(); const nx = isTV(m) && nextEp(S.me, m); if (nx) openSeasons.add(nx[0]); }
  sheetId = id;
  const x = mark(S.me, id) || {};
  const progress = p => { if (!isTV(m)) return ""; const n = watchedCount(p, m); if (!n) return ""; const nx = nextEp(p, m); return `, ${n}/${totalEps(m)} episodes${nx ? " (next " + SE(...nx) + ")" : ""}`; };
  const rest = others().filter(p => closeIds().includes(p.id) || mark(p.id, id)?.s || mark(p.id, id)?.r).map(p => { const y = mark(p.id, id); return `<li>${esc(face(p) + p.name)}: ${y?.s === "seen" ? "seen" : y?.s === "unseen" ? "not seen" : y?.s === "skip" ? "not sure" : y?.s === "nope" ? "not interested" : "not sorted yet"}${progress(p.id)}${y?.r ? `, ${y.r}/10` : ""}${y?.w ? ", wants to watch" : ""}${y?.n ? ` — “${esc(y.n)}”` : ""}</li>`; }).join("");
  const nights = S.log.filter(l => l.m === id);
  $("sheetBody").innerHTML = `
    <button class="close" id="x" aria-label="Close">✕</button>
    <div class="sheetTop"><img class="thumb" src="${IMG(m.poster)}" alt="">
      <div style="display:flex;flex-direction:column;gap:6px"><h2>${esc(m.t)}</h2>
        <div class="small">${isTV(m) ? "📺 " : ""}${yearOf(m)}${m.dir.length ? " · " + (isTV(m) ? "by " : "") + esc(m.dir.join(", ")) : ""}${isTV(m) && m.net ? " · " + esc(m.net) : ""}</div>
        <div class="gen row" style="gap:4px">${genreTags(m)}</div>
        <div class="facts">${esc(scores(m))}</div>
        <a class="trailer" href="${trailer(m)}" target="_blank" rel="noopener" style="align-self:flex-start">▶ Trailer</a></div></div>
    <p style="margin:0">${esc(m.p)}</p>
    ${m.cast.length ? `<p class="small" style="margin:0">With ${esc(m.cast.slice(0, 6).join(", "))}</p>` : ""}
    ${isTV(m) ? `<div id="epsBox">${epsBox(m)}</div>` : ""}
    <h3>Me</h3>
    <div class="seg" id="st">${[["seen", "Seen"], ["unseen", "Not seen"], ["skip", "Not sure"], ["nope", "Not interested"]].map(([k, n]) => `<button data-s="${k}" aria-pressed="${x.s === k}">${n}</button>`).join("")}</div>
    <div><div class="small">My rating</div><div class="rate" id="rate">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button data-r="${n}" aria-pressed="${x.r === n}">${n}</button>`).join("")}</div></div>
    <button class="b-want" id="want" aria-pressed="${!!x.w}">♥ ${x.w ? "On my watchlist" : "Add to my watchlist"}</button>
    <label>Note<textarea id="note" maxlength="300" rows="2" placeholder="Optional">${esc(x.n || "")}</textarea></label>
    ${rest ? `<h3>Others</h3><ul style="margin:0;padding-left:18px">${rest}</ul>` : ""}
    ${nights.length ? `<div class="small">Movie nights: ${nights.map(l => `<span class="night">${esc(niceDate(l.d))} with ${esc(l.people.filter(p => p !== S.me).map(p => person(p)?.name || "?").join(", ") || "just me")}
      ${l.people.includes(S.me) ? `<button class="linkbtn" data-unlog="${l.id}" aria-label="Remove this movie night">remove</button>` : ""}</span>`).join("")}</div>` : ""}
    ${(others().length && !isTV(m)) || x.s || x.r || x.w || x.n ? `<div class="row">${others().length && !isTV(m) ? `<button class="ghost" id="wt">📅 Log a movie night</button>` : ""}${x.s || x.r || x.w || x.n ? `<button class="ghost" id="clr">Clear my marks</button>` : ""}</div>` : ""}
    <div class="sheetFoot"><span class="small">Your marks save as you tap.</span><button class="primary" id="done">${sheetNext ? (isTV(m) ? "Next series →" : "Next movie →") : "Done"}</button></div>`;
  const d = $("sheet");
  if (!d.open) d.showModal();
  if (keepScroll) d.scrollTop = keepScroll;
  if (isTV(m)) bindEps(m);
  $("x").onclick = () => d.close();
  $("done").onclick = () => d.close();
  $("st").onclick = e => { const b = e.target.closest("button"); if (!b) return; const s = x.s === b.dataset.s ? null : b.dataset.s; save(id, { s, keep: false, r: x.r ?? null, ...(s === "seen" || s === "nope" ? { w: false } : {}) }); openSheet(id); };
  $("rate").onclick = e => { const b = e.target.closest("button"); if (!b) return; const r = +b.dataset.r === x.r ? null : +b.dataset.r; save(id, { r, s: x.s ?? (r ? "seen" : null), keep: false }); openSheet(id); };
  $("want").onclick = () => { save(id, { w: !x.w }); openSheet(id); };
  $("note").onchange = () => save(id, { n: $("note").value });
  $("wt") && ($("wt").onclick = () => watchedSheet(id, watchers || closeIds()));
  $("clr") && ($("clr").onclick = () => {
    if (isTV(m) && watchedCount(S.me, m) && !confirm("Also clear the episodes you marked?")) return;
    if (isTV(m)) { const w = epsOf(S.me, id); if (w.size) saveEps(m, Object.fromEntries([...w.keys()].map(k => [k, []]))); }
    save(id, { clear: true }); openSheet(id);
  });
  $("sheetBody").querySelectorAll("[data-unlog]").forEach(b => b.onclick = async () => {
    if (!confirm("Remove this movie night? Everyone keeps their seen marks and ratings.")) return;
    try { await B.unlog(b.dataset.unlog); await refresh(); openSheet(id); toast("Movie night removed"); } catch (err) { fail(err); }
  });
}
const niceDate = d => new Date(d + "T12:00").toLocaleDateString(LANG === "fr" ? "fr-FR" : undefined, { day: "numeric", month: "short", year: "numeric" });
// closing any sheet redraws the screen; tapping the backdrop closes it
$("sheet").addEventListener("close", () => { sheetNext = false; sheetId = null; render(); });

/* ---------- episodes (series sheet) ---------- */
function epsBox(m) {
  const n = watchedCount(S.me, m), all = totalEps(m), nx = nextEp(S.me, m), w = epsOf(S.me, m.id);
  return `<h3>Episodes</h3>
    <div class="small">${n ? `${n} of ${all} watched` : `${word(all, "episode", "episodes")} aired`}${nx ? ` · next: ${SE(...nx)}` : " · all caught up ✓"}${m.next ? ` · new episode ${esc(niceDate(m.next.d))}` : ""}</div>
    <div class="meter"><div style="width:${all ? n / all * 100 : 0}%"></div></div>
    <div class="row">${nx ? `<button class="primary" id="epNext">✓ Watched ${SE(...nx)}</button>` : ""}
      ${n < all ? `<button class="ghost" id="epAll">Mark all watched</button>` : ""}${n ? `<button class="ghost" id="epNone">Clear episodes</button>` : ""}</div>
    <div class="seg" id="epMode"><button data-m="one" aria-pressed="${!tapUpTo}">Tap: one episode</button><button data-m="upto" aria-pressed="${tapUpTo}">Tap: everything up to it</button></div>
    <div class="seasons">${m.se.map(([sn, max]) => {
      const got = [...(w.get(sn) || [])].filter(e => e <= max).length;
      return `<details class="season" data-s="${sn}" ${openSeasons.has(sn) ? "open" : ""}>
        <summary><b>Season ${sn}</b><span class="small">${got}/${max}${got === max ? " ✓" : ""}</span></summary>
        <div class="eps" data-s="${sn}">${openSeasons.has(sn) ? epButtons(m, sn, max) : ""}</div>
        <div class="row"><button class="ghost" data-sall="${sn}" ${got === max ? "disabled" : ""}>✓ Whole season</button><button class="ghost" data-snone="${sn}" ${got ? "" : "disabled"}>Clear season</button></div>
      </details>`;
    }).join("")}</div>`;
}
function epButtons(m, sn, max) {
  const w = epsOf(S.me, m.id).get(sn) || new Set();
  return fullSeason(max).map(e => `<button data-e="${e}" aria-pressed="${w.has(e)}" aria-label="Season ${sn} episode ${e}">${e}</button>`).join("");
}
function bindEps(m) {
  const box = $("epsBox"), cur = sn => [...(epsOf(S.me, m.id).get(sn) || [])];
  const redo = () => openSheet(m.id);
  box.querySelectorAll("details.season").forEach(d => d.addEventListener("toggle", () => {
    const sn = +d.dataset.s, max = m.se.find(x => x[0] === sn)[1];
    if (d.open) { openSeasons.add(sn); const g = d.querySelector(".eps"); if (!g.innerHTML) g.innerHTML = epButtons(m, sn, max); }
    else openSeasons.delete(sn);
  }));
  $("epNext") && ($("epNext").onclick = () => { const nx = markNext(m); if (nx) openSeasons.add(nx[0]); redo(); });
  $("epAll") && ($("epAll").onclick = () => { saveEps(m, Object.fromEntries(m.se.map(([sn, max]) => [sn, fullSeason(max)]))); redo(); });
  $("epNone") && ($("epNone").onclick = () => {
    if (!confirm(`Clear all the episodes you marked in ${m.t}?`)) return;
    saveEps(m, Object.fromEntries([...epsOf(S.me, m.id).keys()].map(k => [k, []]))); redo();
  });
  $("epMode").onclick = e => { const b = e.target.closest("button"); if (!b) return; tapUpTo = b.dataset.m === "upto"; redo(); };
  box.querySelector(".seasons").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.sall) { const sn = +b.dataset.sall; saveEps(m, { [sn]: fullSeason(m.se.find(x => x[0] === sn)[1]) }); return redo(); }
    if (b.dataset.snone) { saveEps(m, { [+b.dataset.snone]: [] }); return redo(); }
    if (!b.dataset.e) return;
    const sn = +b.closest(".eps").dataset.s, ep = +b.dataset.e, have = new Set(cur(sn));
    if (tapUpTo) {
      // every earlier season in full, and this season up to the tapped episode
      const out = {};
      for (const [s2, max] of m.se) { if (s2 === sn) break; if (cur(s2).filter(x => x <= max).length < max) out[s2] = fullSeason(max); }
      out[sn] = [...new Set([...have, ...fullSeason(ep)])];
      saveEps(m, out);
    } else {
      have.has(ep) ? have.delete(ep) : have.add(ep);
      saveEps(m, { [sn]: [...have] });
    }
    redo();
  };
}
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) $("sheet").close(); });

function watchedSheet(id, defaultPeople) {
  const m = BY.get(id);
  let r = mark(S.me, id)?.r ?? null;   // start from the rating I already gave
  $("sheetBody").innerHTML = `<button class="close" id="x" aria-label="Close">✕</button>
    <h2>Movie night: ${esc(m.t)}</h2>
    <div><div class="small">Who watched</div><div class="row" id="wp">${[...close(), ...S.people.filter(p => !closeIds().includes(p.id))].map(p =>
      `<button data-p="${p.id}" aria-pressed="${p.id === S.me || defaultPeople.includes(p.id)}" ${p.id === S.me ? "disabled" : ""}>${esc(face(p) + label(p))}</button>`).join("")}</div></div>
    <label>When<input id="wd" type="date" value="${today()}" max="${today()}"></label>
    <div><div class="small">My rating (optional)</div><div class="rate" id="rate">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button data-r="${n}" aria-pressed="${n === r}">${n}</button>`).join("")}</div></div>
    <p class="small" style="margin:0">Marks it as seen for everyone who watched. The others add their own rating.</p>
    <p class="err" id="e"></p>
    <button class="primary" id="ok">Save movie night</button>`;
  const d = $("sheet"); if (!d.open) d.showModal();
  $("x").onclick = () => d.close();
  $("wp").onclick = e => { const b = e.target.closest("button"); if (!b || b.disabled) return; b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"); };
  $("rate").onclick = e => { const b = e.target.closest("button"); if (!b) return; r = +b.dataset.r === r ? null : +b.dataset.r; $("rate").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", +x.dataset.r === r)); };
  $("ok").onclick = async () => {
    const ppl = [...$("wp").querySelectorAll("button[aria-pressed=true]")].map(b => b.dataset.p);
    $("ok").disabled = true;
    try { await B.watched(id, ppl, $("wd").value || today(), r); d.close(); toast(`Saved. Enjoyed ${esc(m.t)}?`); await refresh(); }
    catch (err) { $("e").textContent = msg(err); $("ok").disabled = false; }
  };
}

/* ---------- me ---------- */
const EMOJI = ["🍿", "🎬", "🎥", "🦖", "🐉", "👽", "🤖", "🦸", "🧙", "🕵️", "🐱", "🦊", "🌙", "⭐", "🔥", "🎭"];
const RUNTIMES = [[0, "Any length"], [105, "1h45"], [120, "2h"], [135, "2h15"], [150, "2h30"], [180, "3h"]];
const fmtRun = n => `${Math.floor(n / 60)}h${String(n % 60).padStart(2, "0")}`;

function stats(p) {
  const mine = S.marks.filter(x => x.p === p.id);
  const rated = mine.filter(x => x.r);
  const g = {};
  for (const x of rated) { const m = BY.get(x.m); if (m) for (const c of m.g) g[c] = (g[c] || 0) + (x.r - 5.5); }
  if (!rated.length) for (const x of mine) { const m = BY.get(x.m); if (m && x.s === "seen") for (const c of m.g) g[c] = (g[c] || 0) + 1; }
  return {
    seen: mine.filter(x => x.s === "seen").length,
    want: mine.filter(x => x.w).length,
    rated: rated.length,
    avg: rated.length ? (rated.reduce((a, x) => a + x.r, 0) / rated.length).toFixed(1) : null,
    nights: S.log.filter(l => l.people.includes(p.id)).length,
    eps: (S.eps || []).filter(x => x.p === p.id).reduce((a, x) => a + x.e.length, 0),
    top: Object.entries(g).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => G[c]),
    favs: rated.filter(x => x.r >= 9).sort((a, b) => b.r - a.r).slice(0, 6).map(x => BY.get(x.m)).filter(Boolean)
  };
}
function profileCard(p) {
  const st = stats(p), pr = p.prefs || {};
  const line = (k, v) => v ? `<div><span class="small">${k}</span> ${v}</div>` : "";
  return `<div class="panel profile">
    <div class="row" style="gap:12px;flex-wrap:nowrap"><span class="avatar">${esc(pr.emoji || "🙂")}</span>
      <div><h2>${esc(p.name)}</h2>${pr.about ? `<div class="small">${esc(pr.about)}</div>` : ""}</div></div>
    <div class="statrow">
      <span><b>${st.seen}</b> seen</span><span><b>${st.want}</b> on watchlist</span>
      <span><b>${st.rated}</b> rated${st.avg ? ` · avg ${st.avg}` : ""}</span><span><b>${st.nights}</b> movie nights</span>${st.eps ? `<span><b>${st.eps}</b> episodes</span>` : ""}</div>
    ${line("Top genres:", esc(st.top.join(", ")))}
    ${line("Loves:", esc((pr.love || []).map(c => G[c]).join(", ")))}
    ${line("Usually skips:", esc((pr.dislike || []).map(c => G[c]).join(", ")))}
    ${line("Favourite people:", esc((pr.fav || []).join(", ")))}
    ${line("Era:", { recent: "recent films", any: "any era", classic: "loves classics" }[pr.era] || "")}
    ${line("Max length:", pr.max_runtime ? fmtRun(pr.max_runtime) : "")}
    ${st.favs.length ? `<div><div class="small">All-time favourites</div><div class="favs">${st.favs.map(m =>
      `<button data-id="${m.id}" title="${esc(m.t)}"><img src="${IMG(m.poster, "w92")}" alt="${esc(m.t)}" loading="lazy"></button>`).join("")}</div></div>` : ""}
  </div>`;
}
function bindFavs(root) {
  root.querySelectorAll(".favs button").forEach(b => b.onclick = () => openSheet(b.dataset.id));
}

function renderMe() {
  const me = person(S.me), pr = me.prefs || {};
  const imported = localStorage.getItem("mt.imported." + S.me);
  // genre chips cycle: neutral -> love -> skip -> neutral
  const gstate = {};
  (pr.love || []).forEach(c => gstate[c] = "love");
  (pr.dislike || []).forEach(c => gstate[c] = "dislike");
  $("view").innerHTML = `
    ${profileCard(me)}
    <form class="panel" id="prefs"><h3>My taste</h3>
      <div><div class="small">Avatar</div><div class="emojis" id="emo">${EMOJI.map(e => `<button type="button" data-e="${e}" aria-pressed="${pr.emoji === e}">${e}</button>`).join("")}</div></div>
      <label>About me<input id="about" maxlength="200" value="${esc(pr.about || "")}" placeholder="e.g. Sci-fi, heists and anything beautiful"></label>
      <div><div class="small">Genres: tap once for ♥ love, twice for ✗ usually skip</div>
        <div class="gchips" id="gch">${Object.entries(G).map(([c, n]) => `<button type="button" data-g="${c}" class="${gstate[c] || ""}">${esc(n)}</button>`).join("")}</div></div>
      <label>Favourite actors and directors<textarea id="fav" rows="2" placeholder="Comma-separated, e.g. Ryan Gosling, Denis Villeneuve">${esc((pr.fav || []).join(", "))}</textarea></label>
      <label>Actors I'd rather skip<textarea id="avoid" rows="2" placeholder="Comma-separated, e.g. Tom Cruise">${esc((me.avoid || []).join(", "))}</textarea></label>
      <div><div class="small">Era</div><div class="seg" id="era">${[["recent", "Recent films"], ["any", "Any era"], ["classic", "Classics too"]].map(([k, n]) =>
        `<button type="button" data-era="${k}" aria-pressed="${(pr.era || "recent") === k}">${n}</button>`).join("")}</div></div>
      <div class="row">
        <label style="flex:1">Longest movie<select id="maxrun">${RUNTIMES.map(([n, t]) => `<option value="${n}" ${n === (pr.max_runtime || 0) ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label style="flex:1">Rotten Tomatoes<select id="minrt">${[0, 40, 50, 60, 70, 80].map(n => `<option value="${n}" ${n === me.min_rt ? "selected" : ""}>${n ? n + "%+" : "Any"}</option>`).join("")}</select></label>
        <label style="flex:1">TMDB score<select id="minv">${[0, 5, 5.5, 6, 6.5, 7].map(n => `<option value="${n}" ${n === +me.min_vote ? "selected" : ""}>${n ? n + "+ (" + n / 2 + "★)" : "Any"}</option>`).join("")}</select></label>
      </div>
      <p class="small" style="margin:0">Tonight boosts what the people watching love, and applies the strictest filters among them.</p>
      <button class="primary">Save my taste</button></form>
    ${groupsPanel()}
    ${imported ? "" : `<div class="panel"><h3>Bring over the old swipes</h3>
      <p class="small" style="margin:0">The Movie swipe page had two swipers. Pick which one was you; your marks there are added here (it never removes anything).</p>
      <div class="row"><button data-imp="p1">I was “Me”</button><button data-imp="p2">I was “Partner”</button><button class="ghost" data-imp="no">Not needed</button></div></div>`}
    <div class="panel"><h3>Account</h3>
      <form id="rn" class="row"><input id="name" value="${esc(me.name)}" maxlength="40" style="flex:1" aria-label="Name"><button>Rename</button></form>
      <form id="cp" class="row"><input id="op" class="pin" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="Old" aria-label="Current PIN" required>
        <input id="np" class="pin" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="New" aria-label="New PIN" required><button>Change PIN</button></form>
      ${Inst.canOffer() ? `<button class="primary" id="inst">📲 Install the app on this device</button>` : Inst.installed() ? `<p class="small" style="margin:0">✓ Running as an installed app.</p>` : ""}
      <button class="ghost" id="out">Sign out on this device</button></div>
    <div class="panel"><h3>Feedback</h3>
      <p class="small" style="margin:0">Something broken, or an idea? Tell us, and see what happened to what you sent.</p>
      <div class="row"><button data-fb="bug">🐞 Report a bug</button><button data-fb="idea">💡 Suggest an idea</button></div></div>`;

  bindFavs($("view"));
  let emoji = pr.emoji || null, era = pr.era || "recent";
  $("emo").onclick = e => { const b = e.target.closest("button"); if (!b) return; emoji = emoji === b.dataset.e ? null : b.dataset.e; $("emo").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.e === emoji)); };
  $("gch").onclick = e => { const b = e.target.closest("button"); if (!b) return; const c = b.dataset.g; gstate[c] = { undefined: "love", "": "love", love: "dislike", dislike: "" }[gstate[c]]; b.className = gstate[c]; };
  $("era").onclick = e => { const b = e.target.closest("button"); if (!b) return; era = b.dataset.era; $("era").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.era === era)); };
  const list = v => v.split(",").map(s => s.trim()).filter(Boolean);
  $("prefs").onsubmit = async e => {
    e.preventDefault();
    const prefs = {
      emoji, about: $("about").value.trim() || undefined, era,
      love: Object.keys(gstate).filter(c => gstate[c] === "love"), dislike: Object.keys(gstate).filter(c => gstate[c] === "dislike"),
      fav: list($("fav").value), max_runtime: +$("maxrun").value || undefined
    };
    try {
      await B.setProfile(JSON.parse(JSON.stringify(prefs)));
      await B.setPrefs(list($("avoid").value), +$("minrt").value, +$("minv").value);
      toast("Saved"); await refresh();
    } catch (err) { fail(err); }
  };
  bindGroups();
  document.querySelectorAll("[data-imp]").forEach(b => b.onclick = async () => {
    const k = b.dataset.imp;
    if (k !== "no") {
      try {
        const data = await (await fetch("data/import-swipes.json")).json();
        const n = await B.markMany(data[k].map(([m, s, r]) => ({ m, s, r: r ?? null })));
        toast(`Imported ${n} swipes`);
      } catch (err) { return fail(err, "Import failed: "); }
    }
    localStorage.setItem("mt.imported." + S.me, k); await refresh();
  });
  $("rn").onsubmit = async e => { e.preventDefault(); try { await B.rename($("name").value); toast("Renamed"); await refresh(); } catch (err) { fail(err); } };
  $("cp").onsubmit = async e => {
    e.preventDefault();
    try { await B.changePin($("op").value, $("np").value); $("op").value = $("np").value = ""; toast("PIN changed. Other devices will ask for it."); }
    catch (err) { fail(err); }
  };
  $("out").onclick = async () => { await B.leave(); S = null; hist = []; watchers = null; render(); };
  $("inst") && ($("inst").onclick = doInstall);
  document.querySelectorAll("[data-fb]").forEach(b => b.onclick = () => feedbackSheet(b.dataset.fb));
}

/* ---------- groups and invites ---------- */
function groupsPanel() {
  return `<div class="panel"><h3>Groups</h3>
    <p class="small" style="margin:0">You see the people you share a group with: their seen movies, ratings and watchlists. People in your other groups don't see each other.</p>
    ${S.groups.map(g => `<div class="group">
      <div class="row" style="justify-content:space-between"><b>${esc(g.name)}${g.home && g.name !== "Home" ? ` <span class="tag">Home</span>` : ""}</b>
        <span class="small">${g.members.length} ${g.members.length === 1 ? "member" : "members"}</span></div>
      <div class="row people">${g.members.map(m => person(m.id)).filter(Boolean).map(p =>
        `<button data-prof="${p.id}" class="ghost">${esc(face(p) + label(p))}${g.members.find(m => m.id === p.id).admin ? " ★" : ""}</button>`).join("")}</div>
      <div class="row">
        <button data-share="${g.id}" class="primary">Invite link</button>
        ${g.admin ? `<button data-newlink="${g.id}" class="ghost">New link</button><button data-rename="${g.id}" class="ghost">Rename</button>` : ""}
        ${S.groups.length > 1 ? `<button data-leavegroup="${g.id}" class="ghost">Leave</button>` : ""}
      </div>
      ${g.home ? `<p class="small" style="margin:0">The Home link opens your household: share it only with family. For colleagues or friends, start a group below.</p>` : ""}
    </div>`).join("")}
    <form id="ng" class="row"><input id="ngn" maxlength="40" placeholder="New group, e.g. Work movies" style="flex:1" aria-label="New group name"><button>Start a group</button></form>
    <p class="small" style="margin:0">★ = admin: can make a new link (the old one stops working) and rename the group.</p>
  </div>`;
}
async function shareInvite(g) {
  const url = inviteUrl(g.code);
  const text = tr(`Join “${g.name}” on Movie night, our movie tracker: ${url}`);
  if (navigator.share) {
    try { await navigator.share({ title: "Movie night", text: tr(`Join “${g.name}” on Movie night`), url }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text); toast("Invite link copied"); }
  catch { prompt("Copy this invite link:", url); }
}
function bindGroups() {
  const byId = id => S.groups.find(g => g.id === id);
  document.querySelectorAll("[data-share]").forEach(b => b.onclick = () => shareInvite(byId(b.dataset.share)));
  document.querySelectorAll("[data-newlink]").forEach(b => b.onclick = async () => {
    const g = byId(b.dataset.newlink);
    if (!confirm(`Make a new invite link for ${g.name}? The old link${g.home ? " and the household code" : ""} will stop working for new sign-ins. People already in stay in.`)) return;
    try { await B.newLink(g.id); await refresh(); toast("New link ready. Tap Invite link to share it."); } catch (err) { fail(err); }
  });
  document.querySelectorAll("[data-rename]").forEach(b => b.onclick = async () => {
    const g = byId(b.dataset.rename);
    const n = prompt("Group name", g.name); if (!n?.trim()) return;
    try { await B.renameGroup(g.id, n.trim()); await refresh(); } catch (err) { fail(err); }
  });
  document.querySelectorAll("[data-leavegroup]").forEach(b => b.onclick = async () => {
    const g = byId(b.dataset.leavegroup);
    if (!confirm(`Leave ${g.name}? You'll stop seeing its members unless you share another group.`)) return;
    try { await B.leaveGroup(g.id); await refresh(); toast(`You left ${esc(g.name)}`); } catch (err) { fail(err); }
  });
  document.querySelectorAll("[data-prof]").forEach(b => b.onclick = () => profileSheet(b.dataset.prof));
  $("ng").onsubmit = async e => {
    e.preventDefault();
    const n = $("ngn").value.trim(); if (!n) return;
    try {
      const id = await B.newGroup(n); await refresh();
      const g = byId(id); if (g) shareInvite(g);
    } catch (err) { fail(err); }
  };
}
function profileSheet(id) {
  const p = person(id); if (!p) return;
  const mine = S.groups.filter(g => g.members.some(m => m.id === id));
  const canAdmin = mine.filter(g => g.admin && !g.members.find(m => m.id === id).admin);
  $("sheetBody").innerHTML = `<button class="close" id="x" aria-label="Close">✕</button>
    ${profileCard(p)}
    <p class="small" style="margin:0">In ${esc(mine.map(g => g.name).join(", "))}.</p>
    ${id === S.me ? "" : `<div class="row">
      ${canAdmin.map(g => `<button class="ghost" data-mk="${g.id}">Make admin of ${esc(g.name)}</button>`).join("")}
      <button class="ghost" id="rp">Reset PIN</button></div>`}`;
  const d = $("sheet"); if (!d.open) d.showModal();
  $("x").onclick = () => d.close();
  bindFavs($("sheetBody"));
  $("sheetBody").querySelectorAll("[data-mk]").forEach(b => b.onclick = async () => {
    try { await B.makeAdmin(b.dataset.mk, id); d.close(); toast(`${esc(p.name)} is now an admin`); await refresh(); } catch (err) { fail(err); }
  });
  $("rp") && ($("rp").onclick = async () => {
    if (!confirm(`Reset ${p.name}'s PIN? They'll be signed out everywhere and choose a new one.`)) return;
    try { await B.resetPin(p.id); toast("PIN reset"); } catch (err) { fail(err); }
  });
}

/* ------------------------------ feedback ------------------------------ */
const KINDS = [["bug", "🐞 Bug"], ["idea", "💡 Idea"], ["other", "💬 Other"]];
const HINTS = {
  bug: "What happened, and what did you expect? e.g. “Tapping Seen on Swipe didn't move to the next movie.”",
  idea: "What would make it better? e.g. “Show which streaming service has the movie.”",
  other: "Anything else: a movie missing from the list, a question, a thank-you…"
};
const STATUS = { new: "Received", planned: "Planned", done: "Done ✓", wontfix: "Not planned" };
function deviceInfo() {
  const ua = navigator.userAgent;
  const os = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ? "iOS " + ((ua.match(/OS (\d+)[._]/) || [])[1] || "")
    : /android/i.test(ua) ? "Android " + ((ua.match(/Android (\d+)/) || [])[1] || "") : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "other";
  const br = /edg\//i.test(ua) ? "Edge" : /crios|chrome/i.test(ua) ? "Chrome" : /fxios|firefox/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "other";
  return `${os.trim()} · ${br}${Inst.installed() ? " · installed app" : ""}`;
}
async function feedbackSheet(kind = "bug") {
  const mine = S ? await B.myFeedback().catch(() => []) : [];
  $("sheetBody").innerHTML = `<button class="close" id="x" aria-label="Close">✕</button>
    <h2>Send feedback</h2>
    <p class="small" style="margin:0">Found a bug or have an idea? It goes straight to the people who build Movie night. We read everything.</p>
    <div class="seg" id="fk">${KINDS.map(([k, n]) => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${n}</button>`).join("")}</div>
    <textarea id="fb" rows="5" maxlength="2000" placeholder="${esc(HINTS[kind])}" aria-label="Your feedback"></textarea>
    <label class="check"><input type="checkbox" id="fctx" checked> Include screen and device details (${esc(deviceInfo())}). Helps fix bugs.</label>
    <p class="err" id="fe"></p>
    <button class="primary" id="fsend">Send</button>
    ${mine.length ? `<h3>What you sent</h3><ul class="fblist">${mine.map(f => `<li>
      <div class="row" style="justify-content:space-between"><span>${KINDS.find(k => k[0] === f.kind)?.[1] || ""}</span>
        <span class="tag st-${f.status}">${STATUS[f.status] || f.status}</span></div>
      <div>${esc(f.body)}</div>
      ${f.reply ? `<div class="reply">↳ ${esc(f.reply)}</div>` : ""}
      <div class="small">${new Date(f.at).toLocaleDateString()}</div></li>`).join("")}</ul>` : ""}`;
  const d = $("sheet"); if (!d.open) d.showModal();
  $("x").onclick = () => d.close();
  $("fk").onclick = e => {
    const b = e.target.closest("button"); if (!b) return; kind = b.dataset.k;
    $("fk").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.k === kind));
    $("fb").placeholder = HINTS[kind];
  };
  $("fb").focus();
  $("fsend").onclick = async () => {
    const body = $("fb").value.trim();
    if (body.length < 3) { $("fe").textContent = msg({ message: "feedback_short" }); return; }
    const ctx = $("fctx").checked ? {
      view: S ? view : "sign-in", version: APP_VERSION, device: deviceInfo(), screen: `${innerWidth}x${innerHeight}`,
      lang: navigator.language, errors: recentErrors.slice(), demo: B.kind === "demo" || undefined
    } : { version: APP_VERSION };
    $("fsend").disabled = true; $("fe").textContent = "";
    try {
      await B.sendFeedback(kind, body, JSON.parse(JSON.stringify(ctx)));
      d.close(); toast(kind === "bug" ? "Thanks! Bug report sent." : "Thanks! Sent.");
    } catch (err) { $("fe").textContent = msg(err); $("fsend").disabled = false; }
  };
}
$("fbBtn").onclick = () => feedbackSheet();
$("fbLink").onclick = e => { e.preventDefault(); feedbackSheet(); };

/* ------------------------------ install ------------------------------ */
function installBar() {
  const bar = $("installBar");
  if (!S || !Inst.bannerWanted()) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = `<span class="ib-icon" aria-hidden="true">📲</span>
    <span class="ib-text"><b>Get the app</b><span class="small">${Inst.isIOS ? "Add it to your Home Screen" : "Install Movie night"}: full screen, its own icon, works offline.</span></span>
    <button id="instGo" class="primary">Install</button><button id="instX" class="ghost" aria-label="Not now">✕</button>`;
  $("instGo").onclick = doInstall;
  $("instX").onclick = () => { Inst.hideBanner(); installBar(); };
}
async function doInstall() {
  const r = await Inst.install(html => {
    $("sheetBody").innerHTML = `<button class="close" id="x" aria-label="Close">✕</button>${html}<button class="primary" id="gotit">Got it</button>`;
    const d = $("sheet"); if (!d.open) d.showModal();
    $("x").onclick = $("gotit").onclick = () => d.close();
  });
  if (r === "accepted") toast("Installing… Movie night will appear with your apps.");
  installBar();
}
Inst.watch(state => {
  if (state === "installed") toast("Installed! Open Movie night from your home screen.");
  if (S && view === "me" && !$("sheet").open) render(); else installBar();
});

/* ------------------------------ toast ------------------------------ */
let tt;
function toast(html, actions) {
  const t = $("toast"); t.innerHTML = html; t.hidden = false; t.classList.toggle("act", !!actions);
  clearTimeout(tt); tt = setTimeout(() => t.hidden = true, actions ? 6000 : 2600);
}
$("toast").onclick = e => {
  const b = e.target.closest("button[data-rate]"); if (!b) return;
  $("toast").hidden = true; sheetNext = true; openSheet(b.dataset.rate);
};

/* ------------------------------ wiring ------------------------------ */
const goTo = v => { view = v; localStorage.setItem("mt.view", view); shown = 3; render(); scrollTo(0, 0); };
$("tabs").onclick = e => { const b = e.target.closest("button"); if (b) goTo(b.dataset.v); };
// my name at the top opens Me
$("who").onclick = () => goTo("me");
addEventListener("keydown", e => {
  if (!S || view !== "swipe" || $("sheet").open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const k = { ArrowRight: "seen", ArrowLeft: "unseen", ArrowDown: "skip", ArrowUp: "nope", w: "want", W: "want", Backspace: "undo", z: "undo" }[e.key];
  if (k) { e.preventDefault(); act(k); }
});
// pick up the other person's changes
addEventListener("focus", () => { if (S && !$("sheet").open) refresh(); });
setInterval(() => { if (S && document.visibilityState === "visible" && !$("sheet").open && view !== "swipe") refresh(); }, 30000);

(async () => {
  try {
    const [cat, tv] = await Promise.all([
      fetch("data/movies.json").then(r => r.json()),
      fetch("data/series.json").then(r => r.json()).catch(() => ({ series: [] }))   // the app still works without series
    ]);
    G = cat.genres; MOVIES = cat.movies; SERIES = tv.series || [];
    // in French: French titles and summaries where TMDB has them (the English title stays searchable)
    if (LANG === "fr") {
      for (const m of [...MOVIES, ...SERIES]) { m.ten = m.t; if (m.tf) m.t = m.tf; if (m.pf) m.p = m.pf; }
      G = Object.fromEntries(Object.entries(G).map(([c, n]) => [c, GENRES_FR[c] || n]));
    }
    BY = new Map([...MOVIES, ...SERIES].map(m => [m.id, m]));
    gsel = gsel.filter(c => c in G); localStorage.setItem("mt.genres", JSON.stringify(gsel));
  } catch (e) { $("view").innerHTML = `<p class="err">Couldn't load the movie list.</p>`; return; }
  await refresh();
})();
