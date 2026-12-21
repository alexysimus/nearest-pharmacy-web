import en from '../../shared/copy/en.json';
import fi from '../../shared/copy/fi.json';
import sv from '../../shared/copy/sv.json';

export type Locale = 'en' | 'fi' | 'sv';
export type CopyKey = keyof typeof en;
export type CopyDict = Record<CopyKey, string>;

export const LOCALES: readonly Locale[] = ['fi', 'en', 'sv'];

export const NUMBER_LOCALES: Readonly<Record<Locale, string>> = {
  en: 'en-GB',
  fi: 'fi-FI',
  sv: 'sv-FI',
};

export const COPY: Readonly<Record<Locale, CopyDict>> = {
  en,
  fi,
  sv,
};

const STORAGE_KEY = 'nearest-pharmacy-lang';

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'fi' || value === 'sv';
}

export function loadSavedLocale(): Locale {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // Ignore storage access errors in restricted/private contexts.
  }
  return 'en';
}

export function saveLocale(locale: Locale): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, locale);
  } catch {
    // Ignore storage access errors.
  }
}

export function t(
  locale: Locale,
  key: CopyKey,
  params?: Readonly<Record<string, string | number>>,
): string {
  let template = COPY[locale][key] ?? en[key];
  if (!params) return template;
  for (const [paramKey, paramValue] of Object.entries(params)) {
    template = template.replaceAll(`{${paramKey}}`, String(paramValue));
  }
  return template;
}
