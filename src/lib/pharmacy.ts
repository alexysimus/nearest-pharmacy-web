export interface PharmacyRecord {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address?: string | null;
  postcode?: string | null;
  city?: string | null;
  openingHours?: string | null;
  phone?: string | null;
  website?: string | null;
}

export interface RankedPharmacy extends PharmacyRecord {
  distanceKm: number;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface CityPreset extends Coordinates {
  id: string;
  name: string;
  names: Readonly<Record<'en' | 'fi' | 'sv', string>>;
}

export const EARTH_RADIUS_KM = 6371.0;

export const DEFAULT_LOCATION: CityPreset = {
  id: 'helsinki-central',
  name: 'Helsinki Central',
  names: {
    en: 'Helsinki Central',
    fi: 'Helsingin keskusta',
    sv: 'Helsingfors centrum',
  },
  latitude: 60.1699,
  longitude: 24.9384,
};

export const CITY_PRESETS: readonly CityPreset[] = [
  DEFAULT_LOCATION,
  {
    id: 'espoo-tapiola',
    name: 'Espoo, Tapiola',
    names: {
      en: 'Espoo, Tapiola',
      fi: 'Espoo, Tapiola',
      sv: 'Esbo, Hagalund',
    },
    latitude: 60.1756,
    longitude: 24.8058,
  },
  {
    id: 'tampere',
    name: 'Tampere',
    names: {
      en: 'Tampere',
      fi: 'Tampere',
      sv: 'Tammerfors',
    },
    latitude: 61.4978,
    longitude: 23.761,
  },
  {
    id: 'turku',
    name: 'Turku',
    names: {
      en: 'Turku',
      fi: 'Turku',
      sv: 'Åbo',
    },
    latitude: 60.4518,
    longitude: 22.2666,
  },
  {
    id: 'oulu',
    name: 'Oulu',
    names: {
      en: 'Oulu',
      fi: 'Oulu',
      sv: 'Uleåborg',
    },
    latitude: 65.0121,
    longitude: 25.4651,
  },
];

export function getPresetName(preset: CityPreset, locale: 'en' | 'fi' | 'sv'): string {
  return preset.names[locale] ?? preset.name;
}

export const FINLAND_BOUNDS = {
  minLat: 59,
  maxLat: 71,
  minLon: 19,
  maxLon: 32,
} as const;

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lon2 - lon1);

  const sinHalfPhi = Math.sin(dPhi / 2);
  const sinHalfLambda = Math.sin(dLambda / 2);
  const a = Math.min(
    1,
    Math.max(
      0,
      sinHalfPhi * sinHalfPhi +
        Math.cos(phi1) * Math.cos(phi2) * sinHalfLambda * sinHalfLambda,
    ),
  );
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function rankPharmacies<T extends { id: string; name: string; latitude: number; longitude: number }>(
  pharmacies: readonly T[],
  userLat: number,
  userLon: number,
): (T & { distanceKm: number })[] {
  const ranked = pharmacies.map((item) => ({
    ...item,
    distanceKm: haversineKm(userLat, userLon, item.latitude, item.longitude),
  }));
  ranked.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    const nameA = a.name.toLowerCase();
    const nameB = b.name.toLowerCase();
    if (nameA < nameB) return -1;
    if (nameA > nameB) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });
  return ranked;
}

export function formatDistance(distanceKm: number, numberLocale: string): string {
  if (distanceKm < 1) {
    const meters = Math.round((distanceKm * 1000) / 10) * 10;
    return `${meters} m`;
  }
  const formatted = new Intl.NumberFormat(numberLocale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(distanceKm);
  return `${formatted} km`;
}

export function parseCoordinateInput(raw: string): number {
  const normalized = raw.trim().replace(/,/g, '.');
  if (!normalized || !/^-?\d+(?:\.\d+)?$/.test(normalized)) return Number.NaN;
  return Number.parseFloat(normalized);
}

export function isValidFinlandCoords(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= FINLAND_BOUNDS.minLat &&
    lat <= FINLAND_BOUNDS.maxLat &&
    lon >= FINLAND_BOUNDS.minLon &&
    lon <= FINLAND_BOUNDS.maxLon
  );
}

export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeTelHref(raw?: string | null): string | null {
  if (!raw) return null;
  const firstNumber = raw.split(';')[0]?.trim() ?? '';
  const cleaned = firstNumber.replace(/[^\d+\-()\s]/g, '').trim();
  if (!/\d{3,}/.test(cleaned)) return null;
  const compact = cleaned.replace(/\s+/g, '');
  return `tel:${compact}`;
}

export function getDirectionsUrl(latitude: number, longitude: number): string {
  const lat = latitude.toFixed(6);
  const lon = longitude.toFixed(6);
  return `https://www.openstreetmap.org/directions?to=${lat},${lon}`;
}

export function formatFullAddress(pharmacy: PharmacyRecord): string {
  const line = [pharmacy.address, [pharmacy.postcode, pharmacy.city].filter(Boolean).join(' ')]
    .filter((part) => part && part.trim().length > 0)
    .join(', ');
  return line;
}
