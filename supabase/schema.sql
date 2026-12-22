-- Movie tracker database (version 1)
-- Lives in the same Supabase project as the family wishlist: every table and
-- function here starts with mt_ and never touches the wishlist's wl_ ones.
-- Run in Supabase (safe to run again, it keeps your data):
--   SQL Editor -> New query -> paste this whole file -> change the code on the last line -> Run.
--
-- How access works (same idea as the wishlist)
--  * Each device has an anonymous Supabase session ("Allow anonymous sign-ins"
--    must be on under Authentication; the wishlist already needs it).
--  * The household code, a name and a 4-digit PIN unlock one person.
--    Wrong guesses are limited: 10 codes an hour per session, 5 PINs per person
--    before a 15 minute pause.
--  * Tables are locked (row level security, no policies). The app only calls the
--    mt_* functions below, which check who is asking.
--  * Everyone in the household sees each other's seen / not seen marks and ratings:
--    that is the point (finding what nobody has seen).
--  * The movie catalog itself is a static file in the app (data/movies.json).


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
  status     text check (status in ('seen', 'unseen', 'skip')),
  rating     smallint check (rating between 1 and 10),
  want       boolean not null default false,             -- on this person's watchlist
  note       text check (note is null or char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  primary key (person_id, movie_id)
);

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

alter table public.mt_config   enable row level security;
alter table public.mt_people   enable row level security;
alter table public.mt_sessions enable row level security;
alter table public.mt_tries    enable row level security;
alter table public.mt_marks    enable row level security;
alter table public.mt_log      enable row level security;
revoke all on public.mt_config, public.mt_people, public.mt_sessions, public.mt_tries,
              public.mt_marks, public.mt_log from anon, authenticated;


-- ---------- helpers (not callable from the app) ----------
create or replace function public.mt_viewer()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select s.person_id into v from mt_sessions s where s.user_id = auth.uid();
  if v is null then raise exception 'not_joined'; end if;
  return v;
end $$;
revoke execute on function public.mt_viewer() from public, anon, authenticated;


-- ---------- joining ----------
-- These return {"error": ...} instead of raising: an exception would undo the
-- count of wrong guesses.

create or replace function public.mt_check_code(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare tr mt_tries%rowtype;
begin
  if auth.uid() is null then return 'not_signed_in'; end if;
  insert into mt_tries (user_id) values (auth.uid())
  on conflict (user_id) do update set fails = mt_tries.fails returning * into tr;
  if tr.locked_until > now() then return 'too_many'; end if;
  if exists (select 1 from mt_config c where c.key = 'household_code'
             and lower(btrim(c.value #>> '{}')) = lower(btrim(p_code))) then
    update mt_tries t set fails = 0, locked_until = null where t.user_id = auth.uid();
    return null;
  end if;
  update mt_tries t set
    fails = case when tr.fails >= 9 then 0 else tr.fails + 1 end,
    locked_until = case when tr.fails >= 9 then now() + interval '1 hour' end
  where t.user_id = auth.uid();
  return 'bad_code';
end $$;
revoke execute on function public.mt_check_code(text) from public, anon;

create or replace function public.mt_names(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e text := mt_check_code(p_code);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  return jsonb_build_object('people', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'has_pin', p.pin_hash is not null) order by lower(p.name))
    from mt_people p), '[]'::jsonb));
end $$;

-- signs this device in as a person. Without a PIN yet, p_pin becomes their PIN.
create or replace function public.mt_join(p_code text, p_person uuid, p_name text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e text := mt_check_code(p_code); who mt_people%rowtype; n text := btrim(coalesce(p_name, '')); h text;
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then return jsonb_build_object('error', 'pin_format'); end if;
  if p_person is null then
    if n = '' then return jsonb_build_object('error', 'name_required'); end if;
    insert into mt_people (name) values (n) on conflict do nothing returning * into who;
    if who.id is null then return jsonb_build_object('error', 'name_taken'); end if;
  else
    select * into who from mt_people p where p.id = p_person for update;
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

-- forgotten PIN: any member can clear one. That person is signed out everywhere
-- and chooses a new PIN, so a reset never goes unnoticed.
create or replace function public.mt_reset_pin(p_person uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mt_viewer();
  update mt_people p set pin_hash = null, pin_fails = 0, pin_locked_until = null where p.id = p_person;
  delete from mt_sessions s where s.person_id = p_person;
end $$;


-- ---------- reading ----------
create or replace function public.mt_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := mt_viewer();
begin
  return jsonb_build_object(
    'me', me,
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'avoid', p.avoid,
                'min_rt', p.min_rt, 'min_vote', p.min_vote, 'joined', p.joined) order by p.created_at)
              from mt_people p), '[]'::jsonb),
    'marks', coalesce((select jsonb_agg(jsonb_build_object('p', m.person_id, 'm', m.movie_id, 's', m.status,
                'r', m.rating, 'w', m.want, 'n', m.note))
              from mt_marks m), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'm', l.movie_id, 'd', l.watched_on, 'people', l.people)
                order by l.watched_on desc, l.created_at desc)
              from (select * from mt_log order by watched_on desc, created_at desc limit 300) l), '[]'::jsonb)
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

-- "We watched it": logs the night and marks it seen for everyone who watched.
-- Your own rating is saved too; the others rate it themselves.
create or replace function public.mt_watched(p_movie text, p_people uuid[], p_on date default current_date, p_rating int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := mt_viewer(); pid uuid; lid uuid;
begin
  if p_people is null or not (me = any(p_people)) then p_people := array_append(coalesce(p_people, '{}'), me); end if;
  if exists (select 1 from unnest(p_people) u where u not in (select id from mt_people)) then raise exception 'not_allowed'; end if;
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

create or replace function public.mt_unlog(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mt_viewer();
  delete from mt_log l where l.id = p_id;
end $$;


-- ---------- who may call what ----------
revoke execute on function public.mt_names(text), public.mt_join(text, uuid, text, text), public.mt_leave(),
  public.mt_reset_pin(uuid), public.mt_state(), public.mt_mark(text, text, int, boolean, text, boolean, boolean),
  public.mt_mark_many(jsonb), public.mt_set_prefs(text[], int, numeric), public.mt_rename(text),
  public.mt_watched(text, uuid[], date, int), public.mt_unlog(uuid) from public, anon;
grant execute on function public.mt_names(text), public.mt_join(text, uuid, text, text), public.mt_leave(),
  public.mt_reset_pin(uuid), public.mt_state(), public.mt_mark(text, text, int, boolean, text, boolean, boolean),
  public.mt_mark_many(jsonb), public.mt_set_prefs(text[], int, numeric), public.mt_rename(text),
  public.mt_watched(text, uuid[], date, int), public.mt_unlog(uuid) to authenticated;


-- ---------- household code ----------
-- Change 'change-me' before the first run. Re-running the file never overwrites a code you set.
-- Pick something hard to guess (three unrelated words): the app's address is public.
-- To change it later, run on its own:
--   update public.mt_config set value = to_jsonb('new-code'::text) where key = 'household_code';
insert into public.mt_config (key, value) values ('household_code', to_jsonb('change-me'::text))
on conflict (key) do update set value = excluded.value
where public.mt_config.value = to_jsonb('change-me'::text);
