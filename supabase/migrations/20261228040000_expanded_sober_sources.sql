-- Extend public.official_updates and listing_status allowlists for verified sober and dry civic sources.
-- Matches validation structure of 20261227023050_approved_outings.sql.

alter table public.official_updates drop constraint official_updates_item_check,
 add constraint official_updates_item_check check (
 (item->>'type' in ('skip','slot','event') and item->>'id' ~ '^[a-z][a-z0-9-]{0,59}$'
 and item->>'checked' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
 and item->>'url' ~ '^https://(www[.])?(omahaaa[.]org|omaha-na[.]org|crlocator[.]com|theriverfrontomaha[.]com|calendar[.]outdoornebraska[.]gov|friendsomahalibrary[.]org|heatthestreetsomaha[.]com|omahalibrary[.]org|omaha[.]bibliocommons[.]com|thephoenix[.]org|parks[.]cityofomaha[.]org|fontenelleforest[.]org|lauritzengardens[.]org|joslyn[.]org|durhammuseum[.]org|thekaneko[.]org|filmstreams[.]org)/'
 and item ?& array['id','checked','url','type'] and item - array['id','checked','url','type','date','time','endDate','end','title','place','address','city','source','kind','note','withdrawn','cancelled']='{}'::jsonb)
 or ((
 item->>'type'='event' and item->>'kind'='City' and item->>'id' ~ '^ev-[a-z0-9-]{1,57}$'
 and item ?& array['id','type','kind','date','time','endDate','end','url','title','city','address','place','source','note','checked','withdrawn']
 and item-array['id','type','kind','date','time','endDate','end','url','title','city','address','place','source','note','checked','withdrawn','social']='{}'::jsonb
 and jsonb_typeof(item->'withdrawn')='boolean'
 and jsonb_typeof(item->'title')='string' and length(btrim(item->>'title')) between 1 and 130 and length(item->>'title')<=130
 and jsonb_typeof(item->'city')='string' and length(btrim(item->>'city'))>0 and length(item->>'city')<=130
 and jsonb_typeof(item->'address')='string' and length(btrim(item->>'address'))>0 and length(item->>'address')<=180
 and jsonb_typeof(item->'place')='string' and length(btrim(item->>'place'))>0 and length(item->>'place')<=130
 and jsonb_typeof(item->'source')='string' and length(btrim(item->>'source'))>0 and length(item->>'source')<=130
 and jsonb_typeof(item->'note')='string' and length(item->>'note')<=360
 and item::text !~ '[<>]' and item::text !~ $re$\\[nrtbf]|\\u00[01][0-9a-f]$re$
 and item->>'date' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' and item->>'endDate' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
 and item->>'checked' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
 and (item->>'endDate')::date>=(item->>'date')::date
 and item->>'time' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and item->>'end' ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'
 and (item->>'date'<>item->>'endDate' or item->>'end'='' or item->>'end'>=item->>'time')
 and (not (item?'social') or item->>'social' in ('Sober dance','Sober social','Zero-proof drinks'))
 and (split_part(item->>'note','.',1) not like '%Alcohol-free nightlife%' or item->>'social' in ('Sober dance','Sober social'))
 and length(item->>'url')<=480
 and ((item?'social' and item->>'url' ~ '^https://www[.]eventbrite[.]com/e/[a-z0-9-]+-tickets-[0-9]+$')
 or (item?'social' and item->>'url' ~ '^https://(www[.])?thephoenix[.]org/')
 or item->>'url'='https://midtowncrossing.com/things-to-do/events/'
 or item->>'url' ~ '^https://millworkcommons[.]com/event/[a-z0-9-]+/(20[0-9]{2}-[0-9]{2}-[0-9]{2}/)?$'
 or item->>'url' ~ '^https://www[.]omahazoo[.]com/special-events/event/[0-9]+/date/20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
 or item->>'url' ~ '^https://(www[.])?(omaha[.]bibliocommons[.]com|omahalibrary[.]org|calendar[.]outdoornebraska[.]gov|parks[.]cityofomaha[.]org|fontenelleforest[.]org|lauritzengardens[.]org|joslyn[.]org|durhammuseum[.]org|thekaneko[.]org|filmstreams[.]org)/')
 ) is true));

alter table beta_private.source_checks drop constraint source_checks_source_check,
 add constraint source_checks_source_check check(source in (
   'aa','na','river','parks','books','library','race','eventbrite','midtown','millwork','zoo','cr',
   'phoenix','omahaparks','fontenelle','lauritzen','joslyn','durham','kaneko','filmstreams'
 ));

alter table public.listing_status drop constraint listing_status_source_check,
 add constraint listing_status_source_check check(source in (
   'aa','na','river','parks','books','library','race','eventbrite','midtown','millwork','zoo',
   'phoenix','omahaparks','fontenelle','lauritzen','joslyn','durham','kaneko','filmstreams'
 ));

create or replace function beta_private.project_public_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (tg_op='UPDATE' and old.source<>new.source) then
  delete from public.listing_status where source=old.source;
 end if;
 if tg_op<>'DELETE' and new.source in (
   'aa','na','river','parks','books','library','race','eventbrite','midtown','millwork','zoo',
   'phoenix','omahaparks','fontenelle','lauritzen','joslyn','durham','kaneko','filmstreams'
 ) then
  insert into public.listing_status(source,result,last_success,repeated_failure)
   values(new.source,new.result,new.succeeded,new.failures>=2)
   on conflict(source) do update set result=excluded.result,last_success=excluded.last_success,repeated_failure=excluded.repeated_failure;
 end if;
 return null;
end$$;
