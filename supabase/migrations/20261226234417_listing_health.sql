-- Organizer status contains only registered source identifiers. A check of notices does not verify every weekly slot.
create table beta_private.source_checks(
 source text primary key check(source in ('aa','na','river','parks','books','library','race','cr')),
 attempted timestamptz not null, succeeded timestamptz, result text not null check(result in ('ok','unavailable','uncertain')),
 failures int not null default 0, successes int not null default 0, retry_after timestamptz not null);
create table beta_private.alerts(
 person uuid primary key references public.membership on delete cascade, seen bigint not null);
alter table beta_private.source_checks enable row level security;
alter table beta_private.alerts enable row level security;
revoke all on beta_private.source_checks,beta_private.alerts from public,anon,authenticated,service_role;
alter table public.calendar_entries add column saved_at timestamptz not null default now();
alter table public.official_updates add column change_no bigint not null default 0,add column changed_at timestamptz;
alter table beta_private.releases add column adjustment text;
create function beta_private.source_result(src text,outcome text) returns boolean language plpgsql security invoker set search_path='' as $$
declare t timestamptz:=clock_timestamp();
begin
 perform 1 from beta_private.dashboard where imports for update;
 if not found then raise exception 'Imports paused';end if;
 insert into beta_private.source_checks as c(source,attempted,succeeded,result,failures,successes,retry_after)
 values(src,t,case when outcome='ok' then t end,outcome,case when outcome='ok' then 0 else 1 end,case when outcome='ok' then 1 else 0 end,t+interval '23 hours')
 on conflict(source) do update set attempted=t,result=outcome,
 succeeded=case when outcome='ok' then t else c.succeeded end,
 failures=case when outcome='ok' then 0 else c.failures+1 end,
 successes=c.successes+case when outcome='ok' then 1 else 0 end,
 retry_after=t+case when outcome='ok' then interval '23 hours' when c.failures>=2 then interval '95 hours' when c.failures=1 then interval '47 hours' else interval '23 hours' end
 where t>=c.retry_after;
 return found;
end $$;
revoke all on function beta_private.source_result(text,text) from public,anon,authenticated,service_role;

-- The existing singleton lock serializes imports. Assign a monotonic revision for each material change.
create or replace function beta_private.sync_organizers(batch jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare n integer:=0; r jsonb; k text; before_row jsonb; v bigint; old_link text; title text; local_day date:=(now() at time zone 'America/Chicago')::date;
begin
 perform 1 from beta_private.dashboard where imports for update;
 if not found then raise exception 'Imports paused';end if;
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>1500 then raise exception 'Invalid batch';end if;
 if exists(select 1 from jsonb_array_elements(batch) x group by x->>'type',x->>'id',case when x->>'type'='skip' then x->>'date' end having count(*)>1) then raise exception 'Duplicate record';end if;
 select coalesce(max(change_no),0) into v from public.official_updates;
 for r in select value from jsonb_array_elements(batch) loop
  k:=(r->>'type')||':'||(r->>'id')||case when r->>'type'='skip' then ':'||(r->>'date') else '' end;
  select item into before_row from public.official_updates where record_key=k;
  if before_row=r or before_row->>'checked'>r->>'checked' then continue;end if;
  if (r->>'checked')::date>local_day then raise exception 'Future check';end if;
  if beta_private.sync_active(jsonb_build_array(r))<>1 then continue;end if;
  if (before_row-'checked') is not distinct from (r-'checked') then continue;end if;
  n:=n+1;v:=v+1;
  update public.official_updates set change_no=v,changed_at=clock_timestamp() where record_key=k;
  if r->>'type'='event' and (r->>'kind'='City' or before_row->>'kind'='City') then
   old_link:=coalesce(before_row->>'url',r->>'url');title:=coalesce(before_row->>'title',r->>'title');
   update beta_private.releases set
    adjustment=case when r->>'withdrawn'='true' then 'Organizer withdrew an activity. Check the original source.' else 'An organizer listing changed. Check dates and details.' end,
    state=case when state='draft' then 'skip' else state end,
    changed=clock_timestamp(),revision=case when state='sending' then revision else revision+1 end
   where state in ('draft','sent','sending','check') and slot>=local_day-60 and
     (strpos(body,old_link)>0 or strpos(body,r->>'url')>0 or (length(title)>=8 and strpos(lower(body),lower(title))>0));
  end if;
 end loop;
 update beta_private.dashboard set checked=clock_timestamp(),last_change=n;
 return n;
end$$;

alter function beta_private.community(text,jsonb) rename to plans_core;
revoke all on function beta_private.plans_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); owner_role boolean; v bigint; last_seen bigint; result jsonb;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op not in ('alerts','enable_alerts','disable_alerts','ack_alerts','dashboard','review_adjustment','draft') then return beta_private.plans_core(op,params);end if;
 select founder into owner_role from public.membership where user_id=me and is_active;
 if not found then raise exception 'Profile required';end if;
 if op in ('dashboard','review_adjustment','draft') then
  if not owner_role then raise exception 'Founder required';end if;
  if op='review_adjustment' then
   update beta_private.releases set adjustment=null,revision=revision+1,changed=clock_timestamp()
    where slot=(params->>'slot')::date and revision=(params->>'revision')::integer and adjustment is not null and state<>'sending';
   if not found then raise exception 'Reload required';end if;
   return 'true'::jsonb;
  end if;
  if op='draft' and exists(select from beta_private.releases where slot=(params->>'slot')::date and adjustment is not null) then raise exception 'Review change first';end if;
  result:=beta_private.plans_core(op,params);
  if op='draft' then return result;end if;
  return result||jsonb_build_object('sources',(select coalesce(jsonb_agg(to_jsonb(c) order by source),'[]') from beta_private.source_checks c),
   'adjustments',(select coalesce(jsonb_agg(to_jsonb(r) order by slot desc),'[]') from beta_private.releases r where adjustment is not null),
   'recent',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select record_key,item->>'type' as kind,changed_at from public.official_updates where change_no>0 order by change_no desc limit 10) q));
 end if;
 select coalesce(max(change_no),0) into v from public.official_updates;
 if op='enable_alerts' then
  insert into beta_private.alerts values(me,v) on conflict do nothing;
 elsif op='disable_alerts' then
  delete from beta_private.alerts where person=me;
 elsif op='ack_alerts' then
  update beta_private.alerts set seen=greatest(seen,least(v,(params->>'revision')::bigint)) where person=me;
 end if;
 select seen into last_seen from beta_private.alerts where person=me;
 if not found then return '{"enabled":false,"items":[]}'::jsonb;end if;
 return jsonb_build_object('enabled',true,'revision',v,'items',(select coalesce(jsonb_agg(jsonb_build_object('key',u.record_key,'item',u.item) order by change_no desc),'[]')
   from public.official_updates u where u.change_no>last_seen and u.change_no<=v and exists(
    select from public.calendar_entries e where e.user_id=me and e.category in ('date','weekly') and e.reference_id=u.item->>'id' and e.saved_at<=u.changed_at
    and (u.item->>'type'<>'skip' or (case when e.category='weekly' then e.local_day<=(u.item->>'date')::date else e.local_day=(u.item->>'date')::date end))
   )));
end $$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
