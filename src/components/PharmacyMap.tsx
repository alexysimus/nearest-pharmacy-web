import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { t, type Locale } from '../lib/i18n';
import type { OpenStatus } from '../lib/openingHours';
import type { Coordinates } from '../lib/pharmacy';
import type { PharmacyWithStatus } from './PharmacyList';

interface PharmacyMapProps {
  pharmacies: readonly PharmacyWithStatus[];
  userLocation: Coordinates;
  selectedId: string | null;
  selectionOrigin: 'list' | 'map' | null;
  locale: Locale;
  isLocating: boolean;
  reducedMotion: boolean;
  bottomObstructionPx: number;
  onSelectFromMap: (id: string) => void;
  onLocateMe: () => void;
}

function getOffsetCenter(
  map: L.Map,
  lat: number,
  lon: number,
  zoom: number,
  bottomObstructionPx: number,
): L.LatLng {
  if (bottomObstructionPx <= 0) return L.latLng(lat, lon);
  const projected = map.project([lat, lon], zoom);
  return map.unproject(projected.add([0, bottomObstructionPx / 2]), zoom);
}

const STATUS_COLORS: Readonly<Record<OpenStatus, { fill: string; stroke: string }>> = {
  open: { fill: '#1FB3A6', stroke: '#0B7C74' },
  unknown: { fill: '#C98A12', stroke: '#97660B' },
  closed: { fill: '#B42318', stroke: '#7A160F' },
};

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function createTooltipElement(name: string): HTMLElement {
  const span = document.createElement('span');
  span.textContent = name;
  return span;
}

