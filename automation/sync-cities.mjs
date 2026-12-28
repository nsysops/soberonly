// Multi-city sober-only ingestion runner.
// Usage:
//   node automation/sync-cities.mjs --dry-run
//   node automation/sync-cities.mjs --audit --city=omaha-ne
//   node automation/sync-cities.mjs --city=omaha-ne
//
// In live mode, set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// Optionally set AI_CLASSIFIER_API_KEY (Layer 2) and RESEND_API_KEY (failure alerts).

import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { evaluateGuardrails, shouldPreserveExisting } from './guardrails.mjs';
import { fetchAaTsml } from './connectors/aa-tsml.mjs';
import { fetchNaBmlt } from './connectors/na-bmlt.mjs';
import { normalizeAndFilterEvents } from './connectors/sober-events.mjs';
import { fetchIcsFeed } from './connectors/ics-feed.mjs';
import { fetchRssOrJsonLdFeed } from './connectors/rss-jsonld.mjs';
import { fetchPhoenixEvents } from './connectors/phoenix-feed.mjs';
import { fetchWpTribeFeed } from './connectors/wp-tribe.mjs';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const AUDIT_MODE = args.includes('--audit');
const cityArg = args.find(a => a.startsWith('--city='))?.split('=')[1] || null;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const AI_CLASSIFIER_API_KEY = process.env.AI_CLASSIFIER_API_KEY;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const ALERT_EMAIL = process.env.ALERT_EMAIL || 'soberonlyapp@gmail.com';

async function sendFailureAlert(sourceName, citySlug, errMsg) {
  if (!RESEND_API_KEY) return;
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'SoberOnly Automation <onboarding@resend.dev>',
      to: [ALERT_EMAIL],
      subject: `Source sync alert: ${sourceName} (${citySlug})`,
      text: `The automated sync for ${sourceName} in ${citySlug} failed repeatedly.\n\nError: ${errMsg}`
    })
  });
}

async function runDrySample() {
  const sampleCandidates = [
    {
      title: 'The Phoenix Omaha Morning Climb',
      place: 'The Phoenix Omaha',
      city: 'Omaha',
      date: '2027-01-10',
      time: '09:00',
      url: 'https://thephoenix.org/find-a-class/in-person/',
      note: 'Free sober active community climbing session.'
    },
    {
      title: 'Winter Board Game Night',
      place: 'Omaha Public Library',
      city: 'Omaha',
      date: '2027-01-14',
      time: '18:00',
      url: 'https://omaha.bibliocommons.com/events/rss/all',
      note: 'Drop in for tabletop games and puzzles.'
    },
    {
      title: 'After Hours Museum Gala',
      place: 'Joslyn Art Museum',
      city: 'Omaha',
      date: '2027-01-20',
      time: '19:30',
      url: 'https://joslyn.org/calendar/',
      note: 'Annual fundraiser gala with beverages for purchase.'
    },
    {
      title: 'Dry January Mocktail Night',
      place: 'Riverfront Taproom',
      city: 'Omaha',
      date: '2027-01-12',
      time: '19:00',
      note: 'Zero-proof mocktails alongside our full bar and craft beer list.'
    },
    {
      title: 'Downtown Brewery Trivia',
      place: 'Old Market Pub',
      city: 'Omaha',
      date: '2027-01-12',
      time: '19:00',
      note: 'Pint specials and trivia.'
    },
    {
      title: 'New Year Pub Crawl',
      place: 'Downtown',
      city: 'Omaha',
      date: '2027-01-01',
      time: '20:00',
      note: 'Drink tickets included at five stops.'
    }
  ];
  const res = await normalizeAndFilterEvents(sampleCandidates, { citySlug: 'omaha-ne', aiApiKey: AI_CLASSIFIER_API_KEY });
  console.log('Dry-run guardrail summary (omaha-ne):');
  console.log(`  Approved (auto-published): ${res.approved.length}`);
  console.log(`  Pending review (Founder Desk): ${res.review.length}`);
  console.log(`  Rejected (alcohol risk): ${res.rejected.length}`);
  for (const r of [...res.approved, ...res.review, ...res.rejected]) {
    console.log(`  [${r.guardrail_status}${r.source_tier ? `:${r.source_tier}` : ''}] ${r.title} (${r.guardrail_reason})`);
  }
}

