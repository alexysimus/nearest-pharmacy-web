import { describe, expect, it } from 'vitest';
import fixtures from '../../shared/fixtures/contract_fixtures.json';
import en from '../../shared/copy/en.json';
import fi from '../../shared/copy/fi.json';
import sv from '../../shared/copy/sv.json';
import { formatOpeningHours, isOpenAtInstant } from '../lib/openingHours';
import {
  CITY_PRESETS,
  formatDistance,
  getDirectionsUrl,
  getPresetName,
  haversineKm,
  isValidFinlandCoords,
  parseCoordinateInput,
  rankPharmacies,
  sanitizeExternalUrl,
  sanitizeTelHref,
} from '../lib/pharmacy';

describe('shared contract_fixtures.json', () => {
  it('matches all openingHoursCases in Europe/Helsinki', () => {
    for (const testCase of fixtures.openingHoursCases) {
      const actual = isOpenAtInstant(testCase.openingHours, testCase.instantUtc);
      expect(actual, `${testCase.id}: ${testCase.note}`).toBe(testCase.expected);
    }
  });

  it('matches all distanceCases (Haversine R=6371 km)', () => {
    for (const testCase of fixtures.distanceCases) {
      const actual = haversineKm(testCase.lat1, testCase.lon1, testCase.lat2, testCase.lon2);
      expect(
        Math.abs(actual - testCase.expectedKm),
        `${testCase.id}: got ${actual}, expected ${testCase.expectedKm}`,
      ).toBeLessThanOrEqual(testCase.toleranceKm);
    }
  });

  it('matches deterministic rankingCase tie-breaking', () => {
    const { userLat, userLon, pharmacies, expectedOrder } = fixtures.rankingCase;
    const ranked = rankPharmacies(pharmacies, userLat, userLon);
    expect(ranked.map((item) => item.id)).toEqual(expectedOrder);
  });
});

describe('3-locale copy parity and copy hygiene', () => {
  const enKeys = Object.keys(en).sort();
  const fiKeys = Object.keys(fi).sort();
  const svKeys = Object.keys(sv).sort();

  it('has 100% key parity across en, fi, and sv', () => {
    expect(fiKeys).toEqual(enKeys);
    expect(svKeys).toEqual(enKeys);
  });

  it('contains non-empty strings and zero em-dashes', () => {
    for (const [localeName, dict] of [
      ['en', en],
      ['fi', fi],
      ['sv', sv],
    ] as const) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim().length, `${localeName}.${key} is empty`).toBeGreaterThan(0);
        expect(value.includes('\u2014'), `${localeName}.${key} contains em-dash`).toBe(false);
      }
    }
  });
});

describe('URL, phone, distance, and coordinate safety', () => {
  it('formats distances with locale decimal separator', () => {
    expect(formatDistance(0.354, 'en-GB')).toBe('350 m');
    expect(formatDistance(1.94, 'en-GB')).toBe('1.9 km');
    expect(formatDistance(1.94, 'fi-FI')).toBe('1,9 km');
    expect(formatDistance(1.94, 'sv-FI')).toBe('1,9 km');
  });

  it('parses Finnish comma decimals and validates Finland bounds', () => {
    expect(parseCoordinateInput('60,1699')).toBeCloseTo(60.1699, 4);
    expect(parseCoordinateInput(' 24.9384 ')).toBeCloseTo(24.9384, 4);
    expect(Number.isNaN(parseCoordinateInput('abc'))).toBe(true);
    expect(isValidFinlandCoords(60.1699, 24.9384)).toBe(true);
    expect(isValidFinlandCoords(50.0, 24.9384)).toBe(false);
    expect(isValidFinlandCoords(60.1699, 40.0)).toBe(false);
  });

  it('allows only http/https websites and safe tel links', () => {
    expect(sanitizeExternalUrl('https://example.fi')).toBe('https://example.fi/');
    expect(sanitizeExternalUrl('http://example.fi')).toBe('http://example.fi/');
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('data:text/html,<script>')).toBeNull();

    expect(sanitizeTelHref('+358 300 20200')).toBe('tel:+35830020200');
    expect(sanitizeTelHref('+358 9 123456;+358 9 654321')).toBe('tel:+3589123456');
    expect(sanitizeTelHref('invalid')).toBeNull();
  });

  it('never embeds user coordinates in directions links', () => {
    const url = getDirectionsUrl(60.169575, 24.939536);
    expect(url).toBe('https://www.openstreetmap.org/directions?to=60.169575,24.939536');
    expect(url.includes('from=')).toBe(false);
  });
});

describe('render-time opening hours and city preset localization', () => {
  it('formats standard multiline OSM opening hours in EN, FI, and SV', () => {
    const raw = 'Mo-Fr 08:00-20:00; Sa 09:00-18:00; Su,PH off';
    expect(formatOpeningHours(raw, 'en')).toEqual([
      'Mon-Fri 08:00-20:00',
      'Sat 09:00-18:00',
      'Sun, Public holidays Closed',
    ]);
    expect(formatOpeningHours(raw, 'fi')).toEqual([
      'ma-pe 08:00-20:00',
      'la 09:00-18:00',
      'su, pyhäpäivinä suljettu',
    ]);
    expect(formatOpeningHours(raw, 'sv')).toEqual([
      'mån-fre 08:00-20:00',
      'lör 09:00-18:00',
      'sön, helgdagar stängt',
    ]);
  });

  it('localizes 24/7 and preserves quoted comments verbatim', () => {
    expect(formatOpeningHours('24/7', 'en')).toEqual(['Open 24/7']);
    expect(formatOpeningHours('24/7', 'fi')).toEqual(['Avoinna 24/7']);
    expect(formatOpeningHours('24/7', 'sv')).toEqual(['Öppet 24/7']);

    expect(formatOpeningHours('Mo-Fr 09:00-17:00 "kesäisin; closed"', 'fi')).toEqual([
      'ma-pe 09:00-17:00 "kesäisin; closed"',
    ]);
  });

  it('returns an empty list for missing or blank opening hours', () => {
    expect(formatOpeningHours(null, 'en')).toEqual([]);
    expect(formatOpeningHours(undefined, 'fi')).toEqual([]);
    expect(formatOpeningHours('   ', 'sv')).toEqual([]);
  });

  it('localizes city presets across EN, FI, and SV without em-dashes', () => {
    const turku = CITY_PRESETS.find((preset) => preset.id === 'turku');
    const espoo = CITY_PRESETS.find((preset) => preset.id === 'espoo-tapiola');
    expect(turku && getPresetName(turku, 'fi')).toBe('Turku');
    expect(turku && getPresetName(turku, 'sv')).toBe('Åbo');
    expect(espoo && getPresetName(espoo, 'sv')).toBe('Esbo, Hagalund');

    for (const preset of CITY_PRESETS) {
      for (const locale of ['en', 'fi', 'sv'] as const) {
        const label = getPresetName(preset, locale);
        expect(label.trim().length).toBeGreaterThan(0);
        expect(label.includes('\u2014')).toBe(false);
      }
    }
  });
});
