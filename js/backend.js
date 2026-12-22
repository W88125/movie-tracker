// Two backends with the same shape:
//  - remote: Supabase (household code + name + PIN, mt_* database functions)
//  - demo:   everything in this browser's localStorage (code "demo", every PIN 1234)

export function makeBackend(C) {
  if (new URLSearchParams(location.search).has("demo") || !C.supabaseUrl || !C.supabaseKey) return demo();
  if (!window.supabase) throw new Error("The Supabase library did not load. Check your connection.");
  return remote(C);
}

/* ------------------------------ Supabase ------------------------------ */
function remote(C) {
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { storageKey: "mt-auth" } });
  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  };
  const checked = r => { if (r?.error) throw new Error(r.error); return r; };
  return {
    kind: "remote",
    async names(code) {
      const { data } = await sb.auth.getSession();
      if (!data.session) {
        const { error } = await sb.auth.signInAnonymously();
        if (error) throw new Error(error.message);
      }
      return checked(await rpc("mt_names", { p_code: code })).people;
    },
    async join(code, person, name, pin) { return checked(await rpc("mt_join", { p_code: code, p_person: person || null, p_name: name || null, p_pin: pin })).person; },
    leave: () => rpc("mt_leave"),
    async state() {
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      try { return await rpc("mt_state"); }
      catch (e) { if (String(e.message).includes("not_joined")) return null; throw e; }
    },
    mark: (movie, o) => rpc("mt_mark", { p_movie: movie, p_status: o.s ?? null, p_rating: o.r ?? null, p_want: o.w ?? null, p_note: o.n ?? null, p_clear: !!o.clear, p_keep: o.keep !== false }),
    markMany: list => rpc("mt_mark_many", { p_marks: list }),
    setPrefs: (avoid, minRt, minVote) => rpc("mt_set_prefs", { p_avoid: avoid, p_min_rt: minRt, p_min_vote: minVote }),
    async rename(name) { checked(await rpc("mt_rename", { p_name: name })); },
    resetPin: person => rpc("mt_reset_pin", { p_person: person }),
    watched: (movie, people, on, rating) => rpc("mt_watched", { p_movie: movie, p_people: people, p_on: on, p_rating: rating ?? null }),
    unlog: id => rpc("mt_unlog", { p_id: id })
  };
}

/* ------------------------------ Demo ------------------------------ */
function demo() {
  const KEY = "mt-demo";
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  let db = load();
  if (!db) {
    const a = { id: uid(), name: "Alex", pin: "1234", avoid: [], min_rt: 50, min_vote: 5, joined: true };
    const b = { id: uid(), name: "Sam", pin: "1234", avoid: ["Tom Cruise"], min_rt: 50, min_vote: 5, joined: true };
    db = { me: null, people: [a, b], marks: [
      { p: a.id, m: "the-creator-2023", s: "seen", r: 9 }, { p: a.id, m: "arrival-2016", s: "seen", r: 8 },
      { p: b.id, m: "arrival-2016", s: "seen", r: 9 }, { p: b.id, m: "wicked-2024", s: "unseen", w: true }
    ], log: [] };
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  const meId = () => { if (!db.me) throw new Error("not_joined"); return db.me; };
  const markOf = (p, m) => db.marks.find(x => x.p === p && x.m === m);
  const upsert = (p, m, o, keep = true) => {
    let x = markOf(p, m);
    if (!x) { x = { p, m, s: null, r: null, w: false, n: null }; db.marks.push(x); }
    if (o.s !== undefined && (o.s !== null || !keep)) x.s = o.s;
    if (o.r !== undefined && (o.r !== null || !keep)) x.r = o.r;
    if (o.w !== undefined && o.w !== null) x.w = o.w;
    if (o.n !== undefined && o.n !== null) x.n = o.n || null;
  };
  const wait = v => new Promise(r => setTimeout(() => r(v), 60));
  return {
    kind: "demo",
    async names(code) {
      if (String(code).trim().toLowerCase() !== "demo") throw new Error("bad_code");
      return wait(db.people.map(p => ({ id: p.id, name: p.name, has_pin: !!p.pin })));
    },
    async join(code, person, name, pin) {
      if (String(code).trim().toLowerCase() !== "demo") throw new Error("bad_code");
      if (!/^\d{4}$/.test(pin)) throw new Error("pin_format");
      let p = db.people.find(x => x.id === person);
      if (!p) {
        if (!name?.trim()) throw new Error("name_required");
        if (db.people.some(x => x.name.toLowerCase() === name.trim().toLowerCase())) throw new Error("name_taken");
        p = { id: uid(), name: name.trim(), pin: null, avoid: [], min_rt: 50, min_vote: 5 };
        db.people.push(p);
      }
      if (p.pin && p.pin !== pin) throw new Error("bad_pin");
      p.pin = pin; p.joined = true; db.me = p.id; save();
      return wait(p.id);
    },
    async leave() { db.me = null; save(); },
    async state() {
      if (!db.me) return null;
      return wait(JSON.parse(JSON.stringify({ me: db.me, people: db.people.map(({ pin, ...p }) => p), marks: db.marks, log: db.log })));
    },
    async mark(m, o) {
      const me = meId();
      if (o.clear) db.marks = db.marks.filter(x => !(x.p === me && x.m === m));
      else upsert(me, m, o, o.keep !== false);
      save(); return wait();
    },
    async markMany(list) { const me = meId(); list.forEach(x => upsert(me, x.m, { s: x.s, r: x.r ?? null })); save(); return wait(list.length); },
    async setPrefs(avoid, minRt, minVote) { const p = db.people.find(x => x.id === meId()); Object.assign(p, { avoid, min_rt: minRt, min_vote: minVote }); save(); },
    async rename(name) {
      if (db.people.some(x => x.id !== db.me && x.name.toLowerCase() === name.trim().toLowerCase())) throw new Error("name_taken");
      db.people.find(x => x.id === meId()).name = name.trim(); save();
    },
    async resetPin(person) { meId(); db.people.find(x => x.id === person).pin = null; save(); },
    async watched(m, people, on, rating) {
      const me = meId(); if (!people.includes(me)) people = [...people, me];
      const id = uid();
      db.log.unshift({ id, m, d: on || new Date().toISOString().slice(0, 10), people });
      people.forEach(p => upsert(p, m, { s: "seen", w: false }));
      if (rating) upsert(me, m, { r: rating });
      save(); return wait(id);
    },
    async unlog(id) { db.log = db.log.filter(l => l.id !== id); save(); }
  };
}
