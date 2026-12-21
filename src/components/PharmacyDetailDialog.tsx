import { useRef } from 'react';
import { useDialogLightDismiss } from '../hooks';
import { NUMBER_LOCALES, t, type Locale } from '../lib/i18n';
import { formatOpeningHours } from '../lib/openingHours';
import {
  formatDistance,
  formatFullAddress,
  getDirectionsUrl,
  sanitizeExternalUrl,
  sanitizeTelHref,
} from '../lib/pharmacy';
import type { PharmacyWithStatus } from './PharmacyList';

interface PharmacyDetailDialogProps {
  pharmacy: PharmacyWithStatus | null;
  locale: Locale;
  onClose: () => void;
}

export function PharmacyDetailDialog({ pharmacy, locale, onClose }: PharmacyDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useDialogLightDismiss(dialogRef, pharmacy !== null, onClose);

  const numberLocale = NUMBER_LOCALES[locale];
  const websiteUrl = sanitizeExternalUrl(pharmacy?.website);
  const telHref = sanitizeTelHref(pharmacy?.phone);
  const address = pharmacy ? formatFullAddress(pharmacy) : '';

  const statusBadgeClass =
    pharmacy?.status === 'open'
      ? 'status-badge-open'
      : pharmacy?.status === 'closed'
        ? 'status-badge-closed'
        : 'status-badge-unknown';
  const statusDotClass =
    pharmacy?.status === 'open'
      ? 'status-dot-open'
      : pharmacy?.status === 'closed'
        ? 'status-dot-closed'
        : 'status-dot-unknown';
  const statusLabelKey =
    pharmacy?.status === 'open'
      ? 'statusOpen'
      : pharmacy?.status === 'closed'
        ? 'statusClosed'
        : 'statusUnknown';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pharmacy-detail-title"
      className="app-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {pharmacy && (
        <>
          <div className="flex items-start justify-between gap-3 border-b border-[#E7EAF0] px-5 py-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#66738D]">{t(locale, 'detailTitle')}</p>
              <h2
                id="pharmacy-detail-title"
                className="mt-0.5 text-lg font-semibold leading-snug text-[#0B1B31]"
              >
                {pharmacy.name}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass}`}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass}`}
                    aria-hidden="true"
                  />
                  <span>{t(locale, statusLabelKey)}</span>
                </span>
                <span className="text-sm font-semibold tabular-nums text-[#0B1B31]">
                  {formatDistance(pharmacy.distanceKm, numberLocale)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label={t(locale, 'detailClose')}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#E7EAF0] bg-white text-[#33415C] hover:bg-[#FAFBFD]"
            >
              <svg
                width="18"
                height="18"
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
          </div>

          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {address && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#66738D]">
                  {t(locale, 'detailAddress')}
                </h3>
                <p className="mt-1 text-sm text-[#0B1B31]">{address}</p>
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#66738D]">
                {t(locale, 'detailHours')}
              </h3>
              {(() => {
                const lines = formatOpeningHours(pharmacy.openingHours, locale);
                if (lines.length === 0) {
                  return (
                    <p className="mt-1 rounded-xl bg-[#F5F6F9] px-3 py-2 text-sm text-[#66738D] break-words">
                      {t(locale, 'detailHoursMissing')}
                    </p>
                  );
                }
                return (
                  <ul className="mt-1 space-y-1 rounded-xl bg-[#F5F6F9] px-3 py-2 text-sm text-[#0B1B31] tabular-nums break-words">
                    {lines.map((line, index) => (
                      <li key={`${index}-${line}`}>{line}</li>
                    ))}
                  </ul>
                );
              })()}
              <p className="mt-1.5 text-xs text-[#66738D]">{t(locale, 'detailTimezoneNote')}</p>
            </div>

            {pharmacy.phone && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#66738D]">
                  {t(locale, 'detailPhone')}
                </h3>
                <p className="mt-1 text-sm text-[#0B1B31]">{pharmacy.phone}</p>
              </div>
            )}

            {websiteUrl && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#66738D]">
                  {t(locale, 'detailWebsite')}
                </h3>
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block max-w-full truncate text-sm font-medium text-[#12315E] underline underline-offset-2"
                >
                  {websiteUrl}
                </a>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-[#E7EAF0] bg-[#FAFBFD] px-5 py-3.5">
            <a
              href={getDirectionsUrl(pharmacy.latitude, pharmacy.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#0F1012] px-4 text-sm font-medium text-white hover:bg-[#0B1B31]"
            >
              {t(locale, 'detailDirections')}
            </a>
            {telHref && (
              <a
                href={telHref}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[#E7EAF0] bg-white px-4 text-sm font-medium text-[#0B1B31] hover:bg-[#F5F6F9]"
              >
                {t(locale, 'detailCall')}
              </a>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
