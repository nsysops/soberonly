import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getCalendars } from 'expo-localization';
import {
  isStrictlySoberEvent,
  resolveCityContext,
  placeFor,
  type CityContext,
  type PlaceInput,
  type RawEvent,
  type RawMeeting,
} from '@soberonly/core';
import omahaMeetingsJson from '../../../../public/data/omaha-meetings.json';
import cityListingsJson from '../../../../public/data/city-listings.json';
import {
  fetchOfficialUpdates,
  fetchListingStatus,
  type ListingStatusRow,
} from '@/lib/supabase';
import {
  loadCachedMeetings,
  loadCachedSchedule,
  saveCachedMeetings,
  saveCachedSchedule,
  loadLocalSavedIds,
  saveLocalSavedIds,
} from '@/lib/offlineCache';
import {
  evaluateTimezoneChange,
  type TimezonePromptInfo,
} from '@/lib/travelTimezone';

export interface TravelZoneOption {
  zone: string;
  shortLabel: string;
  label: string;
}

export const TRAVEL_ZONES: readonly TravelZoneOption[] = [
  { zone: '', shortLabel: 'Home', label: 'Local listing time (Central)' },
  { zone: 'America/New_York', shortLabel: 'ET', label: 'Eastern Time' },
  { zone: 'America/Chicago', shortLabel: 'CT', label: 'Central Time' },
  { zone: 'America/Denver', shortLabel: 'MT', label: 'Mountain Time' },
  { zone: 'America/Phoenix', shortLabel: 'MST', label: 'Arizona Time' },
  { zone: 'America/Los_Angeles', shortLabel: 'PT', label: 'Pacific Time' },
  { zone: 'America/Anchorage', shortLabel: 'AKT', label: 'Alaska Time' },
  { zone: 'Pacific/Honolulu', shortLabel: 'HT', label: 'Hawaii Time' },
] as const;

export interface DirectoryLink {
  label: string;
  url: string;
}

interface CityListingsFile {
  default: DirectoryLink[];
  byMarket?: Record<string, DirectoryLink[]>;
  byCity?: Record<string, DirectoryLink[]>;
}

const DEFAULT_PLACE: PlaceInput = { name: 'Omaha', state: 'NE', confirmed: true };
const BUNDLED_MEETINGS = (omahaMeetingsJson as RawMeeting[]) || [];
const DIRECTORY_DATA = (cityListingsJson as CityListingsFile) || { default: [] };

export type FreshnessTone = 'live' | 'cached' | 'bundled';

interface ScheduleContextValue {
  meetings: RawMeeting[];
  events: RawEvent[];
  filteredCount: number;
  listingStatus: ListingStatusRow[];
  lastSyncedAt: string | null;
  freshnessTone: FreshnessTone;
  freshnessLabel: string;
  isOffline: boolean;
  refreshing: boolean;
  selectedPlace: PlaceInput;
  cityContext: CityContext;
  cityLabel: string;
  cityShort: string;
  cityZone: string;
  travelZone: string;
  travelShortLabel: string;
  timezonePrompt: TimezonePromptInfo;
  directories: DirectoryLink[];
  savedIds: Set<string>;
  setSelectedPlace: (name: string, stateCode: string) => void;
  setTravelZone: (zone: string) => void;
  acceptTimezonePrompt: () => void;
  dismissTimezonePrompt: () => void;
  toggleSave: (id: string) => void;
  refresh: () => Promise<void>;
}

const ScheduleContext = createContext<ScheduleContextValue | null>(null);

