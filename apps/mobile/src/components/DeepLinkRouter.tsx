import { useEffect, useRef } from 'react';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { usePrivacy } from '@/context/PrivacyContext';
import { parseAppDeepLink } from '@/lib/deepLinks';
import { routeForPushPayload } from '@/lib/pushContract';

interface PendingNav {
  pathname: '/(tabs)' | '/(tabs)/explore' | '/(tabs)/social' | '/(tabs)/my-week' | '/(tabs)/me';
  params?: Record<string, string>;
}

// Routes incoming Universal Links, App Links, and redacted push taps only after biometric unlock.
export function DeepLinkRouter() {
  const router = useRouter();
  const { isLocked } = usePrivacy();
  const pendingRef = useRef<PendingNav | null>(null);
  const lockedRef = useRef(isLocked);
  lockedRef.current = isLocked;

  const navigateOrQueue = (target: PendingNav | null) => {
    if (!target) return;
    if (lockedRef.current) {
      pendingRef.current = target;
      return;
    }
    router.push({ pathname: target.pathname, params: target.params });
  };

  useEffect(() => {
    if (!isLocked && pendingRef.current) {
      const next = pendingRef.current;
      pendingRef.current = null;
      router.push({ pathname: next.pathname, params: next.params });
    }
  }, [isLocked, router]);

  useEffect(() => {
    const linkSub = Linking.addEventListener('url', ({ url }) => {
      navigateOrQueue(parseAppDeepLink(url));
    });

    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      navigateOrQueue(routeForPushPayload(data));
    });

    void Linking.getInitialURL()
      .then((url) => {
        if (url) navigateOrQueue(parseAppDeepLink(url));
      })
      .catch(() => undefined);

    return () => {
      linkSub.remove();
      notifSub.remove();
    };
  }, []);

  return null;
}
