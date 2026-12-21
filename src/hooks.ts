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

export type SheetSnap = 'peek' | 'half' | 'full';

/** Percentage of viewport height hidden below the bottom edge for each snap point */
const SNAP_TRANSLATE_PCT: Readonly<Record<SheetSnap, number>> = {
  full: 0,
  half: 44,
  peek: 72,
};

export function useBottomSheet(initialSnap: SheetSnap = 'half') {
  const [snap, setSnap] = useState<SheetSnap>(initialSnap);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startYRef = useRef<number | null>(null);
  const movedRef = useRef(false);

  const cycleSnap = useCallback(() => {
    setSnap((current) => {
      if (current === 'peek') return 'half';
      if (current === 'half') return 'full';
      return 'half';
    });
  }, []);

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    startYRef.current = e.clientY;
    movedRef.current = false;
    setIsDragging(true);
    setDragOffsetPx(0);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }, []);

  const handlePointerMove = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    if (startYRef.current === null) return;
    const delta = e.clientY - startYRef.current;
    if (Math.abs(delta) > 6) {
      movedRef.current = true;
    }
    setDragOffsetPx(delta);
  }, []);

  const handlePointerEnd = useCallback(() => {
    if (startYRef.current === null) return;
    const delta = dragOffsetPx;
    const didMove = movedRef.current;
    startYRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);

    if (!didMove) {
      return;
    }

    setSnap((current) => {
      if (delta < -60) {
        return current === 'peek' ? 'half' : 'full';
      }
      if (delta > 60) {
        return current === 'full' ? 'half' : 'peek';
      }
      return current;
    });
  }, [dragOffsetPx]);

  const handleClick = useCallback(() => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    cycleSnap();
  }, [cycleSnap]);

  const transformStyle = isDragging
    ? `translateY(calc(${SNAP_TRANSLATE_PCT[snap]}% + ${dragOffsetPx}px))`
    : `translateY(${SNAP_TRANSLATE_PCT[snap]}%)`;

  return {
    snap,
    setSnap,
    isDragging,
    transformStyle,
    handleProps: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
      onClick: handleClick,
    },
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
