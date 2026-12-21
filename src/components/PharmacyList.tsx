import { useEffect, useRef } from 'react';
import { NUMBER_LOCALES, t, type Locale } from '../lib/i18n';
import type { OpenStatus } from '../lib/openingHours';
import { formatDistance, formatFullAddress, type RankedPharmacy } from '../lib/pharmacy';

export interface PharmacyWithStatus extends RankedPharmacy {
  status: OpenStatus;
}

interface PharmacyListProps {
  items: readonly PharmacyWithStatus[];
  visibleCount: number;
  selectedId: string | null;
  selectionOrigin: 'list' | 'map' | null;
  locale: Locale;
  query: string;
  openNowOnly: boolean;
  reducedMotion: boolean;
  onSelect: (id: string) => void;
  onOpenDetail: (pharmacy: PharmacyWithStatus) => void;
  onShowMore: () => void;
  onResetOpenNow: () => void;
  onClearSearch: () => void;
  onOpenLocationPicker: () => void;
}

function StatusBadge({ status, locale }: { status: OpenStatus; locale: Locale }) {
  const badgeClass =
    status === 'open'
      ? 'status-badge-open'
      : status === 'closed'
        ? 'status-badge-closed'
        : 'status-badge-unknown';
  const dotClass =
    status === 'open'
      ? 'status-dot-open'
      : status === 'closed'
        ? 'status-dot-closed'
        : 'status-dot-unknown';
  const labelKey =
    status === 'open' ? 'statusOpen' : status === 'closed' ? 'statusClosed' : 'statusUnknown';

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
      <span className="truncate">{t(locale, labelKey)}</span>
    </span>
  );
}

export function PharmacyList({
  items,
  visibleCount,
  selectedId,
  selectionOrigin,
  locale,
  query,
  openNowOnly,
  reducedMotion,
  onSelect,
  onOpenDetail,
  onShowMore,
  onResetOpenNow,
  onClearSearch,
  onOpenLocationPicker,
}: PharmacyListProps) {
  const cardRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const numberLocale = NUMBER_LOCALES[locale];

  useEffect(() => {
    if (!selectedId || selectionOrigin !== 'map') return;
    const node = cardRefs.current.get(selectedId);
    if (!node) return;
    node.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [selectedId, selectionOrigin, visibleCount, reducedMotion]);

  if (items.length === 0) {
    const trimmedQuery = query.trim();
    if (openNowOnly && !trimmedQuery) {
      return (
        <div className="rounded-2xl border border-[#E7EAF0] bg-white p-5 text-center">
          <h3 className="text-[15px] font-semibold text-[#0B1B31]">
            {t(locale, 'emptyOpenNowTitle')}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[#33415C]">
            {t(locale, 'emptyOpenNowBody')}
          </p>
          <button
            type="button"
            onClick={onResetOpenNow}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0F1012] px-4 text-sm font-medium text-white hover:bg-[#0B1B31]"
          >
            {t(locale, 'showAll')}
          </button>
        </div>
      );
    }

    if (trimmedQuery) {
      return (
        <div className="rounded-2xl border border-[#E7EAF0] bg-white p-5 text-center">
          <h3 className="text-[15px] font-semibold text-[#0B1B31]">
            {t(locale, 'emptySearchTitle', { query: trimmedQuery })}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[#33415C]">
            {t(locale, 'emptySearchBody')}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0F1012] px-4 text-sm font-medium text-white hover:bg-[#0B1B31]"
            >
              {t(locale, 'searchClear')}
            </button>
            {openNowOnly && (
              <button
                type="button"
                onClick={onResetOpenNow}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E7EAF0] bg-white px-4 text-sm font-medium text-[#0B1B31] hover:bg-[#FAFBFD]"
              >
                {t(locale, 'showAll')}
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-[#E7EAF0] bg-white p-5 text-center">
        <h3 className="text-[15px] font-semibold text-[#0B1B31]">
          {t(locale, 'emptyDefaultTitle')}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[#33415C]">
          {t(locale, 'emptyDefaultBody')}
        </p>
        <button
          type="button"
          onClick={onOpenLocationPicker}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0F1012] px-4 text-sm font-medium text-white hover:bg-[#0B1B31]"
        >
          {t(locale, 'locationChange')}
        </button>
      </div>
    );
  }

  const visibleItems = items.slice(0, visibleCount);
  const remaining = items.length - visibleItems.length;

  return (
    <div className="space-y-2.5">
      <ul className="m-0 list-none space-y-2.5 p-0" aria-label={t(locale, 'appTitle')}>
        {visibleItems.map((pharmacy) => {
          const isSelected = pharmacy.id === selectedId;
          const address = formatFullAddress(pharmacy);

          return (
            <li
              key={pharmacy.id}
              ref={(el) => {
                if (el) {
                  cardRefs.current.set(pharmacy.id, el);
                } else {
                  cardRefs.current.delete(pharmacy.id);
                }
              }}
              className={`pharmacy-card relative cursor-pointer rounded-2xl p-3.5 ${isSelected ? 'pharmacy-card-selected' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      onOpenDetail(pharmacy);
                    } else {
                      onSelect(pharmacy.id);
                    }
                  }}
                  aria-pressed={isSelected}
                  className="min-w-0 flex-1 rounded-lg text-left after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[#1FB3A6] focus-visible:after:outline-offset-2"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span className="text-base font-semibold leading-snug text-[#0B1B31]">
                      {pharmacy.name}
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-[#0B1B31]">
                      {formatDistance(pharmacy.distanceKm, numberLocale)}
                    </span>
                  </div>
                  {address && (
                    <p className="mt-1 text-[13px] leading-snug text-[#66738D]">{address}</p>
                  )}
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={pharmacy.status} locale={locale} />
                <button
                  type="button"
                  onClick={() => onOpenDetail(pharmacy)}
                  className="relative z-10 inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-[#E7EAF0] bg-white px-3 text-[13px] font-medium text-[#12315E] hover:bg-[#FAFBFD]"
                >
                  {t(locale, 'detailsButton')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {remaining > 0 && (
        <button
          type="button"
          onClick={onShowMore}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#E7EAF0] bg-white px-4 text-sm font-medium text-[#0B1B31] hover:bg-[#FAFBFD]"
        >
          {t(locale, 'showMore', { count: Math.min(remaining, 10) })}
        </button>
      )}
    </div>
  );
}