async function fetchByConnector(src) {
  if (src.connector_type === 'aa_tsml') {
    const rows = await fetchAaTsml(src.endpoint_url, { citySlug: src.city_slug, sourceLabel: src.source_name });
    return { approved: rows, review: [], rejected: [] };
  }
  if (src.connector_type === 'na_bmlt') {
    const rows = await fetchNaBmlt(src.endpoint_url, { citySlug: src.city_slug, sourceLabel: src.source_name });
    return { approved: rows, review: [], rejected: [] };
  }
  if (src.connector_type === 'ics_feed') {
    return fetchIcsFeed(src.endpoint_url, {
      citySlug: src.city_slug,
      sourceLabel: src.source_name,
      aiApiKey: AI_CLASSIFIER_API_KEY
    });
  }
  if (src.connector_type === 'rss_jsonld') {
    return fetchRssOrJsonLdFeed(src.endpoint_url, {
      citySlug: src.city_slug,
      sourceLabel: src.source_name,
      maxDaysAhead: src.max_days_ahead ?? 30,
      adultOnly: src.adult_only === true,
      aiApiKey: AI_CLASSIFIER_API_KEY
    });
  }
  if (src.connector_type === 'wp_tribe') {
    return fetchWpTribeFeed(src.endpoint_url, {
      citySlug: src.city_slug,
      sourceLabel: src.source_name,
      defaultKind: src.default_kind || 'City',
      maxDaysAhead: src.max_days_ahead ?? 30,
      adultOnly: src.adult_only !== false,
      aiApiKey: AI_CLASSIFIER_API_KEY
    });
  }
  if (src.connector_type === 'phoenix_feed') {
    return fetchPhoenixEvents(src.endpoint_url, {
      citySlug: src.city_slug,
      sourceLabel: src.source_name,
      aiApiKey: AI_CLASSIFIER_API_KEY
    });
  }
  if (src.connector_type === 'sober_json') {
    const resp = await fetch(src.endpoint_url, { signal: AbortSignal.timeout(10000) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const raw = await resp.json();
    return normalizeAndFilterEvents(raw, {
      citySlug: src.city_slug,
      sourceLabel: src.source_name,
      aiApiKey: AI_CLASSIFIER_API_KEY
    });
  }
  throw new Error(`Unsupported connector_type: ${src.connector_type}`);
}

async function runAuditMode() {
  const registryUrl = new URL('./sources/omaha-sources.json', import.meta.url);
  const allSources = JSON.parse(readFileSync(registryUrl, 'utf8'));
  const sources = allSources.filter(s => s.enabled && (!cityArg || s.city_slug === cityArg));
  console.log(`Source audit (${cityArg || 'all'}): checking ${sources.length} enabled source(s)...`);

  const rows = [];
  for (const src of sources) {
    try {
      const res = await fetchByConnector(src);
      rows.push({
        source_name: src.source_name,
        connector: src.connector_type,
        tier: src.tier,
        status: 'ok',
        approved: res.approved.length,
        pending_review: res.review.length,
        rejected: res.rejected.length
      });
    } catch (err) {
      rows.push({
        source_name: src.source_name,
        connector: src.connector_type,
        tier: src.tier,
        status: `unreachable (${err.message})`,
        approved: 0,
        pending_review: 0,
        rejected: 0
      });
    }
  }
  console.table(rows);
}

async function runLiveSync() {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  let query = supabase.from('city_sources').select('*').eq('enabled', true);
  if (cityArg) query = query.eq('city_slug', cityArg);
  const { data: sources, error } = await query;
  if (error) throw error;

  console.log(`Found ${sources.length} enabled city source(s).`);
  for (const src of sources) {
    try {
      const fetched = await fetchByConnector(src);
      const rows = [...fetched.approved, ...fetched.review];

      let upserted = 0;
      for (const row of rows) {
        const verdict = row.guardrail_status
          ? { status: row.guardrail_status, confidence: row.guardrail_confidence, reason: row.guardrail_reason, dedupe_key: row.dedupe_key }
          : await evaluateGuardrails(row, { apiKey: AI_CLASSIFIER_API_KEY });

        if (verdict.status === 'rejected') continue;

        const { data: existing } = await supabase
          .from('sober_listings')
          .select('id,organizer_verified,organizer_locked')
          .eq('dedupe_key', verdict.dedupe_key)
          .maybeSingle();

        if (shouldPreserveExisting(existing)) continue;

        await supabase.from('sober_listings').upsert({
          ...row,
          source_id: src.id,
          dedupe_key: verdict.dedupe_key,
          guardrail_status: verdict.status,
          guardrail_confidence: verdict.confidence,
          guardrail_reason: verdict.reason,
          checked_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }, { onConflict: 'dedupe_key' });
        upserted += 1;
      }

      await supabase.from('city_sources').update({
        last_synced_at: new Date().toISOString(),
        last_status: `ok (${upserted} synced)`,
        repeated_failures: 0
      }).eq('id', src.id);

      console.log(`Synced ${src.source_name} (${src.city_slug}): ${upserted} records.`);
    } catch (err) {
      const nextFails = (src.repeated_failures || 0) + 1;
      await supabase.from('city_sources').update({
        last_status: `error: ${err.message}`,
        repeated_failures: nextFails
      }).eq('id', src.id);
      if (nextFails >= 2) await sendFailureAlert(src.source_name, src.city_slug, err.message);
      console.error(`Failed ${src.source_name} (${src.city_slug}): ${err.message}`);
    }
  }
}

if (AUDIT_MODE) {
  await runAuditMode();
} else if (DRY_RUN || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  if (!DRY_RUN) {
    console.log('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set; running dry-run verification instead.');
  }
  await runDrySample();
} else {
  await runLiveSync();
}
