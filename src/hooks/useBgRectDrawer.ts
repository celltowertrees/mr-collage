import { useRef, useState, useCallback } from 'react';
import Konva from 'konva';
import { useStagePointer } from './useStagePointer';
import type { StagePointerEvent } from './pointerTool';

export interface BgRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface UseBgRectDrawerOptions {
  active: boolean;
  stageRef: React.RefObject<Konva.Stage | null>;
  onComplete: (rect: BgRect) => void;
}

const MIN_SIZE = 20;

export function useBgRectDrawer({ active, stageRef, onComplete }: UseBgRectDrawerOptions) {
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const [previewRect, setPreviewRect] = useState<BgRect | null>(null);
  const getStagePointer = useStagePointer(stageRef);

  const handleMouseDown = useCallback(
    (e: StagePointerEvent) => {
      if (!active) return;
      const pt = getStagePointer();
      if (!pt) return;
      e.cancelBubble = true;
      startRef.current = pt;
      setPreviewRect(null);
    },
    [active, getStagePointer]
  );

  const handleMouseMove = useCallback(() => {
    if (!active || !startRef.current) return;
    const cur = getStagePointer();
    if (!cur) return;
    const start = startRef.current;
    setPreviewRect({
      x: Math.min(start.x, cur.x),
      y: Math.min(start.y, cur.y),
      width: Math.abs(cur.x - start.x),
      height: Math.abs(cur.y - start.y),
    });
  }, [active, getStagePointer]);

  const handleMouseUp = useCallback(() => {
    if (!active || !startRef.current) return;
    const start = startRef.current;
    startRef.current = null;
    setPreviewRect(null);

    const cur = getStagePointer();
    if (!cur) return;
    const rect: BgRect = {
      x: Math.min(start.x, cur.x),
      y: Math.min(start.y, cur.y),
      width: Math.abs(cur.x - start.x),
      height: Math.abs(cur.y - start.y),
    };
    if (rect.width > MIN_SIZE && rect.height > MIN_SIZE) {
      onComplete(rect);
    }
  }, [active, getStagePointer, onComplete]);

  return { handleMouseDown, handleMouseMove, handleMouseUp, previewRect };
}
