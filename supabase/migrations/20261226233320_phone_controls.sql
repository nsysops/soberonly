create table beta_private.dashboard(
 singleton boolean primary key default true check(singleton),
 imports boolean not null default true, posting boolean not null default true, invitations boolean not null default true,
 checked timestamptz, last_change integer, quota_used integer check(quota_used between 0 and 10),quota_checked timestamptz);
insert into beta_private.dashboard(singleton)values(true);
create table beta_private.feedback(id uuid primary key default gen_random_uuid(),author uuid references public.membership on delete cascade,body text not null check(length(btrim(body)) between 1 and 600),created timestamptz default now(),closed boolean not null default false);
create index feedback_author on beta_private.feedback(author,created);
create table beta_private.votes(person uuid primary key references public.membership on delete cascade,choice text not null check(choice in ('Activities','Crews','Travel','Reminders')));
create table beta_private.releases(
 slot date primary key,body text not null check(length(btrim(body)) between 1 and 1800),state text not null default 'draft' check(state in ('draft','skip','sending','sent','check')),revision integer not null default 1,link text,topic text,changed timestamptz not null default now());
create unique index released_topic on beta_private.releases(topic) where state in ('sending','sent','check');
do $$declare t text;begin
 foreach t in array array['dashboard','feedback','votes','releases'] loop
 execute format('alter table beta_private.%I enable row level security',t);
 execute format('revoke all on beta_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end$$;
alter function beta_private.sync_organizers(jsonb) rename to sync_active;
create function beta_private.sync_organizers(batch jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 perform 1 from beta_private.dashboard where imports for update;
 if not found then raise exception 'Imports paused';end if;
 n:=beta_private.sync_active(batch);
 update beta_private.dashboard set checked=clock_timestamp(),last_change=n;
 return n;
end$$;
revoke all on function beta_private.sync_organizers(jsonb) from public,anon,authenticated,service_role;

alter function beta_private.community(text,jsonb) rename to safety_core;
revoke all on function beta_private.safety_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); own boolean; early boolean; entry record; item uuid; flag text:=params->>'name';slot_day date; local_day date:=(now() at time zone 'America/Chicago')::date;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op not in ('dashboard','switch','grant_code','cancel_code','recognition','feedback','vote','feedback_done','draft','finish_testing') then return beta_private.safety_core(op,params);end if;
 select founder,founding_member or tester or original_tester into own,early from public.membership m join public.profiles p using(user_id) where m.user_id=me and m.is_active for update of m;
 if not found then raise exception 'Profile required';end if;
 if op='feedback' then
  if (select count(*) from beta_private.feedback where author=me and created>now()-interval '1 hour')>=5 then raise exception 'Try later';end if;
  insert into beta_private.feedback(author,body) values(me,btrim(params->>'body'));
 elsif op='vote' and early then
  insert into beta_private.votes(person,choice) values(me,params->>'choice') on conflict(person) do update set choice=excluded.choice;
 elsif op='recognition' then
  if early or own or coalesce(params->>'code','')!~'^[a-f0-9]{64}$' then raise exception 'Invalid code';end if;
  update beta_private.invitations i set redeemed_at=now() from beta_private.enrollment e,auth.users u where e.invite_id=i.id and u.id=me and not e.owner_setup and i.founding and i.redeemed_at is null and i.revoked_at is null and i.expires_at>clock_timestamp() and i.proof=extensions.digest((params->>'code')||':'||lower(btrim(u.email)),'sha256') returning i.id into item;
  if not found then raise exception 'Invalid code';end if;
  update public.membership set founding_member=true,tester=true where user_id=me;
 elsif not own then raise exception 'Founder required';
 elsif op='dashboard' then
  return jsonb_build_object('settings',(select to_jsonb(d) from beta_private.dashboard d),
   'urgent',(select count(*) from beta_private.flags where resolved is null and category='urgent'),
   'reports',(select count(*) from beta_private.flags where resolved is null),
   'appeals',(select count(*) from beta_private.appeals where decided is null),
   'reviewers',(select count(*) from beta_private.moderators r join public.membership m on r.person=m.user_id where r.expires>now() and m.is_active),
   'codes',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'expires',i.expires_at) order by i.issued_at desc),'[]') from beta_private.invitations i join beta_private.enrollment e on e.invite_id=i.id where not e.owner_setup and i.founding and i.redeemed_at is null and i.revoked_at is null and i.expires_at>now()),
   'testers',(select coalesce(jsonb_agg(jsonb_build_object('id',p.user_id,'handle',p.handle)),'[]') from public.profiles p join public.membership m using(user_id) where m.tester and m.is_active and not m.founder),
   'votes',(select jsonb_object_agg(v.choice,v.n) from (select choice,count(*) n from beta_private.votes group by choice)v),
   'notes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from(select id,body,created from beta_private.feedback where not closed order by created limit 50)q),
   'social',(select coalesce(jsonb_agg(to_jsonb(r) order by slot),'[]') from beta_private.releases r where slot between local_day-14 and local_day+21 or state='check'));
 elsif op='switch' then
  if flag not in ('imports','posting','invitations') or jsonb_typeof(params->'enabled') is distinct from 'boolean' then raise exception 'Invalid switch';end if;
  update beta_private.dashboard set imports=case when flag='imports' then (params->>'enabled')::boolean else imports end,
    posting=case when flag='posting' then (params->>'enabled')::boolean else posting end,
    invitations=case when flag='invitations' then (params->>'enabled')::boolean else invitations end;
 elsif op='grant_code' then
  perform 1 from beta_private.dashboard where invitations for update;
  if not found or (select count(*) from beta_private.invitations where issued_at>now()-interval '24 hours')>=25 then raise exception 'Try later';end if;
  select * into entry from beta_private.issue(params->>'email',true);
  return jsonb_build_object('code',entry.invite_code,'expires',entry.valid_until,'id',entry.invite_id);
 elsif op='cancel_code' then
  update beta_private.invitations i set revoked_at=now() from beta_private.enrollment e where e.invite_id=i.id and i.id=(params->>'id')::uuid and not e.owner_setup and i.redeemed_at is null and i.revoked_at is null;
  if not found then raise exception 'Unavailable';end if;
 elsif op='finish_testing' then
  update public.membership set tester=false,original_tester=true where user_id=(params->>'id')::uuid and tester and not founder;
  if not found then raise exception 'Unavailable';end if;
 elsif op='feedback_done' then
  update beta_private.feedback set closed=true where id=(params->>'id')::uuid;
 elsif op='draft' then
  slot_day:=(params->>'slot')::date;
  if slot_day<local_day or slot_day>local_day+21 or extract(isodow from slot_day) not in (1,4) then raise exception 'Unavailable';end if;
  insert into beta_private.releases as r(slot,body,state) values(slot_day,btrim(params->>'body'),params->>'state')
  on conflict(slot) do update set body=excluded.body,state=excluded.state,changed=now(),revision=r.revision+1
   where r.state in ('draft','skip') and r.revision=(params->>'revision')::integer;
  if not found or (params->>'state') not in ('draft','skip') then raise exception 'Unavailable';end if;
 end if;
 return 'true'::jsonb;
