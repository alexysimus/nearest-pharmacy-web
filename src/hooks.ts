import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import type { Coordinates } from './lib/pharmacy';

export type LocationMode = 'default' | 'locating' | 'gps' | 'denied' | 'error' | 'manual';

export function useGeolocation(onCoords: (coords: Coordinates) => void) {
  const [mode, setMode] = useState<LocationMode>('default');

  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setMode('error');
      return;
    }
    setMode('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setMode('gps');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setMode('denied');
        } else {
          setMode('error');
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 60000,
      },
    );
  }, [onCoords]);

  const markManual = useCallback(() => {
    setMode('manual');
  }, []);

  return { mode, requestLocation, markManual };
}

const COLLAPSED_VISIBLE_PX = 76;
const EXPANDED_HEIGHT_RATIO = 0.75;
const SHEET_MAX_HEIGHT_RATIO = 0.92;
const FLICK_VELOCITY_THRESHOLD = 0.45; // px/ms
const DRAG_MOVE_THRESHOLD_PX = 6;
const COLLAPSED_TOLERANCE_PX = 24;

function measureSheetBounds() {
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const sheetHeight = Math.round(vh * SHEET_MAX_HEIGHT_RATIO);
  const maxTranslate = Math.max(0, sheetHeight - COLLAPSED_VISIBLE_PX);
  const expandedTranslate = Math.max(0, Math.round(sheetHeight - vh * EXPANDED_HEIGHT_RATIO));
  return { sheetHeight, maxTranslate, expandedTranslate };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function useBottomSheet(initialExpanded = true) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const [translateY, setTranslateY] = useState<number>(() => {
    const { maxTranslate, expandedTranslate } = measureSheetBounds();
    return initialExpanded ? expandedTranslate : maxTranslate;
  });
  const [isDragging, setIsDragging] = useState(false);
  const [sheetHeight, setSheetHeight] = useState<number>(() => measureSheetBounds().sheetHeight);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  const boundsRef = useRef(measureSheetBounds());
  const currentYRef = useRef(translateY);
  const startYRef = useRef<number | null>(null);
  const startTranslateRef = useRef(0);
  const movedRef = useRef(false);
  const lastSampleRef = useRef<{ y: number; t: number } | null>(null);
  const velocityRef = useRef(0);

  const applyTransform = useCallback((y: number) => {
    currentYRef.current = y;
    const el = sheetRef.current;
    if (el) {
      el.style.transform = `translate3d(0, ${y}px, 0)`;
    }
  }, []);

  const commitTranslate = useCallback(
    (y: number) => {
      const clamped = clamp(Math.round(y), 0, boundsRef.current.maxTranslate);
      applyTransform(clamped);
      setTranslateY(clamped);
    },
    [applyTransform],
  );

  // Keep pixel bounds accurate on viewport resize / mobile chrome collapse
  useEffect(() => {
    const handleResize = () => {
      const prevMax = boundsRef.current.maxTranslate;
      const wasCollapsed = currentYRef.current >= prevMax - COLLAPSED_TOLERANCE_PX;
      const nextBounds = measureSheetBounds();
      boundsRef.current = nextBounds;
      setSheetHeight(nextBounds.sheetHeight);
      setIsDesktop(window.innerWidth >= 1024);
      if (wasCollapsed) {
        commitTranslate(nextBounds.maxTranslate);
      } else {
        commitTranslate(clamp(currentYRef.current, 0, nextBounds.maxTranslate));
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [commitTranslate]);

  const isCollapsed = translateY >= boundsRef.current.maxTranslate - COLLAPSED_TOLERANCE_PX;
  const isExpanded = !isCollapsed;

  const toggle = useCallback(() => {
    const { maxTranslate, expandedTranslate } = boundsRef.current;
    const currentlyCollapsed = currentYRef.current >= maxTranslate - COLLAPSED_TOLERANCE_PX;
    commitTranslate(currentlyCollapsed ? expandedTranslate : maxTranslate);
  }, [commitTranslate]);

  const openExpanded = useCallback(() => {
    commitTranslate(boundsRef.current.expandedTranslate);
  }, [commitTranslate]);

  const capSheetRatio = useCallback(
    (maxRatio = 0.72) => {
      if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
      const vh = window.innerHeight;
      const bounds = measureSheetBounds();
      boundsRef.current = bounds;
      const currentVisible = Math.max(0, bounds.sheetHeight - currentYRef.current);
      if (currentVisible > vh * 0.78) {
        const targetTranslate = Math.max(0, Math.round(bounds.sheetHeight - vh * maxRatio));
        commitTranslate(targetTranslate);
      }
    },
    [commitTranslate],
  );

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    boundsRef.current = measureSheetBounds();
    startYRef.current = e.clientY;
    startTranslateRef.current = currentYRef.current;
    movedRef.current = false;
    velocityRef.current = 0;
    lastSampleRef.current = { y: e.clientY, t: e.timeStamp };
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }, []);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (startYRef.current === null) return;
      const delta = e.clientY - startYRef.current;
      if (Math.abs(delta) > DRAG_MOVE_THRESHOLD_PX) {
        movedRef.current = true;
      }

      const prev = lastSampleRef.current;
      if (prev && e.timeStamp > prev.t) {
        velocityRef.current = (e.clientY - prev.y) / (e.timeStamp - prev.t);
      }
      lastSampleRef.current = { y: e.clientY, t: e.timeStamp };

      const nextY = clamp(startTranslateRef.current + delta, 0, boundsRef.current.maxTranslate);
      applyTransform(nextY);
    },
    [applyTransform],
  );

  const handlePointerEnd = useCallback(() => {
    if (startYRef.current === null) return;
    const didMove = movedRef.current;
    const vy = velocityRef.current;
    const y = currentYRef.current;
    const { maxTranslate, expandedTranslate } = boundsRef.current;

    startYRef.current = null;
    lastSampleRef.current = null;
    setIsDragging(false);

    if (!didMove) {
      return;
    }

    if (vy <= -FLICK_VELOCITY_THRESHOLD) {
      // Fast flick up: snap to 75%, or up to 92% ceiling if already pulled above 75%
      commitTranslate(y < expandedTranslate - 16 ? 0 : expandedTranslate);
      return;
    }

    if (vy >= FLICK_VELOCITY_THRESHOLD) {
      // Fast flick down: collapse tightly to ~76px bar
      commitTranslate(maxTranslate);
      return;
    }

    // Slow drag: stop exactly where the user released
    commitTranslate(y);
  }, [commitTranslate]);

  const handleClick = useCallback(() => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    toggle();
  }, [toggle]);

  const visibleHeightPx = isDesktop ? 0 : Math.max(0, sheetHeight - translateY);

  return {
    sheetRef,
    isCollapsed,
    isExpanded,
    isDragging,
    visibleHeightPx,
    transformStyle: `translate3d(0, ${translateY}px, 0)`,
    openExpanded,
    capSheetRatio,
    toggle,
    dragZoneProps: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
    },
    handleClick,
  };
}

export function useDialogLightDismiss(
  dialogRef: RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dialogRef, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => onClose();
    dialog.addEventListener('close', handleClose);

    // Safari fallback for closedby="any"
    const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;
    let startedOutside = false;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      startedOutside = e.target === dialog && isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (startedOutside && e.target === dialog && isOutside(e)) {
        dialog.close();
      }
      startedOutside = false;
    };

    if (!supportsClosedBy) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (!supportsClosedBy) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
    };
  }, [dialogRef, onClose]);
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const interval = window.setInterval(refresh, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return now;
}
