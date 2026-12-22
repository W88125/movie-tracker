-- Reviewing feedback sent from the app (Me -> Send feedback, or the 💬 button).
-- Run in Supabase: SQL Editor -> New query. Read-only unless you run the update lines.

-- 1. What's new
select f.created_at::date as day, f.kind, coalesce(p.name, '(not signed in)') as who, f.body,
       f.context->>'view' as screen, f.context->>'device' as device, f.context->'errors' as errors, f.id
from public.mt_feedback f left join public.mt_people p on p.id = f.person_id
where f.status = 'new'
order by f.created_at desc;

-- 2. Everything, newest first
-- select f.created_at, f.kind, f.status, coalesce(p.name, '-') as who, f.body, f.reply
-- from public.mt_feedback f left join public.mt_people p on p.id = f.person_id order by f.created_at desc;

-- 3. Update one (the sender sees the status and reply under Me -> Send feedback)
--    status: new | planned | done | wontfix
-- update public.mt_feedback set status = 'planned', reply = 'Good idea, coming soon', updated_at = now()
-- where id = 'PASTE-ID';
