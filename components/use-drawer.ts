"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Manages responsive sidebar drawer state with Escape-key dismissal,
 * body scroll locking, and left-swipe touch gesture to close.
 */
export function useSidebarDrawer() {
  const [open, setOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    if (touchStartX.current - endX > 50) {
      setOpen(false);
    }
    touchStartX.current = null;
  }

  return {
    open,
    setOpen,
    close: () => setOpen(false),
    toggle: () => setOpen((v) => !v),
    touchHandlers: { onTouchStart, onTouchEnd },
  };
}
