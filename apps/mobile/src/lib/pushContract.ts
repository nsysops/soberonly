// Pure Push Notification Privacy Contract helpers (zero React Native imports).
// Zero meeting names, Home Group titles, venue addresses, sobriety dates, or message bodies may leak.

export type PushTriggerType = 'msg' | 'req' | 'plan' | 'crew' | 'alert';

export interface SanitizedPushPayload {
  type: PushTriggerType;
  id: string;
}

export interface RedactedPushDisplay {
  title: 'SoberOnly';
  body: string;
  data: SanitizedPushPayload;
}

export const REDACTED_PUSH_COPY: Readonly<Record<PushTriggerType, string>> = {
  msg: 'New message',
  req: 'New connection request',
  plan: 'Shared plan updated',
  crew: 'Group plan update',
  alert: 'Schedule notice',
} as const;

const VALID_TYPES = new Set<string>(['msg', 'req', 'plan', 'crew', 'alert']);

export function sanitizePushPayload(
  raw: Record<string, unknown> | null | undefined
): SanitizedPushPayload {
  const rawType = typeof raw?.type === 'string' ? raw.type : 'alert';
  const type: PushTriggerType = VALID_TYPES.has(rawType) ? (rawType as PushTriggerType) : 'alert';
  const id = typeof raw?.id === 'string' ? raw.id.slice(0, 128) : '';
  return { type, id };
}

export function buildRedactedPushDisplay(
  raw: Record<string, unknown> | null | undefined
): RedactedPushDisplay {
  const data = sanitizePushPayload(raw);
  return {
    title: 'SoberOnly',
    body: REDACTED_PUSH_COPY[data.type],
    data,
  };
}

export interface PushNavigationTarget {
  pathname: '/(tabs)/social' | '/(tabs)/my-week' | '/(tabs)/explore';
  params?: Record<string, string>;
}

export function routeForPushPayload(
  raw: Record<string, unknown> | null | undefined
): PushNavigationTarget {
  const { type, id } = sanitizePushPayload(raw);
  if (type === 'msg') {
    return {
      pathname: '/(tabs)/social',
      params: id ? { sub: 'chat', person: id } : { sub: 'chat' },
    };
  }
  if (type === 'req') {
    return {
      pathname: '/(tabs)/social',
      params: { sub: 'chat' },
    };
  }
  if (type === 'plan') {
    return {
      pathname: '/(tabs)/social',
      params: id ? { sub: 'go', plan: id } : { sub: 'go' },
    };
  }
  if (type === 'crew') {
    return {
      pathname: '/(tabs)/social',
      params: id ? { sub: 'crews', crew: id } : { sub: 'crews' },
    };
  }
  return {
    pathname: '/(tabs)/my-week',
    params: id ? { item: id } : undefined,
  };
}
