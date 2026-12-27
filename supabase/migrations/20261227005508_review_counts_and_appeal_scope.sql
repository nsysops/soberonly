-- Replace the existing private routine without changing its caller or exposing any new operations.
create or replace function beta_private.safety_core(op text,params jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); other uuid:=(params->>'person')::uuid; ticket uuid:=(params->>'flag')::uuid;
 suspended_at timestamptz; appeal_state text;
 owner_role boolean; active boolean; helper boolean; result jsonb; typ text:=coalesce(params->>'category','other');
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 select m.founder,m.is_active into owner_role,active from public.membership m where m.user_id=me;
 if not found then raise exception 'Profile required';end if;
 if op in ('appeal','appeal_status') and not active and not owner_role then
  perform 1 from public.membership where user_id=me and not is_active for update;
  if not found or exists(select from beta_private.flags where reporter=me and target=me) then raise exception 'Unavailable';end if;
  select max(created) into suspended_at from beta_private.moderation_log where subject=me and operation='suspend';
  if suspended_at is null then raise exception 'Unavailable';end if;
  -- A restoration closes its case. Only a pending appeal or a recent upheld
  -- decision for this suspension can block a new appeal.
  select coalesce(a.decision,'pending') into appeal_state
    from beta_private.appeals a where a.person=me and (a.decided is null or
      (a.created>=suspended_at and a.decision='uphold' and a.decided>now()-interval '7 days'))
    order by (a.decided is null) desc,a.created desc limit 1;
  if op='appeal_status' then return to_jsonb(coalesce(appeal_state,'eligible'));end if;
  if appeal_state is not null then raise exception 'Try later';end if;
  insert into beta_private.appeals(person,reason) values(me,btrim(params->>'reason'));
  return 'true'::jsonb;
 end if;
 if not active or not exists(select from public.profiles where user_id=me) then raise exception 'Profile required';end if;
 if other=me then raise exception 'Invalid target';end if;
 helper:=exists(select from beta_private.moderators where person=me and expires>now());
 if op='safety_status' then
  return jsonb_build_object('reviewer',owner_role or helper,'urgent',case when owner_role or helper then (
   select count(*) from beta_private.flags f left join public.membership m on m.user_id=f.target
   where f.resolved is null and f.category='urgent' and (owner_role or (f.reporter<>f.target and f.target<>me and not m.founder))
  ) end);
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
revoke all on function beta_private.safety_core(text,jsonb) from public,anon,authenticated,service_role;
