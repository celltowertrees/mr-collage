import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import Konva from 'konva';
import { ObjectChanges, Tool } from '../types';
import type { ObjectNodeProps } from './useObjectNode';

interface Options {
  stageRef: React.RefObject<Konva.Stage | null>;
  selectedIds: string[];
  tool: Tool;
  onSelect: (ids: string[]) => void;
  onUpdateImage: (id: string, changes: ObjectChanges, options?: { coalesce?: boolean; amend?: boolean; group?: string }) => void;
  onMoveSelected: (draggedId: string, dx: number, dy: number) => void;
}

// Owns selection chrome on the Konva stage: attaching selected nodes to the
// shared Transformer, deduplicating group-drag end events from Transformer's
// proxy drag, and providing stable node handlers so React.memo stays effective.
export function useStageSelection({
  stageRef,
  selectedIds,
  tool,
  onSelect,
  onUpdateImage,
  onMoveSelected,
}: Options) {
  // Konva's Transformer._proxyDrag calls startDrag() on every follower node so
  // every selected node fires onDragEnd. Track the first (user-initiated)
  // dragged node so only it commits the group delta.
  const primaryDragRef = useRef<string | null>(null);
  const trRef = useRef<Konva.Transformer>(null);
  // Re-render (and re-run the Transformer sync below) when a selected image's
  // Konva group mounts after the selection was already made.
  const [, onNodeMount] = useReducer((n: number) => n + 1, 0);
  // Suppresses the stage `click` that Konva fires right after a marquee or
  // gizmo mouseup so handleStageClick doesn't immediately clear the selection.
  const suppressNextClickRef = useRef(false);

  // Runs after every render (no deps) because selected Konva nodes can appear
  // or remount without `selectedIds` changing (e.g. an uploaded image mounts
  // once decoded). Only re-attaches when the resolved node set actually
  // differs, so Konva's internal dblclick tracking isn't disrupted.
  useEffect(() => {
    const stage = stageRef.current;
    const tr = trRef.current;
    if (!stage || !tr) return;
    // Cards stay out: fixed print size, and a Transformer over a card would
    // turn every marquee started on its paper into a drag of the frame.
    const nodes = selectedIds
      .map((id) => stage.findOne<Konva.Node>(`#${id}`))
      .filter((n): n is Konva.Node => n != null && n.name() !== 'card-frame');
    const current = tr.nodes();
    if (current.length === nodes.length && current.every((n, i) => n === nodes[i])) return;
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  });

  // Read through a ref so per-node handlers keep a stable identity across
  // selection changes and don't defeat React.memo on sibling nodes.
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  // Set when a press has just selected an object, so the click that follows
  // doesn't act on it a second time (e.g. Shift-press adding then Shift-click
  // toggling it straight back out).
  const pressSelectedRef = useRef<string | null>(null);

  const handleNodeDragStart = useCallback((nodeId: string) => {
    if (primaryDragRef.current === null) {
      primaryDragRef.current = nodeId;
    }
  }, []);

  const handleNodePress = useCallback(
    (id: string, addToSelection: boolean) => {
      const current = selectedIdsRef.current;
      if (current.includes(id)) {
        pressSelectedRef.current = null;
        return;
      }
      pressSelectedRef.current = id;
      onSelect(addToSelection ? [...current, id] : [id]);
    },
    [onSelect]
  );

  const handleNodeSelect = useCallback(
    (id: string, addToSelection: boolean) => {
      if (pressSelectedRef.current === id) {
        pressSelectedRef.current = null;
        return;
      }
      const current = selectedIdsRef.current;
      if (addToSelection) {
        onSelect(current.includes(id) ? current.filter((sid) => sid !== id) : [...current, id]);
      } else {
        onSelect([id]);
      }
    },
    [onSelect]
  );

  const handleNodeMove = useCallback(
    (id: string, dx: number, dy: number) => {
      if (id !== primaryDragRef.current) return;
      primaryDragRef.current = null;
      onMoveSelected(id, dx, dy);
    },
    [onMoveSelected]
  );

  const nodeHandlers: ObjectNodeProps = useMemo(
    () => ({
      tool,
      onSelect: handleNodeSelect,
      onPress: handleNodePress,
      onChange: onUpdateImage,
      onMove: handleNodeMove,
      onDragStart: handleNodeDragStart,
    }),
    [tool, handleNodeSelect, handleNodePress, onUpdateImage, handleNodeMove, handleNodeDragStart]
  );

  return { trRef, suppressNextClickRef, onNodeMount, nodeHandlers };
}
