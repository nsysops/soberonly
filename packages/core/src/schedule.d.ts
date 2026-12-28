export const DAY_NAMES: string[];

export interface NowParts {
  weekday: string;
  dayIdx: number;
  isoDate: string;
  hhmm: string;
  label: string;
}

export interface EventClassification {
  cat: 'recovery' | 'social' | 'activity';
  tag: string;
}

export interface RawEvent {
  id: string;
  title: string;
  kind?: string;
  social?: string;
  date?: string;
  time?: string;
  endDate?: string;
  end?: string;
  place?: string;
  address?: string;
  city?: string;
  note?: string;
  source?: string;
  checked?: string;
  url?: string;
  img?: string;
  marketId?: string;
  organizerReviewed?: boolean;
  liveSource?: string;
  [key: string]: unknown;
}

export interface RawMeeting {
  id: string;
  kind: 'AA' | 'NA' | string;
  day: number;
  dayName?: string;
  time: string;
  title: string;
  place?: string;
  address?: string;
  city?: string;
  formats?: string[];
  url?: string;
  source?: string;
}

export interface ScheduleItem {
  id: string;
  type: 'event' | 'meeting';
  cat: 'recovery' | 'social' | 'activity' | 'AA' | 'NA' | string;
  tag: string;
  isRecovery: boolean;
  title: string;
  when: string;
  place?: string;
  address?: string;
  city?: string;
  date: string;
  time: string;
  endDate?: string;
  end?: string;
  note?: string;
  formats?: string[];
  source?: string;
  checked?: string;
  url?: string;
  img?: string;
}

export type SchedulePeriod = 'today' | 'tonight' | 'tomorrow' | 'weekend' | 'date' | 'week' | 'upcoming';
export type ScheduleCategory = 'all' | 'outings' | 'social' | 'recovery' | 'activity' | 'AA' | 'NA';
export type FormatFilter = '' | 'open' | 'wheelchair' | 'online' | 'spanish';

export interface ScheduleQuery {
  events?: RawEvent[];
  meetings?: RawMeeting[];
  cityShort?: string;
  timeZone?: string;
  period?: SchedulePeriod;
  selectedDate?: string;
  category?: ScheduleCategory;
  formatFilter?: FormatFilter;
  search?: string;
  now?: NowParts | null;
}

export interface HeroHighlights {
  mode: 'today' | 'upcoming';
  items: ScheduleItem[];
}

export interface Occurrence {
  date: string;
  time: string;
  endDate?: string;
  end?: string;
}

export function isValidIsoDate(val: unknown): val is string;
export function isValidHhmm(val: unknown): val is string;
export function localNowParts(timeZone?: string, refDate?: Date): NowParts;
export function shiftIsoDate(iso: string, offsetDays: number): string;
export function dayIndexFromIso(iso: string): number;
export function formatTime12(hhmm?: string): string;
export function formatShortDate(iso?: string): string;
export function classifyEvent(ev?: Partial<RawEvent> | null): EventClassification;
export function resolveNextMeetingDate(meeting: Pick<RawMeeting, 'day' | 'time'>, now: NowParts): string;
export function resolveWeekendDates(now: NowParts): Array<{ iso: string; dayIdx: number }>;
export function eventOverlapsDate(ev: Partial<RawEvent> | null | undefined, isoDate: string): boolean;
export function resolveEventOccurrence(
  ev: Partial<RawEvent> | null | undefined,
  period: SchedulePeriod,
  selectedDate: string,
  now: NowParts
): Occurrence | null;
export function resolveMeetingOccurrence(
  meeting: Partial<RawMeeting> | null | undefined,
  period: SchedulePeriod,
  selectedDate: string,
  now: NowParts
): { date: string; time: string } | null;
export function matchesFormat(formats: string[] | undefined, filter: string): boolean;
export function buildFilteredSchedule(query: ScheduleQuery): ScheduleItem[];
export function buildHeroHighlights(params: Omit<ScheduleQuery, 'period' | 'selectedDate' | 'category' | 'formatFilter' | 'search'>): HeroHighlights;
export function buildHomePreview(params: Omit<ScheduleQuery, 'period' | 'selectedDate' | 'category' | 'formatFilter' | 'search'>): ScheduleItem[];
export function buildIcsContent(opts: {
  id?: string;
  title?: string;
  venue?: string;
  isoDate?: string;
  timeStr?: string;
  endDate?: string;
  endTime?: string;
  timeZone?: string;
  discreet?: boolean;
  nowDate?: Date;
}): string | null;
export function zonedWallTimeToUtc(isoDate: string, hhmm: string, sourceZone?: string): Date | null;
export function formatTravelTime(opts: {
  isoDate: string;
  hhmm: string;
  sourceZone?: string;
  targetZone: string;
  targetCity?: string;
}): string;
