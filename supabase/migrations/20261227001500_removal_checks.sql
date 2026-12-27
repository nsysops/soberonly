-- Keep the account identifier while a deletion request is pending. Ordinary flag
-- foreign keys are cleared automatically when the provider account is removed.
alter table beta_private.flags add column removal_account uuid;
update beta_private.flags set category='deletion',removal_account=target
 where reporter=target and target is not null and resolved is null;
create unique index one_pending_removal on beta_private.flags(removal_account) where removal_account is not null;
alter function beta_private.community(text,jsonb) rename to options_core;
revoke all on function beta_private.options_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); outval jsonb; job beta_private.flags%rowtype; subject_id uuid; status text;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op='appeal_status' and exists(select from beta_private.flags where removal_account=me and resolved is null) then
  return '"removal_pending"'::jsonb;
 elsif op='request_deletion' then
  perform 1 from public.membership where user_id=me and is_active and not founder for update;
  if not found or params->>'confirmation' is distinct from 'DELETE' then raise exception 'Unavailable';end if;
  outval:=beta_private.options_core(op,params);
  update beta_private.flags set category='deletion',removal_account=me where reporter=me and target=me and resolved is null;
  if not found then raise exception 'Unavailable';end if;
  return outval;
 elsif op='export' then
  outval:=beta_private.options_core(op,params);
  return outval||jsonb_build_object(
   'registration',(select to_jsonb(w)-'user_id' from beta_private.web_registration w where user_id=me),
   'availability',(select to_jsonb(a)-'person' from beta_private.availability a where person=me and until_at>now()),
   'plans_offered',(select coalesce(jsonb_agg(to_jsonb(c)-'sender'-'recipient'-'id'),'[]') from beta_private.companions c where sender=me and until_at>now()),
   'reserved_outings',(select coalesce(jsonb_agg(to_jsonb(r)-'person'),'[]') from beta_private.rsvps r where person=me),
   'appeals',(select coalesce(jsonb_agg(to_jsonb(a)-'person'-'id'),'[]') from beta_private.appeals a where person=me),
   'reports_submitted',(select coalesce(jsonb_agg(to_jsonb(f)-'id'-'target'-'reporter'-'removal_account'),'[]') from beta_private.flags f where reporter=me),
   'organizer_requests',(select coalesce(jsonb_agg(to_jsonb(p)-'person'-'id'-'base'),'[]') from beta_private.partners p where person=me));
 elsif op='safety_status' then
  outval:=beta_private.options_core(op,params);
  if exists(select from public.membership where user_id=me and founder and is_active) then
   return outval||jsonb_build_object('removals',(select count(*) from beta_private.flags where category='deletion' and resolved is null));
  end if;
  return outval;
 elsif op='review' then
  outval:=beta_private.options_core(op,params);
  return (select coalesce(jsonb_agg(case when x.val->>'category'='deletion' then x.val||'{"deletion":true}'::jsonb else x.val end order by x.pos),'[]')
   from jsonb_array_elements(outval) with ordinality x(val,pos));
 elsif op in ('removal_check','close_removal','resolve','suspend') then
  perform 1 from public.membership m join public.profiles p using(user_id) where user_id=me and m.is_active and m.founder;
  if not found then raise exception 'Founder required';end if;
  select * into job from beta_private.flags where id=(params->>'flag')::uuid and resolved is null for update;
  if not found then raise exception 'Unavailable';end if;
  if op in ('resolve','suspend') then
   if job.category='deletion' then raise exception 'Removal check required';end if;
   return beta_private.options_core(op,params);
  end if;
  subject_id:=job.removal_account;
  if job.category<>'deletion' or subject_id is null or subject_id=me then raise exception 'Unavailable';end if;
  if exists(select from beta_private.flags where id<>job.id and resolved is null and (reporter=subject_id or target=subject_id)) then
   status:='review';
  elsif job.reporter=subject_id and job.target=subject_id and exists(
    select from public.membership m join auth.users u on u.id=m.user_id where m.user_id=subject_id and not m.founder and not m.is_active and u.deleted_at is null) then
   status:='pending';
  elsif job.reporter is null and job.target is null
   and not exists(select from auth.users where id=subject_id)
   and not exists(select from auth.sessions where user_id=subject_id)
   and not exists(select from public.membership where user_id=subject_id)
   and not exists(select from public.profiles where user_id=subject_id)
   and not exists(select from public.member_preferences where user_id=subject_id)
   and not exists(select from public.calendar_entries where user_id=subject_id)
   and not exists(select from beta_private.web_registration where user_id=subject_id)
   then status:='removed';
  else status:='hold';end if;
  if op='removal_check' then
   return jsonb_build_object('state',status,'account',case when status='pending' then subject_id end,'created',job.created);
  end if;
  if status<>'removed' or params->>'confirm' is distinct from 'verified' then raise exception 'Removal check required';end if;
  update beta_private.flags set resolved=now(),removal_account=null where id=job.id;
  insert into beta_private.moderation_log(actor,operation,ticket) values(me,'removal_verified',job.id);
  return 'true'::jsonb;
 end if;
 return beta_private.options_core(op,params);
end$$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