function formatSyncTime(iso: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function readDeviceTimeZone(): string {
  try {
    const cals = getCalendars();
    const tz = cals?.[0]?.timeZone;
    if (tz) return tz;
  } catch {
    // Fallback to Intl below
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago';
  } catch {
    return 'America/Chicago';
  }
}

export function ScheduleProvider({ children }: { children: React.ReactNode }) {
  const [meetings, setMeetings] = useState<RawMeeting[]>(BUNDLED_MEETINGS);
  const [events, setEvents] = useState<RawEvent[]>([]);
  const [filteredCount, setFilteredCount] = useState(0);
  const [listingStatus, setListingStatus] = useState<ListingStatusRow[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [freshnessTone, setFreshnessTone] = useState<FreshnessTone>('bundled');
  const [isOffline, setIsOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedPlace, setSelectedPlaceState] = useState<PlaceInput>(DEFAULT_PLACE);
  const [travelZone, setTravelZoneState] = useState<string>('');
  const [dismissedZone, setDismissedZone] = useState<string>('');
  const [deviceZone] = useState<string>(() => readDeviceTimeZone());
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());

  const cityContext = useMemo(() => resolveCityContext(selectedPlace), [selectedPlace]);

  const cityShort = cityContext.place?.name || selectedPlace.name || 'Omaha';
  const cityLabel = cityContext.place
    ? `${cityContext.place.name}, ${cityContext.place.state}`
    : `${selectedPlace.name}, ${selectedPlace.state}`;
  const cityZone = cityContext.area?.zone || 'America/Chicago';

  const travelShortLabel = useMemo(() => {
    const found = TRAVEL_ZONES.find((t) => t.zone === travelZone);
    if (found) return found.shortLabel;
    return travelZone.split('/').pop()?.replace(/_/g, ' ') || '';
  }, [travelZone]);

  const timezonePrompt = useMemo(
    () =>
      evaluateTimezoneChange({
        homeZone: cityZone,
        deviceZone,
        activeTravelZone: travelZone,
        dismissedZone,
      }),
    [cityZone, deviceZone, travelZone, dismissedZone]
  );

  const directories = useMemo<DirectoryLink[]>(() => {
    if (cityContext.status === 'live' && cityContext.area) {
      const mList = DIRECTORY_DATA.byMarket?.[cityContext.area.id];
      if (Array.isArray(mList) && mList.length > 0) return mList;
    }
    const cityKey = `${cityShort.toLowerCase()}-${(selectedPlace.state || '').toLowerCase()}`;
    const cList = DIRECTORY_DATA.byCity?.[cityKey];
    if (Array.isArray(cList) && cList.length > 0) return cList;
    return Array.isArray(DIRECTORY_DATA.default) ? DIRECTORY_DATA.default : [];
  }, [cityContext, cityShort, selectedPlace.state]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [liveRes, statusRes] = await Promise.all([
        fetchOfficialUpdates(),
        fetchListingStatus(),
      ]);

      if (liveRes.live) {
        const nowIso = new Date().toISOString();
        setEvents(liveRes.events);
        setFilteredCount(liveRes.filteredCount);
        setListingStatus(statusRes);
        setLastSyncedAt(nowIso);
        setFreshnessTone('live');
        setIsOffline(false);
        await saveCachedSchedule({
          events: liveRes.events,
          filteredCount: liveRes.filteredCount,
          listingStatus: statusRes,
          lastSyncedAt: nowIso,
        });
      } else {
        setIsOffline(true);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [cachedMeetings, cached, localSaved] = await Promise.all([
        loadCachedMeetings(),
        loadCachedSchedule(),
        loadLocalSavedIds(),
      ]);
      if (!mounted) return;

      if (cachedMeetings.length > 0) {
        setMeetings(cachedMeetings);
      } else if (BUNDLED_MEETINGS.length > 0) {
        await saveCachedMeetings(BUNDLED_MEETINGS);
      }

      if (localSaved.length > 0) {
        setSavedIds(new Set(localSaved));
      }
      if (cached && Array.isArray(cached.events)) {
        const safeCached = cached.events.filter((ev) => isStrictlySoberEvent(ev));
        setEvents(safeCached);
        setFilteredCount(cached.filteredCount || 0);
        setListingStatus(Array.isArray(cached.listingStatus) ? cached.listingStatus : []);
        setLastSyncedAt(cached.lastSyncedAt || null);
        setFreshnessTone('cached');
      }
      await refresh();
    })();
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const setSelectedPlace = useCallback((name: string, stateCode: string) => {
    const resolved = placeFor(name, stateCode);
    if (!resolved) return;
    setSelectedPlaceState({
      name: resolved.name,
      state: resolved.state,
      confirmed: true,
    });
  }, []);

  const setTravelZone = useCallback((zone: string) => {
    setTravelZoneState(zone);
  }, []);

  const acceptTimezonePrompt = useCallback(() => {
    if (timezonePrompt.suggestedZone) {
      setTravelZoneState(timezonePrompt.suggestedZone);
    }
  }, [timezonePrompt.suggestedZone]);

  const dismissTimezonePrompt = useCallback(() => {
    if (timezonePrompt.suggestedZone) {
      setDismissedZone(timezonePrompt.suggestedZone);
    }
  }, [timezonePrompt.suggestedZone]);

  const toggleSave = useCallback((id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      void saveLocalSavedIds(Array.from(next));
      return next;
    });
  }, []);

  const freshnessLabel = useMemo(() => {
    const timeLabel = formatSyncTime(lastSyncedAt);
    if (freshnessTone === 'live') {
      return timeLabel ? `Verified ${timeLabel}` : 'Verified today';
    }
    return 'Offline cache';
  }, [freshnessTone, lastSyncedAt]);

  return (
    <ScheduleContext.Provider
      value={{
        meetings,
        events,
        filteredCount,
        listingStatus,
        lastSyncedAt,
        freshnessTone,
        freshnessLabel,
        isOffline,
        refreshing,
        selectedPlace,
        cityContext,
        cityLabel,
        cityShort,
        cityZone,
        travelZone,
        travelShortLabel,
        timezonePrompt,
        directories,
        savedIds,
        setSelectedPlace,
        setTravelZone,
        acceptTimezonePrompt,
        dismissTimezonePrompt,
        toggleSave,
        refresh,
      }}
    >
      {children}
    </ScheduleContext.Provider>
  );
}

export function useSchedule(): ScheduleContextValue {
  const ctx = useContext(ScheduleContext);
  if (!ctx) throw new Error('useSchedule must be used inside ScheduleProvider');
  return ctx;
}
