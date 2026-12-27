// Central runtime configuration for SoberOnly v3.
// Keeps your live Supabase project wired in so existing accounts,
// passkeys, calendar entries, and official updates continue working.
export const SUPABASE_URL = 'https://rgxzfzodlcjdmlsckihp.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_t5nloVONbrjtePMwqb60dA_CEzW6dYw';

// Set to true after running supabase/migrations/001_v3_nationwide_automation.sql
// so the client fetches live nationwide cities from Postgres without pre-migration 404s.
export const V3_TABLES_ENABLED = false;

// Matches beta_private.gate_auth() and beta_private.join_web() consent version.
export const RULES_VERSION = '2026-12-26';

// Flip live to true and paste store URLs when iOS and Android apps launch.
// The smart banner and download section switch automatically by device.
export const APP_STORES = {
  live: false,
  iosUrl: '',
  androidUrl: ''
};

export const SOCIAL_LINKS = {
  facebook: 'https://www.facebook.com/SoberOnly/',
  youtube: 'https://www.youtube.com/@SoberOnly',
  omahaAA: 'https://www.omahaaa.org/meetings/',
  omahaNA: 'https://omaha-na.org/',
  smart: 'https://smartrecovery.org/',
  dharma: 'https://recoverydharma.org/',
  email: 'soberonlyapp@gmail.com'
};
