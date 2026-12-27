-- SoberOnly v3 Nationwide Automation & Social Schema
-- Safe to re-run (idempotent). Preserves all existing auth, profiles,
-- membership, calendar_entries, official_updates, and listing_status tables.

create extension if not exists pgcrypto;

-- 1. Nationwide city hubs
create table if not exists public.cities (
  slug text primary key,
  display_name text not null,
  short_name text not null,
  state text not null,
  time_zone text not null default 'America/Chicago',
  lat double precision,
  lng double precision,
  neighborhood text,
  status text not null default 'launching_next' check (status in ('live', 'launching_next', 'paused')),
  is_flagship boolean not null default false,
  launch_goal integer not null default 250,
  seed_votes integer not null default 0,
  plans_count integer not null default 0,
  free_tonight_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- 2. Per-city automated feed registry (add a city by adding rows here)
create table if not exists public.city_sources (
  id uuid primary key default gen_random_uuid(),
  city_slug text not null references public.cities(slug) on delete cascade,
  source_name text not null,
  connector_type text not null check (connector_type in ('aa_tsml', 'na_bmlt', 'sober_json', 'sober_ical')),
  endpoint_url text not null,
  enabled boolean not null default true,
  refresh_hours integer not null default 24,
  last_synced_at timestamptz,
  last_status text,
  repeated_failures integer not null default 0,
  created_at timestamptz not null default now(),
  unique (city_slug, connector_type, endpoint_url)
);

-- 3. Unified nationwide sober listings (meetings + strictly sober events)
create table if not exists public.sober_listings (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,
  city_slug text not null references public.cities(slug) on delete cascade,
  source_id uuid references public.city_sources(id) on delete set null,
  kind text not null check (kind in ('AA', 'NA', 'SMART', 'Dharma', 'Social', 'Activity', 'Recovery', 'Faith')),
  title text not null,
  day_of_week integer check (day_of_week between 0 and 6),
  event_date date,
  start_time text,
  end_time text,
  place text,
  address text,
  city_label text,
  formats text[] not null default '{}',
  notes text,
  official_url text,
  source_label text,
  guardrail_status text not null default 'pending_review' check (guardrail_status in ('approved', 'pending_review', 'rejected')),
  guardrail_confidence double precision,
  guardrail_reason text,
  organizer_verified boolean not null default false,
  organizer_locked boolean not null default false,
  is_active boolean not null default true,
  checked_at timestamptz not null default now(),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists sober_listings_city_status_idx on public.sober_listings (city_slug, guardrail_status, is_active);
create index if not exists sober_listings_date_idx on public.sober_listings (event_date);

-- 4. City launch requests & progress tracking
create table if not exists public.city_requests (
  id uuid primary key default gen_random_uuid(),
  city_slug text not null,
  user_id uuid references auth.users(id) on delete set null,
  email text,
  created_at timestamptz not null default now()
);

-- 5. Unified feedback, bug reports, city requests, and listing corrections
create table if not exists public.feedback_reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  city_slug text,
  context text,
  body text not null,
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved')),
  created_at timestamptz not null default now()
);

-- 6. Community event submissions queue
create table if not exists public.event_submissions (
  id uuid primary key default gen_random_uuid(),
  city_slug text not null,
  title text not null,
  category text not null,
  event_date date,
  start_time text,
  venue text not null,
  organizer_url text,
  claim_organizer boolean not null default false,
  alcohol_free_confirmed boolean not null default true,
  user_id uuid references auth.users(id) on delete set null,
  review_status text not null default 'pending_review' check (review_status in ('pending_review', 'approved', 'declined')),
  created_at timestamptz not null default now()
);

-- 7. Looking for company posts and joins
create table if not exists public.company_posts (
  id uuid primary key default gen_random_uuid(),
  city_slug text not null,
  user_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  event_title text not null,
  note text not null,
  max_size integer not null default 4 check (max_size between 2 and 12),
  visibility text not null default 'city' check (visibility in ('city', 'friends', 'crews')),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

create table if not exists public.company_joins (
  id uuid primary key default gen_random_uuid(),
  post_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

-- 8. Weekly digest subscriptions
create table if not exists public.digest_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  email text not null,
  city_slug text not null default 'omaha-ne',
  send_day text not null default 'Sunday morning',
  interests text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 9. Milestone cheers
create table if not exists public.milestone_cheers (
  id uuid primary key default gen_random_uuid(),
  milestone_id text not null,
  user_id uuid references auth.users(id) on delete set null,
  reaction text not null,
  created_at timestamptz not null default now()
);

-- 10. Crew polls & plan chat
create table if not exists public.crew_polls (
  id uuid primary key default gen_random_uuid(),
  crew_id text not null,
  question text not null,
  options jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.plan_messages (
  id uuid primary key default gen_random_uuid(),
  thread_key text not null,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  body text not null check (char_length(body) between 1 and 800),
  created_at timestamptz not null default now()
);

-- 11. Native app push devices & interest tags
create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  token text not null unique,
  updated_at timestamptz not null default now()
);

create table if not exists public.member_interests (
  user_id uuid not null references auth.users(id) on delete cascade,
  interest text not null,
  primary key (user_id, interest)
);

-- Row Level Security
alter table public.cities enable row level security;
alter table public.city_sources enable row level security;
alter table public.sober_listings enable row level security;
alter table public.city_requests enable row level security;
alter table public.feedback_reports enable row level security;
alter table public.event_submissions enable row level security;
alter table public.company_posts enable row level security;
alter table public.company_joins enable row level security;
alter table public.digest_settings enable row level security;
alter table public.milestone_cheers enable row level security;
alter table public.crew_polls enable row level security;
alter table public.plan_messages enable row level security;
alter table public.push_devices enable row level security;
alter table public.member_interests enable row level security;

-- Helper check for founder/reviewer privileges
create or replace function public.is_soberonly_founder()
returns boolean
language sql stable security definer as $$
  select exists (
    select 1 from public.membership
    where user_id = auth.uid() and is_active = true and founder = true
  );
$$;

-- Public read strictly for safe/approved rows
drop policy if exists "cities_public_read" on public.cities;
create policy "cities_public_read" on public.cities for select using (true);

drop policy if exists "listings_public_approved" on public.sober_listings;
create policy "listings_public_approved" on public.sober_listings for select using (
  (guardrail_status = 'approved' and is_active = true) or public.is_soberonly_founder()
);

drop policy if exists "listings_founder_manage" on public.sober_listings;
create policy "listings_founder_manage" on public.sober_listings for all using (public.is_soberonly_founder());

drop policy if exists "sources_founder_manage" on public.city_sources;
create policy "sources_founder_manage" on public.city_sources for all using (public.is_soberonly_founder());

drop policy if exists "company_posts_public_read" on public.company_posts;
create policy "company_posts_public_read" on public.company_posts for select using (expires_at > now());

drop policy if exists "company_posts_insert" on public.company_posts;
create policy "company_posts_insert" on public.company_posts for insert with check (true);

drop policy if exists "city_requests_insert" on public.city_requests;
create policy "city_requests_insert" on public.city_requests for insert with check (true);

drop policy if exists "city_requests_founder_read" on public.city_requests;
create policy "city_requests_founder_read" on public.city_requests for select using (public.is_soberonly_founder());

drop policy if exists "feedback_insert" on public.feedback_reports;
create policy "feedback_insert" on public.feedback_reports for insert with check (true);

drop policy if exists "feedback_founder_all" on public.feedback_reports;
create policy "feedback_founder_all" on public.feedback_reports for all using (public.is_soberonly_founder());

drop policy if exists "submissions_insert" on public.event_submissions;
create policy "submissions_insert" on public.event_submissions for insert with check (alcohol_free_confirmed = true);

drop policy if exists "submissions_founder_all" on public.event_submissions;
create policy "submissions_founder_all" on public.event_submissions for all using (public.is_soberonly_founder());

drop policy if exists "digest_insert" on public.digest_settings;
create policy "digest_insert" on public.digest_settings for insert with check (true);

drop policy if exists "digest_owner_select" on public.digest_settings;
create policy "digest_owner_select" on public.digest_settings for select using (
  auth.uid() = user_id or public.is_soberonly_founder()
);

drop policy if exists "digest_owner_update" on public.digest_settings;
create policy "digest_owner_update" on public.digest_settings for update using (
  auth.uid() = user_id or public.is_soberonly_founder()
) with check (
  auth.uid() = user_id or public.is_soberonly_founder()
);

drop policy if exists "crew_polls_auth_read" on public.crew_polls;
create policy "crew_polls_auth_read" on public.crew_polls for select using (auth.role() = 'authenticated');

drop policy if exists "crew_polls_auth_insert" on public.crew_polls;
create policy "crew_polls_auth_insert" on public.crew_polls for insert with check (auth.uid() = created_by);

drop policy if exists "cheers_public_read" on public.milestone_cheers;
create policy "cheers_public_read" on public.milestone_cheers for select using (true);

drop policy if exists "cheers_insert" on public.milestone_cheers;
create policy "cheers_insert" on public.milestone_cheers for insert with check (true);

drop policy if exists "company_joins_own" on public.company_joins;
create policy "company_joins_own" on public.company_joins for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "push_devices_own" on public.push_devices;
create policy "push_devices_own" on public.push_devices for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "interests_own" on public.member_interests;
create policy "interests_own" on public.member_interests for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "plan_messages_auth_read" on public.plan_messages;
create policy "plan_messages_auth_read" on public.plan_messages for select using (auth.role() = 'authenticated');

drop policy if exists "plan_messages_auth_insert" on public.plan_messages;
create policy "plan_messages_auth_insert" on public.plan_messages for insert with check (auth.uid() = sender_id);

-- Seed nationwide hubs
insert into public.cities (slug, display_name, short_name, state, time_zone, lat, lng, neighborhood, status, is_flagship, plans_count, free_tonight_count, seed_votes)
values
  ('omaha-ne', 'Omaha, NE', 'Omaha', 'NE', 'America/Chicago', 41.2565, -95.9345, 'Old Market', 'live', true, 500, 23, 0),
  ('council-bluffs-ia', 'Council Bluffs, IA', 'Council Bluffs', 'IA', 'America/Chicago', 41.2619, -95.8608, 'Downtown', 'live', false, 31, 6, 0),
  ('lincoln-ne', 'Lincoln, NE', 'Lincoln', 'NE', 'America/Chicago', 40.8136, -96.7026, 'Haymarket', 'live', false, 48, 9, 0),
  ('des-moines-ia', 'Des Moines, IA', 'Des Moines', 'IA', 'America/Chicago', 41.5868, -93.625, 'East Village', 'live', false, 39, 7, 0),
  ('kansas-city-mo', 'Kansas City, MO', 'Kansas City', 'MO', 'America/Chicago', 39.0997, -94.5786, 'Crossroads', 'live', false, 64, 12, 0),
  ('chicago-il', 'Chicago, IL', 'Chicago', 'IL', 'America/Chicago', 41.8781, -87.6298, 'West Loop', 'live', false, 118, 31, 0),
  ('minneapolis-mn', 'Minneapolis, MN', 'Minneapolis', 'MN', 'America/Chicago', 44.9778, -93.265, 'North Loop', 'live', false, 72, 14, 0),
  ('denver-co', 'Denver, CO', 'Denver', 'CO', 'America/Denver', 39.7392, -104.9903, 'RiNo', 'live', false, 81, 17, 0),
  ('new-york-ny', 'New York, NY', 'New York', 'NY', 'America/New_York', 40.7128, -74.006, 'Williamsburg', 'live', false, 156, 42, 0),
  ('phoenix-az', 'Phoenix, AZ', 'Phoenix', 'AZ', 'America/Phoenix', 33.4484, -112.074, 'Roosevelt Row', 'live', false, 58, 11, 0),
  ('los-angeles-ca', 'Los Angeles, CA', 'Los Angeles', 'CA', 'America/Los_Angeles', 34.0522, -118.2437, 'Silver Lake', 'live', false, 134, 36, 0),
  ('austin-tx', 'Austin, TX', 'Austin', 'TX', 'America/Chicago', 30.2672, -97.7431, 'East Austin', 'launching_next', false, 0, 0, 212),
  ('nashville-tn', 'Nashville, TN', 'Nashville', 'TN', 'America/Chicago', 36.1627, -86.7816, 'East Nashville', 'launching_next', false, 0, 0, 174),
  ('seattle-wa', 'Seattle, WA', 'Seattle', 'WA', 'America/Los_Angeles', 47.6062, -122.3321, 'Capitol Hill', 'launching_next', false, 0, 0, 141),
  ('atlanta-ga', 'Atlanta, GA', 'Atlanta', 'GA', 'America/New_York', 33.749, -84.388, 'Midtown', 'launching_next', false, 0, 0, 118),
  ('dallas-tx', 'Dallas, TX', 'Dallas', 'TX', 'America/Chicago', 32.7767, -96.797, 'Deep Ellum', 'launching_next', false, 0, 0, 96),
  ('tulsa-ok', 'Tulsa, OK', 'Tulsa', 'OK', 'America/Chicago', 36.154, -95.9928, 'Arts District', 'launching_next', false, 0, 0, 57)
on conflict (slug) do nothing;

-- Seed automated AA/NA feed registry across the 11 live hubs.
-- Verify regional endpoint URLs before enabling unverified rows in production.
insert into public.city_sources (city_slug, source_name, connector_type, endpoint_url, enabled)
values
  ('omaha-ne', 'Omaha AA (TSML)', 'aa_tsml', 'https://www.omahaaa.org/wp-admin/admin-ajax.php?action=meetings', true),
  ('omaha-ne', 'Eastern Nebraska NA (BMLT)', 'na_bmlt', 'https://bmlt.omaha-na.org/main_server/client_interface/json/?switcher=GetSearchResults', true),
  ('council-bluffs-ia', 'Omaha & Council Bluffs AA (TSML)', 'aa_tsml', 'https://www.omahaaa.org/wp-admin/admin-ajax.php?action=meetings', true),
  ('lincoln-ne', 'Lincoln Area AA (TSML)', 'aa_tsml', 'https://www.lincaa.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('lincoln-ne', 'Nebraska NA Region (BMLT)', 'na_bmlt', 'https://bmlt.omaha-na.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('des-moines-ia', 'Des Moines AA Intergroup (TSML)', 'aa_tsml', 'https://www.aadesmoines.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('des-moines-ia', 'Central Iowa NA (BMLT)', 'na_bmlt', 'https://bmlt.iowana.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('kansas-city-mo', 'Kansas City AA Intergroup (TSML)', 'aa_tsml', 'https://kc-aa.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('kansas-city-mo', 'Show Me Region NA (BMLT)', 'na_bmlt', 'https://bmlt.showme.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('chicago-il', 'Chicago AA Intergroup (TSML)', 'aa_tsml', 'https://www.chicagoaa.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('chicago-il', 'Chicagoland Region NA (BMLT)', 'na_bmlt', 'https://bmlt.chicagona.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('minneapolis-mn', 'Minneapolis AA Intergroup (TSML)', 'aa_tsml', 'https://aaminneapolis.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('minneapolis-mn', 'Minnesota Region NA (BMLT)', 'na_bmlt', 'https://bmlt.naminnesota.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('denver-co', 'Denver AA Intergroup (TSML)', 'aa_tsml', 'https://daccaa.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('denver-co', 'Colorado Region NA (BMLT)', 'na_bmlt', 'https://bmlt.nacolorado.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('new-york-ny', 'NYC AA Intergroup (TSML)', 'aa_tsml', 'https://www.nyintergroup.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('new-york-ny', 'Greater NY Region NA (BMLT)', 'na_bmlt', 'https://bmlt.newyorkna.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('phoenix-az', 'Salt River AA Intergroup (TSML)', 'aa_tsml', 'https://aaphoenix.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('phoenix-az', 'Arizona Region NA (BMLT)', 'na_bmlt', 'https://bmlt.arizona-na.org/main_server/client_interface/json/?switcher=GetSearchResults', false),
  ('los-angeles-ca', 'Los Angeles AA Central Office (TSML)', 'aa_tsml', 'https://lacoaa.org/wp-admin/admin-ajax.php?action=meetings', false),
  ('los-angeles-ca', 'Southern California NA (BMLT)', 'na_bmlt', 'https://bmlt.todayna.org/main_server/client_interface/json/?switcher=GetSearchResults', false)
on conflict do nothing;
