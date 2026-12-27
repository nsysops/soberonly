-- Enforce live sessions for sensitive member state, including after local logout.
create function beta_private.live_session() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select 1 from auth.sessions s join auth.users u on u.id=s.user_id
   where s.id=nullif(auth.jwt()->>'session_id','')::uuid and s.user_id=auth.uid()
   and (s.not_after is null or s.not_after>now())
   and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now())
 )
$$;
revoke all on function beta_private.live_session() from public,anon,authenticated;
grant execute on function beta_private.live_session() to authenticated;

-- The self-only rules for profiles, preferences and calendars all require a visible membership.
create policy active_session on public.membership as restrictive for select to authenticated
 using ((select beta_private.live_session()));
-- No public sobriety visibility, even when writing directly to the preferences table.
alter table public.member_preferences add constraint pilot_milestone_visibility
 check (sobriety_visibility in ('private','friends','members'));

-- The private routines below run as definer. Make only the guarded versions callable.
alter function beta_private.community(text,jsonb) rename to community_core;
alter function beta_private.accept(text) rename to accept_core;
alter function beta_private.complete_owner() rename to complete_owner_core;
revoke all on function beta_private.community_core(text,jsonb),beta_private.accept_core(text),beta_private.complete_owner_core() from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 return beta_private.community_core(op,params);
end $$;
create function beta_private.accept(p_code text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not beta_private.live_session() then return false;end if;
 return beta_private.accept_core(p_code);
end $$;
create function beta_private.complete_owner() returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not beta_private.live_session() then return false;end if;
 return beta_private.complete_owner_core();
end $$;
revoke all on function beta_private.community(text,jsonb),beta_private.accept(text),beta_private.complete_owner() from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb),beta_private.accept(text),beta_private.complete_owner() to authenticated;
