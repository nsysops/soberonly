// Supabase Edge Function: sync-cities
// Runs on pg_cron or manual Founder Desk trigger to keep every city's
// AA, NA, and strictly sober events updated inside public.sober_listings.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const BLOCK_PATTERNS = [
  /\bsome venues may serve alcohol\b/i,
  /\balcohol may be present\b/i,
  /\bpub crawl\b/i,
  /\bbar crawl\b/i,
  /\bhappy hour\b/i,
  /\bwine tasting\b/i,
  /\bbrewery\b/i,
  /\btaproom\b/i,
  /\bwinery\b/i,
  /\bdistillery\b/i,
  /\bcocktail\b/i,
  /\bdrink specials\b/i,
  /\bbyob\b/i
];

const SOBER_PATTERNS = [
  /\balcohol[\s-]free\b/i,
  /\bsober\b/i,
  /\bzero[\s-]proof\b/i,
  /\bnonalcoholic\b/i,
  /\bmocktail\b/i
];

function classify(kind: string, text: string) {
  if (kind === 'AA' || kind === 'NA' || kind === 'SMART' || kind === 'Dharma') {
    return { status: 'approved', confidence: 0.99, reason: 'Trusted recovery feed' };
  }
  for (const rx of BLOCK_PATTERNS) {
    if (rx.test(text)) return { status: 'rejected', confidence: 0.99, reason: `Blocked: ${rx.source}` };
  }
  if (SOBER_PATTERNS.some(rx => rx.test(text))) {
    return { status: 'approved', confidence: 0.92, reason: 'Explicitly sober event' };
  }
  return { status: 'pending_review', confidence: 0.55, reason: 'Routed to Founder Desk' };
}

Deno.serve(async (req) => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(url, serviceKey);

  const reqUrl = new URL(req.url);
  const citySlug = reqUrl.searchParams.get('city');
  let query = supabase.from('city_sources').select('*').eq('enabled', true);
  if (citySlug) query = query.eq('city_slug', citySlug);
  const { data: sources, error } = await query;
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  const results: Array<Record<string, unknown>> = [];
  for (const src of sources || []) {
    try {
      const resp = await fetch(src.endpoint_url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const payload = await resp.json();
      let synced = 0;

      if (src.connector_type === 'aa_tsml' && Array.isArray(payload)) {
        for (const r of payload.slice(0, 800)) {
          if (!r?.name || r.day === undefined || !r.time) continue;
          const dedupeKey = `${src.city_slug}:aa:${String(r.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${r.day}:${String(r.time).slice(0, 5)}`;
          const { data: existing } = await supabase.from('sober_listings').select('organizer_locked').eq('dedupe_key', dedupeKey).maybeSingle();
          if (existing?.organizer_locked) continue;
          await supabase.from('sober_listings').upsert({
            dedupe_key: dedupeKey,
            city_slug: src.city_slug,
            source_id: src.id,
            kind: 'AA',
            title: r.name,
            day_of_week: Number(r.day),
            start_time: String(r.time).slice(0, 5),
            place: r.location || '',
            address: r.address || '',
            city_label: r.city || '',
            official_url: typeof r.url === 'string' && r.url.startsWith('https://') ? r.url : null,
            source_label: src.source_name,
            guardrail_status: 'approved',
            guardrail_confidence: 0.99,
            guardrail_reason: 'Trusted AA TSML feed',
            checked_at: new Date().toISOString()
          }, { onConflict: 'dedupe_key' });
          synced += 1;
        }
      } else if (src.connector_type === 'sober_json' && Array.isArray(payload)) {
        for (const r of payload) {
          const text = `${r.title || ''} ${r.place || ''} ${r.note || ''}`;
          const v = classify(r.kind || 'Social', text);
          if (v.status === 'rejected') continue;
          const dedupeKey = `${src.city_slug}:social:${String(r.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${r.date || 'any'}`;
          await supabase.from('sober_listings').upsert({
            dedupe_key: dedupeKey,
            city_slug: src.city_slug,
            source_id: src.id,
            kind: r.kind || 'Social',
            title: r.title,
            event_date: r.date || null,
            start_time: r.time || null,
            place: r.place || '',
            notes: r.note || '',
            official_url: typeof r.url === 'string' && r.url.startsWith('https://') ? r.url : null,
            source_label: src.source_name,
            guardrail_status: v.status,
            guardrail_confidence: v.confidence,
            guardrail_reason: v.reason,
            checked_at: new Date().toISOString()
          }, { onConflict: 'dedupe_key' });
          synced += 1;
        }
      }

      await supabase.from('city_sources').update({
        last_synced_at: new Date().toISOString(),
        last_status: `ok (${synced})`,
        repeated_failures: 0
      }).eq('id', src.id);
      results.push({ source: src.source_name, city: src.city_slug, synced });
    } catch (err) {
      await supabase.from('city_sources').update({
        last_status: `error: ${err.message}`,
        repeated_failures: (src.repeated_failures || 0) + 1
      }).eq('id', src.id);
      results.push({ source: src.source_name, city: src.city_slug, error: err.message });
    }
  }

  return new Response(JSON.stringify({ ok: true, results }), {
    headers: { 'Content-Type': 'application/json' }
  });
});
