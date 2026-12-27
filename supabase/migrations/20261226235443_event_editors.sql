-- A verified account may propose changes only for its assigned public activity.
create table beta_private.partners(
 id uuid primary key default gen_random_uuid(),person uuid not null references public.membership on delete cascade,
 event_key text not null references public.official_updates(record_key) on delete cascade,
 source_url text not null,requested timestamptz not null default now(),approved timestamptz,expires timestamptz,revoked timestamptz,
 proposal jsonb,base jsonb,revision integer not null default 1,unique(person,event_key));
create index partner_event on beta_private.partners(event_key);
alter table beta_private.partners enable row level security;
revoke all on beta_private.partners from public,anon,authenticated,service_role;
alter table public.official_updates add column organizer_reviewed timestamptz;

-- Protect a same-day reviewed update from an older automatic mirror. The next day's confirmed source may supersede it.
create function beta_private.protect_review() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.organizer_reviewed is not null and new.item-'checked' is distinct from old.item-'checked' then
  if new.item->>'checked'<=old.item->>'checked' then raise exception 'Reconcile organizer change';end if;
  new.organizer_reviewed:=null;
 end if;
 return new;
end$$;
revoke all on function beta_private.protect_review() from public,anon,authenticated,service_role;
create trigger respect_review before update of item on public.official_updates for each row execute function beta_private.protect_review();
create function beta_private.end_partner() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update beta_private.partners set revoked=now(),proposal=null,base=null,revision=revision+1 where person=new.user_id and revoked is null;
 return null;
end$$;
revoke all on function beta_private.end_partner() from public,anon,authenticated,service_role;
create trigger end_editor_access after update of is_active on public.membership for each row when (not new.is_active) execute function beta_private.end_partner();
alter function beta_private.community(text,jsonb) rename to events_core;
revoke all on function beta_private.events_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); owner_role boolean; k text; x beta_private.partners; listing jsonb; change jsonb;
 today date:=(now() at time zone 'America/Chicago')::date;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op not in ('organizers','claim_event','approve_editor','revoke_editor','propose_edit','publish_edit','reject_edit') then return beta_private.events_core(op,params);end if;
 select founder into owner_role from public.membership m join public.profiles p using(user_id) where user_id=me and is_active;
 if not found then raise exception 'Profile required';end if;
 if op='organizers' then
  return jsonb_build_object('listings',(select coalesce(jsonb_agg(u.item order by u.item->>'date'),'[]') from public.official_updates u
   where u.item->>'type'='event' and u.item->>'kind'='City' and (u.item->>'endDate')::date>=today),
   'requests',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (
   select a.id,a.event_key,a.source_url,p.handle,a.revision,a.requested,a.expires,a.proposal,u.item,
    case when a.source_url<>u.item->>'url' or a.expires<=now() then 'expired' when a.approved is null then 'pending' else 'verified' end as status
   from beta_private.partners a join public.profiles p on p.user_id=a.person join public.official_updates u on u.record_key=a.event_key
   where (a.person=me or owner_role) and a.revoked is null order by a.requested desc limit 100)q));
 elsif op='claim_event' and not owner_role then
  perform 1 from public.membership where user_id=me and is_active for update;
  if not found or (select count(*) from beta_private.partners where person=me and requested>now()-interval '1 day')>=4 then raise exception 'Try later';end if;
  k:='event:'||(params->>'event');
  select item into listing from public.official_updates where record_key=k and item->>'type'='event' and item->>'kind'='City' and (item->>'endDate')::date>=today;
  if not found then raise exception 'Unavailable';end if;
  insert into beta_private.partners as a(person,event_key,source_url) values(me,k,listing->>'url')
  on conflict(person,event_key) do update set source_url=excluded.source_url,requested=now(),approved=null,expires=null,revoked=null,proposal=null,base=null,revision=a.revision+1
   where a.expires<=now() or a.source_url<>excluded.source_url or a.revoked<now()-interval '7 days';
  if not found then raise exception 'Already requested';end if;
  return 'true'::jsonb;
 end if;
 select * into x from beta_private.partners where id=(params->>'id')::uuid and revoked is null and (owner_role or person=me) for update;
 if not found or x.revision is distinct from (params->>'revision')::integer then raise exception 'Reload required';end if;
 if op='revoke_editor' then
  update beta_private.partners set revoked=now(),proposal=null,base=null,revision=revision+1 where id=x.id;
  return 'true'::jsonb;
 end if;
 if op='reject_edit' and owner_role then
  update beta_private.partners set proposal=null,base=null,revision=revision+1 where id=x.id;
  return 'true'::jsonb;
 end if;
 if op='publish_edit' then perform 1 from beta_private.dashboard for update;end if;
 select item into listing from public.official_updates where record_key=x.event_key and item->>'url'=x.source_url and item->>'kind'='City' and (item->>'endDate')::date>=today for update;
 if not found or not exists(select from public.membership where user_id=x.person and is_active) then raise exception 'Event unavailable';end if;
 if op='approve_editor' and owner_role and x.person<>me and x.approved is null and params->>'verified'='yes' then
  update beta_private.partners set approved=now(),expires=now()+interval '90 days',revision=revision+1 where id=x.id;
 elsif x.expires is null or x.expires<=now() then raise exception 'Verification required';
 elsif op='propose_edit' and x.person=me then
  change:=params->'changes';
  if jsonb_typeof(change) is distinct from 'object' or change-array['date','time','endDate','end','place','address','note','withdrawn']<>'{}'
   or not (change?&array['date','time','endDate','end','place','address','note','withdrawn'])
   or exists(select from jsonb_each(change) e where e.key<>'withdrawn' and jsonb_typeof(e.value)<>'string')
   or jsonb_typeof(change->'withdrawn')<>'boolean' or change::text~'[<>]' 
   or change->>'date'!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' or change->>'endDate'!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
   or (change->>'date')::date<today or (change->>'endDate')::date<(change->>'date')::date
   or change->>'time'!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' or change->>'end'!~'^(([01][0-9]|2[0-3]):[0-5][0-9])?$'
   or (change->>'date'=change->>'endDate' and change->>'end'<>'' and change->>'end'<change->>'time')
   or length(btrim(change->>'place')) not between 1 and 130 or length(change->>'address')>180 or length(change->>'note')>360
   or exists(select from jsonb_each_text(change) e where e.value~'[[:cntrl:]]')
   then raise exception 'Invalid event details';end if;
  if (listing||change)=listing then raise exception 'No changes';end if;
  update beta_private.partners set proposal=change,base=listing,revision=revision+1 where id=x.id;
 elsif op='publish_edit' and owner_role and x.person<>me and x.proposal is not null and params->>'verified'='yes' then
  if x.base-'checked' is distinct from listing-'checked' then raise exception 'Listing changed';end if;
  update public.official_updates set organizer_reviewed=null where record_key=x.event_key;
  if beta_private.sync_organizers(jsonb_build_array(listing||x.proposal||jsonb_build_object('checked',today)))<>1 then raise exception 'Listing changed';end if;
  update public.official_updates set organizer_reviewed=clock_timestamp() where record_key=x.event_key;
  update beta_private.partners set proposal=null,base=null,revision=revision+1 where id=x.id;
 else raise exception 'Unavailable';end if;
 return 'true'::jsonb;
end$$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
