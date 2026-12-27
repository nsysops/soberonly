-- No direct social table access, even for authenticated clients.
alter table public.profiles add column discoverable boolean not null default false;
create table beta_private.contacts(
 sender uuid references public.membership on delete cascade, recipient uuid references public.membership on delete cascade,
 accepted boolean not null default false, primary key(sender,recipient),check(sender<>recipient));
create unique index one_contact on beta_private.contacts(least(sender,recipient),greatest(sender,recipient));
create index contacts_received on beta_private.contacts(recipient);
create table beta_private.blocks(
 actor uuid references public.membership on delete cascade, target uuid references public.membership on delete cascade,
 primary key(actor,target),check(actor<>target));
create index blocks_received on beta_private.blocks(target);
create table beta_private.letters(
 id uuid primary key default gen_random_uuid(), sender uuid not null references public.membership on delete cascade,
 recipient uuid not null references public.membership on delete cascade,body text not null check(char_length(btrim(body)) between 1 and 1000),created timestamptz default now());
create index dm_pair on beta_private.letters(sender,recipient,created desc);
create index dm_inbox on beta_private.letters(recipient,created desc);
create table beta_private.crews(id uuid primary key default gen_random_uuid(),host uuid not null references public.membership on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 60));
create index host_crews on beta_private.crews(host);
create table beta_private.roster(crew uuid references beta_private.crews on delete cascade,person uuid references public.membership on delete cascade,
 joined boolean default false not null,primary key(crew,person));
create index roster_person on beta_private.roster(person);
create table beta_private.outings(id uuid primary key default gen_random_uuid(),crew uuid not null references beta_private.crews on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 90),place text not null check(char_length(btrim(place)) between 1 and 150),
 starts timestamp not null);
create index crew_plans on beta_private.outings(crew,starts);
create table beta_private.flags(id uuid primary key default gen_random_uuid(), reporter uuid references public.membership on delete set null,
 target uuid references public.membership on delete set null,reason text not null check(char_length(btrim(reason)) between 1 and 600),
 created timestamptz default now(),resolved timestamptz);
create index reporter_flags on beta_private.flags(reporter);
create index reported_flags on beta_private.flags(target);
do $$declare t text;begin
 foreach t in array array['contacts','blocks','letters','crews','roster','outings','flags'] loop
 execute format('alter table beta_private.%I enable row level security',t);
 execute format('revoke all on beta_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end$$;

create function beta_private.connected(a uuid,b uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from beta_private.contacts where accepted and ((sender=a and recipient=b) or (sender=b and recipient=a)))
 and not exists(select from beta_private.blocks where (actor=a and target=b) or (actor=b and target=a))
 and exists(select from public.membership where user_id=b and is_active)
$$;
revoke all on function beta_private.connected(uuid,uuid) from public,anon,authenticated;

create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); other uuid:=(params->>'person')::uuid; grp uuid:=(params->>'crew')::uuid;
 handle_query text:=lower(btrim(params->>'search')); admin boolean; obj uuid; owner_id uuid;
