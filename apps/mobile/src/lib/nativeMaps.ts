import { Linking, Platform } from 'react-native';

export function buildMapsUrl(place: string, address?: string, city?: string): string {
  const query = [place, address, city].filter(Boolean).join(', ');
  const encoded = encodeURIComponent(query);
  if (Platform.OS === 'ios') {
    return `https://maps.apple.com/?q=${encoded}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encoded}`;
}

export function getMapsAppName(): string {
  return Platform.OS === 'ios' ? 'Apple Maps' : 'Google Maps';
}

export async function openNativeMaps(
  place: string,
  address?: string,
  city?: string
): Promise<boolean> {
  const query = [place, address, city].filter(Boolean).join(', ');
  if (!query) return false;
  try {
    await Linking.openURL(buildMapsUrl(place, address, city));
    return true;
  } catch {
    return false;
  }
}
