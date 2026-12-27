-- No join with personal plans. Only joined crew members may view event details and discussion.
alter table beta_private.outings
 add column capacity smallint not null default 8 check(capacity between 2 and 20),
 add column cost text not null default 'Ask host' check(length(btrim(cost)) between 1 and 70),
 add column accessibility text not null default 'Check with host' check(length(btrim(accessibility)) between 1 and 150),
 add column revision integer not null default 1,
 add column cancelled boolean not null default false;
create table beta_private.rsvps(
 outing uuid references beta_private.outings on delete cascade,person uuid references public.membership on delete cascade,
 revision integer not null,primary key(outing,person));
create index rsvp_person on beta_private.rsvps(person);
create table beta_private.discussion(
 id uuid primary key default gen_random_uuid(),outing uuid not null references beta_private.outings on delete cascade,
 author uuid not null references public.membership on delete cascade,body text not null check(length(btrim(body)) between 1 and 600),created timestamptz not null default now());
create index discussion_outing on beta_private.discussion(outing,created desc);
create index discussion_author on beta_private.discussion(author,created desc);
alter table beta_private.rsvps enable row level security;
alter table beta_private.discussion enable row level security;
revoke all on beta_private.rsvps,beta_private.discussion from public,anon,authenticated,service_role;
create function beta_private.release_seat() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='roster' then
  delete from beta_private.rsvps s using beta_private.outings o where s.outing=o.id and s.person=old.person and o.crew=old.crew;
 else
  delete from beta_private.rsvps where person=new.user_id;
 end if;
 return null;
end$$;
revoke all on function beta_private.release_seat() from public,anon,authenticated,service_role;
create trigger release_on_leave after delete on beta_private.roster for each row execute function beta_private.release_seat();
create trigger release_on_disable after update of is_active on public.membership for each row when(not new.is_active) execute function beta_private.release_seat();

