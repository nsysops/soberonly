export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface LiveMarket {
  readonly id: string;
  readonly name: string;
  readonly state: string;
  readonly label: string;
  readonly zone: string;
  readonly lat: number;
  readonly lon: number;
  readonly live: boolean;
}

export interface PlaceInput {
  name: string;
  state: string;
  confirmed?: boolean;
}

export interface ResolvedPlace {
  id?: string;
  name: string;
  state: string;
  lat?: number;
  lon?: number;
  market?: string;
  zone?: string;
}

export interface NearbyMarket {
  id: string;
  name: string;
  state: string;
  miles: number;
}

export interface CityContext {
  status: 'choose' | 'live' | 'coming';
  place: ResolvedPlace | null;
  area: LiveMarket | null;
  nearby: NearbyMarket | null;
}

export interface PlaceSearchResult {
  name: string;
  state: string;
}

export const US_STATES: string[];
export const LIVE_MARKETS: readonly LiveMarket[];

export function miles(a: GeoPoint | null | undefined, b: GeoPoint | null | undefined): number;
export function installUsPlaces(rows: Array<[string, string, string, number, number]>): void;
export function loadUsPlaces(): Promise<boolean>;
export function isPlacesLoaded(): boolean;
export function placeFor(city: string, region: string): ResolvedPlace | null;
export function suggestFromCoords(coords?: { latitude: number; longitude: number; accuracy: number }): PlaceSearchResult | null;
export function resolveCityContext(inputPlace: PlaceInput | null | undefined, registry?: readonly LiveMarket[]): CityContext;
export function searchUsPlaces(fragment: string, stateCode?: string): PlaceSearchResult[];
export function marketSlugForPlace(place: { name?: string; state?: string } | null | undefined): string;
