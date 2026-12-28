// Four-layer sober-only guardrail pipeline for automated city ingestion.
// Layer 1A: Deterministic hard blocklist (zero alcohol leakage, even at sober/dry venues).
// Layer 1B: Ambiguity override + verified sober organizer / inherently dry institution allowlists.
// Layer 2: Optional AI sober-minded classifier (conservative fallback to review).
// Layer 3: Deduplication key + organizer-lock protection helpers.

export const HARD_BLOCK_PATTERNS = [
  /\bsome venues may serve alcohol\b/i,
  /\balcohol may be present\b/i,
  /\bmay include alcohol\b/i,
  /\bpub crawl\b/i,
  /\bbar crawl\b/i,
  /\bhappy hour\b/i,
  /\bwine tasting\b/i,
  /\bwine night\b/i,
  /\bbeer fest\b/i,
  /\bbeer garden\b/i,
  /\bbrewery\b/i,
  /\btaproom\b/i,
  /\bwinery\b/i,
  /\bdistillery\b/i,
  /\bcocktail class\b/i,
  /\bcocktail hour\b/i,
  /\bcocktail lounge\b/i,
  /\bcocktail bar\b/i,
  /\bdrink specials\b/i,
  /\bopen bar\b/i,
  /\bcash bar\b/i,
  /\bfull bar\b/i,
  /\bbar available\b/i,
  /\bbar\s*&\s*grill\b/i,
  /\bbar\s+and\s+grill\b/i,
  /\bsaloon\b/i,
  /\btavern\b/i,
  /\bpub\b/i,
  /\bspeakeasy\b/i,
  /\bdrink ticket\b/i,
  /\bdrinks included\b/i,
  /\bbottomless\b/i,
  /\bbloody mary\b/i,
  /\bbourbon\b/i,
  /\btequila\b/i,
  /\bvodka\b/i,
  /\bgin\b/i,
  /\brum\b/i,
  /\bchampagne\b/i,
  /\bprosecco\b/i,
  /\bhard cider\b/i,
  /\bcider\b/i,
  /\bmead\b/i,
  /\bhard seltzer\b/i,
  /\bseltzer\b/i,
  /\bkeg\b/i,
  /\bpint\b/i,
  /\bdraft beer\b/i,
  /\bbeer flight\b/i,
  /\bwine flight\b/i,
  /\bvineyard\b/i,
  /\bsommelier\b/i,
  /\bnightclub\b/i,
  /\bbyob\b/i,
  /\bboozy\b/i,
  /\bpaint and sip\b/i,
  /\bsip and paint\b/i,
  /\bmimosa\b/i,
  /\bcraft beer\b/i,
  /\bwhiskey tasting\b/i,
  /\bseason of lights\b/i,
  /\bskate ribbon\b/i,
  /\bzoolightful\b/i,
  /\b21\+ bar\b/i,
  /\bnightclub bottle service\b/i
];

export const AMBIGUOUS_REVIEW_PATTERNS = [
  /\bbeverages for purchase\b/i,
  /\bdrinks for purchase\b/i,
  /\brefreshments available\b/i,
  /\b21\+\b/i,
  /\bafter hours\b/i,
  /\bgala\b/i,
  /\bfundraiser\b/i,
  /\bcocktail attire\b/i
];

export const TRUSTED_SOBER_DOMAINS = [
  'thephoenix.org',
  'omahaaa.org',
  'omaha-na.org',
  'smartrecovery.org',
  'recoverydharma.org'
];

export const TRUSTED_DRY_DOMAINS = [
  'omaha.bibliocommons.com',
  'omahalibrary.org',
  'friendsomahalibrary.org',
  'calendar.outdoornebraska.gov',
  'parks.cityofomaha.org',
  'fontenelleforest.org',
  'lauritzengardens.org',
  'joslyn.org',
  'durhammuseum.org',
  'thekaneko.org',
  'filmstreams.org'
];

const TRUSTED_DRY_VENUE_PATTERNS = [
  /\bpublic library\b/i,
  /\balano club\b/i,
  /\b12 step house\b/i,
  /\bmillard club\b/i,
  /\bhamilton club\b/i,
  /\b48th st\.?\s*club\b/i,
  /\bymca\b/i,
  /\bcommunity center\b/i,
  /\bstate park\b/i,
  /\bnature center\b/i,
  /\bthe phoenix\b/i
];

const HIGH_CONFIDENCE_SOBER_PATTERNS = [
  /\balcohol[\s-]free\b/i,
  /\bsober\b/i,
  /\bzero[\s-]proof\b/i,
  /\bnonalcoholic\b/i,
  /\bnon[\s-]alcoholic\b/i,
  /\bmocktail\b/i,
  /\baa meeting\b/i,
  /\bna meeting\b/i,
  /\bsmart recovery\b/i,
  /\brecovery dharma\b/i,
  /\bcelebrate recovery\b/i,
  /\balcathon\b/i
];

const TRUSTED_RECOVERY_KINDS = new Set(['AA', 'NA', 'SMART', 'Dharma', 'Recovery']);

