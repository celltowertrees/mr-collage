import { useCallback, useEffect, useRef } from 'react';
import { CanvasState } from '../types';
import { saveState } from '../store';

// Quiet window for collapsing a burst of edits into a single save. Long
// enough to swallow most of a gesture, short enough that a tab killed
// mid-gesture loses at most this much of it.
const SAVE_DEBOUNCE_MS = 400;

// Persists canvas state to localStorage + IndexedDB while collapsing rapid
// continuous gestures (sliders, 3D orbit, arrow nudges) into a single write.
// Structural changes (adding/removing objects) save immediately.
export function useAutosave(
  { images, stagePosition, stageScale }: CanvasState,
  enabledRef: React.RefObject<boolean>
) {
  // Each save chains onto the last so overlapping saveState() calls resolve in
  // the order they were scheduled — otherwise an earlier IndexedDB round-trip
  // could finish after a later one and overwrite localStorage with stale data.
  const saveQueue = useRef(Promise.resolve());
  const saveTimer = useRef<number | null>(null);
  const pendingSave = useRef<CanvasState | null>(null);
  const lastSaveAt = useRef(0);
  const lastSavedIds = useRef('');

  // Writes whatever's pending right now, and restarts the quiet window.
  const flushSave = useCallback(() => {
    if (saveTimer.current !== null) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const state = pendingSave.current;
    if (!state) return;
    pendingSave.current = null;
    lastSaveAt.current = Date.now();
    saveQueue.current = saveQueue.current.then(() =>
      saveState(state).catch((err) => console.warn('Save failed:', err))
    );
  }, []);

  useEffect(() => {
    if (!enabledRef.current) return;
    pendingSave.current = { images, stagePosition, stageScale };

    // Which objects exist is a structural change — adding, deleting,
    // duplicating, or an undo that does any of those. Those are discrete and
    // infrequent, and something the user would be alarmed to lose, so they
    // never wait behind the window.
    const ids = images.map((obj) => obj.id).join(',');
    const structural = ids !== lastSavedIds.current;
    lastSavedIds.current = ids;
    if (structural) {
      flushSave();
      return;
    }

    // A trailing save is already booked — this change will ride along with it.
    if (saveTimer.current !== null) return;
    const sinceLast = Date.now() - lastSaveAt.current;
    // Leading edge: the first mutation after a quiet spell persists straight
    // away, so the stored state is never stale while the user sits idle.
    if (sinceLast >= SAVE_DEBOUNCE_MS) {
      flushSave();
      return;
    }
    saveTimer.current = window.setTimeout(flushSave, SAVE_DEBOUNCE_MS - sinceLast);
  }, [images, stagePosition, stageScale, enabledRef, flushSave]);

  // Don't strand the tail of a gesture behind an unfired timer.
  useEffect(() => {
    window.addEventListener('pagehide', flushSave);
    return () => {
      window.removeEventListener('pagehide', flushSave);
      flushSave();
    };
  }, [flushSave]);
}
