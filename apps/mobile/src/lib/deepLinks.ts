// Pure Universal Link / App Link parser and public-only share guard (zero React Native imports).

export interface AppDeepLinkTarget {
  pathname: '/(tabs)' | '/(tabs)/explore' | '/(tabs)/social' | '/(tabs)/my-week' | '/(tabs)/me';
  params?: Record<string, string>;
}

const AUTH_CALLBACK_RE = /(access_token=|refresh_token=|error_code=|error=access_denied|auth-callback)/i;

export function parseAppDeepLink(rawUrl: string | null | undefined): AppDeepLinkTarget | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  // Auth callbacks are handled exclusively by AuthContext's recovery state machine.
  if (AUTH_CALLBACK_RE.test(rawUrl)) return null;

  let path = '';
  let search = '';
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const isUniversal = host === 'soberonly.com' || host === 'www.soberonly.com';
    const isCustom = u.protocol === 'soberonly:';
    if (!isUniversal && !isCustom) return null;

    if (isUniversal) {
      if (!u.pathname.startsWith('/app')) return null;
      path = u.pathname.slice(4).replace(/^\/+|\/+$/g, '').toLowerCase();
    } else {
      const combined = `${host}/${u.pathname}`.replace(/^\/+|\/+$/g, '');
      path = combined.toLowerCase();
    }
    search = u.search;
  } catch {
    return null;
  }

  const qs = new URLSearchParams(search);
  const sub = qs.get('sub') || '';
  const eventId = qs.get('event') || '';
  const invite = qs.get('invite') || '';

  if (path === 'explore' || eventId) {
    return {
      pathname: '/(tabs)/explore',
      params: eventId ? { event: eventId } : undefined,
    };
  }
  if (path === 'social' || path === 'chat' || path === 'crews' || path === 'go' || path === 'free' || invite) {
    const resolvedSub =
      sub ||
      (path === 'chat'
        ? 'chat'
        : path === 'crews'
        ? 'crews'
        : path === 'go'
        ? 'go'
        : path === 'free'
        ? 'free'
        : 'go');
    return {
      pathname: '/(tabs)/social',
      params: invite ? { sub: resolvedSub, invite } : { sub: resolvedSub },
    };
  }
  if (path === 'my-week' || path === 'calendar') {
    return { pathname: '/(tabs)/my-week' };
  }
  if (path === 'me' || path === 'privacy') {
    return { pathname: '/(tabs)/me' };
  }
  return { pathname: '/(tabs)' };
}

export interface ShareableItemCandidate {
  id: string;
  type?: string;
  cat?: string;
  title: string;
  when?: string;
  place?: string;
  city?: string;
  url?: string;
}

// Strict privacy rule: only public sober events may be shared externally or in chat.
// Never allow sharing private AA/NA meetings or Home Group entries.
export function isShareablePublicEvent(item: ShareableItemCandidate | null | undefined): boolean {
  if (!item || !item.id || !item.title) return false;
  const type = String(item.type || '').toLowerCase();
  const cat = String(item.cat || '').toLowerCase();
  if (type === 'meeting' || type === 'home_group' || type === 'plan') return false;
  if (cat === 'aa' || cat === 'na' || cat === 'home_group') return false;
  return type === 'event' || cat === 'social' || cat === 'activity' || cat === 'recovery';
}

export function buildPublicEventSharePayload(
  item: ShareableItemCandidate | null | undefined
): { message: string; link: string } | null {
  if (!isShareablePublicEvent(item) || !item) return null;
  const link = `https://soberonly.com/app/explore?event=${encodeURIComponent(item.id)}`;
  const summary = [item.title, item.when, [item.place, item.city].filter(Boolean).join(', ')]
    .filter(Boolean)
    .join(', ');
  return {
    message: `${summary}\n${link}`,
    link,
  };
}
