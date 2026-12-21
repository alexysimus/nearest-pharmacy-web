import { describe, expect, it } from 'vitest';
import type { PharmacyRecord } from '../lib/pharmacy';
import { filterPharmaciesByQuery } from '../lib/search';

const SAMPLE: readonly PharmacyRecord[] = [
  {
    id: 'node/1',
    name: 'Töölön apteekki',
    latitude: 60.179,
    longitude: 24.925,
    address: 'Runeberginkatu 40',
    postcode: '00260',
    city: 'Helsinki',
  },
  {
    id: 'node/2',
    name: 'Kampin apteekki',
    latitude: 60.169,
    longitude: 24.931,
    address: 'Urho Kekkosen katu 1',
    postcode: '00100',
    city: 'Helsinki',
  },
  {
    id: 'node/3',
    name: 'Yliopiston apteekki',
    latitude: 60.17,
    longitude: 24.94,
    address: 'Mannerheimintie 5',
    postcode: '00100',
    city: 'Helsinki',
  },
  {
    id: 'node/4',
    name: 'Turun Keskusapteekki',
    latitude: 60.451,
    longitude: 22.266,
    address: 'Yliopistonkatu 22',
    postcode: '20100',
    city: 'Turku',
  },
  {
    id: 'node/5',
    name: 'Oulun Vanha Apteekki',
    latitude: 65.012,
    longitude: 25.465,
    address: 'Kirkkokatu 15',
    postcode: '90100',
    city: 'Oulu',
  },
];

describe('Nordic local search (ADR-007)', () => {
  it('folds diacritics (toolo -> Töölön apteekki)', () => {
    expect(filterPharmaciesByQuery(SAMPLE, 'toolo').map((p) => p.id)).toEqual(['node/1']);
  });

  it('tolerates Finnish double-letter omission (tolo -> Töölön apteekki)', () => {
    expect(filterPharmaciesByQuery(SAMPLE, 'tolo').map((p) => p.id)).toEqual(['node/1']);
  });

  it('tolerates 1-char edit for tokens >= 4 chars (kampi -> Kampin apteekki)', () => {
    expect(filterPharmaciesByQuery(SAMPLE, 'kampi').map((p) => p.id)).toEqual(['node/2']);
  });

  it('tolerates minor typo (apteki -> matches apteekki)', () => {
    expect(filterPharmaciesByQuery(SAMPLE, 'apteki').length).toBe(5);
  });

  it('matches compact no-space compound words (yliopistonapteekki)', () => {
    expect(filterPharmaciesByQuery(SAMPLE, 'yliopistonapteekki').map((p) => p.id)).toEqual([
      'node/3',
    ]);
  });

  it('maps Swedish major-city aliases (helsingfors -> Helsinki, åbo -> Turku)', () => {
    expect(filterPharmaciesByQuery(SAMPLE, 'helsingfors').map((p) => p.id)).toEqual([
      'node/1',
      'node/2',
      'node/3',
    ]);
    expect(filterPharmaciesByQuery(SAMPLE, 'åbo').map((p) => p.id)).toEqual(['node/4']);
    expect(filterPharmaciesByQuery(SAMPLE, 'uleåborg').map((p) => p.id)).toEqual(['node/5']);
  });

  it('applies multi-token AND preserving original order', () => {
    expect(filterPharmaciesByQuery(SAMPLE, 'mannerheimintie helsinki').map((p) => p.id)).toEqual([
      'node/3',
    ]);
    expect(filterPharmaciesByQuery(SAMPLE, 'kampi turku')).toEqual([]);
  });

  it('returns all items for blank query', () => {
    expect(filterPharmaciesByQuery(SAMPLE, '   ').length).toBe(5);
  });
});