alter function beta_private.community(text,jsonb) rename to notices_core;
revoke all on function beta_private.notices_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); grp uuid; eid uuid; row_event beta_private.outings; host_id uuid; t timestamp; ct timestamp:=now() at time zone 'America/Chicago';
 amount smallint; msg text; 
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op not in ('crews','outing','edit_outing','cancel','reserve','release','discuss','comment','remove_comment','export','invite') then
  return beta_private.notices_core(op,params);
 end if;
 perform 1 from public.membership m join public.profiles p using(user_id) where user_id=me and is_active;
 if not found then raise exception 'Profile required';end if;
 if op='export' then
  return beta_private.notices_core(op,params)||jsonb_build_object('comments',(select coalesce(jsonb_agg(jsonb_build_object('body',body,'created',created)),'[]') from beta_private.discussion where author=me),
   'feedback',(select coalesce(jsonb_agg(jsonb_build_object('body',body,'created',created)),'[]') from beta_private.feedback where author=me),
   'vote',(select choice from beta_private.votes where person=me),
   'schedule_alerts',exists(select from beta_private.alerts where person=me));
 elsif op='crews' then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select g.id,g.title,g.host=me as mine,p.handle as host,r.joined,
   case when r.joined then (select coalesce(jsonb_agg(to_jsonb(o)||jsonb_build_object(
    'going',g.host=me or exists(select from beta_private.rsvps s where s.outing=o.id and s.person=me and s.revision=o.revision),
    'reserved',1+(select count(*) from beta_private.rsvps s where s.outing=o.id and s.revision=o.revision)
   ) order by o.starts),'[]') from beta_private.outings o where o.crew=g.id and o.starts>=ct and (not o.cancelled or params->>'version'='2')) else '[]'::jsonb end as outings
   from beta_private.roster r join beta_private.crews g on r.crew=g.id join public.profiles p on p.user_id=g.host
   where r.person=me and (g.host=me or beta_private.connected(me,g.host)) order by g.title)q);
 end if;
 if op in ('invite','outing') then
  grp:=(params->>'crew')::uuid;
  perform 1 from beta_private.crews where id=grp and host=me for update;
  if not found then raise exception 'Host required';end if;
  if op='invite' then
   if (select count(*) from beta_private.roster where crew=grp)>=20 then raise exception 'Crew full';end if;
   return beta_private.notices_core(op,params);
  end if;
 else
  eid:=(params->>'outing')::uuid;
  select o.* into row_event from beta_private.outings o where o.id=eid and o.starts>ct and not o.cancelled for update;
  if not found then raise exception 'Outing unavailable';end if;
  grp:=row_event.crew;
  select g.host into host_id from beta_private.crews g join beta_private.roster r on g.id=r.crew where r.person=me and r.joined and g.id=grp and (g.host=me or beta_private.connected(me,g.host)) for update of r;
  if not found then raise exception 'Outing unavailable';end if;
  if op in ('cancel','edit_outing') and host_id<>me then raise exception 'Host required';end if;
  if op in ('edit_outing','reserve') and row_event.revision is distinct from (params->>'revision')::integer then raise exception 'Outing changed';end if;
 end if;
 if op in ('outing','edit_outing') then
  t:=(params->>'starts')::timestamp;
  amount:=coalesce((params->>'capacity')::smallint,8);
  if t is null or t<=ct or t>ct+interval '1 year' or ((t at time zone 'America/Chicago') at time zone 'America/Chicago')<>t or ((t at time zone 'America/Chicago')-interval '1 hour') at time zone 'America/Chicago'=t then raise exception 'Check plan time';end if;
  if op='outing' then
   insert into beta_private.outings(crew,title,place,starts,capacity,cost,accessibility)
    values(grp,btrim(params->>'title'),btrim(params->>'place'),t,amount,coalesce(nullif(btrim(params->>'cost'),''),'Ask host'),coalesce(nullif(btrim(params->>'accessibility'),''),'Check with host'));
  else
   update beta_private.outings set title=btrim(params->>'title'),place=btrim(params->>'place'),starts=t,capacity=amount,
    cost=btrim(params->>'cost'),accessibility=btrim(params->>'accessibility'),revision=revision+1 where id=eid;
   delete from beta_private.rsvps where outing=eid;
  end if;
 elsif op='cancel' then
  update beta_private.outings set cancelled=true,revision=revision+1 where id=eid;
  delete from beta_private.rsvps where outing=eid;
 elsif op='reserve' and host_id<>me then
  if exists(select from beta_private.rsvps where outing=eid and person=me) then return 'true'::jsonb;end if;
  if (select count(*) from beta_private.rsvps where outing=eid)>=row_event.capacity-1 then raise exception 'Outing full';end if;
  insert into beta_private.rsvps values(eid,me,row_event.revision);
 elsif op='release' then
  delete from beta_private.rsvps where outing=eid and person=me;
 elsif op='discuss' then
  return (select coalesce(jsonb_agg(to_jsonb(q) order by q.created,q.id),'[]') from (
    select d.id,d.author,p.handle,d.body,d.created,d.author=me as mine,(d.author=me or host_id=me) as removable
    from beta_private.discussion d join public.profiles p on p.user_id=d.author join public.membership m on m.user_id=d.author
    join beta_private.roster r on r.crew=grp and r.person=d.author and r.joined
    where d.outing=eid and m.is_active and not exists(select from beta_private.blocks b where (b.actor=me and b.target=d.author) or (b.actor=d.author and b.target=me))
    and not exists(select from beta_private.mutes u where u.actor=me and u.target=d.author)
    order by d.created desc,d.id desc limit 100) q);
 elsif op='comment' then
  perform 1 from public.membership where user_id=me and is_active for update;
  if not found then raise exception 'Profile required';end if;
  msg:=btrim(params->>'body');
  if (select count(*) from beta_private.discussion where author=me and created>now()-interval '1 minute')>=10
    or exists(select from beta_private.discussion where author=me and lower(body)=lower(msg) and created>now()-interval '1 minute') then raise exception 'Try later';end if;
  if lower(msg) ~ '(kill[[:space:]]+yourself|i[[:space:]]+will[[:space:]]+(kill|hurt)[[:space:]]+you|send[[:space:]]+me[[:space:]]+your[[:space:]]+password)' then raise exception 'Unsafe content';end if;
  insert into beta_private.discussion(outing,author,body)values(eid,me,msg);
 elsif op='remove_comment' then
  delete from beta_private.discussion where outing=eid and id=(params->>'id')::uuid and (author=me or host_id=me);
  if not found then raise exception 'Unavailable';end if;
 else raise exception 'Unavailable';end if;
 return 'true'::jsonb;
end$$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