begin
 if me is null then raise exception 'Sign in required';end if;
 select m.founder into admin from public.membership m join auth.users u on m.user_id=u.id
 where m.user_id=me and m.is_active and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
 if not found or not exists(select from public.profiles where user_id=me) then raise exception 'Profile required';end if;
 if other=me then raise exception 'Invalid target';end if;
 if op='report' then
  if not exists(select from public.profiles where user_id=other) then raise exception 'Unavailable';end if;
  if (select count(*) from beta_private.flags where reporter=me and created>now()-interval '1 hour')>=10 then raise exception 'Try later';end if;
  insert into beta_private.flags(reporter,target,reason)values(me,other,btrim(params->>'reason'));
 elsif op='review' and admin then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select f.id,p.handle,f.reason,f.created,f.target from beta_private.flags f left join public.profiles p on p.user_id=f.target where f.resolved is null order by created limit 100)q);
 elsif op='resolve' and admin then
  update beta_private.flags set resolved=now() where id=(params->>'flag')::uuid and resolved is null;
 elsif op='suspend' and admin then
  update public.membership set is_active=false where user_id=other and not founder and exists(select from beta_private.flags f where f.target=other and f.resolved is null and f.id=(params->>'flag')::uuid);
  if not found then raise exception 'Unavailable';end if;
 elsif op='block' or op='disconnect' then
  if op='block' then insert into beta_private.blocks values(me,other) on conflict do nothing;end if;
  delete from beta_private.contacts where (sender=me and recipient=other) or (sender=other and recipient=me);
  delete from beta_private.roster r using beta_private.crews g where g.id=r.crew and ((g.host=other and r.person=me) or (g.host=me and r.person=other));
 elsif op='unblock' then
  delete from beta_private.blocks where actor=me and target=other;
 elsif op='blocked' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',b.target,'handle',p.handle)),'[]') from beta_private.blocks b left join public.profiles p on b.target=p.user_id where b.actor=me);
 elsif op='people' then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (
   select p.user_id as id,p.handle,p.display_name,p.city,p.bio,p.interests,
   case when c.accepted then 'friend' when c.sender=me then 'sent' when c.recipient=me then 'incoming' else 'new' end as relation,
   m.founder as founder, (m.founding_member and p.show_badges and p.show_founding) as founding_member,
   (m.tester and p.show_badges and p.show_tester) as tester,(m.original_tester and not m.tester and p.show_badges and p.show_original) as original_tester,
   case when s.sobriety_date is not null and s.sharing_confirmed_at is not null and (s.sobriety_visibility='members' or (s.sobriety_visibility='friends' and c.accepted))
   then case when s.display_mode='date' then 'Since '||s.sobriety_date::text else ((now() at time zone 'America/Chicago')::date-s.sobriety_date)::text||' days sober' end end as milestone
   from public.profiles p join public.membership m using(user_id) left join public.member_preferences s using(user_id)
   left join beta_private.contacts c on (c.sender=me and c.recipient=p.user_id) or (c.sender=p.user_id and c.recipient=me)
   where p.user_id<>me and m.is_active and not exists(select from beta_private.blocks b where (b.actor=me and b.target=p.user_id) or (b.target=me and b.actor=p.user_id))
   and ((coalesce(handle_query,'')='' and c.sender is not null) or
   (char_length(handle_query)>=2 and (p.discoverable or c.accepted) and (p.handle=handle_query or lower(p.city)=handle_query or handle_query=any(p.interests))))
   order by p.handle limit 100)q);
 elsif op='request' then
  if not exists(select from public.profiles p join public.membership m using(user_id) where p.user_id=other and p.discoverable and m.is_active)
   or exists(select from beta_private.blocks where (actor=me and target=other) or (actor=other and target=me))
   or (select count(*) from beta_private.contacts where sender=me and not accepted)>=25 then raise exception 'Unavailable';end if;
  insert into beta_private.contacts(sender,recipient)values(me,other);
 elsif op='accept' then
  update beta_private.contacts set accepted=true where sender=other and recipient=me and not accepted and exists(select from public.membership where user_id=other and is_active);
  if not found then raise exception 'No request';end if;
 elsif op in ('send','thread','invite') then
  perform 1 from beta_private.contacts where accepted and ((sender=me and recipient=other) or (sender=other and recipient=me)) for update;
  if not found or not beta_private.connected(me,other) then raise exception 'Friend required';end if;
  if op='send' then
   if (select count(*) from beta_private.letters where sender=me and created>now()-interval '1 minute')>=30 then raise exception 'Try later';end if;
   insert into beta_private.letters(sender,recipient,body)values(me,other,btrim(params->>'body'));
  elsif op='thread' then
   return (select coalesce(jsonb_agg(to_jsonb(q) order by q.created,q.id),'[]') from (select id,body,sender=me as mine,created from beta_private.letters where (sender=me and recipient=other) or (sender=other and recipient=me) order by created desc,id desc limit 100)q);
  else
   if not exists(select from beta_private.crews where id=grp and host=me) then raise exception 'Host required';end if;
   insert into beta_private.roster(crew,person)values(grp,other) on conflict do nothing;
  end if;
 elsif op='crew' then
  insert into beta_private.crews(host,title)values(me,btrim(params->>'title')) returning id into obj;
  insert into beta_private.roster values(obj,me,true);
 elsif op='join' then
  update beta_private.roster r set joined=true from beta_private.crews g where r.crew=grp and g.id=grp and r.person=me and beta_private.connected(me,g.host);
  if not found then raise exception 'Invitation required';end if;
 elsif op='leave' then
  delete from beta_private.roster where crew=grp and person=me and not exists(select from beta_private.crews where id=grp and host=me);
 elsif op='outing' then
  if not exists(select from beta_private.crews where id=grp and host=me) then raise exception 'Host required';end if;
  insert into beta_private.outings(crew,title,place,starts)values(grp,btrim(params->>'title'),btrim(params->>'place'),(params->>'starts')::timestamp);
 elsif op='cancel' then
  delete from beta_private.outings o using beta_private.crews g where o.id=(params->>'outing')::uuid and g.id=o.crew and g.host=me;
 elsif op='crews' then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select g.id,g.title,g.host=me as mine,p.handle as host,r.joined,
   case when r.joined then (select coalesce(jsonb_agg(to_jsonb(o) order by o.starts),'[]') from beta_private.outings o where o.crew=g.id and o.starts>=now() at time zone 'America/Chicago') else '[]'::jsonb end as outings
   from beta_private.roster r join beta_private.crews g on r.crew=g.id join public.profiles p on p.user_id=g.host
   where r.person=me and (g.host=me or beta_private.connected(me,g.host)) order by g.title)q);
 elsif op='export' then
  return jsonb_build_object('profile',(select to_jsonb(p) from public.profiles p where p.user_id=me),
  'preferences',(select to_jsonb(s) from public.member_preferences s where s.user_id=me),
  'calendar',(select jsonb_agg(to_jsonb(d)-'user_id') from public.calendar_entries d where d.user_id=me),
  'sent_messages',(select jsonb_agg(jsonb_build_object('body',l.body,'created',l.created)) from beta_private.letters l where l.sender=me),
  'created_crews',(select jsonb_agg(g.title) from beta_private.crews g where g.host=me),
  'created_outings',(select jsonb_agg(to_jsonb(o)-'crew') from beta_private.outings o join beta_private.crews g on g.id=o.crew where g.host=me));
 elsif op='request_deletion' and not admin and params->>'confirmation'='DELETE' then
  insert into beta_private.flags(reporter,target,reason)values(me,me,'Account deletion requested');
  update public.membership set is_active=false where user_id=me;
 else raise exception 'Unsupported action';end if;
 return 'true'::jsonb;
end $$;
create function public.member_action(op text,params jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select beta_private.community(op,params)$$;
revoke all on function beta_private.community(text,jsonb),public.member_action(text,jsonb) from public,anon,authenticated;
grant execute on function beta_private.community(text,jsonb),public.member_action(text,jsonb) to authenticated;
