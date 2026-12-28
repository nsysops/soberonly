import { NativeModules, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type DiscreetIconId = 'classic_sun' | 'quiet_path' | 'calendar_mark' | 'warm_horizon';

export interface DiscreetAppIconOption {
  id: DiscreetIconId;
  nativeName: string;
  label: string;
  description: string;
  isDefault: boolean;
}

export const DISCREET_APP_ICONS: readonly DiscreetAppIconOption[] = [
  {
    id: 'classic_sun',
    nativeName: 'ClassicSun',
    label: 'Classic Sun',
    description: 'Rising sun and path mark on warm paper.',
    isDefault: true,
  },
  {
    id: 'quiet_path',
    nativeName: 'QuietPath',
    label: 'Quiet Path',
    description: 'Minimal stone tile with a quiet winding path.',
    isDefault: false,
  },
  {
    id: 'calendar_mark',
    nativeName: 'CalendarMark',
    label: 'Calendar Mark',
    description: 'Everyday schedule tile with a subtle green dot.',
    isDefault: false,
  },
  {
    id: 'warm_horizon',
    nativeName: 'WarmHorizon',
    label: 'Warm Horizon',
    description: 'Abstract sunrise bands with no lettering.',
    isDefault: false,
  },
] as const;

const ICON_STORAGE_KEY = 'so_discreet_app_icon';

export async function loadSelectedAppIcon(): Promise<DiscreetIconId> {
  try {
    const raw = await SecureStore.getItemAsync(ICON_STORAGE_KEY);
    if (raw && DISCREET_APP_ICONS.some((i) => i.id === raw)) {
      return raw as DiscreetIconId;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'classic_sun';
}

export interface SetIconResult {
  saved: boolean;
  appliedNative: boolean;
  message: string;
}

export async function selectDiscreetAppIcon(id: DiscreetIconId): Promise<SetIconResult> {
  const chosen = DISCREET_APP_ICONS.find((item) => item.id === id) || DISCREET_APP_ICONS[0];
  try {
    await SecureStore.setItemAsync(ICON_STORAGE_KEY, chosen.id);
  } catch {
    return {
      saved: false,
      appliedNative: false,
      message: 'Could not save icon preference on this device.',
    };
  }

  // Native switcher module hook for installed CNG / cloud builds.
  const nativeSwitcher = (
    NativeModules as Record<
      string,
      { setAlternateIcon?: (name: string | null) => Promise<void> } | undefined
    >
  ).SoberOnlyAppIcon;

  if (nativeSwitcher && typeof nativeSwitcher.setAlternateIcon === 'function') {
    try {
      await nativeSwitcher.setAlternateIcon(chosen.isDefault ? null : chosen.nativeName);
      return {
        saved: true,
        appliedNative: true,
        message: `${chosen.label} is now your home screen icon.`,
      };
    } catch {
      return {
        saved: true,
        appliedNative: false,
        message: `${chosen.label} saved. Restart the installed app if the icon does not update right away.`,
      };
    }
  }

  const platformLabel = Platform.OS === 'ios' ? 'iPhone' : 'Android';
  return {
    saved: true,
    appliedNative: false,
    message: `${chosen.label} saved. Home screen icon switching takes effect in the installed ${platformLabel} app build.`,
  };
}
