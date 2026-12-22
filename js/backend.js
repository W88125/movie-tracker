// Two backends with the same shape:
//  - remote: Supabase (group code + name + PIN, mt_* database functions)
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
    // { group: name, people: [{id, name, has_pin, emoji}] }
    async names(code) {
      const { data } = await sb.auth.getSession();
      if (!data.session) {
        const { error } = await sb.auth.signInAnonymously();
        if (error) throw new Error(error.message);
      }
      return checked(await rpc("mt_names", { p_code: code }));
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
    // TV episodes: { "1": [1,2,3], "2": [] } replaces those seasons for me
    setEps: (show, seasons) => rpc("mt_set_eps", { p_show: show, p_seasons: seasons }),
    setPrefs: (avoid, minRt, minVote) => rpc("mt_set_prefs", { p_avoid: avoid, p_min_rt: minRt, p_min_vote: minVote }),
    setProfile: prefs => rpc("mt_set_profile", { p_prefs: prefs }),
    async rename(name) { checked(await rpc("mt_rename", { p_name: name })); },
    async changePin(oldPin, newPin) { checked(await rpc("mt_change_pin", { p_old: oldPin, p_new: newPin })); },
    resetPin: person => rpc("mt_reset_pin", { p_person: person }),
    watched: (movie, people, on, rating) => rpc("mt_watched", { p_movie: movie, p_people: people, p_on: on, p_rating: rating ?? null }),
    unlog: id => rpc("mt_unlog", { p_id: id }),
    async joinGroup(code) { return checked(await rpc("mt_join_group", { p_code: code })); },
    async newGroup(name) { return checked(await rpc("mt_new_group", { p_name: name })).group; },
    newLink: group => rpc("mt_new_link", { p_group: group }),
    renameGroup: (group, name) => rpc("mt_rename_group", { p_group: group, p_name: name }),
    makeAdmin: (group, person) => rpc("mt_make_admin", { p_group: group, p_person: person }),
    async leaveGroup(group) { checked(await rpc("mt_leave_group", { p_group: group })); },
    // works before signing in too: makes the anonymous device session if needed
    async sendFeedback(kind, body, context) {
      const { data } = await sb.auth.getSession();
      if (!data.session) { const { error } = await sb.auth.signInAnonymously(); if (error) throw new Error(error.message); }
      return checked(await rpc("mt_send_feedback", { p_kind: kind, p_body: body, p_context: context })).id;
    },
    myFeedback: () => rpc("mt_my_feedback")
  };
}

