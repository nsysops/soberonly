-- All writes run with the signed-in user's RLS, never a privileged identity.
create function public.save_member_profile(card jsonb,preferences jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare who uuid:=auth.uid(); d date:=nullif(preferences->>'sobriety_date','')::date;
 audience text:=coalesce(preferences->>'sobriety_visibility','private');
begin
 if who is null or card->>'user_id' is distinct from who::text or preferences->>'user_id' is distinct from who::text then raise exception 'Account mismatch';end if;
 if d is not null and (d<'1900-01-01'::date or d>(now() at time zone 'America/Chicago')::date) then raise exception 'Invalid date';end if;
 if audience not in ('friends','members','private') or (audience<>'private' and (d is null or preferences->>'sharing_confirmed_at' is null)) then raise exception 'Consent required';end if;
 insert into public.profiles(user_id,handle,display_name,city,bio,interests,discoverable,show_badges,show_founding,show_tester,show_original)
 values(who,card->>'handle',btrim(card->>'display_name'),btrim(card->>'city'),coalesce(card->>'bio',''),
 array(select jsonb_array_elements_text(card->'interests')),coalesce((card->>'discoverable')::boolean,false),
 coalesce((card->>'show_badges')::boolean,true),coalesce((card->>'show_founding')::boolean,true),coalesce((card->>'show_tester')::boolean,true),coalesce((card->>'show_original')::boolean,false))
 on conflict(user_id) do update set handle=excluded.handle,display_name=excluded.display_name,city=excluded.city,bio=excluded.bio,interests=excluded.interests,
 discoverable=excluded.discoverable,show_badges=excluded.show_badges,show_founding=excluded.show_founding,show_tester=excluded.show_tester,show_original=excluded.show_original;
 insert into public.member_preferences(user_id,sobriety_date,display_mode,sobriety_visibility,sharing_confirmed_at)
 values(who,d,coalesce(preferences->>'display_mode','duration'),audience,case when audience='private' then null else now() end)
 on conflict(user_id)do update set sobriety_date=excluded.sobriety_date,display_mode=excluded.display_mode,
 sobriety_visibility=excluded.sobriety_visibility,sharing_confirmed_at=excluded.sharing_confirmed_at;
 return true;
end $$;
revoke all on function public.save_member_profile(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_member_profile(jsonb,jsonb) to authenticated;
