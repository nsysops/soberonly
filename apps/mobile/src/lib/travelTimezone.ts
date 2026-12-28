// Pure Travel Mode timezone helpers (zero GPS, zero React Native imports).
// Uses zonedWallTimeToUtc and formatTravelTime from @soberonly/core.
import { formatTravelTime, zonedWallTimeToUtc } from '../../../../packages/core/src/schedule.js';

export interface TimezoneLabelInfo {
  zone: string;
  shortLabel: string;
  displayName: string;
}

const KNOWN_ZONE_LABELS: Record<string, TimezoneLabelInfo> = {
  'America/New_York': { zone: 'America/New_York', shortLabel: 'ET', displayName: 'Eastern Time' },
  'America/Detroit': { zone: 'America/New_York', shortLabel: 'ET', displayName: 'Eastern Time' },
  'America/Chicago': { zone: 'America/Chicago', shortLabel: 'CT', displayName: 'Central Time' },
  'America/Denver': { zone: 'America/Denver', shortLabel: 'MT', displayName: 'Mountain Time' },
  'America/Boise': { zone: 'America/Denver', shortLabel: 'MT', displayName: 'Mountain Time' },
  'America/Phoenix': { zone: 'America/Phoenix', shortLabel: 'MST', displayName: 'Arizona Time' },
  'America/Los_Angeles': { zone: 'America/Los_Angeles', shortLabel: 'PT', displayName: 'Pacific Time' },
  'America/Anchorage': { zone: 'America/Anchorage', shortLabel: 'AKT', displayName: 'Alaska Time' },
  'Pacific/Honolulu': { zone: 'Pacific/Honolulu', shortLabel: 'HT', displayName: 'Hawaii Time' },
};

export function normalizeZoneLabel(timeZone: string): TimezoneLabelInfo | null {
  if (!timeZone || typeof timeZone !== 'string') return null;
  const known = KNOWN_ZONE_LABELS[timeZone];
  if (known) return known;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    const abbr = parts.find((p) => p.type === 'timeZoneName')?.value || timeZone;
    return {
      zone: timeZone,
      shortLabel: abbr,
      displayName: timeZone.replace(/_/g, ' ').split('/').pop() || abbr,
    };
  } catch {
    return null;
  }
}

export interface TimezonePromptInfo {
  shouldPrompt: boolean;
  suggestedZone: string;
  shortLabel: string;
  displayName: string;
}

export function evaluateTimezoneChange(params: {
  homeZone: string;
  deviceZone: string;
  activeTravelZone: string;
  dismissedZone: string;
}): TimezonePromptInfo {
  const { homeZone, deviceZone, activeTravelZone, dismissedZone } = params;
  const homeInfo = normalizeZoneLabel(homeZone || 'America/Chicago');
  const deviceInfo = normalizeZoneLabel(deviceZone);

  if (!deviceInfo || !homeInfo) {
    return { shouldPrompt: false, suggestedZone: '', shortLabel: '', displayName: '' };
  }

  // Compare canonical zones so aliases like America/Detroit match America/New_York
  if (deviceInfo.zone === homeInfo.zone) {
    return { shouldPrompt: false, suggestedZone: '', shortLabel: '', displayName: '' };
  }
  if (activeTravelZone && activeTravelZone === deviceInfo.zone) {
    return { shouldPrompt: false, suggestedZone: '', shortLabel: '', displayName: '' };
  }
  if (dismissedZone && dismissedZone === deviceInfo.zone) {
    return { shouldPrompt: false, suggestedZone: '', shortLabel: '', displayName: '' };
  }

  return {
    shouldPrompt: true,
    suggestedZone: deviceInfo.zone,
    shortLabel: deviceInfo.shortLabel,
    displayName: deviceInfo.displayName,
  };
}

export function formatTimeComparison(params: {
  isoDate: string;
  hhmm: string;
  sourceZone?: string;
  targetZone: string;
  targetLabel?: string;
}): { utcIso: string | null; convertedLabel: string } {
  const sourceZone = params.sourceZone || 'America/Chicago';
  const instant = zonedWallTimeToUtc(params.isoDate, params.hhmm, sourceZone);
  if (!instant) {
    return { utcIso: null, convertedLabel: '' };
  }
  const convertedLabel = formatTravelTime({
    isoDate: params.isoDate,
    hhmm: params.hhmm,
    sourceZone,
    targetZone: params.targetZone,
    targetCity: params.targetLabel || '',
  });
  return {
    utcIso: instant.toISOString(),
    convertedLabel,
  };
}
