/**
 * Lightweight zero-dependency Nordic local search (ADR-007).
 * Supports Unicode NFD diacritic folding, multi-token AND, compact no-space match,
 * Finnish double-letter collapse + bounded Damerau-Levenshtein <= 1 (len >= 4),
 * and FI/SV major-city aliases while preserving caller ranking order.
 */

import type { PharmacyRecord } from './pharmacy';

const CITY_ALIASES: Readonly<Record<string, string>> = {
  helsingfors: 'helsinki',
  helsinki: 'helsingfors',
  esbo: 'espoo',
  espoo: 'esbo',
  vanda: 'vantaa',
  vantaa: 'vanda',
  abo: 'turku',
  turku: 'abo',
  tammerfors: 'tampere',
  tampere: 'tammerfors',
  uleaborg: 'oulu',
  oulu: 'uleaborg',
};

export function foldText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseDoubles(token: string): string {
  return token.replace(/(.)\1+/g, '$1');
}

function withinEditDistanceOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;

  const la = a.length;
  const lb = b.length;
  let i = 0;
  let j = 0;
  let edits = 0;

  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (la === lb && a[i] === b[j + 1] && a[i + 1] === b[j]) {
      i += 2;
      j += 2;
    } else if (la > lb) {
      i += 1;
    } else if (lb > la) {
      j += 1;
    } else {
      i += 1;
      j += 1;
    }
  }
  return edits + (la - i) + (lb - j) <= 1;
}

function tokenMatches(token: string, haystackWords: readonly string[], compact: string): boolean {
  if (compact.includes(token)) return true;
  const collapsed = collapseDoubles(token);
  if (token.length >= 4 && collapseDoubles(compact).includes(collapsed)) return true;

  for (const word of haystackWords) {
    if (word.includes(token)) return true;
    if (token.length >= 4) {
      if (collapseDoubles(word).includes(collapsed)) return true;
      if (withinEditDistanceOne(token, word)) return true;
      if (withinEditDistanceOne(collapsed, collapseDoubles(word))) return true;
    }
  }
  return false;
}

export function filterPharmaciesByQuery<T extends PharmacyRecord>(
  pharmacies: readonly T[],
  rawQuery: string,
): T[] {
  const foldedQuery = foldText(rawQuery);
  if (!foldedQuery) return [...pharmacies];

  const tokens = foldedQuery.split(' ').filter(Boolean);
  return pharmacies.filter((pharmacy) => {
    const rawHaystack = [
      pharmacy.name,
      pharmacy.address ?? '',
      pharmacy.postcode ?? '',
      pharmacy.city ?? '',
    ].join(' ');
    const foldedHaystack = foldText(rawHaystack);
    const words = foldedHaystack.split(' ').filter(Boolean);
    const compact = words.join('');

    return tokens.every((token) => {
      if (tokenMatches(token, words, compact)) return true;
      const alias = CITY_ALIASES[token];
      return alias ? tokenMatches(alias, words, compact) : false;
    });
  });
}
