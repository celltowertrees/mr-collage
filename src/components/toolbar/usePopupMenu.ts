import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const EDGE_MARGIN = 8;
const TRIGGER_GAP = 6;

// A toolbar button that drops a menu beneath it (or above it when near the
// bottom edge, e.g. on mobile), clamped inside the viewport, closed by picking
// an option, pressing Escape, clicking the button again, or clicking/tapping
// anywhere else.
export function usePopupMenu() {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const open = pos !== null;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target) && !buttonRef.current?.contains(target)) {
        setPos(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPos(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  // Clamp horizontally into the viewport and flip above the trigger when
  // opening downward would clip the bottom edge (such as on mobile bottom bar).
  useLayoutEffect(() => {
    if (!open) return;
    const menuEl = menuRef.current;
    const btnEl = buttonRef.current;
    if (!menuEl || !btnEl) return;
    const btnRect = btnEl.getBoundingClientRect();
    const menuRect = menuEl.getBoundingClientRect();
    const maxLeft = Math.max(EDGE_MARGIN, window.innerWidth - menuRect.width - EDGE_MARGIN);
    const left = Math.max(EDGE_MARGIN, Math.min(btnRect.left, maxLeft));

    const fitsBelow = btnRect.bottom + TRIGGER_GAP + menuRect.height <= window.innerHeight - EDGE_MARGIN;
    const top = fitsBelow
      ? btnRect.bottom + TRIGGER_GAP
      : Math.max(EDGE_MARGIN, btnRect.top - menuRect.height - TRIGGER_GAP);

    setPos((prev) => (prev && prev.top === top && prev.left === left ? prev : { top, left }));
  }, [open]);

  // Opens the menu under its button, or closes it if it's already open.
  // Returns whether it's now open.
  const toggle = useCallback((): boolean => {
    if (pos) {
      setPos(null);
      return false;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setPos({ top: rect.bottom + TRIGGER_GAP, left: rect.left });
    return true;
  }, [pos]);

  const close = useCallback(() => setPos(null), []);

  return { pos, menuRef, buttonRef, toggle, close };
}