end $$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
-- Only the trusted Page job runs this function. Neither member nor anonymous clients get direct access.
create function beta_private.page_job(op text,params jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'America/Chicago')::date; enabled boolean; r beta_private.releases; used integer;
begin
 select posting into enabled from beta_private.dashboard for update;
 select * into r from beta_private.releases where slot=d for update;
 if op='read' then return jsonb_build_object('enabled',enabled,'slot',d,'draft',to_jsonb(r));end if;
 if op='claim' then
  used:=(params->>'used')::integer;
  if not enabled or extract(isodow from d) not in (1,4) or used is null or used not between 0 and 9 or (params->>'slot')::date is distinct from d or coalesce(r.revision,0) is distinct from (params->>'revision')::integer or (r.slot is not null and r.state<>'draft') or coalesce(length(btrim(params->>'topic')),0) not between 3 and 180 then raise exception 'Posting unavailable';end if;
  update beta_private.dashboard set quota_used=used,quota_checked=now();
  insert into beta_private.releases as x(slot,body,state,topic) values(d,params->>'body','sending',params->>'topic')
    on conflict(slot) do update set body=excluded.body,state='sending',topic=excluded.topic,revision=x.revision+1,changed=now() returning * into r;
 elsif op in ('sent','check') then
  update beta_private.releases set state=op,link=case when (params->>'link')~'^https://(www[.])?facebook[.]com/' then params->>'link' end,changed=now() where slot=(params->>'slot')::date and state='sending' and revision=(params->>'revision')::integer returning * into r;
  if not found then raise exception 'No pending delivery';end if;
  if op='sent' then update beta_private.dashboard set quota_used=least(10,quota_used+1),quota_checked=now();end if;
 else raise exception 'Unsupported operation';end if;
 return to_jsonb(r);
end $$;
revoke all on function beta_private.page_job(text,jsonb) from public,anon,authenticated,service_role;
