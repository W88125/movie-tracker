-- Movie tracker database (version 5: groups with invite links, taste profiles, feedback, TV episodes, "not interested")
-- Lives in the same Supabase project as the family wishlist: every table and
-- function here starts with mt_ and never touches the wishlist's wl_ ones.
-- Run in Supabase (safe to run again, it keeps your data):
--   SQL Editor -> New query -> paste this whole file -> Run.
-- This file never sets the household code. Set it once with the line at the very end.
--
-- How access works (same idea as the wishlist)
--  * Each device has an anonymous Supabase session ("Allow anonymous sign-ins"
--    must be on under Authentication; the wishlist already needs it).
--  * A group code (the household code, or a group's invite link), a name and a
--    4-digit PIN unlock one person. Wrong guesses are limited: 10 codes an hour
--    per session, 5 PINs per person before a 15 minute pause.
--  * Groups: the household is the "Home" group. Anyone can start more groups
--    (colleagues, friends) and share an invite link. You only see the people you
--    share a group with, and only their marks, ratings and movie nights.
--  * Tables are locked (row level security, no policies). The app only calls the
--    mt_* functions below, which check who is asking.
--  * The movie and series catalogs are static files in the app (data/movies.json, data/series.json).
--    Series use the same marks as movies (their ids start with tv-); episodes are in mt_eps.


-- ---------- tables ----------
create table if not exists public.mt_config (
  key   text primary key,
  value jsonb not null
);

create table if not exists public.mt_people (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  avoid      text[] not null default '{}',             -- actors this person would rather skip
  min_rt     int not null default 50 check (min_rt between 0 and 100),       -- Rotten Tomatoes floor, %
  min_vote   numeric(3,1) not null default 5.0 check (min_vote between 0 and 10), -- TMDB floor /10 (5.0 = 2.5 stars)
  joined     boolean not null default false,
  pin_hash   text,                                     -- null = chooses a PIN at the next sign-in
  pin_fails  int not null default 0,
  pin_locked_until timestamptz,
  created_at timestamptz not null default now()
);
-- taste profile (version 2): {emoji, love:[genre letters], dislike:[...], fav:[actors/directors],
--                             era: recent|any|classic, max_runtime: minutes|null, about: text}
alter table public.mt_people add column if not exists prefs jsonb not null default '{}';
create unique index if not exists mt_people_name_key on public.mt_people (lower(btrim(name)));

create table if not exists public.mt_sessions (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  person_id  uuid not null references public.mt_people(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.mt_tries (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  fails        int not null default 0,
  locked_until timestamptz
);

-- one row per person and movie
create table if not exists public.mt_marks (
  person_id  uuid not null references public.mt_people(id) on delete cascade,
  movie_id   text not null check (movie_id ~ '^[a-z0-9-]{1,120}$'),
  status     text check (status in ('seen', 'unseen', 'skip', 'nope')),   -- skip = not sure, nope = not interested
  rating     smallint check (rating between 1 and 10),
  want       boolean not null default false,             -- on this person's watchlist
  note       text check (note is null or char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  primary key (person_id, movie_id)
);
-- version 5 adds 'nope' (not interested): upgrade the check on databases made before
alter table public.mt_marks drop constraint if exists mt_marks_status_check;
alter table public.mt_marks add constraint mt_marks_status_check check (status in ('seen', 'unseen', 'skip', 'nope'));

-- movie nights: what was watched, when, and by whom
create table if not exists public.mt_log (
  id         uuid primary key default gen_random_uuid(),
  movie_id   text not null check (movie_id ~ '^[a-z0-9-]{1,120}$'),
  watched_on date not null default current_date,
  people     uuid[] not null,
  added_by   uuid references public.mt_people(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists mt_log_date on public.mt_log (watched_on desc);

-- groups (version 2). The household is the "Home" group; its code is the household code.
create table if not exists public.mt_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  code       text not null check (char_length(btrim(code)) between 4 and 80),
  home       boolean not null default false,
  created_by uuid references public.mt_people(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists mt_groups_code_key on public.mt_groups (lower(btrim(code)));
create unique index if not exists mt_groups_one_home on public.mt_groups (home) where home;

create table if not exists public.mt_members (
  group_id  uuid not null references public.mt_groups(id) on delete cascade,
  person_id uuid not null references public.mt_people(id) on delete cascade,
  admin     boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (group_id, person_id)
);
create index if not exists mt_members_person on public.mt_members (person_id);

-- bug reports and ideas sent from the app (version 3). Only readable here, in the
-- Supabase dashboard: see supabase/feedback-review.sql. People see their own, with status and reply.
create table if not exists public.mt_feedback (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('bug', 'idea', 'other')),
  body       text not null check (char_length(btrim(body)) between 3 and 2000),
  context    jsonb not null default '{}',                -- screen, app version, device, recent errors
  person_id  uuid references public.mt_people(id) on delete set null,   -- null when sent before signing in
  user_id    uuid,                                      -- the device session, for the daily limit
  status     text not null default 'new' check (status in ('new', 'planned', 'done', 'wontfix')),
  reply      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mt_feedback_new on public.mt_feedback (status, created_at desc);

-- TV episodes watched (version 4): one row per person, series and season, with the episode numbers
create table if not exists public.mt_eps (
  person_id  uuid not null references public.mt_people(id) on delete cascade,
  show_id    text not null check (show_id ~ '^tv-[a-z0-9-]{1,120}$'),
  season     smallint not null check (season between 0 and 500),
  eps        smallint[] not null check (cardinality(eps) between 1 and 3000),
  updated_at timestamptz not null default now(),
  primary key (person_id, show_id, season)
);

alter table public.mt_config   enable row level security;
alter table public.mt_people   enable row level security;
alter table public.mt_sessions enable row level security;
alter table public.mt_tries    enable row level security;
alter table public.mt_marks    enable row level security;
alter table public.mt_log      enable row level security;
alter table public.mt_groups   enable row level security;
alter table public.mt_members  enable row level security;
alter table public.mt_feedback enable row level security;
alter table public.mt_eps      enable row level security;
revoke all on public.mt_config, public.mt_people, public.mt_sessions, public.mt_tries,
              public.mt_marks, public.mt_log, public.mt_groups, public.mt_members, public.mt_feedback, public.mt_eps from anon, authenticated;


-- ---------- helpers (not callable from the app) ----------
create or replace function public.mt_viewer()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select s.person_id into v from mt_sessions s where s.user_id = auth.uid();
  if v is null then raise exception 'not_joined'; end if;
  return v;
end $$;

-- me plus everyone who shares a group with me
create or replace function public.mt_circle(p_me uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p_me
  union
  select m2.person_id from mt_members m1 join mt_members m2 on m2.group_id = m1.group_id where m1.person_id = p_me;
$$;

create or replace function public.mt_new_code()
returns text language sql volatile as $$
  select substr(replace(gen_random_uuid()::text, '-', ''), 1, 14);
$$;

-- the group a code opens: an invite code, or the household code (its Home group is made on first use)
create or replace function public.mt_group_for(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid; hc text;
begin
  if p_code is null or btrim(p_code) = '' then return null; end if;
  select id into g from mt_groups where lower(btrim(code)) = lower(btrim(p_code));
  if g is not null then return g; end if;
  if exists (select 1 from mt_groups where home) then return null; end if;
  select value #>> '{}' into hc from mt_config where key = 'household_code';
  if hc is null or lower(btrim(hc)) in ('', 'change-me') or lower(btrim(hc)) <> lower(btrim(p_code)) then return null; end if;
  insert into mt_groups (name, code, home) values ('Home', btrim(hc), true) returning id into g;
  -- people who joined before groups existed belong to Home; the first one runs it
  insert into mt_members (group_id, person_id, admin)
  select g, p.id, row_number() over (order by p.created_at) = 1 from mt_people p
  where not exists (select 1 from mt_members m where m.person_id = p.id);
  return g;
end $$;

-- version 1 checked the household code directly; the household code now lives in the Home group
create or replace function public.mt_check_code(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare tr mt_tries%rowtype;
begin
  if auth.uid() is null then return 'not_signed_in'; end if;
  insert into mt_tries (user_id) values (auth.uid())
  on conflict (user_id) do update set fails = mt_tries.fails returning * into tr;
  if tr.locked_until > now() then return 'too_many'; end if;
  if mt_group_for(p_code) is not null then
    update mt_tries t set fails = 0, locked_until = null where t.user_id = auth.uid();
    return null;
  end if;
  update mt_tries t set
    fails = case when tr.fails >= 9 then 0 else tr.fails + 1 end,
    locked_until = case when tr.fails >= 9 then now() + interval '1 hour' end
  where t.user_id = auth.uid();
  return 'bad_code';
end $$;

revoke execute on function public.mt_viewer(), public.mt_circle(uuid), public.mt_group_for(text),
  public.mt_check_code(text), public.mt_new_code() from public, anon, authenticated;


-- ---------- joining ----------
-- These return {"error": ...} instead of raising: an exception would undo the
-- count of wrong guesses.

-- the group's name and its members, once the code is right
create or replace function public.mt_names(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e text := mt_check_code(p_code); g uuid;
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  g := mt_group_for(p_code);
  return jsonb_build_object(
    'group', (select name from mt_groups where id = g),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'has_pin', p.pin_hash is not null,
                                          'emoji', p.prefs->>'emoji') order by lower(p.name))
      from mt_people p join mt_members m on m.person_id = p.id where m.group_id = g), '[]'::jsonb));
end $$;

-- signs this device in as a person of the code's group. Without a PIN yet, p_pin becomes their PIN.
create or replace function public.mt_join(p_code text, p_person uuid, p_name text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e text := mt_check_code(p_code); who mt_people%rowtype; n text := btrim(coalesce(p_name, '')); h text; g uuid;
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  g := mt_group_for(p_code);
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then return jsonb_build_object('error', 'pin_format'); end if;
  if p_person is null then
    if n = '' then return jsonb_build_object('error', 'name_required'); end if;
    insert into mt_people (name) values (n) on conflict do nothing returning * into who;
    if who.id is null then return jsonb_build_object('error', 'name_taken'); end if;
    insert into mt_members (group_id, person_id, admin)
    values (g, who.id, not exists (select 1 from mt_members m where m.group_id = g and m.admin));
  else
    select * into who from mt_people p where p.id = p_person
       and exists (select 1 from mt_members m where m.group_id = g and m.person_id = p.id) for update;
    if who.id is null then return jsonb_build_object('error', 'not_allowed'); end if;
  end if;
  h := encode(sha256(convert_to(who.id::text || ':' || p_pin, 'UTF8')), 'hex');
  if who.pin_hash is not null then
    if who.pin_locked_until > now() then return jsonb_build_object('error', 'pin_locked'); end if;
    if who.pin_hash <> h then
      update mt_people p set
        pin_fails = case when who.pin_fails >= 4 then 0 else who.pin_fails + 1 end,
        pin_locked_until = case when who.pin_fails >= 4 then now() + interval '15 minutes' end
      where p.id = who.id;
      return jsonb_build_object('error', 'bad_pin');
    end if;
  end if;
  update mt_people p set pin_hash = h, joined = true, pin_fails = 0, pin_locked_until = null where p.id = who.id;
  insert into mt_sessions (user_id, person_id) values (auth.uid(), who.id)
  on conflict (user_id) do update set person_id = excluded.person_id, created_at = now();
  return jsonb_build_object('person', who.id);
end $$;

create or replace function public.mt_leave()
returns void language sql security definer set search_path = public as $$
  delete from mt_sessions s where s.user_id = auth.uid();
$$;

-- forgotten PIN: anyone who shares a group with that person can clear it. They are
-- signed out everywhere and choose a new PIN, so a reset never goes unnoticed.
create or replace function public.mt_reset_pin(p_person uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_person not in (select mt_circle(mt_viewer())) then raise exception 'not_allowed'; end if;
  update mt_people p set pin_hash = null, pin_fails = 0, pin_locked_until = null where p.id = p_person;
  delete from mt_sessions s where s.person_id = p_person;
end $$;

create or replace function public.mt_change_pin(p_old text, p_new text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); who mt_people%rowtype;
begin
  if p_new is null or p_new !~ '^[0-9]{4}$' then return jsonb_build_object('error', 'pin_format'); end if;
  select * into who from mt_people p where p.id = me for update;
  if who.pin_locked_until > now() then return jsonb_build_object('error', 'pin_locked'); end if;
  if who.pin_hash <> encode(sha256(convert_to(me::text || ':' || coalesce(p_old, ''), 'UTF8')), 'hex') then
    update mt_people p set
      pin_fails = case when who.pin_fails >= 4 then 0 else who.pin_fails + 1 end,
      pin_locked_until = case when who.pin_fails >= 4 then now() + interval '15 minutes' end
    where p.id = me;
    return jsonb_build_object('error', 'bad_pin');
  end if;
  update mt_people p set pin_hash = encode(sha256(convert_to(me::text || ':' || p_new, 'UTF8')), 'hex'), pin_fails = 0
  where p.id = me;
  -- other devices signed in as me must use the new PIN
  delete from mt_sessions s where s.person_id = me and s.user_id <> auth.uid();
  return '{}'::jsonb;
end $$;


-- ---------- groups ----------
-- join another group from an invite link while signed in
create or replace function public.mt_join_group(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); e text := mt_check_code(p_code); g uuid;
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  g := mt_group_for(p_code);
  insert into mt_members (group_id, person_id, admin)
  values (g, me, not exists (select 1 from mt_members m where m.group_id = g and m.admin))
  on conflict do nothing;
  return jsonb_build_object('group', g, 'name', (select name from mt_groups where id = g));
end $$;

create or replace function public.mt_new_group(p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); n text := btrim(coalesce(p_name, '')); g uuid;
begin
  if n = '' or char_length(n) > 40 then return jsonb_build_object('error', 'name_required'); end if;
  if (select count(*) from mt_groups where created_by = me) >= 10 then return jsonb_build_object('error', 'too_many_groups'); end if;
  insert into mt_groups (name, code, created_by) values (n, mt_new_code(), me) returning id into g;
  insert into mt_members (group_id, person_id, admin) values (g, me, true);
  return jsonb_build_object('group', g);
end $$;

-- admins only: a new invite code (the old link stops working). For Home this is the household code.
create or replace function public.mt_new_link(p_group uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); c text := mt_new_code();
begin
  if not exists (select 1 from mt_members m where m.group_id = p_group and m.person_id = me and m.admin) then raise exception 'not_allowed'; end if;
  update mt_groups set code = c where id = p_group;
  return c;
end $$;

create or replace function public.mt_rename_group(p_group uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); n text := btrim(coalesce(p_name, ''));
begin
  if not exists (select 1 from mt_members m where m.group_id = p_group and m.person_id = me and m.admin) then raise exception 'not_allowed'; end if;
  if n = '' or char_length(n) > 40 then raise exception 'name_required'; end if;
  update mt_groups set name = n where id = p_group;
end $$;

-- admins only: make another member admin too
create or replace function public.mt_make_admin(p_group uuid, p_person uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer();
begin
  if not exists (select 1 from mt_members m where m.group_id = p_group and m.person_id = me and m.admin) then raise exception 'not_allowed'; end if;
  update mt_members set admin = true where group_id = p_group and person_id = p_person;
end $$;

-- leave a group (not your last one). A group left empty is deleted; one left
-- without an admin gets its longest-standing member as admin.
create or replace function public.mt_leave_group(p_group uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer();
begin
  if (select count(*) from mt_members where person_id = me) <= 1 then return jsonb_build_object('error', 'last_group'); end if;
  delete from mt_members where group_id = p_group and person_id = me;
  if not exists (select 1 from mt_members where group_id = p_group) then
    delete from mt_groups where id = p_group and not home;
  elsif not exists (select 1 from mt_members where group_id = p_group and admin) then
    update mt_members set admin = true
    where group_id = p_group and person_id = (select person_id from mt_members where group_id = p_group order by joined_at limit 1);
  end if;
  return '{}'::jsonb;
end $$;


-- ---------- reading ----------
create or replace function public.mt_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := mt_viewer(); circle uuid[];
begin
  select array_agg(c) into circle from mt_circle(me) c;
  return jsonb_build_object(
    'me', me,
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'avoid', p.avoid,
                'min_rt', p.min_rt, 'min_vote', p.min_vote, 'joined', p.joined, 'prefs', p.prefs) order by p.created_at)
              from mt_people p where p.id = any(circle)), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'home', g.home, 'code', g.code,
                'admin', mm.admin, 'members', (select jsonb_agg(jsonb_build_object('id', x.person_id, 'admin', x.admin) order by x.joined_at)
                                              from mt_members x where x.group_id = g.id)) order by g.home desc, mm.joined_at)
              from mt_groups g join mt_members mm on mm.group_id = g.id and mm.person_id = me), '[]'::jsonb),
    'marks', coalesce((select jsonb_agg(jsonb_build_object('p', m.person_id, 'm', m.movie_id, 's', m.status,
                'r', m.rating, 'w', m.want, 'n', m.note))
              from mt_marks m where m.person_id = any(circle)), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'm', l.movie_id, 'd', l.watched_on,
                'people', (select jsonb_agg(u) from unnest(l.people) u where u = any(circle)))
                order by l.watched_on desc, l.created_at desc)
              from (select * from mt_log where people && circle order by watched_on desc, created_at desc limit 300) l), '[]'::jsonb),
    'eps', coalesce((select jsonb_agg(jsonb_build_object('p', e.person_id, 'm', e.show_id, 's', e.season, 'e', e.eps))
              from mt_eps e where e.person_id = any(circle)), '[]'::jsonb)
  );
end $$;


-- ---------- writing (always as yourself) ----------
-- Sets any of status / rating / want / note for the signed-in person.
-- Pass p_clear = true with nothing else to remove the movie from your marks.
create or replace function public.mt_mark(p_movie text, p_status text default null, p_rating int default null,
                                          p_want boolean default null, p_note text default null,
                                          p_clear boolean default false, p_keep boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer();
begin
  if p_clear then
    delete from mt_marks m where m.person_id = me and m.movie_id = p_movie;
    return;
  end if;
  insert into mt_marks as m (person_id, movie_id, status, rating, want, note)
  values (me, p_movie, p_status, p_rating, coalesce(p_want, false), nullif(btrim(p_note), ''))
  on conflict (person_id, movie_id) do update set
    status = case when p_keep and p_status is null then m.status else p_status end,
    rating = case when p_keep and p_rating is null then m.rating else p_rating end,
    want   = coalesce(p_want, m.want),
    note   = case when p_note is null then m.note else nullif(btrim(p_note), '') end,
    updated_at = now();
end $$;

-- TV episodes: sets the watched episodes of some seasons of one series, for the signed-in person.
-- p_seasons = {"1": [1,2,3], "2": []}: each season listed is replaced; an empty list clears it.
create or replace function public.mt_set_eps(p_show text, p_seasons jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); k text; v jsonb; list smallint[];
begin
  if p_show !~ '^tv-[a-z0-9-]{1,120}$' or jsonb_typeof(p_seasons) <> 'object'
     or (select count(*) from jsonb_object_keys(p_seasons)) > 200 then raise exception 'bad_input'; end if;
  for k, v in select * from jsonb_each(p_seasons) loop
    if k !~ '^[0-9]{1,3}$' or jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 3000 then raise exception 'bad_input'; end if;
    select array_agg(distinct x::smallint order by x::smallint) into list
      from jsonb_array_elements_text(v) x where x ~ '^[0-9]{1,4}$' and x::int between 1 and 5000;
    if list is null then
      delete from mt_eps e where e.person_id = me and e.show_id = p_show and e.season = k::smallint;
    else
      insert into mt_eps as e (person_id, show_id, season, eps) values (me, p_show, k::smallint, list)
      on conflict (person_id, show_id, season) do update set eps = excluded.eps, updated_at = now();
    end if;
  end loop;
end $$;

-- several marks at once (first import from the old swipe page): [{"m": id, "s": status, "r": rating}]
create or replace function public.mt_mark_many(p_marks jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); x jsonb; n int := 0;
begin
  if jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) > 2000 then raise exception 'bad_input'; end if;
  for x in select * from jsonb_array_elements(p_marks) loop
    insert into mt_marks as m (person_id, movie_id, status, rating)
    values (me, x->>'m', x->>'s', (x->>'r')::smallint)
    on conflict (person_id, movie_id) do update set
      status = coalesce(excluded.status, m.status), rating = coalesce(excluded.rating, m.rating), updated_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.mt_set_prefs(p_avoid text[], p_min_rt int, p_min_vote numeric)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer();
begin
  if coalesce(array_length(p_avoid, 1), 0) > 50 then raise exception 'too_many'; end if;
  update mt_people p set
    avoid = coalesce((select array_agg(distinct btrim(a)) from unnest(p_avoid) a where btrim(a) <> '' and char_length(a) <= 60), '{}'),
    min_rt = greatest(0, least(100, coalesce(p_min_rt, 50))),
    min_vote = greatest(0, least(10, coalesce(p_min_vote, 5)))
  where p.id = me;
end $$;

-- taste profile: only known keys are kept, each checked
create or replace function public.mt_set_profile(p_prefs jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); clean jsonb := '{}'; k text; rt int;
begin
  if jsonb_typeof(p_prefs) <> 'object' or length(p_prefs::text) > 4000 then raise exception 'bad_input'; end if;
  if char_length(coalesce(p_prefs->>'emoji', '')) between 1 and 8 then
    clean := clean || jsonb_build_object('emoji', p_prefs->>'emoji');
  end if;
  -- genre letters, as in data/movies.json
  foreach k in array array['love', 'dislike'] loop
    if jsonb_typeof(p_prefs->k) = 'array' then
      clean := clean || jsonb_build_object(k, coalesce((select jsonb_agg(distinct v) from jsonb_array_elements_text(p_prefs->k) v
                                                        where v ~ '^[A-Z]$'), '[]'::jsonb));
    end if;
  end loop;
  -- favourite actors and directors
  if jsonb_typeof(p_prefs->'fav') = 'array' then
    clean := clean || jsonb_build_object('fav', coalesce((select jsonb_agg(distinct btrim(v)) from
      (select v from jsonb_array_elements_text(p_prefs->'fav') v limit 30) s where btrim(v) <> '' and char_length(v) <= 60), '[]'::jsonb));
  end if;
  if p_prefs->>'era' in ('recent', 'any', 'classic') then clean := clean || jsonb_build_object('era', p_prefs->>'era'); end if;
  if jsonb_typeof(p_prefs->'max_runtime') = 'number' then
    rt := (p_prefs->>'max_runtime')::numeric::int;
    if rt between 60 and 300 then clean := clean || jsonb_build_object('max_runtime', rt); end if;
  end if;
  if char_length(btrim(coalesce(p_prefs->>'about', ''))) between 1 and 200 then
    clean := clean || jsonb_build_object('about', btrim(p_prefs->>'about'));
  end if;
  update mt_people p set prefs = clean where p.id = me;
end $$;

create or replace function public.mt_rename(p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); n text := btrim(coalesce(p_name, ''));
begin
  if n = '' or char_length(n) > 40 then return jsonb_build_object('error', 'name_required'); end if;
  if exists (select 1 from mt_people p where lower(btrim(p.name)) = lower(n) and p.id <> me) then
    return jsonb_build_object('error', 'name_taken');
  end if;
  update mt_people p set name = n where p.id = me;
  return '{}'::jsonb;
end $$;

-- "We watched it": logs the night and marks it seen for everyone who watched
-- (only people you share a group with). Your own rating is saved too.
create or replace function public.mt_watched(p_movie text, p_people uuid[], p_on date default current_date, p_rating int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); pid uuid; lid uuid;
begin
  if p_people is null or not (me = any(p_people)) then p_people := array_append(coalesce(p_people, '{}'), me); end if;
  if exists (select 1 from unnest(p_people) u where u not in (select mt_circle(me))) then raise exception 'not_allowed'; end if;
  insert into mt_log (movie_id, watched_on, people, added_by) values (p_movie, coalesce(p_on, current_date), p_people, me)
  returning id into lid;
  foreach pid in array p_people loop
    insert into mt_marks as m (person_id, movie_id, status, want)
    values (pid, p_movie, 'seen', false)
    on conflict (person_id, movie_id) do update set status = 'seen', want = false, updated_at = now();
  end loop;
  if p_rating is not null then
    update mt_marks m set rating = p_rating where m.person_id = me and m.movie_id = p_movie;
  end if;
  return lid;
end $$;

-- remove a movie night you were part of (the seen marks stay)
create or replace function public.mt_unlog(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer();
begin
  delete from mt_log l where l.id = p_id and me = any(l.people);
end $$;


-- ---------- feedback ----------
-- works signed in or not (a "can't sign in" report matters too); 10 a day per device
create or replace function public.mt_send_feedback(p_kind text, p_body text, p_context jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid; b text := btrim(coalesce(p_body, '')); c jsonb := coalesce(p_context, '{}'); fid uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  select s.person_id into me from mt_sessions s where s.user_id = auth.uid();
  if p_kind not in ('bug', 'idea', 'other') then return jsonb_build_object('error', 'bad_kind'); end if;
  if char_length(b) < 3 then return jsonb_build_object('error', 'feedback_short'); end if;
  if (select count(*) from mt_feedback f where f.user_id = auth.uid() and f.created_at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('error', 'feedback_limit');
  end if;
  if jsonb_typeof(c) <> 'object' or length(c::text) > 4000 then c := '{}'; end if;
  insert into mt_feedback (kind, body, context, person_id, user_id)
  values (p_kind, left(b, 2000), c, me, auth.uid()) returning id into fid;
  return jsonb_build_object('id', fid);
end $$;

-- what I sent, with its status and any reply
create or replace function public.mt_my_feedback()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := mt_viewer();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'body', f.body, 'status', f.status,
      'reply', f.reply, 'at', f.created_at) order by f.created_at desc)
    from (select * from mt_feedback f where f.person_id = me order by f.created_at desc limit 30) f), '[]');
