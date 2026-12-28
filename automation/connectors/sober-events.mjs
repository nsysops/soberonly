// Sober event feed connector. Every candidate event passes through the
// 3-layer sober-only guardrail before being eligible for publishing.
import { evaluateGuardrails, isExpiredEvent } from '../guardrails.mjs';

export async function normalizeAndFilterEvents(rawEvents, { citySlug, sourceLabel = 'Sober feed', aiApiKey } = {}) {
  const approved = [];
  const review = [];
  const rejected = [];

  for (const row of rawEvents || []) {
    const item = {
      city_slug: citySlug,
      kind: row.kind || 'Social',
      social: typeof row.social === 'string' ? row.social.trim() : '',
      title: String(row.title || '').trim(),
      day_of_week: null,
      event_date: row.date || row.event_date || null,
      start_time: row.time || row.start_time || null,
      end_date: row.endDate || row.end_date || null,
      end_time: row.end || row.end_time || null,
      place: String(row.place || row.venue || '').trim(),
      address: String(row.address || '').trim(),
      city_label: String(row.city || '').trim(),
      formats: Array.isArray(row.formats) ? row.formats : [],
      notes: String(row.note || row.notes || row.description || '').trim(),
      official_url: row.url && String(row.url).startsWith('https://') ? row.url : null,
      source_label: row.source || sourceLabel
    };

    if (!item.title || isExpiredEvent(item)) continue;

    const verdict = await evaluateGuardrails(item, { apiKey: aiApiKey });
    const sourceTier = verdict.tier || '';
    const nextKind = sourceTier === 'city_activity' ? 'City' : item.kind;
    const nextSocial = sourceTier === 'sober_social'
      ? (item.social || 'Sober social')
      : sourceTier === 'city_activity'
        ? ''
        : item.social;

    const record = {
      ...item,
      kind: nextKind,
      social: nextSocial,
      source_tier: sourceTier,
      dedupe_key: verdict.dedupe_key,
      guardrail_status: verdict.status,
      guardrail_confidence: verdict.confidence,
      guardrail_reason: verdict.reason
    };

    if (verdict.status === 'approved') approved.push(record);
    else if (verdict.status === 'rejected') rejected.push(record);
    else review.push(record);
  }

  return { approved, review, rejected };
}
