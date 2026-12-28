import { SOCIAL_LINKS } from '@soberonly/core';
import { readCacheJson, writeCacheJson } from '@/lib/offlineCache';

export interface ReadingResource {
  id: string;
  label: string;
  note: string;
  url: string;
}

// Official public directory and literature links only (zero unlicensed bundled books or recordings).
export const OFFICIAL_READING_SHELF: readonly ReadingResource[] = [
  {
    id: 'aa-official',
    label: 'Official AA',
    note: 'Literature and meeting info',
    url: 'https://www.aa.org/',
  },
  {
    id: 'na-official',
    label: 'Official NA',
    note: 'Literature and resources',
    url: 'https://www.na.org/',
  },
  {
    id: 'smart-recovery',
    label: 'SMART Recovery',
    note: 'Tools and meeting finder',
    url: SOCIAL_LINKS.smart,
  },
  {
    id: 'recovery-dharma',
    label: 'Recovery Dharma',
    note: 'Official community site',
    url: SOCIAL_LINKS.dharma,
  },
  {
    id: 'omaha-aa',
    label: 'Omaha AA Meetings',
    note: 'Local Omaha directory',
    url: SOCIAL_LINKS.omahaAA,
  },
  {
    id: 'omaha-na',
    label: 'Eastern Nebraska NA',
    note: 'Local NA directory',
    url: SOCIAL_LINKS.omahaNA,
  },
] as const;

const READING_BOOKMARKS_KEY = 'reading_bookmarks_v1';

export async function loadReadingBookmarks(): Promise<string[]> {
  const { value } = await readCacheJson<string[]>(READING_BOOKMARKS_KEY);
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

export async function toggleReadingBookmark(id: string): Promise<string[]> {
  const current = await loadReadingBookmarks();
  const exists = current.includes(id);
  const next = exists ? current.filter((item) => item !== id) : [...current, id];
  await writeCacheJson(READING_BOOKMARKS_KEY, next);
  return next;
}
