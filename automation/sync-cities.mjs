// Multi-city sober-only ingestion runner.
// Usage:
//   node automation/sync-cities.mjs --dry-run
//   node automation/sync-cities.mjs --city=omaha-ne
//
// In live mode, set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// Optionally set AI_CLASSIFIER_API_KEY (Layer 2) and RESEND_API_KEY (failure alerts).

import { createClient } from '@supabase/supabase-js';
import { evaluateGuardrails, shouldPreserveExisting } from './guardrails.mjs';
import { fetchAaTsml } from './connectors/aa-tsml.mjs';
import { fetchNaBmlt } from './connectors/na-bmlt.mjs';
import { normalizeAndFilterEvents } from './connectors/sober-events.mjs';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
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
    { title: 'NYE Soul Orbit Sober Dance', place: 'The Church Arthouse', city: 'Omaha', date: '2026-12-31', time: '19:30', note: 'Alcohol free celebration and sober dance.' },
    { title: 'Dry January Social', place: 'Midtown Crossing', city: 'Omaha', date: '2027-01-09', time: '15:00', note: 'Try nonalcoholic drinks. Some venues may serve alcohol.' },
    { title: 'Downtown Brewery Trivia', place: 'Riverfront Taproom', city: 'Omaha', date: '2027-01-12', time: '19:00', note: 'Craft beer specials and trivia.' },
    { title: 'Winter Community Art Walk', place: 'Benson Gallery', city: 'Omaha', date: '2027-01-15', time: '18:00', note: 'Free local art exhibits across the block.' }
  ];
  const res = await normalizeAndFilterEvents(sampleCandidates, { citySlug: 'omaha-ne', aiApiKey: AI_CLASSIFIER_API_KEY });
  console.log('Dry-run guardrail summary (omaha-ne):');
  console.log(`  Approved (auto-published): ${res.approved.length}`);
  console.log(`  Pending review (Founder Desk): ${res.review.length}`);
  console.log(`  Rejected (alcohol risk): ${res.rejected.length}`);
  for (const r of [...res.approved, ...res.review, ...res.rejected]) {
    console.log(`  [${r.guardrail_status}] ${r.title} (${r.guardrail_reason})`);
  }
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
      let rows = [];
      if (src.connector_type === 'aa_tsml') {
        rows = await fetchAaTsml(src.endpoint_url, { citySlug: src.city_slug, sourceLabel: src.source_name });
      } else if (src.connector_type === 'na_bmlt') {
        rows = await fetchNaBmlt(src.endpoint_url, { citySlug: src.city_slug, sourceLabel: src.source_name });
      } else if (src.connector_type === 'sober_json') {
        const resp = await fetch(src.endpoint_url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const raw = await resp.json();
        const filtered = await normalizeAndFilterEvents(raw, {
          citySlug: src.city_slug,
          sourceLabel: src.source_name,
          aiApiKey: AI_CLASSIFIER_API_KEY
        });
        rows = [...filtered.approved, ...filtered.review];
      }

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

if (DRY_RUN || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  if (!DRY_RUN) {
    console.log('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set; running dry-run verification instead.');
  }
  await runDrySample();
} else {
  await runLiveSync();
}
