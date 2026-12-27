alter table beta_private.flags add column category text not null default 'other' check(category in ('urgent','harassment','spam','privacy','other','deletion'));
create table beta_private.mutes(actor uuid references public.membership on delete cascade,target uuid references public.membership on delete cascade,primary key(actor,target),check(actor<>target));
create index muted_account on beta_private.mutes(target);
create table beta_private.appeals(id uuid primary key default gen_random_uuid(),person uuid not null references public.membership on delete cascade,reason text not null check(length(btrim(reason)) between 1 and 600),created timestamptz not null default now(),decision text check(decision in ('restore','uphold')),decided timestamptz);
create index appeals_person on beta_private.appeals(person,created);
create unique index appeal_open on beta_private.appeals(person) where decided is null;
create table beta_private.moderation_log(id uuid primary key default gen_random_uuid(),actor uuid references public.membership on delete set null,subject uuid references public.membership on delete set null,operation text not null,ticket uuid,created timestamptz default now());
create index moderation_subject on beta_private.moderation_log(subject);
create index moderation_actor on beta_private.moderation_log(actor);
create table beta_private.moderators(person uuid primary key references public.membership on delete cascade,expires timestamptz not null);
do $$declare t text;begin
 foreach t in array array['mutes','appeals','moderation_log','moderators'] loop
 execute format('alter table beta_private.%I enable row level security',t);
 execute format('revoke all on beta_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end$$;
create or replace function beta_private.community(op text,params jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); other uuid:=(params->>'person')::uuid; ticket uuid:=(params->>'flag')::uuid;
 owner_role boolean; active boolean; helper boolean; result jsonb; typ text:=coalesce(params->>'category','other');
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 select m.founder,m.is_active into owner_role,active from public.membership m where m.user_id=me;
 if not found then raise exception 'Profile required';end if;
 if op in ('appeal','appeal_status') and not active and not owner_role then
  perform 1 from public.membership where user_id=me and not is_active for update;
  if not found or exists(select from beta_private.flags where reporter=me and target=me)
   or not exists(select from beta_private.moderation_log where subject=me and operation='suspend') then raise exception 'Unavailable';end if;
  if op='appeal_status' then
   return coalesce((select to_jsonb(coalesce(decision,'pending')) from beta_private.appeals where person=me and (decided is null or decided>now()-interval '7 days') order by created desc limit 1),'"eligible"'::jsonb);
  end if;
  if exists(select from beta_private.appeals where person=me and (decided is null or decided>now()-interval '7 days')) then raise exception 'Try later';end if;
  insert into beta_private.appeals(person,reason) values(me,btrim(params->>'reason'));
  return 'true'::jsonb;
 end if;
 if not active or not exists(select from public.profiles where user_id=me) then raise exception 'Profile required';end if;
 if other=me then raise exception 'Invalid target';end if;
 helper:=exists(select from beta_private.moderators where person=me and expires>now());
 if op='safety_status' then
  return jsonb_build_object('reviewer',owner_role or helper,'urgent',case when owner_role or helper then (select count(*) from beta_private.flags where resolved is null and category='urgent' and (owner_role or target<>me)) end);
 elsif op='review' and (owner_role or helper) then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (
   select f.id,p.handle,f.reason,f.created,f.target,f.category,(f.reporter=f.target and f.target is not null) as deletion,m.is_active
   from beta_private.flags f left join public.profiles p on p.user_id=f.target left join public.membership m on m.user_id=f.target
   where f.resolved is null and (owner_role or (f.reporter<>f.target and f.target<>me and not m.founder))
   order by (f.category='urgent') desc,f.created limit 100)q);
 elsif op='appeals' and owner_role then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select a.id,p.handle,a.reason,a.created from beta_private.appeals a join public.profiles p on p.user_id=a.person where a.decided is null order by a.created limit 100)q);
 elsif op in ('restore','uphold') and owner_role then
  update beta_private.appeals set decision=op,decided=now() where id=ticket and decided is null returning person into other;
  if not found then raise exception 'Unavailable';end if;
  if op='restore' then
   update public.membership set is_active=true where user_id=other and not founder and not is_active
   and not exists(select from beta_private.flags where reporter=other and target=other);
   if not found then raise exception 'Unavailable';end if;
  end if;
  insert into beta_private.moderation_log(actor,subject,operation,ticket) values(me,other,op,ticket);
  return 'true'::jsonb;
 elsif op in ('resolve','suspend') and owner_role then
  perform 1 from beta_private.flags where id=ticket and resolved is null for update;
  if not found then raise exception 'Unavailable';end if;
  if op='suspend' and exists(select from beta_private.flags where id=ticket and reporter=target) then raise exception 'Unavailable';end if;
  result:=beta_private.community_core(op,params);
  insert into beta_private.moderation_log(actor,subject,operation,ticket) select me,target,op,id from beta_private.flags where id=ticket;
  if op='suspend' then delete from beta_private.moderators where person=other;end if;
  return result;
 elsif op='people' then
  result:=beta_private.community_core(op,params);
  return (select coalesce(jsonb_agg(case when m.actor is null then p.val else p.val||'{"muted":true,"unread":0}'::jsonb end order by m.actor is not null,p.pos),'[]') from jsonb_array_elements(result) with ordinality p(val,pos) left join beta_private.mutes m on m.actor=me and m.target=(p.val->>'id')::uuid);
 elsif op in ('mute','unmute') then
  perform 1 from beta_private.contacts where accepted and ((sender=me and recipient=other) or (sender=other and recipient=me)) for update;
  if not found or not beta_private.connected(me,other) then raise exception 'Friend required';end if;
  if op='mute' then insert into beta_private.mutes values(me,other) on conflict do nothing;
  else delete from beta_private.mutes where actor=me and target=other;end if;
  return 'true'::jsonb;
 elsif op in ('block','disconnect') then
  result:=beta_private.community_core(op,params);
  delete from beta_private.mutes where (actor=me and target=other) or (actor=other and target=me);
  return result;
 elsif op='report' then
  perform 1 from public.membership where user_id=me for update;
  if typ='deletion' or not exists(select from public.profiles where user_id=other) then raise exception 'Unavailable';end if;
  if (select count(*) from beta_private.flags where reporter=me and created>now()-interval '1 hour')>=10 then raise exception 'Try later';end if;
  insert into beta_private.flags(reporter,target,reason,category) values(me,other,btrim(params->>'reason'),typ);
  return 'true'::jsonb;
 elsif op='send' then
  perform 1 from public.membership where user_id=me and is_active for update;
  if lower(params->>'body') ~ '(kill[[:space:]]+yourself|i[[:space:]]+will[[:space:]]+(kill|hurt)[[:space:]]+you|send[[:space:]]+me[[:space:]]+your[[:space:]]+password)' then raise exception 'Unsafe content';end if;
  if exists(select from beta_private.letters where sender=me and created>now()-interval '60 seconds' and lower(btrim(body))=lower(btrim(params->>'body')) group by sender having count(*)>=2) then raise exception 'Try later';end if;
 end if;
 return beta_private.community_core(op,params);
end $$;
