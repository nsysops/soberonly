-- Explicit, private selection. Existing profile interests and saves never opt anyone in.
alter table public.member_preferences add column faith_enabled boolean not null default false;
create policy separate_optional_feed on public.official_updates as restrictive for select to anon,authenticated
 using (item->>'id'<>'ga5p43b' and item->>'url' !~ '^https://(www[.])?crlocator[.]com/');
alter function beta_private.community(text,jsonb) rename to review_core;
revoke all on function beta_private.review_core(text,jsonb) from public,anon,authenticated,service_role;
create function beta_private.community(op text,params jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); enabled boolean; result jsonb; keyword text:=lower(btrim(params->>'search'));
begin
 if not beta_private.live_session() then raise exception 'Session expired';end if;
 if op='people' then
  result:=beta_private.review_core(op,params);
  -- Retire the old public-interest chip. A person can still have the name or city Faith.
  return (select coalesce(jsonb_agg(jsonb_set(q.val,'{interests}',(q.val->'interests')-'faith') order by q.pos),'[]')
    from jsonb_array_elements(result) with ordinality q(val,pos)
    where keyword is distinct from 'faith' or q.val->>'handle'='faith' or lower(q.val->>'city')='faith');
 end if;
 if op not in ('content_options','set_content_options','alerts','enable_alerts','ack_alerts') then
  return beta_private.review_core(op,params);
 end if;
 select p.faith_enabled into enabled from public.member_preferences p join public.membership m using(user_id)
  join public.profiles b using(user_id) where p.user_id=me and m.is_active;
 if not found then raise exception 'Profile required';end if;
 if op in ('alerts','enable_alerts','ack_alerts') then
  result:=beta_private.review_core(op,params);
  if enabled then return result;end if;
  return jsonb_set(result,'{items}',(select coalesce(jsonb_agg(v),'[]') from jsonb_array_elements(result->'items') v
    where v->'item'->>'id'<>'ga5p43b' and v->'item'->>'url' !~ '^https://(www[.])?crlocator[.]com/'));
 end if;
 if op='set_content_options' then
  if jsonb_typeof(params->'faith') is distinct from 'boolean' then raise exception 'Selection required';end if;
  update public.member_preferences set faith_enabled=(params->>'faith')::boolean where user_id=me returning faith_enabled into enabled;
 end if;
 if not enabled then return '{"enabled":false}'::jsonb;end if;
 return jsonb_build_object('enabled',true,'resources',
  '[["Worship","Christ Community Church","View Sunday service information and plan a visit.","https://www.cccomaha.org/"],["Bible studies","Citylight Omaha","Check current studies, registration and locations.","https://citylightomaha.org/studies/"],["Community service","Habitat for Humanity of Omaha","Look for a volunteer opportunity for yourself or a group.","https://habitatomaha.org/volunteer/"]]'::jsonb,
  'directory','["Celebrate Recovery","https://crlocator.com/"]'::jsonb,
  'listing','{"id":"ga5p43b","group":"1outqgy","kind":"CR","dow":2,"time":"18:45","title":"Celebrate Recovery","place":"StoneBridge Christian Church · Millard","address":"13906 S Plaza","city":"Omaha","format":"Christian, Fellowship","weekly":true,"checked":"2026-12-26","url":"https://crlocator.com/results/04dbcd60-0e1c-423e-87fa-cb55894f76cd"}'::jsonb,
  'changes',(select coalesce(jsonb_agg(item),'[]') from public.official_updates where item->>'id'='ga5p43b' and item->>'type' in ('slot','skip')));
end$$;
revoke all on function beta_private.community(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function beta_private.community(text,jsonb) to authenticated;