/* ------------------------------ Demo ------------------------------ */
function demo() {
  const KEY = "mt-demo2";
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const code = () => uid().replace(/-/g, "").slice(0, 14);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  let db = load();
  if (!db) {
    const P = (name, prefs, extra) => ({ id: uid(), name, pin: "1234", avoid: [], min_rt: 50, min_vote: 5, joined: true, prefs, ...extra });
    const a = P("Alex", { emoji: "🍿", love: ["S", "V"], era: "recent" });
    const b = P("Sam", { emoji: "🎬", love: ["C", "R"], dislike: ["H"], fav: ["Ryan Gosling"] }, { avoid: ["Tom Cruise"] });
    const c = P("Jo", { emoji: "🦖", love: ["A", "T"] });
    const home = { id: uid(), name: "Home", code: "demo", home: true, members: [{ id: a.id, admin: true }, { id: b.id, admin: false }] };
    const work = { id: uid(), name: "Work movies", code: "demo-work", home: false, members: [{ id: c.id, admin: true }, { id: a.id, admin: false }] };
    db = { me: null, people: [a, b, c], groups: [home, work], marks: [
      { p: a.id, m: "the-creator-2023", s: "seen", r: 9 }, { p: a.id, m: "arrival-2016", s: "seen", r: 8 },
      { p: b.id, m: "arrival-2016", s: "seen", r: 9 }, { p: b.id, m: "wicked-2024", s: "unseen", w: true },
      { p: c.id, m: "john-wick-2014", s: "seen", r: 8 },
      { p: a.id, m: "tv-the-last-of-us-2023", s: "seen", r: 9 }, { p: b.id, m: "tv-the-last-of-us-2023", s: "seen" },
      { p: b.id, m: "tv-lupin-2021", s: "unseen", w: true }
    ], log: [], eps: [
      { p: a.id, m: "tv-the-last-of-us-2023", s: 1, e: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { p: a.id, m: "tv-the-last-of-us-2023", s: 2, e: [1, 2] },
      { p: b.id, m: "tv-the-last-of-us-2023", s: 1, e: [1, 2, 3, 4] }
    ] };
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  const meId = () => { if (!db.me) throw new Error("not_joined"); return db.me; };
  const groupFor = c => db.groups.find(g => g.code.toLowerCase() === String(c).trim().toLowerCase());
  const circle = me => new Set([me, ...db.groups.filter(g => g.members.some(m => m.id === me)).flatMap(g => g.members.map(m => m.id))]);
  const markOf = (p, m) => db.marks.find(x => x.p === p && x.m === m);
  const upsert = (p, m, o, keep = true) => {
    let x = markOf(p, m);
    if (!x) { x = { p, m, s: null, r: null, w: false, n: null }; db.marks.push(x); }
    if (o.s !== undefined && (o.s !== null || !keep)) x.s = o.s;
    if (o.r !== undefined && (o.r !== null || !keep)) x.r = o.r;
    if (o.w !== undefined && o.w !== null) x.w = o.w;
    if (o.n !== undefined && o.n !== null) x.n = o.n || null;
  };
  const admin = g => g.members.some(m => m.id === meId() && m.admin);
  const wait = v => new Promise(r => setTimeout(() => r(v), 60));
  return {
    kind: "demo",
    async names(c) {
      const g = groupFor(c); if (!g) throw new Error("bad_code");
      return wait({ group: g.name, people: g.members.map(m => db.people.find(p => p.id === m.id)).map(p => ({ id: p.id, name: p.name, has_pin: !!p.pin, emoji: p.prefs?.emoji })) });
    },
    async join(c, person, name, pin) {
      const g = groupFor(c); if (!g) throw new Error("bad_code");
      if (!/^\d{4}$/.test(pin)) throw new Error("pin_format");
      let p = db.people.find(x => x.id === person && g.members.some(m => m.id === x.id));
      if (!p) {
        if (person) throw new Error("not_allowed");
        if (!name?.trim()) throw new Error("name_required");
        if (db.people.some(x => x.name.toLowerCase() === name.trim().toLowerCase())) throw new Error("name_taken");
        p = { id: uid(), name: name.trim(), pin: null, avoid: [], min_rt: 50, min_vote: 5, prefs: {} };
        db.people.push(p); g.members.push({ id: p.id, admin: !g.members.some(m => m.admin) });
      }
      if (p.pin && p.pin !== pin) throw new Error("bad_pin");
      p.pin = pin; p.joined = true; db.me = p.id; save();
      return wait(p.id);
    },
    async leave() { db.me = null; save(); },
    async state() {
      if (!db.me) return null;
      const c = circle(db.me);
      return wait(JSON.parse(JSON.stringify({
        me: db.me,
        people: db.people.filter(p => c.has(p.id)).map(({ pin, ...p }) => p),
        groups: db.groups.filter(g => g.members.some(m => m.id === db.me)).map(g => ({ ...g, admin: g.members.find(m => m.id === db.me).admin })),
        marks: db.marks.filter(x => c.has(x.p)),
        log: db.log.filter(l => l.people.some(p => c.has(p))).map(l => ({ ...l, people: l.people.filter(p => c.has(p)) })),
        eps: (db.eps || []).filter(x => c.has(x.p))
      })));
    },
    async mark(m, o) {
      const me = meId();
      if (o.clear) db.marks = db.marks.filter(x => !(x.p === me && x.m === m));
      else upsert(me, m, o, o.keep !== false);
      save(); return wait();
    },
    async setEps(show, seasons) {
      const me = meId(); db.eps = db.eps || [];
      if (!/^tv-[a-z0-9-]{1,120}$/.test(show)) throw new Error("bad_input");
      for (const [k, v] of Object.entries(seasons)) {
        const s = +k, e = [...new Set(v.map(Number).filter(n => n >= 1 && n <= 5000))].sort((a, b) => a - b);
        db.eps = db.eps.filter(x => !(x.p === me && x.m === show && x.s === s));
        if (e.length) db.eps.push({ p: me, m: show, s, e });
      }
      save(); return wait();
    },
    async markMany(list) { const me = meId(); list.forEach(x => upsert(me, x.m, { s: x.s, r: x.r ?? null })); save(); return wait(list.length); },
    async setPrefs(avoid, minRt, minVote) { const p = db.people.find(x => x.id === meId()); Object.assign(p, { avoid, min_rt: minRt, min_vote: minVote }); save(); },
    async setProfile(prefs) { db.people.find(x => x.id === meId()).prefs = prefs; save(); },
    async rename(name) {
      if (db.people.some(x => x.id !== db.me && x.name.toLowerCase() === name.trim().toLowerCase())) throw new Error("name_taken");
      db.people.find(x => x.id === meId()).name = name.trim(); save();
    },
    async changePin(o, n) {
      const p = db.people.find(x => x.id === meId());
      if (!/^\d{4}$/.test(n)) throw new Error("pin_format");
      if (p.pin !== o) throw new Error("bad_pin");
      p.pin = n; save();
    },
    async resetPin(person) { if (!circle(meId()).has(person)) throw new Error("not_allowed"); db.people.find(x => x.id === person).pin = null; save(); },
    async watched(m, people, on, rating) {
      const me = meId(); if (!people.includes(me)) people = [...people, me];
      const id = uid();
      db.log.unshift({ id, m, d: on || new Date().toISOString().slice(0, 10), people });
      people.forEach(p => upsert(p, m, { s: "seen", w: false }));
      if (rating) upsert(me, m, { r: rating });
      save(); return wait(id);
    },
    async unlog(id) { db.log = db.log.filter(l => l.id !== id); save(); },
    async joinGroup(c) {
      const g = groupFor(c); if (!g) throw new Error("bad_code");
      if (!g.members.some(m => m.id === meId())) g.members.push({ id: db.me, admin: !g.members.some(m => m.admin) });
      save(); return wait({ group: g.id, name: g.name });
    },
    async newGroup(name) {
      if (!name?.trim()) throw new Error("name_required");
      const g = { id: uid(), name: name.trim(), code: code(), home: false, members: [{ id: meId(), admin: true }] };
      db.groups.push(g); save(); return wait(g.id);
    },
    async newLink(id) { const g = db.groups.find(x => x.id === id); if (!admin(g)) throw new Error("not_allowed"); g.code = code(); save(); return wait(g.code); },
    async renameGroup(id, name) { const g = db.groups.find(x => x.id === id); if (!admin(g)) throw new Error("not_allowed"); g.name = name.trim(); save(); },
    async makeAdmin(id, person) { const g = db.groups.find(x => x.id === id); if (!admin(g)) throw new Error("not_allowed"); g.members.find(m => m.id === person).admin = true; save(); },
    async leaveGroup(id) {
      const me = meId();
      if (db.groups.filter(g => g.members.some(m => m.id === me)).length <= 1) throw new Error("last_group");
      const g = db.groups.find(x => x.id === id);
      g.members = g.members.filter(m => m.id !== me);
      if (!g.members.length && !g.home) db.groups = db.groups.filter(x => x !== g);
      else if (g.members.length && !g.members.some(m => m.admin)) g.members[0].admin = true;
      save();
    },
    async sendFeedback(kind, body, context) {
      if ((body || "").trim().length < 3) throw new Error("feedback_short");
      db.feedback = db.feedback || [];
      const f = { id: uid(), kind, body: body.trim(), context, person: db.me || null, status: "new", reply: null, at: new Date().toISOString() };
      db.feedback.unshift(f); save(); return wait(f.id);
    },
    async myFeedback() { return wait((db.feedback || []).filter(f => f.person && f.person === meId())); }
  };
}
