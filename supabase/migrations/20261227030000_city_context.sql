-- A private preference, never inferred from an existing public profile.
alter table public.member_preferences add column home_city jsonb,
 add constraint home_city_shape check(home_city is null or ((
 jsonb_typeof(home_city)='object' and home_city - array['name','state','confirmed']='{}'
 and home_city->'confirmed'='true'::jsonb
 and jsonb_typeof(home_city->'name')='string' and char_length(btrim(home_city->>'name')) between 1 and 74
 and home_city->>'name' !~ '[[:cntrl:]<>]' and home_city->>'state'=any(string_to_array('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI',' '))
 ) is true));
create function beta_private.local_area(home jsonb) returns text language sql immutable strict set search_path='' as $$
 select case when home->>'state'='NE' and lower(home->>'name') in
 ('omaha','bellevue','papillion','ralston','la vista','gretna','blair','fremont','bennington','ashland')
 or (home->>'state'='IA' and lower(home->>'name')='council bluffs') then 'omaha-ne' end
$$;
revoke all on function beta_private.local_area(jsonb) from public,anon,authenticated,service_role;
-- Keep profile and location updates atomic under the member's existing policies.
-- All writes run with the signed-in user's RLS, never a privileged identity.
create or replace function public.save_member_profile(card jsonb,preferences jsonb)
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
 if preferences?'home_city' and preferences->'home_city'<>'null'::jsonb then
  update public.member_preferences set home_city=preferences->'home_city' where user_id=who;
  if not found then raise exception 'Could not save city';end if;
 end if;
 return true;
end $$;
revoke all on function public.save_member_profile(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_member_profile(jsonb,jsonb) to authenticated;
-- Direct friend requests must observe the same boundary as discovery.
-- Existing contacts and pending requests remain reachable across moves.
alter function beta_private.community(text,jsonb) rename to pre_city_community;
revoke all on function beta_private.pre_city_community(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); area text; rows jsonb;
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op='request' or (op='people' and coalesce(btrim(params->>'search'),'')<>'') then
  select beta_private.local_area(p.home_city) into area from public.member_preferences p
   join public.membership m using(user_id) where p.user_id=me and m.is_active;
  if op='request' then
   if area is null or not exists(select from public.member_preferences p
      where p.user_id=(params->>'person')::uuid and beta_private.local_area(p.home_city)=area)
      then raise exception 'Profile unavailable';end if;
  else
   rows:=beta_private.pre_city_community(op,params);
   return (select coalesce(jsonb_agg(r.item order by r.pos),'[]'::jsonb)
    from jsonb_array_elements(rows) with ordinality r(item,pos)
    left join public.member_preferences p on p.user_id=(r.item->>'id')::uuid
    where r.item->>'relation' in ('friend','incoming','sent') or beta_private.local_area(p.home_city)=area);
  end if;
 end if;
 return beta_private.pre_city_community(op,params);
end $$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
