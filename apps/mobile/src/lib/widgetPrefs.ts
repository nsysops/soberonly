import * as SecureStore from 'expo-secure-store';
import { DEFAULT_WIDGET_PREFS, type WidgetPrefs } from '@/lib/widgetBridge';

const WIDGET_PREFS_KEY = 'so_widget_prefs_v1';

export async function loadWidgetPrefs(): Promise<WidgetPrefs> {
  try {
    const raw = await SecureStore.getItemAsync(WIDGET_PREFS_KEY);
    if (!raw) return DEFAULT_WIDGET_PREFS;
    const parsed = JSON.parse(raw) as Partial<WidgetPrefs>;
    return {
      discreetMode: parsed.discreetMode !== false,
      showDayCounter: Boolean(parsed.showDayCounter),
    };
  } catch {
    return DEFAULT_WIDGET_PREFS;
  }
}

export async function saveWidgetPrefs(prefs: WidgetPrefs): Promise<void> {
  try {
    await SecureStore.setItemAsync(WIDGET_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage write errors
  }
}