export function extractHost(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function hostMatchesList(host, list) {
  if (!host) return false;
  return list.some(domain => host === domain || host.endsWith(`.${domain}`));
}

export function normalizeDedupeKey(item) {
  const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return [
    slug(item.city_slug || item.city || 'omaha-ne'),
    slug(item.kind || 'event'),
    slug(item.title),
    slug(item.event_date ?? item.day_of_week ?? 'any'),
    slug(item.start_time || '0000')
  ].join(':');
}

export function isExpiredEvent(item, nowIsoDate = new Date().toISOString().slice(0, 10)) {
  if (item.day_of_week !== null && item.day_of_week !== undefined) return false;
  if (!item.event_date) return false;
  return item.event_date < nowIsoDate;
}

export function shouldPreserveExisting(existingRow) {
  return Boolean(existingRow?.organizer_verified || existingRow?.organizer_locked);
}

export function evaluateLayer1(item) {
  if (TRUSTED_RECOVERY_KINDS.has(item.kind)) {
    return { status: 'approved', confidence: 0.99, tier: 'recovery', reason: 'Trusted recovery fellowship feed' };
  }
  const text = [
    item.title,
    item.place,
    item.venue,
    item.address,
    item.note,
    item.notes,
    item.description,
    item.source_label,
    ...(item.formats || [])
  ].filter(Boolean).join(' ');

  // Layer 1A runs BEFORE any sober/dry allowlist so zero-proof menus inside bars always reject.
  for (const rx of HARD_BLOCK_PATTERNS) {
    if (rx.test(text)) {
      return { status: 'rejected', confidence: 0.99, reason: `Layer 1 blocklist matched: ${rx.source}` };
    }
  }

  const contentText = [
    item.title,
    item.place,
    item.venue,
    item.address,
    item.note,
    item.notes,
    item.description,
    ...(item.formats || [])
  ].filter(Boolean).join(' ');

  // Ambiguity override routes fundraisers, galas, 21+, and evening beverage notes to review.
  for (const rx of AMBIGUOUS_REVIEW_PATTERNS) {
    if (rx.test(contentText)) {
      return { status: 'uncertain', confidence: 0.50, reason: 'Ambiguous alcohol/evening signal; requires review' };
    }
  }

  const host = extractHost(item.official_url || item.url);
  const explicitSober = HIGH_CONFIDENCE_SOBER_PATTERNS.some(rx => rx.test(contentText));
  if (hostMatchesList(host, TRUSTED_SOBER_DOMAINS) || explicitSober) {
    return { status: 'approved', confidence: 0.94, tier: 'sober_social', reason: 'Explicitly alcohol free or verified sober organizer' };
  }

  const placeText = [item.place, item.venue, item.address].filter(Boolean).join(' ');
  const trustedDryVenue = TRUSTED_DRY_VENUE_PATTERNS.some(rx => rx.test(placeText));
  if (hostMatchesList(host, TRUSTED_DRY_DOMAINS) || trustedDryVenue) {
    return { status: 'approved', confidence: 0.90, tier: 'city_activity', reason: 'Verified alcohol-free civic or community venue' };
  }

  return { status: 'uncertain', confidence: 0.55, reason: 'Needs Layer 2 AI or founder review' };
}

export async function evaluateLayer2AI(item, { apiKey, fetchImpl = fetch } = {}) {
  if (!apiKey) {
    return { status: 'pending_review', confidence: 0.55, reason: 'No AI classifier key set; routed to Founder Desk' };
  }
  const prompt = `Classify whether this community event is 100% strictly alcohol free and appropriate for a sober-only social app. Respond with JSON only: {"decision":"approved|pending_review|rejected","confidence":0.0,"reason":"short reason"}. Event: ${JSON.stringify({
    title: item.title, place: item.place, notes: item.notes, source: item.source_label
  })}`;

  try {
    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) return { status: 'pending_review', confidence: 0.5, reason: `AI classifier HTTP ${res.status}` };
    const json = await res.json();
    const parsed = JSON.parse(json.choices?.[0]?.message?.content || '{}');
    const decision = parsed.decision;
    const confidence = Number(parsed.confidence || 0);
    if (decision === 'approved' && confidence >= 0.85) {
      return { status: 'approved', confidence, reason: parsed.reason || 'AI verified strictly sober' };
    }
    if (decision === 'rejected' && confidence >= 0.75) {
      return { status: 'rejected', confidence, reason: parsed.reason || 'AI rejected alcohol risk' };
    }
    return { status: 'pending_review', confidence, reason: parsed.reason || 'Low confidence; routed to Founder Desk' };
  } catch (err) {
    return { status: 'pending_review', confidence: 0.4, reason: `AI classifier unavailable: ${err.message}` };
  }
}

export async function evaluateGuardrails(item, options = {}) {
  const l1 = evaluateLayer1(item);
  if (l1.status === 'approved' || l1.status === 'rejected') {
    return { ...l1, dedupe_key: normalizeDedupeKey(item) };
  }
  const l2 = await evaluateLayer2AI(item, options);
  return { ...l2, dedupe_key: normalizeDedupeKey(item) };
}
