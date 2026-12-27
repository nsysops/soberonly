alter table beta_private.dashboard add column community_open boolean not null default true;
alter function beta_private.community(text,jsonb) rename to removal_core;
revoke all on function beta_private.removal_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); desired boolean; data jsonb;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op='switch' and params->>'name'='community_open' then
  perform 1 from public.membership m join public.profiles p using(user_id) where m.user_id=me and m.is_active and m.founder for update of m;
  if not found then raise exception 'Founder required';end if;
  if jsonb_typeof(params->'enabled') is distinct from 'boolean' or params->>'confirm' is distinct from 'yes' then raise exception 'Invalid switch';end if;
  desired:=(params->>'enabled')::boolean;
  update beta_private.dashboard set community_open=desired where singleton and community_open<>desired;
  if not found then raise exception 'Reload required';end if;
  insert into beta_private.moderation_log(actor,operation) values(me,case when desired then 'resume_community' else 'pause_community' end);
  return 'true'::jsonb;
 elsif op='community_status' then
  if not exists(select from public.membership where user_id=me and is_active) then raise exception 'Profile required';end if;
  return jsonb_build_object('open',exists(select from beta_private.dashboard where singleton and community_open));
 elsif op in ('send','comment','request','accept','crew','invite','join','outing','edit_outing','reserve','propose','agree','available') then
  perform 1 from beta_private.dashboard where singleton and community_open for share;
  if not found then raise exception 'Community paused';end if;
 elsif op='dashboard' then
  data:=beta_private.removal_core(op,params);
  return data||jsonb_build_object('database_bytes',pg_catalog.pg_database_size(pg_catalog.current_database()),
    'community_changed',(select max(created) from beta_private.moderation_log where operation in ('resume_community','pause_community')));
 end if;
 return beta_private.removal_core(op,params);
end$$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
