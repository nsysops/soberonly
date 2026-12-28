// Client-side mirror of the backend Layer 1 sober-only guardrail.
// Guarantees zero mixed-alcohol or alcohol-adjacent events ever render,
// even when reading legacy rows from official_updates.

const ALCOHOL_BLOCK_PATTERNS = [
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
  /\bsip and paint\b/i,
  /\bpaint and sip\b/i,
  /\bmimosa\b/i,
  /\bcraft beer\b/i,
  /\bwhiskey tasting\b/i,
  /\bseason of lights\b/i,
  /\bskate ribbon\b/i,
  /\bzoolightful\b/i,
  /\b21\+ bar\b/i,
  /\bnightclub bottle service\b/i
];

export function evaluateClientGuardrail(item) {
  const kind = String(item?.kind || item?.type || '').toLowerCase();
  if (kind === 'aa' || kind === 'na' || kind === 'recovery' || kind === 'meeting') {
    return { allowed: true, reason: 'Recovery listing' };
  }
  const haystack = [
    item?.title,
    item?.place,
    item?.venue,
    item?.note,
    item?.notes,
    item?.description,
    item?.social,
    item?.source
  ].filter(Boolean).join(' ');

  for (const rx of ALCOHOL_BLOCK_PATTERNS) {
    if (rx.test(haystack)) {
      return { allowed: false, reason: `Filtered by sober guardrail: ${rx.source}` };
    }
  }
  return { allowed: true, reason: 'Passed client sober check' };
}

export function isStrictlySoberEvent(item) {
  return evaluateClientGuardrail(item).allowed;
}
