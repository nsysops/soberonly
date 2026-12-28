export const SUPABASE_URL: string;
export const SUPABASE_KEY: string;
export const V3_TABLES_ENABLED: boolean;
export const RULES_VERSION: string;

export interface AppStoresConfig {
  live: boolean;
  iosUrl: string;
  androidUrl: string;
}

export const APP_STORES: AppStoresConfig;

export interface SocialLinksConfig {
  facebook: string;
  youtube: string;
  omahaAA: string;
  omahaNA: string;
  smart: string;
  dharma: string;
  email: string;
}

export const SOCIAL_LINKS: SocialLinksConfig;