end $$;


-- ---------- who may call what ----------
do $$
declare f text;
begin
  foreach f in array array[
    'mt_names(text)', 'mt_join(text, uuid, text, text)', 'mt_leave()', 'mt_reset_pin(uuid)', 'mt_change_pin(text, text)',
    'mt_join_group(text)', 'mt_new_group(text)', 'mt_new_link(uuid)', 'mt_rename_group(uuid, text)', 'mt_make_admin(uuid, uuid)',
    'mt_leave_group(uuid)', 'mt_state()', 'mt_mark(text, text, int, boolean, text, boolean, boolean)', 'mt_mark_many(jsonb)',
    'mt_set_prefs(text[], int, numeric)', 'mt_set_profile(jsonb)', 'mt_rename(text)', 'mt_watched(text, uuid[], date, int)',
    'mt_unlog(uuid)', 'mt_send_feedback(text, text, jsonb)', 'mt_my_feedback()', 'mt_set_eps(text, jsonb)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;


-- ---------- household code (run once, on its own) ----------
-- The household code opens the Home group. Set it once with this line, replacing
-- TYPE-YOUR-CODE-HERE (keep the quotes). Pick something hard to guess, such as three
-- unrelated words: the app's address is public. Capitals don't matter.
--
--   insert into public.mt_config (key, value) values ('household_code', to_jsonb('TYPE-YOUR-CODE-HERE'::text))
--   on conflict (key) do update set value = excluded.value;
--
-- Once someone has signed in with it, it lives in the Home group. To change it then, use
-- "New link" on the Home group in the app (Me -> Groups), or run:
--   update public.mt_groups set code = 'new-code' where home;
