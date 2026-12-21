import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useDialogLightDismiss } from '../hooks';
import { t, type Locale } from '../lib/i18n';
import {
  CITY_PRESETS,
  getPresetName,
  isValidFinlandCoords,
  parseCoordinateInput,
  type CityPreset,
  type Coordinates,
} from '../lib/pharmacy';

interface LocationPickerDialogProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
  onSelectPreset: (preset: CityPreset) => void;
  onApplyCustom: (coords: Coordinates, label: string) => void;
}

export function LocationPickerDialog({
  open,
  locale,
  onClose,
  onSelectPreset,
  onApplyCustom,
}: LocationPickerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [latInput, setLatInput] = useState('60.1699');
  const [lonInput, setLonInput] = useState('24.9384');
  const [error, setError] = useState<string | null>(null);

  useDialogLightDismiss(dialogRef, open, onClose);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const lat = parseCoordinateInput(latInput);
    const lon = parseCoordinateInput(lonInput);

    if (!isValidFinlandCoords(lat, lon)) {
      setError(t(locale, 'locationInvalidCoords'));
      return;
    }

    setError(null);
    onApplyCustom({ latitude: lat, longitude: lon }, `${lat.toFixed(4)}, ${lon.toFixed(4)}`);
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="location-picker-title"
      className="app-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#E7EAF0] px-5 py-4">
        <div className="min-w-0">
          <h2 id="location-picker-title" className="text-lg font-semibold text-[#0B1B31]">
            {t(locale, 'locationPickerTitle')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#66738D]">
            {t(locale, 'locationPickerSubtitle')}
          </p>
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

      <div className="space-y-5 overflow-y-auto px-5 py-4">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#66738D]">
            {t(locale, 'locationPresetTitle')}
          </h3>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CITY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setError(null);
                  onSelectPreset(preset);
                  dialogRef.current?.close();
                }}
                className="flex min-h-11 items-center justify-between rounded-xl border border-[#E7EAF0] bg-white px-3.5 text-left text-sm font-medium text-[#0B1B31] hover:bg-[#FAFBFD]"
              >
                <span className="truncate">{getPresetName(preset, locale)}</span>
                <span className="ml-2 shrink-0 text-xs tabular-nums text-[#66738D]">
                  {preset.latitude.toFixed(2)}, {preset.longitude.toFixed(2)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 border-t border-[#E7EAF0] pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-xs font-semibold text-[#33415C]">
                {t(locale, 'locationCustomLat')}
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={latInput}
                onChange={(e) => {
                  setLatInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="60.1699"
                className="mt-1 min-h-11 w-full rounded-xl border border-[#E7EAF0] bg-white px-3 text-sm text-[#0B1B31] tabular-nums"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-semibold text-[#33415C]">
                {t(locale, 'locationCustomLon')}
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={lonInput}
                onChange={(e) => {
                  setLonInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="24.9384"
                className="mt-1 min-h-11 w-full rounded-xl border border-[#E7EAF0] bg-white px-3 text-sm text-[#0B1B31] tabular-nums"
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B42318]">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0F1012] px-4 text-sm font-medium text-white hover:bg-[#0B1B31]"
          >
            {t(locale, 'locationApplyCustom')}
          </button>
        </form>
      </div>
    </dialog>
  );
}
