-- Separate, short-lived consent. Never reference personal calendar rows.
create table beta_private.availability(
 person uuid primary key references public.membership on delete cascade,
 activity text not null check(activity in ('Coffee','Walk','Games','Food','Something else')),
 area text not null check(area in ('Central Omaha','North Omaha','South Omaha','West Omaha','Downtown','Omaha area')),
 until_at timestamptz not null
);
create table beta_private.companions(
 id uuid primary key default gen_random_uuid(),sender uuid not null references public.membership on delete cascade,
 recipient uuid not null references public.membership on delete cascade, check(sender<>recipient),
 area text not null check(area in ('Central Omaha','North Omaha','South Omaha','West Omaha','Downtown','Omaha area')),
 destination text not null check(length(btrim(destination)) between 2 and 140),
 starts timestamptz not null,until_at timestamptz not null check(until_at>starts and until_at<=starts+interval '6 hours'),
 agreed boolean not null default false
);
create index companion_in on beta_private.companions(recipient,until_at);
create index companion_out on beta_private.companions(sender,until_at);
create unique index companion_pair on beta_private.companions(least(sender,recipient),greatest(sender,recipient)) where not agreed;
alter table beta_private.availability enable row level security;
alter table beta_private.companions enable row level security;
revoke all on beta_private.availability,beta_private.companions from public,anon,authenticated,service_role;
create function beta_private.clear_temporary() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='contacts' then
  delete from beta_private.companions where (sender=old.sender and recipient=old.recipient) or (sender=old.recipient and recipient=old.sender);
 else
  delete from beta_private.availability where person=new.user_id;
  delete from beta_private.companions where sender=new.user_id or recipient=new.user_id;
 end if;
 return null;
end$$;
revoke all on function beta_private.clear_temporary() from public,anon,authenticated,service_role;
create trigger clear_companions after delete on beta_private.contacts for each row execute function beta_private.clear_temporary();
create trigger clear_disabled after update of is_active on public.membership for each row when (not new.is_active) execute function beta_private.clear_temporary();

alter function beta_private.community(text,jsonb) rename to controls_core;
revoke all on function beta_private.controls_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); other uuid; item uuid; start_time timestamptz; finish timestamptz; today date:=(now() at time zone 'America/Chicago')::date;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op not in ('shared_plans','available','hide_status','propose','agree','withdraw') then return beta_private.controls_core(op,params);end if;
 perform 1 from public.membership join public.profiles using(user_id) where user_id=me and is_active for update of membership;
 if not found then raise exception 'Profile required';end if;
 delete from beta_private.availability where person=me and until_at<=now();
 delete from beta_private.companions where (sender=me or recipient=me) and (until_at<=now() or (not agreed and starts<=now()));
 if op='shared_plans' then
  return jsonb_build_object(
   'mine',(select to_jsonb(a)-'person' from beta_private.availability a where a.person=me and a.until_at>now()),
   'friends',(select coalesce(jsonb_agg(jsonb_build_object('id',a.person,'handle',p.handle,'area',area,'activity',activity,'until_at',until_at) order by until_at),'[]')
    from beta_private.availability a join public.profiles p on p.user_id=a.person
    where a.until_at>now() and beta_private.connected(me,a.person) and not exists(select from beta_private.mutes m where m.actor=me and m.target=a.person)),
   'plans',(select coalesce(jsonb_agg(to_jsonb(q) order by q.starts),'[]') from (
    select c.id,c.sender=me as mine,p.handle,p.user_id as person,c.agreed,c.area,c.starts,c.until_at,
     case when agreed or c.sender=me then destination end as destination
    from beta_private.companions c join public.profiles p on p.user_id=case when c.sender=me then c.recipient else c.sender end
    where (c.sender=me or c.recipient=me) and c.until_at>now() and (agreed or c.starts>now()) and beta_private.connected(me,p.user_id)
   )q));
 elsif op='available' then
  if coalesce(params->>'until','')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Choose a later time';end if;
  finish:=(today+(params->>'until')::time) at time zone 'America/Chicago';
  if finish<=now() then raise exception 'Choose a later time';end if;
  insert into beta_private.availability values(me,params->>'activity',params->>'area',finish)
  on conflict(person) do update set activity=excluded.activity,area=excluded.area,until_at=excluded.until_at;
 elsif op='hide_status' then delete from beta_private.availability where person=me;
 elsif op='withdraw' then
  delete from beta_private.companions where id=(params->>'id')::uuid and (sender=me or recipient=me);
 else
  if coalesce(params->>'consent','')<>'yes' then raise exception 'Consent required';end if;
  if op='agree' then
   item:=(params->>'id')::uuid;
   select sender into other from beta_private.companions where id=item and recipient=me and not agreed and starts>now();
  else other:=(params->>'person')::uuid;end if;
  perform 1 from beta_private.contacts where accepted and ((sender=me and recipient=other) or (recipient=me and sender=other)) for update;
  if not found or not beta_private.connected(me,other) then raise exception 'Friend required';end if;
  if op='agree' then
   update beta_private.companions set agreed=true where id=item and recipient=me and not agreed and starts>now();
   if not found then raise exception 'Unavailable';end if;
  else
   if coalesce(params->>'starts','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' or coalesce(params->>'hours','') not in ('1','2','3','4','5','6') then raise exception 'Check plan time';end if;
   start_time:=(params->>'starts')::timestamp at time zone 'America/Chicago';
   if start_time<=now() or start_time>now()+interval '30 days' or to_char(start_time at time zone 'America/Chicago','YYYY-MM-DD"T"HH24:MI')<>params->>'starts'
     or ((start_time-interval '1 hour') at time zone 'America/Chicago')=(start_time at time zone 'America/Chicago') then raise exception 'Check plan time';end if;
   if (select count(*) from beta_private.companions where sender=me)>=15 then raise exception 'Try later';end if;
   insert into beta_private.companions(sender,recipient,area,destination,starts,until_at) values(me,other,params->>'area',btrim(params->>'destination'),start_time,start_time+make_interval(hours=>(params->>'hours')::integer));
  end if;
 end if;
 return 'true'::jsonb;
end$$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