export function PharmacyMap({
  pharmacies,
  userLocation,
  selectedId,
  selectionOrigin,
  locale,
  isLocating,
  reducedMotion,
  bottomObstructionPx,
  onSelectFromMap,
  onLocateMe,
}: PharmacyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const rendererRef = useRef<L.Canvas | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const selectedRingRef = useRef<L.CircleMarker | null>(null);
  const onSelectRef = useRef(onSelectFromMap);
  const tileErrorsRef = useRef(0);

  const [tilesOffline, setTilesOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  onSelectRef.current = onSelectFromMap;

  // Initialize Leaflet map once
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const renderer = L.canvas({ padding: 0.5 });
    const map = L.map(container, {
      center: [userLocation.latitude, userLocation.longitude],
      zoom: 13,
      zoomControl: false,
      preferCanvas: true,
      renderer,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    const tileLayer = L.tileLayer(OSM_TILE_URL, {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
      referrerPolicy: 'strict-origin-when-cross-origin',
    });

    tileLayer.on('tileerror', () => {
      tileErrorsRef.current += 1;
      if (tileErrorsRef.current >= 2 || !navigator.onLine) {
        setTilesOffline(true);
      }
    });

    tileLayer.on('tileload', () => {
      tileErrorsRef.current = 0;
      setTilesOffline(false);
    });

    tileLayer.addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    const userMarker = L.circleMarker([userLocation.latitude, userLocation.longitude], {
      renderer,
      radius: 7,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#12315E',
      fillOpacity: 1,
      interactive: false,
    }).addTo(map);

    const selectedRing = L.circleMarker([userLocation.latitude, userLocation.longitude], {
      renderer,
      radius: 13,
      color: '#0B7C74',
      weight: 3,
      fillColor: '#1FB3A6',
      fillOpacity: 0.16,
      interactive: false,
      opacity: 0,
    }).addTo(map);

    rendererRef.current = renderer;
    mapRef.current = map;
    markersLayerRef.current = markersLayer;
    userMarkerRef.current = userMarker;
    selectedRingRef.current = selectedRing;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    const handleOnline = () => {
      tileErrorsRef.current = 0;
      setTilesOffline(false);
      tileLayer.redraw();
    };
    const handleOffline = () => {
      setTilesOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      rendererRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
      selectedRingRef.current = null;
    };
  }, []);

  // Update pharmacy canvas markers when filtered list changes
  useEffect(() => {
    const markersLayer = markersLayerRef.current;
    const renderer = rendererRef.current;
    if (!markersLayer || !renderer) return;

    markersLayer.clearLayers();
    for (const pharmacy of pharmacies) {
      const palette = STATUS_COLORS[pharmacy.status];
      const marker = L.circleMarker([pharmacy.latitude, pharmacy.longitude], {
        renderer,
        radius: pharmacy.id === selectedId ? 8 : 6,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: palette.fill,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(() => createTooltipElement(pharmacy.name), {
        direction: 'top',
        offset: [0, -6],
      });

      marker.on('click', () => {
        onSelectRef.current(pharmacy.id);
      });

      marker.addTo(markersLayer);
    }
  }, [pharmacies, selectedId]);

  // Move user marker and recenter when userLocation changes
  useEffect(() => {
    const map = mapRef.current;
    const userMarker = userMarkerRef.current;
    if (!map || !userMarker) return;

    const nextLatLng: L.LatLngExpression = [userLocation.latitude, userLocation.longitude];
    userMarker.setLatLng(nextLatLng);
    userMarker.bringToFront();

    const targetZoom = 14;
    const offsetCenter = getOffsetCenter(
      map,
      userLocation.latitude,
      userLocation.longitude,
      targetZoom,
      bottomObstructionPx,
    );
    map.flyTo(offsetCenter, targetZoom, {
      animate: !reducedMotion,
      duration: 0.45,
    });
  }, [userLocation.latitude, userLocation.longitude, reducedMotion, bottomObstructionPx]);

  // Highlight selected pharmacy ring & flyTo when selected from list
  useEffect(() => {
    const map = mapRef.current;
    const ring = selectedRingRef.current;
    if (!map || !ring) return;

    if (!selectedId) {
      ring.setStyle({ opacity: 0, fillOpacity: 0 });
      return;
    }

    const target = pharmacies.find((p) => p.id === selectedId);
    if (!target) {
      ring.setStyle({ opacity: 0, fillOpacity: 0 });
      return;
    }

    const palette = STATUS_COLORS[target.status];
    ring.setLatLng([target.latitude, target.longitude]);
    ring.setStyle({
      color: palette.stroke,
      fillColor: palette.fill,
      opacity: 1,
      fillOpacity: 0.18,
    });
    ring.bringToFront();

    if (selectionOrigin === 'list') {
      const targetZoom = Math.max(map.getZoom(), 15);
      const offsetCenter = getOffsetCenter(
        map,
        target.latitude,
        target.longitude,
        targetZoom,
        bottomObstructionPx,
      );
      map.flyTo(offsetCenter, targetZoom, {
        animate: !reducedMotion,
        duration: 0.45,
      });
    }
  }, [selectedId, selectionOrigin, pharmacies, reducedMotion, bottomObstructionPx]);

  return (
    <div className="relative h-full w-full bg-[#EEF2F6]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={t(locale, 'mapAriaLabel')}
      />

      {tilesOffline && (
        <div
          role="status"
          className="pointer-events-none absolute top-3 left-3 right-14 z-[400] max-w-md rounded-xl border border-[#97660B]/25 bg-white/95 px-3 py-2 text-xs font-medium text-[#97660B] shadow-sm backdrop-blur"
        >
          {t(locale, 'mapOfflineNotice')}
        </div>
      )}

      <button
        type="button"
        onClick={onLocateMe}
        disabled={isLocating}
        aria-label={t(locale, 'locationLocateMe')}
        className="absolute right-3 bottom-[106px] z-[400] inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#E7EAF0] bg-white/95 px-3.5 text-sm font-medium text-[#0B1B31] shadow-md backdrop-blur hover:bg-[#FAFBFD] disabled:opacity-70 lg:bottom-8"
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
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="2" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="22" />
          <line x1="2" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="22" y2="12" />
        </svg>
        <span className="max-w-36 truncate">
          {isLocating ? t(locale, 'locationLocating') : t(locale, 'locationLocateMe')}
        </span>
      </button>
    </div>
  );
}
