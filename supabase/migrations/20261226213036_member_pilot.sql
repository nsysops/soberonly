-- Enrollment is closed unless the trusted issuer has registered a matching recipient.
create table beta_private.enrollment (
 invite_id uuid primary key references beta_private.invitations(id) on delete cascade,
 recipient bytea not null,
 owner_setup boolean not null default false
);
create index enrollment_by_recipient on beta_private.enrollment(recipient);
alter table beta_private.enrollment enable row level security;
revoke all on beta_private.enrollment from public,anon,authenticated,service_role;
create or replace function beta_private.issue(p_email text,p_founding boolean)
returns table (invite_id uuid, invite_code text, valid_until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
 addr text:=lower(btrim(p_email));
 code text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 if addr is null or length(addr)>254 or addr !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid recipient'; end if;
 insert into beta_private.invitations as i(proof,expires_at,founding)
 values (extensions.digest(code||':'||addr,'sha256'),now()+interval '72 hours',p_founding)
 returning i.id,i.expires_at into invite_id,valid_until;
 insert into beta_private.enrollment(invite_id,recipient) values(invite_id,extensions.digest(addr,'sha256'));
 invite_code:=code;return next;
end $$;
create function beta_private.gate_auth() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email is null or not exists(
  select 1 from beta_private.enrollment e join beta_private.invitations i on i.id=e.invite_id
  where e.recipient=extensions.digest(lower(btrim(new.email)),'sha256') and i.redeemed_at is null and i.revoked_at is null and i.expires_at>clock_timestamp()
 ) then raise exception 'Enrollment closed'; end if;
 return new;
end $$;
revoke all on function beta_private.gate_auth() from public,anon,authenticated;
-- Direct postgres inserts are reserved for the rollback suite. Auth requests use supabase_auth_admin.
create trigger so_enrollment before insert on auth.users for each row when (current_user <> 'postgres') execute function beta_private.gate_auth();

create function beta_private.complete_owner() returns boolean language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); item uuid;
begin
 if who is null or exists(select from public.membership where founder or user_id=who) then return false;end if;
 select i.id into item from beta_private.invitations i join beta_private.enrollment e on e.invite_id=i.id
 join auth.users u on e.recipient=extensions.digest(lower(btrim(u.email)),'sha256')
 where e.owner_setup and u.id=who and u.email_confirmed_at is not null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now()) and i.expires_at>clock_timestamp()
 and i.redeemed_at is null and i.revoked_at is null for update of i,u;
 if item is null then return false;end if;
 update beta_private.invitations set redeemed_at=now() where id=item;
 insert into public.membership(user_id,is_active,founder)values(who,true,true);
 insert into public.member_preferences(user_id) values(who);
 return true;
end $$;
create function public.complete_owner_setup() returns boolean language sql security invoker set search_path='' as $$select beta_private.complete_owner()$$;
revoke all on function beta_private.complete_owner(),public.complete_owner_setup() from public,anon,authenticated;
grant execute on function beta_private.complete_owner(),public.complete_owner_setup() to authenticated;
-- This read-only public source contains only previously published organizer facts.
create table public.official_updates (
 record_key text primary key, item jsonb not null,
 updated_at timestamptz not null default now(),
 check (item->>'type' in ('skip','slot','event') and item->>'id' ~ '^[a-z][a-z0-9-]{0,59}$'
 and item->>'checked' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
 and item->>'url' ~ '^https://(www[.])?(omahaaa[.]org|omaha-na[.]org|crlocator[.]com|theriverfrontomaha[.]com|calendar[.]outdoornebraska[.]gov|friendsomahalibrary[.]org|heatthestreetsomaha[.]com|omahalibrary[.]org|omaha[.]bibliocommons[.]com)/'
 and item ?& array['id','checked','url','type'] and item - array['id','checked','url','type','date','time','endDate','end','title','place','address','city','source','kind','note','withdrawn','cancelled']='{}'::jsonb)
);
alter table public.official_updates enable row level security;
revoke all on public.official_updates from public,anon,authenticated;
grant select on public.official_updates to anon,authenticated;
create policy read_organizer_facts on public.official_updates for select to anon,authenticated using (true);
create function beta_private.sync_organizers(batch jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if jsonb_array_length(batch)>1500 then raise exception 'Batch too large';end if;
 insert into public.official_updates as u(record_key,item)
 select (x->>'type')||':'||(x->>'id')||case when x->>'type'='skip' then ':'||(x->>'date') else '' end,x
 from jsonb_array_elements(batch) x
 on conflict(record_key) do update set item=excluded.item,updated_at=clock_timestamp()
 where u.item<>excluded.item and u.item->>'checked'<=excluded.item->>'checked';
 get diagnostics n=row_count;return n;
end $$;
revoke all on function beta_private.sync_organizers(jsonb) from public,anon,authenticated;
