-- A rebuildable read-only directory status. Only publicly listed organizer keys
-- are allowed. No members, private directories, error details or retry times.
create table public.listing_status(
 source text primary key check(source in ('aa','na','river','parks','books','library','race')),
 result text not null check(result in ('ok','uncertain','unavailable')),
 last_success timestamptz,
 repeated_failure boolean not null
);
alter table public.listing_status enable row level security;
revoke all on public.listing_status from public,anon,authenticated,service_role;
grant select on public.listing_status to anon,authenticated;
create policy read_directory_status on public.listing_status for select to anon,authenticated using(true);
create function beta_private.project_public_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (tg_op='UPDATE' and old.source<>new.source) then
  delete from public.listing_status where source=old.source;
 end if;
 if tg_op<>'DELETE' and new.source in ('aa','na','river','parks','books','library','race') then
  insert into public.listing_status(source,result,last_success,repeated_failure)
   values(new.source,new.result,new.succeeded,new.failures>=2)
   on conflict(source) do update set result=excluded.result,last_success=excluded.last_success,repeated_failure=excluded.repeated_failure;
 end if;
 return null;
end$$;
revoke all on function beta_private.project_public_status() from public,anon,authenticated,service_role;
create trigger update_listing_status after insert or update or delete on beta_private.source_checks
 for each row execute function beta_private.project_public_status();
insert into public.listing_status(source,result,last_success,repeated_failure)
 select source,result,succeeded,failures>=2 from beta_private.source_checks
 where source in ('aa','na','river','parks','books','library','race');
