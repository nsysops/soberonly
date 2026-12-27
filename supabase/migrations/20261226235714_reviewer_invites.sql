create table beta_private.reviewer_offers(
 person uuid primary key references public.membership on delete cascade,
 sponsor uuid not null references public.membership on delete cascade,
 expires timestamptz not null, check(person<>sponsor));
create index reviewer_sponsor on beta_private.reviewer_offers(sponsor);
alter table beta_private.reviewer_offers enable row level security;
revoke all on beta_private.reviewer_offers from public,anon,authenticated,service_role;
create function beta_private.clear_review_role() returns trigger language plpgsql security definer set search_path='' as $$
declare who uuid;
begin
 if tg_table_name='contacts' then
  if exists(select 1 from public.membership where user_id=old.sender and founder) then who:=old.recipient;
  elsif exists(select 1 from public.membership where user_id=old.recipient and founder) then who:=old.sender;
  else return null;end if;
 else who:=new.user_id;end if;
 delete from beta_private.reviewer_offers where person=who or sponsor=who;
 delete from beta_private.moderators where person=who;
 return null;
end$$;
revoke all on function beta_private.clear_review_role() from public,anon,authenticated,service_role;
create trigger end_review_disconnect after delete on beta_private.contacts for each row execute function beta_private.clear_review_role();
create trigger end_review_disabled after update of is_active on public.membership for each row when(not new.is_active) execute function beta_private.clear_review_role();
alter function beta_private.community(text,jsonb) rename to editor_core;
revoke all on function beta_private.editor_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); own boolean; target_id uuid; sponsor_id uuid; info jsonb;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op not in ('review_staff','offer_review','accept_review','end_review','safety_status') then return beta_private.editor_core(op,params);end if;
 select founder into own from public.membership m join public.profiles p using(user_id) where user_id=me and is_active;
 if not found then raise exception 'Profile required';end if;
 if op='safety_status' then
  info:=beta_private.editor_core(op,params);
  return info||jsonb_build_object('offered',(select expires from beta_private.reviewer_offers where person=me and expires>now()),
   'until',(select expires from beta_private.moderators where person=me and expires>now()));
 elsif op='review_staff' and own then
  return (select coalesce(jsonb_agg(to_jsonb(q) order by q.handle),'[]') from (
   select p.user_id as id,p.handle,a.expires as offered,r.expires as accepted
   from public.profiles p join public.membership m using(user_id)
   left join beta_private.reviewer_offers a on a.person=p.user_id and a.expires>now()
   left join beta_private.moderators r on r.person=p.user_id and r.expires>now()
   where not m.founder and m.is_active and (beta_private.connected(me,p.user_id) or a.person is not null or r.person is not null)
  ) q);
 elsif op='offer_review' and own and params->>'confirm'='yes' then
  target_id:=(params->>'person')::uuid;
  perform 1 from public.membership where user_id=me for update;
  perform 1 from beta_private.contacts where accepted and ((sender=me and recipient=target_id) or (recipient=me and sender=target_id)) for update;
  if not found or not beta_private.connected(me,target_id) or exists(select from beta_private.moderators where expires>now())
    or exists(select from beta_private.reviewer_offers where expires>now()) then raise exception 'Reviewer unavailable';end if;
  insert into beta_private.reviewer_offers values(target_id,me,now()+interval '72 hours')
   on conflict(person) do update set sponsor=excluded.sponsor,expires=excluded.expires;
 elsif op='accept_review' and not own and params->>'confirm'='yes' then
  select sponsor into sponsor_id from beta_private.reviewer_offers where person=me and expires>now();
  perform 1 from beta_private.contacts where accepted and ((sender=me and recipient=sponsor_id) or (recipient=me and sender=sponsor_id)) for update;
  if not found or not beta_private.connected(me,sponsor_id) or not exists(select from public.membership where user_id=sponsor_id and founder and is_active) then raise exception 'Reviewer unavailable';end if;
  delete from beta_private.reviewer_offers where person=me and sponsor=sponsor_id and expires>now();
  if not found then raise exception 'Reviewer unavailable';end if;
  insert into beta_private.moderators values(me,now()+interval '30 days') on conflict(person) do update set expires=excluded.expires;
  target_id:=me;
 elsif op='end_review' then
  target_id:=case when own then (params->>'person')::uuid else me end;
  delete from beta_private.reviewer_offers where person=target_id;
  if not found then
   delete from beta_private.moderators where person=target_id;
   if not found then raise exception 'Reviewer unavailable';end if;
  end if;
 else raise exception 'Unavailable';end if;
 insert into beta_private.moderation_log(actor,subject,operation) values(me,target_id,op);
 return 'true'::jsonb;
end$$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
