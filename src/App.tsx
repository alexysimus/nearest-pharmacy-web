import { useCallback, useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import rawPharmacies from '../shared/data/pharmacies.json';
import { LocationPickerDialog } from './components/LocationPickerDialog';
import { PharmacyDetailDialog } from './components/PharmacyDetailDialog';
import { PharmacyList, type PharmacyWithStatus } from './components/PharmacyList';
import { PharmacyMap } from './components/PharmacyMap';
import { useBottomSheet, useGeolocation, useNow, usePrefersReducedMotion } from './hooks';
import {
  LOCALES,
  loadSavedLocale,
  saveLocale,
  t,
  type Locale,
} from './lib/i18n';
import { getOpenStatus } from './lib/openingHours';
import {
  CITY_PRESETS,
  DEFAULT_LOCATION,
  getPresetName,
  rankPharmacies,
  type CityPreset,
  type Coordinates,
  type PharmacyRecord,
} from './lib/pharmacy';
import { filterPharmaciesByQuery } from './lib/search';

const PHARMACIES = rawPharmacies as readonly PharmacyRecord[];
const INITIAL_VISIBLE_COUNT = 10;

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadSavedLocale());
  const [userLocation, setUserLocation] = useState<Coordinates>({
    latitude: DEFAULT_LOCATION.latitude,
    longitude: DEFAULT_LOCATION.longitude,
  });
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(DEFAULT_LOCATION.id);
  const [customLocationLabel, setCustomLocationLabel] = useState<string>(DEFAULT_LOCATION.name);
  const [query, setQuery] = useState('');
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectionOrigin, setSelectionOrigin] = useState<'list' | 'map' | null>(null);
  const [detailPharmacy, setDetailPharmacy] = useState<PharmacyWithStatus | null>(null);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);

  const now = useNow();
  const reducedMotion = usePrefersReducedMotion();
  const sheet = useBottomSheet(true);

  const handleGpsCoords = useCallback((coords: Coordinates) => {
    setUserLocation(coords);
    setSelectedId(null);
    setSelectionOrigin(null);
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  }, []);

  const geo = useGeolocation(handleGpsCoords);

  // Step 2b: Keep <html lang>, document.title, and localStorage synced in place
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t(locale, 'appTitle');
    saveLocale(locale);
  }, [locale]);

  const rankedWithStatus = useMemo<PharmacyWithStatus[]>(() => {
    const ranked = rankPharmacies(PHARMACIES, userLocation.latitude, userLocation.longitude);
    return ranked.map((item) => ({
      ...item,
      status: getOpenStatus(item.openingHours, now),
    }));
  }, [userLocation.latitude, userLocation.longitude, now]);

  const filteredPharmacies = useMemo(() => {
    let result = rankedWithStatus;
    if (openNowOnly) {
      result = result.filter((p) => p.status === 'open');
    }
    if (query.trim()) {
      result = filterPharmaciesByQuery(result, query);
    }
    return result;
  }, [rankedWithStatus, openNowOnly, query]);

  const handleSelectFromList = useCallback(
    (id: string) => {
      sheet.capSheetRatio(0.72);
      setSelectedId(id);
      setSelectionOrigin('list');
    },
    [sheet],
  );

  // Pure Option A (Apple Maps style): pin tap highlights pin & opens Detail Dialog directly
  // without expanding the nearby list or yanking the mobile bottom sheet open.
  const handleSelectFromMap = useCallback(
    (id: string) => {
      const target = filteredPharmacies.find((p) => p.id === id) ?? null;
      setSelectedId(id);
      setSelectionOrigin('map');
      if (target) {
        setDetailPharmacy(target);
      }
    },
    [filteredPharmacies],
  );

  const handleSelectPreset = useCallback(
    (preset: CityPreset) => {
      setUserLocation({ latitude: preset.latitude, longitude: preset.longitude });
      setSelectedPresetId(preset.id);
      setCustomLocationLabel(preset.name);
      geo.markManual();
      setSelectedId(null);
      setSelectionOrigin(null);
      setVisibleCount(INITIAL_VISIBLE_COUNT);
    },
    [geo],
  );

  const handleApplyCustomCoords = useCallback(
    (coords: Coordinates, label: string) => {
      setUserLocation(coords);
      setSelectedPresetId(null);
      setCustomLocationLabel(label);
      geo.markManual();
      setSelectedId(null);
      setSelectionOrigin(null);
      setVisibleCount(INITIAL_VISIBLE_COUNT);
    },
    [geo],
  );

  const handleSearchKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    // IME composition guard (CJK / accented input)
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && query) {
      setQuery('');
      setVisibleCount(INITIAL_VISIBLE_COUNT);
    }
  }, [query]);

  const locationLabel = useMemo(() => {
    if (!selectedPresetId) return customLocationLabel;
    const preset = CITY_PRESETS.find((item) => item.id === selectedPresetId);
    return preset ? getPresetName(preset, locale) : customLocationLabel;
  }, [selectedPresetId, customLocationLabel, locale]);

  const locationStatusText = useMemo(() => {
    switch (geo.mode) {
      case 'locating':
        return t(locale, 'locationLocating');
      case 'gps':
        return t(locale, 'locationUsingGps');
      case 'denied':
        return t(locale, 'locationDeniedBanner', { city: locationLabel });
      case 'error':
        return t(locale, 'locationErrorBanner', { city: locationLabel });
      case 'manual':
        return t(locale, 'locationManualLabel', { city: locationLabel });
      default:
        return t(locale, 'locationDefaultBanner');
    }
  }, [geo.mode, locale, locationLabel]);

  const resultsLabel =
    filteredPharmacies.length === 1
      ? t(locale, 'resultsCountSingle', { count: 1 })
      : t(locale, 'resultsCount', { count: filteredPharmacies.length });

  return (
    <div className="app-shell relative flex flex-col lg:flex-row">
      {/* Side Panel (Desktop >= 1024px) / Bottom Sheet (Mobile < 1024px) */}
      <aside
        ref={sheet.sheetRef}
        aria-label={t(locale, 'appTitle')}
        style={{ transform: sheet.transformStyle }}
        className={`mobile-sheet absolute inset-x-0 bottom-0 z-20 flex h-[92dvh] flex-col overflow-hidden rounded-t-[24px] border-t border-[#E7EAF0] bg-[#F5F6F9] shadow-[0_-12px_36px_rgba(11,27,49,0.16)] lg:static lg:h-full lg:w-[430px] lg:shrink-0 lg:!transform-none lg:rounded-none lg:border-t-0 lg:border-r lg:shadow-none xl:w-[460px] ${
          sheet.isDragging ? 'dragging' : ''
        }`}
      >
        {/* Seamless Nordic ambient header (drag pill merged directly inside on mobile) */}
        <header className="ambient-header shrink-0 border-b border-[#E7EAF0] px-4 pt-1.5 pb-3.5 sm:px-5 lg:pt-5">
          {/* Mobile draggable top handle + compact collapsed bar (~76px total) */}
          <div
            style={{ touchAction: 'none' }}
            className="select-none lg:hidden"
            {...sheet.dragZoneProps}
          >
            <div className="flex justify-center pt-1 pb-1">
              <button
                type="button"
                aria-expanded={sheet.isExpanded}
                aria-label={t(locale, 'sheetHandleLabel')}
                onClick={sheet.handleClick}
                className="flex min-h-6 w-24 cursor-grab items-center justify-center rounded-full active:cursor-grabbing"
              >
                <span className="h-1.5 w-11 rounded-full bg-[#B9C2D4]" aria-hidden="true" />
              </button>
            </div>

            <div className="flex h-10 items-center justify-between gap-2 pb-1">
              <span className="truncate text-xl font-semibold tracking-[-0.025em] leading-tight text-[#0B1B31]">
                {t(locale, 'appTitle')}
              </span>
              <span className="shrink-0 rounded-full border border-[#E7EAF0] bg-white/80 px-2.5 py-0.5 text-xs font-medium tabular-nums text-[#33415C]">
                {filteredPharmacies.length}
              </span>
            </div>
          </div>

          {/* Desktop heading + FI | EN | SV toggle (on mobile, toggle sits cleanly inside expanded body) */}
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2.5 lg:mt-0 lg:items-start">
            <div className="min-w-0 flex-1">
              <h1 className="hidden text-2xl font-semibold tracking-[-0.025em] leading-tight text-[#0B1B31] lg:block">
                {t(locale, 'appTitle')}
              </h1>
              <p className="text-[13px] text-[#66738D] lg:mt-0.5">{t(locale, 'appSubtitle')}</p>
            </div>

            {/* FI | EN | SV in-place language toggle */}
            <nav
              aria-label={t(locale, 'languageLabel')}
              className="inline-flex shrink-0 rounded-full border border-[#E7EAF0] bg-white p-0.5"
            >
              {LOCALES.map((code) => {
                const active = code === locale;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLocale(code)}
                    className={`inline-flex min-h-9 min-w-10 items-center justify-center rounded-full px-2.5 text-xs uppercase tracking-wide transition-colors ${
                      active
                        ? 'bg-[#E9F6FF] font-semibold text-[#12315E]'
                        : 'font-medium text-[#66738D] hover:text-[#0B1B31]'
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Location status bar */}
          <div className="mt-3 rounded-xl border border-[#E7EAF0] bg-white/90 px-3 py-2">
            <p className="text-xs leading-snug text-[#33415C]" role="status" aria-live="polite">
              {locationStatusText}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={geo.requestLocation}
                disabled={geo.mode === 'locating'}
                className="inline-flex min-h-9 items-center justify-center rounded-lg bg-[#0F1012] px-3 text-xs font-medium text-white hover:bg-[#0B1B31] disabled:opacity-70"
              >
                {geo.mode === 'locating'
                  ? t(locale, 'locationLocating')
                  : t(locale, 'locationUseGps')}
              </button>
              <button
                type="button"
                onClick={() => setLocationPickerOpen(true)}
                className="inline-flex min-h-9 items-center justify-center rounded-lg border border-[#E7EAF0] bg-white px-3 text-xs font-medium text-[#0B1B31] hover:bg-[#FAFBFD]"
              >
                {t(locale, 'locationChange')}
              </button>
            </div>
          </div>

          {/* Search input */}
          <div className="relative mt-3">
            <label htmlFor="pharmacy-search" className="sr-only">
              {t(locale, 'searchPlaceholder')}
            </label>
            <input
              id="pharmacy-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={t(locale, 'searchPlaceholder')}
              autoComplete="off"
              className="min-h-11 w-full rounded-xl border border-[#E7EAF0] bg-white pr-10 pl-3.5 text-sm text-[#0B1B31] placeholder:text-[#66738D]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setVisibleCount(INITIAL_VISIBLE_COUNT);
                }}
                aria-label={t(locale, 'searchClear')}
                className="absolute top-1/2 right-1 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#66738D] hover:bg-[#F5F6F9] hover:text-[#0B1B31]"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}
          </div>

          {/* Open now filter + result count */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              aria-pressed={openNowOnly}
              onClick={() => {
                setOpenNowOnly((prev) => !prev);
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                openNowOnly
                  ? 'border-[#1FB3A6] bg-[#D7F1EF] text-[#0B7C74]'
                  : 'border-[#E7EAF0] bg-white text-[#33415C] hover:bg-[#FAFBFD]'
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  openNowOnly ? 'bg-[#1FB3A6]' : 'bg-[#B9C2D4]'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{t(locale, 'openNowOnly')}</span>
            </button>

            <span
              className="text-xs font-medium tabular-nums text-[#66738D]"
              role="status"
              aria-live="polite"
            >
              {resultsLabel}
            </span>
          </div>
        </header>

        {/* Scrollable results list + privacy/ODbL footer */}
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5">
          <PharmacyList
            items={filteredPharmacies}
            visibleCount={visibleCount}
            selectedId={selectedId}
            selectionOrigin={selectionOrigin}
            locale={locale}
            query={query}
            openNowOnly={openNowOnly}
            reducedMotion={reducedMotion}
            onSelect={handleSelectFromList}
            onOpenDetail={(pharmacy) => setDetailPharmacy(pharmacy)}
            onShowMore={() => setVisibleCount((count) => count + 10)}
            onResetOpenNow={() => {
              setOpenNowOnly(false);
              setVisibleCount(INITIAL_VISIBLE_COUNT);
            }}
            onClearSearch={() => {
              setQuery('');
              setVisibleCount(INITIAL_VISIBLE_COUNT);
            }}
            onOpenLocationPicker={() => setLocationPickerOpen(true)}
          />

          <footer className="mt-5 space-y-1 border-t border-[#E7EAF0] pt-3 pb-4 text-xs leading-relaxed text-[#66738D]">
            <p>{t(locale, 'privacyNote')}</p>
            <p>{t(locale, 'attribution')}</p>
          </footer>
        </main>
      </aside>

      {/* Single shared Leaflet map instance (fills screen on mobile, right panel on desktop) */}
      <div className="absolute inset-0 z-0 lg:relative lg:inset-auto lg:h-full lg:flex-1">
        <PharmacyMap
          pharmacies={filteredPharmacies}
          userLocation={userLocation}
          selectedId={selectedId}
          selectionOrigin={selectionOrigin}
          locale={locale}
          isLocating={geo.mode === 'locating'}
          reducedMotion={reducedMotion}
          bottomObstructionPx={sheet.visibleHeightPx}
          onSelectFromMap={handleSelectFromMap}
          onLocateMe={geo.requestLocation}
        />
      </div>

      {/* Native <dialog> modals */}
      <PharmacyDetailDialog
        pharmacy={detailPharmacy}
        locale={locale}
        onClose={() => setDetailPharmacy(null)}
      />

      <LocationPickerDialog
        open={locationPickerOpen}
        locale={locale}
        onClose={() => setLocationPickerOpen(false)}
        onSelectPreset={handleSelectPreset}
        onApplyCustom={handleApplyCustomCoords}
      />
    </div>
  );
}
