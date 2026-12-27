-- Website enrollment. The client attests to the posted rules. It never chooses a role.
create table beta_private.web_registration (
 user_id uuid primary key references auth.users(id) on delete cascade,
 terms_version text not null,
 accepted_at timestamptz not null default now()
);
alter table beta_private.web_registration enable row level security;
revoke all on beta_private.web_registration from public,anon,authenticated,service_role;
create or replace function beta_private.gate_auth() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email is null or btrim(new.email)='' then raise exception 'Email required';end if;
 if (to_jsonb(new)->'raw_user_meta_data') @> '{"adult":true,"rules":"2026-12-26"}'::jsonb then return new;end if;
 if not exists(
  select 1 from beta_private.enrollment e join beta_private.invitations i on i.id=e.invite_id
  where e.recipient=extensions.digest(lower(btrim(new.email)),'sha256') and i.redeemed_at is null and i.revoked_at is null and i.expires_at>clock_timestamp()
 ) then raise exception 'Enrollment closed';end if;
 return new;
end $$;
revoke all on function beta_private.gate_auth() from public,anon,authenticated;
create function beta_private.join_web() returns boolean language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); consent jsonb; active boolean;
begin
 if who is null or not beta_private.live_session() then return false;end if;
 select raw_user_meta_data into consent from auth.users
 where id=who and email_confirmed_at is not null and nullif(btrim(email),'') is not null and deleted_at is null
 and (banned_until is null or banned_until<=now()) for update;
 if not found then return false;end if;
 select is_active into active from public.membership where user_id=who;
 if found then return active;end if;
 if (consent @> '{"adult":true,"rules":"2026-12-26"}'::jsonb) is not true then return false;end if;
 insert into beta_private.web_registration(user_id,terms_version) values(who,'2026-12-26');
 insert into public.membership(user_id,is_active,founder,founding_member,tester,original_tester)
 values(who,true,false,false,false,false);
 insert into public.member_preferences(user_id,sobriety_visibility) values(who,'private');
 return true;
end $$;
create function public.join_soberonly() returns boolean language sql security invoker set search_path='' as $$select beta_private.join_web()$$;
revoke all on function beta_private.join_web(), public.join_soberonly() from public,anon,authenticated,service_role;
grant execute on function beta_private.join_web(),public.join_soberonly() to authenticated;
